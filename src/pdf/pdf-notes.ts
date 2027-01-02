// Excerpt notes from PDFs (stage 4.8 step 3, spec §3.2, §3.3): the 📝 button by words selected in a
// Shelf PDF tab (Obsidian's own PDF view), and in the Page text tab (right sidebar). 📝, or the
// command "New excerpt note from the selection", opens the same floating box as Plain view
// (notes/note-file.ts, notes/note-box.ts).
//
// - In a PDF tab: the words and their place come from pdf-tab.ts (the only file that reads
//   Obsidian's PDF internals). The place is "Page N", the link `#page=N&selection=…` (Obsidian's own
//   form: it opens the PDF at those words, marked), or `#page=N` when the numbers can't be worked
//   out. The quote's line ends are joined (pdf-quote.ts). Since stage 4.9 the words' fingerprint is
//   in the link too, and the tab's Painted highlights are here (pdf-highlights.ts).
// - In the Page text tab: the words are the Page text (AI-read, not in the PDF itself), so the link
//   is `#page=N` and the quote keeps its paragraphs.
// - A PDF that isn't on the Shelf gets nothing (as in stage 4.7).
//
// The PDF page is not an iframe: the selection is the tab's own window's selection (a popout window
// has its own), heard with "selectionchange" on its document.

import { type FileView, ItemView, Notice, type TFile, type View, type WorkspaceLeaf } from "obsidian";
import type ObReaderPlugin from "../main";
import { pdfPlaceSubpath, wordsCheck } from "../notes/exact-place";
import { closeNoteBox } from "../notes/note-box";
import { startExcerptNote } from "../notes/note-file";
import { SelectButton } from "../notes/select-button";
import { TEXTS } from "../texts";
import { PDF_VIEW_TYPE, type PdfTabSelection, pdfViewIn, readPdfSelection } from "./pdf-tab";
import { isShelfPdf } from "./pdf-open";
import { joinPdfLines } from "./pdf-quote";
import { PdfTabHighlights } from "./pdf-highlights";

// How long the selection must stay the same before 📝 shows (as in Plain view).
const SETTLE_MS = 250;

// --- Shelf PDF tabs ---

export class PdfNotes {
	// The Shelf PDF tabs followed now.
	private tabs = new Map<WorkspaceLeaf, PdfTabNotes>();

	constructor(private readonly plugin: ObReaderPlugin) {
		const { workspace } = plugin.app;
		workspace.onLayoutReady(() => this.look());
		plugin.registerEvent(workspace.on("file-open", () => this.look()));
		plugin.registerEvent(workspace.on("layout-change", () => this.look()));
		// Stage 4.9 (spec §3): a note may have changed: the Painted highlights follow (as in Plain view).
		const { metadataCache, vault } = plugin.app;
		const soon = () => this.tabs.forEach((tab) => tab.highlights.soon());
		plugin.registerEvent(metadataCache.on("changed", soon));
		plugin.registerEvent(metadataCache.on("deleted", soon));
		plugin.registerEvent(metadataCache.on("resolved", soon));
		plugin.registerEvent(vault.on("rename", soon));
		// Ob Reader stops (Hot-Reload): 📝, the boxes and the listeners go.
		plugin.register(() => {
			this.tabs.forEach((tab) => tab.stop());
			this.tabs.clear();
		});
	}

	// Follow every PDF tab showing a Shelf PDF now (also called when the Shelf changes); let go of
	// the others. A tab moved to another window is followed again there.
	look(): void {
		const seen = new Set<WorkspaceLeaf>();
		for (const leaf of this.plugin.app.workspace.getLeavesOfType(PDF_VIEW_TYPE)) {
			const view = pdfViewIn(leaf);
			const file = (view as FileView | null)?.file ?? null;
			if (!view || !file || !isShelfPdf(this.plugin, file)) continue;
			seen.add(leaf);
			const tab = this.tabs.get(leaf);
			if (tab && tab.view === view && tab.file === file && tab.doc === view.containerEl.ownerDocument) continue;
			tab?.stop();
			this.tabs.set(leaf, new PdfTabNotes(this.plugin, leaf, view, file));
		}
		this.tabs.forEach((tab, leaf) => {
			if (seen.has(leaf)) return;
			tab.stop();
			this.tabs.delete(leaf);
		});
	}

	// "Show highlights" was turned on or off (stage 4.9, spec §10).
	applySettings(): void {
		this.tabs.forEach((tab) => tab.highlights.show());
	}

	// The command: does this tab (the one used last) show a Shelf PDF?
	canMakeExcerpt(leaf: WorkspaceLeaf): boolean {
		return this.tabs.has(leaf);
	}

	// The command: the box for the words selected in this PDF tab; none: "Select some words first."
	newExcerptNote(leaf: WorkspaceLeaf): void {
		this.tabs.get(leaf)?.newExcerptNote();
	}
}

// One PDF tab showing a Shelf PDF: its 📝 and its Painted highlights.
class PdfTabNotes {
	readonly doc: Document;
	readonly highlights: PdfTabHighlights;
	private readonly button = new SelectButton();
	private timer: number | null = null;
	private readonly stops: (() => void)[] = [];

