// Plain view (纯阅读视图): a book file shown just for reading, with foliate-js's book look
// (spec §1–§4). Its own kind of view (视图类型), next to the Reader.
// Step 1: an EPUB opens on its first page. Step 2: moving through it (← →, the keys, the wheel,
// the Progress line's bar, links) and Settings → Books → Move. Step 3: its Bookmark.
// Step 4: the first time a book opens, its language is asked before it shows (spec §9).
// Step 5: ☰ and Aa in the tab header, with their panels (spec §5, §6).
// Step 6: a .txt opens here too, as a fake book (spec §7.1, §7.2, §7.4).
// Step 7: a .txt is cut into chapters at its headings, picked by the book's language (spec §7.3).
// Changing the language cuts it again (its rule stamp changes, languageSaved).
// Step 8: 🎓 on a .txt opens the Reader in this same tab (spec §10; main.ts openTextInReader).
// Step 9: a .cbz comic opens here too (spec §8.1, §8.2, §8.4, §8.6): our own CBZ loader
// (cbz-loader.ts), ← → following the comic's direction, "Pages 2–3 of 12", its Bookmark.
// Step 10: a comic's own Aa panel (Pages, Fit, Direction), Page width's wheel, and "go to page"
// (spec §8.3, §8.5).
// Step 12: the Reading log (spec §12.3–§12.5): one reading session per tab, fed only by what you
// do; Pages read and Words read from what you moved past (plain-reading.ts).
// Stage 4.8 step 1: the words you selected (bookSelection), and an `#obr=` link opening the book at
// some words (setEphemeralState, spec §2.2).
// Stage 4.8 step 2: 📝 by the words you select (EPUB, .txt; not comics), and the floating box for an
// Excerpt note (spec §3.1, §4); the command "New excerpt note from the selection" (main.ts).
// Stage 4.8 step 4: 🔖 page bookmarks (spec §6.1): 🔖 in the top bar, filled when the page on screen
// has one; ☰ with two tabs, Contents | Bookmarks (a comic gets ☰ back, with Bookmarks only; since
// stage 5 step 5a with its pages too, as in the Reader).
// Stage 4.9 step 1: the words of your Excerpt notes are painted (EPUB, .txt), and follow the notes.

import { FileView, Notice, Scope, TFile, WorkspaceLeaf } from "obsidian";
import type ObReaderPlugin from "../main";
import {
	type BookContents,
	type BookHighlight,
	type BookOptions,
	type BookPages,
	type BookPlace,
	type BookSelection,
	type ContentsItem,
	type OpenBook,
	type StartPlace,
	compareCfi,
	openBook,
	openComic,
	openTxtBook,
	problemOf,
} from "../books/foliate";
import { openCbz } from "../books/cbz-loader";
import { comicStartPage } from "../books/comic-pages";
import type { TxtStamps } from "../records/file-records";
import { type TxtBook, makeTxtBook, txtRule } from "../books/txt-book";
import { LANGUAGE_CODES } from "../languages";
import { bookCss } from "../books/book-css";
import { type BookmarkRow, type ContentsTab, HeaderPanel, drawComicLook, drawContentsPanel, drawLook } from "./plain-panels";
import { ContentsPanel } from "./contents-panel";
import { newFolds } from "./contents-rows";
import {
	type PageBookmark,
	type PageOnScreen,
	bookmarkKey,
	bookmarkTarget,
	bookmarksOnPage,
	firstWords,
	removePageBookmark,
	renamePageBookmark,
	togglePageBookmark,
} from "../records/page-bookmarks";
import type { BookSettings, ComicSettings } from "../settings";
import { WheelRolls } from "../books/plain-moving";
import { PagePause, type Shown, comicPageOfKey, movedPast } from "../records/plain-reading";
import { type LogRow, type SessionSnapshot, ReadingTracker } from "../records/reading-session";
import { type PageWordsOf, comicSessionWords, comicTextWords } from "../records/estimate-words";
import { VIEWS, readingKind } from "../records/reading-log";
import { renamedPath } from "../words/sentence-list";
import { ProgressLine } from "./progress-line";
import { ViewAudio } from "../audio/player-bar";
import { shelfTime } from "../shelf/shelf";
import { READER_BOOK_EXTENSIONS } from "../records/last-view";
import { PLAIN_ENDINGS } from "../books/book-types";
import type { LanguageBox } from "../modals/language-modal";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";
import { type BookExactPlace, bookPlaceSubpath, readBookPlaceSubpath, wordsCheck } from "../notes/exact-place";
import { SelectButton } from "../notes/select-button";
import { closeNoteBox } from "../notes/note-box";
import { startExcerptNote } from "../notes/note-file";
import { bookHighlights } from "../notes/book-notes";
import { type Highlight, bookWordsIn, colorValue } from "../notes/highlight-colors";
import type { HighlightBox } from "../notes/highlight-box";
import { openHighlightBox } from "../notes/highlight-notes";

// How far ↑ or ↓ scrolls the page (pixels): the browser's own step.
const ARROW_SCROLL_PX = 40;

// Stage 4.9 (spec §3): after a note changed, this long until the book is painted again.
const HIGHLIGHT_WAIT_MS = 300;

// Stage 11.5 step 3: a comic's Comic text file is read again after this long (comicWords).
const COMIC_TEXT_FRESH_MS = 60_000;

// A unique name for Plain view. Obsidian uses it to find the view.
export const VIEW_TYPE_PLAIN = "ob-reader-plain-view";

// The file types that open in Plain view (spec §2): every book type Plain view opens (books/book-types.ts;
// stage 4.7: not PDF, which stays Obsidian's).
export const PLAIN_VIEW_EXTENSIONS = PLAIN_ENDINGS;

// Book files (spec §1 "Words"): every one has a language, and right-click → "Change language…"
// (spec §9.4). Stage 3: the list itself lives in records/last-view.ts (the view used last needs it).
export { BOOK_FILE_EXTENSIONS } from "../records/last-view";

// The keys that move through a book (spec §4.1, §8.2), with no Ctrl, Alt or Shift.
// ← and → are sides ("left", "right"): which one is "next" depends on the direction (a comic can
// read right to left). Page Down and Page Up always mean next and before.
type KeyMove = "next" | "prev" | "left" | "right";
const KEY_MOVES: Record<string, KeyMove> = {
	ArrowRight: "right",
	PageDown: "next",
	ArrowLeft: "left",
	PageUp: "prev",
};

