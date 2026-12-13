// The Import box (导入框, stage 2b, spec §7): "Import books", opened by Import on the Shelf page.
//
// ┌ Import books ──────────────────────────────────────┐
// │  [ austen epub                             ]       │  ← search: the whole path
// │  ☑  Emma.epub                            EPUB      │
// │     Books/Austen                                   │
// │  ☑  Pride and Prejudice.epub  On the Shelf  EPUB   │  ← greyed, can't be unticked
// │  [Tick all shown]                                  │
// │  [From your computer…]           [Import 1 book]   │
// └────────────────────────────────────────────────────┘
//
// - The list (§7.1): every EPUB, CBZ and .txt in the vault (also those in _Ob Reader/Books/), by
//   path, A → Z. Books already on the Shelf stay in it, ticked and greyed.
// - Search and ticks (§7.2): the Shelf's search rule (shelf-list.ts) over the whole path; ticks stay
//   while the search changes; "Tick all shown" ticks every row the search shows now.
// - Import: the ticked books join the Shelf (Date added = now), the box closes, a Notice counts them.
//   Closing the box without Import changes nothing.
// - From your computer… (§7.3, §7.4): Windows' own "choose a file" window (a hidden file input, a
//   public browser part); each file is read into memory and written into _Ob Reader/Books/ with
//   vault.createBinary; its name comes from the name-clash rule (import-names.ts). The book joins
//   the Shelf at once, and the box stays open with it in the list. The original isn't touched.
// - Stage 4.6 (spec §5): "Find the file…" opens this box in one-pick mode ("pick"): only the files
//   it may pick, no ticks or buttons; a click on a row closes the box and picks that file.

import { App, Modal, Notice, TFile } from "obsidian";
import type ObReaderPlugin from "../main";
import { BOOK_FILE_EXTENSIONS } from "../views/plain-view";
import { BOOK_TYPE_NAMES } from "../books/book-types";
import { SHELF_BOOKS_FOLDER } from "../records/file-records-file";
import { type BooksFolderFile, bookFileName, importPlan } from "./import-names";
import { matchesSearch, searchWords } from "./shelf-list";
import { shelfTime } from "./shelf";
import { TEXTS } from "../texts";

// A file bigger than this gets a Notice before it's copied: it sits in memory for a moment (§7.3).
export const BIG_FILE_BYTES = 300 * 1024 * 1024;

// Rows sorted by path, A → Z, with numbers in their natural order ("Book 2" before "Book 10").
const paths = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

// Stage 4.6: the one-pick mode ("Find the file…"): its title, which files are shown, the line when
// there are none, and what a click on a row does.
export interface PickMode {
	title: string;
	canPick: (file: TFile) => boolean;
	none: string;
	onPick: (file: TFile) => void;
}

export class ImportModal extends Modal {
	private search = "";
	// The books you ticked here (not yet on the Shelf). Kept while the search changes.
	private ticked = new Set<string>();
	private listEl: HTMLElement | null = null;
	private importButton: HTMLButtonElement | null = null;
	private computerButton: HTMLButtonElement | null = null;
	// The rows the search shows now (for "Tick all shown").
	private shown: TFile[] = [];

	constructor(
		app: App,
		private readonly plugin: ObReaderPlugin,
		private readonly pick: PickMode | null = null,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		this.setTitle(this.pick?.title ?? TEXTS.importBooks);
		this.modalEl.addClass("ob-reader-import");

		const search = contentEl.createEl("input", {
			type: "search",
			cls: "ob-reader-import-search",
			attr: { placeholder: TEXTS.importSearch, spellcheck: "false" },
		});
		search.addEventListener("input", () => {
			this.search = search.value;
			this.drawList();
		});

		this.listEl = contentEl.createDiv({ cls: "ob-reader-import-list" });
		if (this.pick !== null) {
			this.drawList();
			window.setTimeout(() => search.focus(), 0);
			return;
		}

		const tickAll = contentEl.createEl("button", { cls: "ob-reader-import-tick-all", text: TEXTS.tickAllShown });
		tickAll.addEventListener("click", () => {
			for (const file of this.shown) if (!this.onShelf(file)) this.ticked.add(file.path);
			this.drawList();
		});

		// From your computer… on the left, Import N books on the right.
		const buttons = contentEl.createDiv({ cls: "ob-reader-import-buttons" });
		const picker = buttons.createEl("input", {
			type: "file",
			attr: { multiple: "", accept: BOOK_FILE_EXTENSIONS.map((ending) => `.${ending}`).join(",") },
		});
		picker.hide();
		picker.addEventListener("change", () => {
			const files = Array.from(picker.files ?? []);
			picker.value = ""; // so picking the same file again is noticed again
			if (files.length > 0) void this.copyIn(files);
		});
		this.computerButton = buttons.createEl("button", { text: TEXTS.fromYourComputer });
		this.computerButton.addEventListener("click", () => picker.click());
		this.importButton = buttons.createEl("button", { cls: "mod-cta" });
		this.importButton.addEventListener("click", () => this.importTicked());

		this.drawList();
		window.setTimeout(() => search.focus(), 0);
	}

