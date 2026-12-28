// The Reader: Ob Reader's own page, shown in a tab.
//
// In Obsidian, a "leaf" (叶子) is one tab or panel, like a picture frame.
// A "view" (视图) is the picture inside it: how that tab shows its content.
// The Reader is our own kind of view.

import { FileView, Notice, Scope, TFile, WorkspaceLeaf, debounce, setIcon, setTooltip } from "obsidian";
import type ObReaderPlugin from "../main";
import { pageWithBlock, splitIntoPages } from "../books/pages";
import { WORDS_PER_PAGE } from "../settings";
import { TextBlock, readTextBlocks } from "../books/text-blocks";
import type { Token } from "../words/tokenizer";
import { ENGLISH, type LanguageRecord } from "../language-records";
import { STATUSES, STATUS_CLASSES, statusClass } from "../words/statuses";
import { NEW_ONLY, UNFAMILIAR, barShare, countStatuses, differentWords, newWordShare, wordCount, wordsWithStatus } from "./count-bar";
import { newWordsOnPage } from "../words/finish-page";
import { type ClickedWord, sentenceAround } from "../words/sentences";
import { contextAround } from "../tools/translate";
import { type LogRow, type ReadBlock, type SessionSnapshot, ReadingTracker } from "../records/reading-session";
import { VIEWS, readingKind } from "../records/reading-log";
import { renamedPath } from "../words/sentence-list";
import { PLAIN_VIEW_EXTENSIONS, isTypingIn } from "./plain-view";
import { READER_EXTRA_KEYS, READER_KEYS, type ReaderExtraKey, type ReaderKey, type ReaderPlace, isEndOfAll, keyScrollsFirst, whereTo } from "../reader/reader-moving";
import { READER_BOOK_EXTENSIONS } from "../records/last-view";
import { type ContentsItem, problemOf } from "../books/foliate";
import type { ReaderBookShown } from "../reader/reader-book";
import { readBook, tokensOf } from "../reader/read-book";
import { type ComicSyncPlace, type SyncTarget, comicSyncPlace, syncTarget } from "../reader/sync-place";
import { txtRule } from "../books/txt-book";
import {
	type BookStamps,
	bookFraction,
	comicPageToOpen,
	makeBookmark,
	makeComicBookmark,
	placeAtFraction,
	placeToOpen,
	readerRule,
} from "../reader/reader-bookmark";
import { drawContents } from "./plain-panels";
import { ContentsPanel } from "./contents-panel";
import { newFolds } from "./contents-rows";
import { doneItems, donePages, doneTexts, hasNewWord } from "../reader/chapters-done";
import { TOOLTIP_DELAY_MS } from "./tooltips";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";
import { type CbzComic, openCbz } from "../books/cbz-loader";
import { ComicSide } from "../comics/comic-side";
import {
	type BubbleChange,
	type SavedBubble,
	type SavedPage,
	bubbleBlocks,
	bubbleChange,
	fixedBubbleCount,
	pageOf,
	withBubbleAdded,
	withBubbleMovedTo,
	withBubbleText,
	withPage,
	undoneBubbleChange,
} from "../comics/comic-text";
import { type PageReading, isPageBeingRead, readOpenPage } from "../comics/comic-reading";
import { comicReaderReady } from "../comics/page-request";
import { pagePlan } from "../comics/read-when";
import { askReadAgain } from "../comics/read-again-modal";
import { type BubbleEditor, drawBubbleEditor } from "../comics/bubble-editor";
import { ViewAudio } from "../audio/player-bar";

// Stage 4 (spec §8): a comic (CBZ) in the Reader. One comic page is one Text; the Reader's
// textIndex is the page (0 = the first). Its zip stays open while it's in the Reader.
// What "Sync reading progress" does (main.ts syncReadingProgress): a book's Chapter start, or (stage 4)
// a comic's page.
export type ReaderSync = { kind: "book"; file: TFile; target: SyncTarget } | { kind: "comic"; file: TFile; place: ComicSyncPlace };

interface OpenComic {
	file: TFile;
	cbz: CbzComic;
	side: ComicSide; // the picture side and the drag line; the text side is side.textPane
	reading: Map<number, Promise<PageReading>>; // pages being read now (the one on screen, the next one)
	bubbles: SavedBubble[]; // the page on screen's Bubbles, one per text block (for the outline)
	state: ComicState; // what the text side shows when there are no Bubbles
	// Stage 4, step 6 (spec §10): the Bubble being fixed, its text box, and the page being read
	// again (its number), if any.
	editing: BubbleEdit | null;
	editor: BubbleEditor | null;
	// Release 1.8.1 (spec §5): the page as it was when the box opened (its number, and the page from
	// the Comic text file), for Undo. null: no box open.
	editBefore: { index: number; page: SavedPage } | null;
	rereading: number | null;
}

// The Bubble being fixed: a saved one (its number), or (release 1.8.1 spec §3) a new one at the place
// "at" (0 = before the first; the Bubble count = at the end), with the text typed before ↑ ↓ moved it.
type BubbleEdit = number | { at: number; draft: string };

// spec §2, §5.3, §8.2: "Reading the text…", the "Tip: set up…" line, a failure with Try again, or
// the Bubbles ("ready"; none: "No text on this page."). Stage 4.1 (spec §3): "unread" = "This page
// hasn't been read yet." with Read this page and Read all pages (When a page is read: Only when I click).
type ComicState =
	| { kind: "reading" }
	| { kind: "tip" }
	| { kind: "failed"; message: string }
	| { kind: "unread" }
	| { kind: "ready" };

// "No pages" (step 14): after you stop scrolling, wait this long, then look which blocks you
// scrolled past (looking at every scroll would be slow on a long Text).
const SCROLL_CHECK_DELAY = 500;

// Stage 3 (spec §2): "Opening the book…" shows only when reading a book takes longer than this, so a
// small book shows no flash of text.
const OPENING_MESSAGE_DELAY = 300;

// Stage 5 step 5a: ☰ on the left waits this long after a change (asking a whole book's Statuses for ✓
// takes 10-20 ms, and Finish page or a quick → → → brings many changes at once).
const CONTENTS_DELAY = 100;

// Stage 3 (spec §6.3): a key on a tall Page scrolls this much of the screen, so the last lines you
// saw are still at the top.
const KEY_SCROLL_SHARE = 0.9;

// Release 1.8.1 (spec §4): ↑ ↓ scroll a zoomed comic picture this much of its side's height, Space
// (Shift + Space up) this much, as the browser's own keys do.
const PICTURE_STEP_SHARE = 0.1;
const PICTURE_SCREEN_SHARE = 0.9;

// A unique name for our kind of view. Obsidian uses it to find the Reader.
export const VIEW_TYPE_READER = "ob-reader-view";

// FileView is a view tied to one file. Obsidian tells it which file to show,
// and keeps track when the file is renamed or moved.
export class ReaderView extends FileView {
	private plugin: ObReaderPlugin;

	// The ✕ button at the top right of the Reader: back to the note, or to Plain view (stage 2a).
	private backButton: HTMLElement;
	// Stage 3 (spec §7): ☰ and its panel, left of ✕, only in a book.
	private contentsIcon: HTMLElement;
	private contentsPanel: ContentsPanel;
	// Stage 5 step 5a: which of ☰'s lines are folded in the open book.
	private contentsFolds = newFolds();
	// ☰ on the left drawn again a moment after a move or a Status change (its marked line and ✓).
	private contentsChanged = debounce(() => this.contentsPanel.redraw(), CONTENTS_DELAY, true);
	// Stage 3 (spec §10): ⟳ "Sync reading progress", between ☰ and ✕, only in a book (stage 4: a comic too).
	private syncIcon: HTMLElement;
	// Stage 4.5 (spec §4): 🎧 and the Player bar, under the whole page.
	private viewAudio: ViewAudio;

	// Stage 11 step 2 (spec §4.1): the open file's language, from its File record, set when the file
	// is put into the Reader. Its Dictionary, Word rules, Reading log row and .txt headings are used.
	private language: LanguageRecord = ENGLISH;
	// Stage 3 (spec §2, §3): a book (EPUB or .txt) is read whole when it opens, and shown one Text at
	// a time (one Chapter, or one Part of a long one). null: a note, or the book isn't read (yet).
	private book: ReaderBookShown | null = null;
	private textIndex = 0; // the book's Text on screen (0 = the first)
	// Stage 3.5 (spec §11): each Text's different Words, kept when the book opens, for ✓ in ☰.
	private bookWords: string[][] = [];
	private bookProblem: string | null = null; // "Ob Reader couldn't open this book: …"
	// Stage 4 (spec §8): a comic on screen. null: a note or a book (or the comic couldn't be opened).
	private comic: OpenComic | null = null;
	// Release 1.8.1 (spec §5): the last Bubble change's message, with its Undo (only the last one).
	private bubbleUndo: { notice: Notice; undo: () => void } | null = null;

	// What the Reader knows about the open Text (filled by loadText):
	private blocks: TextBlock[] = []; // its paragraphs, headings and list items
	// Stage 2a: a .txt that isn't saved in an encoding Ob Reader can read (spec §7.1).
	private notText = false;
	private blockTokens: Token[][] = []; // each block cut into Words and plain text
	private textWords = new Set<string>(); // every different Word in the whole Text, once each (step 7)
	private textWordCount = 0; // how many Words the whole Text has, repeats too (step 7)
	private pageStarts: number[] = [0]; // where each Page starts (see pages.ts)
	private pageIndex = 0; // the Page on screen (0 = the first)
	private selectedWordEl: HTMLElement | null = null; // the Word you clicked, with its thin outline
	private countBarEl: HTMLElement | null = null; // the Count bar under the title (step 7)
	private finishButtonEl: HTMLButtonElement | null = null; // the Finish page button (step 8)
	private blockEls: { index: number; el: HTMLElement }[] = []; // the blocks on screen (step 14)
	// The Reading log (step 14, spec §11): this Reader's reading session. null = no Text open.
	private tracker: ReadingTracker | null = null;
	// "No pages": look which blocks you scrolled past, a moment after you stop scrolling.
	private checkScrolledPast = debounce(() => this.logScrolledPast(), SCROLL_CHECK_DELAY, true);

