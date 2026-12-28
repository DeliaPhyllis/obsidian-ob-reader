// The Import list (导入列表, stage 2b spec §7; stage 11.5 step 4, spec §6): every book file in the
// vault, with ticks, drawn in two places:
//
// - the Import part of the Ob Reader page (ImportPart, below): the row under the top bar holds the
//   search, "Tick all shown", "From your computer…" and "Import N books"; the list fills the page.
//
//   [ austen epub          ]  [Tick all shown]          [From your computer…]  [Import 1 book]
//   ☑  Emma.epub                                                       EPUB      884 KB
//      Books/Austen
//   ☑  Pride and Prejudice.epub            On the Shelf                 EPUB      1.2 MB   ← greyed
//
// - the "Find the file…" box (import-modal.ts, stage 4.6): the same list in one-pick mode, no ticks;
//   a click on a row picks that file.
//
// The rules (unchanged since stage 2b):
// - The list (§7.1): every EPUB, CBZ, .txt and PDF in the vault (also those in _Ob Reader/Books/), by
//   path, A → Z. Books already on the Shelf stay in it, ticked and greyed. Each row shows the file's
//   size on the right (stage 11.5, import-names.ts fileSize).
// - Search and ticks (§7.2): the Shelf's search rule (shelf-list.ts) over the whole path; ticks stay
//   while the search changes; "Tick all shown" ticks every row the search shows now,
//   and unticks them when they all are (release 1.14.1: tick-all.ts).
// - Import: the ticked books join the Shelf (Date added = now), a Notice counts them, and the page
//   goes back to the Shelf (stage 11.5: as the box closing did before).
// - From your computer… (§7.3, §7.4): Windows' own "choose a file" window (a hidden file input, a
//   public browser part); each file is read into memory and written into _Ob Reader/Books/ with
//   vault.createBinary; its name comes from the name-clash rule (import-names.ts). The book joins
//   the Shelf at once, and the list stays, with it in the list. The original isn't touched.

import { Notice, TFile } from "obsidian";
import type ObReaderPlugin from "../main";
import { BOOK_FILE_EXTENSIONS } from "../views/plain-view";
import { BOOK_TYPE_NAMES } from "../books/book-types";
import { SHELF_BOOKS_FOLDER } from "../records/file-records-file";
import { BIG_FILE_BYTES, type BooksFolderFile, bookFileName, fileSize, importPlan } from "./import-names";
import { matchesSearch, searchWords } from "./shelf-list";
import { type TickAll, tickAll } from "./tick-all";
import { TickAllButton } from "./tick-all-button";
import { shelfTime } from "./shelf";
import { TEXTS } from "../texts";

// Rows sorted by path, A → Z, with numbers in their natural order ("Book 2" before "Book 10").
const paths = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

// One-pick mode (stage 4.6, "Find the file…"): which files are shown, the line when there are
// none, and what a click on a row does.
export interface PickRows {
	canPick: (file: TFile) => boolean;
	none: string;
	onPick: (file: TFile) => void;
}

// The search box and the list of rows. "ticksChanged": called when a tick changes (the Import
// button's count and "Tick all shown" follow it).
export class ImportList {
	private search = "";
	// The books you ticked (not yet on the Shelf). Kept while the search changes.
	private ticked = new Set<string>();
	// The rows the search shows now (for "Tick all shown").
	private shown: TFile[] = [];
	private searchEl: HTMLInputElement | null = null;

	constructor(
		private readonly plugin: ObReaderPlugin,
		private readonly listEl: HTMLElement,
		private readonly pick: PickRows | null,
		private readonly ticksChanged: () => void = () => {},
	) {
		listEl.addClass("ob-reader-import-list");
	}

	// The search box, drawn into "parent"; the list is drawn again as you type.
	drawSearch(parent: HTMLElement): HTMLInputElement {
		const search = parent.createEl("input", {
			type: "search",
			cls: "ob-reader-import-search",
			attr: { placeholder: TEXTS.importSearch, spellcheck: "false" },
		});
		search.addEventListener("input", () => {
			this.search = search.value;
			this.draw();
		});
		this.searchEl = search;
		return search;
	}

	focus(): void {
		window.setTimeout(() => this.searchEl?.focus(), 0);
	}

	onShelf(file: TFile): boolean {
		return this.plugin.fileRecords.isShelfBook(file.path);
	}

