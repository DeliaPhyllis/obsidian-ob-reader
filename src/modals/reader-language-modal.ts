// The "not supported" box (stage 2a, spec §10): 🎓 on a book whose language the Reader can't read
// (stage 11 step 2: one that has no Language record; before, any language but English).
// A modal (模态框) with one [OK]. Esc and a click outside close it too (Obsidian's own Modal does
// both). You stay in Plain view, at the same place.

import { App, Modal, Setting } from "obsidian";
import { TEXTS } from "../texts";

// "languageName": the book's language, by its own name ("Deutsch"), or a name saved as typed.
// Stage 2b (spec §14): "note" for a note, which stays as it is (no Plain view).
export function showReaderNotSupported(app: App, languageName: string, note = false): void {
	new ReaderNotSupportedModal(app, languageName, note).open();
}

class ReaderNotSupportedModal extends Modal {
	constructor(
		app: App,
		private readonly languageName: string,
		private readonly note: boolean,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		const { languageName, note } = this;
		contentEl.createEl("p", { text: (note ? TEXTS.noteReaderNotSupported : TEXTS.readerNotSupported)(languageName) });
		contentEl.createEl("p", { text: (note ? TEXTS.noteReaderLanguageTip : TEXTS.readerLanguageTip)(languageName) });
		new Setting(contentEl).addButton((button) =>
			button
				.setButtonText(TEXTS.ok)
				.setCta()
				.onClick(() => this.close()),
		);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
