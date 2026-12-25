// The Vocabulary part of the Ob Reader page (生词本, stage 5 steps 2 to 4, spec §3–§6): your saved Words of one
// language, for going through your Learning Words.
//
//   [Search…] [Deutsch ▾] [Status: Learning ▾] [Longest without a Status change ▾]  [👁]
//   108 Words · 1 changed
//   ──────────────────────────────────────────────────────────────────────
//   die Welt 🔊   n. world                             [1] [2] [3] [Known]
//   Hier leben Menschen aus der ganzen Welt.
//   ──────────────────────────────────────────────────────────────────────
//
// The row of controls (under the page's top bar) is drawn ONCE, so typing in the search box never
// loses its place. The list under it is drawn from word-list.ts's rows. What you choose is saved in
// data.json ("vocabularyPage"); the search isn't.
//
// IMPORTANT: the list keeps still while you read it (spec §5). There are two different things:
// - newList(): a new list, from the top. Only when you ask for one: another language, Status or order,
//   the search, or coming to this part from another part (startVisit).
// - bringUpToDate(): the same Words in the same order. A changed Status only changes its row's buttons,
//   and the row turns pale; only a row whose Meanings or Sentence changed is drawn again, in its place.
//   That's what draw() does, because the page calls draw() often: when a Word changes (also from the
//   Word card, a Reader, Undo or Excel), when the Reading log or a File record changes, and each time
//   you come back to its tab.
//
// 200 rows are drawn at first, and 200 more whenever you come near the end ("All" can be thousands).
//
// 👁 hides the Meanings, and the article button beside it ("der/die/das") hides the articles, each on its
// own (the human's change in step 3). Only a CSS class on the list, so nothing moves. A grey bar covers
// each; a click on a bar shows only what is under it, and another click there hides it again. So does its
// button, or a new list. The article button is there only for a language with articles (articlesOf).
//
// A click on a row opens its Word in the Word card (step 4). The part remembers it, as the Reader does with
// its outlined Word: its row stays marked, and the card shows it again when you come back here
// (getClickedWord; main.ts frontCard decides when the card is open).
//
// The articles (articles.ts) need the Dictionary. Its first reading takes a moment, so the rows show at
// once and get their articles when it's there.

import { setIcon, setTooltip } from "obsidian";
import type ObReaderPlugin from "../main";
import { type LanguageRecord, languageRecordFor } from "../language-records";
import { SpeakButtons } from "../speech/speak-buttons";
import { wordSpeech } from "../speech/speech-rules";
import type { ClickedWord } from "../words/sentences";
import type { Status } from "../words/statuses";
import type { VocabularyEntry } from "../words/vocabulary";
import { countStatuses } from "../stats/stats-words";
import { TOOLTIP_DELAY_MS } from "../views/tooltips";
import { articleOf, articlesOf, shownWord } from "./articles";
import { StatusBox } from "./status-box";
import {
	ROW_STATUSES,
	type VocabularyPageSettings,
	WORD_ORDERS,
	type WordOrder,
	type WordRow,
	changedCount,
	clickedRow,
	rowNow,
	sameRowText,
	wordRows,
} from "./word-list";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";

const ROWS_AT_A_TIME = 200;
// More rows are drawn when less than this is left under what you see.
const NEAR_THE_END_PX = 2000;
// On a row whose grey bar you clicked, one for each bar.
const MEANINGS_REVEALED = "is-meanings-revealed";
const ARTICLE_REVEALED = "is-article-revealed";
// The row whose Word you clicked last (step 4).
const ON_CARD = "is-on-card";

// One language's Words: its code, its own name ("Deutsch"), and every saved Word in the file's order.
interface LanguageWords {
	code: string;
	name: string;
	entries: VocabularyEntry[];
}

// The list on the screen: whose Words; its rows in order, and each one's Status when the list was made;
// the elements of the rows drawn so far (the first ones); and the line "108 Words · 1 changed".
interface WordList {
	language: LanguageRecord;
	rows: WordRow[];
	first: readonly Status[];
	drawn: HTMLElement[];
	el: HTMLElement;
	count: HTMLElement;
}

