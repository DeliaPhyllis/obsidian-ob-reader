// Plain view (纯阅读视图): a book file shown just for reading, with foliate-js's book look
// (spec §1–§4). Its own kind of view (视图类型), next to the Reader.
// Step 1: an EPUB opens on its first page. Step 2: moving through it (← →, the keys, the wheel,
// the Progress line's bar, links) and Settings → Books → Move. Step 3: its Bookmark.
// Step 4: the first time a book opens, its language is asked before it shows (spec §9).
// Step 5: ☰ and Aa in the tab header, with their panels (spec §5, §6).
// Step 6: a .txt opens here too, as a fake book (spec §7.1, §7.2, §7.4).
// Step 7: a .txt is cut into chapters at its headings, picked by the book's language (spec §7.3).
// Changing the language cuts it again (its rule stamp changes, languageSaved).
// Step 8: 🎓 on a .txt opens the Reader in this same tab (spec §10; main.ts openTxtInReader).
// Step 9: a .cbz comic opens here too (spec §8.1, §8.2, §8.4, §8.6): our own CBZ loader
// (cbz-loader.ts), ← → following the comic's direction, "Pages 2–3 of 12", its Bookmark.

import { FileView, Notice, Scope, TFile, WorkspaceLeaf } from "obsidian";
import type ObReaderPlugin from "./main";
import {
	type BookOptions,
	type BookPages,
	type BookPlace,
	type ContentsItem,
	type OpenBook,
	type StartPlace,
	openBook,
	openComic,
	openTxtBook,
	problemOf,
} from "./foliate";
import { openCbz } from "./cbz-loader";
import { comicStartPage } from "./comic-pages";
import type { TxtStamps } from "./file-records";
import { type TxtBook, makeTxtBook, txtRule } from "./txt-book";
import { LANGUAGE_CODES } from "./languages";
import { bookCss } from "./book-css";
import { HeaderPanel, drawContents, drawLook } from "./plain-panels";
import type { BookSettings } from "./settings";
import { WheelRolls } from "./plain-moving";
import { ProgressLine } from "./progress-line";
import { type LanguageBox, askLanguage } from "./language-modal";
import { ICONS } from "./icons";
import { TEXTS } from "./texts";

// A unique name for Plain view. Obsidian uses it to find the view.
export const VIEW_TYPE_PLAIN = "ob-reader-plain-view";

// The file types that open in Plain view (spec §2).
export const PLAIN_VIEW_EXTENSIONS = ["epub", "cbz", "txt"];

