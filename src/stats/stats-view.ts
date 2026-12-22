// The Statistics part of the Ob Reader page (统计, stage 11.5). Step 5 (spec §7): the number row.
// Step 8 (spec §9.1, §9.2): the period picker in the row under the page's bar (a drop-down Day |
// Week | Month | Year | All time | Custom, then ‹ [from] [to] ›; the unit is remembered in data.json,
// settings.stats, with Custom's two days), the number row following the period, the insights
// (Best day, Peak hours, Idle books), and the comparison and By language, each in a light grey card. The rules are in stats-numbers.ts, stats-periods.ts and
// stats-time.ts (no Obsidian, tested).
// Step 9 (spec §9.2): the time bars (per day up to 62 days, else per week; split into Learning /
// Reading / Listening) under the insights, and the heatmap of a calendar Month or Year at the bottom (a
// click on a day lists its books; a click on a book opens it, as a click on its Shelf card). Both
// are Ob Reader's own SVG; their sizes come from stats-chart.ts (no Obsidian, tested). The three
// kinds' colours are CSS variables (--ob-reader-learning, -reading, -listening) from the theme's
// own colours, used by the bars, By language and the day lists alike.
// Step 9, the human's wish: no tables. The bars' drop-downs choose Time / Words read / Pages read,
// one kind, one language; By language and the comparison are long bars (hbars); the time ledger
// (Today … All time) is gone: the period picker and the number row answer it. Pointing at a heatmap
// day lists its books.
//
// It reads the Reading log and the Shelf each time it's drawn (nothing saved ahead). shelf-view.ts
// draws it when the part is shown, when you come back to the page's tab, and about a second after
// something changes (plugin.shelfChanged(): a new Reading log row, a book imported or removed).
// The sessions going on now count too, as on the Shelf's cards.

import { DropdownComponent, type TFile, setIcon, setTooltip } from "obsidian";
import type ObReaderPlugin from "../main";
import type { FileRecord } from "../records/file-records";
import type { ReadRow } from "../records/reading-log";
import { BOOK_FILE_EXTENSIONS } from "../views/plain-view";
import { fileType } from "../shelf/shelf-list";
import { readingState } from "../shelf/shelf";
import { todayString } from "../words/vocabulary";
import { TOOLTIP_DELAY_MS } from "../views/tooltips";
import { TEXTS } from "../texts";
import { STATS_TILES, type StatsNumbers, type StatsTile, statsNumbers, timeParts } from "./stats-numbers";
import {
	type DayRange,
	weekdayOf,
	type PeriodUnit,
	UNITS,
	canStepLater,
	customRange,
	isDay,
	periodAround,
	stepPeriod,
	unitFrom,
} from "./stats-periods";
import { TIME_KINDS, bestDay, byLanguage, comparison, idleBooks, languageKey, peakHour, rowsIn } from "./stats-time";
import {
	BAR_KINDS,
	BAR_SHOWS,
	BAR_SLOT,
	BAR_WIDTH,
	CHART_HEIGHT,
	HEAT_UNITS,
	SHADES,
	type Bar,
	type BarChoice,
	type BarStep,
	type PiecePart,
	barChoiceFrom,
	barPieces,
	barShapes,
	barTotal,
	dayBooks,
	heatColumns,
	heatDays,
	heatPlace,
	heatUnitFrom,
	labelled,
	scaleTop,
	slotCount,
	timeBars,
} from "./stats-chart";

export class StatsPart {
	private unitBox: DropdownComponent;
	private earlier: HTMLButtonElement;
	private later: HTMLButtonElement;
	private fromBox: HTMLInputElement;
	private toBox: HTMLInputElement;
	// The range shown. Day … Year: set when the part is made and when you change it, so the page
	// opens on the current period. Custom: the saved two days.
	private range: DayRange;
	// The heatmap's day clicked (its books listed under it); null = none. Not saved.
	private heatDay: string | null = null;