export class VocabularyPart {
	private search = "";
	private readonly searchBox: HTMLInputElement;
	private readonly languageSelect: HTMLSelectElement;
	private readonly statusBox: StatusBox;
	private readonly eyeButton: HTMLElement;
	private readonly articleButton: HTMLElement;

	private readonly speakButtons: SpeakButtons; // the rows' 🔊s

	// The list now. null: the next draw() makes a new one.
	private list: WordList | null = null;

	// Step 4: the Word you clicked last, with its row as it was then. null: none yet.
	private clicked: { row: WordRow; language: LanguageRecord } | null = null;

	// "row": the row under the top bar; "body": the list's place; "scroller": the page, which scrolls.
	constructor(
		private readonly plugin: ObReaderPlugin,
		private readonly row: HTMLElement,
		private readonly body: HTMLElement,
		private readonly scroller: HTMLElement,
	) {
		this.speakButtons = new SpeakButtons(plugin);
		this.searchBox = row.createEl("input", {
			type: "search",
			cls: "ob-reader-shelf-search",
			attr: { placeholder: TEXTS.vocabularySearch, spellcheck: "false" },
		});
		this.searchBox.addEventListener("input", () => {
			this.search = this.searchBox.value;
			this.newList();
		});

		this.languageSelect = row.createEl("select", { cls: "dropdown" });
		this.languageSelect.addEventListener("change", () => this.choose({ language: this.languageSelect.value }));

		this.statusBox = new StatusBox(row, {
			ticked: () => this.settings.statuses,
			counts: () => countStatuses(this.chosenWords()?.entries ?? []),
			choose: (statuses) => this.choose({ statuses }),
		});

		const orderSelect = row.createEl("select", { cls: "dropdown" });
		for (const order of WORD_ORDERS) orderSelect.createEl("option", { value: order, text: TEXTS.vocabularyOrders[order] });
		orderSelect.value = this.settings.order;
		orderSelect.addEventListener("change", () => this.choose({ order: orderSelect.value as WordOrder }));

		this.eyeButton = row.createEl("button", { cls: "clickable-icon" });
		this.eyeButton.addEventListener("click", () => {
			this.settings.showMeanings = !this.settings.showMeanings;
			void this.plugin.saveSettings();
			this.list?.drawn.forEach((rowEl) => rowEl.removeClass(MEANINGS_REVEALED));
			this.drawHiding();
		});
		this.articleButton = row.createEl("button", { cls: "clickable-icon ob-reader-vocabulary-article-button" });
		this.articleButton.addEventListener("click", () => {
			this.settings.showArticles = !this.settings.showArticles;
			void this.plugin.saveSettings();
			this.list?.drawn.forEach((rowEl) => rowEl.removeClass(ARTICLE_REVEALED));
			this.drawHiding();
		});
		this.drawHiding();

		body.addEventListener("click", (event) => {
			const target = event.target as HTMLElement;
			const rowEl = target.closest<HTMLElement>(".ob-reader-vocabulary-row");
			if (rowEl === null) return;
			// The parts of a row with their own job come first: a Status button (and the small gaps beside
			// it), 🔊, and, while they're hidden, the Meanings and the article: a click shows them in this row,
			// another hides them again (the human's change in step 4). A click anywhere else opens the Word card.
			const button = target.closest<HTMLElement>(".ob-reader-vocabulary-row-status");
			if (button !== null) {
				this.pickStatus(rowEl, button.dataset.status);
				return;
			}
			if (target.closest(".ob-reader-vocabulary-row-statuses, .ob-reader-speak") !== null) return;
			const { showMeanings, showArticles } = this.settings;
			const onMeanings = target.closest(".ob-reader-vocabulary-meanings") !== null;
			const onArticle = target.closest(".ob-reader-vocabulary-article") !== null;
			// You just selected some of the row's text, to copy it: that isn't a click.
			if (body.ownerDocument.getSelection()?.isCollapsed === false) return;
			if (onMeanings && !showMeanings) rowEl.toggleClass(MEANINGS_REVEALED, !rowEl.hasClass(MEANINGS_REVEALED));
			else if (onArticle && !showArticles) rowEl.toggleClass(ARTICLE_REVEALED, !rowEl.hasClass(ARTICLE_REVEALED));
			else this.openOnCard(rowEl);
		});
		scroller.addEventListener("scroll", () => this.drawMoreIfNear(), { passive: true });
	}

