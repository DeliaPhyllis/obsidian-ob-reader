// The Audio… box (音频框, stage 4.5, spec §3): a book's sound files, in the order they play.
// Opened from the Book card's menu ("Audio…"); later also from 🎧 (step 2) and the Playlist (step 3).
//
// ┌ Audio for The Wind in the Willows ────────────────┐
// │  1  01 - The River Bank.mp3              ↑ ↓ ✕    │
// │     zz Test audio/Wind                            │  ← its folder, grey
// │  2  02 - The Open Road.mp3   missing     ↑ ↓ ✕    │  ← a deleted file stays, grey
// │  [Add from the vault…]  [From your computer…]     │
// │                                [Cancel]  [Save]   │
// └───────────────────────────────────────────────────┘
//
// - The list changes only in the box; Save writes it into the book's File record (Files.json),
//   Cancel (or closing the box) changes nothing. An empty list saved = the book has no Audio again.
// - ✕ only takes a file off the list: the file stays in the vault.
// - Add from the vault… opens a second box like the Import box: every sound file in the vault, one
//   search box (the Shelf's search rule), ticks, "Tick all shown". The ticked files join the end of
//   the list, sorted by name ("2" before "10", audio-list.ts).
// - From your computer… copies the picked files into _Ob Reader/Audio/<book name>/ (the Import box's
//   way: vault.createBinary, the name-clash rule of import-names.ts, a message over 300 MB), in name
//   order, each put on the list as soon as it's copied, with a grey "Copying 2 of 6: …" line. The
//   copies stay in the vault even if you then press Cancel.

import { App, Modal, Notice, TFile, setIcon } from "obsidian";
import type ObReaderPlugin from "../main";
import { AUDIO_FOLDER } from "../records/file-records-file";
import { BIG_FILE_BYTES, type BooksFolderFile, fileSize, importPlan } from "../shelf/import-names";
import { matchesSearch, searchWords } from "../shelf/shelf-list";
import { type TickAll, tickAll } from "../shelf/tick-all";
import { TickAllButton } from "../shelf/tick-all-button";
import { SOUND_ENDINGS, addFiles, fileNameOf, isSoundFile, moveDown, moveUp, removeAt, sortByName, soundFileName } from "./audio-list";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";

// The vault list's rows sorted by path, A → Z, numbers in their natural order ("CD 2" before "CD 10").
const paths = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

// Open the Audio… box for a book.
export function openAudioModal(plugin: ObReaderPlugin, book: TFile): void {
	new AudioModal(plugin.app, plugin, book).open();
}

class AudioModal extends Modal {
	// The list as it is in the box now (saved only by Save).
	private files: string[];
	private listEl: HTMLElement | null = null;
	private computerButton: HTMLButtonElement | null = null;
	private saveButton: HTMLButtonElement | null = null;
	// The grey line under the buttons while files are copied in ("Copying 2 of 6: …").
	private copyingEl: HTMLElement | null = null;

	constructor(
		app: App,
		private readonly plugin: ObReaderPlugin,
		private readonly book: TFile,
	) {
		super(app);
		this.files = plugin.fileRecords.audioFiles(book.path);
	}

	onOpen(): void {
		const { contentEl } = this;
		this.setTitle(TEXTS.audioTitle(this.book.basename));
		this.modalEl.addClass("ob-reader-import", "ob-reader-audio");

		this.listEl = contentEl.createDiv({ cls: "ob-reader-import-list" });

		// Add from the vault… and From your computer… on the left.
		const adds = contentEl.createDiv({ cls: "ob-reader-audio-adds" });
		const fromVault = adds.createEl("button", { text: TEXTS.audioAddFromVault });
		fromVault.addEventListener("click", () => {
			new VaultSoundsModal(this.app, this.files, (picked) => {
				this.files = addFiles(this.files, picked);
				this.drawList();
			}).open();
		});
		const picker = adds.createEl("input", {
			type: "file",
			attr: { multiple: "", accept: SOUND_ENDINGS.map((ending) => `.${ending}`).join(",") },
		});
		picker.hide();
		picker.addEventListener("change", () => {
			const picked = Array.from(picker.files ?? []);
			picker.value = ""; // so picking the same file again is noticed again
			if (picked.length > 0) void this.copyIn(picked);
		});
		this.computerButton = adds.createEl("button", { text: TEXTS.fromYourComputer });
		this.computerButton.addEventListener("click", () => picker.click());

		// Cancel and Save on the right.
		const buttons = contentEl.createDiv({ cls: "ob-reader-audio-buttons" });
		buttons.createEl("button", { text: TEXTS.audioCancel }).addEventListener("click", () => this.close());
		this.saveButton = buttons.createEl("button", { cls: "mod-cta", text: TEXTS.audioSave });
		this.saveButton.addEventListener("click", () => this.save());
		this.copyingEl = contentEl.createDiv({ cls: "ob-reader-audio-copying" });
		this.copyingEl.hide();

		this.drawList();
	}

