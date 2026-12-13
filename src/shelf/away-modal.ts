// The grey card's box (stage 4.6, spec §3.1): a click on a book Not in this vault opens it
// (Ctrl+click and a middle click too: there's no file to open in a tab).
//
//   ┌ Batman: Year One ──────────────────────────────────────┐
//   │ Not in this vault.                                     │
//   │ Was: Comics/Batman - Year One.cbz                      │
//   │                                                        │
//   │ Put the file back anywhere in the vault, or Import it, │
//   │ and this card comes back by itself.                    │
//   │                                                  [OK]  │
//   └────────────────────────────────────────────────────────┘
//
// First version (build step 1): only [OK]. Step 2 adds "Find the file…", step 3 the Where-is-it
// note and its "Where is it?…" button.

import { App, Modal, Setting } from "obsidian";
import { TEXTS } from "../texts";

export function openAwayModal(app: App, title: string, oldPath: string): void {
	new AwayModal(app, title, oldPath).open();
}

class AwayModal extends Modal {
	constructor(
		app: App,
		private readonly title: string,
		private readonly oldPath: string,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		this.setTitle(this.title);
		contentEl.addClass("ob-reader-away-box");
		contentEl.createDiv({ text: TEXTS.awayGone });
		contentEl.createDiv({ cls: "ob-reader-away-was", text: TEXTS.awayWas(this.oldPath) });
		contentEl.createDiv({ cls: "ob-reader-away-hint", text: TEXTS.awayHint });
		new Setting(contentEl).addButton((button) => {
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