	// You came here from another part of the page: the next draw() makes a new list.
	startVisit(): void {
		this.list = null;
	}

	// You left for another part, or the tab closes.
	leave(): void {
		this.statusBox.close();
		this.speakButtons.clear();
	}

	// The page draws its part again (often: see the top of this file).
	draw(): void {
		if (this.list === null) this.newList();
		else this.bringUpToDate(this.list);
	}

	// --- The Word card (step 4, spec §6) ---

	// The Word you clicked last, as it's saved now (its Sentence may have changed since), or null before
	// your first click. The plugin asks when this part comes to the front, as it asks a Reader.
	getClickedWord(): ClickedWord | null {
		if (this.clicked === null) return null;
		const { row, language } = this.clicked;
		const entries = this.languages().find(({ code }) => code === language.code)?.entries;
		return clickedRow(rowNow(row, entries?.find((entry) => entry.word === row.word)), language);
	}

	private openOnCard(rowEl: HTMLElement): void {
		const list = this.list;
		const row = list?.rows[list.drawn.indexOf(rowEl)];
		if (!list || !row) return;
		this.clicked = { row, language: list.language };
		list.drawn.forEach((_, index) => this.showOnCard(list, index));
		void this.plugin.showWordCard(clickedRow(row, list.language), true);
	}

	// Only a color, so the row keeps its height.
	private showOnCard(list: WordList, index: number): void {
		const isOnCard = this.clicked?.language.code === list.language.code && this.clicked.row.word === list.rows[index]?.word;
		list.drawn[index]?.toggleClass(ON_CARD, isOnCard);
	}

	// --- What you choose ---

	private get settings(): VocabularyPageSettings {
		return this.plugin.settings.vocabularyPage;
	}

	private choose(choice: Partial<VocabularyPageSettings>): void {
		Object.assign(this.settings, choice);
		void this.plugin.saveSettings();
		this.newList();
	}

	// The languages whose Vocabulary has Words (spec §4.1).
	private languages(): LanguageWords[] {
		return this.plugin.savedVocabularies().filter((language) => language.entries.length > 0);
	}

	// The one you chose; the first one if you never chose, or if it has no Words (any more). Your
	// choice stays saved then.
	private chosenWords(languages = this.languages()): LanguageWords | undefined {
		return languages.find((language) => language.code === this.settings.language) ?? languages[0];
	}

	// The language menu's lines and the Status box. The menu is filled again only when it changed.
	private drawControls(languages: LanguageWords[], chosen: LanguageWords): void {
		const select = this.languageSelect;
		const drawn = Array.from(select.options, (option) => option.value);
		if (drawn.join() !== languages.map((language) => language.code).join()) {
			select.empty();
			for (const { code, name } of languages) select.createEl("option", { value: code, text: name });
		}
		select.value = chosen.code;
		const language = languageRecordFor(chosen.code);
		const articles = language ? articlesOf(language.dictionary.meaningShape) : [];
		this.articleButton.setText(articles.join("/"));
		this.articleButton.toggle(articles.length > 0);
		this.statusBox.refresh();
	}

	// 👁 and the article button, and what they hide.
	private drawHiding(): void {
		const shown = this.settings.showMeanings;
		this.body.toggleClass("is-hiding-meanings", !shown);
		setIcon(this.eyeButton, shown ? ICONS.meaningsShown : ICONS.meaningsHidden);
		setTooltip(this.eyeButton, shown ? TEXTS.hideMeanings : TEXTS.showMeanings, { delay: TOOLTIP_DELAY_MS });
		const articlesShown = this.settings.showArticles;
		this.body.toggleClass("is-hiding-articles", !articlesShown);
		this.articleButton.toggleClass("is-off", !articlesShown);
		setTooltip(this.articleButton, articlesShown ? TEXTS.hideArticles : TEXTS.showArticles, { delay: TOOLTIP_DELAY_MS });
	}

	// --- The list ---

