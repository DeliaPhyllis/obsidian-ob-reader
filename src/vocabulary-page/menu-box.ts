// The Vocabulary page's Book and Chapter menus (release 1.14.1, spec §2): a menu you can type in, because
// nearly 100 books are too many to look through.
//
//   closed:  [Narnia         ⇅]     click:  [Narnia (grey)  ⇅]     type:  [emm            ⇅]
//                                           │ All books       │           │ Emma            │
//                                           │ Emma            │
//                                           │ My note   Other Texts │
//
// It's a text box with Obsidian's own list under it (AbstractInputSuggest, as in modals/language-modal.ts).
// Which lines it has, and which of them fit what you typed: book-words.ts.
//
// The list follows the text in the box: with "Narnia" still in it, only Narnia would show. So the box is
// emptied when you click it, and the name chosen stays readable as the placeholder (占位文字), the grey text
// of an empty box. When you leave the box, the name comes back: the new one, or the old one if you picked
// nothing.
//
// IMPORTANT: the page is drawn again often, also while you type. show() then never changes the box's text.

import { AbstractInputSuggest, type App } from "obsidian";
import { type MenuLine, linesThatFit } from "./book-words";

export class MenuBox {
	private readonly input: HTMLInputElement;
	private lines: readonly MenuLine[] = [];
	private chosen = ""; // the chosen line's key ("" = All books, All chapters)

	// "picked" gets the key of a line that isn't the chosen one already.
	constructor(app: App, parent: HTMLElement, cls: string, picked: (key: string) => void) {
		// No type="text" on it: Obsidian then gives it the look of a drop-down (its "dropdown" class) instead
		// of the look of a text box.
		this.input = parent.createEl("input", {
			cls: `dropdown ob-reader-page-filter ob-reader-vocabulary-menu ${cls}`,
			attr: { spellcheck: "false", autocomplete: "off" },
		});
		// Before MenuSuggest, which listens for the same "focus": the box must be empty when it asks for its lines.
		this.input.addEventListener("focus", () => (this.input.value = ""));
		this.input.addEventListener("blur", () => this.showChosen());
		this.input.addEventListener("keydown", (event) => {
			// Only when no line fits: while the list is open, Obsidian keeps Esc for the list ("closed" below).
			// (Not while an input method (输入法) is composing: Esc is for that then.)
			if (event.key === "Escape" && !event.isComposing) this.close();
		});
		new MenuSuggest(app, this.input, {
			lines: () => this.lines,
			picked: (line) => {
				if (line.isHeading) return; // it can't be picked; the list stays open
				this.close();
				if (line.key !== this.chosen) picked(line.key);
			},
			closed: () => this.close(),
		});
	}

	// The menu's lines, and which one is chosen.
	show(lines: readonly MenuLine[], chosen: string): void {
		this.lines = lines;
		this.chosen = chosen;
		this.input.toggleClass("is-chosen", chosen !== "");
		this.showChosen();
	}

	toggle(shown: boolean): void {
		if (!shown) this.close();
		this.input.toggle(shown);
	}

	// Open: the box has the focus, so you can type in it.
	get isOpen(): boolean {
		return this.input.doc.activeElement === this.input;
	}

	// Leaving the box closes its list and brings the name back. ("blur" above does that too, but not when
	// you switched to another program with the list open: no "blur" comes for a window without the focus.)
	close(): void {
		if (!this.isOpen) return;
		this.input.blur();
		this.showChosen();
	}

	private showChosen(): void {
		const name = this.lines.find((line) => line.key === this.chosen)?.name ?? "";
		this.input.placeholder = name;
		if (!this.isOpen) this.input.value = name;
	}
}

interface SuggestFacts {
	lines: () => readonly MenuLine[];
	picked: (line: MenuLine) => void;
	closed: () => void; // you closed the list: Esc
}

// The list under the box.
class MenuSuggest extends AbstractInputSuggest<MenuLine> {
	constructor(
		app: App,
		input: HTMLInputElement,
		private readonly facts: SuggestFacts,
	) {
		super(app, input);
		this.limit = 0; // every line, with a scroll bar; Obsidian shows only the first 100 otherwise
		this.onSelect(facts.picked);
	}

	protected getSuggestions(typed: string): MenuLine[] {
		return linesThatFit(this.facts.lines(), typed);
	}

	// Obsidian closes the list itself when no line fits what you typed: then you go on typing.
	close(): void {
		super.close();
		if (this.getSuggestions(this.getValue()).length > 0) this.facts.closed();
	}

	renderSuggestion(line: MenuLine, el: HTMLElement): void {
		el.addClass("ob-reader-vocabulary-menu-line");
		el.toggleClass("is-heading", line.isHeading);
		el.setCssProps({ "--ob-reader-depth": String(line.depth) });
		el.createSpan({ cls: "ob-reader-vocabulary-menu-name", text: line.name });
		if (line.note !== "") el.createSpan({ cls: "ob-reader-vocabulary-menu-note", text: line.note });
	}
}
