// The Statistics part of the Ob Reader page (统计, stage 11.5). Step 5 (spec §7): the number row.
// Step 8 (spec §9.1, §9.2): the period picker in the row under the page's bar (a drop-down Day |
// Week | Month | Year | All time | Custom, then ‹ [from] [to] ›; the unit is remembered in data.json,
// settings.stats, with Custom's two days), the number row following the period, the insights
// (Best day, Peak hours, Idle books), the time ledger and the comparison side by side, and By
// language, each in a light grey card. The rules are in stats-numbers.ts, stats-periods.ts and
// stats-time.ts (no Obsidian, tested).
//
// It reads the Reading log and the Shelf each time it's drawn (nothing saved ahead). shelf-view.ts
// draws it when the part is shown, when you come back to the page's tab, and about a second after
// something changes (plugin.shelfChanged(): a new Reading log row, a book imported or removed).
// The sessions going on now count too, as on the Shelf's cards.

import { DropdownComponent, setIcon, setTooltip } from "obsidian";
import type ObReaderPlugin from "../main";
import type { FileRecord } from "../records/file-records";
import { BOOK_FILE_EXTENSIONS } from "../views/plain-view";
import { fileType } from "../shelf/shelf-list";
import { readingState } from "../shelf/shelf";
import { todayString } from "../words/vocabulary";
import { TOOLTIP_DELAY_MS } from "../views/tooltips";
import { TEXTS } from "../texts";
import { STATS_TILES, type StatsNumbers, type StatsTile, statsNumbers, timeParts } from "./stats-numbers";
import {
	type DayRange,
	type PeriodUnit,
	UNITS,
	canStepLater,
	customRange,
	isDay,
	periodAround,
	stepPeriod,
	unitFrom,
} from "./stats-periods";
import {
	type Change,
	type TimeSums,
	TIME_KINDS,
	bestDay,
	byLanguage,
	comparison,
	idleBooks,
	peakHour,
	rowsIn,
	timeLedger,
} from "./stats-time";

// The time columns: Learning, Reading, Listening, Total.
const COLUMNS = [...TIME_KINDS, "total"] as const;

export class StatsPart {
	private unitBox: DropdownComponent;
	private earlier: HTMLButtonElement;
	private later: HTMLButtonElement;
	private fromBox: HTMLInputElement;
	private toBox: HTMLInputElement;
	// The range shown. Day … Year: set when the part is made and when you change it, so the page
	// opens on the current period. Custom: the saved two days.
	private range: DayRange;

	constructor(
		private readonly plugin: ObReaderPlugin,
		row: HTMLElement,
		private readonly body: HTMLElement,
	) {
		this.range = this.startRange();
		// The picker sits on the right, near the mouse (the human's wish in step 8).
		row.createDiv({ cls: "ob-reader-part-row-space" });
		// The drop-down.
		this.unitBox = new DropdownComponent(row);
		for (const unit of UNITS) this.unitBox.addOption(unit, TEXTS.statsUnits[unit]);
		this.unitBox.setValue(this.unit);
		this.unitBox.onChange((value) => void this.chooseUnit(unitFrom(value)));
		// ‹ [from] [to] ›
		const stepper = row.createDiv({ cls: "ob-reader-stats-stepper" });
		this.earlier = stepper.createEl("button", { cls: "clickable-icon ob-reader-stats-step" });
		setIcon(this.earlier, "chevron-left");
		setTooltip(this.earlier, TEXTS.statsEarlier, { delay: TOOLTIP_DELAY_MS });
		this.earlier.addEventListener("click", () => this.step(-1));
		this.fromBox = stepper.createEl("input", { type: "date", cls: "ob-reader-stats-date" });
		setTooltip(this.fromBox, TEXTS.statsFromHint, { delay: TOOLTIP_DELAY_MS });
		this.fromBox.addEventListener("change", () => void this.picked("from"));
		this.toBox = stepper.createEl("input", { type: "date", cls: "ob-reader-stats-date" });
		setTooltip(this.toBox, TEXTS.statsToHint, { delay: TOOLTIP_DELAY_MS });
		this.toBox.addEventListener("change", () => void this.picked("to"));
		this.later = stepper.createEl("button", { cls: "clickable-icon ob-reader-stats-step" });
		setIcon(this.later, "chevron-right");
		setTooltip(this.later, TEXTS.statsLater, { delay: TOOLTIP_DELAY_MS });
		this.later.addEventListener("click", () => this.step(1));
	}

