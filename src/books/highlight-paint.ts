// Painted highlights on a book's page (stage 4.9 spec §4, §5): the words of a place cut into text
// pieces, how those words read, and the drawing: a full color and a thin, brighter line under each
// line of text (the human's choice from the mock-up). foliate.ts puts the drawing into foliate's
// own layer over the page (overlayer.js); the page itself isn't touched. A PDF's page (step 5) gets the
// same drawing in a layer of Ob Reader's own (pdf/pdf-highlights.ts).

const FILL_STRENGTH = "0.2";
const LINE_STRENGTH = "0.75";
const LINE_HEIGHT = 1.5; // pixels

// The text inside a range, one piece for each text node (文本节点). A range over several paragraphs
// also reports each whole paragraph as one block; the pieces are only the words.
export function textPieces(range: Range): Range[] {
	const doc = range.startContainer.ownerDocument;
	if (!doc) return [];
	const pieces: Range[] = [];
	const walker = doc.createTreeWalker(doc.documentElement, NodeFilter.SHOW_TEXT);
	walker.currentNode = range.startContainer;
	const first = range.startContainer.nodeType === Node.TEXT_NODE ? range.startContainer : walker.nextNode();
	for (let node = first; node; node = walker.nextNode()) {
		if (range.comparePoint(node, 0) > 0) break; // past the end
		if (!range.intersectsNode(node)) continue;
		const piece = doc.createRange();
		piece.setStart(node, node === range.startContainer ? range.startOffset : 0);
		piece.setEnd(node, node === range.endContainer ? range.endOffset : (node as Text).data.length);
		if (piece.toString().trim() !== "") pieces.push(piece);
	}
	return pieces;
}

// The same words, from the first letter to the last, for the link in a note. A triple-click (三击) can
// end a selection between two elements instead of in the text; in a paragraph with a forced line
// break (<br>) foliate's CFI then loses the end of the words.
export function wordsOnly(range: Range): Range {
	const pieces = textPieces(range);
	const first = pieces[0];
	const last = pieces[pieces.length - 1];
	if (!first || !last) return range;
	const words = range.cloneRange();
	words.setStart(first.startContainer, first.startOffset);
	words.setEnd(last.endContainer, last.endOffset);
	return words;
}

// Where the pieces are now, line by line, in the page's own pixels.
export function pieceRects(pieces: readonly Range[]): DOMRect[] {
	return pieces.flatMap((piece) => Array.from(piece.getClientRects())).filter((rect) => rect.width > 0 && rect.height > 0);
}

// The words as the page shows them, as the browser gives them when you select them: capitals made by
// the book's CSS (a heading "Chapter One" shown as "CHAPTER ONE"), without hidden or unselectable
// text. The note's fingerprint was made from these (spec §4).
export function wordsAsShown(pieces: readonly Range[]): string {
	return pieces.map(pieceAsShown).join("");
}

function pieceAsShown(piece: Range): string {
	const el = piece.startContainer.parentElement;
	const style = el?.ownerDocument.defaultView?.getComputedStyle(el);
	if (!style || piece.getClientRects().length === 0) return "";
	if (style.userSelect === "none" || style.visibility === "hidden") return "";
	return transformed(piece.toString(), style.textTransform);
}

// CSS's text-transform (文字大小写转换), for the fingerprint.
export function transformed(text: string, transform: string): string {
	if (transform === "uppercase") return text.toUpperCase();
	if (transform === "lowercase") return text.toLowerCase();
	if (transform === "capitalize") return text.replace(/(^|[^\p{L}\p{N}\p{M}'’])(\p{L})/gu, (_all, before: string, letter: string) => before + letter.toUpperCase());
	return text;
}

export interface Box {
	left: number;
	top: number;
	width: number;
	height: number;
}

// The bottom of the thin line under each box. A small raised piece (a footnote number) stands higher
// than its line of text: it takes the bottom of the piece beside it, so the line goes straight on. A
// big first letter (over several lines of text) doesn't pull the line down.
export function lineBottoms(boxes: readonly Box[]): number[] {
	const bottomOf = (box: Box) => box.top + box.height;
	return boxes.map((box, index) => {
		let bottom = bottomOf(box);
		for (const beside of [boxes[index - 1], boxes[index + 1]]) {
			if (!beside) continue;
			const touches = Math.abs(beside.left + beside.width - box.left) < 2 || Math.abs(box.left + box.width - beside.left) < 2;
			const lower = bottomOf(beside) - bottomOf(box);
			if (touches && lower > 0 && lower < box.height && beside.top < bottomOf(box)) bottom = Math.max(bottom, bottomOf(beside));
		}
		return bottom;
	});
}

// How far a line of text is turned on the screen, clockwise. A PDF's page can be turned.
export type Turned = 0 | 90 | 180 | 270;

// Where the thin line of a turned piece goes: under the letters, so at the left, top or right of its box.
export function turnedLine(box: Box, turned: Turned): Box {
	const { left, top, width, height } = box;
	if (turned === 90) return { left, top, width: LINE_HEIGHT, height };
	if (turned === 270) return { left: left + width - LINE_HEIGHT, top, width: LINE_HEIGHT, height };
	return { left, top: turned === 180 ? top : top + height - LINE_HEIGHT, width, height: LINE_HEIGHT };
}

// A PDF cuts one line of text into pieces, often without the space between them. The color goes on over
// a gap as wide as a space; a wider one (another column) stays open.
export function joinGaps(boxes: readonly Box[]): Box[] {
	return boxes.map((box, index) => {
		const next = boxes[index + 1];
		if (!next) return box;
		const gap = next.left - (box.left + box.width);
		const shared = Math.min(box.top + box.height, next.top + next.height) - Math.max(box.top, next.top);
		const isOneLine = shared > Math.min(box.height, next.height) / 2;
		return isOneLine && gap > 0 && gap < Math.max(box.height, next.height) * 0.7 ? { ...box, width: box.width + gap } : box;
	});
}

// Draw one highlight: foliate's layer calls it, again after every new layout. The blend mode
// (混合模式) keeps the letters clean although the color lies on top of them; it's in styles.css,
// because light and dark need different ones.
export function drawHighlight(doc: Document, boxes: readonly Box[], color: string, turned: Turned = 0): SVGElement {
	const group = (strength: string) => {
		const el = doc.createElementNS("http://www.w3.org/2000/svg", "g");
		el.setAttribute("opacity", strength); // of the whole group: pieces that overlap don't get darker
		return el;
	};
	const rect = (left: number, top: number, width: number, height: number) => {
		const el = doc.createElementNS("http://www.w3.org/2000/svg", "rect");
		for (const [name, value] of Object.entries({ x: left, y: top, width, height })) el.setAttribute(name, String(value));
		return el;
	};
	const fill = group(FILL_STRENGTH);
	const line = group(LINE_STRENGTH);
	const bottoms = lineBottoms(boxes);
	boxes.forEach((box, index) => {
		fill.append(rect(box.left, box.top, box.width, box.height));
		const under = turned === 0 ? { ...box, top: (bottoms[index] ?? box.top + box.height) - LINE_HEIGHT, height: LINE_HEIGHT } : turnedLine(box, turned);
		line.append(rect(under.left, under.top, under.width, under.height));
	});
	const whole = group("1");
	whole.setAttribute("fill", color);
	whole.setCssStyles({ mixBlendMode: "var(--ob-reader-highlight-blend)" });
	whole.append(fill, line);
	return whole;
}
