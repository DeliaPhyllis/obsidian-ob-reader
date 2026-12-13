// Reading time and your page in a Shelf PDF (stage 4.7, spec §6).
//
// Each tab of Obsidian's own PDF view showing a Shelf PDF gets a PdfTabReading: one reading session
// (records/reading-session.ts, the same ReadingTracker as Plain view's), fed by
//   - clicks, wheel and keys in the tab ("you are reading"), and
//   - page changes (pdf-tab.ts): Pages read (pdf-progress.ts) and the PDF's Bookmark.
// The rules are Plain view's "really reading" rules (2a spec §12): time counts while the tab is in
// front and Obsidian is the window in front, up to 2 minutes after your last click, scroll, key or
// page turn; 10 minutes with none = a break, and the row is written. Rows say View "Plain view"
// (Reading time), with Pages read and Words read empty.
//
// Nothing counts or is saved before you touch the tab (a click, the wheel or a key in it): opening
// a PDF, Obsidian putting a tab back at start, or the PDF moving to a link's page isn't reading, and
// mustn't move your page (like Plain view: "a Bookmark is saved only after a real move").
//
// If a later Obsidian hides the page number (pdf-tab.ts gives null), minutes still count, Pages read
// stays 0 and no Bookmark is saved (spec §6.2).
//
// Only Shelf PDFs (isShelfPdf): a PDF that isn't on the Shelf gets nothing, not even listeners.

import type { FileView, TFile, View, WorkspaceLeaf } from "obsidian";
import type ObReaderPlugin from "../main";
import { type LogRow, type SessionSnapshot, ReadingTracker } from "../records/reading-session";
import { VIEWS, readingKind } from "../records/reading-log";
import { renamedPath } from "../words/sentence-list";
import { PDF_VIEW_TYPE, type PdfTabPage, onPdfActivity, onPdfPageChange, pdfViewIn, readPdfPage, whenPdfReady } from "./pdf-tab";
import { pdfPagesPassed, pdfPlace } from "./pdf-progress";
import { isShelfPdf } from "./pdf-open";

export class PdfReading {
	// The Shelf PDF tabs followed now.
	private tabs = new Map<WorkspaceLeaf, PdfTabReading>();

	constructor(private readonly plugin: ObReaderPlugin) {
		const { workspace } = plugin.app;
		workspace.onLayoutReady(() => this.look());
		// A tab shows another file, opens or closes, or moves (official events).
		plugin.registerEvent(workspace.on("file-open", () => this.look()));
		plugin.registerEvent(workspace.on("layout-change", () => this.look()));
		// Ob Reader stops (Hot-Reload): the listeners go. (The sessions end before, in endAll.)
		plugin.register(() => {
			this.tabs.forEach((tab) => tab.stop());
			this.tabs.clear();
		});
	}

	// Follow every PDF tab that shows a Shelf PDF now; let go of the others (their session ends).
	look(): void {
		const seen = new Set<WorkspaceLeaf>();
		for (const leaf of this.plugin.app.workspace.getLeavesOfType(PDF_VIEW_TYPE)) {
			const view = pdfViewIn(leaf);
			const file = (view as FileView | null)?.file ?? null;
			if (!view || !file || !isShelfPdf(this.plugin, file)) continue;
			const tab = this.tabs.get(leaf);
			if (tab && tab.view === view && tab.file === file) {
				seen.add(leaf);
				continue;
			}
			if (tab) this.letGo(leaf, tab);
			this.tabs.set(leaf, new PdfTabReading(this.plugin, leaf, view, file));
			seen.add(leaf);
		}
		this.tabs.forEach((tab, leaf) => {
			if (!seen.has(leaf)) this.letGo(leaf, tab);
		});
	}

	private letGo(leaf: WorkspaceLeaf, tab: PdfTabReading): void {
		tab.endReading();
		tab.stop();
		this.tabs.delete(leaf);
	}

	// The same calls the plugin makes to each Plain view (main.ts, the Reading log).
	frontChanged(): void {
		this.tabs.forEach((tab) => tab.frontChanged());
	}

	readingTick(): void {
		this.tabs.forEach((tab) => tab.readingTick());
	}

	snapshots(): SessionSnapshot[] {
		const snapshots: SessionSnapshot[] = [];
		this.tabs.forEach((tab) => {
			const snapshot = tab.readingSnapshot();
			if (snapshot) snapshots.push(snapshot);
		});
		return snapshots;
	}

