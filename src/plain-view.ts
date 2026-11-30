// Plain view (纯阅读视图): a book file shown just for reading, with foliate-js's book look
// (spec §1–§3). Its own kind of view (视图类型), next to the Reader.
// In step 1 it opens an EPUB on its first page. Moving through the book comes in step 2.

import { FileView, TFile, WorkspaceLeaf } from "obsidian";
import { type OpenBook, openBook, problemOf } from "./foliate";
import { bookCss } from "./book-css";
import { ICONS } from "./icons";
import { TEXTS } from "./texts";

// A unique name for Plain view. Obsidian uses it to find the view.
export const VIEW_TYPE_PLAIN = "ob-reader-plain-view";

// The file types that open in Plain view. (.txt still opens in the Reader until step 6,
// and .cbz comes in step 9.)
export const PLAIN_VIEW_EXTENSIONS = ["epub"];

export class PlainView extends FileView {
	// The book on screen. null = none (still opening, or it couldn't be opened).
	private book: OpenBook | null = null;
	// Counts each opening. When a tab closes or another file comes while a book is still
	// opening, the number changes, and the old opening knows it's not wanted any more.
	private opening = 0;

	constructor(leaf: WorkspaceLeaf) {
		super(leaf);
		// A normal tab in the middle, with Back/Forward history.
		this.navigation = true;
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
	}

	// Obsidian puts a file into this tab.
	async onLoadFile(file: TFile): Promise<void> {
		await super.onLoadFile(file);
		this.closeBook();
		const opening = ++this.opening;
		this.contentEl.empty();
		const bookEl = this.contentEl.createDiv({ cls: "ob-reader-plain-book" });
		try {
			// Obsidian hands a plugin the whole file, so the whole book is in memory while it's open.
			const data = await this.app.vault.readBinary(file);
			if (opening !== this.opening) return;
			const book = await openBook(bookEl, data, file.name, this.css());
			if (opening !== this.opening) {
				book.close();
				return;
			}
			this.book = book;
		} catch (error) {
			if (opening !== this.opening) return;
			console.error(`Ob Reader couldn't open ${file.path}`, error);
			// One line in the tab instead of a white page (spec §2).
			this.contentEl.empty();
			this.contentEl.createDiv({ cls: "ob-reader-plain-problem", text: TEXTS.bookOpenFailed(problemOf(error)) });
		}
	}

	// The file leaves this tab: the tab closes, another file opens in it, or Ob Reader stops.
	async onUnloadFile(file: TFile): Promise<void> {
		this.closeBook();
		await super.onUnloadFile(file);
	}

	private closeBook(): void {
		this.opening++; // an opening still going on isn't wanted any more
		this.book?.close();
		this.book = null;
	}

	// Our CSS for the book, from Obsidian's theme colors right now.
	private css(): string {
		const style = getComputedStyle(this.contentEl);
		const color = (name: string) => style.getPropertyValue(name).trim();
		return bookCss({
			background: color("--background-primary"),
			text: color("--text-normal"),
			link: color("--text-accent"),
			dark: this.contentEl.ownerDocument.body.classList.contains("theme-dark"),
		});
	}
}
