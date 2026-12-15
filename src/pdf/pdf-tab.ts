// Obsidian's own PDF tab (stage 4.7, spec §6.2): the page number, the page count and page
// changes, read from inside it.
//
// ⚠️ Obsidian's PDF view is NOT in the official API (官方接口). What it has inside is read through
// hidden internals (内部接口), checked in Obsidian 1.15.1's own code (2026-12-13, build step 1):
//   view.viewer              Obsidian's PDF part, with then(...) that waits until it's ready
//   view.viewer.child        the PDF viewer Obsidian made (filled in when it's ready)
//     .pdfViewer             Obsidian's copy of pdf.js's viewer app
//       .eventBus            pdf.js's events: "pagechanging" when the page number changes
//       .pdfViewer           pdf.js's PDFViewer: currentPageNumber, pagesCount, spreadMode
// The PDF is drawn in normal page parts (no iframe), so clicks, wheel and keys in the tab are
// normal browser events, heard on the tab's own containerEl.
//
// Stage 4.8 step 1: also the words selected in a PDF tab (readPdfSelection, at the end of this file).
//
// THIS is the only file that touches those internals. Every hidden read is in a try and gives
// null when it isn't there, so a later Obsidian that changes them breaks only this file: the rest
// of Ob Reader then gets null and does without (minutes still count; spec §6.2).

import type { View, WorkspaceLeaf } from "obsidian";

// Obsidian's name for its PDF view (getViewType()).
export const PDF_VIEW_TYPE = "pdf";

// What can be read from a PDF tab.
export interface PdfTabPage {
	page: number; // the page on screen, from 1
	pages: number; // how many pages the PDF has
	twoPages: boolean; // a two-page layout ("Display options": odd or even spreads)
}

// The parts of pdf.js we use, as far as we know them. Everything may be missing.
interface PdfJsViewer {
	currentPageNumber?: unknown;
	pagesCount?: unknown;
	spreadMode?: unknown;
	eventBus?: PdfEventBus;
}
interface PdfEventBus {
	on?: (name: string, listener: (event: unknown) => void) => void;
	off?: (name: string, listener: (event: unknown) => void) => void;
}
interface HiddenPdfView {
	viewer?: {
		child?: { pdfViewer?: { pdfViewer?: PdfJsViewer; eventBus?: PdfEventBus } } | null;
		then?: (callback: (child: unknown) => void) => void;
	};
}

// The tab's view, if it is Obsidian's PDF view (checked by its view type, the official way).
export function pdfViewIn(leaf: WorkspaceLeaf | null | undefined): View | null {
	const view = leaf?.view;
	return view && view.getViewType() === PDF_VIEW_TYPE ? view : null;
}

// Waits until the PDF part inside the view is ready (or gives up after `milliseconds`).
// True when it's ready; false when the hidden part isn't there or took too long.
export function whenPdfReady(view: View, milliseconds = 10_000): Promise<boolean> {
	return new Promise((resolve) => {
		const timer = window.setTimeout(() => resolve(false), milliseconds);
		try {
			const viewer = (view as unknown as HiddenPdfView).viewer;
			if (typeof viewer?.then !== "function") {
				window.clearTimeout(timer);
				resolve(false);
				return;
			}
			viewer.then(() => {
				window.clearTimeout(timer);
				resolve(true);
			});
		} catch {
			window.clearTimeout(timer);
			resolve(false);
		}
	});
}

// Waits until the page number can be read (stage 4.8 step 3): the PDF part is ready AND its file has
// loaded. A PDF opened by a link is "ready" before its pages are there (no page count yet), and
// Obsidian's viewer parts may still change then; asked every 200 ms. null: it never could be read.
export async function whenPdfPageKnown(view: View, milliseconds = 10_000): Promise<PdfTabPage | null> {
	const end = Date.now() + milliseconds;
	if (!(await whenPdfReady(view, milliseconds))) return null;
	for (;;) {
		const page = readPdfPage(view);
		if (page || Date.now() > end) return page;
		await new Promise((resolve) => window.setTimeout(resolve, 200));
	}
}