	private get unit(): PeriodUnit {
		return this.plugin.settings.stats.unit;
	}

	// The range the page opens on: Custom's saved days, else the current period.
	private startRange(): DayRange {
		const custom = this.plugin.settings.stats.custom;
		if (this.unit === "custom" && custom !== null) return custom;
		return periodAround(this.unit, todayString());
	}

	private async chooseUnit(unit: PeriodUnit): Promise<void> {
		if (unit === this.unit) return;
		const stats = this.plugin.settings.stats;
		stats.unit = unit;
		if (unit === "custom") {
			// Custom starts on the range shown (All time: this month), or the one you picked before.
			const shown = this.range.from === null ? periodAround("custom", todayString()) : this.range;
			stats.custom = stats.custom ?? customRange(shown.from ?? shown.to, shown.to);
			this.range = stats.custom;
		} else {
			this.range = periodAround(unit, todayString());
		}
		this.draw();
		await this.plugin.saveSettings();
	}

	// A date picked in a box. Day … Year: the period around it. Custom: exactly the two days.
	private async picked(which: "from" | "to"): Promise<void> {
		const box = which === "from" ? this.fromBox : this.toBox;
		const day = box.value;
		if (!isDay(day)) return this.draw(); // a box emptied: back as it was
		if (this.unit !== "custom") {
			this.range = periodAround(this.unit, day);
			return this.draw();
		}
		const other = which === "from" ? this.range.to : (this.range.from ?? day);
		const range = customRange(which === "from" ? day : other, which === "from" ? other : day);
		this.range = range;
		this.plugin.settings.stats.custom = range;
		this.draw();
		await this.plugin.saveSettings();
	}

	// ‹ = the period before, › = the one after (never past today).
	private step(by: -1 | 1): void {
		this.range = stepPeriod(this.unit, this.range, by);
		if (this.unit === "custom" && this.range.from !== null) {
			this.plugin.settings.stats.custom = { from: this.range.from, to: this.range.to };
			void this.plugin.saveSettings();
		}
		this.draw();
	}