export class PlainView extends FileView {
	private readonly plugin: ObReaderPlugin;
	// The book on screen. null = none (still opening, or it couldn't be opened).
	private book: OpenBook | null = null;
	// Counts each opening. When a tab closes or another file comes while a book is still
	// opening, the number changes, and the old opening knows it's not wanted any more.
	private opening = 0;
	// The wheel's rolls in this tab (plain-moving.ts).
	private readonly wheel = new WheelRolls();
	// Step 4 (spec §9): the language box while it's open for this tab, and whether the tab shows
	// "Choose this book's language to open it." (you closed the box without an answer).
	private languageBox: LanguageBox | null = null;
	private waitingForLanguage = false;
	// Step 5: the panels under ☰ and Aa in the tab header (made in onload).
	private contentsPanel: ContentsPanel | null = null;
	// Stage 5 step 5a: which of ☰'s lines are folded in the open book, and the line it marks now.
	private contentsFolds = newFolds();
	private markedChapter = "";
	private comicPages: ContentsItem[] = []; // a comic's ☰ lines: "Page 1, Page 2 …"
	private lookPanel: HeaderPanel | null = null;
	// Step 8: 🎓 in the tab header (made in onload; shown only on a .txt).
	private readerIcon: HTMLElement | null = null;
	// Step 10: Aa shows the comic's own panel.
	private lookIcon: HTMLElement | null = null;
	private contentsIcon: HTMLElement | null = null;
	// Stage 4.5 (spec §4): 🎧 and the Player bar (made in onload, after the other icons).
	private viewAudio: ViewAudio | null = null;
	// Step 6 (spec §7.4): a .txt's stamps, as the text on screen was read, and the last place the
	// book showed (a .txt that changes is read again there).
	private txtStamps: TxtStamps | null = null;
	private lastPlace: BookPlace | null = null;
	// The line under the book (null: no book shown). Stage 2b step 7: drawn again when the book's
	// Reading state changes elsewhere (shelfChanged).
	private progressLine: ProgressLine | null = null;
	// Step 12 (spec §12.4): what was on screen before your move, for the Reading log's counting.
	private readingShown: Shown | null = null;
	private pagePause = new PagePause(); // did you stop on it? (stage 11.5 step 3)
	// Stage 11.5 step 3: the comic's pictures by page number (from 0), for its Comic text's words.
	private comicPageNames: readonly string[] | null = null;
	// Step 12: this tab's reading session (reading-session.ts). null = no book shown yet.
	private tracker: ReadingTracker | null = null;
	// You opened this file yourself (not Obsidian putting its tabs back when it starts): showing the
	// book starts a session (spec §12.3).
	private openedByYou = false;
	// Stage 4.8 (spec §2.2): an `#obr=` link's place, waiting for the book to show (it was still
	// opening, or waiting for its language).
	private placeToGo: BookExactPlace | null = null;
	// Stage 4.8 step 2 (spec §3.1): 📝 by the selected words, and the wait after the selection changes
	// (it changes with every letter while you drag: 📝 shows when you stop).
	private readonly selectButton = new SelectButton();
	private selectionTimer: number | null = null;
	private highlightTimer: number | null = null; // stage 4.9: a note changed, painting soon
	// Stage 4.9 step 3 (spec §8): the small box of the painted words you clicked. "boxOpening" counts:
	// anything that closes the box also stops one that's still being made. "press": what the last press
	// in the book's page closed (that click then does nothing more).
	private highlightBox: HighlightBox | null = null;
	private boxOpening = 0;
	private press = { closedPanel: false, boxOf: "" };
	// Stage 4.8 step 4 (spec §6.1): 🔖 in the tab header, ☰'s tab shown (Contents or Bookmarks), and
	// the Bookmarks rows ☰ shows now (drawn again only when they change, so a name being typed stays).
	private bookmarkIcon: HTMLElement | null = null;
	private contentsTab: ContentsTab = "contents";
	private drawnBookmarkRows = "";
	// Release 1.8.1 (spec §7): the see-through cover laid over a zoomed comic page, so a drag and a
	// double-click happen in Obsidian's own page (not inside the page's frame). null: not zoomed.
	private zoomCover: HTMLElement | null = null;

	constructor(leaf: WorkspaceLeaf, plugin: ObReaderPlugin) {
		super(leaf);
		this.plugin = plugin;
		// A normal tab in the middle, with Back/Forward history.
		this.navigation = true;
		// The keys (spec §4.1). A "scope" (按键范围) is Obsidian's list of keys for the tab in
		// front: while this tab is in front, ← → Page Up Page Down come here first. Other keys go on
		// to Obsidian (this.app.scope), so its own shortcuts still work.
		this.scope = new Scope(this.app.scope);
		for (const [key, keyMove] of Object.entries(KEY_MOVES)) {
			this.scope.register([], key, () => {
				// Typing in a box (Obsidian's own, somewhere in this tab): the key is for the box.
				if (isTypingIn(this.contentEl.ownerDocument.activeElement)) return true;
				this.move(keyMove);
				return false; // handled: the browser doesn't do its own thing with the key
			});
		}
		// Stage 4.5 step 3: Space plays / pauses a book with Audio (ViewAudio.spaceKey); on a book
		// without Audio it goes on as before. (" " is the key's name; "Space" in case Obsidian uses that.)
		for (const key of [" ", "Space"]) {
			this.scope.register([], key, () => {
				if (isTypingIn(this.contentEl.ownerDocument.activeElement)) return true;
				return !this.viewAudio?.spaceKey(); // handled: false, so the browser doesn't scroll or click too
			});
		}
		// Release 1.8.1 (spec §7): Esc takes a zoomed comic back to the fit; otherwise it goes on.
		// Stage 4.9: an open small box takes it first.
		this.scope.register([], "Escape", () => !(this.escapeHighlightBox() || this.resetComicZoom()));
		// ↑ ↓ scroll the page where scrolling means something (a comic with Page width or zoomed, a
		// book with Move: Scroll), wherever the keyboard is in this tab. Before, they were only the
		// browser's own keys inside the book's page: after a click on the → button they did nothing
		// until you clicked the page (found in stage 11.5 step 3). Elsewhere they go on as before.
		for (const [key, step] of [
			["ArrowDown", 1],
			["ArrowUp", -1],
		] as const) {
			this.scope.register([], key, () => {
				if (isTypingIn(this.contentEl.ownerDocument.activeElement)) return true;
				return !this.scrollByKey(step);
			});
		}
	}

	// ↑ (step -1) or ↓ (step 1): scroll the page a little. false when nothing here scrolls (a book
	// turning pages): the key goes on as before.
	private scrollByKey(step: 1 | -1): boolean {
		const book = this.book;
		if (!book) return false;
		const pixels = step * ARROW_SCROLL_PX;
		if (book.isComic && book.comicZoomed) {
			this.noteActivity();
			book.moveZoomedComic(0, -pixels);
			return true;
		}
		if (!book.scrolled) return false;
		this.noteActivity();
		this.closeHighlightBox();
		book.scrollPageBy(pixels);
		return true;
	}

	getViewType(): string {
		return VIEW_TYPE_PLAIN;
	}

	// The icon on the tab: a book (not Obsidian's open book, which means its reading view).
	getIcon(): string {
		return ICONS.plainView;
	}

	// The name on the tab: the file name without its ending, the same rule as the Reader.
	getDisplayText(): string {
		return this.file ? this.file.basename : TEXTS.plainTabNoFile;
	}

	// Another file opened in this tab: Plain view shows it only if it's a book file.
	canAcceptExtension(extension: string): boolean {
		return PLAIN_VIEW_EXTENSIONS.includes(extension);
	}

	onload(): void {
		super.onload();
		this.contentEl.addClass("ob-reader-plain");
		// The Reading log (spec §12.3): a click, a key or a wheel roll anywhere in this tab is you
		// doing something: the strip beside the page, ← →, the Progress line, the page box, the ☰ and
		// Aa panels, the tab header's icons. (Inside the book's pages: onPage… below.) "capture": heard
		// first, even when something stops the event later.
		for (const type of ["pointerdown", "keydown", "wheel"] as const) {
			this.registerDomEvent(this.containerEl, type, () => this.noteActivity(), { capture: true, passive: true });
		}
		// Obsidian's theme changed (light ↔ dark, another theme): send the book our CSS again.
		this.registerEvent(this.app.workspace.on("css-change", () => this.book?.setStyles(this.css())));
		// Stage 4.5 step 2: the window's size changed: Obsidian's status bar may cover → now, or not.
		this.registerEvent(this.app.workspace.on("resize", () => this.progressLine?.clearStatusBar()));
		// A file changed on disk ("modify"): if it's the .txt in this tab, it's read again (spec §7.4).
		this.registerEvent(
			this.app.vault.on("modify", (changed) => {
				if (changed === this.file) this.txtChanged();
			}),
		);
		// Stage 4.9 (spec §3): a note may have changed: the book's Painted highlights follow. Obsidian
		// says "changed" and "deleted" for a note, "resolved" when it knows where all links lead (also
		// after it starts), and only "rename" for a new name.
		const { metadataCache, vault } = this.app;
		const soon = () => this.highlightsSoon();
		this.registerEvent(metadataCache.on("changed", soon));
		this.registerEvent(metadataCache.on("deleted", soon));
		this.registerEvent(metadataCache.on("resolved", soon));
		this.registerEvent(vault.on("rename", soon));
		// The tab header's icons (spec §3): addAction puts each new icon to the LEFT of the ones
		// before it, so 🎓 comes first, then Aa, then ☰, to read "☰ Aa 🎓".
		// Step 8 (spec §10): 🎓 opens the Reader. Shown on a .txt, an EPUB and a comic (onLoadFile).
		this.readerIcon = this.addAction(ICONS.reader, TEXTS.openInReader, () => {
			if (this.file) void this.plugin.openTextInReader(this.file, this.leaf);
		});
		this.readerIcon.hide();
		const lookIcon = this.addAction(ICONS.look, TEXTS.lookPanel, () => this.lookPanel?.toggle());
		const contentsIcon = this.addAction(ICONS.contents, TEXTS.contentsPanel, () => this.contentsPanel?.toggle());
		this.lookIcon = lookIcon;
		this.contentsIcon = contentsIcon;
		this.lookPanel = new HeaderPanel(this.containerEl, lookIcon, (panelEl) => {
			if (this.file?.extension === "cbz") {
				drawComicLook(
					panelEl,
					this.plugin.settings.comics,
					this.comicRightToLeft(),
					(changed) => void this.changeComicLook(changed),
					(rightToLeft) => this.changeDirection(rightToLeft),
				);
			} else {
				drawLook(panelEl, this.plugin.settings.books, (changed) => void this.changeLook(changed));
			}
		});
		this.contentsPanel = new ContentsPanel(this.containerEl, contentsIcon, {
			draw: (panelEl) => this.drawContentsPanel(panelEl),
			// foliate sees the new width by itself, and stays at the same words.
			keepPlace: () => () => this.pageResized(),
			remember: (open) => {
				if (!this.isComicFile()) void this.plugin.rememberContentsOpen(open);
			},
			width: () => this.plugin.settings.contentsWidth,
			saveWidth: (width) => void this.plugin.rememberContentsWidth(width),
		});
		// Stage 4.5 (spec §4.1): 🎧, added after ☰ so it sits left of it: "🎧 ☰ Aa 🎓".
		this.viewAudio = new ViewAudio(this, this.plugin);
		// Stage 4.8 step 4 (spec §6.1): 🔖, added last: "🔖 🎧 ☰ Aa 🎓".
		this.bookmarkIcon = this.addAction(ICONS.pageBookmark, TEXTS.pageBookmarkAdd, () => this.togglePageBookmark());
		this.bookmarkIcon.addClass("ob-reader-bookmark-icon");
	}

