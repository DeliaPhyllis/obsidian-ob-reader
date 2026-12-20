// The "Find the file…" box (stage 4.6, spec §5): the Import list (import-list.ts) in one-pick mode.
//
// ┌ Find the file for Batman: Year One ─────────────────┐
// │  [ batman                                   ]       │  ← search: the whole path
// │  Batman - Year One.cbz              CBZ    48.2 MB  │
// │  Comics/DC                                          │
// └─────────────────────────────────────────────────────┘
//
// Only the files it may pick, no ticks or buttons; a click on a row closes the box and picks that
// file. Until stage 11.5 this was also the Import box; Import is now a part of the Ob Reader page
// (spec §6), and the box stays for this one job, with each file's size (it helps find the right file).

import { App, Modal, type TFile } from "obsidian";
import type ObReaderPlugin from "../main";
import { ImportList } from "./import-list";

// Its title, which files are shown, the line when there are none, and what a click on a row does.
export interface PickMode {
	title: string;
	canPick: (file: TFile) => boolean;
	none: string;
	onPick: (file: TFile) => void;
}

export class PickFileModal extends Modal {
	constructor(
		app: App,
		private readonly plugin: ObReaderPlugin,
		private readonly pick: PickMode,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		this.setTitle(this.pick.title);
		this.modalEl.addClass("ob-reader-import");
		const choose = (file: TFile) => {
			this.close();
			this.pick.onPick(file);
		};
		const searchPlace = contentEl.createDiv();
		const list = new ImportList(this.plugin, contentEl.createDiv(), { ...this.pick, onPick: choose });
		list.drawSearch(searchPlace);
		list.draw();
		list.focus();
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