	// "open": opens a book as a click on its Shelf card does (shelf-view.ts openBook).
	constructor(
		private readonly plugin: ObReaderPlugin,
		row: HTMLElement,
		private readonly body: HTMLElement,
		private readonly open: (file: TFile, event: MouseEvent) => void,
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

		// The summary (the human's changes in step 9: small, as lines, not tiles; even across the
		// card): one light card, a grid of 6 equal columns: the six numbers on the first line, the
		// three insights on the second, each over 2 columns, all starting at their column's left; a
		// narrow tab has 3 columns.
		const summary = this.body.createDiv({ cls: "ob-reader-stats-card ob-reader-stats-summary" });
		const tiles = summary.createDiv({ cls: "ob-reader-stats-line" });
		for (const tile of STATS_TILES) {
			this.tile(tiles, TEXTS.statsLabels[tile], valueOf(tile, numbers), TEXTS.statsHints[tile]);
		}
		if (numbers.empty) {
			this.body.createDiv({ cls: "ob-reader-stats-empty", text: TEXTS.statsEmpty });
			return;
		}

		// The insights: the value, and its time after it in grey.
		const insights = summary.createDiv({ cls: "ob-reader-stats-line is-insights" });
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

		// The bars, for the period, with their drop-downs; the heatmap right under them (the human's
		// wish): the calendar Month or Year around the period's last day.
		this.drawBars(rows, range, periodName);
		this.drawHeatmap(rows, today);

		// By language and the comparison, side by side (one under the other when narrow).
		const pair = this.body.createDiv({ cls: "ob-reader-stats-pair" });
		this.drawByLanguage(pair, periodRows, periodName);
		this.drawComparison(pair, rows, today);

	}

	// By language (B): one long bar per language, its length the time (the longest = the whole
	// track), split into the three kinds; the time, Words read and Pages read written after it.
	private drawByLanguage(parent: HTMLElement, periodRows: readonly ReadRow[], periodName: string): void {
		const card = this.card(parent, `${TEXTS.statsByLanguage} · ${periodName}`, TEXTS.statsWordsHint);
		const languages = byLanguage(periodRows);
		if (languages.length === 0) {
			card.createDiv({ cls: "ob-reader-stats-empty", text: TEXTS.statsPeriodEmpty });
			return;
		}
		const longest = Math.max(...languages.map((line) => line.time.total));
		const list = card.createDiv({ cls: "ob-reader-stats-hbars" });
		for (const line of languages) {
			const words =
				line.words === null && (line.wordsEstimated ?? 0) === 0
					? null
					: TEXTS.statsWords(
							line.words === null ? null : count(line.words),
							line.wordsEstimated === null || line.wordsEstimated === 0 ? null : count(line.wordsEstimated),
						);
			const { track } = this.hbar(
				list,
				line.name || TEXTS.statsNoLanguage,
				TIME_KINDS.map((kind) => ({ cls: `ob-reader-stats-${kind}`, value: line.time[kind] })),
				longest,
				TEXTS.statsLanguageLine(time(line.time.total), words, line.pages === 0 ? null : line.pages),
			);
			setTooltip(track, kindLines(line.time).join("\n"), { delay: TOOLTIP_DELAY_MS });
		}
	}

	// Compared with before (C): this week over last week, this month over last month, each a pair of
	// long bars (the longer of the two = the whole track), the change in its own column at the right.
	private drawComparison(parent: HTMLElement, rows: readonly ReadRow[], today: string): void {
		const card = this.card(parent, TEXTS.statsComparison, TEXTS.statsCompareHint);
		const compared = comparison(rows, today);
		// One list, so all four bars start at the same place; a small heading over each pair (Week,
		// Month) and a thin line between them (the human's wish: two parts, clearer).
		// The change has its own column at the right edge (the human's wish), so it never moves.
		const list = card.createDiv({ cls: "ob-reader-stats-hbars has-change" });
		for (const which of ["week", "month"] as const) {
			const change = compared[which];
			const longest = Math.max(change.now, change.before);
			const [nowName = "", beforeName = ""] = TEXTS.statsCompareNames[which];
			list.createDiv({ cls: "ob-reader-stats-subheading", text: TEXTS.statsUnits[which] });
			this.hbar(list, nowName, [{ cls: "ob-reader-stats-now", value: change.now }], longest, time(change.now));
			const mark = list.createDiv({ cls: "ob-reader-stats-change", text: changeText(change.percent) });
			if (change.percent !== null && change.percent !== 0) mark.addClass(change.percent > 0 ? "ob-reader-stats-up" : "ob-reader-stats-down");
			this.hbar(list, beforeName, [{ cls: "ob-reader-stats-before", value: change.before }], longest, time(change.before));
			list.createDiv({ cls: "ob-reader-stats-change" }); // nothing after last week's
		}
	}