	onunload(): void {
		this.closePanels();
		this.contentsPanel?.close();
		this.hideSelectButton();
		this.closeHighlightBox();
		if (this.highlightTimer !== null) window.clearTimeout(this.highlightTimer);
		this.highlightTimer = null;
		closeNoteBox(this.containerEl);
		super.onunload();
	}

	// Obsidian puts a file into this tab.
	async onLoadFile(file: TFile): Promise<void> {
		await super.onLoadFile(file);
		// 🎓 on a .txt, (since stage 3, spec §2) an EPUB and (since stage 4) a comic.
		this.readerIcon?.toggle(READER_BOOK_EXTENSIONS.includes(file.extension));
		// Its Aa has its own panel and tooltip (spec §8.3). Stage 5 step 5a: its ☰ is the same as a
		// book's: Contents (its pages) and Bookmarks.
		const comic = file.extension === "cbz";
		this.contentsIcon?.setAttr("aria-label", TEXTS.contentsAndBookmarksPanel);
		// Stage 5 step 5a: ☰ on the left, if you left it open (a book; a comic starts without it). It stays
		// empty until the book shows.
		this.contentsFolds = newFolds();
		this.contentsPanel?.newFile(!comic && this.plugin.settings.contentsOpen);
		this.showBookmarkState();
		this.lookIcon?.setAttr("aria-label", comic ? TEXTS.comicLookPanel : TEXTS.lookPanel);
		this.lookPanel?.close(); // it may show a book's choices, and this may be a comic now
		this.viewAudio?.attach(file); // stage 4.5: 🎧 and the Player bar
		// Step 12: opening a book yourself starts a session, once it shows (not the time in the
		// language box). When Obsidian is still starting and puts this tab back, nothing counts.
		this.openedByYou = this.app.workspace.layoutReady;
		await this.openFile(file);
	}

	// Show this file: first its language, if it was never asked (spec §9.1), then the book.
	private async openFile(file: TFile): Promise<void> {
		this.closeBook();
		const opening = ++this.opening;
		this.contentEl.empty();
		this.waitingForLanguage = false;
		if (this.plugin.fileRecords.languageOf(file.path) === undefined) {
			// Not awaited: Obsidian waits for onLoadFile (also while it starts and puts your tabs
			// back), and it shouldn't wait for you to answer a box.
			void this.askLanguageFirst(file, opening);
			return;
		}
		await this.showBook(file, opening);
	}

	// The language box, before the book shows. Answered → saved, and the book opens.
	// Closed without an answer → the line "Choose this book's language to open it." (spec §9.1).
	private async askLanguageFirst(file: TFile, opening: number): Promise<void> {
		const filled = await this.plugin.languageToFill(file);
		if (opening !== this.opening) return;
		const box = this.plugin.firstLanguageBox(file, filled);
		this.languageBox = box;
		const answer = await box.answer;
		if (this.languageBox === box) this.languageBox = null;
		if (opening !== this.opening) return; // the tab closed, or another file came
		if (answer === null) {
			this.showChooseLanguage(file);
			return;
		}
		this.plugin.setLanguage(file.path, answer);
		await this.showBook(file, opening);
	}

	// "Choose this book's language to open it." [Choose language]
	private showChooseLanguage(file: TFile): void {
		this.waitingForLanguage = true;
		this.contentEl.empty();
		const lineEl = this.contentEl.createDiv({ cls: "ob-reader-plain-problem" });
		lineEl.createDiv({ text: TEXTS.chooseLanguageLine });
		const button = lineEl.createEl("button", { text: TEXTS.chooseLanguageButton, cls: "mod-cta ob-reader-plain-choose-language" });
		button.addEventListener("click", () => void this.openFile(file));
	}

	// A language was saved for a file (main.ts). This tab was waiting for it (you closed the box,
	// then chose one with right-click → Change language…): the book opens now.
	// A .txt on screen is read again, at the same place: the language picks its old encoding (spec §7.1,
	// §9.4), and its rule stamp changed.
	languageSaved(path: string): void {
		const file = this.file;
		if (file?.path !== path) return;
		// Step 12 (spec §12.5): the session going on ends, its row with the old language. The next
		// thing you do starts a new one, with the new language.
		if (this.tracker) {
			this.endReading();
			this.tracker = null;
			if (this.book) this.startReading(file);
		}
		if (this.waitingForLanguage) void this.openFile(file);
		else if (this.txtStamps && this.txtStamps.rule !== txtRule(this.plugin.fileRecords.languageOf(path) ?? "")) {
			this.readAgain(file);
		}
	}

