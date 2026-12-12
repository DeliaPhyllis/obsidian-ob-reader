// The Sync box (stage 3, spec §10): ⟳ in the Reader (or the command) asks first, because the icon
// sits next to ☰ and ✕ and is easy to hit by accident (the human's choice).
//
//   ┌ Sync reading progress ────────────────────────────────────┐
//   │ Plain view will open at "V. DULCE DOMUM" (23%).            │  ← stage 4, a comic: "… at Page 7 (29%)."
//   │ Its place now (41%) will be replaced.                      │  ← or "Plain view has no place yet."
//   │                                       [Cancel]  [Sync]     │
//   └────────────────────────────────────────────────────────────┘
//
// Enter = Sync; Esc, × or a click outside = Cancel. The box only asks: main.ts does the Sync.

import { App, Modal, Setting } from "obsidian";
import { TEXTS } from "../texts";

export interface SyncQuestion {
	// Where Plain view will open, already written (TEXTS.syncTarget / syncComicTarget):
	// 'Plain view will open at "V. DULCE DOMUM" (23%).'
	targetLine: string;
	nowPercent: number | null; // Plain view's Bookmark now; null: it has none yet
}

// true: Sync. false: Cancel (or closed).
export function askSync(app: App, question: SyncQuestion): Promise<boolean> {
	return new Promise((resolve) => new SyncModal(app, question, resolve).open());
}

class SyncModal extends Modal {
	private answered = false;

	constructor(
		app: App,
		private readonly question: SyncQuestion,
		private readonly resolve: (sync: boolean) => void,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl, question } = this;
		this.setTitle(TEXTS.syncBoxTitle);
		contentEl.createDiv({ text: question.targetLine });
		contentEl.createDiv({ text: question.nowPercent === null ? TEXTS.syncNoPlaceYet : TEXTS.syncReplaces(question.nowPercent) });
		new Setting(contentEl)
			.addButton((button) => button.setButtonText(TEXTS.languageCancel).onClick(() => this.close()))
			.addButton((button) => {
				button
					.setButtonText(TEXTS.syncButton)
					.setCta()
					.onClick(() => {
						this.answered = true;
						this.resolve(true);
						this.close();
					});
				// Enter = Sync.
				window.setTimeout(() => button.buttonEl.focus(), 0);
			});
	}

	// Closed with Esc, ×, Cancel or a click outside: nothing changes.
	onClose(): void {
		this.contentEl.empty();
		if (!this.answered) this.resolve(false);
	}
}