	// One long bar in an hbars list: the name, the track with its coloured pieces (as parts of
	// "longest"), the value text. Returns the track (for a hover text) and the value.
	private hbar(
		list: HTMLElement,
		name: string,
		pieces: { cls: string; value: number }[],
		longest: number,
		value: string,
	): { track: HTMLElement; value: HTMLElement } {
		list.createDiv({ cls: "ob-reader-stats-hbar-name", text: name });
		const track = list.createDiv({ cls: "ob-reader-stats-hbar-track" });
		for (const piece of pieces) {
			if (piece.value <= 0 || longest <= 0) continue;
			const el = track.createDiv({ cls: `ob-reader-stats-hbar-piece ${piece.cls}` });
			el.style.width = `${(piece.value / longest) * 100}%`;
		}
		return { track, value: list.createDiv({ cls: "ob-reader-stats-hbar-value", text: value }) };
	}

	// --- The time bars (step 9) ---

	// The bars (A): what they show is chosen in the drop-downs on the right of the heading (Show,
	// Kind for Time, Language when there's more than one), remembered in data.json.
	private drawBars(rows: readonly ReadRow[], range: DayRange, periodName: string): void {
		const languages = byLanguage(rows); // every language you've read, so a choice stays there
		const shown = this.barChoice(rows);
		const language = shown.language;
		const { step, bars } = timeBars(rows, range, language);
		const card = this.card(this.body, `${TEXTS.statsBarHeading(shown.show, step)} · ${periodName}`);
		const heading = card.querySelector<HTMLElement>(".ob-reader-stats-heading") ?? card;
		const controls = heading.createDiv({ cls: "ob-reader-stats-heading-end" });
		const choose = (change: Partial<BarChoice>) => {
			this.plugin.settings.stats.bars = barChoiceFrom({ ...shown, ...change });
			this.draw();
			void this.plugin.saveSettings();
		};
		const showBox = new DropdownComponent(controls);
		for (const show of BAR_SHOWS) showBox.addOption(show, TEXTS.statsBarShows[show]);
		showBox.setValue(shown.show).onChange((value) => choose({ show: value as BarChoice["show"] }));
		if (shown.show === "time") {
			const kindBox = new DropdownComponent(controls);
			for (const kind of BAR_KINDS) kindBox.addOption(kind, kind === "all" ? TEXTS.statsAllKinds : TEXTS.statsKinds[kind]);
			kindBox.setValue(shown.kind).onChange((value) => choose({ kind: value as BarChoice["kind"] }));
		}
		if (languages.length > 1) {
			const languageBox = new DropdownComponent(controls);
			languageBox.addOption("", TEXTS.statsAllLanguages);
			for (const line of languages) languageBox.addOption(line.code, line.name || TEXTS.statsNoLanguage);
			languageBox.setValue(language).onChange((value) => choose({ language: value }));
		}
		if (bars.length === 0) return;
		const top = scaleTop(Math.max(...bars.map((bar) => barTotal(bar, shown))), shown.show);
		const amount = (value: number) => (shown.show === "time" ? time(value) : count(value));
		const chart = card.createDiv({ cls: "ob-reader-stats-chart" });
		// The grey amounts on the left: the top and the middle line.
		const axis = chart.createDiv({ cls: "ob-reader-stats-axis" });
		axis.createDiv({ text: amount(top) });
		axis.createDiv({ text: amount(top / 2) });
		axis.createDiv({ text: "0" });
		const slots = slotCount(bars);
		const width = slots * BAR_SLOT;
		// The plot: the SVG stretched to the card's width, and the hover box over it (as in the
		// Bookshelf plugin, the human's wish in step 9: the numbers show in the chart, at the bar).
		const plot = chart.createDiv({ cls: "ob-reader-stats-plot" });
		const svg = plot.createSvg("svg", {
			cls: "ob-reader-stats-bars",
			attr: { viewBox: `0 0 ${width} ${CHART_HEIGHT}`, preserveAspectRatio: "none" },
		});
		for (const y of [0, CHART_HEIGHT / 2, CHART_HEIGHT]) {
			svg.createSvg("line", {
				cls: "ob-reader-stats-grid",
				attr: { x1: 0, x2: width, y1: y, y2: y, "vector-effect": "non-scaling-stroke" },
			});
		}
		const hover = plot.createDiv({ cls: "ob-reader-stats-hover is-hidden" });
		const shapes = barShapes(bars, shown, top);
		shapes.forEach((shape, i) => {
			const bar = bars[i];
			if (!bar) return;
			for (const piece of shape.pieces) {
				svg.createSvg("rect", {
					cls: `ob-reader-stats-${piece.part}`,
					attr: { x: shape.x, y: piece.y, width: BAR_WIDTH, height: piece.height },
				});
			}
			// The whole slot points, so a short bar is easy to point at.
			const hit = svg.createSvg("rect", {
				cls: "ob-reader-stats-hit",
				attr: { x: shape.x - (BAR_SLOT - BAR_WIDTH) / 2, y: 0, width: BAR_SLOT, height: CHART_HEIGHT },
			});
			const centre = ((shape.x + BAR_WIDTH / 2) / width) * 100; // % of the plot's width
			const barTop = Math.min(CHART_HEIGHT, ...shape.pieces.map((piece) => piece.y));
			hit.addEventListener("mouseenter", () => this.showHover(hover, bar, step, shown, centre, (barTop / CHART_HEIGHT) * 100));
			hit.addEventListener("mouseleave", () => hover.addClass("is-hidden"));
		});
		// The days under the bars, each under its bar (only some when there are many: about 8).
		const days = chart.createDiv({ cls: "ob-reader-stats-days" });
		shapes.forEach((shape, i) => {
			const bar = bars[i];
			if (!bar || !labelled(i, bars.length)) return;
			const label = days.createSpan({ text: TEXTS.statsShortDay(bar.from) });
			label.style.left = `${((shape.x + BAR_WIDTH / 2) / width) * 100}%`;
		});
		this.legend(card, shown);
	}

