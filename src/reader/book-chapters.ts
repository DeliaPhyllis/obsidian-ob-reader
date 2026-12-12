// A book's Chapters and Parts in the Reader (stage 3, spec §3, §4.2).
//
// The Reader shows a book one Text at a time. A Text is one Chapter, or one Part of a long Chapter:
// 1. each line of the book's Contents (目录) starts a Chapter, which runs to the next line, inside a
//    file or across files; text before the first line is a Chapter named after the book (§3.1);
// 2. where a line starts, a first block that says the same as the line isn't shown (§4.2);
// 3. a piece under 50 Words joins the next one; the book's last piece joins the one before (§3.2);
// 4. a Chapter over 6,500 Words is cut into equal Parts (§3.3).
// The same rules for an EPUB and a .txt: a .txt's Contents is its headings (txt-book.ts).
//
// No Obsidian here (a pure function, 纯函数): tests/book-chapters.test.ts checks it in plain Node.

import type { BookBlock } from "./book-blocks.ts";
import type { TextBlock } from "../books/text-blocks.ts";

// A piece under this many Words joins the next one (§3.2). Fixed, no setting.
export const MIN_WORDS = 50;
// A Chapter over this many Words is cut into Parts (§3.3). Fixed (the human: "only cut for a long chapter").
export const MAX_WORDS = 6500;
// Between the names of a joined Chapter's lines: "CHAPTER I · The Wrong Door" (§3.2).
export const NAME_JOIN = " · ";

// One line of the book's Contents, in the order the Contents has them (every level, §3.1).
export interface BookLine {
	name: string; // the Chapter's name it gives ("V. DULCE DOMUM")
	// Where it points: its section's number and the id inside it ("#chap05"), or the section's start
	// (fragment null). section null: nowhere in the book (it starts nothing).
	section: number | null;
	fragment: string | null;
}

// What the rules need: the book's title, its sections' blocks (book-blocks.ts), its Contents lines.
export interface BookSource {
	title: string;
	sections: BookBlock[][];
	lines: BookLine[];
}

// The words for a Part's name (texts.ts): "THE LURE OF THE WYRM (part 2)", or "Part 2" in a book
// with no Contents.
export interface PartNames {
	part(chapterName: string, number: number): string;
	bookPart(number: number): string;
}

// One Text the Reader shows.
export interface BookText {
	name: string; // the big title: "V. DULCE DOMUM", "THE LURE OF THE WYRM (part 2)"
	chapter: number; // its Chapter's number (0 = the first)
	part: number; // its Part's number in that Chapter (0 = the first; a Chapter not cut has only 0)
	blocks: TextBlock[]; // what it shows (a hidden repeated heading isn't in it)
	words: number; // its Words (the Reader's own Words, §4.4)
	blockWords: number[]; // each block's Words (stage 3 step 4: the Bookmark's fraction, spec §8)
}

// One Chapter: its name, its Contents lines (a joined Chapter has several), its Texts.
export interface BookChapter {
	name: string;
	lines: number[]; // the Contents lines it's made of (numbers in BookSource.lines)
	texts: number[]; // its Texts (numbers in ReaderBook.texts): one, or one per Part
}

export interface ReaderBook {
	texts: BookText[]; // the whole book, Text after Text
	chapters: BookChapter[];
	// Each Contents line's Chapter (a line that points nowhere: the Chapter of the line before).
	lineChapter: number[];
	hasContents: boolean; // false: no line points anywhere ("Part 1, Part 2, …", §3.4)
}

// A piece between two Contents lines, before joining and cutting.
interface Piece {
	lines: number[]; // the Contents lines that start it (none: the text before the first line)
	blocks: BookBlock[];
	sizes: CutSize[]; // each block's Words, counted once
	words: number;
}

// The book → its Chapters and Texts. "countWords": how many Words a block's text has (the Reader's
// own tokenizer, so these numbers are the Count bar's).
export function makeReaderBook(source: BookSource, countWords: (text: string) => number, names: PartNames): ReaderBook {
	const pieces = cutAtLines(source, countWords);
	const hasContents = pieces.some((piece) => piece.lines.length > 0);
	const chapters: BookChapter[] = [];
	const texts: BookText[] = [];
	for (const piece of joinShortPieces(pieces)) {
		const name = hasContents ? piece.lines.map((line) => source.lines[line]?.name ?? "").join(NAME_JOIN) || source.title : source.title;
		const chapter: BookChapter = { name, lines: piece.lines, texts: [] };
		const sizes = piece.sizes;
		const parts = piece.words > MAX_WORDS ? Math.ceil(piece.words / MAX_WORDS) : 1;
		const starts = equalCuts(sizes, parts);
		starts.forEach((start, part) => {
			const end = starts[part + 1] ?? piece.blocks.length;
			const blocks = piece.blocks.slice(start, end).map(({ kind, level, text, line }) => ({ kind, level, text, line }));
			const partName = starts.length === 1 ? name : hasContents ? names.part(name, part + 1) : names.bookPart(part + 1);
			chapter.texts.push(texts.length);
			const partSizes = sizes.slice(start, end);
			texts.push({ name: partName, chapter: chapters.length, part, blocks, words: sumWords(partSizes), blockWords: partSizes.map((size) => size.words) });
		});
		chapters.push(chapter);
	}
	// A book with nothing to read at all still has one (empty) Text, so the Reader can say so (§2).
	if (texts.length === 0) {
		chapters.push({ name: source.title, lines: [], texts: [0] });
		texts.push({ name: source.title, chapter: 0, part: 0, blocks: [], words: 0, blockWords: [] });
	}
	return { texts, chapters, lineChapter: lineChapters(source.lines.length, chapters), hasContents };
}

