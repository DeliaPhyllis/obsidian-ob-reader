// Reading time and your page in a Shelf PDF (stage 4.7, spec §6).
//
// Each tab of Obsidian's own PDF view showing a Shelf PDF gets a PdfTabReading: one reading session
// (records/reading-session.ts, the same ReadingTracker as Plain view's), fed by
//   - clicks, wheel and keys in the tab ("you are reading"), and
//   - page changes (pdf-tab.ts): Pages read (pdf-progress.ts) and the PDF's Bookmark.
// The rules are Plain view's "really reading" rules (2a spec §12): time counts while the tab is in
// front and Obsidian is the window in front, up to 2 minutes after your last click, scroll, key or
// page turn; 10 minutes with none = a break, and the row is written. Rows say View "Plain view"
// (Reading time), with Pages read.
//
// Words read (stage 11.5 step 3, spec §4.2): each page passed is read in the background, one page
// at a time, once you've stopped turning pages for a moment (READ_AFTER_MS), with Ob Reader's own
// copy of the PDF (PdfPages; Obsidian's view is never asked): its text layer → counted. A page with
// none (scanned) uses its Page text, if an engine read it; else it's guessed (Words estimated) from
// this PDF's average, else 250 (records/estimate-words.ts). Each page is read once per tab. A page
// not read yet when the row is made is guessed. Turning pages never waits for any of it.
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
import { pdfPageOfKey, pdfPagesPassed, pdfPlace } from "./pdf-progress";
import { isShelfPdf } from "./pdf-open";
import { PdfPages } from "./pdf-pages";
import { PagePause, countWords } from "../records/plain-reading";
import { type WordsCount, pageTextWords, pdfSessionWords } from "../records/estimate-words";

// Pages are read only after this long with no page turn (the risky check, spec §13.1).
const READ_AFTER_MS = 1000;
// Ob Reader's own copy of the PDF is closed after this long with nothing to read (memory).
const CLOSE_AFTER_MS = 2 * 60 * 1000;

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
			if (tab.file.path !== path) return;
			tab.endReading();
			tab.forgetWords(); // counted with the old language's word cutter
		});
	}
}

// One PDF tab showing a Shelf PDF.
class PdfTabReading {
	private tracker: ReadingTracker | null = null;
	private page: PdfTabPage | null = null; // the page on screen, as last heard
	private pagePause = new PagePause(Date.now()); // did you stop on it? (stage 11.5 step 3)
	private touched = false; // a click, the wheel or a key in this tab since it was followed
	private stops: (() => void)[] = [];
	private stopped = false;

