// The Painted highlights of one Shelf PDF tab (stage 4.9 step 5, spec §17): what plain-view.ts does for
// an EPUB. The words of the PDF's Excerpt notes get their color in a see-through layer of Ob Reader's own
// over each page; a click on them opens the small box. The PDF file is never changed.
//
// Everything about Obsidian's PDF view comes from pdf-tab.ts. What isn't there gives nothing: then
// nothing is painted, and the PDF works as always.

import type { TFile, View, WorkspaceLeaf } from "obsidian";
import { type Box, drawHighlight, joinGaps } from "../books/highlight-paint";
import type ObReaderPlugin from "../main";
import { bookHighlights } from "../notes/book-notes";
import { wordsCheck } from "../notes/exact-place";
import type { HighlightBox } from "../notes/highlight-box";
import { type Highlight, type PdfWords, colorValue, pdfWordsIn } from "../notes/highlight-colors";
import { openHighlightBox } from "../notes/highlight-notes";
import { type PdfPageOnScreen, PDF_LAYER, drawnPdfPages, onPdfPageDrawn, pdfPagesArea, pdfPageUnder, putPdfLayer, whenPdfPageKnown, wordsOnPdfPage } from "./pdf-tab";

// A note changed: look once, this long after (as in Plain view).
const WAIT_MS = 300;
// A big PDF may load slowly.
const LOAD_MS = 2 * 60 * 1000;
// A click that moved further than this was a drag.
const DRAG_PX = 4;
const SVG = "http://www.w3.org/2000/svg";

// A highlight as it's painted on a page: its boxes in the page's own pixels, for a page this wide.
interface Painted {
	note: string;
	boxes: Box[];
	width: number;
}

export class PdfTabHighlights {
	private highlights: Highlight<PdfWords>[] = [];
	private readonly painted = new Map<HTMLElement, Painted[]>(); // by page
	private box: HighlightBox | null = null;
	private opening = 0; // counts openings of the box: a late one is dropped
	private press = { x: 0, y: 0, closedPanel: false, boxOf: "" };
	private timer: number | null = null;
	private size = "";
	private stopped = false;
	private readonly stops: (() => void)[] = [];

	constructor(
		private readonly plugin: ObReaderPlugin,
		private readonly leaf: WorkspaceLeaf,
		private readonly view: View,
		private readonly file: TFile,
	) {
		const host = view.containerEl;
		const doc = host.ownerDocument;
		// On the window, and before the small box and the panels of ☰ and Aa listen: they close at this press.
		this.listen(doc.defaultView ?? doc, "pointerdown", (event) => this.pressed(event as PointerEvent));
		this.listen(host, "click", (event) => this.clicked(event as MouseEvent));
		this.listen(doc, "keydown", (event) => this.key(event as KeyboardEvent));
		this.listen(doc, "selectionchange", () => {
			const selected = doc.defaultView?.getSelection();
			if (this.box && selected && !selected.isCollapsed && host.contains(selected.anchorNode)) this.closeBox();
		});
		// (Not when the thought inside the box is scrolled.)
		this.listen(host, "scroll", (event) => {
			if ((event.target as Element | null)?.closest?.(".ob-reader-highlight-box") == null) this.closeBox();
		});
		// Another size closes the box. A hidden tab has the size 0 and can't be painted: it is when it's back.
		const observer = new ResizeObserver(() => this.resized());
		observer.observe(host);
		this.stops.push(() => observer.disconnect());
		void this.start();
	}

	// The PDF has loaded: paint the pages that are there, and each page that is drawn from now on.
	private async start(): Promise<void> {
		if (!(await whenPdfPageKnown(this.view, LOAD_MS)) || this.stopped) return;
		const stop = onPdfPageDrawn(this.view, (page) => this.paint(page));
		if (stop) this.stops.push(stop);
		this.show();
	}

	// The tab closes, shows another file, or Ob Reader stops.
	stop(): void {
		this.stopped = true;
		this.closeBox();
		if (this.timer !== null) window.clearTimeout(this.timer);
		this.stops.forEach((stop) => stop());
		this.stops.length = 0;
		this.view.containerEl.querySelectorAll(`.${PDF_LAYER}`).forEach((layer) => layer.remove());
		this.painted.clear();
	}

	// A note changed somewhere. Obsidian sends several messages for one change.
	soon(): void {
		if (this.timer !== null || this.stopped) return;
		this.timer = window.setTimeout(() => {
			this.timer = null;
			this.show();
		}, WAIT_MS);
	}

	// The pages and the small box show the highlights as the notes are now.
	show(): void {
		const isOn = this.plugin.settings.books.showHighlights;
		const now = isOn ? bookHighlights(this.plugin.app, this.file.path, pdfWordsIn) : [];
		if (JSON.stringify(now) !== JSON.stringify(this.highlights)) {
			this.highlights = now;
			this.paint();
		}
		this.box?.update(new Map(now.map(({ note, color }) => [note, color])));
	}

	// Paint this page, or every page that is drawn now.
	private paint(only?: number): void {
		for (const pageEl of this.painted.keys()) if (!pageEl.isConnected) this.painted.delete(pageEl);
		if (this.highlights.length === 0 && this.painted.size === 0) return;
		try {
			for (const page of drawnPdfPages(this.view)) if (only === undefined || page.page === only) this.paintPage(page);
		} catch (error) {
			console.warn("Ob Reader couldn't paint the highlights of a PDF page", error);
		}
	}

