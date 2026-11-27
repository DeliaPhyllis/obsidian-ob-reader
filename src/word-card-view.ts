// The Word card (词卡): Ob Reader's second view, in the right sidebar (侧边栏).
// It shows the Word you clicked in the Reader (spec §5).
//
// The Reader and the card are two views. They talk like this:
//   1. You click a Word in the Reader.
//   2. The Reader tells the plugin: "this Word was clicked" (showWordCard in main.ts).
//   3. The plugin finds the card (or makes a new one) and calls its showWord().
// And back the other way (step 6):
//   4. You click a Status button on the card. The card tells the plugin (setStatus).
//   5. The plugin saves it in the Vocabulary, repaints every open Reader, and redraws the card.

import { ItemView, WorkspaceLeaf, setTooltip } from "obsidian";
import type ObReaderPlugin from "./main";
import { STATUSES } from "./statuses";
import { ICONS } from "./icons";
import { TEXTS } from "./texts";

// A unique name for our second kind of view.
export const VIEW_TYPE_WORD_CARD = "ob-reader-word-card";

// ItemView is a view that isn't tied to a file (the Reader is a FileView; the card isn't).
export class WordCardView extends ItemView {
	// The plugin: the card asks it for a Word's Status, and tells it when you click a Status.
	private plugin: ObReaderPlugin;
	// The Word on the card, as saved ("peter"), or null before you click anything.
	private word: string | null = null;

	constructor(leaf: WorkspaceLeaf, plugin: ObReaderPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType(): string {
		return VIEW_TYPE_WORD_CARD;
	}

	// The name and icon on the card's tab in the sidebar.
	getDisplayText(): string {
		return TEXTS.wordCardTab;
	}

	getIcon(): string {
		return ICONS.wordCard;
	}

	// onOpen runs when the card is first shown.
	async onOpen(): Promise<void> {
		this.draw();
	}

	// The Reader calls this (through the plugin) when you click a Word.
	// null = no Word yet.
	showWord(word: string | null): void {
		this.word = word;
		this.draw();
	}

	// Draw the card from the start.
	private draw(): void {
		const card = this.contentEl;
		card.empty();
		card.addClass("ob-reader-card");

		// Before you click anything: one short help line, and nothing else.
		if (this.word === null) {
			card.createEl("p", { text: TEXTS.wordCardEmpty, cls: "ob-reader-card-empty" });
			return;
		}

		// The card, top to bottom (your new order, decided while testing step 9, spec §5.1):
		//   1. the Word, 2. its phonetics, 3. the six Status buttons,
		//   4. exam labels, 5. (step 11) the "→" line, 6. the meanings.
		// Lines 1 and 2 always keep the same height, so the Status buttons are always in
		// exactly the same place, for every Word. Everything new goes below them.
		const entry = this.plugin.lookUp(this.word);

		// 1. The Word in small letters, on one line. A very long Word ends in "…"
		//    (so it can't push the buttons down); hold the mouse over it to see it whole.
		const title = card.createEl("h2", { text: this.word, cls: "ob-reader-card-word" });
		setTooltip(title, this.word);

		// 2. The phonetics (音标), on their own line. When there are none ("well-known"),
		//    the line stays, empty, with the same height.
		card.createDiv({ text: entry?.phonetic ?? "", cls: "ob-reader-card-phonetic" });

		// 3. The six Status buttons.
		this.drawStatusButtons(card.createDiv({ cls: "ob-reader-card-statuses" }), this.word);

		if (!entry) {
			// "cryptocurrency", a typo, a rare name.
			card.createEl("p", { text: TEXTS.notInDictionary, cls: "ob-reader-card-not-found" });
			return;
		}

		// 4. The grey exam labels (考试标签): only when the Word has some and Settings has them on.
		if (this.plugin.settings.examLabels && entry.examTags.length > 0) {
			const labels = card.createDiv({ cls: "ob-reader-card-exams" });
			for (const tag of entry.examTags) {
				labels.createSpan({ text: TEXTS.examLabels[tag], cls: "ob-reader-card-exam" });
			}
		}

		// 6. The Dictionary's meanings, as plain lines for now (step 10 makes them buttons).
		const meanings = card.createDiv({ cls: "ob-reader-card-meanings" });
		for (const line of entry.meaningLines) {
			meanings.createEl("p", { text: line, cls: "ob-reader-card-meaning-line" });
		}
	}

	// The six Status buttons. The Word's Status now is highlighted.
	// Clicking one saves it in the Vocabulary (step 6), through the plugin.
	private drawStatusButtons(row: HTMLElement, word: string): void {
		const current = this.plugin.statusOf(word);
		for (const status of STATUSES) {
			const button = row.createEl("button", { text: TEXTS.statusNames[status], cls: "ob-reader-status-button" });
			if (status === current) button.addClass("is-current");
			button.onClickEvent(() => this.plugin.setStatus(word, status));
		}
	}

	// The plugin calls this after a Status changed, so the right button is highlighted.
	refresh(): void {
		this.draw();
	}
}