// Book files (spec §1 "Words"): every one has a language, and right-click → "Change language…"
// (spec §9.4).
export const BOOK_FILE_EXTENSIONS = ["epub", "cbz", "txt"];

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
	private contentsPanel: HeaderPanel | null = null;
	private lookPanel: HeaderPanel | null = null;
	// Step 8: 🎓 in the tab header (made in onload; shown only on a .txt).
	private readerIcon: HTMLElement | null = null;
	// Step 9: a comic has no ☰ (spec §8), and its own Aa panel only comes in step 10, so both are
	// hidden on a comic for now.
	private lookIcon: HTMLElement | null = null;
	private contentsIcon: HTMLElement | null = null;
	// Step 6 (spec §7.4): a .txt's stamps, as the text on screen was read, and the last place the
	// book showed (a .txt that changes is read again there).
	private txtStamps: TxtStamps | null = null;
	private lastPlace: BookPlace | null = null;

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
		// Obsidian's theme changed (light ↔ dark, another theme): send the book our CSS again.
		this.registerEvent(this.app.workspace.on("css-change", () => this.book?.setStyles(this.css())));
		// A file changed on disk ("modify"): if it's the .txt in this tab, it's read again (spec §7.4).
		this.registerEvent(
			this.app.vault.on("modify", (changed) => {
				if (changed === this.file) this.txtChanged();
			}),
		);
		// The tab header's icons (spec §3): addAction puts each new icon to the LEFT of the ones
		// before it, so 🎓 comes first, then Aa, then ☰, to read "☰ Aa 🎓".
		// Step 8 (spec §10): 🎓 opens the Reader. Shown only on a .txt (onLoadFile).
		this.readerIcon = this.addAction(ICONS.reader, TEXTS.openInReader, () => {
			if (this.file) void this.plugin.openTxtInReader(this.file, this.leaf);
		});
		this.readerIcon.hide();
		const lookIcon = this.addAction(ICONS.look, TEXTS.lookPanel, () => this.lookPanel?.toggle());
		const contentsIcon = this.addAction(ICONS.contents, TEXTS.contentsPanel, () => this.contentsPanel?.toggle());
		this.lookIcon = lookIcon;
		this.contentsIcon = contentsIcon;
		this.lookPanel = new HeaderPanel(this.containerEl, lookIcon, (panelEl) =>
			drawLook(panelEl, this.plugin.settings.books, (changed) => void this.changeLook(changed)),
		);
		this.contentsPanel = new HeaderPanel(this.containerEl, contentsIcon, (panelEl) =>
			drawContents(panelEl, this.book?.contents() ?? null, (item) => this.goToChapter(item)),
		);
	}

	onunload(): void {
		this.closePanels();
		super.onunload();
	}

	// Obsidian puts a file into this tab.
	async onLoadFile(file: TFile): Promise<void> {
		await super.onLoadFile(file);
		// 🎓 only on a .txt in 2a: the Reader opens EPUB and CBZ only in stages 3 and 4 (spec §3).
		this.readerIcon?.toggle(file.extension === "txt");
		this.contentsIcon?.toggle(file.extension !== "cbz");
		this.lookIcon?.toggle(file.extension !== "cbz");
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
		const box = askLanguage(this.app, this.plugin.languages, { kind: "open", fileName: file.name, filled });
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
		const line = new ProgressLine(this.contentEl, {
			prev: () => this.move("prev"),
			next: () => this.move("next"),
			jump: (fraction) => this.jump(fraction),
		});
		try {
			const options: BookOptions = {
				css: this.css(),
				scrolled: this.plugin.settings.books.move === "scroll",
				pages: this.pages(),
				startAt: [], // filled in below
				onPlace: (place: BookPlace) => {
					this.lastPlace = place;
					line.show(place);
					this.keepBookmark(place);
				},
				onMoveFailed: (error) => this.moveFailed(error),
				// Inside the book's pages (spec §4.1, §14.4).
				onPageKey: (event) => this.onPageKey(event),
				onPageWheel: (event) => this.onWheel(event),
				// A click on the page makes this the tab in front, so the keys come here. It's also a
				// click outside the panels (the page is its own document, so they don't see it).
				onPagePointerDown: () => {
					this.closePanels();
					this.app.workspace.setActiveLeaf(this.leaf, { focus: false });
				},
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
				// its name, then by its number, then the start (spec §8.6). Its direction: yours, if you
				// changed it (step 10), else its ComicInfo.xml's (spec §8.3).
				const comic = await openCbz(await this.app.vault.readBinary(file));
				if (opening !== this.opening) {
					comic.close();
					return;
				}
				const page = comicStartPage(comic.pages, this.plugin.fileRecords.comicBookmark(file.path));
				const direction = this.plugin.fileRecords.directionOf(file.path);
				const rightToLeft = direction ? direction === "rtl" : comic.info.rightToLeft;
				book = await openComic(bookEl, comic, rightToLeft, { ...options, startAt: page === null ? [] : [{ page }] });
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

	// The file leaves this tab: the tab closes, another file opens in it, or Ob Reader stops.
	async onUnloadFile(file: TFile): Promise<void> {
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
		if (place.comic) {
			const { shown, image } = place.comic;
			this.plugin.fileRecords.setComicPlace(this.file.path, { page: shown.first + 1, image });
			return;
		}
		this.plugin.fileRecords.setPlainViewPlace(this.file.path, {
			fraction: place.fraction,
			...(place.cfi ? { cfi: place.cfi } : {}),
			...(this.txtStamps ? { stamps: this.txtStamps } : {}),
		});
	}

	// Settings → Books changed, here in the Aa panel or in Settings (main.ts): the book changes at
	// once, at the same place (foliate keeps it), and an open Aa panel shows the new values.
	applyBookSettings(): void {
		this.book?.setScrolled(this.plugin.settings.books.move === "scroll");
		this.book?.setPages(this.pages());
		this.book?.setStyles(this.css());
		this.lookPanel?.redraw();
	}

	// A click in the Aa panel: saved in data.json, and every open book takes it (one look for all books).
	private async changeLook(changed: Partial<BookSettings>): Promise<void> {
		Object.assign(this.plugin.settings.books, changed);
		await this.plugin.saveSettings();
		this.plugin.applyBookSettings();
	}

	// A chapter picked in ☰: the panel closes, and the book jumps there (spec §5).
	private goToChapter(item: ContentsItem): void {
		this.contentsPanel?.close();
		this.book?.goToChapter(item).catch((error) => this.moveFailed(error));
	}

	private closePanels(): void {
		this.contentsPanel?.close();
		this.lookPanel?.close();
	}

	// Pages: One page (1) or Two pages (2).
	private pages(): BookPages {
		return this.plugin.settings.books.pages === "one" ? 1 : 2;
	}

	private closeBook(): void {
		this.contentsPanel?.close(); // its chapters were this book's
		this.opening++; // an opening still going on isn't wanted any more
		// A language box still waiting for this tab isn't wanted any more either.
		this.languageBox?.close();
		this.languageBox = null;
		this.book?.close();
		this.book = null;
		this.txtStamps = null;
		this.lastPlace = null;
	}

	// ← → (the buttons and the keys), and the wheel: one page, one screen, or one section on.
	// The ← → keys are sides: in a comic that reads right to left, ← is the next page (spec §8.2).
	private move(keyMove: KeyMove): void {
		const book = this.book;
		if (!book) return;
		const rightToLeft = book.rightToLeft;
		const direction =
			keyMove === "left" ? (rightToLeft ? "next" : "prev") : keyMove === "right" ? (rightToLeft ? "prev" : "next") : keyMove;
		const moving = direction === "next" ? book.next() : book.prev();
		moving.catch((error) => this.moveFailed(error));
	}

	// The tab changed size. A comic shows one page in a tab taller than wide, two in a wide one, so
	// its Progress line is drawn again ("Page 6" ↔ "Pages 6–7").
	onResize(): void {
		super.onResize();
		this.book?.showPlaceAgain();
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
		if (isTypingIn(event.target)) return;
		const plain = !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey;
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
	private onWheel(event: WheelEvent): void {
		const book = this.book;
		// Ctrl + wheel is the browser's zoom, and a sideways roll isn't ours.
		if (!book || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
		const scrolled = book.scrolled;
		const edges = book.sectionEdges();
		const action = this.wheel.decide(Date.now(), event.deltaY, {
			scrolled,
			atTop: edges.top,
			atBottom: edges.bottom,
		});
		if (action === "scroll") return; // the browser scrolls the section as usual
		event.preventDefault();
		if (action === "next" || action === "prev") this.move(action);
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

// Is this a box you type in (a text box, a text area, editable text)?
// (Checked by its tag, because a book page's elements come from another document.)
function isTypingIn(target: EventTarget | null): boolean {
	const el = target as { closest?: (selector: string) => unknown } | null;
	return typeof el?.closest === "function" && el.closest("input, textarea, select, [contenteditable='true'], [contenteditable='']") !== null;
}