	constructor(leaf: WorkspaceLeaf, plugin: ObReaderPlugin) {
		super(leaf);
		this.plugin = plugin;
		// "navigation" means: this is a normal tab in the middle, with Back/Forward history.
		this.navigation = true;
		this.backButton = this.addAction(ICONS.backToNote, TEXTS.backToNote, () => {
			void this.backToNote();
		});
		// addAction puts each new icon to the LEFT of the ones before, so this reads "☰ ⟳ ✕" (spec §5, §10).
		this.syncIcon = this.addAction(ICONS.sync, TEXTS.syncHelp, () => void this.plugin.syncReadingProgress(this));
		this.syncIcon.hide();
		this.contentsIcon = this.addAction(ICONS.contents, TEXTS.contentsPanel, () => this.contentsPanel.toggle());
		this.contentsIcon.hide();
		this.contentsPanel = new ContentsPanel(this.containerEl, this.contentsIcon, {
			draw: (panelEl) => this.drawContentsPanel(panelEl),
			keepPlace: () => this.keepPlace(),
			remember: (open) => {
				if (this.file && !isComic(this.file)) void this.plugin.rememberContentsOpen(open);
			},
			width: () => this.plugin.settings.contentsWidth,
			saveWidth: (width) => void this.plugin.rememberContentsWidth(width),
		});
		// Stage 4.5 (spec §4.1): 🎧, added last so it sits left of ☰: "🎧 ☰ ⟳ ✕". Shown on Shelf books.
		this.viewAudio = new ViewAudio(this, plugin);
		// Stage 3 (spec §6.3): the keys, in every Text (books and notes). A "scope" (按键范围) is
		// Obsidian's list of keys for the tab in front, as in Plain view: while the Reader is in front,
		// ← → Page Up Page Down Enter come here first. Every other key goes on to Obsidian.
		this.scope = new Scope(this.app.scope);
		for (const [key, readerKey] of Object.entries(READER_KEYS)) {
			this.scope.register([], key, () => {
				// Typing in a box (the Word card's meaning box, a search box…): the key is for the box.
				if (isTypingIn(this.contentEl.ownerDocument.activeElement)) return true;
				this.pressKey(readerKey);
				return false; // handled: the browser doesn't scroll or click by itself too
			});
		}
		// Stage 4.5 and release 1.8.1: ↑ ↓ Space Shift+Space Esc (READER_EXTRA_KEYS, pressExtraKey).
		// Each goes on to the browser when it has nothing to do here. The Word card has the same list.
		for (const { shift, key, extraKey } of READER_EXTRA_KEYS) {
			this.scope.register(shift ? ["Shift"] : [], key, () => {
				if (isTypingIn(this.contentEl.ownerDocument.activeElement)) return true;
				return !this.pressExtraKey(extraKey); // handled: the browser doesn't scroll or click too
			});
		}
	}

	// One of ↑ ↓ Space Shift+Space Esc, pressed here or (release 1.11.1) in the Word card after a
	// click on it. true: done; false: nothing to do here, so the key goes on as before.
	// - Space (stage 4.5 step 3): plays / pauses a book with Audio (ViewAudio.spaceKey).
	// - ↑ ↓, and Space with no Audio (Shift + Space: up) (release 1.8.1, spec §4): scroll a zoomed
	//   comic picture, wherever you clicked last.
	// - Esc (release 1.8.1, the human's change, spec §7): takes a Ctrl-zoomed comic picture back to
	//   the fit (a Bubble's box has its own Esc).
	pressExtraKey(key: ReaderExtraKey): boolean {
		switch (key) {
			case "up":
				return this.scrollZoomedPicture(-PICTURE_STEP_SHARE);
			case "down":
				return this.scrollZoomedPicture(PICTURE_STEP_SHARE);
			case "space":
				return this.viewAudio.spaceKey() || this.scrollZoomedPicture(PICTURE_SCREEN_SHARE);
			case "shiftSpace":
				return this.scrollZoomedPicture(-PICTURE_SCREEN_SHARE);
			case "escape": {
				const comic = this.comic;
				return comic !== null && comic.file === this.file && comic.side.resetCtrlZoom();
			}
		}
	}

	getViewType(): string {
		return VIEW_TYPE_READER;
	}

	// The icon on the tab.
	getIcon(): string {
		return ICONS.reader;
	}

	// The name on the tab: the file name without ".md" or ".txt".
	getDisplayText(): string {
		return this.file ? this.file.basename : TEXTS.readerTabNoFile;
	}

	// When you open another file in this tab (from the file list, a link…), Obsidian asks:
	// "can the Reader show it?" For a note the answer is no, so the note opens as a
	// normal note, and the Reader is only for the file you chose with 🎓 (step 5 fix).
	// Since stage 2a, a .txt opens in Plain view too (spec §10: the Reader keeps no file type).
	canAcceptExtension(_extension: string): boolean {
		return false;
	}

	// onload runs when the view starts.
	onload(): void {
		super.onload();
		// An event (事件) is a message from Obsidian: "something happened".
		// "modify" means a file was changed. If it's our Text, read it again.
		// registerEvent stops listening by itself when the Reader closes.
		this.registerEvent(
			this.app.vault.on("modify", (changed) => {
				if (changed === this.file) void this.loadText(this.firstBlockOnPage());
			}),
		);
		// One listener for clicks on the whole page (instead of one per Word).
		this.registerDomEvent(this.contentEl, "click", (event) => this.onPageClick(event));
		this.register(() => this.contentsPanel.close());
		// Step 14: clicks, the mouse wheel, keys and scrolling show you're reading (spec §11).
		// "passive" tells the browser we never stop a scroll, so scrolling stays smooth.
		this.registerDomEvent(this.contentEl, "pointerdown", () => this.noteActivity());
		this.registerDomEvent(this.contentEl, "wheel", () => this.noteActivity(), { passive: true });
		this.registerDomEvent(this.contentEl, "keydown", () => this.noteActivity());
		this.registerDomEvent(
			this.contentEl,
			"scroll",
			() => {
				this.noteActivity();
				if (this.plugin.settings.pageSize === "none") this.checkScrolledPast();
			},
			{ passive: true },
		);
	}

	// Obsidian calls this when a file is put into the Reader.
	async onLoadFile(file: TFile): Promise<void> {
		await super.onLoadFile(file);
		// ✕ goes back to the normal note, or for a book file (a .txt) to Plain view (stage 2a, spec §10).
		setTooltip(this.backButton, isBookFile(file) ? TEXTS.backToPlainView : TEXTS.backToNote);
		// Stage 3: a book opens at the Reader's own Bookmark (spec §8, loadBook).
		// Stage 4: a comic has ☰ (its pages) and ⟳ too, whose tooltip says "page" (spec §11.2).
		this.closeComic();
		this.contentsIcon.toggle(isReaderBook(file));
		this.syncIcon.toggle(isReaderBook(file));
		setTooltip(this.syncIcon, isComic(file) ? TEXTS.syncComicHelp : TEXTS.syncHelp);
		this.viewAudio.attach(file); // stage 4.5: 🎧 and the Player bar
		this.book = null;
		this.bookWords = [];
		this.textIndex = 0;
		this.bookProblem = null;
		// Stage 5 step 5a: ☰ on the left, if you left it open (a book; a comic starts without it).
		this.contentsFolds = newFolds();
		this.contentsPanel.newFile(isReaderBook(file) && !isComic(file) && this.plugin.settings.contentsOpen);
		// Step 14: a new reading session for this Text. Opening it yourself counts as a click.
		// (When Obsidian starts with this tab open, nothing counts until you do something.)
		// Step 15: its row says how you read it (the Reader) and the Text's language. Stage 11 step 2
		// (spec §4.1): the open file's language, from its Language record, as Plain view does (before,
		// always English, en: stage 2a spec §12.1).
		this.language = this.plugin.languageRecordOf(file.path);
		const kind = readingKind(VIEWS.reader, this.language.code, this.plugin.languages);
		this.tracker = new ReadingTracker(file.path, kind, this.isInFront());
		if (this.app.workspace.layoutReady) this.noteActivity();
		// Open the Text where you stopped last time (step 4).
		await this.loadText(this.plugin.getReadingPlace(file.path));
		// The Word card opens with the Reader (step 5). When Obsidian is still starting up,
		// wait until its layout is ready, so the sidebar exists.
		this.app.workspace.onLayoutReady(() => void this.plugin.openWordCard());
	}

	// Obsidian calls this when the file is taken out of the Reader.
	async onUnloadFile(file: TFile): Promise<void> {
		// Step 14: closing the Text (or opening another file in this tab) ends its reading session.
		this.endReading();
		this.tracker = null;
		this.viewAudio.detach(); // stage 4.5: the bar goes; the sound doesn't stop here
		this.closeComic();
		this.contentEl.empty();
		await super.onUnloadFile(file);
	}

	// The file was renamed or moved: draw the same Page again, so the title is right.
	async onRename(file: TFile): Promise<void> {
		await super.onRename(file);
		this.drawPage();
	}

	// A setting changed (such as the Page size): cut into Pages again, and stay
	// at the same paragraph.
	async redraw(): Promise<void> {
		this.cutIntoPages(this.firstBlockOnPage());
		this.drawPage();
	}

	// Read the Text, cut it into blocks, Words and Pages, then draw the Page
	// that has block number "placeBlock" on it.
	private async loadText(placeBlock: number): Promise<void> {
		const file = this.file;
		if (!file) return;
		if (isComic(file)) return this.loadComic(file);
		if (isReaderBook(file)) return this.loadBook(file);

		// cachedRead: read the file only to show it. The Reader never writes to your Texts.
		// Stage 2a: a .txt is read by the same function as in Plain view, in its encoding (spec §7.1).
		const read = file.extension === "txt" ? await this.plugin.readTxt(file) : { text: await this.app.vault.cachedRead(file) };
		// Some Word rules ask the Dictionary ("is well-known one Word?"). Just after Obsidian
		// starts, it may still be reading: wait for it (step 9). Stage 11 step 2: the Text's language's.
		await this.plugin.dictionaryReady(this.language);
		// While we were reading, another file may have been opened. Then stop here.
		if (this.file !== file) return;

		this.notText = "problem" in read;
		this.useBlocks(readTextBlocks("text" in read ? read.text : "", file.extension), placeBlock);
	}