// pdf.js's PDFViewer inside the view, or null.
function pdfJsViewer(view: View): PdfJsViewer | null {
	try {
		return (view as unknown as HiddenPdfView).viewer?.child?.pdfViewer?.pdfViewer ?? null;
	} catch {
		return null;
	}
}

// pdf.js's event bus inside the view, or null.
function eventBus(view: View): PdfEventBus | null {
	try {
		const app = (view as unknown as HiddenPdfView).viewer?.child?.pdfViewer;
		return app?.eventBus ?? app?.pdfViewer?.eventBus ?? null;
	} catch {
		return null;
	}
}

// The page on screen and the page count, or null when they can't be read (not ready yet, or a
// later Obsidian changed its insides).
export function readPdfPage(view: View): PdfTabPage | null {
	try {
		const viewer = pdfJsViewer(view);
		if (!viewer) return null;
		const page = viewer.currentPageNumber;
		const pages = viewer.pagesCount;
		if (typeof page !== "number" || typeof pages !== "number") return null;
		if (!Number.isInteger(page) || !Number.isInteger(pages) || pages < 1 || page < 1 || page > pages) return null;
		// pdf.js's spreadMode: 0 = one page, 1 = odd spreads, 2 = even spreads.
		const twoPages = typeof viewer.spreadMode === "number" && viewer.spreadMode > 0;
		return { page, pages, twoPages };
	} catch {
		return null;
	}
}

// Calls `listener` with the new page number each time it changes ("pagechanging").
// Gives back a function that stops listening, or null when the event can't be heard.
export function onPdfPageChange(view: View, listener: (page: number) => void): (() => void) | null {
	try {
		const bus = eventBus(view);
		if (typeof bus?.on !== "function" || typeof bus.off !== "function") return null;
		const handler = (event: unknown) => {
			const page = (event as { pageNumber?: unknown } | null)?.pageNumber;
			if (typeof page === "number") listener(page);
		};
		bus.on("pagechanging", handler);
		return () => {
			try {
				bus.off?.("pagechanging", handler);
			} catch {
				// The viewer is already gone: nothing to stop.
			}
		};
	} catch {
		return null;
	}
}

// Calls `listener` on each click, wheel turn or key press in the tab (normal browser events, no
// internals). Gives back a function that stops listening.
export function onPdfActivity(view: View, listener: (kind: "click" | "wheel" | "key") => void): () => void {
	const element = view.containerEl;
	const click = () => listener("click");
	const wheel = () => listener("wheel");
	const key = () => listener("key");
	element.addEventListener("pointerdown", click, true);
	element.addEventListener("wheel", wheel, { capture: true, passive: true });
	element.addEventListener("keydown", key, true);
	return () => {
		element.removeEventListener("pointerdown", click, true);
		element.removeEventListener("wheel", wheel, true);
		element.removeEventListener("keydown", key, true);
	};
}

// --- Stage 4.8 step 1 (spec §2.1, §3.2): the words selected in a PDF tab ---
//
// ⚠️ Also hidden (not official): Obsidian's PDF page parts. Read in Obsidian 1.15.1's own code
// (2026-12-14, its "Copy link to selection"):
//   .page                  one page, with data-page-number="12"
//   .textLayerNode         one text piece of pdf.js's text layer, with data-idx="4" (its number)
// Obsidian's `selection=a,b,c,d` = the piece the selection begins in (data-idx), the letter in it,
// the piece it ends in, the letter in it. "The letter in it" counts the letters of the piece's text
// parts before the selection's own text part, plus the selection's offset in that part.
// Ob Reader works the numbers out the same way, so its links are the ones Obsidian makes.