	endAll(): void {
		this.tabs.forEach((tab) => tab.endReading());
	}

	renamed(oldPath: string, newPath: string): void {
		this.tabs.forEach((tab) => tab.readingTextRenamed(oldPath, newPath));
	}

	// A PDF's language was saved (the box, or Change language…): its session ends, its row with the
	// old language; the next thing you do starts one with the new language (as Plain view, 2a §12.5).
	languageSaved(path: string): void {
		this.tabs.forEach((tab) => {
			if (tab.file.path === path) tab.endReading();
		});
	}
}

// One PDF tab showing a Shelf PDF.
class PdfTabReading {
	private tracker: ReadingTracker | null = null;
	private page: PdfTabPage | null = null; // the page on screen, as last heard
	private touched = false; // a click, the wheel or a key in this tab since it was followed
	private stops: (() => void)[] = [];
	private stopped = false;

	constructor(
		private readonly plugin: ObReaderPlugin,
		readonly leaf: WorkspaceLeaf,
		readonly view: View,
		readonly file: TFile,
	) {
		this.stops.push(onPdfActivity(view, () => this.activity()));
		void this.listenToPages();
	}

	// When the PDF part is ready: the page on screen, and its changes from now on.
	private async listenToPages(): Promise<void> {
		if (!(await whenPdfReady(this.view)) || this.stopped) return;
		this.page = readPdfPage(this.view);
		const stop = onPdfPageChange(this.view, (page) => this.pageChanged(page));
		if (stop) this.stops.push(stop);
	}

	stop(): void {
		this.stopped = true;
		this.stops.forEach((stop) => stop());
		this.stops = [];
	}

	// You clicked, rolled the wheel or pressed a key in the tab.
	private activity(): void {
		this.touched = true;
		const tracker = this.startReading();
		if (!tracker) return;
		const now = Date.now();
		this.log([...tracker.setInFront(now, this.isInFront()), ...tracker.activity(now)]);
	}

	// The page number changed (pagechanging): Pages read and the Bookmark.
	private pageChanged(page: number): void {
		const before = this.page?.page ?? null;
		const read = readPdfPage(this.view);
		if (!read) return;
		const shown = { ...read, page };
		this.page = shown;
		if (!this.touched) return;
		if (!isShelfPdf(this.plugin, this.file)) return;
		this.plugin.fileRecords.setPdfPlace(this.file.path, pdfPlace(page, shown.pages, shown.twoPages));
		const tracker = this.startReading();
		if (!tracker) return;
		const now = Date.now();
		const pages = pdfPagesPassed(before, page, shown.pages, shown.twoPages);
		this.log([...tracker.setInFront(now, this.isInFront()), ...tracker.movedPast(now, { pages, paragraphs: [] })]);
	}

	// This tab's session, made when you first do something (only for a Shelf PDF). Its rows: View
	// "Plain view", the PDF's language (empty while it's Not set), Words read empty.
	private startReading(): ReadingTracker | null {
		if (this.tracker) return this.tracker;
		if (!isShelfPdf(this.plugin, this.file)) return null;
		const { fileRecords, languages } = this.plugin;
		const kind = readingKind(VIEWS.plainView, fileRecords.languageOf(this.file.path) ?? "", languages);
		this.tracker = new ReadingTracker(this.file.path, kind, this.isInFront(), false);
		return this.tracker;
	}

	// Is this tab in front, in the Obsidian window in front? (As Plain view asks.)
	private isInFront(): boolean {
		return this.plugin.app.workspace.getMostRecentLeaf() === this.leaf && this.view.containerEl.ownerDocument.hasFocus();
	}

	frontChanged(): void {
		this.log(this.tracker?.setInFront(Date.now(), this.isInFront()) ?? []);
	}

	readingTick(): void {
		this.log(this.tracker?.tick(Date.now()) ?? []);
	}

	readingSnapshot(): SessionSnapshot | null {
		return this.tracker?.snapshot() ?? null;
	}

	// The session ends now (the tab closes or shows another file, the language changed, Obsidian quits).
	endReading(): void {
		this.log(this.tracker?.end(Date.now()) ?? []);
		this.tracker = null;
	}

	readingTextRenamed(oldPath: string, newPath: string): void {
		const tracker = this.tracker;
		if (tracker) tracker.rename(renamedPath(tracker.filePath, oldPath, newPath));
	}

	private log(rows: LogRow[]): void {
		if (rows.length > 0) this.plugin.logReading(rows);
	}
}