	// Stage 3 (spec §2): read the whole book (EPUB or .txt) and make its Texts, then show one. When the
	// book file changed while it's open, it opens again at the same fraction (spec §8).
	private async loadBook(file: TFile): Promise<void> {
		const again = this.book !== null;
		const fractionBefore = this.book ? bookFraction(this.book.book.texts, { text: this.textIndex, block: this.firstBlockOnPage() }) : 0;
		// "Opening the book…", only if it takes a while.
		const timer = window.setTimeout(() => {
			if (this.file !== file || again) return;
			this.contentEl.empty();
			this.contentEl.createDiv({ cls: "ob-reader-page" }).createEl("p", { text: TEXTS.openingBook, cls: "ob-reader-empty" });
		}, OPENING_MESSAGE_DELAY);
		// Stage 5 step 5: the reading itself is in reader/read-book.ts (the Vocabulary page reads books too).
		const { book, words, problem, notText } = await readBook(this.plugin, file, this.language);
		window.clearTimeout(timer);
		// While it was read, another file may have been opened. Then stop here.
		if (this.file !== file) return;
		this.book = book;
		this.bookWords = words;
		this.bookProblem = problem;
		this.notText = notText;
		this.contentsPanel.closeSmall();
		if (!book) {
			this.contentsPanel.redraw();
			this.useBlocks([], 0);
			return;
		}
		// Stage 3 (spec §8): where the book opens. The first time: the Reader's Bookmark (exact place,
		// else its fraction, else the start). A book changed while open: the same fraction as before.
		const stamps = this.bookStamps(file);
		const place = again
			? placeAtFraction(book.book.texts, fractionBefore)
			: placeToOpen(this.plugin.fileRecords.readerBookmark(file.path), book.book.texts, stamps);
		this.textIndex = place.text;
		this.useBlocks(book.book.texts[place.text]?.blocks ?? [], place.block);
		if (again) this.saveBookPlace();
	}

	// --- Stage 4: a comic page in the Reader (spec §2, §5, §8) ---

	// Open the comic's zip and show a page: the page of the Reader's comic Bookmark (spec §11.1: the
	// picture by its name, else its number, else page 1), or the same page when the comic file changed
	// while it's open.
	private async loadComic(file: TFile): Promise<void> {
		const again = this.comic?.file === file;
		const pageBefore = this.textIndex;
		const timer = window.setTimeout(() => {
			if (this.file !== file || again) return;
			this.contentEl.empty();
			this.contentEl.createDiv({ cls: "ob-reader-page" }).createEl("p", { text: TEXTS.openingBook, cls: "ob-reader-empty" });
		}, OPENING_MESSAGE_DELAY);
		let cbz: CbzComic | null = null;
		let problem: string | null = null;
		try {
			// The Words are counted with the Dictionary (multi-word Words): wait until it's read.
			await this.plugin.dictionaryReady(this.language);
			cbz = await openCbz(this.app, file);
		} catch (error) {
			console.warn("Ob Reader couldn't open the comic for the Reader", error);
			problem = TEXTS.bookOpenFailed(problemOf(error));
		} finally {
			window.clearTimeout(timer);
		}
		// While it was opened, another file may have been put in this tab. Then stop here.
		if (this.file !== file) {
			cbz?.close();
			return;
		}
		this.closeComic();
		this.bookProblem = problem;
		this.notText = false;
		if (!cbz) {
			this.textIndex = 0;
			this.useBlocks([], 0);
			return;
		}
		const comics = this.plugin.settings.comics;
		const side = new ComicSide(this.contentEl, comics.pictureWidth, comics.pictureZoomed, {
			saveShare: (share) => void this.saveComicShare(share),
			saveZoomed: (zoomed) => void this.saveComicZoomed(zoomed),
		});
		// The text side scrolls on its own (not the whole tab): scrolling it shows you're reading.
		side.textPane.addEventListener("scroll", () => this.noteActivity(), { passive: true });
		this.comic = {
			file,
			cbz,
			side,
			reading: new Map(),
			bubbles: [],
			state: { kind: "reading" },
			editing: null,
			editor: null,
			editBefore: null,
			rereading: null,
		};
		const startAt = again ? pageBefore : comicPageToOpen(this.plugin.fileRecords.readerBookmark(file.path), cbz.pages);
		const index = Math.max(0, Math.min(startAt, cbz.pages.length - 1));
		// The page is asked for first, so "Read all pages" shares its request instead of sending it twice.
		const opened = this.openComicPage(index);
		// Stage 4.1 (spec §4): "The whole comic when I open it" starts Read all pages by itself, quietly
		// (no message when every page is read already). Not when the comic file only changed.
		const reader = this.plugin.settings.comics.reader;
		if (!again && pagePlan(reader.readWhen, true).readAll && comicReaderReady(this.app, reader)) {
			this.readAllPages(true);
		}
		await opened;
	}

	// Stage 4.1 (spec §3, §4): "Read all pages" of the comic on screen, from the page on screen: the
	// Read all pages button, the command (main.ts) and "The whole comic when I open it" (quiet). Each
	// page read shows at once if it's the page on screen. false: no comic is open.
	readAllPages(quiet = false): boolean {
		const comic = this.comic;
		if (!comic || comic.file !== this.file) return false;
		void this.plugin.readAllPages.start(comic.file, {
			first: this.textIndex,
			quiet,
			stillWanted: () => this.comic === comic,
			onPage: (reading) => {
				if (this.comic !== comic || this.textIndex !== reading.number - 1) return;
				if (comic.state.kind === "ready" || comic.editing !== null) return;
				if (reading.kind === "already" || reading.kind === "read") this.showComicText(comic, reading.page, reading.number - 1);
			},
		});
		return true;
	}

	// The comic goes (another file, the Reader closes, or it's opened again): its zip is closed and the
	// picture's memory given back. A page being read goes on and is saved; nothing more is shown.
	private closeComic(): void {
		const comic = this.comic;
		if (!comic) return;
		this.keepBubbleEdit(comic); // an open box is saved first
		this.comic = null;
		comic.side.close();
		comic.cbz.close();
	}

	// The drag line was let go (spec §8.1): one width for all comics, in data.json.
	private async saveComicShare(share: number): Promise<void> {
		this.plugin.settings.comics.pictureWidth = share;
		await this.plugin.saveSettings();
	}

	// The picture was clicked in or out: the next page, and the next comic, open the same way.
	private async saveComicZoomed(zoomed: boolean): Promise<void> {
		this.plugin.settings.comics.pictureZoomed = zoomed;
		await this.plugin.saveSettings();
	}

	// Show page "index" (from 0): the picture at once; the Bubbles from the Comic text file, or read
	// now (spec §5.1, §5.3). Then the next page is read quietly, so → rarely waits. Every page opened
	// (←, →, the keys, ☰, Finish page, Undo) is saved as the Reader's comic Bookmark (spec §11.1).
	// Stage 4.1 (spec §2): "When a page is read" decides whether an unread page is read now or waits
	// for Read this page (a page already being read, by the button or Read all pages, is waited for),
	// and whether the next one is read ahead. It's looked at when a page opens, so a change in
	// Settings counts from the next page.
	private async openComicPage(index: number): Promise<void> {
		const comic = this.comic;
		if (!comic) return;
		this.keepBubbleEdit(comic); // an open box is saved first, on its own page
		this.textIndex = index;
		this.plugin.fileRecords.setReaderBookmark(comic.file.path, makeComicBookmark(comic.cbz.pages, index));
		// Release 1.8.1 (spec §6): once the picture shows, the next page's picture is made ready.
		const pages = comic.cbz.pages.length;
		void comic.side.showPicture(index, () => comic.cbz.loadPage(index)).then(() => {
			if (this.comic === comic && this.textIndex === index && index + 1 < pages) {
				comic.side.prepare(index + 1, () => comic.cbz.loadPage(index + 1));
			}
		});
		comic.side.textPane.scrollTop = 0;
		const saved = this.savedComicPage(comic, index);
		if (saved) return this.showComicText(comic, saved, index);
		const reader = this.plugin.settings.comics.reader;
		if (!comicReaderReady(this.app, reader)) return this.showComicState(comic, { kind: "tip" });
		const beingRead = isPageBeingRead(comic.file, comic.cbz.pages[index] ?? "");
		if (!pagePlan(reader.readWhen, false).read && !beingRead) return this.showComicState(comic, { kind: "unread" });
		await this.readAndShowComicPage(comic, index);
	}

	// Read the page on screen and show what comes back: opening it (above), Read this page, Try again.
	private async readAndShowComicPage(comic: OpenComic, index: number): Promise<void> {
		this.showComicState(comic, { kind: "reading" });
		const reading = await this.readComicPage(comic, index);
		// Meanwhile you may have turned to another page, or closed the comic: then it's only saved.
		if (this.comic !== comic || this.textIndex !== index) return;
		if (reading.kind === "already" || reading.kind === "read") this.showComicText(comic, reading.page, index);
		else if (reading.kind === "failed") this.showComicState(comic, { kind: "failed", message: TEXTS.comicProblem(reading.problem) });
		else this.showComicState(comic, { kind: "failed", message: TEXTS.comicPageNotSaved });
	}

	// The page's saved Bubbles, or null: not read yet. (The file is read again each time: it's small,
	// and a page read in the background is in it now.)
	private savedComicPage(comic: OpenComic, index: number): SavedPage | null {
		const name = comic.cbz.pages[index];
		if (name === undefined) return null;
		return pageOf(this.plugin.comicTexts.load(comic.file.path, comic.file.basename), name);
	}

	// A page's Bubbles on the text side, as text blocks (spec §8.2), then the next page read ahead
	// (stage 4.1: only with "This page and the next").
	private showComicText(comic: OpenComic, page: SavedPage, index: number): void {
		comic.state = { kind: "ready" };
		comic.bubbles = page.bubbles ?? [];
		this.useBlocks(bubbleBlocks(page), 0);
		if (pagePlan(this.plugin.settings.comics.reader.readWhen, false).readAhead) this.readAhead(comic, index + 1);
	}

	// No Bubbles to show (yet): the text side shows what's happening.
	private showComicState(comic: OpenComic, state: ComicState): void {
		comic.state = state;
		comic.bubbles = [];
		this.useBlocks([], 0);
	}