	// The hover box over a bar: the day (or week) in bold, then each piece with its colour and amount,
	// then Total when there's more than one. Left/top: the bar's top centre, in % of the plot.
	private showHover(hover: HTMLElement, bar: Bar, step: BarStep, choice: BarChoice, left: number, top: number): void {
		hover.empty();
		const when = step === "day" ? TEXTS.fullDay(bar.from) : TEXTS.statsPeriodName("custom", bar.from, bar.to);
		hover.createDiv({ cls: "ob-reader-stats-hover-when", text: when });
		const amount = (value: number) => (choice.show === "time" ? time(value) : count(value));
		const pieces = barPieces(bar, choice).filter((piece) => piece.value > 0);
		if (pieces.length === 0) hover.createDiv({ text: TEXTS.statsNothing });
		for (const piece of pieces) {
			const line = hover.createDiv({ cls: "ob-reader-stats-hover-line" });
			line.createSpan({ cls: `ob-reader-stats-swatch ob-reader-stats-${piece.part}` });
			line.appendText(TEXTS.statsTipLine(partName(piece.part), amount(piece.value)));
		}
		if (pieces.length > 1) {
			hover.createDiv({ cls: "ob-reader-stats-hover-total", text: TEXTS.statsTipLine(TEXTS.statsKinds.total, amount(barTotal(bar, choice))) });
		}
		hover.style.left = `${left}%`;
		hover.style.top = `${top}%`;
		// Near an edge the box turns inward, so it stays inside the card.
		hover.toggleClass("is-left-edge", left < 15);
		hover.toggleClass("is-right-edge", left > 85);
		hover.removeClass("is-hidden");
	}

	// The legend under the bars, on the right: the pieces the bars can have (none for Pages read).
	private legend(card: HTMLElement, choice: BarChoice): void {
		const parts: PiecePart[] =
			choice.show === "words"
				? ["words", "estimated"]
				: choice.show === "pages"
					? []
					: TIME_KINDS.filter((kind) => choice.kind === "all" || choice.kind === kind);
		if (parts.length === 0) return;
		const legend = card.createDiv({ cls: "ob-reader-stats-legend" });
		for (const part of parts) {
			const item = legend.createSpan({ cls: "ob-reader-stats-legend-item" });
			item.createSpan({ cls: `ob-reader-stats-swatch ob-reader-stats-${part}` });
			item.appendText(partName(part));
			const hint = part === "words" || part === "estimated" || part === "pages" ? TEXTS.statsWordsHint : TEXTS.statsKindHints[part];
			setTooltip(item, hint, { delay: TOOLTIP_DELAY_MS });
		}
	}

	// --- The heatmap (step 9) ---

	// The bars' drop-downs as chosen; a language you no longer have rows in counts as all languages.
	private barChoice(rows: readonly ReadRow[]): BarChoice {
		const choice = this.plugin.settings.stats.bars;
		const known = rows.some((row) => languageKey(row) === choice.language);
		return { ...choice, language: known ? choice.language : "" };
	}