	onClose(): void {
		this.contentEl.empty();
	}

	// --- The list ---

	private drawList(): void {
		const list = this.listEl;
		if (list === null) return;
		const scrollTop = list.scrollTop;
		list.empty();
		if (this.files.length === 0) list.createDiv({ cls: "ob-reader-import-none", text: TEXTS.audioEmpty });
		this.files.forEach((path, index) => this.drawRow(list, path, index));
		list.scrollTop = scrollTop;
	}

	// One row: its number, the file name with its folder in grey under it, "missing", ↑ ↓ ✕.
	private drawRow(list: HTMLElement, path: string, index: number): void {
		const missing = this.app.vault.getFileByPath(path) === null;
		const row = list.createDiv({ cls: "ob-reader-import-row ob-reader-audio-row" });
		row.toggleClass("is-missing", missing);
		row.createSpan({ cls: "ob-reader-audio-number", text: String(index + 1) });
		const names = row.createDiv({ cls: "ob-reader-import-names" });
		names.createDiv({ cls: "ob-reader-import-name", text: fileNameOf(path) });
		const folder = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
		if (folder !== "") names.createDiv({ cls: "ob-reader-import-folder", text: folder });
		if (missing) row.createSpan({ cls: "ob-reader-import-on-shelf", text: TEXTS.audioMissing });
		this.drawButton(row, ICONS.moveUp, TEXTS.audioMoveUp, index === 0, () => moveUp(this.files, index));
		this.drawButton(row, ICONS.moveDown, TEXTS.audioMoveDown, index === this.files.length - 1, () => moveDown(this.files, index));
		this.drawButton(row, ICONS.audioRemove, TEXTS.audioRemove, false, () => removeAt(this.files, index));
	}

	private drawButton(row: HTMLElement, icon: string, label: string, disabled: boolean, change: () => string[]): void {
		const button = row.createEl("button", { cls: "clickable-icon ob-reader-audio-button", attr: { "aria-label": label } });
		setIcon(button, icon);
		button.disabled = disabled;
		button.addEventListener("click", () => {
			this.files = change();
			this.drawList();
		});
	}

	// Save: the list into the book's File record, and the box closes.
	private save(): void {
		const before = this.plugin.fileRecords.audioFiles(this.book.path);
		this.plugin.fileRecords.setAudioFiles(this.book.path, this.files);
		this.plugin.player.listChanged(this.book.path); // step 2: the book's Player bars appear or draw again
		if (this.files.length > 0) new Notice(TEXTS.audioSaved(this.files.length));
		else if (before.length > 0) new Notice(TEXTS.audioCleared);
		this.close();
	}

	// --- From your computer… ---

	// _Ob Reader/Audio/<book name>: "Wind in the Willows.epub" → _Ob Reader/Audio/Wind in the Willows.
	private folder(): string {
		return `${AUDIO_FOLDER}/${this.book.basename}`;
	}

	// Copy the picked files in, one by one, in name order; each joins the end of the list as soon as
	// it's copied. Meanwhile a grey line says which file is being copied, and Save and From your
	// computer… are greyed. Closing the box while it copies saves nothing (only Save saves).
	private async copyIn(picked: File[]): Promise<void> {
		const order = sortByName(picked.map((file) => file.name));
		const files = [...picked].sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
		this.setCopying(true);
		let copied = 0;
		try {
			for (const [index, file] of files.entries()) {
				this.copyingEl?.setText(TEXTS.audioCopying(index + 1, files.length, file.name));
				const result = await this.copyOne(file);
				if (result === null) continue;
				if (result.copied) copied++;
				this.files = addFiles(this.files, [result.path]);
				this.drawList();
			}
		} finally {
			this.setCopying(false);
		}
		if (copied > 0) new Notice(TEXTS.audioCopied(copied, this.folder()));
	}

	private setCopying(copying: boolean): void {
		if (this.computerButton) this.computerButton.disabled = copying;
		if (this.saveButton) this.saveButton.disabled = copying;
		this.copyingEl?.toggle(copying);
		if (!copying) this.copyingEl?.empty();
	}