	// Read a page once, even when it's asked for twice at the same time (read ahead, then you turn to it).
	private readComicPage(comic: OpenComic, index: number): Promise<PageReading> {
		let reading = comic.reading.get(index);
		if (!reading) {
			reading = readOpenPage(this.plugin, comic.file, comic.cbz, index).finally(() => comic.reading.delete(index));
			comic.reading.set(index, reading);
		}
		return reading;
	}

	// The next page, read quietly (spec §5.1). A failure shows nothing until you go there.
	private readAhead(comic: OpenComic, index: number): void {
		if (index >= comic.cbz.pages.length || comic.reading.has(index)) return;
		if (this.savedComicPage(comic, index)) return;
		if (!comicReaderReady(this.app, this.plugin.settings.comics.reader)) return;
		void this.readComicPage(comic, index);
	}

	// The text side's message when a comic page has no Bubbles to show.
	private drawComicMessage(page: HTMLElement, comic: OpenComic): void {
		const state = comic.state;
		const text =
			state.kind === "reading"
				? TEXTS.comicReading
				: state.kind === "tip"
					? TEXTS.comicReaderTip
					: state.kind === "failed"
						? state.message
						: state.kind === "unread"
							? TEXTS.comicNotRead
							: TEXTS.comicNoText;
		page.createEl("p", { text, cls: "ob-reader-empty" });
		if (state.kind === "failed") {
			const button = page.createEl("button", { text: TEXTS.comicTryAgain, cls: "mod-cta" });
			button.onClickEvent(() => void this.readAndShowComicPage(comic, this.textIndex));
		}
		// Stage 4.1 (spec §3): Read this page reads only this page (nothing read ahead after it);
		// Read all pages is the command's reading, from this page.
		if (state.kind === "unread") {
			const buttons = page.createDiv({ cls: "ob-reader-comic-buttons" });
			const readThis = buttons.createEl("button", { text: TEXTS.comicReadThisPage, cls: "mod-cta" });
			readThis.onClickEvent(() => void this.readAndShowComicPage(comic, this.textIndex));
			const readAll = buttons.createEl("button", { text: TEXTS.comicReadAllButton });
			readAll.onClickEvent(() => this.readAllPages());
		}
	}

	// The element that scrolls the text: the tab, or a comic's text side.
	private scroller(): HTMLElement {
		return this.comic?.side.textPane ?? this.contentEl;
	}

	// The book's stamps as it is now (spec §8): the Reader's rule stamp (a .txt adds its heading rule
	// stamp, read with its language's list: stage 11 step 2), and the file's size and change time.
	private bookStamps(file: TFile): BookStamps {
		return {
			rule: readerRule(file.extension === "txt" ? txtRule(this.language.code) : undefined),
			size: file.stat.size,
			changed: file.stat.mtime,
		};
	}

	// Stage 3 (spec §8): save the Reader's Bookmark in a book, after every move (a Page, a Chapter, ☰,
	// Undo). Saved in memory now, in Files.json a few seconds later.
	private saveBookPlace(): void {
		const book = this.book;
		const file = this.file;
		if (!book || !file) return;
		const place = { text: this.textIndex, block: this.firstBlockOnPage() };
		const bookmark = makeBookmark(book.book.texts, place, this.bookStamps(file), isEndOfAll(this.place()));
		this.plugin.fileRecords.setReaderBookmark(file.path, bookmark);
	}

	// Stage 3 (spec §10): what "Sync reading progress" does for the Text on screen: the book file, the
	// Chapter's name and its start for Plain view. Stage 4 (spec §11.2): in a comic, the page on
	// screen. null: a note, or the book (comic) isn't open (yet).
	syncTarget(): ReaderSync | null {
		const file = this.file;
		if (!file || !isReaderBook(file)) return null;
		if (this.comic) {
			if (this.comic.file !== file) return null;
			const place = comicSyncPlace(this.comic.cbz.pages, this.textIndex);
			return place ? { kind: "comic", file, place } : null;
		}
		const book = this.book;
		if (!book) return null;
		const target = syncTarget(book.book, book.starts, this.textIndex);
		return target ? { kind: "book", file, target } : null;
	}

	// Stage 4, step 7: is a comic open in this Reader? For "Read all pages of this comic", which then
	// calls readAllPages (stage 4.1). false: a note or a book, or the comic isn't open (yet).
	hasComicOpen(): boolean {
		return this.comic !== null && this.comic.file === this.file;
	}

	// Stage 3 (spec §12.3): the open Text's Chapter and Part, "3:1", for the Reading log's keys.
	// undefined in a note.
	private textKey(): string | undefined {
		if (this.comic) return `${this.textIndex + 1}:0`; // stage 4: a comic's page, from 1
		const text = this.book?.book.texts[this.textIndex];
		return text ? `${text.chapter}:${text.part}` : undefined;
	}

	// Stage 3 (spec §7): a line in ☰ opens that Chapter (or Part) at its first Page.
	private openText(index: number): void {
		const text = this.book?.book.texts[index];
		if (!text) return;
		this.textIndex = index;
		this.useBlocks(text.blocks, 0);
		this.scroller().scrollTop = 0;
		this.saveBookPlace();
	}

	// ☰ in a book (spec §7): Plain view's panel, with every line of the open Chapter marked, and its
	// Part's line under it.
	private drawContentsPanel(panelEl: HTMLElement): void {
		if (this.comic) return this.drawComicContents(panelEl, this.comic);
		const book = this.book;
		if (!book) {
			// Still opening (or it couldn't be opened): nothing on the left.
			if (!this.contentsPanel.isOnSide) drawContents(panelEl, null, this.contentsFolds, () => {});
			return;
		}
		const chapter = book.book.chapters[book.book.texts[this.textIndex]?.chapter ?? 0];
		const marked: ContentsItem[] = (chapter?.lines ?? []).flatMap((line) => book.lineItems[line] ?? []);
		const part = book.partItems.get(this.textIndex);
		if (part) marked.push(part);
		// Stage 3.5 (spec §11): ✓ on the lines read with 0 New Words, before the Bookmark (the Text on
		// screen: its Bookmark is saved after every move), or every one on the book's last Page.
		const hasNew = this.bookWords.map((words) => hasNewWord(words, (word) => this.plugin.statusOf(word, this.language)));
		const done = doneItems(book, doneTexts(hasNew, this.textIndex, isEndOfAll(this.place())));
		drawContents(panelEl, { items: book.contents, current: null, marked, done }, this.contentsFolds, (item) => {
			this.contentsPanel.closeSmall();
			const index = book.opens.get(item);
			if (index !== undefined) this.openText(index);
		});
	}

	// Stage 5 step 5a: ☰ on the left opens or closes (or its line is dragged), so the page gets narrower
	// or wider and its lines break in other places. What comes back puts the block that is at the top of
	// the screen now at the top again.
	private keepPlace(): () => void {
		const scroller = this.scroller();
		const top = () => scroller.getBoundingClientRect().top;
		const first = this.blockEls.find(({ el }) => el.getBoundingClientRect().bottom > top())?.el;
		// How much of that block is above the screen, as a share of its height (0: its first line shows).
		const before = first?.getBoundingClientRect();
		const above = before && before.height > 0 ? Math.max(0, (top() - before.top) / before.height) : 0;
		const scrolled = scroller.scrollTop > 0;
		const gap = before ? Math.max(0, before.top - top()) : 0; // a block that starts lower stays that much lower
		return () => {
			this.comic?.side.resetCtrlZoom(); // the picture's side has a new size
			if (!first || !scrolled) return;
			const now = first.getBoundingClientRect();
			scroller.scrollTop += now.top - top() + above * now.height - gap;
		};
	}

	// The tab changed size: ☰ on the left, when there's room for it.
	onResize(): void {
		super.onResize();
		this.contentsPanel.fit();
	}

	// Stage 4 (spec §9): ☰ in a comic lists every page, "Page 1 … Page 24", the page on screen marked.
	// ✓ on a page whose text is saved and has 0 New Words, before the page on screen (its Bookmark),
	// or every such page on the last page (stage 3.5's rule). ☰ never reads pages.
	private drawComicContents(panelEl: HTMLElement, comic: OpenComic): void {
		const items: ContentsItem[] = comic.cbz.pages.map((_name, index) => ({
			label: TEXTS.comicPageName(index + 1),
			href: String(index),
			children: [],
		}));
		const saved = this.plugin.comicTexts.load(comic.file.path, comic.file.basename);
		const pageWords = comic.cbz.pages.map((name) => {
			const page = pageOf(saved, name);
			if (!page) return null;
			return bubbleBlocks(page).flatMap((block) => this.tokensOf(block.text).flatMap((token) => token.word ?? []));
		});
		const doneList = donePages(pageWords, (word) => this.plugin.statusOf(word, this.language), this.textIndex, isEndOfAll(this.place()));
		const done = new Set(items.filter((_item, index) => doneList[index]));
		const current = items[this.textIndex] ?? null;
		drawContents(panelEl, { items, current, done }, this.contentsFolds, (item) => {
			this.contentsPanel.closeSmall();
			const index = items.indexOf(item);
			if (index >= 0) void this.openComicPage(index);
		});
	}

	// The open Text's blocks: cut them into Words and Pages, and draw the Page with block "placeBlock".
	private useBlocks(blocks: TextBlock[], placeBlock: number): void {
		this.setBlocks(blocks);
		this.cutIntoPages(placeBlock);
		this.drawPage();
	}

	// Stage 11 step 2 (spec §5): one text cut into Words, with the open file's language's Dictionary
	// and Word rules.
	private tokensOf(text: string): Token[] {
		return tokensOf(this.plugin, this.language, text);
	}

	// The open Text's blocks, cut into Words (not drawn yet). Stage 4, step 6: a fixed Bubble uses it too.
	private setBlocks(blocks: TextBlock[]): void {
		this.blocks = blocks;
		this.blockTokens = this.blocks.map((block) => this.tokensOf(block.text));
		// The Count bar counts the whole Text, every Page, so collect its Words once here.
		this.textWords = differentWords(this.blockTokens);
		this.textWordCount = wordCount(this.blockTokens);
	}