// What is selected in a PDF tab.
export interface PdfTabSelection {
	text: string; // the words, as the browser gives them
	page: number; // the page the selection begins on
	// Obsidian's selection numbers. null: they couldn't be worked out (then the link is #page=N).
	numbers: { start: number; startLetter: number; end: number; endLetter: number } | null;
	// Where the words are on screen (for step 2's 📝). null: unknown.
	rect: { left: number; top: number; right: number; bottom: number } | null;
}

// The words selected in this PDF tab, or null (nothing selected there). A selection that goes on
// to the next page: its place is the first page, and its numbers end at that page's last piece
// (spec §2.1).
export function readPdfSelection(view: View): PdfTabSelection | null {
	try {
		const win = view.containerEl.ownerDocument.defaultView;
		const selected = win?.getSelection();
		if (!selected || selected.rangeCount === 0 || selected.isCollapsed) return null;
		const range = selected.getRangeAt(0);
		if (!view.containerEl.contains(range.startContainer)) return null;
		const text = selected.toString().trim();
		if (text === "") return null;
		const pageEl = elementOf(range.startContainer)?.closest<HTMLElement>(".page") ?? null;
		const page = Number.parseInt(pageEl?.dataset.pageNumber ?? "", 10);
		if (!pageEl || !Number.isInteger(page) || page < 1) return null;
		const box = range.getBoundingClientRect();
		const rect = box.width === 0 && box.height === 0 ? null : { left: box.left, top: box.top, right: box.right, bottom: box.bottom };
		return { text, page, numbers: selectionNumbers(pageEl, range), rect };
	} catch {
		return null;
	}
}

// Obsidian's four numbers for a range that begins on this page, or null.
function selectionNumbers(pageEl: HTMLElement, range: Range): PdfTabSelection["numbers"] {
	const startPiece = pieceOf(pageEl, range.startContainer);
	if (!startPiece) return null;
	const start = pieceNumber(startPiece);
	const startLetter = letterIn(startPiece, range.startContainer, range.startOffset);
	let endPiece = pieceOf(pageEl, range.endContainer);
	let endLetter: number | null;
	if (endPiece) {
		endLetter = letterIn(endPiece, range.endContainer, range.endOffset);
	} else {
		// It ends on another page (or outside the text): end at this page's last piece, at its end.
		const pieces = pageEl.querySelectorAll<HTMLElement>(".textLayerNode");
		endPiece = pieces.item(pieces.length - 1);
		endLetter = endPiece ? (endPiece.textContent ?? "").length : null;
	}
	const end = endPiece ? pieceNumber(endPiece) : null;
	if (start === null || startLetter === null || end === null || endLetter === null) return null;
	return { start, startLetter, end, endLetter };
}

// The text piece (.textLayerNode) a node is in, on this page; null when it's in none.
function pieceOf(pageEl: HTMLElement, node: Node): HTMLElement | null {
	if (!pageEl.contains(node)) return null;
	const piece = elementOf(node)?.closest<HTMLElement>(".textLayerNode") ?? null;
	return piece && pageEl.contains(piece) ? piece : null;
}

function pieceNumber(piece: HTMLElement): number | null {
	const number = Number.parseInt(piece.dataset.idx ?? "", 10);
	return Number.isInteger(number) && number >= 0 ? number : null;
}

// The letter number in a piece, as Obsidian counts it: the offset, plus the length of every text
// part of the piece that comes before the node.
function letterIn(piece: HTMLElement, node: Node, offset: number): number | null {
	if (!piece.contains(node)) return null;
	const walker = piece.ownerDocument.createNodeIterator(piece, NodeFilter.SHOW_TEXT);
	let letter = offset;
	let part: Node | null;
	while ((part = walker.nextNode()) && part !== node) letter += (part.textContent ?? "").length;
	return letter;
}

// The node itself if it's an element, else the element it's in (a text node's parent).
function elementOf(node: Node): Element | null {
	return node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
}
