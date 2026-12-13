// The Remove box (stage 2b, spec §9): the card's menu → "Remove from Shelf" asks first.
//
//   ┌ Remove from the Shelf ─────────────────────────────────┐
//   │ Remove "Emma" from the Shelf?                          │
//   │ Your Bookmarks and Reading time are kept.              │
//   │ Its Finished mark (20 Dec 2026) will be removed too.   │  ← only if Finished / Abandoned
//   │ ☐ Also move Emma.epub to the trash                     │  ← only for a copied-in book
//   │                                   [Cancel]  [Remove]   │
//   └────────────────────────────────────────────────────────┘
//
// Stage 4.6 (spec §8): for a grey card (a book Not in this vault) the "kept" line says instead
// "Its file isn't in this vault: its Bookmarks are kept 30 days, then deleted. Its Reading time is
// kept." There's no trash line (there's no file).
//
// The box only asks. What Remove does (the shelf group, the trash) is in card-menu.ts.

import { App, Modal, Setting } from "obsidian";
import { TEXTS } from "../texts";

export interface RemoveQuestion {
	title: string; // the title shown on the card
	fileName: string; // "Emma.epub", for the trash line
	mark: { state: string; day: string } | null; // a Finished or Abandoned mark, with its day ("20 Dec 2026")
	copiedIn: boolean; // the file is in _Ob Reader/Books/: show the trash line
	away: boolean; // stage 4.6: a grey card (Not in this vault): the grey line instead
}

// Your answer: null = Cancel (or closed); else Remove, and whether the trash line was ticked.
export type RemoveAnswer = { trash: boolean } | null;

export function askRemove(app: App, question: RemoveQuestion): Promise<RemoveAnswer> {
	return new Promise((resolve) => new RemoveModal(app, question, resolve).open());
}

class RemoveModal extends Modal {
	private answered = false;
	private trash = false; // the trash line, unticked at first

	constructor(
		app: App,
		private readonly question: RemoveQuestion,
		private readonly resolve: (answer: RemoveAnswer) => void,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl, question } = this;
		this.setTitle(TEXTS.removeBoxTitle);
		contentEl.addClass("ob-reader-remove-box");
		contentEl.createDiv({ text: TEXTS.removeQuestion(question.title) });
		contentEl.createDiv({ text: question.away ? TEXTS.removeAwayKept : TEXTS.removeKept });
		if (question.mark !== null) {
			contentEl.createDiv({ cls: "ob-reader-remove-mark", text: TEXTS.removeStateMark(question.mark.state, question.mark.day) });
		}
		if (question.copiedIn && !question.away) {
			const line = contentEl.createEl("label", { cls: "ob-reader-remove-trash" });
			const tick = line.createEl("input", { type: "checkbox" });
			line.appendText(TEXTS.removeTrash(question.fileName));
			tick.addEventListener("change", () => (this.trash = tick.checked));
		}

		new Setting(contentEl)
			.addButton((button) => button.setButtonText(TEXTS.languageCancel).onClick(() => this.close()))
			.addButton((button) => {
				button
					.setButtonText(TEXTS.removeButton)
					.setDestructive()
					.setCta()
					.onClick(() => {
						this.answered = true;
						this.resolve({ trash: this.trash });
						this.close();
					});
				// Enter = Remove (the box asks only one thing).
				window.setTimeout(() => button.buttonEl.focus(), 0);
			});
	}

	// Closed with Esc, ×, Cancel: nothing changes.
	onClose(): void {
		this.contentEl.empty();
		if (!this.answered) this.resolve(null);
	}
}