	// Cut the blocks into Pages with the Page size from Settings, and pick the Page
	// with block number "placeBlock" on it.
	private cutIntoPages(placeBlock: number): void {
		// Stage 4 (spec §8.2): a comic page's Bubbles are always one Page (a tall panel scrolls).
		if (this.comic) {
			this.pageStarts = [0];
			this.pageIndex = 0;
			return;
		}
		const sizes = this.blocks.map((block, index) => ({
			words: (this.blockTokens[index] ?? []).filter((token) => token.word !== null).length,
			isHeading: block.kind === "heading",
		}));
		this.pageStarts = splitIntoPages(sizes, WORDS_PER_PAGE[this.plugin.settings.pageSize]);
		this.pageIndex = pageWithBlock(this.pageStarts, placeBlock);
	}

	// The number of the first block on the Page on screen.
	private firstBlockOnPage(): number {
		return this.pageStarts[this.pageIndex] ?? 0;
	}

	// The blocks on the Page on screen, cut into Words.
	private tokensOnPage(): Token[][] {
		const end = this.pageStarts[this.pageIndex + 1] ?? this.blocks.length;
		return this.blockTokens.slice(this.firstBlockOnPage(), end);
	}

	// Where the Reader is: the Page, the Text, and how many of each (stage 3, reader-moving.ts).
	private place(): ReaderPlace {
		return {
			pageIndex: this.pageIndex,
			pageCount: this.pageStarts.length,
			textIndex: this.textIndex,
			textCount: this.book?.book.texts.length ?? this.comic?.cbz.pages.length ?? 0,
		};
	}

	// A Reader key was pressed here, or (stage 4, step 4) in the Word card while it has the focus.
	pressKey(key: ReaderKey): void {
		this.noteActivity();
		this.onKey(key);
	}

	// A key (stage 3, spec §6.3). ← → Page Up Page Down move like the buttons, but on a Page taller
	// than the window they first scroll one screen. Enter presses Finish page, if it's shown.
	private onKey(key: ReaderKey): void {
		if (key === "finish") {
			if (this.finishButtonEl?.parentElement?.isShown()) this.finishPage();
			return;
		}
		const step = key === "back" ? -1 : 1;
		const view = this.scroller();
		const scroll = { top: view.scrollTop, height: view.clientHeight, total: view.scrollHeight };
		if (keyScrollsFirst(scroll, step) === "scroll") view.scrollBy({ top: step * view.clientHeight * KEY_SCROLL_SHARE });
		else this.move(step);
	}

	// Move one Page back (-1) or forward (+1). In a book (stage 3, spec §6.1) this crosses into the
	// Chapter or Part before or after: forward to its first Page, back to its last Page.
	// In a note the Page is remembered as the Reader's Bookmark (stage 2a: in Files.json, saved a
	// few seconds later).
	private move(step: -1 | 1): void {
		const move = whereTo(this.place(), step);
		if (!this.file || !move) return;
		// Step 14: → (or Finish page) moves you past this Page: it counts as read.
		if (step > 0) this.logPageRead();
		if (move.kind === "page") {
			this.pageIndex = move.page;
			this.drawPage();
		} else if (this.comic) {
			// Stage 4: a comic's page before or after (openComicPage saves its Bookmark).
			void this.openComicPage(move.text);
		} else {
			const blocks = this.book?.book.texts[move.text]?.blocks ?? [];
			this.textIndex = move.text;
			this.useBlocks(blocks, move.at === "first" ? 0 : Math.max(0, blocks.length - 1));
		}
		// Forward: start reading at the new Page's top. Back: land at its bottom, like turning back
		// in a paper book (and a key on a tall Page then scrolls up through it, Plain view's rule).
		const scroller = this.scroller();
		scroller.scrollTop = step > 0 ? 0 : scroller.scrollHeight;
		// Stage 3 (spec §8): a book saves its own Bookmark (Chapter, Part, block, fraction, stamps).
		if (this.book) this.saveBookPlace();
		else if (!this.comic) this.plugin.setReadingPlace(this.file.path, this.firstBlockOnPage());
	}

	// Undo after Finish page (step 8): show the Page with this block on it again. Stage 3: in a book,
	// "text" is the Chapter or Part it was in (Finish page may have opened the next one).
	// (A note: the plugin remembers it as your reading place. A book saves its own Bookmark here.)
	// Stage 4: in a comic, "text" is the page; that page opens again (and is saved as its Bookmark).
	showPageWithBlock(block: number, text?: number): void {
		if (this.comic) {
			if (text !== undefined && text !== this.textIndex) void this.openComicPage(text);
			return;
		}
		const bookText = text === undefined ? undefined : this.book?.book.texts[text];
		if (bookText && text !== undefined && text !== this.textIndex) {
			this.textIndex = text;
			this.useBlocks(bookText.blocks, block);
			this.scroller().scrollTop = 0;
		} else {
			const index = pageWithBlock(this.pageStarts, block);
			if (index === this.pageIndex) return;
			this.pageIndex = index;
			this.drawPage();
			this.scroller().scrollTop = 0;
		}
		this.saveBookPlace();
	}

	// Finish page (step 8, spec §3.4): every blue Word left on this Page becomes Known
	// (the plugin does that, and shows the Undo message), then the next Page opens.
	// On the last Page, the Words are marked but the Page stays.
	private finishPage(): void {
		const file = this.file;
		if (!file) return;
		const words = newWordsOnPage(this.tokensOnPage(), (word) => this.plugin.statusOf(word, this.language));
		// Stage 3: Undo reopens this Chapter or Part. Stage 4: or this comic page.
		const text = this.book || this.comic ? this.textIndex : undefined;
		this.plugin.finishPage(words, { path: file.path, block: this.firstBlockOnPage(), text }, this.language);
		// Stage 3 (spec §6.2): a Chapter's last Page turns to the next Chapter, like →.
		if (!isEndOfAll(this.place())) this.move(1);
		else this.logPageRead(); // the last Page: Finish page doesn't turn it, but you read it
	}

	// Draw the Page on screen: the title, the Page's blocks, then ← Page 1 of 3 →.
	private drawPage(): void {
		const file = this.file;
		if (!file) return;
		if (this.contentsPanel.isOnSide) this.contentsChanged();

		// Start from an empty page, then add one element (元素) per text block.
		// createEl only puts text into the page, never code, so a Text can't break anything.
		// Stage 4: a comic's page is drawn on its text side; the picture side stays.
		const comic = this.comic;
		const root = comic ? comic.side.textPane : this.contentEl;
		root.empty();
		this.selectedWordEl = null; // the old Word boxes are gone, and their outline with them
		this.countBarEl = null;
		this.finishButtonEl = null;
		this.blockEls = [];
		const page = root.createDiv({ cls: "ob-reader-page" });
		// Stage 3 (spec §5): in a book, the book's title small and grey, then the Text's name big.
		// Stage 4 (spec §8.1): in a comic, the comic's name small and grey, then "Page 7" big.
		const text = this.book?.book.texts[this.textIndex];
		if (this.book) page.createDiv({ text: this.book.title, cls: "ob-reader-book-title" });
		if (comic) page.createDiv({ text: file.basename, cls: "ob-reader-book-title" });
		const title = comic ? TEXTS.comicPageName(this.textIndex + 1) : (text?.name ?? file.basename);
		page.createEl("h1", { text: title, cls: "ob-reader-title" });

		if (comic && this.blocks.length === 0) {
			this.drawComicMessage(page, comic);
			if (comic.state.kind === "ready") this.drawBubbleTools(page, comic);
			this.drawEndOfComic(page);
			this.drawPageButtons(page);
			return;
		}
		if (this.blocks.length === 0) {
			const message = this.bookProblem ?? (this.notText ? TEXTS.txtNotUtf8 : TEXTS.emptyText);
			page.createEl("p", { text: message, cls: "ob-reader-empty" });
			return;
		}

		// The Count bar, between the title and the Text (step 7).
		this.countBarEl = page.createDiv({ cls: "ob-reader-count" });
		this.drawCountBar();

		const first = this.firstBlockOnPage();
		const end = this.pageStarts[this.pageIndex + 1] ?? this.blocks.length;
		for (let index = first; index < end; index++) {
			const block = this.blocks[index];
			if (!block) continue;
			// Release 1.8.1 (spec §3): a new Bubble's box above this Bubble.
			if (comic && typeof comic.editing === "object" && comic.editing?.at === index) {
				this.drawBubbleEditor(page, comic, comic.editing);
			}
			// Stage 4, step 6 (spec §10.1): the Bubble being fixed is a text box.
			if (comic?.editing === index) {
				this.drawBubbleEditor(page, comic, index);
				continue;
			}
			let blockEl: HTMLElement;
			if (block.kind === "heading") {
				blockEl = page.createDiv({ cls: `ob-reader-heading ob-reader-h${block.level}` });
			} else if (block.kind === "list-item") {
				blockEl = page.createEl("p", { text: "• ", cls: "ob-reader-list-item" });
			} else {
				blockEl = page.createEl("p", { cls: "ob-reader-paragraph" });
			}
			this.drawWords(blockEl, index);
			this.blockEls.push({ index, el: blockEl });
			// Stage 4 (spec §8.3): with the mouse on a Bubble, its outline on the picture.
			if (comic) {
				const box = comic.bubbles[index]?.box;
				blockEl.addClass("ob-reader-bubble");
				blockEl.addEventListener("mouseenter", () => comic.side.showOutline(box));
				blockEl.addEventListener("mouseleave", () => comic.side.hideOutline());
				// +↑ +↓ ✎ (spec §10.1; release 1.8.1 §3), shown with the mouse on the Bubble; not while the
				// page is read again. +↑ / +↓: a new Bubble's box above / below this one.
				if (comic.rereading !== this.textIndex) {
					const addButton = (label: string, help: string, at: number) => {
						const add = blockEl.createSpan({ text: label, cls: "ob-reader-bubble-edit ob-reader-bubble-add" });
						setTooltip(add, help);
						add.onClickEvent(() => this.startBubbleEdit(comic, { at, draft: "" }));
					};
					addButton("+↑", TEXTS.comicAddAbove, index);
					addButton("+↓", TEXTS.comicAddBelow, index + 1);
					const pen = blockEl.createSpan({ cls: "ob-reader-bubble-edit" });
					setIcon(pen, ICONS.editBubble);
					setTooltip(pen, TEXTS.comicEditHelp);
					pen.onClickEvent(() => this.startBubbleEdit(comic, index));
				}
			}
		}
		if (comic) this.drawBubbleTools(page, comic);

		// Stage 3 (spec §6.1): the book's last Page says so, small and grey, under the Text.
		if (this.book && isEndOfAll(this.place())) page.createDiv({ text: TEXTS.endOfBook, cls: "ob-reader-end-of-book" });

		this.drawEndOfComic(page);
		// Stage 4 (spec §9): Finish page in a comic too (Enter).
		this.drawFinishButton(page);
		this.drawPageButtons(page);
	}