	// The heatmap: a fixed calendar Month or Year (its own drop-down, remembered), the one around the
	// period picker's last day (All time: today's). It shows what the bars show (their drop-downs).
	// Its days in order from the 1st, as boxes in a grid filling the card's width (stats-chart.ts
	// heatPlace): a Month in 2 lines with each day's number and weekday; a Year in columns of 5
	// small squares, no names. Both take the same place. Pointing at a day: its number; a click: its books.
	private drawHeatmap(rows: readonly ReadRow[], today: string): void {
		const unit = this.plugin.settings.stats.heat;
		const range = periodAround(unit, this.range.to);
		const from = range.from ?? range.to;
		const card = this.card(this.body, `${TEXTS.statsHeatmap} · ${TEXTS.statsPeriodName(unit, from, range.to)}`, TEXTS.statsHeatmapHint);
		const heading = card.querySelector<HTMLElement>(".ob-reader-stats-heading") ?? card;
		const unitBox = new DropdownComponent(heading.createDiv({ cls: "ob-reader-stats-heading-end" }));
		for (const heat of HEAT_UNITS) unitBox.addOption(heat, TEXTS.statsHeatUnits[heat]);
		unitBox.setValue(unit);
		unitBox.onChange((value) => {
			this.plugin.settings.stats.heat = heatUnitFrom(value);
			this.draw();
			void this.plugin.saveSettings();
		});
		const choice = this.barChoice(rows);
		const amount = (value: number) => (choice.show === "time" ? time(value) : count(value));
		const what = choice.show === "time" && choice.kind !== "all" ? TEXTS.statsKinds[choice.kind] : TEXTS.statsBarShows[choice.show];
		const { days, top } = heatDays(rows, range, today, choice);
		const year = unit === "year";
		const grid = card.createDiv({ cls: "ob-reader-stats-heat-box" }).createDiv({ cls: ["ob-reader-stats-heat", year ? "is-year" : "is-month"] });
		// Both fill the card's width and take the same place; a Year's boxes are squares (the human's
		// wishes; styles.css).
		grid.setCssProps({ "grid-template-columns": `repeat(${heatColumns(unit, days.length)}, minmax(0, 1fr))` });
		days.forEach((day, i) => {
			const place = heatPlace(unit, i, days.length);
			const cell = grid.createDiv({ cls: ["ob-reader-stats-heat-cell", `ob-reader-stats-shade-${day.shade}`] });
			cell.setCssProps({ "grid-row": String(place.line + 1), "grid-column": String(place.column + 1) });
			if (!year) {
				cell.createDiv({ cls: "ob-reader-stats-heat-number", text: String(Number(day.day.slice(8))) });
				cell.createDiv({ cls: "ob-reader-stats-heat-weekday", text: TEXTS.statsWeekdays[weekdayOf(day.day)] ?? "" });
			}
			if (day.future) {
				cell.addClass("is-future");
				return;
			}
			cell.setAttribute("data-day", day.day);
			if (day.day === this.heatDay) cell.addClass("is-chosen");
			// Short (the human's wish): the day, and the one number the bars show.
			const value = day.value === 0 ? TEXTS.statsNothing : TEXTS.statsTipLine(what, amount(day.value));
			setTooltip(cell, `${TEXTS.fullDay(day.day)}\n${value}`, { delay: TOOLTIP_DELAY_MS });
		});
		grid.addEventListener("click", (event) => {
			const day = (event.target as Element | null)?.closest("[data-day]")?.getAttribute("data-day") ?? null;
			if (day === null) return;
			this.heatDay = day === this.heatDay ? null : day; // the same day again: the list closes
			this.draw();
		});
		this.heatLegend(card, top, amount);
		if (this.heatDay !== null && this.heatDay >= from && this.heatDay <= range.to) this.drawDayBooks(card, rows, this.heatDay);
	}

	// Less □ □ □ □ □ More, each square with its range on hover ("15 min–30 min").
	private heatLegend(card: HTMLElement, top: number, amount: (value: number) => string): void {
		const legend = card.createDiv({ cls: "ob-reader-stats-heat-legend" });
		legend.createSpan({ text: TEXTS.statsLess });
		for (let shade = 0; shade <= SHADES; shade++) {
			const square = legend.createSpan({ cls: ["ob-reader-stats-heat-square", `ob-reader-stats-shade-${shade}`] });
			const hint = shade === 0 ? TEXTS.statsNothing : `${amount((top * (shade - 1)) / SHADES)}–${amount((top * shade) / SHADES)}`;
			setTooltip(square, hint, { delay: TOOLTIP_DELAY_MS });
		}
		legend.createSpan({ text: TEXTS.statsMore });
	}

