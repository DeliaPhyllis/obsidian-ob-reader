// The safety stop's question (step 13, spec §9.4): a box in the middle of the screen (a "modal",
// 对话框) that asks what to do when a lot of Words suddenly went missing from the file.
// The rule for "a lot" is in safety-stop.ts.

import { App, Modal, Setting } from "obsidian";
import { TEXTS } from "../texts";

// What you chose:
// - "use-file": take the file as it is now (you deleted those Words on purpose).
// - "keep-mine": write Ob Reader's Words back into the file (only offered when Ob Reader has them).
// - "later": stop saving for now. (Also when you close the box with Esc or ×.)
export type DropChoice = "use-file" | "keep-mine" | "later";

export interface DropQuestion {
	file: string; // which Vocabulary file (stage 11 step 3: one per language): "English Vocabulary.csv"
	fileWords: number; // how many Words the file has now
	goodWords: number; // how many it had when Ob Reader last saved it
	keepWords: number | null; // how many Ob Reader has in memory, or null when it doesn't have them either
}

// Show the question, and wait for the answer.
export function askAboutDrop(app: App, question: DropQuestion): Promise<DropChoice> {
	return new Promise((resolve) => new DropModal(app, question, resolve).open());
}

class DropModal extends Modal {
	private answered = false;

	constructor(
		app: App,
		private question: DropQuestion,
		private resolve: (choice: DropChoice) => void,
	) {
		super(app);
	}

	onOpen(): void {
		const { file, fileWords, goodWords, keepWords } = this.question;
		this.setTitle(TEXTS.dropTitle);
		this.contentEl.createEl("p", { text: TEXTS.dropText(file, fileWords, goodWords) });
		const buttons = new Setting(this.contentEl);
		if (keepWords !== null) {
			buttons.addButton((button) =>
				button
					.setButtonText(TEXTS.dropKeepMine(keepWords))
					.setCta()
					.onClick(() => this.answer("keep-mine")),
			);
		} else {
			buttons.addButton((button) => button.setButtonText(TEXTS.dropLater).onClick(() => this.answer("later")));
		}
		buttons.addButton((button) =>
			button
				.setButtonText(TEXTS.dropUseFile(fileWords))
				.setDestructive()
				.onClick(() => this.answer("use-file")),
		);
	}

	// Closed with Esc or × without a choice: stop saving for now (nothing is lost that way).
	onClose(): void {
		this.contentEl.empty();
		if (!this.answered) this.resolve("later");
	}

	private answer(choice: DropChoice): void {
		this.answered = true;
		this.resolve(choice);
		this.close();
	}
}