	// --- Stage 4, step 6: fixing a Bubble (spec §10) ---

	// The text box in place of the Bubble "which" (or a new one at its place), with ↑ ↓ (grey at the
	// top and the bottom).
	private drawBubbleEditor(page: HTMLElement, comic: OpenComic, which: BubbleEdit): void {
		const count = comic.bubbles.length;
		const place = typeof which === "number" ? which : which.at;
		const last = typeof which === "number" ? count - 1 : count; // a new box can also sit after the last
		comic.editor = drawBubbleEditor(page, typeof which === "number" ? (comic.bubbles[which]?.text ?? "") : which.draft, {
			save: (text) => this.saveBubbleEdit(comic, text),
			// The click may have done more already: another ✎, a page turn. Then this box is saved by that.
			clickOutside: (text) => {
				if (this.comic === comic && comic.editing === which) this.saveBubbleEdit(comic, text);
			},
			cancel: () => this.cancelBubbleEdit(comic),
			move: (text, step, toEnd) =>
				typeof which === "number" ? this.moveBubble(comic, which, text, step, toEnd) : this.moveNewBubble(comic, text, step, toEnd),
			canMove: { up: place > 0, down: place < last },
		});
		// The outline on the picture shows which Bubble you're fixing (a new one has no box).
		const box = typeof which === "number" ? comic.bubbles[which]?.box : undefined;
		comic.editor.el.addEventListener("mouseenter", () => comic.side.showOutline(box));
		comic.editor.el.addEventListener("mouseleave", () => comic.side.hideOutline());
	}

	// Under the Bubbles: "+ Add a Bubble" (or its text box) and "Read this page again" (spec §8.1, §10).
	private drawBubbleTools(page: HTMLElement, comic: OpenComic): void {
		if (comic.rereading === this.textIndex) {
			page.createEl("p", { text: TEXTS.comicReading, cls: "ob-reader-empty" });
			return;
		}
		// A new Bubble's box at the end (after the last Bubble, or on a page with none).
		const editing = comic.editing;
		const newAtEnd = typeof editing === "object" && editing !== null && editing.at >= comic.bubbles.length;
		if (newAtEnd) this.drawBubbleEditor(page, comic, editing);
		const row = page.createDiv({ cls: "ob-reader-bubble-tools" });
		if (!newAtEnd) {
			row.createEl("button", { text: TEXTS.comicAddBubble }).onClickEvent(() =>
				this.startBubbleEdit(comic, { at: comic.bubbles.length, draft: "" }),
			);
		}
		row.createEl("button", { text: TEXTS.comicReadAgain }).onClickEvent(() => void this.readComicPageAgain(comic));
	}

	// ✎ (or +↑ +↓ + Add a Bubble): that Bubble becomes a text box (or a new box opens at its place).
	// One edit at a time: a Bubble being fixed is saved first.
	private startBubbleEdit(comic: OpenComic, which: BubbleEdit): void {
		const was = comic.editing;
		if (was !== null && placeOf(was) === placeOf(which) && typeof was === typeof which) return;
		if (was !== null && comic.editor) {
			const before = comic.bubbles.length;
			if (!this.changeComicPage(comic, this.editChange(was, comic.editor.text()))) return;
			which = placeAfterChange(which, placeOf(was), comic.bubbles.length - before);
		}
		this.stopBubbleEdit(comic); // the old box's change, if any, gets its message
		comic.editing = which;
		const page = this.savedComicPage(comic, this.textIndex);
		comic.editBefore = page ? { index: this.textIndex, page } : null;
		this.redrawComicPage();
	}

	// Enter, or a click outside the box: the Bubble's new text (empty deletes it), or the new Bubble.
	// Saved in the file at once.
	private saveBubbleEdit(comic: OpenComic, text: string): void {
		const which = comic.editing;
		if (which === null) return;
		// The Word you clicked keeps its outline: the click outside may have been on it.
		const { block, token } = this.selectedWordEl?.dataset ?? {};
		const before = comic.bubbles.length;
		this.changeComicPage(comic, this.editChange(which, text));
		this.stopBubbleEdit(comic);
		this.redrawComicPage();
		if (block === undefined || token === undefined) return;
		const place = placeOf(placeAfterChange(Number(block), placeOf(which), comic.bubbles.length - before));
		const wordEl = comic.side.textPane.querySelector<HTMLElement>(`.ob-reader-word[data-block="${place}"][data-token="${token}"]`);
		wordEl?.addClass("ob-reader-selected");
		this.selectedWordEl = wordEl;
	}

	// The page turns or the comic closes while a box is open: save it, so what you typed isn't lost.
	// (The caller draws what comes next.)
	private keepBubbleEdit(comic: OpenComic): void {
		if (comic.editing !== null && comic.editor) {
			this.changeComicPage(comic, this.editChange(comic.editing, comic.editor.text()));
		}
		this.stopBubbleEdit(comic);
	}

	private editChange(which: BubbleEdit, text: string): (page: SavedPage) => SavedPage {
		return (page) => (typeof which === "number" ? withBubbleText(page, which, text) : withBubbleAdded(page, text, which.at));
	}

	// Esc: nothing changes.
	private cancelBubbleEdit(comic: OpenComic): void {
		this.stopBubbleEdit(comic);
		this.redrawComicPage();
	}

	// The box closes (Enter, a click outside, Esc, another box, a page turn, Read this page again): if the page differs
	// from when the box opened (a fix, a delete, a new Bubble, ↑ ↓ moves), "Bubble saved · Undo".
	private stopBubbleEdit(comic: OpenComic): void {
		comic.editing = null;
		comic.editor = null;
		const before = comic.editBefore;
		comic.editBefore = null;
		if (!before) return;
		const name = comic.cbz.pages[before.index];
		const now = this.savedComicPage(comic, before.index);
		const change = now && name !== undefined ? bubbleChange(before.page, now) : null;
		if (change && name !== undefined) this.offerBubbleUndo(comic.file, name, change);
	}

	// --- Release 1.8.1 (spec §5): Undo after a Bubble change ---

	// The message "Bubble saved" with Undo, for the Message time in Settings. Only the last change can
	// be undone: a newer change takes the older message away.
	private offerBubbleUndo(file: TFile, image: string, change: BubbleChange): void {
		this.bubbleUndo?.notice.hide();
		const fragment = document.createDocumentFragment();
		fragment.createSpan({ text: TEXTS.comicBubbleSaved });
		const button = fragment.createEl("button", { text: TEXTS.undo, cls: "ob-reader-undo-button" });
		const time = this.plugin.settings.undoSeconds * 1000;
		const notice = new Notice(fragment, time);
		notice.messageEl.addClass("ob-reader-undo-notice");
		const offer = { notice, undo: () => this.undoBubbleChange(file, image, change) };
		this.bubbleUndo = offer;
		// The click also reaches the message itself, and Obsidian closes a clicked message.
		button.addEventListener("click", () => {
			if (this.bubbleUndo !== offer) return;
			this.bubbleUndo = null;
			offer.undo();
		});
		window.setTimeout(() => {
			if (this.bubbleUndo === offer) this.bubbleUndo = null;
		}, time);
	}

	// Undo: the page's Bubbles as they were before that change, written in the Comic text file; drawn
	// again if that page is on screen. A page changed since (read again): nothing, and a message.
	private undoBubbleChange(file: TFile, image: string, change: BubbleChange): void {
		const latest = this.plugin.comicTexts.load(file.path, file.basename);
		const now = pageOf(latest, image);
		const before = now ? undoneBubbleChange(now, change) : null;
		if (!before) {
			new Notice(TEXTS.comicBubbleUndoNothing);
			return;
		}
		try {
			this.plugin.comicTexts.save(file.basename, withPage(latest, image, before));
		} catch (error) {
			console.error("Ob Reader couldn't save the Comic text file", error);
			new Notice(TEXTS.comicFixNotSaved);
			return;
		}
		const comic = this.comic;
		if (!comic || comic.file !== file || comic.cbz.pages[this.textIndex] !== image || comic.rereading !== null) return;
		// A box open on that page is dropped (its page is gone); no new message for it.
		comic.editBefore = null;
		this.stopBubbleEdit(comic);
		comic.bubbles = before.bubbles ?? [];
		this.setBlocks(bubbleBlocks(before));
		this.redrawComicPage();
	}

	// ↑ ↓: the Bubble (with the text typed so far, unless the box is empty) one place up or down;
	// with Shift (release 1.8.1), to the top or the bottom. The box stays open on it.
	private moveBubble(comic: OpenComic, which: number, text: string, step: -1 | 1, toEnd: boolean): void {
		const to = toEnd ? (step < 0 ? 0 : comic.bubbles.length - 1) : which + step;
		const moved = this.changeComicPage(comic, (page) =>
			withBubbleMovedTo(text.trim() === "" ? page : withBubbleText(page, which, text), which, to),
		);
		if (moved) comic.editing = to;
		this.redrawComicPage();
	}

	// Release 1.8.1 (spec §3): ↑ ↓ on a new Bubble's box move the box among the Bubbles (with Shift,
	// to the top or the end). Nothing is saved before Enter; the text typed so far goes with it.
	private moveNewBubble(comic: OpenComic, text: string, step: -1 | 1, toEnd: boolean): void {
		const editing = comic.editing;
		if (typeof editing !== "object" || editing === null) return;
		const count = comic.bubbles.length;
		const at = toEnd ? (step < 0 ? 0 : count) : Math.max(0, Math.min(editing.at + step, count));
		comic.editing = { at, draft: text };
		comic.editor = null;
		this.redrawComicPage();
	}