	// Every book file in the vault (in one-pick mode, only those it may pick), by path.
	private bookFiles(): TFile[] {
		const pick = this.pick;
		return this.plugin.app.vault
			.getFiles()
			.filter((file) => BOOK_FILE_EXTENSIONS.includes(file.extension) && (pick === null || pick.canPick(file)))
			.sort((a, b) => paths.compare(a.path, b.path));
	}

	draw(): void {
		const list = this.listEl;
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
		this.ticksChanged();
	}

	// What "Tick all shown" does now; a book on the Shelf is locked.
	tickAll(): TickAll {
		return tickAll(
			this.shown.filter((file) => !this.onShelf(file)).map((file) => file.path),
			this.ticked,
		);
	}

	tickAllClicked(): void {
		this.ticked = this.tickAll().ticks;
		this.draw();
	}

	clearTicks(): void {
		this.ticked.clear();
	}

	// The books ticked that aren't on the Shelf yet (a book copied in meanwhile already is).
	newTicks(): string[] {
		return Array.from(this.ticked).filter((path) => {
			const file = this.plugin.app.vault.getFileByPath(path);
			return file !== null && !this.onShelf(file);
		});
	}

	// The file name with its folder in grey under it; then the row's tags on the right.
	private drawNames(row: HTMLElement, file: TFile): void {
		const names = row.createDiv({ cls: "ob-reader-import-names" });
		names.createDiv({ cls: "ob-reader-import-name", text: file.name });
		const folder = file.parent?.isRoot() === false ? file.parent.path : "";
		if (folder !== "") names.createDiv({ cls: "ob-reader-import-folder", text: folder });
	}

	private drawTags(row: HTMLElement, file: TFile): void {
		row.createSpan({ cls: "ob-reader-import-type", text: TEXTS.bookType(file.extension) });
		row.createSpan({ cls: "ob-reader-import-size", text: fileSize(file.stat.size) });
	}

	// One row: ☐, the names, "On the Shelf", the type tag, the size.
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
			this.ticksChanged();
		});
		this.drawNames(row, file);
		if (onShelf) row.createSpan({ cls: "ob-reader-import-on-shelf", text: TEXTS.onTheShelf });
		this.drawTags(row, file);
	}

	// One-pick mode (stage 4.6): the names, the type tag, the size; a click (or Enter on it) picks it.
	private drawPickRow(list: HTMLElement, file: TFile, pick: PickRows): void {
		const row = list.createDiv({ cls: "ob-reader-import-row is-pick", attr: { tabindex: "0" } });
		this.drawNames(row, file);
		this.drawTags(row, file);
		row.addEventListener("click", () => pick.onPick(file));
		row.addEventListener("keydown", (event) => {
			if (event.key === "Enter") pick.onPick(file);
		});
	}
}

// --- The Import part of the Ob Reader page (stage 11.5 step 4) ---

export class ImportPart {
	private list: ImportList;
	private tickAllButton: TickAllButton;
	private importButton: HTMLButtonElement;
	private computerButton: HTMLButtonElement;

	// "row": the row under the top bar (shown only with this part); "body": the list's place;
	// "imported": Import was clicked (the page goes back to the Shelf).
	constructor(
		private readonly plugin: ObReaderPlugin,
		row: HTMLElement,
		body: HTMLElement,
		private readonly imported: () => void,
	) {
		row.addClass("ob-reader-import-row-top", "ob-reader-page-toolbar");
		this.list = new ImportList(plugin, body.createDiv({ cls: "is-page ob-reader-page-card" }), null, () => this.drawButtons());
		const search = this.list.drawSearch(row);
		search.addClass("ob-reader-page-search");

		this.tickAllButton = new TickAllButton(row, "ob-reader-page-toggle", () => this.list.tickAllClicked());

		const actions = row.createDiv({ cls: "ob-reader-page-row-group ob-reader-page-row-end" });
		const picker = actions.createEl("input", {
			type: "file",
			attr: { multiple: "", accept: BOOK_FILE_EXTENSIONS.map((ending) => `.${ending}`).join(",") },
		});
		picker.hide();
		picker.addEventListener("change", () => {
			const files = Array.from(picker.files ?? []);
			picker.value = ""; // so picking the same file again is noticed again
			if (files.length > 0) void this.copyIn(files);
		});
		this.computerButton = actions.createEl("button", { cls: "ob-reader-page-toggle", text: TEXTS.fromYourComputer });
		this.computerButton.addEventListener("click", () => picker.click());
		this.importButton = actions.createEl("button", { cls: "mod-cta ob-reader-import-cta" });
		this.importButton.addEventListener("click", () => this.importTicked());
	}