	// One picked file → its path in the vault (copied now, or the same file was there already), or
	// null (not a sound file, or the copy failed: a Notice says which).
	private async copyOne(file: File): Promise<{ path: string; copied: boolean } | null> {
		const name = soundFileName(file.name);
		if (name === null) {
			new Notice(TEXTS.notASoundFile(SOUND_ENDINGS, file.name));
			return null;
		}
		try {
			const vault = this.app.vault;
			const folder = this.folder();
			// The folders, made if missing (createFolder throws when one is there already).
			for (const level of [AUDIO_FOLDER, folder]) if (vault.getFolderByPath(level) === null) await vault.createFolder(level);
			const plan = importPlan(name, file.size, this.folderFiles(folder));
			const path = `${folder}/${plan.name}`;
			if (plan.kind === "same") return { path, copied: false };
			if (file.size > BIG_FILE_BYTES) new Notice(TEXTS.copyingBigFile(file.name, fileSize(file.size)));
			const started = Date.now();
			// The whole file in memory for a moment, then written into the vault.
			const data = await file.arrayBuffer();
			await vault.createBinary(path, data);
			// eslint-disable-next-line no-console -- how long a copy takes (like the Import box)
			console.log(TEXTS.copiedLog(plan.name, fileSize(file.size), (Date.now() - started) / 1000));
			return { path, copied: true };
		} catch (error) {
			new Notice(TEXTS.couldntCopy(file.name, error instanceof Error ? error.message : String(error)));
			console.error(error);
			return null;
		}
	}

	// The files in the book's audio folder now, with their sizes (for the name-clash rule).
	private folderFiles(folder: string): BooksFolderFile[] {
		const there = this.app.vault.getFolderByPath(folder);
		if (there === null) return [];
		return there.children
			.filter((child): child is TFile => child instanceof TFile)
			.map((child) => ({ name: child.name, size: child.stat.size }));
	}
}

// "Add from the vault…": every sound file in the vault, with one search box and ticks (the Import
// box's look and search rule), grouped by folder:
//
//   ☐ ▸ zz Test audio/Colour of Magic                 6 files
//   ◪ ▾ zz Test audio/Wind                           12 files   ← half-ticked: some files ticked
//        ☑ wind_willows_01_grahame_64kb.mp3    In the list   mp3
//        ☐ wind_willows_02_grahame_64kb.mp3                  mp3
//
// - One header row per folder, in one flat list by path (folders aren't put inside each other).
//   Its tick box ticks or unticks every file in it that isn't on the list yet; half-ticked when only
//   some are; ticked and greyed when every file is on the list already.
// - ▸/▾ opens and closes a folder; folders start closed. While the search box has text, only folders
//   with matching files show, already open, with only the matching files in them.
// - Files already on the list are ticked and greyed. Ticks stay while folders open and close and the
//   search changes. "Tick all shown" ticks every file the search shows, in open or closed folders,
//   and unticks them when they all are (release 1.14.1: shelf/tick-all.ts).
class VaultSoundsModal extends Modal {
	private search = "";
	private ticked = new Set<string>();
	private shown: TFile[] = [];
	// The folders you opened with ▸ (when the search box is empty).
	private opened = new Set<string>();
	private listEl: HTMLElement | null = null;
	private tickAllButton: TickAllButton | null = null;
	private addButton: HTMLButtonElement | null = null;

	constructor(
		app: App,
		private readonly onList: readonly string[],
		private readonly onAdd: (picked: string[]) => void,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		this.setTitle(TEXTS.audioAddTitle);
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

		this.tickAllButton = new TickAllButton(contentEl, "ob-reader-import-tick-all", () => {
			this.ticked = this.tickAll().ticks;
			this.drawList();
		});

		const buttons = contentEl.createDiv({ cls: "ob-reader-audio-buttons" });
		buttons.createEl("button", { text: TEXTS.audioCancel }).addEventListener("click", () => this.close());
		this.addButton = buttons.createEl("button", { cls: "mod-cta" });
		this.addButton.addEventListener("click", () => {
			this.onAdd(Array.from(this.ticked));
			this.close();
		});

		this.drawList();
		window.setTimeout(() => search.focus(), 0);
	}

	onClose(): void {
		this.contentEl.empty();
	}

	// Every sound file in the vault, by path, numbers in their natural order.
	private soundFiles(): TFile[] {
		return this.app.vault
			.getFiles()
			.filter((file) => isSoundFile(file.name))
			.sort((a, b) => paths.compare(a.path, b.path));
	}

