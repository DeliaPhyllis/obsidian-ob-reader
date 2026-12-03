// The "not supported" box (stage 2a, spec §10): 🎓 on a book whose language isn't English.
// A modal (模态框) with one [OK]. Esc and a click outside close it too (Obsidian's own Modal does
// both). You stay in Plain view, at the same place.

import { App, Modal, Setting } from "obsidian";
import { TEXTS } from "../texts";

// "languageName": the book's language, by its own name ("Deutsch"), or a name saved as typed.
export function showReaderOnlyEnglish(app: App, languageName: string): void {
	new ReaderOnlyEnglishModal(app, languageName).open();
}

class ReaderOnlyEnglishModal extends Modal {
	constructor(
		app: App,
		private readonly languageName: string,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.createEl("p", { text: TEXTS.readerOnlyEnglish });
		contentEl.createEl("p", { text: TEXTS.readerLanguageTip(this.languageName) });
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