	private newList(): void {
		const languages = this.languages();
		const chosen = this.chosenWords(languages);
		this.list = null;
		this.speakButtons.clear();
		this.body.empty();
		this.row.toggleClass("is-empty-vocabulary", chosen === undefined);
		const language = languageRecordFor(chosen?.code);
		if (chosen === undefined || language === undefined) {
			const empty = this.message(TEXTS.vocabularyEmpty);
			empty.createDiv({ text: TEXTS.vocabularyEmptyTip });
			return;
		}
		this.drawControls(languages, chosen);

		const { statuses, order } = this.settings;
		const rows = wordRows(chosen.entries, { language: chosen.code, statuses, order, search: this.search });
		const count = this.body.createDiv({ cls: "ob-reader-shelf-count" });
		const el = this.body.createDiv({ cls: "ob-reader-vocabulary-list" });
		const list: WordList = { language, rows, first: rows.map((row) => row.status), drawn: [], el, count };
		this.list = list;
		this.showCount(list);
		if (statuses.length === 0) this.message(TEXTS.vocabularyNoStatus);
		else if (rows.length === 0) this.drawNoMatch();
		this.drawMore();
		this.scroller.scrollTop = 0;
		// Only a Dictionary with articles is read for this (English has none).
		if (articlesOf(language.dictionary.meaningShape).length > 0) {
			void this.plugin.dictionaryReady(language).then(() => {
				if (this.list === list) list.drawn.forEach((_, index) => this.showArticle(list, index));
			});
		}
	}

	private showCount(list: WordList): void {
		list.count.setText(TEXTS.vocabularyCount(list.rows.length, changedCount(list.rows, list.first)));
	}

	// A click on 1, 2, 3 or Known (spec §5): saved as on the Word card, but with no Sentence: a Word
	// without one stays so. The plugin then tells this page too (statusesChanged), and the row follows.
	private pickStatus(rowEl: HTMLElement, picked: string | undefined): void {
		const row = this.list?.rows[this.list.drawn.indexOf(rowEl)];
		const status = ROW_STATUSES.find((one) => one === picked);
		if (this.list && row && status) this.plugin.setStatus(row.word, status, this.list.language);
	}

	private bringUpToDate(list: WordList): void {
		const languages = this.languages();
		const chosen = this.chosenWords(languages);
		// Its last Word is gone, or a language you chose earlier has Words again.
		if (chosen?.code !== list.language.code) {
			this.newList();
			return;
		}
		this.drawControls(languages, chosen);
		const entries = new Map(chosen.entries.map((entry) => [entry.word, entry]));
		list.rows.forEach((before, index) => {
			const now = rowNow(before, entries.get(before.word));
			list.rows[index] = now;
			const sameText = sameRowText(before, now);
			if (sameText && before.status === now.status) return;
			const old = list.drawn[index];
			if (old === undefined) return; // not drawn yet: it will be, as it is now
			if (sameText) {
				this.showStatus(list, index);
				return;
			}
			const fresh = this.drawRow(list, index);
			for (const revealed of [MEANINGS_REVEALED, ARTICLE_REVEALED]) fresh.toggleClass(revealed, old.hasClass(revealed));
			old.replaceWith(fresh);
		});
		this.showCount(list);
	}

	// The next 200 rows.
	private drawMore(): void {
		const list = this.list;
		if (list === null) return;
		const end = Math.min(list.rows.length, list.drawn.length + ROWS_AT_A_TIME);
		for (let index = list.drawn.length; index < end; index++) this.drawRow(list, index);
	}

	private drawMoreIfNear(): void {
		// The other parts of the page scroll in the same place.
		if (this.list === null || this.list.drawn.length === this.list.rows.length || !this.body.isShown()) return;
		const { scrollTop, clientHeight, scrollHeight } = this.scroller;
		if (scrollHeight - scrollTop - clientHeight < NEAR_THE_END_PX) this.drawMore();
	}