	// The book itself (the language is known now). "startAt": where to open it; none given: at its
	// Bookmark (Files.json).
	private async showBook(file: TFile, opening: number, startAt?: StartPlace[]): Promise<void> {
		this.contentEl.empty();
		const bookEl = this.contentEl.createDiv({ cls: "ob-reader-plain-book" });
		// The wheel on the empty strip beside the page (outside the book's pages, in Obsidian's
		// own page). "passive: false": it may stop the browser's own scrolling.
		bookEl.addEventListener("wheel", (event) => this.onWheel(event), { passive: false });
		this.zoomCover = null; // the old book's cover went with contentEl.empty()
		const line = new ProgressLine(this.contentEl, {
			prev: () => this.move("prev"),
			next: () => this.move("next"),
			jump: (fraction) => this.jump(fraction),
			goToPage: (page) => this.goToPage(page),
			// "✓ Mark as finished" at the very end of a Shelf book (stage 2b, spec §10.3).
			shelf: () => (this.isShelfBook() ? { finished: this.plugin.fileRecords.finishedOn(file.path) } : null),
			markFinished: () => this.plugin.fileRecords.setReadingState(file.path, "finished", shelfTime(new Date())),
		});
		this.progressLine = line;
		try {
			const options: BookOptions = {
				css: this.css(),
				scrolled: this.plugin.settings.books.move === "scroll",
				pages: this.pages(),
				startAt: [], // filled in below
				highlights: this.highlights(),
				onPlace: (place: BookPlace) => {
					// 📝 (spec §3.1): a real move (a turn, a jump) takes it away at once. foliate also says
					// where it is without moving (the page took the focus, a new layout, ~0.7 s after you
					// select): then 📝 is only placed again by the words (it went away just as you clicked).
					// Release 1.8.1 (spec §7): a page turn (or jump) shows the new page at the fit.
					if (place.move !== null) this.resetComicZoom();
					if (place.move !== null) this.closeHighlightBox(); // stage 4.9 (spec §8.3)
					if (place.move !== null) this.selectButton.hide();
					else if (this.selectButton.isShown()) this.selectionChangedSoon();
					this.countReading(place);
					this.lastPlace = place;
					line.show(place);
					this.keepBookmark(place);
					this.showChapterInContents();
					this.showBookmarkState(); // 🔖 filled or not, for the page on screen now
				},
				onMoveFailed: (error) => this.moveFailed(error),
				// Inside the book's pages (spec §4.1, §14.4).
				onPageKey: (event) => this.onPageKey(event),
				onPageWheel: (event) => this.onWheel(event),
				// A click on the page makes this the tab in front, so the keys come here. It's also a
				// click outside the panels (the page is its own document, so they don't see it).
				onPagePointerDown: () => {
					this.noteActivity();
					this.press = { closedPanel: this.hasPanelOver(), boxOf: this.highlightBox?.paths.join("\n") ?? "" };
					this.closePanels();
					this.closeHighlightBox();
					this.app.workspace.setActiveLeaf(this.leaf, { focus: false });
				},
				onPageClick: (event) => this.clickOnPage(event),
				onPageSelectionChange: () => this.selectionChangedSoon(),
			};
			// Obsidian hands a plugin the whole file, so the whole book is in memory while it's open.
			// Its Bookmark (Files.json): the exact place, then the fraction, then the start (spec §11.3).
			// A .txt's exact place only when its stamps match (spec §7.4).
			let book: OpenBook;
			if (file.extension === "txt") {
				const { txt, stamps } = await this.readTxt(file);
				if (opening !== this.opening) return;
				this.txtStamps = stamps;
				if (!txt) {
					this.showProblem(TEXTS.txtNotUtf8);
					return;
				}
				const places = startAt ?? this.plugin.fileRecords.plainViewPlaces(file.path, this.txtStamps ?? undefined);
				book = await openTxtBook(bookEl, txt, { ...options, startAt: places });
			} else if (file.extension === "cbz") {
				// A comic (spec §8): its zip opened once by our own loader. Its Bookmark: the picture by
				// its name, then by its number, then the start (spec §8.6); or "startAt" (opened again
				// after a change of Pages or Direction). Its direction: yours, if you changed it, else its
				// ComicInfo.xml's (spec §8.3). Pages and Fit: Settings → Comics.
				const comic = await openCbz(this.app, file);
				if (opening !== this.opening) {
					comic.close();
					return;
				}
				this.comicPageNames = comic.pages;
				this.comicPages = comic.pages.map((_name, index) => ({ label: TEXTS.comicPageName(index + 1), href: String(index), children: [] }));
				const page = startAt ? null : comicStartPage(comic.pages, this.plugin.fileRecords.comicBookmark(file.path));
				const direction = this.plugin.fileRecords.directionOf(file.path);
				const comics = this.plugin.settings.comics;
				const look = {
					rightToLeft: direction ? direction === "rtl" : comic.info.rightToLeft,
					twoPages: comics.pages === "two",
					fit: comics.fit,
				};
				const places = startAt ?? (page === null ? [] : [{ page }]);
				book = await openComic(bookEl, comic, look, { ...options, startAt: places });
			} else {
				const data = await this.app.vault.readBinary(file);
				if (opening !== this.opening) return;
				const places = startAt ?? this.plugin.fileRecords.plainViewPlaces(file.path);
				book = await openBook(bookEl, data, file.name, { ...options, startAt: places });
			}
			if (opening !== this.opening) {
				book.close();
				return;
			}
			this.book = book;
			this.contentsPanel?.redraw(); // stage 5 step 5a: its contents list is known now
			this.startReading(file);
			const place = this.placeToGo;
			this.placeToGo = null;
			if (place) void this.goToExactPlace(place);
		} catch (error) {
			if (opening !== this.opening) return;
			console.error(`Ob Reader couldn't open ${file.path}`, error);
			// One line in the tab instead of a white page (spec §2).
			this.showProblem(TEXTS.bookOpenFailed(problemOf(error)));
		}
	}

	// One line in the tab instead of the book.
	private showProblem(text: string): void {
		this.contentEl.empty();
		this.contentEl.createDiv({ cls: "ob-reader-plain-problem", text });
	}

	// A .txt → its fake book (spec §7.1–§7.3), and its stamps (spec §7.4). txt null: the file isn't
	// saved in an encoding Ob Reader can read ("This file isn't saved as UTF-8 …").
	private async readTxt(file: TFile): Promise<{ txt: TxtBook | null; stamps: TxtStamps }> {
		const language = this.plugin.fileRecords.languageOf(file.path) ?? "";
		// The file stamp, taken before the file is read: if it changes while it's read, the
		// "modify" that follows reads it again.
		const stamps: TxtStamps = { rule: txtRule(language), size: file.stat.size, changed: file.stat.mtime };
		const read = await this.plugin.readTxt(file);
		if ("problem" in read) return { txt: null, stamps };
		const txt = makeTxtBook(read.text, {
			title: file.basename,
			// foliate gets the code only for a language Ob Reader knows (spec §7.3).
			language: LANGUAGE_CODES.includes(language) ? language : null,
			partLabel: TEXTS.txtPart,
		});
		return { txt, stamps };
	}

	// The .txt in this tab changed on disk (you saved it in Notepad, a sync tool wrote it): it's read
	// again at the same fraction (spec §7.4). Not while it's still waiting for its language, and not
	// when the file's size and change time are still the ones it was read with.
	private txtChanged(): void {
		const file = this.file;
		const stamps = this.txtStamps;
		if (!file || file.extension !== "txt" || !stamps) return;
		if (file.stat.size === stamps.size && file.stat.mtime === stamps.changed) return;
		this.readAgain(file);
	}

	// Read the .txt again and open it where the book is now (how far into the whole book), not at
	// its exact place: that may point to other text now. Before any place was shown: at its Bookmark.
	private readAgain(file: TFile): void {
		const fraction = this.lastPlace?.fraction;
		this.closeBook();
		const opening = ++this.opening;
		void this.showBook(file, opening, fraction === undefined ? undefined : [{ fraction }]);
	}

	// Stage 3 (spec §10): "Sync reading progress" moved this book's Bookmark: open the book again
	// there, at once. Opening isn't a real move, so nothing is saved and no reading is counted.
	openAtBookmark(): void {
		const file = this.file;
		if (!file || !this.book) return;
		this.closeBook();
		const opening = ++this.opening;
		void this.showBook(file, opening);
	}

	// Stage 4.8 (spec §2.2): Obsidian hands a view the `#…` part of a link that opened it ("subpath",
	// official), after the file is in the tab, and also when the book is already open here. An
	// `#obr=` part: go to those words. Any other part is ignored.
	setEphemeralState(state: unknown): void {
		super.setEphemeralState(state);
		const subpath = (state as { subpath?: unknown } | null)?.subpath;
		const place = typeof subpath === "string" ? readBookPlaceSubpath(subpath) : null;
		if (!place) return;
		if (this.book) void this.goToExactPlace(place);
		else this.placeToGo = place; // still opening, or waiting for its language: when it shows
	}

	// Go to an exact place and select its words: a jump (no reading counted, spec §2.2). When the
	// words there aren't the link's words any more (their fingerprint), or the CFI can't be found:
	// the place as a fraction, with a Notice.
	private async goToExactPlace(place: BookExactPlace): Promise<void> {
		const book = this.book;
		if (!book || book.isComic) return;
		try {
			const found = await book.selectPlace(place.cfi);
			if (book !== this.book) return;
			if (found && (place.words === null || wordsCheck(found.text) === place.words)) return;
			book.deselect();
			if (place.at === null) {
				new Notice(TEXTS.exactPlaceNotFound);
				return;
			}
			await book.goToFraction(place.at);
			new Notice(TEXTS.exactPlaceNear);
		} catch (error) {
			this.moveFailed(error);
		}
	}

	// Stage 4.8: the words selected in the book on screen, or null (none, no book, a comic).
	bookSelection(): BookSelection | null {
		return this.book?.selection() ?? null;
	}

	// Stage 4.8 step 2: can this tab make an Excerpt note? A book with text (EPUB, .txt), not a comic.
	canMakeExcerpt(): boolean {
		return this.file !== null && this.file.extension !== "cbz" && this.book !== null && !this.book.isComic;
	}

