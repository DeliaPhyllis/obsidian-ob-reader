// The grey card's box (stage 4.6, spec §3.1): a click on a book Not in this vault opens it
// (Ctrl+click and a middle click too: there's no file to open in a tab).
//
//   ┌ Batman: Year One ──────────────────────────────────────┐
//   │ Not in this vault.                                     │
//   │ Was: Comics/Batman - Year One.cbz                      │
//   │                                                        │
//   │ Put the file back anywhere in the vault, or Import it, │
//   │ and this card comes back by itself.                    │
//   │                              [Find the file…]  [OK]    │
//   └────────────────────────────────────────────────────────┘
//
// Build step 2 added "Find the file…" (spec §5), also in the grey card's menu: the Import box's
// vault list in one-pick mode (only files of the same type that aren't Shelf books); a file of
// another size asks once; then the book comes back as if renamed (main.ts, bringBack).
// Step 3 adds the Where-is-it note and its "Where is it?…" button.

import { App, Modal, Setting, type TFile } from "obsidian";
import type ObReaderPlugin from "../main";
import { ImportModal } from "./import-modal";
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
	new ImportModal(plugin.app, plugin, {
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
		contentEl.createDiv({ cls: "ob-reader-away-hint", text: TEXTS.awayHint });
		new Setting(contentEl)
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