	// Release 1.8.1 (spec §4): while a comic's picture is zoomed, scroll it by "share" of its height.
	// false: no comic, or its picture isn't zoomed (the key goes on as before).
	private scrollZoomedPicture(share: number): boolean {
		const comic = this.comic;
		if (!comic || comic.file !== this.file || !comic.side.isZoomed()) return false;
		comic.side.scrollPicture(share);
		return true;
	}

	// Change the page on screen in its Comic text file and write it (spec §7: after each fix), then
	// use its new Bubbles (the caller draws the page). false: the file couldn't be written; nothing changed.
	private changeComicPage(comic: OpenComic, change: (page: SavedPage) => SavedPage): boolean {
		const name = comic.cbz.pages[this.textIndex];
		if (name === undefined) return false;
		// Read again just before writing: a page read in the background may be in it now.
		const latest = this.plugin.comicTexts.load(comic.file.path, comic.file.basename);
		const page = pageOf(latest, name);
		if (!page) return false;
		const changed = change(page);
		if (changed === page) return true; // the same text: nothing to write
		try {
			this.plugin.comicTexts.save(comic.file.basename, withPage(latest, name, changed));
		} catch (error) {
			console.error("Ob Reader couldn't save the Comic text file", error);
			new Notice(TEXTS.comicFixNotSaved);
			return false;
		}
		comic.bubbles = changed.bubbles ?? [];
		this.setBlocks(bubbleBlocks(changed));
		return true;
	}

	// Draw the comic page again where it is (the colors and the Count bar change at once, spec §10.1),
	// keeping the text side's scroll place.
	private redrawComicPage(): void {
		const scroller = this.scroller();
		const top = scroller.scrollTop;
		this.drawPage();
		scroller.scrollTop = top;
	}

	// "Read this page again" (spec §10.2): with fixed Bubbles, the box asks first. The new Bubbles
	// replace all the old ones; a failure keeps the old text (a message says why).
	private async readComicPageAgain(comic: OpenComic): Promise<void> {
		const index = this.textIndex;
		if (comic.rereading !== null || comic.reading.has(index)) return;
		if (comic.editor) this.saveBubbleEdit(comic, comic.editor.text()); // an open box counts as a fix too
		const saved = this.savedComicPage(comic, index);
		const fixed = saved ? fixedBubbleCount(saved) : 0;
		if (fixed > 0 && !(await askReadAgain(this.app, fixed))) return;
		if (this.comic !== comic || this.textIndex !== index) return;
		this.stopBubbleEdit(comic);
		comic.rereading = index;
		this.redrawComicPage();
		const reading = await readOpenPage(this.plugin, comic.file, comic.cbz, index, true);
		comic.rereading = null;
		if (reading.kind === "failed") new Notice(TEXTS.comicReadAgainFailed(TEXTS.comicProblem(reading.problem)));
		else if (reading.kind === "not-saved") new Notice(TEXTS.comicPageNotSaved);
		// Meanwhile you may have turned to another page, or closed the comic: then it's only saved.
		if (this.comic !== comic || this.textIndex !== index) return;
		if (reading.kind === "read" || reading.kind === "already") {
			comic.state = { kind: "ready" };
			comic.bubbles = reading.page.bubbles ?? [];
			this.useBlocks(bubbleBlocks(reading.page), 0);
		} else {
			this.redrawComicPage();
		}
	}

	// Stage 4 (spec §9): a comic's last page says so, small and grey, as a book's does.
	private drawEndOfComic(page: HTMLElement): void {
		if (this.comic && isEndOfAll(this.place())) page.createDiv({ text: TEXTS.endOfComic, cls: "ob-reader-end-of-book" });
	}

	// The Finish page button (step 8, spec §3.4), at the bottom right, above →.
	private drawFinishButton(page: HTMLElement): void {
		const row = page.createDiv({ cls: "ob-reader-finish-row" });
		// "mod-cta" is Obsidian's own look for the main button on a page (in your accent color).
		this.finishButtonEl = row.createEl("button", { cls: ["ob-reader-finish-button", "mod-cta"] });
		this.finishButtonEl.setAttr("aria-label", TEXTS.finishPageHelp);
		this.finishButtonEl.onClickEvent(() => this.finishPage());
		this.updateFinishButton();
	}

	// Write how many blue Words are left on this Page into the button:
	// "✓ 27 New → Known, next page", "…, next chapter" on a Chapter's last Page in a book (stage 3,
	// spec §6.2), or "✓ Finish: 27 New → Known" on the last Page (of a note, or of the whole book).
	// On that last Page with no blue Word left, the button hides: it would do nothing.
	private updateFinishButton(): void {
		const button = this.finishButtonEl;
		if (!button) return;
		const newCount = newWordsOnPage(this.tokensOnPage(), (word) => this.plugin.statusOf(word, this.language)).length;
		const atEnd = isEndOfAll(this.place());
		// Stage 4: a comic page is one Page (Reader), so its "next" is always a page.
		const lastPageOfText = this.pageIndex === this.pageStarts.length - 1 && !this.comic;
		button.setText(TEXTS.finishPage(newCount, atEnd ? "end" : lastPageOfText ? "chapter" : "page"));
		button.parentElement?.toggle(!(atEnd && newCount === 0));
	}

	// The Count bar (spec §4): a colored bar with one part per Status, and under it
	//   ● New (27)  ·  ● Learning 1 (3)  ·  ● Learning 2 (1)  ·  ● Learning 3 (0)  ·  ● Known (140)  ·  ● Ignored (4)
	//   Words 412 · Different 175 · Known 80%
	//   Reading: 1 New word in every 5 (21%)
	// It counts the whole Text, not only this Page. "Words 412" counts repeats too
	// (how much you will read); the bar and the rest count each different Word once.
	// The last line counts New words with repeats too: how often you'll meet one.
	private drawCountBar(): void {
		const barEl = this.countBarEl;
		if (!barEl) return;
		barEl.empty();
		const { counts, total, knownPercent } = countStatuses(this.textWords, (word) => this.plugin.statusOf(word, this.language));

		// The colored bar. Each part is as wide as its share of the Words:
		// styles.css reads the number from --ob-reader-share. A Status with 0 Words has no part.
		const bar = barEl.createDiv({ cls: "ob-reader-count-bar" });
		for (const status of STATUSES) {
			if (counts[status] === 0) continue;
			const part = bar.createDiv({ cls: ["ob-reader-count-part", statusClass(status)] });
			part.setCssProps({ "--ob-reader-share": String(counts[status]) });
			// Hold the mouse over a part to see its name and its share of the bar ("New: 93%";
			// the legend already has the numbers). Obsidian's own tooltips
			// (提示框) wait about 2 seconds; this one shows after 0.3 seconds (your choice).
			setTooltip(part, TEXTS.countPart(TEXTS.statusNames[status], barShare(counts[status], total)), {
				delay: TOOLTIP_DELAY_MS,
				placement: "top",
			});
		}

		// The legend (图例): a colored dot, the Status name and its number in brackets, for all six.
		const legend = barEl.createDiv({ cls: "ob-reader-count-legend" });
		for (const status of STATUSES) {
			const item = legend.createSpan({ cls: "ob-reader-count-item" });
			item.createSpan({ cls: ["ob-reader-count-dot", statusClass(status)] });
			item.appendText(`${TEXTS.statusNames[status]} `);
			item.createEl("b", { text: TEXTS.countNumber(counts[status]) });
		}
		barEl.createDiv({ text: TEXTS.countSummary(this.textWordCount, total, knownPercent), cls: "ob-reader-count-summary" });
		if (this.textWordCount > 0) {
			const statusOf = (word: string) => this.plugin.statusOf(word, this.language);
			const newCount = wordsWithStatus(this.blockTokens, statusOf, NEW_ONLY);
			barEl.createDiv({ text: TEXTS.newShare(newWordShare(newCount, this.textWordCount)), cls: "ob-reader-count-summary" });
			// Release 1.9.1 (spec §2.2): New and Learning 1–3 together; left out when the Text has
			// no Learning Words (it would only say the New line again).
			const unfamiliarCount = wordsWithStatus(this.blockTokens, statusOf, UNFAMILIAR);
			if (unfamiliarCount > newCount) {
				barEl.createDiv({ text: TEXTS.learningShare(newWordShare(unfamiliarCount, this.textWordCount)), cls: "ob-reader-count-summary" });
			}
		}
	}

	// The row under the Text: ←  Page 1 of 3  →. Not shown when a note has only one Page; always
	// shown in a book (stage 3, spec §5).
	private drawPageButtons(page: HTMLElement): void {
		const pageCount = this.pageStarts.length;
		if (pageCount < 2 && !this.book && !this.comic) return;

		const row = page.createDiv({ cls: "ob-reader-page-row" });
		this.drawPageButton(row, -1);
		// Stage 4: in a comic, its page and how many (the buttons name the pages before and after).
		const number = this.comic
			? TEXTS.pageOf(this.textIndex + 1, this.comic.cbz.pages.length)
			: TEXTS.pageOf(this.pageIndex + 1, pageCount);
		row.createSpan({ text: number, cls: "ob-reader-page-number" });
		this.drawPageButton(row, 1);
	}

	// One button of the Page row: ← (step -1) or → (step +1). Grey when there's nowhere to go.
	// In a book, when it crosses into another Chapter or Part, it names it (stage 3, spec §6.1):
	// "VI. MR. TOAD →", "← V. DULCE DOMUM". A long name is cut with "…" (styles.css), and the
	// tooltip shows it whole. The buttons always turn at once (the keys scroll a tall Page first).
	// Stage 4 (spec §9): in a comic, "← Page 6", "Page 8 →".
	private drawPageButton(row: HTMLElement, step: -1 | 1): void {
		const move = whereTo(this.place(), step);
		const name =
			move?.kind !== "text"
				? undefined
				: this.comic
					? TEXTS.comicPageName(move.text + 1)
					: this.book?.book.texts[move.text]?.name;
		const arrow = step < 0 ? "←" : "→";
		const button = row.createEl("button", { cls: "ob-reader-page-button" });
		if (name) {
			button.addClass("ob-reader-page-button-named");
			if (step < 0) button.createSpan({ text: arrow, cls: "ob-reader-page-arrow" });
			button.createSpan({ text: name, cls: "ob-reader-page-name" });
			if (step > 0) button.createSpan({ text: arrow, cls: "ob-reader-page-arrow" });
			setTooltip(button, name);
		} else {
			button.setText(arrow);
			button.setAttr("aria-label", step < 0 ? TEXTS.previousPage : TEXTS.nextPage);
		}
		button.disabled = move === null;
		button.onClickEvent(() => this.move(step));
	}