	// The command "New excerpt note from the selection" (spec §3.1): the box for the selected words;
	// none selected: "Select some words first."
	newExcerptNote(): void {
		const file = this.file;
		const selected = this.bookSelection();
		if (!file || !selected) {
			new Notice(TEXTS.selectWordsFirst);
			return;
		}
		this.excerptFrom(file, selected);
	}

	// 📝 or the command: the floating box with these words (notes/note-file.ts), over this tab. The
	// link goes to the exact place: the CFI, how far into the book, the words' fingerprint.
	private excerptFrom(file: TFile, selected: BookSelection): void {
		this.hideSelectButton();
		this.closeHighlightBox();
		void startExcerptNote(this.plugin, this.containerEl, file, {
			text: selected.text,
			place: selected.chapter ?? "",
			subpath: bookPlaceSubpath({ cfi: selected.cfi, at: selected.fraction, words: wordsCheck(selected.text) }),
		});
	}

	// --- Stage 4.9: Painted highlights (spec §2, §3) ---

	// What to paint in this book: the words of its Excerpt notes, asked from Obsidian's list. Nothing
	// while "Show highlights" is off (spec §10).
	private highlights(): BookHighlight[] {
		return this.highlightNotes().map(({ note, cfi, words, color }) => ({ key: note, cfi, words, color: colorValue(color) }));
	}

	private highlightNotes(): Highlight[] {
		if (!this.file || this.isComicFile() || !this.plugin.settings.books.showHighlights) return [];
		return bookHighlights(this.app, this.file.path, bookWordsIn);
	}

	// The book and the small box show the highlights as the notes are now.
	private showHighlights(): void {
		this.book?.setHighlights(this.highlights());
		this.highlightBox?.update(new Map(this.highlightNotes().map(({ note, color }) => [note, color])));
	}

	// A plain click on the book's page (spec §8.4). On painted words: their small box. Not when the press
	// only closed a panel, or the box of these same words.
	private clickOnPage(event: MouseEvent): void {
		const found = this.book?.highlightsAt(event);
		if (!found || this.press.closedPanel || this.press.boxOf === found.keys.join("\n")) return;
		const opening = ++this.boxOpening;
		const tab = { host: this.containerEl, areaEl: this.contentEl, leaf: this.leaf };
		void openHighlightBox(this.app, tab, found, found.keys, {
			repaint: () => this.showHighlights(),
			closed: () => (this.highlightBox = null),
			wanted: () => opening === this.boxOpening,
		}).then((box) => {
			if (box) this.highlightBox = box;
		});
	}

	// What closes the small box: spec §8.3.
	private closeHighlightBox(): void {
		this.boxOpening++;
		this.highlightBox?.close();
	}

	// Esc. true: the box used it (the question went, or the box).
	private escapeHighlightBox(): boolean {
		if (!this.highlightBox) return false;
		this.highlightBox.escape();
		return true;
	}

	// A note changed somewhere: look once, a moment later. (Obsidian sends several messages for one
	// change, and one for every pause while you type.) Nothing is painted again if nothing differs.
	private highlightsSoon(): void {
		if (!this.book || this.isComicFile() || this.highlightTimer !== null) return;
		this.highlightTimer = window.setTimeout(() => {
			this.highlightTimer = null;
			this.showHighlights();
		}, HIGHLIGHT_WAIT_MS);
	}

	// The selection in the book changed: 📝 is placed again (or goes) when you stop changing it.
	private selectionChangedSoon(): void {
		if (this.selectionTimer !== null) window.clearTimeout(this.selectionTimer);
		if (this.highlightBox && this.bookSelection()) this.closeHighlightBox();
		this.selectionTimer = window.setTimeout(() => {
			this.selectionTimer = null;
			this.showSelectButton();
		}, 250);
	}

	// 📝 by the selected words, inside this tab (a comic has no selection: no 📝).
	private showSelectButton(): void {
		const file = this.file;
		const selected = this.bookSelection();
		if (!file || !selected?.rect || !selected.onScreen || !this.canMakeExcerpt()) {
			this.selectButton.hide();
			return;
		}
		const tab = this.contentEl.getBoundingClientRect();
		const area = { left: tab.left, top: tab.top, right: tab.right, bottom: tab.bottom };
		this.selectButton.show(this.contentEl.ownerDocument, selected.rect, area, () => this.excerptFrom(file, selected));
	}

	private hideSelectButton(): void {
		if (this.selectionTimer !== null) window.clearTimeout(this.selectionTimer);
		this.selectionTimer = null;
		this.selectButton.hide();
	}

	// The file leaves this tab: the tab closes, another file opens in it, or Ob Reader stops.
	async onUnloadFile(file: TFile): Promise<void> {
		// Step 12: its reading session ends, and its row is written (also for 🎓: the Reader starts
		// its own, spec §12.5).
		this.endReading();
		this.tracker = null;
		this.openedByYou = false;
		this.placeToGo = null;
		// Stage 4.8: 📝 and the floating box go with the book (spec §4.2: closing a tab doesn't ask).
		this.hideSelectButton();
		closeNoteBox(this.containerEl);
		this.viewAudio?.detach(); // stage 4.5: the bar goes; the sound doesn't stop here
		this.closeBook();
		// The book closes: its Bookmark (if one is waiting) is saved now (spec §11.3, §14.4).
		this.plugin.fileRecords.flush();
		await super.onUnloadFile(file);
	}

	// A Bookmark is saved only after a real move (a turn, a scroll, a jump). foliate's own moves
	// (opening at the Bookmark, a new layout after a resize or another look) never save one (spec §11.3).
	private keepBookmark(place: BookPlace): void {
		if (place.move === null || !this.file) return;
		// A comic: the first page of the pair on screen (counted from 1) and its picture (spec §8.6).
		// Since 2b also the bar's fraction, the page count and atEnd (spec §11.1).
		if (place.comic) {
			const { shown, image, total } = place.comic;
			this.plugin.fileRecords.setComicPlace(this.file.path, {
				page: shown.first + 1,
				image,
				fraction: place.fraction,
				pages: total,
				atEnd: place.atEnd,
			});
			return;
		}
		this.plugin.fileRecords.setPlainViewPlace(this.file.path, {
			fraction: place.fraction,
			atEnd: place.atEnd,
			...(place.cfi ? { cfi: place.cfi } : {}),
			...(this.txtStamps ? { stamps: this.txtStamps } : {}),
		});
	}

	// The Reading log (spec §12.4): what did this move make you move past?
	// "before" is what was on screen when your move STARTED: going to another section, foliate first
	// shows the new section's top as a new layout (no move) before the real place, and that mustn't
	// take the place of the page you left. A new layout while nothing moves (a resize, A+) does.
	private countReading(place: BookPlace): void {
		const shown = place.shown;
		const before = this.readingShown;
		if (!shown || !this.file) return;
		const now = Date.now();
		if (place.move === null) {
			if (!this.book?.moving) {
				this.readingShown = shown;
				this.pagePause.restart(now);
			}
			return;
		}
		// Stage 11.5 step 3: did you stop on the page you left, or only pass through it?
		const quick = this.pagePause.turnedAway(now);
		this.readingShown = shown;
		// Stage 2b (spec §12): a book put on the Shelf while it's open counts from this move on.
		if (!this.tracker) this.startReading(this.file);
		const language = this.plugin.fileRecords.languageOf(this.file.path) ?? "";
		const passed = movedPast(before, shown, place.move, place.atEnd, language, quick);
		const tracker = this.tracker;
		if (tracker) this.log([...tracker.setInFront(Date.now(), this.isInFront()), ...tracker.movedPast(Date.now(), passed)]);
	}

	// Settings → Books changed, here in the Aa panel or in Settings (main.ts): the book changes at
	// once, at the same place (foliate keeps it), and an open Aa panel shows the new values.
	applyBookSettings(): void {
		this.closeHighlightBox();
		this.book?.setScrolled(this.plugin.settings.books.move === "scroll");
		this.book?.setPages(this.pages());
		this.book?.setStyles(this.css());
		this.book?.setHighlights(this.highlights()); // "Show highlights" (stage 4.9)
		this.lookPanel?.redraw();
	}