	// Stage 11.5 step 3: the words of the pages passed (see the top of this file).
	private pageWords = new Map<number, number | null>(); // page → text layer words; null = none
	private toRead: number[] = []; // pages passed, waiting to be read
	private reading = false; // reading them now
	private lastTurnMs = 0;
	private readTimer = 0;
	private closeTimer = 0;
	private pdf: PdfPages | null = null; // Ob Reader's own copy, opened when first needed
	private pdfFailed = false; // it couldn't be opened: every page is guessed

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
		this.pagePause.restart(Date.now());
		const stop = onPdfPageChange(this.view, (page) => this.pageChanged(page));
		if (stop) this.stops.push(stop);
	}

	stop(): void {
		this.stopped = true;
		this.stops.forEach((stop) => stop());
		this.stops = [];
		window.clearTimeout(this.readTimer);
		this.closePdf();
	}

	// You clicked, rolled the wheel or pressed a key in the tab.
	private activity(): void {
		this.pagePause.action(Date.now());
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
		const quick = this.pagePause.turnedAway(Date.now());
		if (!this.touched) return;
		if (!isShelfPdf(this.plugin, this.file)) return;
		this.plugin.fileRecords.setPdfPlace(this.file.path, pdfPlace(page, shown.pages, shown.twoPages));
		const tracker = this.startReading();
		if (!tracker) return;
		const now = Date.now();
		const pages = pdfPagesPassed(before, page, shown.pages, shown.twoPages, quick);
		this.log([...tracker.setInFront(now, this.isInFront()), ...tracker.movedPast(now, { pages, paragraphs: [] })]);
		this.lastTurnMs = now;
		for (const { key } of pages) {
			const passed = pdfPageOfKey(key);
			if (passed !== null && !this.pageWords.has(passed) && !this.toRead.includes(passed)) this.toRead.push(passed);
		}
		if (this.toRead.length > 0) this.readSoon();
	}

	// --- Stage 11.5 step 3: Words read (spec §4.2) ---

	// Read the waiting pages once you've stopped turning pages for a moment.
	private readSoon(): void {
		window.clearTimeout(this.readTimer);
		this.readTimer = window.setTimeout(() => void this.readWaiting(), READ_AFTER_MS);
	}

	// One page at a time, each after a calm moment; a page turn meanwhile makes it wait again.
	private async readWaiting(): Promise<void> {
		if (this.reading || this.stopped) return;
		this.reading = true;
		window.clearTimeout(this.closeTimer);
		try {
			for (;;) {
				if (this.stopped) return;
				const calm = Date.now() - this.lastTurnMs;
				if (calm < READ_AFTER_MS) {
					await new Promise((resolve) => window.setTimeout(resolve, READ_AFTER_MS - calm));
					continue;
				}
				const page = this.toRead.shift();
				if (page === undefined) break;
				if (this.pageWords.has(page)) continue;
				this.pageWords.set(page, await this.textLayerWords(page));
			}
		} finally {
			this.reading = false;
		}
		this.closeTimer = window.setTimeout(() => this.closePdf(), CLOSE_AFTER_MS);
	}

	// Page `page`'s text layer, counted; null when it has none (scanned) or it can't be read.
	private async textLayerWords(page: number): Promise<number | null> {
		if (this.pdfFailed) return null;
		try {
			this.pdf ??= await PdfPages.open(this.plugin.app, this.file);
		} catch (error) {
			console.warn("Ob Reader couldn't open the PDF to count its words", error);
			this.pdfFailed = true;
			return null;
		}
		if (this.stopped) return null;
		try {
			const text = await this.pdf.pageText(page);
			return text ? countWords(text, this.languageCode()) : null;
		} catch (error) {
			console.warn("Ob Reader couldn't read a PDF page's text", error);
			return null;
		}
	}

	// The pages counted so far are counted again when passed (a new language).
	forgetWords(): void {
		this.pageWords.clear();
	}

	private closePdf(): void {
		window.clearTimeout(this.closeTimer);
		const pdf = this.pdf;
		this.pdf = null;
		if (pdf) void pdf.close();
	}

	// The session's Words read and Words estimated, from the keys of the pages passed (asked when
	// the row is made, and every 15 seconds for data.json). The Page text file is read only when
	// a passed page has no text layer.
	private sessionWords(pageKeys: readonly string[]): WordsCount {
		const passed = pageKeys.map(pdfPageOfKey).filter((page): page is number => page !== null);
		const needsPageText = passed.some((page) => (this.pageWords.get(page) ?? null) === null);
		return pdfSessionWords(passed, this.pageWords, needsPageText ? this.pageTextWords() : new Map());
	}

	// The pages in this PDF's Page text file, counted (none when it has no file).
	private pageTextWords(): Map<number, number> {
		try {
			const text = this.plugin.pageTexts.load(this.file.path, this.file.basename);
			return pageTextWords(text.pages, this.languageCode());
		} catch (error) {
			console.warn("Ob Reader couldn't read the PDF's Page text", error);
			return new Map();
		}
	}

	private languageCode(): string {
		return this.plugin.fileRecords.languageOf(this.file.path) ?? "";
	}

	// This tab's session, made when you first do something (only for a Shelf PDF). Its rows: View
	// "Plain view", the PDF's language (empty while it's Not set), Words read and Words estimated
	// from the pages passed (sessionWords).
	private startReading(): ReadingTracker | null {
		if (this.tracker) return this.tracker;
		if (!isShelfPdf(this.plugin, this.file)) return null;
		const { fileRecords, languages } = this.plugin;
		const kind = readingKind(VIEWS.plainView, fileRecords.languageOf(this.file.path) ?? "", languages);
		this.tracker = new ReadingTracker(this.file.path, kind, this.isInFront(), (keys) => this.sessionWords(keys));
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