	// What "Tick all shown" does now; a file on the list already is locked.
	private tickAll(): TickAll {
		return tickAll(
			this.shown.filter((file) => !this.onList.includes(file.path)).map((file) => file.path),
			this.ticked,
		);
	}

	private drawList(): void {
		const list = this.listEl;
		if (list === null) return;
		const scrollTop = list.scrollTop;
		list.empty();
		const all = this.soundFiles();
		const words = searchWords(this.search);
		this.shown = all.filter((file) => matchesSearch(words, [file.path]));
		if (this.shown.length === 0) {
			list.createDiv({ cls: "ob-reader-import-none", text: all.length === 0 ? TEXTS.audioNoFiles(SOUND_ENDINGS) : TEXTS.audioNoMatch });
		}
		// The shown files by folder ("/" for the vault's top), folders in path order.
		const folders = new Map<string, TFile[]>();
		for (const file of this.shown) {
			const folder = file.parent?.isRoot() === false ? file.parent.path : "/";
			folders.set(folder, [...(folders.get(folder) ?? []), file]);
		}
		const searching = words.length > 0;
		for (const folder of Array.from(folders.keys()).sort((a, b) => paths.compare(a, b))) {
			const files = folders.get(folder) ?? [];
			const open = searching || this.opened.has(folder);
			this.drawFolder(list, folder, files, open, searching);
			if (open) for (const file of files) this.drawRow(list, file);
		}
		list.scrollTop = scrollTop;
		this.tickAllButton?.show(this.tickAll().kind);
		this.drawAddButton();
	}

	// A folder's header row: ☐ (all its files), ▸/▾, its path, "6 files".
	private drawFolder(list: HTMLElement, folder: string, files: TFile[], open: boolean, searching: boolean): void {
		const row = list.createDiv({ cls: "ob-reader-import-row ob-reader-audio-folder" });
		const free = files.filter((file) => !this.onList.includes(file.path));
		const tickedCount = free.filter((file) => this.ticked.has(file.path)).length;
		const tick = row.createEl("input", { type: "checkbox" });
		tick.checked = free.length === 0 || tickedCount === free.length;
		tick.indeterminate = tickedCount > 0 && tickedCount < free.length;
		tick.disabled = free.length === 0;
		row.toggleClass("is-on-shelf", free.length === 0);
		tick.addEventListener("click", (event) => event.stopPropagation());
		tick.addEventListener("change", () => {
			for (const file of free) {
				if (tick.checked) this.ticked.add(file.path);
				else this.ticked.delete(file.path);
			}
			this.drawList();
		});
		const arrow = row.createSpan({ cls: "ob-reader-audio-arrow" });
		setIcon(arrow, open ? "chevron-down" : "chevron-right");
		row.createDiv({ cls: "ob-reader-import-names ob-reader-import-name", text: folder });
		row.createSpan({ cls: "ob-reader-import-type", text: TEXTS.audioFolderCount(files.length) });
		// ▸/▾: open or close (while searching, every folder with a match is open).
		if (!searching) {
			row.addEventListener("click", () => {
				if (this.opened.has(folder)) this.opened.delete(folder);
				else this.opened.add(folder);
				this.drawList();
			});
		}
	}

	// One file row, indented under its folder: ☐, the file name, "In the list", the type tag.
	private drawRow(list: HTMLElement, file: TFile): void {
		const listed = this.onList.includes(file.path);
		const row = list.createEl("label", { cls: "ob-reader-import-row ob-reader-audio-file" });
		row.toggleClass("is-on-shelf", listed);
		const tick = row.createEl("input", { type: "checkbox" });
		tick.checked = listed || this.ticked.has(file.path);
		tick.disabled = listed;
		tick.addEventListener("change", () => {
			if (tick.checked) this.ticked.add(file.path);
			else this.ticked.delete(file.path);
			this.drawList(); // the folder's tick box changes too
		});
		const names = row.createDiv({ cls: "ob-reader-import-names" });
		names.createDiv({ cls: "ob-reader-import-name", text: file.name });
		if (listed) row.createSpan({ cls: "ob-reader-import-on-shelf", text: TEXTS.audioInTheList });
		row.createSpan({ cls: "ob-reader-import-type", text: file.extension.toLowerCase() });
	}

	// "Add 12 files", grey while nothing is ticked.
	private drawAddButton(): void {
		const button = this.addButton;
		if (button === null) return;
		button.setText(TEXTS.audioAddCount(this.ticked.size));
		button.disabled = this.ticked.size === 0;
	}
}