	// Settings → Comics changed, in a comic's Aa panel or in Settings (main.ts). Fit changes at once.
	// Pages makes foliate pair the pages again, which it does only when a comic opens: the comic
	// opens again at the same page. An open Aa panel shows the new values.
	applyComicSettings(): void {
		const book = this.book;
		if (book?.isComic) {
			this.resetComicZoom(); // a new Fit: back to it
			const comics = this.plugin.settings.comics;
			if (book.comicTwoPages !== (comics.pages === "two")) this.openComicAgain();
			else book.setFit(comics.fit);
		}
		this.lookPanel?.redraw();
	}

	// A click on Pages or Fit in a comic's Aa panel: saved in data.json, and every open comic takes it.
	private async changeComicLook(changed: Partial<ComicSettings>): Promise<void> {
		Object.assign(this.plugin.settings.comics, changed);
		await this.plugin.saveSettings();
		this.plugin.applyComicSettings();
	}

	// Direction in a comic's Aa panel: saved in this comic's File record (spec §8.3), and every tab
	// showing this comic opens it again in the new direction, at the same page.
	private changeDirection(rightToLeft: boolean): void {
		if (this.file) this.plugin.setComicDirection(this.file.path, rightToLeft ? "rtl" : "ltr");
	}

	// The direction of the comic on screen (for its Aa panel): as it's shown, else as it's saved.
	private comicRightToLeft(): boolean {
		if (this.book) return this.book.rightToLeft;
		return this.file ? this.plugin.fileRecords.directionOf(this.file.path) === "rtl" : false;
	}

	// Stage 2b: a File record changed (main.ts shelfChanged): the book may have been set Finished on
	// the Shelf, or taken off it, so the Progress line is drawn again (spec §10.3).
	shelfChanged(): void {
		this.progressLine?.refresh();
		this.showBookmarkState(); // stage 4.8: page bookmarks changed (here, or in another tab of this book)
	}

	// Is the book in this tab on the Shelf? (It may have been renamed: the file's path now.)
	private isShelfBook(): boolean {
		return this.file !== null && this.plugin.fileRecords.isShelfBook(this.file.path);
	}

	// A comic's direction was saved (main.ts): this tab opens it again if it shows that comic.
	directionSaved(path: string): void {
		if (this.file?.path === path && this.book?.isComic) this.openComicAgain();
		this.lookPanel?.redraw();
	}

	// Open the comic again, at the first page on screen now (before any page showed: its Bookmark).
	// Not a real move: the Bookmark doesn't change.
	private openComicAgain(): void {
		const file = this.file;
		if (!file) return;
		const page = this.lastPlace?.comic?.shown.first;
		this.closeBook();
		const opening = ++this.opening;
		void this.showBook(file, opening, page === undefined ? undefined : [{ page }]);
	}

	// A click in the Aa panel: saved in data.json, and every open book takes it (one look for all books).
	private async changeLook(changed: Partial<BookSettings>): Promise<void> {
		Object.assign(this.plugin.settings.books, changed);
		await this.plugin.saveSettings();
		this.plugin.applyBookSettings();
	}

	// --- Page bookmarks (stage 4.8 step 4, spec §6.1; records/page-bookmarks.ts) ---

	// ☰: Contents (a comic: its pages) | Bookmarks.
	private drawContentsPanel(panelEl: HTMLElement): void {
		if (!this.book && this.contentsPanel?.isOnSide) return; // still opening: nothing on the left yet
		const rows = this.bookmarkRows();
		this.drawnBookmarkRows = JSON.stringify(rows);
		const contents = this.contentsNow();
		this.markedChapter = this.markNow();
		drawContentsPanel(panelEl, {
			tab: this.contentsTab,
			chooseTab: (tab) => {
				this.contentsTab = tab;
				this.contentsPanel?.redraw();
			},
			contents,
			folds: this.contentsFolds,
			pickChapter: (item) => this.goToChapter(item),
			bookmarks: rows,
			actions: {
				go: (key) => this.goToPageBookmark(key),
				rename: (key, label) => this.savePageBookmarks(renamePageBookmark(this.pageBookmarks(), key, label)),
				remove: (key) => this.savePageBookmarks(removePageBookmark(this.pageBookmarks(), key)),
			},
		});
	}

	// Stage 5 step 5a: you moved to another chapter: ☰ on the left marks it.
	private showChapterInContents(): void {
		if (!this.contentsPanel?.isOnSide || this.contentsTab !== "contents") return;
		if (this.markNow() !== this.markedChapter) this.contentsPanel.redraw();
	}

	// ☰'s Contents: a book's own list, or (the human's rule: the same as in the Reader) a comic's pages,
	// with the page or the pair on screen marked. No ✓ here: that's about New Words, the Reader's.
	private contentsNow(): BookContents | null {
		const book = this.book;
		if (!book) return null;
		if (!book.isComic) return book.contents();
		const shown = this.lastPlace?.comic?.shown;
		return { items: this.comicPages, current: null, marked: shown ? this.comicPages.slice(shown.first, shown.last + 1) : [] };
	}

	// The marked line(s), as a text to compare: a comic's pages, or a chapter's place in the book.
	private markNow(): string {
		const shown = this.lastPlace?.comic?.shown;
		if (shown) return `${shown.first}-${shown.last}`;
		const current = this.book?.contents().current;
		return current ? `${current.href ?? ""} ${current.label}` : "";
	}

	private isComicFile(): boolean {
		return this.file?.extension === "cbz";
	}

	// This book's page bookmarks (a copy), in book order.
	private pageBookmarks(): PageBookmark[] {
		return this.file ? this.plugin.fileRecords.pageBookmarks(this.file.path) : [];
	}

	private savePageBookmarks(list: PageBookmark[]): void {
		if (this.file) this.plugin.fileRecords.setPageBookmarks(this.file.path, list);
	}

	// What's on screen, for "does this page have one?": a book's text from start to end (a .txt with
	// its stamps), a comic's page or pair (from 1). null: nothing shown yet.
	private pageOnScreen(): PageOnScreen | null {
		const book = this.book;
		if (!book) return null;
		if (book.isComic) {
			const comic = this.lastPlace?.comic;
			return comic ? { kind: "pages", first: comic.shown.first + 1, last: comic.shown.last + 1 } : null;
		}
		const page = book.pageOnScreen();
		if (!page) return null;
		return { kind: "book", start: page.start, end: page.end, ...(this.txtStamps ? { stamps: this.txtStamps } : {}) };
	}

	// A new page bookmark for the page on screen: a book's start CFI, the Chapter and first words; a
	// comic's first page of the pair, "Page 12". null: nothing shown yet.
	private newPageBookmark(): PageBookmark | null {
		const book = this.book;
		if (!book) return null;
		const added = shelfTime(new Date());
		if (book.isComic) {
			const place = this.lastPlace;
			if (!place?.comic) return null;
			const page = place.comic.shown.first + 1;
			return { page, fraction: rounded(place.fraction), label: TEXTS.pageTextPageName(page), added };
		}
		const page = book.pageOnScreen();
		if (!page) return null;
		return {
			cfi: page.start,
			fraction: rounded(page.fraction),
			label: TEXTS.pageBookmarkLabel(page.chapter, firstWords(page.text)),
			added,
			...(this.txtStamps ?? {}),
		};
	}

	// 🔖 or the command "Add or remove a page bookmark": the page on screen gets one, or loses its own.
	togglePageBookmark(): void {
		const screen = this.pageOnScreen();
		const bookmark = this.newPageBookmark();
		if (!this.file || !screen || !bookmark) return;
		this.savePageBookmarks(togglePageBookmark(this.pageBookmarks(), screen, bookmark, compareCfi).list);
	}

	// Can this tab add a page bookmark now? (A book is shown.)
	hasBookShown(): boolean {
		return this.book !== null;
	}

	// The command "Show page bookmarks" (spec §6.2): ☰, at its Bookmarks part.
	showPageBookmarks(): void {
		this.contentsTab = "bookmarks";
		if (this.contentsPanel?.isOpen) this.contentsPanel.redraw();
		else this.contentsPanel?.open();
	}

