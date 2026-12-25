// The Vocabulary part of the Ob Reader page (生词本, stage 5 step 2, spec §3–§5): your saved Words of one
// language, for going through your Learning Words.
//
//   [Search…] [Deutsch ▾] [Status: Learning ▾] [Longest without a Status change ▾]  [👁]
//   108 Words
//   ─────────────────────────────────────────────
//   monat   n. month (division of a year)
//   Seit einem Monat wohne ich in Berlin.
//   ─────────────────────────────────────────────
//
// The row of controls (under the page's top bar) is drawn ONCE, so typing in the search box never
// loses its place. The list under it is drawn from word-list.ts's rows. What you choose is saved in
// data.json ("vocabularyPage"); the search isn't.
//
// IMPORTANT: the list keeps still while you read it (spec §5). There are two different things:
// - newList(): a new list, from the top. Only when you ask for one: another language, Status or order,
//   the search, or coming to this part from another part (startVisit).
// - bringUpToDate(): the same Words in the same order; only a row whose Meanings or Sentence changed is
//   drawn again, in its place. That's what draw() does, because the page calls draw() often: when the
//   Reading log or a File record changes, and each time you come back to its tab.
//
// 200 rows are drawn at first, and 200 more whenever you come near the end ("All" can be thousands).
//
// 👁 hides the Meanings: only a CSS class on the list, so nothing moves. A grey bar covers each row's
// Meanings; a click on it shows that row's, until 👁 is clicked again or the list is new.

import { setIcon, setTooltip } from "obsidian";
import type ObReaderPlugin from "../main";
import type { VocabularyEntry } from "../words/vocabulary";
import { countStatuses } from "../stats/stats-words";
import { TOOLTIP_DELAY_MS } from "../views/tooltips";
import { StatusBox } from "./status-box";
import { type VocabularyPageSettings, WORD_ORDERS, type WordOrder, type WordRow, sameRow, wordRow, wordRows } from "./word-list";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";

const ROWS_AT_A_TIME = 200;
// More rows are drawn when less than this is left under what you see.
const NEAR_THE_END_PX = 2000;

// One language's Words: its code, its own name ("Deutsch"), and every saved Word in the file's order.
interface LanguageWords {
	code: string;
	name: string;
	entries: VocabularyEntry[];
}

export class VocabularyPart {
	private search = "";
	private readonly searchBox: HTMLInputElement;
	private readonly languageSelect: HTMLSelectElement;
	private readonly statusBox: StatusBox;
	private readonly eyeButton: HTMLElement;

	// The list now: whose Words, its rows in order, and the elements of the rows drawn so far (the
	// first ones). null: the next draw() makes a new list.
	private list: { language: string; rows: WordRow[]; drawn: HTMLElement[]; el: HTMLElement } | null = null;

	// "row": the row under the top bar; "body": the list's place; "scroller": the page, which scrolls.
	constructor(
		private readonly plugin: ObReaderPlugin,
		private readonly row: HTMLElement,
		private readonly body: HTMLElement,
		private readonly scroller: HTMLElement,
	) {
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
			this.list?.drawn.forEach((rowEl) => rowEl.removeClass("is-revealed"));
			this.drawEye();
		});
		this.drawEye();

		body.addEventListener("click", (event) => {
			const target = event.target as HTMLElement;
			if (this.settings.showMeanings || target.closest(".ob-reader-vocabulary-meanings") === null) return;
			target.closest(".ob-reader-vocabulary-row")?.addClass("is-revealed");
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
	}

	// The page draws its part again (often: see the top of this file).
	draw(): void {
		if (this.list === null) this.newList();
		else this.bringUpToDate(this.list);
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
		this.statusBox.refresh();
	}

	private drawEye(): void {
		const shown = this.settings.showMeanings;
		this.body.toggleClass("is-hiding-meanings", !shown);
		setIcon(this.eyeButton, shown ? ICONS.meaningsShown : ICONS.meaningsHidden);
		setTooltip(this.eyeButton, shown ? TEXTS.hideMeanings : TEXTS.showMeanings, { delay: TOOLTIP_DELAY_MS });
	}

	// --- The list ---

	private newList(): void {
		const languages = this.languages();
		const chosen = this.chosenWords(languages);
		this.list = null;
		this.body.empty();
		this.row.toggleClass("is-empty-vocabulary", chosen === undefined);
		if (chosen === undefined) {
			const empty = this.message(TEXTS.vocabularyEmpty);
			empty.createDiv({ text: TEXTS.vocabularyEmptyTip });
			return;
		}
		this.drawControls(languages, chosen);

		const { statuses, order } = this.settings;
		const rows = wordRows(chosen.entries, { language: chosen.code, statuses, order, search: this.search });
		this.body.createDiv({ cls: "ob-reader-shelf-count", text: TEXTS.vocabularyCount(rows.length) });
		const el = this.body.createDiv({ cls: "ob-reader-vocabulary-list" });
		this.list = { language: chosen.code, rows, drawn: [], el };
		if (statuses.length === 0) this.message(TEXTS.vocabularyNoStatus);
		else if (rows.length === 0) this.drawNoMatch();
		this.drawMore();
		this.scroller.scrollTop = 0;
	}

	private bringUpToDate(list: NonNullable<typeof this.list>): void {
		const languages = this.languages();
		const chosen = this.chosenWords(languages);
		// Its last Word is gone, or a language you chose earlier has Words again.
		if (chosen?.code !== list.language) {
			this.newList();
			return;
		}
		this.drawControls(languages, chosen);
		const entries = new Map(chosen.entries.map((entry) => [entry.word, entry]));
		list.rows.forEach((before, index) => {
			const entry = entries.get(before.word);
			if (entry === undefined) return; // it's New now: the row stays as it was (spec §5)
			const now = wordRow(entry);
			if (sameRow(before, now)) return;
			list.rows[index] = now;
			const old = list.drawn[index];
			if (old === undefined) return; // not drawn yet: it will be, with its new Meanings
			const fresh = this.drawRow(list.el, now);
			fresh.toggleClass("is-revealed", old.hasClass("is-revealed"));
			old.replaceWith(fresh);
			list.drawn[index] = fresh;
		});
	}

	// The next 200 rows.
	private drawMore(): void {
		const list = this.list;
		if (list === null) return;
		const next = list.rows.slice(list.drawn.length, list.drawn.length + ROWS_AT_A_TIME);
		for (const row of next) list.drawn.push(this.drawRow(list.el, row));
	}

	private drawMoreIfNear(): void {
		// The other parts of the page scroll in the same place.
		if (this.list === null || this.list.drawn.length === this.list.rows.length || !this.body.isShown()) return;
		const { scrollTop, clientHeight, scrollHeight } = this.scroller;
		if (scrollHeight - scrollTop - clientHeight < NEAR_THE_END_PX) this.drawMore();
	}

	// Two lines (layout B, spec §3.2): the Word and its Meanings, then the whole Sentence.
	private drawRow(parent: HTMLElement, row: WordRow): HTMLElement {
		const rowEl = parent.createDiv({ cls: "ob-reader-vocabulary-row" });
		const line = rowEl.createDiv({ cls: "ob-reader-vocabulary-line" });
		line.createSpan({ cls: "ob-reader-vocabulary-word", text: row.word });
		if (row.meanings !== "") line.createSpan({ cls: "ob-reader-vocabulary-meanings", text: row.meanings });
		if (row.sentence !== "") rowEl.createDiv({ cls: "ob-reader-vocabulary-sentence", text: row.sentence });
		return rowEl;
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