	// One row, at the end of the list; it becomes the list's drawn[index]. Two lines (layout B, spec §3.2):
	// the article, the Word, 🔊 and the Meanings; then the whole Sentence. The Status buttons on the right.
	private drawRow(list: WordList, index: number): HTMLElement {
		const rowEl = list.el.createDiv({ cls: "ob-reader-vocabulary-row" });
		list.drawn[index] = rowEl;
		const row = list.rows[index];
		if (row === undefined) return rowEl; // never: the callers stay inside the list
		const { word, meanings, sentence } = row;
		const { code, nounsHaveCapital } = list.language;

		const text = rowEl.createDiv({ cls: "ob-reader-vocabulary-text" });
		const line = text.createDiv({ cls: "ob-reader-vocabulary-line" });
		const name = line.createSpan({ cls: "ob-reader-vocabulary-name" });
		name.createSpan({ cls: "ob-reader-vocabulary-article" });
		name.createSpan({ cls: "ob-reader-vocabulary-word", text: shownWord(word, meanings, nounsHaveCapital) });
		// The voice gets the Word as it's written in its Sentence ("Monat"), like on the Word card.
		this.speakButtons.add(name, wordSpeech(clickedRow(row, list.language), code), TEXTS.readWordAloud);
		if (meanings.length > 0) {
			line.createSpan({ cls: "ob-reader-vocabulary-meanings", text: meanings.join(" · ") });
		}
		if (sentence !== "") text.createDiv({ cls: "ob-reader-vocabulary-sentence", text: sentence });

		const statuses = rowEl.createDiv({ cls: "ob-reader-vocabulary-row-statuses" });
		statuses.createSpan({ cls: "ob-reader-vocabulary-row-mark" });
		for (const status of ROW_STATUSES) {
			const button = statuses.createEl("button", {
				cls: "ob-reader-status-button ob-reader-vocabulary-row-status",
				text: TEXTS.vocabularyStatusButtons[status],
				attr: { "data-status": status },
			});
			if (status !== "known") setTooltip(button, TEXTS.statusNames[status], { delay: TOOLTIP_DELAY_MS });
		}
		this.showArticle(list, index);
		this.showStatus(list, index);
		this.showOnCard(list, index);
		return rowEl;
	}

	// The article, from the Dictionary; nothing while it isn't read yet. (The empty element takes no room.)
	private showArticle(list: WordList, index: number): void {
		const row = list.rows[index];
		if (row === undefined) return;
		const entry = this.plugin.lookUp(row.word, list.language);
		const article = articleOf(row.meanings, entry, list.language.dictionary.meaningShape);
		list.drawn[index]?.querySelector(".ob-reader-vocabulary-article")?.setText(article);
	}

	// The row's Status now: its button lit, "New" or "Ignored" in grey (they have no button here), and the
	// row pale when it isn't the Status it had when the list was made.
	// A New Word's buttons don't work: its row is only a picture, and a click would save the Word again
	// without its Meanings and Sentences. Undo brings back all of it.
	private showStatus(list: WordList, index: number): void {
		const rowEl = list.drawn[index];
		const status = list.rows[index]?.status;
		if (rowEl === undefined || status === undefined) return;
		rowEl.toggleClass("is-changed", status !== list.first[index]);
		const mark = status === "new" || status === "ignored" ? TEXTS.statusNames[status] : "";
		rowEl.querySelector(".ob-reader-vocabulary-row-mark")?.setText(mark);
		rowEl.querySelectorAll<HTMLButtonElement>(".ob-reader-vocabulary-row-status").forEach((button) => {
			const isCurrent = button.dataset.status === status;
			button.toggleClass("is-current", isCurrent);
			button.setAttr("aria-pressed", String(isCurrent));
			button.disabled = status === "new";
		});
	}

	private message(title: string): HTMLElement {
		const el = this.body.createDiv({ cls: "ob-reader-shelf-no-match" });
		el.createDiv({ cls: "ob-reader-shelf-empty-title", text: title });
		return el;
	}

	private drawNoMatch(): void {
		const el = this.message(TEXTS.vocabularyNoMatch);
		if (this.search.trim() === "") return; // nothing to clear: no Word has these Statuses
		el.createEl("button", { text: TEXTS.vocabularyClearSearch }).addEventListener("click", () => {
			this.search = "";
			this.searchBox.value = "";
			this.newList();
		});
	}
}