	draw(): void {
		const today = todayString();
		// All time always runs up to today (the page may have stayed open past midnight).
		if (this.unit === "all") this.range = periodAround("all", today);
		const range = this.range;
		this.unitBox.setValue(this.unit);
		const all = range.from === null;
		for (const el of [this.earlier, this.later, this.fromBox, this.toBox]) el.toggleClass("is-hidden", all);
		this.later.disabled = !canStepLater(range, today);
		this.fromBox.value = range.from ?? "";
		this.toBox.value = range.to;
		const periodName = TEXTS.statsPeriodName(this.unit, range.from, range.to);

		const rows = this.plugin.statsRows();
		const periodRows = rowsIn(rows, range);
		const numbers = statsNumbers(rows, this.shelfPaths(), today, range);
		this.body.empty();

		// The number row.
		const tiles = this.body.createDiv({ cls: "ob-reader-stats-numbers" });
		for (const tile of STATS_TILES) {
			this.tile(tiles, TEXTS.statsLabels[tile], valueOf(tile, numbers), TEXTS.statsHints[tile]);
		}
		if (numbers.empty) {
			this.body.createDiv({ cls: "ob-reader-stats-empty", text: TEXTS.statsEmpty });
			return;
		}

		// The insights: the main value, and a small grey line under it.
		const insights = this.body.createDiv({ cls: "ob-reader-stats-numbers ob-reader-stats-insights" });
		const best = bestDay(periodRows);
		this.tile(
			insights,
			TEXTS.statsInsights.bestDay,
			best === null ? TEXTS.noNumber : TEXTS.fullDay(best.day),
			TEXTS.statsInsightHints.bestDay,
			best === null ? undefined : time(best.seconds),
		);
		const peak = peakHour(periodRows);
		this.tile(
			insights,
			TEXTS.statsInsights.peakHours,
			peak === null ? TEXTS.noNumber : `${hour(peak.hour)}–${hour(peak.hour + 1)}`,
			TEXTS.statsInsightHints.peakHours,
			peak === null ? undefined : time(peak.seconds),
		);
		const idle = idleBooks(rows, this.readingBooks(), today);
		const idleLines = idle.map((book) => TEXTS.statsIdleBook(this.plugin.shownNameOf(book.path), book.days));
		this.tile(insights, TEXTS.statsInsights.idleBooks, String(idle.length), [TEXTS.statsInsightHints.idleBooks, ...idleLines].join("\n"));

		// The time ledger and the comparison, side by side (one under the other when narrow).
		const pair = this.body.createDiv({ cls: "ob-reader-stats-pair" });
		const ledgerCard = this.card(pair, TEXTS.statsLedger);
		const ledger = this.table(ledgerCard, ["", ...COLUMNS.map((kind) => TEXTS.statsKinds[kind])]);
		this.kindHints(ledger, 1);
		for (const { row, time: sums } of timeLedger(rows, today)) {
			this.line(ledger, [TEXTS.statsLedgerRows[row], ...timeCells(sums)]);
		}
		const compareCard = this.card(pair, TEXTS.statsComparison, TEXTS.statsCompareHint);
		const compared = comparison(rows, today);
		for (const which of ["week", "month"] as const) this.compareLine(compareCard, which, compared[which]);

		// By language, for the period.
		const languageCard = this.card(this.body, `${TEXTS.statsByLanguage} · ${periodName}`);
		const languages = byLanguage(periodRows);
		if (languages.length === 0) {
			languageCard.createDiv({ cls: "ob-reader-stats-empty", text: TEXTS.statsPeriodEmpty });
			return;
		}
		const byLang = this.table(languageCard, [
			TEXTS.statsLanguage,
			...COLUMNS.map((kind) => TEXTS.statsKinds[kind]),
			TEXTS.statsWordsRead,
			TEXTS.statsPagesRead,
		]);
		this.kindHints(byLang, 1);
		const wordsHead = byLang.querySelectorAll("th")[COLUMNS.length + 1];
		if (wordsHead) setTooltip(wordsHead, TEXTS.statsWordsHint, { delay: TOOLTIP_DELAY_MS });
		for (const line of languages) {
			const words = TEXTS.statsWords(
				line.words === null ? null : count(line.words),
				line.wordsEstimated === null || line.wordsEstimated === 0 ? null : count(line.wordsEstimated),
			);
			this.line(byLang, [line.name || TEXTS.statsNoLanguage, ...timeCells(line.time), words, count(line.pages)]);
		}
	}

	// --- Drawing helpers ---

	private tile(parent: HTMLElement, label: string, value: string, hint: string, under?: string): void {
		const el = parent.createDiv({ cls: "ob-reader-stats-tile" });
		el.createDiv({ cls: "ob-reader-stats-label", text: label });
		el.createDiv({ cls: "ob-reader-stats-value", text: value });
		if (under !== undefined) el.createDiv({ cls: "ob-reader-stats-under", text: under });
		setTooltip(el, hint, { delay: TOOLTIP_DELAY_MS });
	}

	// A light grey card with a small grey heading.
	private card(parent: HTMLElement, heading: string, hint?: string): HTMLElement {
		const card = parent.createDiv({ cls: "ob-reader-stats-card" });
		const el = card.createDiv({ cls: "ob-reader-stats-heading", text: heading });
		if (hint !== undefined) setTooltip(el, hint, { delay: TOOLTIP_DELAY_MS });
		return card;
	}

	// A table with its head row; the first column names the row, the others are numbers.
	private table(parent: HTMLElement, heads: string[]): HTMLTableElement {
		const box = parent.createDiv({ cls: "ob-reader-stats-table-box" });
		const table = box.createEl("table", { cls: "ob-reader-stats-table" });
		const head = table.createTHead().insertRow();
		for (const text of heads) head.createEl("th", { text });
		return table;
	}

