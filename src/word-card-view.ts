// The Word card (词卡): Ob Reader's second view, in the right sidebar (侧边栏).
// It shows the Word you clicked in the Reader (spec §5).
//
// The Reader and the card are two views. They talk like this:
//   1. You click a Word in the Reader.
//   2. The Reader tells the plugin: "this Word was clicked" (showWordCard in main.ts).
//   3. The plugin finds the card (or makes a new one) and calls its showWord().

import { ItemView, WorkspaceLeaf } from "obsidian";
import { STATUSES, Status } from "./statuses";
import { ICONS } from "./icons";
import { TEXTS } from "./texts";

// A unique name for our second kind of view.
export const VIEW_TYPE_WORD_CARD = "ob-reader-word-card";

// ItemView is a view that isn't tied to a file (the Reader is a FileView; the card isn't).
export class WordCardView extends ItemView {
	// The Word on the card, as saved ("peter"), or null before you click anything.
	private word: string | null = null;

	constructor(leaf: WorkspaceLeaf) {
		super(leaf);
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

		// The card has two parts, one above the other:
		// - the top part, which scrolls when it's long (phonetics, Meanings, Sentences come later);
		// - the Status row, pinned (固定) to the bottom edge, always in the same place.
		const top = card.createDiv({ cls: "ob-reader-card-top" });
		top.createEl("h2", { text: this.word, cls: "ob-reader-card-word" });

		this.drawStatusButtons(card.createDiv({ cls: "ob-reader-card-statuses" }));
	}

	// The six Status buttons. Every Word is New until step 6, so New is highlighted.
	// In step 5 the buttons save nothing yet.
	private drawStatusButtons(row: HTMLElement): void {
		const current: Status = "new";
		for (const status of STATUSES) {
			const button = row.createEl("button", { text: TEXTS.statusNames[status], cls: "ob-reader-status-button" });
			if (status === current) button.addClass("is-current");
		}
	}
}