	onClose(): void {
		this.contentEl.empty();
	}

	private onShelf(file: TFile): boolean {
		return this.plugin.fileRecords.isShelfBook(file.path);
	}

	// Every book file in the vault, by path.
	private bookFiles(): TFile[] {
		const pick = this.pick;
		return this.app.vault
			.getFiles()
			.filter((file) => BOOK_FILE_EXTENSIONS.includes(file.extension) && (pick === null || pick.canPick(file)))
			.sort((a, b) => paths.compare(a.path, b.path));
	}

	// --- The list ---

	private drawList(): void {
		const list = this.listEl;
		if (list === null) return;
		const scrollTop = list.scrollTop;
		list.empty();
		const all = this.bookFiles();
		const words = searchWords(this.search);
		this.shown = all.filter((file) => matchesSearch(words, [file.path]));
		if (this.shown.length === 0) {
			const none = all.length > 0 ? TEXTS.importNoMatch : (this.pick?.none ?? TEXTS.importNoFiles(BOOK_TYPE_NAMES));
			list.createDiv({ cls: "ob-reader-import-none", text: none });
		}
		for (const file of this.shown) {
			if (this.pick === null) this.drawRow(list, file);
			else this.drawPickRow(list, file, this.pick);
		}
		list.scrollTop = scrollTop;
		this.drawImportButton();
	}

	// One row: ☐, the file name, its folder in grey under it, "On the Shelf", the type tag.
	private drawRow(list: HTMLElement, file: TFile): void {
		const onShelf = this.onShelf(file);
		const row = list.createEl("label", { cls: "ob-reader-import-row" });
		row.toggleClass("is-on-shelf", onShelf);
		const tick = row.createEl("input", { type: "checkbox" });
		tick.checked = onShelf || this.ticked.has(file.path);
		tick.disabled = onShelf;
		tick.addEventListener("change", () => {
			if (tick.checked) this.ticked.add(file.path);
			else this.ticked.delete(file.path);
			this.drawImportButton();
		});
		const names = row.createDiv({ cls: "ob-reader-import-names" });
		names.createDiv({ cls: "ob-reader-import-name", text: file.name });
		const folder = file.parent?.isRoot() === false ? file.parent.path : "";
		if (folder !== "") names.createDiv({ cls: "ob-reader-import-folder", text: folder });
		if (onShelf) row.createSpan({ cls: "ob-reader-import-on-shelf", text: TEXTS.onTheShelf });
		row.createSpan({ cls: "ob-reader-import-type", text: TEXTS.bookType(file.extension) });
	}

	// One-pick mode (stage 4.6): the file name, its folder in grey under it, the type tag; a click
	// (or Enter on it) picks it.
	private drawPickRow(list: HTMLElement, file: TFile, pick: PickMode): void {
		const row = list.createDiv({ cls: "ob-reader-import-row is-pick", attr: { tabindex: "0" } });
		const names = row.createDiv({ cls: "ob-reader-import-names" });
		names.createDiv({ cls: "ob-reader-import-name", text: file.name });
		const folder = file.parent?.isRoot() === false ? file.parent.path : "";
		if (folder !== "") names.createDiv({ cls: "ob-reader-import-folder", text: folder });
		row.createSpan({ cls: "ob-reader-import-type", text: TEXTS.bookType(file.extension) });
		const choose = () => {
			this.close();
			pick.onPick(file);
		};
		row.addEventListener("click", choose);
		row.addEventListener("keydown", (event) => {
			if (event.key === "Enter") choose();
		});
	}