	private paintPage({ page, pageEl, left, top, width, height }: PdfPageOnScreen): void {
		const doc = pageEl.ownerDocument;
		const painted: Painted[] = [];
		const layer = doc.createElementNS(SVG, "svg");
		layer.setAttribute("class", PDF_LAYER);
		// The drawing grows with the page while you zoom, until the page is drawn again.
		layer.setAttribute("viewBox", `0 0 ${width} ${height}`);
		layer.setAttribute("preserveAspectRatio", "none");
		for (const { note, page: itsPage, selection, words, color } of this.highlights) {
			if (itsPage !== page) continue;
			const found = wordsOnPdfPage(pageEl, selection);
			// Other words are there now: better no color than a wrong one (spec §4).
			if (found.rects.length === 0 || (words !== null && wordsCheck(found.text) !== words)) continue;
			const onPage = found.rects.map((rect) => ({ left: rect.left - left, top: rect.top - top, width: rect.width, height: rect.height }));
			const boxes = found.turned === 0 ? joinGaps(onPage) : onPage;
			layer.append(drawHighlight(doc, boxes, colorValue(color), found.turned));
			painted.push({ note, boxes, width });
		}
		putPdfLayer(pageEl, painted.length > 0 ? layer : null);
		if (painted.length > 0) this.painted.set(pageEl, painted);
		else this.painted.delete(pageEl);
	}

	// --- The small box (spec §8) ---

	private pressed(event: PointerEvent): void {
		this.press = {
			x: event.screenX,
			y: event.screenY,
			closedPanel: this.view.containerEl.querySelector(":scope > .ob-reader-panel") !== null,
			boxOf: this.box?.paths.join("\n") ?? "",
		};
		this.opening++;
	}

	// A plain click on a page (spec §8.4). On painted words: their small box. Not when the press only closed
	// a panel, or the box of these same words.
	private clicked(event: MouseEvent): void {
		const moved = Math.hypot(event.screenX - this.press.x, event.screenY - this.press.y);
		const keys = event.ctrlKey || event.altKey || event.metaKey || event.shiftKey;
		if (event.button !== 0 || event.detail > 1 || keys || moved > DRAG_PX || this.press.closedPanel) return;
		const found = this.highlightsAt(event);
		if (!found || this.press.boxOf === found.notes.join("\n")) return;
		const opening = ++this.opening;
		const tab = { host: this.view.containerEl, areaEl: pdfPagesArea(this.view), leaf: this.leaf };
		void openHighlightBox(this.plugin.app, tab, found, found.notes, {
			repaint: () => this.show(),
			closed: () => (this.box = null),
			wanted: () => opening === this.opening && !this.stopped,
		}).then((box) => {
			if (box) this.box = box;
		});
	}

	// The notes under a click, the one on top first, and the line of text you clicked.
	private highlightsAt(event: MouseEvent): { notes: string[]; line: { left: number; top: number; right: number; bottom: number }; x: number } | null {
		const pageEl = pdfPageUnder(event);
		const painted = pageEl && this.painted.get(pageEl);
		if (!painted) return null;
		const { clientX: x, clientY: y } = event;
		const corner = pageEl.getBoundingClientRect();
		const notes: string[] = [];
		let line: { left: number; top: number; right: number; bottom: number } | null = null;
		for (const { note, boxes, width } of painted) {
			const scale = pageEl.clientWidth / width;
			const onScreen = boxes.map((box) => {
				const left = corner.left + pageEl.clientLeft + box.left * scale;
				const top = corner.top + pageEl.clientTop + box.top * scale;
				return { left, top, right: left + box.width * scale, bottom: top + box.height * scale };
			});
			const hit = onScreen.find((box) => x >= box.left && x < box.right && y >= box.top && y < box.bottom);
			if (!hit) continue;
			notes.unshift(note);
			line = hit;
		}
		return line && { notes, line, x };
	}

	// What closes the small box: spec §8.3.
	closeBox(): void {
		this.opening++;
		this.box?.close();
	}

	// Esc: first the box's question goes, then the box.
	private key(event: KeyboardEvent): void {
		if (event.key !== "Escape" || !this.box) return;
		const target = event.target as Element | null;
		const isHere = target === this.view.containerEl.ownerDocument.body || this.view.containerEl.contains(target);
		if (!isHere || target?.closest(".ob-reader-note-box")) return; // the floating box has its own Esc
		event.preventDefault();
		event.stopPropagation();
		this.box.escape();
	}

	private resized(): void {
		const { clientWidth, clientHeight } = this.view.containerEl;
		const size = `${clientWidth} ${clientHeight}`;
		if (size === this.size) return;
		this.size = size;
		this.closeBox();
		if (clientWidth > 0) this.paint();
	}

	private listen(target: HTMLElement | Document | Window, name: string, listener: (event: Event) => void): void {
		target.addEventListener(name, listener, { capture: true, passive: name === "scroll" });
		this.stops.push(() => target.removeEventListener(name, listener, true));
	}
}