	// The clicked day's books, most time first; a click opens one (a grey card's can't).
	private drawDayBooks(card: HTMLElement, rows: readonly ReadRow[], day: string): void {
		const list = card.createDiv({ cls: "ob-reader-stats-day-list" });
		const books = dayBooks(rows, day);
		const head = list.createDiv({ cls: "ob-reader-stats-day-head" });
		const total = books.reduce((sum, book) => sum + book.time.total, 0);
		head.createSpan({ text: books.length === 0 ? TEXTS.fullDay(day) : `${TEXTS.fullDay(day)} · ${time(total)}` });
		const close = head.createEl("button", { cls: "clickable-icon ob-reader-stats-day-close" });
		setIcon(close, "x");
		setTooltip(close, TEXTS.statsCloseDay, { delay: TOOLTIP_DELAY_MS });
		close.addEventListener("click", () => {
			this.heatDay = null;
			this.draw();
		});
		if (books.length === 0) {
			list.createDiv({ cls: "ob-reader-stats-empty", text: TEXTS.statsDayEmpty });
			return;
		}
		for (const book of books) {
			const line = list.createDiv({ cls: "ob-reader-stats-day-book" });
			const file = this.plugin.app.vault.getFileByPath(book.file);
			const name = line.createSpan({ cls: "ob-reader-stats-day-name", text: this.plugin.shownNameOf(book.file) });
			if (file === null) {
				line.addClass("is-away");
				setTooltip(name, TEXTS.notInThisVault, { delay: TOOLTIP_DELAY_MS });
			} else {
				name.addClass("is-link");
				setTooltip(name, book.file, { delay: TOOLTIP_DELAY_MS });
				name.addEventListener("click", (event) => this.open(file, event));
			}
			const kinds = line.createSpan({ cls: "ob-reader-stats-day-kinds" });
			for (const kind of TIME_KINDS) {
				if (book.time[kind] <= 0) continue;
				const piece = kinds.createSpan({ cls: "ob-reader-stats-day-kind" });
				piece.createSpan({ cls: `ob-reader-stats-swatch ob-reader-stats-${kind}` });
				piece.appendText(time(book.time[kind]));
				setTooltip(piece, TEXTS.statsKinds[kind], { delay: TOOLTIP_DELAY_MS });
			}
		}
	}

	// --- Drawing helpers ---

	// One number in a summary line: "Total time 3 h 53 min", "Best day 12 Dec 2026 (35 min)".
	private tile(parent: HTMLElement, label: string, value: string, hint: string, under?: string): void {
		const el = parent.createSpan({ cls: "ob-reader-stats-item" });
		el.createSpan({ cls: "ob-reader-stats-label", text: label });
		el.createSpan({ cls: "ob-reader-stats-value", text: value });
		if (under !== undefined) el.createSpan({ cls: "ob-reader-stats-under", text: `(${under})` });
		setTooltip(el, hint, { delay: TOOLTIP_DELAY_MS });
	}

	// A light grey card with a small grey heading.
	private card(parent: HTMLElement, heading: string, hint?: string): HTMLElement {
		const card = parent.createDiv({ cls: "ob-reader-stats-card" });
		const el = card.createDiv({ cls: "ob-reader-stats-heading", text: heading });
		if (hint !== undefined) setTooltip(el, hint, { delay: TOOLTIP_DELAY_MS });
		return card;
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

// "Learning: 30 min" lines for the kinds with time.
function kindLines(sums: { learning: number; reading: number; listening: number }): string[] {
	return TIME_KINDS.filter((kind) => sums[kind] > 0).map((kind) => TEXTS.statsTipLine(TEXTS.statsKinds[kind], time(sums[kind])));
}

// A bar piece's name: a kind, Counted / ≈ Estimated, Pages read.
function partName(part: PiecePart): string {
	if (part === "words") return TEXTS.statsCounted;
	if (part === "estimated") return TEXTS.statsEstimated;
	if (part === "pages") return TEXTS.statsBarShows.pages;
	return TEXTS.statsKinds[part];
}

function time(seconds: number): string {
	return TEXTS.statsTime(timeParts(seconds));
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