	// Drawn again each time the part is shown (and when the Shelf changes while it's shown).
	draw(): void {
		this.list.draw();
	}

	focus(): void {
		this.list.focus();
	}

	// "Tick all shown" or "Untick all shown"; "Import 3 books", grey while nothing new is ticked.
	private drawButtons(): void {
		this.tickAllButton.show(this.list.tickAll().kind);
		const count = this.list.newTicks().length;
		this.importButton.setText(TEXTS.importCount(count));
		this.importButton.disabled = count === 0;
	}

	// Import: the ticked books join the Shelf, a Notice counts them, back to the Shelf.
	private importTicked(): void {
		const added = this.plugin.fileRecords.addToShelf(this.list.newTicks(), shelfTime(new Date()));
		if (added > 0) new Notice(TEXTS.booksAdded(added));
		this.list.clearTicks();
		this.imported();
	}

	// Copy the picked files into _Ob Reader/Books/, one by one. Each joins the Shelf at once.
	private async copyIn(picked: File[]): Promise<void> {
		const button = this.computerButton;
		button.disabled = true;
		let copied = 0;
		let added = 0;
		try {
			for (const file of picked) {
				const result = await copyOne(this.plugin, file);
				if (result === "copied") copied++;
				if (result === "added") added++;
			}
		} finally {
			button.disabled = false;
		}
		if (copied > 0) new Notice(TEXTS.booksCopied(copied));
		if (added > 0) new Notice(TEXTS.booksAdded(added));
		this.list.draw();
	}
}

// One picked file: "copied", "added" (the same book was in Books/ already, now on the Shelf),
// or "nothing" (not a book file, already on the Shelf, or the copy failed: a Notice says which).
async function copyOne(plugin: ObReaderPlugin, file: File): Promise<"copied" | "added" | "nothing"> {
	const name = bookFileName(file.name);
	if (name === null) {
		new Notice(TEXTS.notABookFile(BOOK_TYPE_NAMES, file.name));
		return "nothing";
	}
	try {
		const vault = plugin.app.vault;
		// The folder, made if missing (createFolder throws when it's there already).
		if (vault.getFolderByPath(SHELF_BOOKS_FOLDER) === null) await vault.createFolder(SHELF_BOOKS_FOLDER);
		const plan = importPlan(name, file.size, booksFolderFiles(plugin));
		const path = `${SHELF_BOOKS_FOLDER}/${plan.name}`;
		const now = shelfTime(new Date());
		if (plan.kind === "same") {
			if (plugin.fileRecords.isShelfBook(path)) {
				new Notice(TEXTS.alreadyOnShelf(plan.name));
				return "nothing";
			}
			if (!cameBack(plugin, path)) plugin.fileRecords.addToShelf([path], now);
			return "added";
		}
		if (file.size > BIG_FILE_BYTES) new Notice(TEXTS.copyingBigFile(file.name, fileSize(file.size)));
		const started = Date.now();
		// The whole file in memory for a moment, then written into the vault.
		const data = await file.arrayBuffer();
		await vault.createBinary(path, data);
		// eslint-disable-next-line no-console -- how long a copy takes (step 5's check)
		console.log(TEXTS.copiedLog(plan.name, fileSize(file.size), (Date.now() - started) / 1000));
		if (!cameBack(plugin, path)) plugin.fileRecords.addToShelf([path], now);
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
function cameBack(plugin: ObReaderPlugin, path: string): boolean {
	const file = plugin.app.vault.getFileByPath(path);
	return file !== null && plugin.bringBackIfAway(file);
}

// The files in _Ob Reader/Books/ now, with their sizes (no sub-folders).
function booksFolderFiles(plugin: ObReaderPlugin): BooksFolderFile[] {
	const folder = plugin.app.vault.getFolderByPath(SHELF_BOOKS_FOLDER);
	if (folder === null) return [];
	return folder.children
		.filter((child): child is TFile => child instanceof TFile)
		.map((child) => ({ name: child.name, size: child.stat.size }));
}
