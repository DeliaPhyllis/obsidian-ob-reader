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