	// The rows of ☰'s Bookmarks part: those on the page on screen are marked.
	private bookmarkRows(): BookmarkRow[] {
		const list = this.pageBookmarks();
		const screen = this.pageOnScreen();
		const onPage = screen ? bookmarksOnPage(list, screen, compareCfi) : [];
		return list.map((bookmark) => ({ key: bookmarkKey(bookmark), label: bookmark.label, current: onPage.includes(bookmark) }));
	}

	// 🔖 filled when the page on screen has a page bookmark (after every move, and when the list
	// changes); ☰'s Bookmarks part drawn again if its rows changed.
	private showBookmarkState(): void {
		const icon = this.bookmarkIcon;
		if (!icon) return;
		const rows = this.bookmarkRows();
		const filled = rows.some((row) => row.current);
		icon.toggleClass("is-filled", filled);
		icon.setAttr("aria-label", filled ? TEXTS.pageBookmarkRemove : TEXTS.pageBookmarkAdd);
		const showsBookmarks = this.contentsTab === "bookmarks";
		if (this.contentsPanel?.isOpen && showsBookmarks && JSON.stringify(rows) !== this.drawnBookmarkRows) this.contentsPanel.redraw();
	}

	// A row clicked: the panel closes, and the book jumps there (no reading counted, like ☰'s Chapters).
	// A .txt whose stamps changed goes to the fraction.
	private goToPageBookmark(key: string): void {
		const book = this.book;
		const bookmark = this.pageBookmarks().find((entry) => bookmarkKey(entry) === key);
		const target = bookmark ? bookmarkTarget(bookmark, this.txtStamps ?? undefined) : null;
		if (!book || !target) return;
		this.contentsPanel?.closeSmall();
		book.deselect();
		const going = "page" in target ? book.goToPage(target.page - 1) : "cfi" in target ? book.goToCfi(target.cfi) : book.goToFraction(target.fraction);
		going.catch((error) => this.moveFailed(error));
	}

	// A chapter picked in ☰: the panel closes, and the book jumps there (spec §5).
	private goToChapter(item: ContentsItem): void {
		this.contentsPanel?.closeSmall();
		if (this.book?.isComic) {
			this.goToPage(Number(item.href));
			return;
		}
		this.book?.goToChapter(item).catch((error) => this.moveFailed(error));
	}

	// The panels over the page (☰ on the left stays).
	private hasPanelOver(): boolean {
		const contents = this.contentsPanel;
		return this.lookPanel?.isOpen === true || (contents?.isOpen === true && !contents.isOnSide);
	}

	private closePanels(): void {
		this.contentsPanel?.closeSmall();
		this.lookPanel?.close();
	}

	// Pages: One page (1) or Two pages (2).
	private pages(): BookPages {
		return this.plugin.settings.books.pages === "one" ? 1 : 2;
	}

	private closeBook(): void {
		this.closeHighlightBox();
		this.contentsPanel?.closeSmall(); // its chapters were this book's
		this.opening++; // an opening still going on isn't wanted any more
		// A language box still waiting for this tab isn't wanted any more either.
		this.languageBox?.close();
		this.languageBox = null;
		this.book?.close();
		this.book = null;
		this.txtStamps = null;
		this.lastPlace = null;
		this.readingShown = null;
		this.comicPageNames = null;
		this.progressLine = null;
	}

	// ← → (the buttons and the keys), and the wheel: one page, one screen, or one section on.
	// The ← → keys are sides: in a comic that reads right to left, ← is the next page (spec §8.2).
	// "atPageEnd": the wheel rolled up at the top of a comic's page (Page width): the page before
	// shows at its bottom (spec §8.3).
	private move(keyMove: KeyMove, atPageEnd = false): void {
		this.noteActivity(); // the keys come here through the scope, not as an event in this tab
		const book = this.book;
		if (!book) return;
		// Stage 4.8 step 2 (the human's choice, as Weave and bz-reader do): a page you turn yourself
		// clears the selection, so 📝 doesn't come back for words left behind. foliate's own turn while
		// you drag a selection past the page edge, and an #obr= jump, don't come here: they keep it.
		book.deselect();
		this.selectButton.hide();
		this.closeHighlightBox();
		const rightToLeft = book.rightToLeft;
		const direction =
			keyMove === "left" ? (rightToLeft ? "next" : "prev") : keyMove === "right" ? (rightToLeft ? "prev" : "next") : keyMove;
		const moving = direction === "next" ? book.next() : book.prev(atPageEnd);
		moving.catch((error) => this.moveFailed(error));
	}

	// The tab changed size. A comic shows one page in a tab taller than wide, two in a wide one, so
	// its Progress line is drawn again ("Page 6" ↔ "Pages 6–7").
	onResize(): void {
		super.onResize();
		this.contentsPanel?.fit(); // stage 5 step 5a: ☰ on the left, when there's room for it
		this.pageResized();
	}

	private pageResized(): void {
		this.closeHighlightBox();
		this.resetComicZoom(); // the fit has a new size
		this.book?.showPlaceAgain();
	}

	// A comic's "go to page" box (spec §8.5): a jump to that page (counted from 0).
	private goToPage(page: number): void {
		this.book?.goToPage(page).catch((error) => this.moveFailed(error));
	}

	// The Progress line's bar: a jump to a place in the whole book.
	private jump(fraction: number): void {
		this.book?.goToFraction(fraction).catch((error) => this.moveFailed(error));
	}

	private moveFailed(error: unknown): void {
		console.error("Ob Reader couldn't move in the book", error);
		new Notice(TEXTS.bookMoveFailed(problemOf(error)));
	}

	// A key pressed inside the book's page (after you clicked on it). A page of the book is its
	// own document, so Obsidian never sees this key. Ob Reader's keys move the book here; every
	// other key is passed on to Obsidian, so its shortcuts (Ctrl+P, Ctrl+W, …) still work.
	private onPageKey(event: KeyboardEvent): void {
		this.noteActivity();
		if (isTypingIn(event.target)) return;
		const plain = !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey;
		if (plain && event.key === "Escape" && (this.escapeHighlightBox() || this.resetComicZoom())) {
			event.preventDefault();
			return;
		}
		// Stage 4.5 step 3: Space inside the book's page plays / pauses a book with Audio.
		if (plain && event.key === " " && this.viewAudio?.spaceKey()) {
			event.preventDefault();
			return;
		}
		const keyMove = plain ? KEY_MOVES[event.key] : undefined;
		if (keyMove) {
			event.preventDefault();
			this.move(keyMove);
			return;
		}
		const passedOn = new KeyboardEvent("keydown", {
			key: event.key,
			code: event.code,
			ctrlKey: event.ctrlKey,
			altKey: event.altKey,
			shiftKey: event.shiftKey,
			metaKey: event.metaKey,
			repeat: event.repeat,
			bubbles: true,
			cancelable: true,
		});
		this.contentEl.dispatchEvent(passedOn);
		// Obsidian used the key: the book's page shouldn't do its own thing with it too.
		if (passedOn.defaultPrevented) event.preventDefault();
	}

	// The mouse wheel, on the book's page or on the strip beside it (spec §4.1, §4.2).
	// A comic with Page width (spec §8.3) works like a book while scrolling: down the page first, one
	// more roll at the bottom turns. Ob Reader scrolls the comic's page itself (on the page and beside
	// it alike).
	private onWheel(event: WheelEvent): void {
		this.noteActivity();
		this.closeHighlightBox();
		if (this.bookSelection()) this.selectionChangedSoon(); // scrolled: 📝 follows the words
		const book = this.book;
		// Release 1.8.1 (spec §7): Ctrl + wheel on a comic zooms the comic, not Obsidian; while it's
		// zoomed, the wheel moves the page instead of turning it (Shift + wheel: sideways).
		if (book?.isComic && event.ctrlKey) {
			event.preventDefault();
			event.stopPropagation();
			book.zoomComic(event);
			this.showZoomCover();
			return;
		}
		if (book?.isComic && book.comicZoomed) {
			event.preventDefault();
			const sideways = event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY);
			const pixels = event.shiftKey ? wheelPixels(event) : sideways ? event.deltaX : wheelPixels(event);
			if (sideways) book.moveZoomedComic(-pixels, 0);
			else book.moveZoomedComic(0, -pixels);
			return;
		}
		// Ctrl + wheel is the browser's zoom, and a sideways roll isn't ours.
		if (!book || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
		const scrolled = book.scrolled;
		const edges = book.sectionEdges();
		const action = this.wheel.decide(Date.now(), event.deltaY, {
			scrolled,
			atTop: edges.top,
			atBottom: edges.bottom,
		});
		if (action === "scroll" && !book.isComic) return; // the browser scrolls the section as usual
		event.preventDefault();
		if (action === "scroll") book.scrollPageBy(wheelPixels(event));
		else if (action === "next" || action === "prev") this.move(action, scrolled && action === "prev");
	}