	// Put each Word of a block in its own small box: a <span> element with CSS classes (类).
	// The classes decide its color in styles.css: one for every Word, one for its Status
	// in the Vocabulary (step 6). Plain text (numbers, links, spaces, Chinese) is added as it is.
	// "blockIndex" is the block's number in the Text.
	private drawWords(blockEl: HTMLElement, blockIndex: number): void {
		const tokens = this.blockTokens[blockIndex] ?? [];
		tokens.forEach((token, tokenIndex) => {
			if (token.word === null) {
				blockEl.appendText(token.text);
			} else {
				const status = this.plugin.statusOf(token.word, this.language);
				const wordEl = blockEl.createSpan({ text: token.text, cls: ["ob-reader-word", statusClass(status)] });
				// Remember which Word this box belongs to ("Teacher's" → "teacher"),
				// and where it is (block and token number), to find its sentence (step 10).
				wordEl.dataset.word = token.word;
				wordEl.dataset.block = String(blockIndex);
				wordEl.dataset.token = String(tokenIndex);
			}
		});
	}

	// A Status changed: paint every Word box on this Page again, with its Status now,
	// count the Count bar again (step 7), and the blue Words for the Finish button (step 8).
	// The rest of the Text is painted when you turn to its Page, so the new color
	// shows everywhere. Only the classes change, so the outline and the scroll place stay.
	repaintStatuses(): void {
		this.drawCountBar();
		this.updateFinishButton();
		if (this.contentsPanel.isOnSide) this.contentsChanged(); // its ✓
		this.contentEl.querySelectorAll<HTMLElement>(".ob-reader-word").forEach((wordEl) => {
			const word = wordEl.dataset.word;
			if (!word) return;
			wordEl.removeClasses(STATUS_CLASSES);
			wordEl.addClass(statusClass(this.plugin.statusOf(word, this.language)));
		});
	}

	// A click anywhere on the page. If it was on a Word: give it the thin outline,
	// and tell the Word card (through the plugin) "this Word was clicked".
	private onPageClick(event: MouseEvent): void {
		const target = event.target;
		if (!(target instanceof HTMLElement) || !target.hasClass("ob-reader-word")) return;
		const word = target.dataset.word;
		if (!word) return;

		// Move the outline: take it off the Word clicked before, put it on this one.
		this.selectedWordEl?.removeClass("ob-reader-selected");
		target.addClass("ob-reader-selected");
		this.selectedWordEl = target;

		void this.plugin.showWordCard(this.getClickedWord(), true); // a real click: may ask by itself
	}

	// The name this Reader shows for its file (stage 3): the book's title (the small grey line, the
	// Shelf's title rule), or the file's or note's name. "Send the book name to Ask AI" sends this.
	bookName(): string {
		return this.book?.title ?? this.file?.basename ?? "";
	}

	// The Word you clicked last on this Page ("peter"), with the sentence and Text you clicked
	// it in, or null. The plugin asks for it when this Reader comes to the front, so the card
	// shows the right Word again (and a first save gets the right sentence, step 10).
	getClickedWord(): ClickedWord | null {
		const wordEl = this.selectedWordEl;
		const word = wordEl?.dataset.word;
		if (!wordEl || !word || !this.file) return null;
		const blockIndex = Number(wordEl.dataset.block);
		const tokens = this.blockTokens[blockIndex] ?? [];
		const tokenIndex = Number(wordEl.dataset.token);
		const sentence = sentenceAround(tokens, tokenIndex);
		// Stage 11 step 5: the Word as written ("Haus"), for the German Dictionary's "w:" mark.
		const written = tokens[tokenIndex]?.text ?? word;
		return { word, written, sentence, textPath: this.file.path, translate: this.translateText(blockIndex, sentence) };
	}

	// Stage 7 (spec §3.2, §4.2): the text 🌐 Translate translates, and its context.
	// A comic: each Bubble is one text block (bubbleBlocks), so the clicked block is the whole Bubble,
	// and the context is every Bubble of the page, one per line, in reading order.
	// A book or note: the clicked sentence, and the text block it's in (the paragraph).
	// A long context is cut to about 2,000 characters around the text (contextAround).
	private translateText(blockIndex: number, sentence: string): { sentence: string; context: string } {
		const blockText = (tokens: Token[]) =>
			tokens
				.map((token) => token.text)
				.join("")
				.replace(/\s+/g, " ")
				.trim();
		if (this.comic !== null && this.comic.file === this.file) {
			const bubble = blockText(this.blockTokens[blockIndex] ?? []);
			const page = this.blockTokens.map(blockText).filter((text) => text !== "").join("\n");
			return { sentence: bubble, context: contextAround(page, bubble) };
		}
		return { sentence, context: contextAround(blockText(this.blockTokens[blockIndex] ?? []), sentence) };
	}

	// --- The Reading log (step 14, spec §11) ---
	// The tracker (reading-session.ts) does the counting. The Reader tells it what you do, and
	// hands the rows of ended sessions to the plugin, which writes them into Reading log.csv.

	// Is this Reader the tab in front, in the Obsidian window in front?
	private isInFront(): boolean {
		return this.app.workspace.getMostRecentLeaf() === this.leaf && this.containerEl.ownerDocument.hasFocus();
	}

	// You clicked, scrolled or pressed a key in the Reader, or on the Word card.
	noteActivity(): void {
		const tracker = this.tracker;
		if (!tracker) return;
		const now = Date.now();
		this.log([...tracker.setInFront(now, this.isInFront()), ...tracker.activity(now)]);
	}

	// Another tab or window came to the front, or this Reader did (the plugin calls this).
	frontChanged(): void {
		this.log(this.tracker?.setInFront(Date.now(), this.isInFront()) ?? []);
	}

	// The plugin's timer (计时器), every 15 seconds: has a 10-minute break ended the session?
	readingTick(): void {
		this.log(this.tracker?.tick(Date.now()) ?? []);
	}

	// The session going on now, for data.json (so a crash doesn't lose it). null = none.
	readingSnapshot(): SessionSnapshot | null {
		return this.tracker?.snapshot() ?? null;
	}

	// The session ends now: the Text is closed, or Obsidian quits. A new click starts a new one.
	endReading(): void {
		this.log(this.tracker?.end(Date.now()) ?? []);
	}

	// A file or a folder was renamed: if it's this Text, the session's row gets the new path.
	readingTextRenamed(oldPath: string, newPath: string): void {
		const tracker = this.tracker;
		if (tracker) tracker.rename(renamedPath(tracker.filePath, oldPath, newPath));
	}

	// You moved past the Page on screen: its blocks and Words count as read.
	private logPageRead(): void {
		const end = this.pageStarts[this.pageIndex + 1] ?? this.blocks.length;
		const blocks: ReadBlock[] = [];
		for (let index = this.firstBlockOnPage(); index < end; index++) blocks.push(this.blockWords(index));
		this.log(this.tracker?.pagePassed(Date.now(), this.firstBlockOnPage(), blocks, this.textKey()) ?? []);
	}

	// "No pages": the blocks you scrolled past count as read. A block counts when it has gone off
	// the top of the screen; when you reach the end of the Text, everything counts.
	private logScrolledPast(): void {
		if (!this.tracker || this.plugin.settings.pageSize !== "none") return;
		const view = this.scroller();
		const top = view.getBoundingClientRect().top;
		const atEnd = view.scrollTop + view.clientHeight >= view.scrollHeight - 4;
		const passed = this.blockEls
			.filter(({ el }) => atEnd || el.getBoundingClientRect().bottom <= top)
			.map(({ index }) => this.blockWords(index));
		if (passed.length > 0) this.log(this.tracker.scrolledPast(Date.now(), passed, this.textKey()));
	}

	// A block and how many Words it has, repeats too.
	private blockWords(index: number): ReadBlock {
		const words = (this.blockTokens[index] ?? []).filter((token) => token.word !== null).length;
		return { index, words };
	}

	// Rows of ended sessions go to the plugin, to be written into Reading log.csv.
	private log(rows: LogRow[]): void {
		if (rows.length > 0) this.plugin.logReading(rows);
	}

	// ✕: show the same file as a normal note again, in this same tab. A book file (a .txt) goes back
	// to Plain view instead, which opens at its own Bookmark (spec §10); stage 3 (spec §9): Plain view
	// becomes its view used last, and the swap adds no step to the tab's history (main.ts).
	// setViewState swaps the view inside this tab and hands it the file.
	private async backToNote(): Promise<void> {
		if (!this.file) return;
		if (isBookFile(this.file)) {
			await this.plugin.openInPlainView(this.file, this.leaf);
			return;
		}
		await this.leaf.setViewState({ type: "markdown", state: { file: this.file.path }, active: true });
	}
}

// Stage 3: a book the Reader shows by its Chapters (EPUB, .txt), or (stage 4) by its pages (CBZ).
function isReaderBook(file: TFile): boolean {
	return READER_BOOK_EXTENSIONS.includes(file.extension);
}

// Stage 4: a comic, shown one page at a time with its picture (spec §8).
function isComic(file: TFile): boolean {
	return file.extension.toLowerCase() === "cbz";
}

// A book file (EPUB, CBZ, .txt; spec §1 "Words") belongs to Plain view, not to Obsidian's editor.
function isBookFile(file: TFile): boolean {
	return PLAIN_VIEW_EXTENSIONS.includes(file.extension);
}

// Release 1.8.1: where a Bubble edit sits among the Bubbles (a new box: the place it would be saved at).
function placeOf(edit: BubbleEdit): number {
	return typeof edit === "number" ? edit : edit.at;
}

// Saving the edit at place "changedAt" added (+1) or deleted (−1) a Bubble there: the next edit's
// place moves with the Bubbles after it.
function placeAfterChange(edit: BubbleEdit, changedAt: number, change: number): BubbleEdit {
	const place = placeOf(edit);
	const moves = (change > 0 && place >= changedAt) || (change < 0 && place > changedAt);
	if (!moves) return edit;
	return typeof edit === "number" ? edit + change : { ...edit, at: edit.at + change };
}