	constructor(
		private readonly plugin: ObReaderPlugin,
		leaf: WorkspaceLeaf,
		readonly view: View,
		readonly file: TFile,
	) {
		this.doc = view.containerEl.ownerDocument;
		const changed = () => this.soon();
		this.doc.addEventListener("selectionchange", changed);
		this.stops.push(() => this.doc.removeEventListener("selectionchange", changed));
		// Scrolling moves the words: 📝 goes, and comes back by them when the scrolling stops. (Scroll
		// events don't bubble, so they're heard on the way down, "capture".)
		const scrolled = () => {
			this.button.hide();
			this.soon();
		};
		const element = view.containerEl;
		element.addEventListener("scroll", scrolled, { capture: true, passive: true });
		this.stops.push(() => element.removeEventListener("scroll", scrolled, true));
		this.highlights = new PdfTabHighlights(plugin, leaf, view, file);
	}

	// The tab closes, shows another file, or Ob Reader stops: 📝 and the box go (spec §4.2: closing
	// a tab doesn't ask).
	stop(): void {
		this.stops.forEach((stop) => stop());
		this.stops.length = 0;
		this.hideButton();
		this.highlights.stop();
		closeNoteBox(this.view.containerEl);
	}

	newExcerptNote(): void {
		const selected = readPdfSelection(this.view);
		if (!selected) {
			new Notice(TEXTS.selectWordsFirst);
			return;
		}
		this.excerpt(selected);
	}

	private soon(): void {
		if (this.timer !== null) window.clearTimeout(this.timer);
		this.timer = window.setTimeout(() => {
			this.timer = null;
			this.place();
		}, SETTLE_MS);
	}

	// 📝 by the selected words, inside the tab; none selected here: no 📝.
	private place(): void {
		const selected = readPdfSelection(this.view);
		if (!selected?.rect) {
			this.button.hide();
			return;
		}
		this.button.show(this.doc, selected.rect, screenRectOf(this.view instanceof ItemView ? this.view.contentEl : this.view.containerEl), () => this.excerpt(selected));
	}

	private hideButton(): void {
		if (this.timer !== null) window.clearTimeout(this.timer);
		this.timer = null;
		this.button.hide();
	}

	private excerpt(selected: PdfTabSelection): void {
		this.hideButton();
		this.highlights.closeBox();
		void startExcerptNote(this.plugin, this.view.containerEl, this.file, {
			text: joinPdfLines(selected.text),
			place: TEXTS.pageTextPageName(selected.page),
			subpath: pdfPlaceSubpath(selected.page, selected.numbers, selected.words === null ? null : wordsCheck(selected.words)),
		});
	}
}

// --- The Page text tab (spec §3.3) ---

// 📝 in the Page text tab (pdf/page-text-view.ts makes one). "shown" says which PDF and page the
// tab shows now; "textEl" is where the Page text's paragraphs are (null: no text shown).
export class PageTextNotes {
	private readonly button = new SelectButton();
	private timer: number | null = null;

	constructor(
		private readonly plugin: ObReaderPlugin,
		private readonly view: ItemView,
		private readonly shown: () => { file: TFile; page: number; textEl: HTMLElement | null } | null,
	) {
		const doc = view.containerEl.ownerDocument;
		view.registerDomEvent(doc, "selectionchange", () => this.soon());
		view.registerDomEvent(
			view.contentEl,
			"scroll",
			() => {
				this.button.hide();
				this.soon();
			},
			{ capture: true, passive: true },
		);
	}

	// The tab shows a Page text you could select words in (the command asks).
	canMakeExcerpt(): boolean {
		return this.shown()?.textEl != null;
	}

	// The command: the box for the words selected in the tab; none: "Select some words first."
	newExcerptNote(): void {
		const selected = this.selection();
		if (!selected) {
			new Notice(TEXTS.selectWordsFirst);
			return;
		}
		this.excerpt(selected.text);
	}

	// The tab draws again (another page) or closes: 📝 goes. close: the box goes too.
	hide(close = false): void {
		if (this.timer !== null) window.clearTimeout(this.timer);
		this.timer = null;
		this.button.hide();
		if (close) closeNoteBox(this.view.containerEl);
	}

	// The words selected in the Page text (its paragraphs kept), and where they are on screen.
	private selection(): { text: string; rect: DOMRect } | null {
		const textEl = this.shown()?.textEl;
		const selected = this.view.containerEl.ownerDocument.defaultView?.getSelection();
		if (!textEl || !selected || selected.rangeCount === 0 || selected.isCollapsed) return null;
		const range = selected.getRangeAt(0);
		if (!textEl.contains(range.startContainer)) return null;
		const text = selected.toString().trim().replace(/\n{3,}/g, "\n\n");
		return text === "" ? null : { text, rect: range.getBoundingClientRect() };
	}

	private soon(): void {
		if (this.timer !== null) window.clearTimeout(this.timer);
		this.timer = window.setTimeout(() => {
			this.timer = null;
			this.place();
		}, SETTLE_MS);
	}

	private place(): void {
		const selected = this.selection();
		if (!selected || (selected.rect.width === 0 && selected.rect.height === 0)) {
			this.button.hide();
			return;
		}
		const doc = this.view.containerEl.ownerDocument;
		this.button.show(doc, selected.rect, screenRectOf(this.view.contentEl), () => this.excerpt(selected.text));
	}

	private excerpt(text: string): void {
		const shown = this.shown();
		this.hide();
		if (!shown) return;
		void startExcerptNote(this.plugin, this.view.containerEl, shown.file, {
			text,
			place: TEXTS.pageTextPageName(shown.page),
			subpath: pdfPlaceSubpath(shown.page, null),
		});
	}
}

function screenRectOf(element: HTMLElement): { left: number; top: number; right: number; bottom: number } {
	const box = element.getBoundingClientRect();
	return { left: box.left, top: box.top, right: box.right, bottom: box.bottom };
}
