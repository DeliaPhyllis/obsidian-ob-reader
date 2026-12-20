// The grey card's box (stage 4.6, spec §3.1): a click on a book Not in this vault opens it
// (Ctrl+click and a middle click too: there's no file to open in a tab).
//
//   ┌ Batman: Year One ──────────────────────────────────────┐
//   │ Not in this vault.                                     │
//   │ Was: Comics/Batman - Year One.cbz                      │
//   │ Where is it? SSD, Comics 2026                          │  ← only if there's a note
//   │                                                        │
//   │ Put the file back anywhere in the vault, or Import it, │
//   │ and this card comes back by itself.                    │
//   │                [Where is it?…]  [Find the file…]  [OK] │
//   └────────────────────────────────────────────────────────┘
//
// Build step 2 added "Find the file…" (spec §5), also in the grey card's menu: the Import
// list in one-pick mode (stage 11.5: its own box, import-modal.ts) (only files of the same type that aren't Shelf books); a file of
// another size asks once; then the book comes back as if renamed (main.ts, bringBack).
// Step 3 added the Where-is-it note (spec §6): "Where is it?…" (here and in the grey card's menu)
// opens a one-line text box; the note is saved as "shelf.away" in the File record (an empty Save
// clears it, at most 200 characters), shown here and on hover, and taken off when the book comes back.

import { App, Modal, Setting, type TFile } from "obsidian";
import { AWAY_NOTE_MAX } from "./shelf";
import type ObReaderPlugin from "../main";
import { PickFileModal } from "./import-modal";
import { canPick } from "./away";
import { TEXTS } from "../texts";

export function openAwayModal(plugin: ObReaderPlugin, title: string, oldPath: string): void {
	new AwayModal(plugin, title, oldPath).open();
}

// "Find the file…" (spec §5): pick the file, answer the size question if it's another size, and
// the book is back.
export function findTheFile(plugin: ObReaderPlugin, title: string, oldPath: string): void {
	const records = plugin.fileRecords;
	const type = oldPath.slice(oldPath.lastIndexOf(".") + 1);
	new PickFileModal(plugin.app, plugin, {
		title: TEXTS.findTheFileTitle(title),
		canPick: (file) => canPick(records.allRecords(), oldPath, file.path),
		none: TEXTS.findTheFileNone(TEXTS.bookType(type)),
		onPick: (file) => void usePicked(plugin, file, oldPath),
	}).open();
}

async function usePicked(plugin: ObReaderPlugin, file: TFile, oldPath: string): Promise<void> {
	const records = plugin.fileRecords;
	if (records.awaySizeDiffers(oldPath, file.stat.size) && !(await askDifferentSize(plugin.app))) return;
	// Still grey, and the file still free? (The box may have stayed open a while.)
	if (!records.awayBooks().some(([path]) => path === oldPath) || records.isShelfBook(file.path)) return;
	plugin.bringBack(file, oldPath);
}

// "Where is it?…" (spec §6): the note box. "then": what to do after Save (the click box opens again,
// so you see the note in it).
export function openWhereIsIt(plugin: ObReaderPlugin, title: string, path: string, then?: () => void): void {
	new WhereIsItModal(plugin, title, path, then).open();
}

class AwayModal extends Modal {
	constructor(
		private readonly plugin: ObReaderPlugin,
		private readonly title: string,
		private readonly oldPath: string,
	) {
		super(plugin.app);
	}

	onOpen(): void {
		const { contentEl } = this;
		this.setTitle(this.title);
		contentEl.addClass("ob-reader-away-box");
		contentEl.createDiv({ text: TEXTS.awayGone });
		contentEl.createDiv({ cls: "ob-reader-away-was", text: TEXTS.awayWas(this.oldPath) });
		const note = this.plugin.fileRecords.awayNote(this.oldPath);
		if (note !== null) contentEl.createDiv({ cls: "ob-reader-away-note", text: TEXTS.awayNote(note) });
		contentEl.createDiv({ cls: "ob-reader-away-hint", text: TEXTS.awayHint });
		new Setting(contentEl)
			.addButton((button) =>
				button.setButtonText(TEXTS.whereIsIt).onClick(() => {
					this.close();
					openWhereIsIt(this.plugin, this.title, this.oldPath, () => openAwayModal(this.plugin, this.title, this.oldPath));
				}),
			)
			.addButton((button) =>
				button.setButtonText(TEXTS.findTheFile).onClick(() => {
					this.close();
					findTheFile(this.plugin, this.title, this.oldPath);
				}),
			)
			.addButton((button) => {
				button
					.setButtonText(TEXTS.ok)
					.setCta()
					.onClick(() => this.close());
				// Enter = OK.
				window.setTimeout(() => button.buttonEl.focus(), 0);
			});
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

// The note box: "Where did you put this file?" [text] [Cancel] [Save]. Enter = Save.
class WhereIsItModal extends Modal {
	private input: HTMLInputElement | null = null;

	constructor(
		private readonly plugin: ObReaderPlugin,
		private readonly title: string,
		private readonly path: string,
		private readonly then: (() => void) | undefined,
	) {
		super(plugin.app);
	}

	onOpen(): void {
		const { contentEl } = this;
		this.setTitle(this.title);
		contentEl.addClass("ob-reader-away-box");
		contentEl.createDiv({ text: TEXTS.whereIsItQuestion });
		const input = contentEl.createEl("input", {
			type: "text",
			cls: "ob-reader-away-note-input",
			attr: { maxlength: String(AWAY_NOTE_MAX), placeholder: TEXTS.whereIsItExample, spellcheck: "false" },
		});
		input.value = this.plugin.fileRecords.awayNote(this.path) ?? "";
		this.input = input;
		new Setting(contentEl)
			.addButton((button) => button.setButtonText(TEXTS.whereIsItCancel).onClick(() => this.close()))
			.addButton((button) =>
				button
					.setButtonText(TEXTS.whereIsItSave)
					.setCta()
					.onClick(() => this.save()),
			);
		this.scope.register([], "Enter", () => {
			this.save();
			return false;
		});
		window.setTimeout(() => {
			input.focus();
			input.select();
		}, 0);
	}

	private save(): void {
		this.plugin.fileRecords.setAwayNote(this.path, this.input?.value ?? "");
		this.close();
		this.then?.();
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

// "This file isn't the same size as before. Use it anyway?" [Cancel] [Use it]. Closing = Cancel.
function askDifferentSize(app: App): Promise<boolean> {
	return new Promise((resolve) => new SizeQuestion(app, resolve).open());
}

class SizeQuestion extends Modal {
	private answer = false;

	constructor(
		app: App,
		private readonly done: (useIt: boolean) => void,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.createEl("p", { text: TEXTS.findSizeQuestion });
		new Setting(contentEl)
			.addButton((button) => button.setButtonText(TEXTS.findCancel).onClick(() => this.close()))
			.addButton((button) =>
				button
					.setButtonText(TEXTS.useIt)
					.setCta()
					.onClick(() => {
						this.answer = true;
						this.close();
					}),
			);
	}

	onClose(): void {
		this.contentEl.empty();
		this.done(this.answer);
	}
}
