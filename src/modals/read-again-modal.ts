// The Read again box (stage 4, spec §10.2): "Read this page again" replaces all of a comic page's
// Bubbles, so when you fixed some of them, it asks first.
//
//   ┌ Read this page again ─────────────────────────────────────┐
//   │ Your 2 fixed Bubbles on this page will be replaced.        │
//   │                                   [Cancel]  [Read again]   │
//   └────────────────────────────────────────────────────────────┘
//
// Enter = Read again; Esc, ×, Cancel or a click outside = Cancel. The box only asks: the Reader reads.

import { App, Modal, Setting } from "obsidian";
import { TEXTS } from "../texts";

// true: Read again. false: Cancel (or closed).
export function askReadAgain(app: App, fixedCount: number): Promise<boolean> {
	return new Promise((resolve) => new ReadAgainModal(app, fixedCount, resolve).open());
}

class ReadAgainModal extends Modal {
	private answered = false;

	constructor(
		app: App,
		private readonly fixedCount: number,
		private readonly resolve: (again: boolean) => void,
	) {
		super(app);
	}

	onOpen(): void {
		this.setTitle(TEXTS.comicReadAgain);
		this.contentEl.createDiv({ text: TEXTS.comicReadAgainWarning(this.fixedCount) });
		new Setting(this.contentEl)
			.addButton((button) => button.setButtonText(TEXTS.languageCancel).onClick(() => this.close()))
			.addButton((button) => {
				button
					.setButtonText(TEXTS.comicReadAgainButton)
					.setCta()
					.onClick(() => {
						this.answered = true;
						this.resolve(true);
						this.close();
					});
				// Enter = Read again.
				window.setTimeout(() => button.buttonEl.focus(), 0);
			});
	}

	onClose(): void {
		this.contentEl.empty();
		if (!this.answered) this.resolve(false);
	}
}
