// The language box (stage 2a, spec §9.2): "What language is this book?"
// A modal (模态框): a box in the middle of the screen that waits for your answer before
// anything else happens. Two kinds:
// - "open": the first time a book file opens, with [Open book] (Plain view waits for it);
// - "change": right-click the file → "Change language…", with [Cancel] [Save].
// Stage 2b (spec §14): a note gets the same box, with "note" in its title.
// Stage 2b (spec §7.6): the "open" box of a book file not on the Shelf has one more line,
// "☐ Add to the Shelf", unticked.
//
// The "Language:" typing box uses Obsidian's own suggestion tool (AbstractInputSuggest): the list
// under the box while you type. languages.ts decides what's in the list and what the box understands.

import { AbstractInputSuggest, App, ButtonComponent, Modal, Setting } from "obsidian";
import type { Language, Languages } from "../languages";
import { TEXTS } from "../texts";

export interface LanguageQuestion {
	kind: "open" | "change";
	fileName: string; // shown under the title: "Alice's Adventures in Wonderland.epub"
	filled: string; // what the box starts with ("English"), or "" for an empty box
	shelfLine?: boolean; // stage 2b: show "☐ Add to the Shelf" (spec §7.6)
	note?: boolean; // stage 2b: a note (spec §14): "What language is this note?", [Open in the Reader]
}

// The box on screen. "answer" is kept when you answered or closed it:
// the language to save (its code "de", or a name not found, as typed), or null (closed, or Cancel).
export interface LanguageBox {
	answer: Promise<string | null>;
	close(): void; // close it from outside (the tab closed): the answer is null
	addToShelf(): boolean; // stage 2b: was "Add to the Shelf" ticked when you answered?
}

export function askLanguage(app: App, languages: Languages, question: LanguageQuestion): LanguageBox {
	let resolve: (answer: string | null) => void = () => {};
	const answer = new Promise<string | null>((done) => (resolve = done));
	const modal = new LanguageModal(app, languages, question, resolve);
	modal.open();
	return { answer, close: () => modal.close(), addToShelf: () => modal.addToShelf };
}

class LanguageModal extends Modal {
	private answered = false;
	private input: HTMLInputElement | null = null;
	private suggest: LanguageSuggest | null = null;
	private mainButton: ButtonComponent | null = null;
	private warningEl: HTMLElement | null = null;
	addToShelf = false; // the "Add to the Shelf" tick (stage 2b)

	constructor(
		app: App,
		private readonly languages: Languages,
		private readonly question: LanguageQuestion,
		private readonly resolve: (answer: string | null) => void,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl, question } = this;
		this.setTitle(question.note === true ? TEXTS.noteLanguageBoxTitle : TEXTS.languageBoxTitle);
		contentEl.addClass("ob-reader-language-box");
		contentEl.createDiv({ cls: "ob-reader-language-file", text: question.fileName });

		// "Language: [            ]", with the help line under "Language:".
		new Setting(contentEl)
			.setName(TEXTS.languageLabel)
			.setDesc(TEXTS.languageHelp)
			.addText((text) => {
				this.input = text.inputEl;
				text.setValue(question.filled);
				text.onChange(() => this.typed());
				this.suggest = new LanguageSuggest(this.app, text.inputEl, this.languages, () => this.typed());
			});

		// ⚠ "Swahilii" isn't a language Ob Reader knows. [Fix it] [Use "Swahilii" anyway]
		// (hidden until you press Open book or Save with a name not found)
		this.warningEl = contentEl.createDiv({ cls: "ob-reader-language-warning" });
		this.warningEl.hide();

		// ☐ Add to the Shelf (stage 2b, spec §7.6): unticked at first.
		if (question.kind === "open" && question.shelfLine === true) {
			const line = contentEl.createEl("label", { cls: "ob-reader-language-shelf" });
			const tick = line.createEl("input", { type: "checkbox" });
			line.appendText(TEXTS.addToShelfLine);
			tick.addEventListener("change", () => (this.addToShelf = tick.checked));
		}

		const buttons = new Setting(contentEl);
		if (question.kind === "change") {
			buttons.addButton((button) => button.setButtonText(TEXTS.languageCancel).onClick(() => this.close()));
		}
		buttons.addButton((button) => {
			this.mainButton = button;
			button
				.setButtonText(this.mainButtonText())
				.setCta()
				.onClick(() => this.submit());
		});

		// Enter in the box = the main button. (While the list is open, Obsidian gives Enter to the
		// list first: it picks the language you're on.)
		this.scope.register([], "Enter", () => {
			const input = this.input;
			if (input === null || input.ownerDocument.activeElement !== input) return true; // not ours
			this.submit();
			return false;
		});

		this.typed();
		// An empty box gets the typing cursor. A filled one doesn't, so its list doesn't cover the
		// buttons: the main button gets it instead, and Enter answers.
		window.setTimeout(() => {
			if (question.filled === "") this.input?.focus();
			else this.mainButton?.buttonEl.focus();
		}, 0);
	}

	// [Open book], [Open in the Reader] (a note, stage 2b), or [Save] (Change language…).
	private mainButtonText(): string {
		if (this.question.kind === "change") return TEXTS.languageSave;
		return this.question.note === true ? TEXTS.languageOpenInReader : TEXTS.languageOpenBook;
	}

	// Closed with Esc, ×, Cancel, or from outside: no answer.
	onClose(): void {
		this.suggest?.close();
		this.contentEl.empty();
		if (!this.answered) this.resolve(null);
	}

	// The text in the box changed (typed, or a language picked from the list).
	private typed(): void {
		this.warningEl?.hide();
		// "Open book" stays grey until there is a language (spec §9.2).
		this.mainButton?.setDisabled(this.value() === "");
	}

	private value(): string {
		return this.input?.value.trim() ?? "";
	}

	// Open book / Save / Enter.
	private submit(): void {
		const typed = this.value();
		if (typed === "") return;
		const language = this.languages.find(typed);
		if (language) this.finish(language.code);
		else this.warn(typed);
	}

	// A name not found: never refused (spec §9.2), but asked once more.
	private warn(typed: string): void {
		const warning = this.warningEl;
		if (!warning) return;
		warning.empty();
		warning.createDiv({ text: TEXTS.languageNotFound(typed) });
		new Setting(warning)
			.addButton((button) =>
				button.setButtonText(TEXTS.languageFixIt).onClick(() => {
					warning.hide();
					this.input?.focus();
					this.input?.select();
				}),
			)
			.addButton((button) => button.setButtonText(TEXTS.languageUseAnyway(typed)).onClick(() => this.finish(typed)));
		warning.show();
	}

	private finish(answer: string): void {
		this.answered = true;
		this.resolve(answer);
		this.close();
	}
}

// The list under the box: click the empty box → every language (English first); type → only
// those that fit. A click (or Enter) on a line puts it into the box. Stage 11 step 6: Settings →
// Meaning language uses it too ("picked" gets the language).
export class LanguageSuggest extends AbstractInputSuggest<Language> {
	constructor(
		app: App,
		inputEl: HTMLInputElement,
		private readonly languages: Languages,
		picked: (language: Language) => void,
	) {
		super(app, inputEl);
		this.limit = 0; // the whole list (about 180 lines), with a scroll bar
		this.onSelect((language) => {
			this.setValue(language.label);
			this.close();
			picked(language);
		});
	}

	protected getSuggestions(query: string): Language[] {
		return this.languages.suggest(query);
	}

	renderSuggestion(language: Language, el: HTMLElement): void {
		el.setText(language.label);
	}
}