// --- 1. and 2.: cut the book at its Contents lines (§3.1), hiding each line's repeat (§4.2) ---

function cutAtLines(source: BookSource, countWords: (text: string) => number): Piece[] {
	// Every block of the book in one row, and where each section starts in it.
	const all: BookBlock[] = [];
	const sectionStart: number[] = [];
	for (const blocks of source.sections) {
		sectionStart.push(all.length);
		all.push(...blocks);
	}
	// Where each line starts: its section's start, or the block its id marks in that section.
	// (An id that isn't found: the section's start.)
	const starts: { line: number; at: number }[] = [];
	source.lines.forEach((line, index) => {
		if (line.section === null) return;
		const first = sectionStart[line.section];
		if (first === undefined) return;
		const blocks = source.sections[line.section] ?? [];
		const marked = line.fragment === null ? -1 : blocks.findIndex((block) => block.marks.includes(line.fragment ?? ""));
		starts.push({ line: index, at: first + Math.max(0, marked) });
	});
	// In reading order. Lines at the same place stay in Contents order (the first one gets an empty
	// piece, which joins the next by §3.2: "CHAPTER I · The Wrong Door").
	starts.sort((a, b) => a.at - b.at);

	const pieces: Piece[] = [];
	const add = (lines: number[], from: number, to: number) => {
		const blocks = all.slice(from, to);
		const line = lines.length > 0 ? source.lines[lines[0] ?? 0] : undefined;
		if (line && blocks[0] && sameWords(blocks[0].text, line.name)) blocks.shift(); // shown once (§4.2)
		const sizes = blocks.map((block) => ({ words: countWords(block.text), isHeading: block.kind === "heading" }));
		pieces.push({ lines, blocks, sizes, words: sumWords(sizes) });
	};
	const firstAt = starts[0]?.at ?? all.length;
	// The text before the first line: a Chapter named after the book; nothing there, no Chapter.
	if (firstAt > 0) add([], 0, firstAt);
	starts.forEach((start, index) => add([start.line], start.at, starts[index + 1]?.at ?? all.length));
	return pieces;
}

// "The same" for a heading and a Contents line (§4.2): only letters and digits count; capitals,
// spaces, punctuation and line breaks don't. "I.\nTHE RIVER BANK" = "I. THE RIVER BANK".
export function sameWords(a: string, b: string): boolean {
	const bare = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
	const left = bare(a);
	return left !== "" && left === bare(b);
}

// --- 3. Short pieces join the next one (§3.2) ---

function joinShortPieces(pieces: Piece[]): Piece[] {
	const joined: Piece[] = [];
	let carried: Piece | null = null; // short pieces waiting for the next one
	for (const piece of pieces) {
		const next: Piece = carried ? joinTwo(carried, piece) : piece;
		if (next.words < MIN_WORDS) {
			carried = next;
		} else {
			joined.push(next);
			carried = null;
		}
	}
	// The book's last piece has no next one: it joins the one before (or stays, if it's the only one).
	if (carried) {
		const last = joined.pop();
		joined.push(last ? joinTwo(last, carried) : carried);
	}
	return joined;
}

function joinTwo(first: Piece, second: Piece): Piece {
	return {
		lines: [...first.lines, ...second.lines],
		blocks: [...first.blocks, ...second.blocks],
		sizes: [...first.sizes, ...second.sizes],
		words: first.words + second.words,
	};
}

// --- 4. Equal cutting (等分切割, §3.3) ---

// What the cutter needs to know about each block (the same as the Page cutter's, pages.ts).
export interface CutSize {
	words: number;
	isHeading: boolean;
}

// Cut blocks into "parts" pieces of about the same number of Words. Returns where each part starts
// (its first block's number; the first is 0). The Page cutter's two rules hold: a part ends where a
// block ends, and never right after a heading (the heading goes with the text under it).
// Each cut is at the block end nearest to 1/n, 2/n, … of the Words, so the parts stay equal
// however the blocks fall (the Page cutter, filling one page after another, could leave a tiny
// last part).
export function equalCuts(sizes: CutSize[], parts: number): number[] {
	const starts = [0];
	const total = sumWords(sizes);
	if (parts <= 1 || sizes.length < 2) return starts;
	// before[i]: the Words in the blocks before block i.
	const before = [0];
	for (const size of sizes) before.push((before[before.length - 1] ?? 0) + size.words);
	for (let part = 1; part < parts; part++) {
		const goal = (total * part) / parts;
		const previous = starts[starts.length - 1] ?? 0;
		let best = -1;
		for (let at = previous + 1; at < sizes.length; at++) {
			if (best === -1 || Math.abs((before[at] ?? 0) - goal) < Math.abs((before[best] ?? 0) - goal)) best = at;
		}
		// Never right after a heading: start the part at the heading (if that's still after the last cut).
		while (best > previous + 1 && sizes[best - 1]?.isHeading) best--;
		if (best > previous && !(best === previous + 1 && sizes[previous]?.isHeading)) starts.push(best);
	}
	return starts;
}

function sumWords(sizes: CutSize[]): number {
	return sizes.reduce((sum, size) => sum + size.words, 0);
}

// Each Contents line's Chapter. A line that starts no Chapter (it points nowhere) belongs to the
// Chapter of the line before it (the first Chapter, if none).
function lineChapters(lineCount: number, chapters: BookChapter[]): number[] {
	const result: number[] = new Array<number>(lineCount).fill(-1);
	chapters.forEach((chapter, index) => {
		for (const line of chapter.lines) result[line] = index;
	});
	let last = 0;
	return result.map((chapter) => (chapter === -1 ? last : (last = chapter)));
}