	// --- Release 1.8.1 (spec §7): a comic's Ctrl + wheel zoom ---
	// OpenBook does the zoom (foliate.ts, comic-zoom.ts); this tab lays the see-through cover over a
	// zoomed page: drag it to move the page, double-click it to go back to the fit. The wheel on the
	// cover reaches the book area's own wheel listener (onWheel).

	private showZoomCover(): void {
		if (!this.book?.comicZoomed) {
			this.hideZoomCover();
			return;
		}
		if (this.zoomCover) return;
		const bookEl = this.contentEl.querySelector<HTMLElement>(".ob-reader-plain-book");
		if (!bookEl) return;
		const cover = bookEl.createDiv({ cls: "ob-reader-comic-zoom-cover" });
		this.zoomCover = cover;
		let last: { x: number; y: number } | null = null;
		cover.addEventListener("pointerdown", (event) => {
			// Like a click on the page: this tab comes to the front, the panels close.
			this.noteActivity();
			this.closePanels();
			this.app.workspace.setActiveLeaf(this.leaf, { focus: false });
			if (event.button !== 0) return;
			cover.setPointerCapture(event.pointerId);
			cover.addClass("is-dragging");
			last = { x: event.screenX, y: event.screenY };
		});
		cover.addEventListener("pointermove", (event) => {
			if (!last) return;
			this.book?.moveZoomedComic(event.screenX - last.x, event.screenY - last.y);
			last = { x: event.screenX, y: event.screenY };
		});
		const stop = () => {
			last = null;
			cover.removeClass("is-dragging");
		};
		cover.addEventListener("pointerup", stop);
		cover.addEventListener("pointercancel", stop);
		cover.addEventListener("dblclick", () => this.resetComicZoom());
	}

	private hideZoomCover(): void {
		this.zoomCover?.remove();
		this.zoomCover = null;
	}

	// Back to the fit. true: the comic was zoomed (so Esc was used).
	private resetComicZoom(): boolean {
		const zoomed = this.book?.comicZoomed ?? false;
		this.book?.resetComicZoom();
		this.hideZoomCover();
		return zoomed;
	}

	// --- The Reading log (step 12, spec §12.3–§12.5) ---
	// Like the Reader's: the tracker (reading-session.ts) does the counting, this tab tells it what
	// you do, and the plugin writes the rows of ended sessions into Reading log.csv.

	// A book is on screen: this tab's session, if it has none. Its row says Plain view and the
	// book's language (readingKind: "de" → Deutsch, de). A comic's Words read and Words estimated
	// come from its Comic text file (stage 11.5 step 3, comicWords).
	// Stage 2b (spec §12): only for a Shelf book. Any other book file has no session, so nothing is
	// recorded, and Plain view looks the same. (A book removed from the Shelf while it's open keeps
	// its session: this is asked only when a session starts.)
	private startReading(file: TFile): void {
		if (!this.tracker && !this.plugin.fileRecords.isShelfBook(file.path)) return;
		if (!this.tracker) {
			const kind = readingKind(VIEWS.plainView, this.plugin.fileRecords.languageOf(file.path) ?? "", this.plugin.languages);
			const words = file.extension === "cbz" ? this.comicWords(file) : true;
			this.tracker = new ReadingTracker(file.path, kind, this.isInFront(), words);
		}
		if (this.openedByYou) {
			this.openedByYou = false;
			this.noteActivity();
		}
	}

	// Stage 11.5 step 3 (spec §4.3): a comic session's words, asked when its row is made (and every
	// 15 seconds for data.json). A page in the Comic text file → Words read; another page → the
	// average of the read pages → Words estimated; no page read → both empty. The Comic text file is
	// read at most once a minute (only the Reader adds pages, maybe in another tab meanwhile).
	private comicWords(file: TFile): PageWordsOf {
		const names = this.comicPageNames ?? [];
		let read: { at: number; words: Map<string, number> } | null = null;
		return (pageKeys) => {
			const passed = pageKeys.map(comicPageOfKey).filter((page): page is number => page !== null);
			if (passed.length === 0) return { words: null, estimated: null };
			const now = Date.now();
			if (!read || now - read.at > COMIC_TEXT_FRESH_MS) read = { at: now, words: this.comicTextWords(file) };
			return comicSessionWords(
				passed.map((page) => names[page] ?? null),
				read.words,
			);
		};
	}

	// The pages in the comic's Comic text file, counted (none when it has no file).
	private comicTextWords(file: TFile): Map<string, number> {
		try {
			const text = this.plugin.comicTexts.load(file.path, file.basename);
			return comicTextWords(text.pages, this.plugin.fileRecords.languageOf(file.path) ?? "");
		} catch (error) {
			console.warn("Ob Reader couldn't read the comic's Comic text", error);
			return new Map();
		}
	}

	// Is this tab in front, in the Obsidian window in front?
	private isInFront(): boolean {
		return this.app.workspace.getMostRecentLeaf() === this.leaf && this.containerEl.ownerDocument.hasFocus();
	}

	// You clicked, pressed a key or rolled the wheel in this tab.
	private noteActivity(): void {
		this.pagePause.action(Date.now());
		const tracker = this.tracker;
		if (!tracker) return;
		const now = Date.now();
		this.log([...tracker.setInFront(now, this.isInFront()), ...tracker.activity(now)]);
	}

	// Another tab or window came to the front, or this tab did (the plugin calls this).
	frontChanged(): void {
		this.log(this.tracker?.setInFront(Date.now(), this.isInFront()) ?? []);
	}

	// The plugin's timer, every 15 seconds: has a 10-minute break ended the session?
	readingTick(): void {
		this.log(this.tracker?.tick(Date.now()) ?? []);
	}

	// The session going on now, for data.json (so a crash doesn't lose it). null = none.
	readingSnapshot(): SessionSnapshot | null {
		return this.tracker?.snapshot() ?? null;
	}

	// The session ends now: the book closes, or Obsidian quits.
	endReading(): void {
		this.log(this.tracker?.end(Date.now()) ?? []);
	}

	// A file or a folder was renamed: if it's this book, the session's row gets the new path.
	readingTextRenamed(oldPath: string, newPath: string): void {
		const tracker = this.tracker;
		if (tracker) tracker.rename(renamedPath(tracker.filePath, oldPath, newPath));
	}

	private log(rows: LogRow[]): void {
		if (rows.length > 0) this.plugin.logReading(rows);
	}

	// Our CSS for the book, from Obsidian's theme colors right now and the Books settings.
	private css(): string {
		const style = getComputedStyle(this.contentEl);
		const color = (name: string) => style.getPropertyValue(name).trim();
		const books = this.plugin.settings.books;
		return bookCss(
			{
				background: color("--background-primary"),
				text: color("--text-normal"),
				link: color("--text-accent"),
				dark: this.contentEl.ownerDocument.body.classList.contains("theme-dark"),
			},
			{ fontSize: books.fontSize, lineSpacing: books.lineSpacing },
		);
	}
}

// A fraction kept to 4 places in Files.json (0.2312…  → 0.2312).
function rounded(fraction: number): number {
	return Math.round(fraction * 10000) / 10000;
}

// How far a wheel event moves, in pixels. Most wheels say it in pixels; some in lines or pages.
function wheelPixels(event: WheelEvent): number {
	if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) return event.deltaY * 40;
	if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) return event.deltaY * window.innerHeight * 0.9;
	return event.deltaY;
}

// Is this a box you type in (a text box, a text area, editable text)?
// (Checked by its tag, because a book page's elements come from another document.)
// Stage 3: the Reader's keys use it too (spec §6.3).
export function isTypingIn(target: EventTarget | null): boolean {
	const el = target as { closest?: (selector: string) => unknown } | null;
	return typeof el?.closest === "function" && el.closest("input, textarea, select, [contenteditable='true'], [contenteditable='']") !== null;
}