	// The hover texts of the Learning / Reading / Listening / Total heads, from column "first" on.
	private kindHints(table: HTMLTableElement, first: number): void {
		const heads = table.querySelectorAll("th");
		COLUMNS.forEach((kind, i) => {
			const th = heads[first + i];
			if (th) setTooltip(th, TEXTS.statsKindHints[kind], { delay: TOOLTIP_DELAY_MS });
		});
	}

	private line(table: HTMLTableElement, cells: string[]): HTMLTableRowElement {
		const body = table.tBodies[0] ?? table.createTBody();
		const row = body.insertRow();
		for (const text of cells) row.createEl("td", { text });
		return row;
	}

	// "This week 3 min · last week 19 min · ↓ 86%" (the change in green or red).
	private compareLine(card: HTMLElement, which: "week" | "month", change: Change): void {
		const line = card.createDiv({ cls: "ob-reader-stats-compare" });
		line.appendText(`${TEXTS.statsCompareLine[which](time(change.now), time(change.before))} · `);
		const percent = line.createSpan({ text: changeText(change.percent) });
		if (change.percent !== null && change.percent !== 0) {
			percent.addClass(change.percent > 0 ? "ob-reader-stats-up" : "ob-reader-stats-down");
		}
	}

	// --- Books ---

	// Every book the Shelf shows a card for, as its "23 books" line counts them: the Shelf books in
	// the vault, and (the human's choice in step 5) the grey cards, books Not in this vault. Their
	// Reading log rows are still there, under the same path.
	private shelfPaths(): string[] {
		const away = this.plugin.fileRecords
			.awayBooks()
			.map(([path]) => path)
			.filter((path) => BOOK_FILE_EXTENSIONS.includes(fileType(path)));
		return [...this.vaultBooks().map(([path]) => path), ...away];
	}

	// Idle books' candidates (spec §9.1): Shelf books in the vault in the Reading state (a grey card
	// can't be opened).
	private readingBooks(): string[] {
		return this.vaultBooks()
			.filter(([, record]) => readingState(record) === "reading")
			.map(([path]) => path);
	}

	private vaultBooks(): [string, Readonly<FileRecord>][] {
		return this.plugin.fileRecords.shelfBooks().filter(([path]) => {
			const file = this.plugin.app.vault.getFileByPath(path);
			return file !== null && BOOK_FILE_EXTENSIONS.includes(file.extension);
		});
	}
}

// --- Values ---

function time(seconds: number): string {
	return TEXTS.statsTime(timeParts(seconds));
}

// A time cell: "—" for no time, so the numbers stand out.
function timeCells(sums: TimeSums): string[] {
	return COLUMNS.map((kind) => (sums[kind] === 0 ? TEXTS.noNumber : time(sums[kind])));
}

// 12400 → "12,400" (the same in both text sets).
function count(value: number): string {
	return Math.round(value).toLocaleString("en-US");
}

// 7 → "07:00"; 24 → "24:00".
function hour(value: number): string {
	return `${String(value).padStart(2, "0")}:00`;
}

// +35 → "↑ 35%", −20 → "↓ 20%", 0 → "0%", no time before → "—".
function changeText(percent: number | null): string {
	if (percent === null) return TEXTS.noNumber;
	if (percent > 0) return `↑ ${percent}%`;
	if (percent < 0) return `↓ ${-percent}%`;
	return "0%";
}

// A tile's value as it shows: "3 h 27 min", "11", "4 days", "34 · 6 min", "12 / 30".
function valueOf(tile: StatsTile, numbers: StatsNumbers): string {
	switch (tile) {
		case "total":
			return time(numbers.totalSeconds);
		case "today":
			return time(numbers.todaySeconds);
		case "activeDays":
			return String(numbers.activeDays);
		case "streak":
			return TEXTS.statsDays(numbers.streak);
		case "sessions":
			return `${numbers.sessions} · ${time(numbers.averageSeconds)}`;
		case "read":
			return `${numbers.readBooks} / ${numbers.shelfBooks}`;
	}
}