	// The books ticked here that aren't on the Shelf yet (a book copied in meanwhile already is).
	private newTicks(): string[] {
		return Array.from(this.ticked).filter((path) => {
			const file = this.app.vault.getFileByPath(path);
			return file !== null && !this.onShelf(file);
		});
	}

	// "Import 3 books", grey while nothing new is ticked.
	private drawImportButton(): void {
		const button = this.importButton;
		if (button === null) return;
		const count = this.newTicks().length;
		button.setText(TEXTS.importCount(count));
		button.disabled = count === 0;
	}

	// Import: the ticked books join the Shelf, the box closes, a Notice counts them.
	private importTicked(): void {
		const added = this.plugin.fileRecords.addToShelf(this.newTicks(), shelfTime(new Date()));
		if (added > 0) new Notice(TEXTS.booksAdded(added));
		this.close();
	}

	// --- From your computer… ---

	// Copy the picked files into _Ob Reader/Books/, one by one. Each joins the Shelf at once.
	private async copyIn(picked: File[]): Promise<void> {
		const button = this.computerButton;
		if (button) button.disabled = true;
		let copied = 0;
		let added = 0;
		try {
			for (const file of picked) {
				const result = await this.copyOne(file);
				if (result === "copied") copied++;
				if (result === "added") added++;
			}
		} finally {
			if (button) button.disabled = false;
		}
		if (copied > 0) new Notice(TEXTS.booksCopied(copied));
		if (added > 0) new Notice(TEXTS.booksAdded(added));
		this.drawList();
	}

	// One picked file: "copied", "added" (the same book was in Books/ already, now on the Shelf),
	// or "nothing" (not a book file, already on the Shelf, or the copy failed: a Notice says which).
	private async copyOne(file: File): Promise<"copied" | "added" | "nothing"> {
		const name = bookFileName(file.name);
		if (name === null) {
			new Notice(TEXTS.notABookFile(BOOK_TYPE_NAMES, file.name));
			return "nothing";
		}
		try {
			const vault = this.app.vault;
			// The folder, made if missing (createFolder throws when it's there already).
			if (vault.getFolderByPath(SHELF_BOOKS_FOLDER) === null) await vault.createFolder(SHELF_BOOKS_FOLDER);
			const plan = importPlan(name, file.size, this.booksFolderFiles());
			const path = `${SHELF_BOOKS_FOLDER}/${plan.name}`;
			const now = shelfTime(new Date());
			if (plan.kind === "same") {
				if (this.plugin.fileRecords.isShelfBook(path)) {
					new Notice(TEXTS.alreadyOnShelf(plan.name));
					return "nothing";
				}
				if (!this.cameBack(path)) this.plugin.fileRecords.addToShelf([path], now);
				return "added";
			}
			if (file.size > BIG_FILE_BYTES) new Notice(TEXTS.copyingBigFile(file.name));
			const started = Date.now();
			// The whole file in memory for a moment, then written into the vault.
			const data = await file.arrayBuffer();
			await vault.createBinary(path, data);
			// eslint-disable-next-line no-console -- how long a copy takes (step 5's check)
			console.log(TEXTS.copiedLog(plan.name, file.size, (Date.now() - started) / 1000));
			if (!this.cameBack(path)) this.plugin.fileRecords.addToShelf([path], now);
			return "copied";
		} catch (error) {
			new Notice(TEXTS.couldntCopy(file.name, error instanceof Error ? error.message : String(error)));
			console.error(error);
			return "nothing";
		}
	}

	// Stage 4.6 (spec §4): is this book a grey book's file (the same name and size)? Then that book
	// comes back here, with all its record, instead of joining the Shelf as a new book. (Obsidian's
	// "create" may have done it already: then it's a Shelf book and nothing more happens.)
	private cameBack(path: string): boolean {
		const file = this.app.vault.getFileByPath(path);
		return file !== null && this.plugin.bringBackIfAway(file);
	}

	// The files in _Ob Reader/Books/ now, with their sizes (no sub-folders).
	private booksFolderFiles(): BooksFolderFile[] {
		const folder = this.app.vault.getFolderByPath(SHELF_BOOKS_FOLDER);
		if (folder === null) return [];
		return folder.children
			.filter((child): child is TFile => child instanceof TFile)
			.map((child) => ({ name: child.name, size: child.stat.size }));
	}
}
