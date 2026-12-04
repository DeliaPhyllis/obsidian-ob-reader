// The Shelf page (书架页, stage 2b, spec §2, §3): a gallery of Book cards, in its own tab.
//
// It's a view that isn't a file (like the Word card): one tab shows many books. It opens from the
// 📚 ribbon icon or the command "Open the Shelf" (main.ts), and there is only ever one.
//
// What it draws, top to bottom:
// - a grey line: "23 books";
// - the grid (网格) of cards, as many in a row as the tab is wide (CSS grid, styles.css);
// - or, with no Shelf books, the empty Shelf: "Your Shelf is empty", a tip and Import books.
// (The top row with search, filters, sorting and Import comes in step 4; covers in step 3.)
//
// It's drawn again when something it shows changes (a Bookmark, a Reading log row, a rename or
// delete), at most about once a second, keeping the scroll position; and at once when you come
// back to its tab, so the minutes you just read in another tab are there.

import { ItemView, Keymap, TFile, WorkspaceLeaf, setIcon } from "obsidian";
import type ObReaderPlugin from "../main";
import { BOOK_FILE_EXTENSIONS } from "./plain-view";
import { type ShelfBook, drawBookCard } from "./book-card";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";

export const VIEW_TYPE_SHELF = "ob-reader-shelf";

// Drawn again at most this often while things change (spec §3).
const DRAW_EVERY_MS = 1000;

export class ShelfView extends ItemView {
	private plugin: ObReaderPlugin;
	private drawTimer: number | null = null;

	constructor(leaf: WorkspaceLeaf, plugin: ObReaderPlugin) {
		super(leaf);
		this.plugin = plugin;
		// The Shelf takes part in the tab's history, so Obsidian's ← comes back here from a book.
		this.navigation = true;
	}

	getViewType(): string {
		return VIEW_TYPE_SHELF;
	}

	getDisplayText(): string {
		return TEXTS.shelfTab;
	}

	getIcon(): string {
		return ICONS.shelf;
	}

	async onOpen(): Promise<void> {
		this.contentEl.addClass("ob-reader-shelf");
		this.draw();
		// You came back to the Shelf's tab: draw it at once. (A moment later, so the book you left
		// has counted its last minutes first.)
		this.registerEvent(
			this.app.workspace.on("active-leaf-change", (leaf) => {
				if (leaf === this.leaf) this.drawIn(0);
			}),
		);
	}

	async onClose(): Promise<void> {
		this.stopTimer();
	}

	// Something changed: draw again in about a second (many changes at once → one drawing).
	drawSoon(): void {
		if (this.drawTimer === null) this.drawIn(DRAW_EVERY_MS);
	}

	private drawIn(ms: number): void {
		this.stopTimer();
		this.drawTimer = window.setTimeout(() => {
			this.drawTimer = null;
			this.draw();
		}, ms);
	}

	private stopTimer(): void {
		if (this.drawTimer !== null) window.clearTimeout(this.drawTimer);
		this.drawTimer = null;
	}

	// --- Drawing ---

	private draw(): void {
		const el = this.contentEl;
		const scrollTop = el.scrollTop; // kept, so a new drawing doesn't jump to the top
		el.empty();
		const books = this.books();
		if (books.length === 0) {
			this.drawEmpty(el);
			return;
		}
		el.createDiv({ cls: "ob-reader-shelf-count", text: TEXTS.shelfCount(books.length) });
		const grid = el.createDiv({ cls: "ob-reader-shelf-grid" });
		for (const book of books) {
			const card = drawBookCard(grid, book);
			card.addEventListener("click", (event) => void this.openBook(book.file, event));
			// A middle click opens it in a new tab, as in Obsidian's file list.
			card.addEventListener("auxclick", (event) => {
				if (event.button === 1) void this.openBook(book.file, event, true);
			});
		}
		el.scrollTop = scrollTop;
	}

	// The empty Shelf (spec §2). (Import books opens the Import box from step 5.)
	private drawEmpty(el: HTMLElement): void {
		const empty = el.createDiv({ cls: "ob-reader-shelf-empty" });
		setIcon(empty.createDiv({ cls: "ob-reader-shelf-empty-icon" }), ICONS.shelf);
		empty.createDiv({ cls: "ob-reader-shelf-empty-title", text: TEXTS.shelfEmpty });
		empty.createDiv({ text: TEXTS.shelfEmptyTip });
		empty.createEl("button", { cls: "mod-cta", text: TEXTS.importBooks });
	}

	// Every Shelf book that's in the vault, with its numbers, newest Last read first.
	private books(): ShelfBook[] {
		const reading = this.plugin.shelfReading();
		const books: ShelfBook[] = [];
		for (const [path, record] of this.plugin.fileRecords.shelfBooks()) {
			const file = this.app.vault.getFileByPath(path);
			if (file === null || !BOOK_FILE_EXTENSIONS.includes(file.extension)) continue;
			books.push({ file, record, reading: reading.get(path) ?? null, title: file.basename });
		}
		// Last read, newest first; never read last; equal ones by title. (Step 4 brings every sort.)
		const byTitle = (a: ShelfBook, b: ShelfBook) =>
			a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: "base" });
		return books.sort((a, b) => {
			const dayA = a.reading?.lastDay ?? null;
			const dayB = b.reading?.lastDay ?? null;
			if (dayA !== dayB) {
				if (dayA === null) return 1;
				if (dayB === null) return -1;
				return dayA < dayB ? 1 : -1;
			}
			return byTitle(a, b);
		});
	}

	// A click opens the book in Plain view in this tab; Ctrl+click (or a middle click) in a new one.
	private async openBook(file: TFile, event: MouseEvent, newTab = false): Promise<void> {
		const where = newTab ? "tab" : Keymap.isModEvent(event);
		const leaf = where === false ? this.leaf : this.app.workspace.getLeaf(where);
		await leaf.openFile(file, { active: true });
	}
}
