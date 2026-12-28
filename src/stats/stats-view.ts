// The Statistics part of the Ob Reader page (统计, stage 11.5).
// Step 5 (spec §7): the summary numbers. Step 8 (spec §9.1, §9.2): calendar periods, insights,
// By language and Compared with before. Step 9 (spec §9.2): the histogram and heatmaps.
// Step 12 (layout-spec.md, agreed 2026-12-23): the fixed Bento layout:
// - Top sub-bar: live "Right Now" pills (Today, Streak, Shelf states, Idle books) pinned on the
//   left; WeChat-Read-style period picker (Week | Month | Year | All time | Custom + ‹ range ›) on
//   the right. Always opens fresh on This week (Monday–Sunday); Day is removed (no 1-bar chart).
// - Row 1 (8 : 4, fixed height): Period Summary with a Style-2 (Crisp + 1px seam) 3-kind split bar
//   on the left; compact Compared with before dual pace gauges on the right.
// - Row 2 (12, fixed height): Style-2 Histogram (Week = Mon–Sun weekdays with Today accented;
//   Month = daily bars; Year = 12 monthly bars Jan–Dec), inline clickable legend chips (replacing
//   the All kinds drop-down), [Time | Words | Pages] switch, and [All languages ▾] drop-down.
// - Row 3 (4 : 8, fixed height): Dual synced heatmaps — 7-column Monday-first Month Calendar beside
//   the 73 × 5 square Year Grid (both following the selected period's end date and the bars' active
//   metric/language), with a reserved 1-line bottom Day-Inspector bar (max 3 book chips + "+N more"
//   popover, 0 px height shift).
// - Row 4 (3.5fr : 5fr : 3.5fr, fixed height): By language (max 5 fixed slots + in-card Show all ▸
//   overlay), ready for Step 10 (Books) and Step 11 (Words).

import { DropdownComponent, type TFile, setIcon, setTooltip } from "obsidian";
import type ObReaderPlugin from "../main";
import type { FileRecord } from "../records/file-records";
import type { ReadRow } from "../records/reading-log";
import { BOOK_FILE_EXTENSIONS } from "../views/plain-view";
import { fileType } from "../shelf/shelf-list";
import { readingState } from "../shelf/shelf";
import { STATUSES, type Status } from "../words/statuses";
import type { SavedStatus } from "../words/vocabulary";
import { todayString } from "../words/vocabulary";
import { TOOLTIP_DELAY_MS } from "../views/tooltips";
import { TEXTS } from "../texts";
import { IdleModal } from "./idle-modal";
import { type LongestStreak, statsNumbers, timeParts } from "./stats-numbers";
import {
	type DayRange,
	type PeriodUnit,
	UNITS,
	canStepLater,
	customRange,
	daysBetween,
	inRange,
	isDay,
	periodAround,
	stepPeriod,
	weekdayOf,
} from "./stats-periods";
import {
	TIME_KINDS,
	type BookLine,
	type IdleBook,
	type LanguageLine,
	type TimeKind,
	bestDay,
	booksInPeriod,
	byLanguage,
	comparison,
	idleBooks,
	languageKey,
	peakHour,
	rowsIn,
	sumTime,
} from "./stats-time";
import {
	type StatusCounts,
	type StatusPair,
	needsCountedSinceNote,
	pairCount,
	wordStats,
} from "./stats-words";
import type { VisitChoice } from "../vocabulary-page/vocabulary-part";
import { LEARNING_STATUSES } from "../vocabulary-page/word-list";
import {
	BAR_SHOWS,
	MAX_CARD_ROWS,
	MAX_DAY_BOOK_CHIPS,
	SHADES,
	YEAR_LINES,
	type Bar,
	type BarChoice,
	type BarShow,
	type BarStep,
	type DayBook,
	type HeatDay,
	type PiecePart,
	barChoiceFrom,
	barPieces,
	barTotal,
	dayBookValue,
	dayBooks,
	heatAnchor,
	heatColumns,
	heatDays,
	heatPlace,
	labelled,
	monthCalendar,
	scaleTop,
	timeBars,
} from "./stats-chart";

// What a click in the Statistics part opens: a book, as a Book card does, or (stage 5 step 5) the
// Vocabulary part with some Statuses ticked.
export interface StatsClicks {
	book: (file: TFile, event: MouseEvent) => void;
	words: (visit: VisitChoice) => void;
}

export class StatsPart {
	private pillsEl: HTMLElement;
	private unitButtons = new Map<PeriodUnit, HTMLButtonElement>();
	private earlier: HTMLButtonElement;
	private later: HTMLButtonElement;
	private rangeBtn: HTMLButtonElement;
	private jumpInput: HTMLInputElement;
	private fromBox: HTMLInputElement;
	private toBox: HTMLInputElement;

	// Current period lens. Always starts fresh on This week (layout-spec.md §1.3, §3.1).
	private currentUnit: PeriodUnit = "week";
	private range: DayRange;
	// Optional month peek ("YYYY-MM-01") inside multi-month periods (Year / All time / Custom).
	private heatMonth: string | null = null;
	// Clicked heatmap day ("YYYY-MM-DD"); null = none.
	private heatDay: string | null = null;
	private dayMoreOpen = false;
	// By language card's own metric switch and in-card "Show all" overlay state.
	private langShow: BarShow = "time";
	private showAllLanguages = false;
	private showAllBooks = false;

	constructor(
		private readonly plugin: ObReaderPlugin,
		row: HTMLElement,
		private readonly body: HTMLElement,
		private readonly open: StatsClicks,
	) {
		this.range = periodAround("week", todayString());
		row.addClass("ob-reader-stats-top");

		// Left side of top sub-bar: live "Right Now" pills (Today, Streak, Shelf / Idle).
		this.pillsEl = row.createDiv({ cls: "ob-reader-stats-now-pills" });
		row.createDiv({ cls: "ob-reader-part-row-space" });

		// Right side of top sub-bar: [Week | Month | Year | All time | Custom] + ‹ range ›.
		const picker = row.createDiv({ cls: "ob-reader-stats-picker" });
		const seg = picker.createDiv({ cls: "ob-reader-stats-seg" });
		for (const unit of UNITS) {
			const btn = seg.createEl("button", { cls: "ob-reader-stats-seg-btn", text: TEXTS.statsUnits[unit] });
			btn.addEventListener("click", () => void this.chooseUnit(unit));
			this.unitButtons.set(unit, btn);
		}

		const stepper = picker.createDiv({ cls: "ob-reader-stats-stepper" });
		this.earlier = stepper.createEl("button", { cls: "clickable-icon ob-reader-stats-step" });
		setIcon(this.earlier, "chevron-left");
		setTooltip(this.earlier, TEXTS.statsEarlier, { delay: TOOLTIP_DELAY_MS });
		this.earlier.addEventListener("click", () => this.step(-1));

		const jumpWrap = stepper.createDiv({ cls: "ob-reader-stats-jump-wrap" });
		this.rangeBtn = jumpWrap.createEl("button", { cls: "ob-reader-stats-range-btn" });
		setTooltip(this.rangeBtn, TEXTS.statsJumpDateHint, { delay: TOOLTIP_DELAY_MS });
		this.jumpInput = jumpWrap.createEl("input", { type: "date", cls: "ob-reader-stats-jump-input" });
		this.rangeBtn.addEventListener("click", () => {
			if (this.currentUnit === "all") return;
			const pickerEl = this.jumpInput as HTMLInputElement & { showPicker?: () => void };
			if (typeof pickerEl.showPicker === "function") pickerEl.showPicker();
			else this.jumpInput.focus();
		});
		this.jumpInput.addEventListener("change", () => {
			const day = this.jumpInput.value;
			if (!isDay(day) || this.currentUnit === "all" || this.currentUnit === "custom") return;
			this.range = periodAround(this.currentUnit, day);
			this.heatMonth = null;
			this.draw();
		});

		this.fromBox = stepper.createEl("input", { type: "date", cls: "ob-reader-stats-date is-hidden" });
		setTooltip(this.fromBox, TEXTS.statsFromHint, { delay: TOOLTIP_DELAY_MS });
		this.fromBox.addEventListener("change", () => void this.pickedCustom("from"));
		this.toBox = stepper.createEl("input", { type: "date", cls: "ob-reader-stats-date is-hidden" });
		setTooltip(this.toBox, TEXTS.statsToHint, { delay: TOOLTIP_DELAY_MS });
		this.toBox.addEventListener("change", () => void this.pickedCustom("to"));

		this.later = stepper.createEl("button", { cls: "clickable-icon ob-reader-stats-step" });
		setIcon(this.later, "chevron-right");
		setTooltip(this.later, TEXTS.statsLater, { delay: TOOLTIP_DELAY_MS });
		this.later.addEventListener("click", () => this.step(1));
	}

	// Called when switching back to Statistics from Shelf / Import / Settings: greet with This week.
	resetToCurrent(): void {
		this.currentUnit = "week";
		this.range = periodAround("week", todayString());
		this.heatMonth = null;
		this.showAllLanguages = false;
		this.showAllBooks = false;
		this.dayMoreOpen = false;
	}

	private async chooseUnit(unit: PeriodUnit): Promise<void> {
		if (unit === this.currentUnit) return;
		this.currentUnit = unit;
		this.heatMonth = null;
		this.showAllLanguages = false;
		this.showAllBooks = false;
		const today = todayString();
		if (unit === "custom") {
			const stats = this.plugin.settings.stats;
			const shown = this.range.from === null ? periodAround("custom", today) : this.range;
			stats.custom = stats.custom ?? customRange(shown.from ?? shown.to, shown.to);
			this.range = stats.custom;
			this.draw();
			await this.plugin.saveSettings();
			return;
		}
		this.range = periodAround(unit, today);
		this.draw();
	}

	private async pickedCustom(which: "from" | "to"): Promise<void> {
		const box = which === "from" ? this.fromBox : this.toBox;
		const day = box.value;
		if (!isDay(day)) return this.draw();
		const other = which === "from" ? this.range.to : (this.range.from ?? day);
		const range = customRange(which === "from" ? day : other, which === "from" ? other : day);
		this.range = range;
		this.heatMonth = null;
		this.plugin.settings.stats.custom = range;
		this.draw();
		await this.plugin.saveSettings();
	}

	private step(by: -1 | 1): void {
		if (this.currentUnit === "all") return;
		this.range = stepPeriod(this.currentUnit, this.range, by);
		this.heatMonth = null;
		if (this.currentUnit === "custom" && this.range.from !== null) {
			this.plugin.settings.stats.custom = { from: this.range.from, to: this.range.to };
			void this.plugin.saveSettings();
		}
		this.draw();
	}

	draw(): void {
		const today = todayString();
		if (this.currentUnit === "all") this.range = periodAround("all", today);
		const range = this.range;
		const isAll = this.currentUnit === "all";
		const isCustom = this.currentUnit === "custom";
		const periodName = TEXTS.statsPeriodName(this.currentUnit, range.from, range.to);

		// Sync top-right Period Picker controls (fixed geometry, no height jump).
		for (const [unit, btn] of this.unitButtons) {
			btn.setText(TEXTS.statsUnits[unit]);
			btn.toggleClass("is-active", unit === this.currentUnit);
		}
		this.earlier.disabled = isAll;
		this.later.disabled = !canStepLater(range, today);
		this.rangeBtn.parentElement?.toggleClass("is-hidden", isCustom);
		this.rangeBtn.setText(periodName);
		this.rangeBtn.disabled = isAll;
		this.jumpInput.value = range.to;
		this.fromBox.toggleClass("is-hidden", !isCustom);
		this.toBox.toggleClass("is-hidden", !isCustom);
		this.fromBox.value = range.from ?? "";
		this.toBox.value = range.to;

		const rows = this.plugin.statsRows();
		const periodRows = rowsIn(rows, range);
		const shelfAll = this.allShelfRecords();
		const numbers = statsNumbers(
			rows,
			shelfAll.map(([path]) => path),
			today,
			range,
		);

		// Sync top-left "Right Now" pills.
		this.drawNowPills(rows, today, numbers.todaySeconds, numbers.streak, numbers.longest, numbers.readBooks, numbers.shelfBooks, shelfAll);

		// Keep the page's scroll position so clicking Show all / ✕ / heatmap days / metric switches never jumps to top.
		const scroller = this.body.parentElement;
		const scrollTop = scroller?.scrollTop ?? 0;

		this.body.empty();
		if (numbers.empty) {
			this.drawTopRow(periodRows, rows, range, today, periodName, numbers.totalSeconds, numbers.activeDays, numbers.sessions, numbers.averageSeconds);
			this.body.createDiv({ cls: "ob-reader-stats-empty", text: TEXTS.statsEmpty });
			if (scroller) scroller.scrollTop = scrollTop;
			return;
		}

		// Row 1 (8 : 4): Period Summary + Compared with before.
		this.drawTopRow(periodRows, rows, range, today, periodName, numbers.totalSeconds, numbers.activeDays, numbers.sessions, numbers.averageSeconds);

		// Row 2 (12): Style-2 Histogram.
		this.drawBars(rows, range, today);

		// Row 3 (4 : 8): Dual Synced Month + Year Heatmaps with inline 3-chip Day-Inspector bar.
		this.drawDualHeatmaps(rows, range, today);

		// Row 4 (3.5fr : 5fr : 3.5fr): Symmetric Bottom Triad (By language + Books + Vocabulary & Words).
		const triad = this.body.createDiv({ cls: "ob-reader-stats-triad" });
		this.drawByLanguage(triad, periodRows);
		this.drawBooksCard(triad, periodRows);
		this.drawWordsCard(triad, rows, range);

		if (scroller) scroller.scrollTop = scrollTop;
	}

	// --- Top Sub-Bar: "Right Now" Pills ---

	private drawNowPills(
		rows: readonly ReadRow[],
		today: string,
		todaySeconds: number,
		streak: number,
		longest: LongestStreak | null,
		readBooks: number,
		shelfBooks: number,
		shelfAll: [string, Readonly<FileRecord>][],
	): void {
		this.pillsEl.empty();

		// 1. Today pill
		const todayPill = this.pillsEl.createSpan({ cls: "ob-reader-stats-pill is-today-pill" });
		todayPill.createSpan({ cls: "ob-reader-stats-today-dot" });
		todayPill.createSpan({ cls: "ob-reader-stats-label", text: TEXTS.statsLabels.today });
		todayPill.createSpan({ cls: "ob-reader-stats-value", text: time(todaySeconds) });
		const todaySums = sumTime(rows.filter((row) => row.date === today));
		setTooltip(todayPill, [TEXTS.statsHints.today, ...kindLines(todaySums)].join("\n"), { delay: TOOLTIP_DELAY_MS });

		// 2. Streak pill, with the longest one ever (release 1.14.1)
		const streakPill = this.pillsEl.createSpan({ cls: "ob-reader-stats-pill" });
		streakPill.createSpan({ cls: "ob-reader-stats-label", text: TEXTS.statsLabels.streak });
		streakPill.createSpan({ cls: "ob-reader-stats-value", text: TEXTS.statsDays(streak) });
		const streakLines = [TEXTS.statsHints.streak];
		if (longest !== null) {
			streakPill.createSpan({ cls: "ob-reader-stats-under", text: TEXTS.statsBestStreak(longest.days) });
			streakLines.push(TEXTS.statsLongestStreak(longest.days, TEXTS.fullDay(longest.from), TEXTS.fullDay(longest.to)));
		}
		setTooltip(streakPill, streakLines.join("\n"), { delay: TOOLTIP_DELAY_MS });

		// 3. Shelf pill
		let readingCount = 0;
		let finishedCount = 0;
		for (const [, record] of shelfAll) {
			const state = readingState(record);
			if (state === "reading") readingCount += 1;
			else if (state === "finished") finishedCount += 1;
		}
		const shelfPill = this.pillsEl.createSpan({ cls: "ob-reader-stats-pill" });
		shelfPill.createSpan({ cls: "ob-reader-stats-label", text: TEXTS.pageParts.shelf });
		shelfPill.createSpan({ cls: "ob-reader-stats-value", text: TEXTS.statsShelfPill(readingCount, finishedCount) });
		setTooltip(shelfPill, `${TEXTS.statsLabels.read}: ${readBooks} / ${shelfBooks}`, { delay: TOOLTIP_DELAY_MS });

		// 4. Idle books: a button that opens their list (release 1.14.1); none, no button.
		const idle = idleBooks(rows, this.readingBooks(), today);
		if (idle.length === 0) return;
		const idleButton = this.pillsEl.createEl("button", { cls: "ob-reader-stats-pill ob-reader-stats-idle", text: TEXTS.statsIdlePill(idle.length) });
		setTooltip(idleButton, TEXTS.statsInsightHints.idleBooks, { delay: TOOLTIP_DELAY_MS });
		idleButton.addEventListener("click", () => this.showIdle(idle));
	}

	private showIdle(idle: readonly IdleBook[]): void {
		const { app } = this.plugin;
		new IdleModal(
			app,
			idle,
			(path) => this.plugin.shownNameOf(path),
			(path, event) => {
				const file = app.vault.getFileByPath(path);
				if (file !== null) this.open.book(file, event);
			},
		).open();
	}

	// --- Row 1: Period Summary (8 cols) + Compared with Before (4 cols) ---

	private drawTopRow(
		periodRows: readonly ReadRow[],
		allRows: readonly ReadRow[],
		range: DayRange,
		today: string,
		periodName: string,
		totalSeconds: number,
		activeDays: number,
		sessions: number,
		averageSeconds: number,
	): void {
		const topRow = this.body.createDiv({ cls: "ob-reader-stats-row-top" });
		this.drawOverviewCard(topRow, periodRows, range, periodName, totalSeconds, activeDays, sessions, averageSeconds);
		this.drawComparisonCard(topRow, allRows, today);
	}

	private drawOverviewCard(
		parent: HTMLElement,
		periodRows: readonly ReadRow[],
		range: DayRange,
		periodName: string,
		totalSeconds: number,
		activeDays: number,
		sessions: number,
		averageSeconds: number,
	): void {
		const card = parent.createDiv({ cls: "ob-reader-stats-card ob-reader-stats-overview" });
		const sums = sumTime(periodRows);
		const kindSum = sums.learning + sums.reading + sums.listening;

		const head = card.createDiv({ cls: "ob-reader-stats-overview-head" });
		const titleWrap = head.createDiv({ cls: "ob-reader-stats-overview-title" });
		titleWrap.createSpan({ cls: "ob-reader-stats-label", text: periodName });
		const hero = titleWrap.createSpan({ cls: "ob-reader-stats-hero-value", text: time(totalSeconds) });
		setTooltip(hero, TEXTS.statsHints.total, { delay: TOOLTIP_DELAY_MS });

		const shares = head.createDiv({ cls: "ob-reader-stats-overview-shares" });
		for (const kind of TIME_KINDS) {
			const pct = kindSum <= 0 ? 0 : Math.round((sums[kind] / kindSum) * 100);
			const item = shares.createSpan({ cls: "ob-reader-stats-legend-item" });
			item.createSpan({ cls: `ob-reader-stats-swatch ob-reader-stats-${kind}` });
			item.appendText(`${TEXTS.statsKinds[kind]} ${pct}%`);
			setTooltip(item, TEXTS.statsTipLine(TEXTS.statsKinds[kind], time(sums[kind])), { delay: TOOLTIP_DELAY_MS });
		}

		// Style-2 (Crisp + 1px seam) horizontal split bar.
		const track = card.createDiv({ cls: "ob-reader-stats-split-track" });
		if (kindSum > 0) {
			const fill = track.createDiv({ cls: "ob-reader-stats-split-fill" });
			for (const kind of TIME_KINDS) {
				if (sums[kind] <= 0) continue;
				const piece = fill.createDiv({ cls: `ob-reader-stats-hbar-piece ob-reader-stats-${kind}` });
				piece.setCssProps({ "--ob-reader-piece": String(sums[kind]) });
			}
		}

		// Bottom metrics row: Active days (with mini fill), Best day, Peak hours, Sessions.
		const foot = card.createDiv({ cls: "ob-reader-stats-overview-foot" });

		const periodDays = range.from === null ? null : daysBetween(range.from, range.to) + 1;
		const activeText = periodDays === null ? String(activeDays) : `${activeDays} / ${periodDays}`;
		const activeItem = foot.createDiv({ cls: "ob-reader-stats-mini-metric" });
		const activeLine = activeItem.createDiv({ cls: "ob-reader-stats-item" });
		activeLine.createSpan({ cls: "ob-reader-stats-label", text: TEXTS.statsLabels.activeDays });
		activeLine.createSpan({ cls: "ob-reader-stats-value", text: activeText });
		if (periodDays !== null && periodDays > 0) {
			const mini = activeItem.createDiv({ cls: "ob-reader-stats-mini-track" });
			const miniFill = mini.createDiv({ cls: "ob-reader-stats-mini-fill" });
			miniFill.setCssProps({ width: `${Math.min(100, Math.round((activeDays / periodDays) * 100))}%` });
		}
		setTooltip(activeItem, TEXTS.statsHints.activeDays, { delay: TOOLTIP_DELAY_MS });

		// Up to a year, the period's name above has the year already: "12 Dec". That keeps the four in one line.
		const best = bestDay(periodRows);
		const nameDay = periodDays === null || periodDays > 366 ? TEXTS.fullDay : TEXTS.statsShortDay;
		const bestItem = foot.createDiv({ cls: "ob-reader-stats-mini-metric" });
		this.metricLine(
			bestItem,
			TEXTS.statsInsights.bestDay,
			best === null ? TEXTS.noNumber : nameDay(best.day),
			TEXTS.statsInsightHints.bestDay,
			best === null ? undefined : `(${time(best.seconds)})`,
		);

		const peak = peakHour(periodRows);
		const peakItem = foot.createDiv({ cls: "ob-reader-stats-mini-metric" });
		this.metricLine(
			peakItem,
			TEXTS.statsInsights.peakHours,
			peak === null ? TEXTS.noNumber : `${hour(peak.hour)}–${hour(peak.hour + 1)}`,
			TEXTS.statsInsightHints.peakHours,
		);

		// Release 1.14.1: an item of its own (it stood in brackets after Peak hours).
		const sessionsItem = foot.createDiv({ cls: "ob-reader-stats-mini-metric" });
		this.metricLine(
			sessionsItem,
			TEXTS.statsLabels.sessions,
			count(sessions),
			TEXTS.statsHints.sessions,
			sessions === 0 ? undefined : TEXTS.statsSessionsAverage(time(averageSeconds)),
		);
	}

	private drawComparisonCard(parent: HTMLElement, rows: readonly ReadRow[], today: string): void {
		const card = this.card(parent, TEXTS.statsComparison, TEXTS.statsCompareHint);
		card.addClass("ob-reader-stats-pace");
		const heading = card.querySelector<HTMLElement>(".ob-reader-stats-heading") ?? card;
		heading.createSpan({ cls: "ob-reader-stats-heading-note", text: TEXTS.statsToSameDay });

		const compared = comparison(rows, today);
		const grid = card.createDiv({ cls: "ob-reader-stats-pace-grid" });
		for (const which of ["week", "month"] as const) {
			const change = compared[which];
			const longest = Math.max(change.now, change.before);
			const [nowName = ""] = TEXTS.statsCompareNames[which];
			const block = grid.createDiv({ cls: "ob-reader-stats-pace-col" });

			const topLine = block.createDiv({ cls: "ob-reader-stats-pace-head" });
			topLine.createSpan({ cls: "ob-reader-stats-pace-name", text: nowName });
			const mark = topLine.createSpan({ cls: "ob-reader-stats-change", text: changeText(change.percent) });
			if (change.percent !== null && change.percent !== 0) {
				mark.addClass(change.percent > 0 ? "ob-reader-stats-up" : "ob-reader-stats-down");
			}

			const barsWrap = block.createDiv({ cls: "ob-reader-stats-pace-bars" });
			const nowTrack = barsWrap.createDiv({ cls: "ob-reader-stats-pace-track" });
			if (change.now > 0 && longest > 0) {
				const fill = nowTrack.createDiv({ cls: "ob-reader-stats-hbar-piece ob-reader-stats-now" });
				fill.setCssProps({ width: `${(change.now / longest) * 100}%` });
			}
			const beforeTrack = barsWrap.createDiv({ cls: "ob-reader-stats-pace-track" });
			if (change.before > 0 && longest > 0) {
				const fill = beforeTrack.createDiv({ cls: "ob-reader-stats-hbar-piece ob-reader-stats-before" });
				fill.setCssProps({ width: `${(change.before / longest) * 100}%` });
			}

			block.createDiv({
				cls: "ob-reader-stats-pace-sub",
				text: TEXTS.statsVs(time(change.now), time(change.before)),
			});
		}
	}

	// --- Row 2: Style-2 Activity Histogram ---

	private drawBars(rows: readonly ReadRow[], range: DayRange, today: string): void {
		const languages = byLanguage(rows);
		const shown = this.barChoice(rows);
		const isWeek = this.currentUnit === "week";
		const { step, bars } = timeBars(rows, range, shown.language);

		const card = this.body.createDiv({ cls: "ob-reader-stats-card ob-reader-stats-bars-card" });
		const heading = card.createDiv({ cls: "ob-reader-stats-heading" });
		const headStart = heading.createDiv({ cls: "ob-reader-stats-heading-start" });
		headStart.createSpan({ text: TEXTS.statsBarHeading(shown.show, step, isWeek) });

		const choose = (change: Partial<BarChoice>) => {
			this.plugin.settings.stats.bars = barChoiceFrom({ ...shown, ...change });
			this.draw();
			void this.plugin.saveSettings();
		};

		// Inline legend in the card header (0 px height jump; clickable chips for Time replace All kinds ▾).
		this.drawInlineLegend(headStart, shown, (kind) => choose({ kind: shown.kind === kind ? "all" : kind }));

		const controls = heading.createDiv({ cls: "ob-reader-stats-heading-end" });
		const showSeg = controls.createDiv({ cls: "ob-reader-stats-seg is-compact" });
		for (const show of BAR_SHOWS) {
			const btn = showSeg.createEl("button", {
				cls: "ob-reader-stats-seg-btn",
				text: TEXTS.statsBarShowsShort[show],
			});
			btn.toggleClass("is-active", shown.show === show);
			setTooltip(btn, TEXTS.statsBarShows[show], { delay: TOOLTIP_DELAY_MS });
			btn.addEventListener("click", () => choose({ show }));
		}
		if (languages.length > 1) {
			const languageBox = new DropdownComponent(controls);
			languageBox.addOption("", TEXTS.statsAllLanguages);
			for (const line of languages) languageBox.addOption(line.code, line.name || TEXTS.statsNoLanguage);
			languageBox.setValue(shown.language).onChange((value) => choose({ language: value }));
		}

		const top = scaleTop(Math.max(0, ...bars.map((bar) => barTotal(bar, shown))), shown.show);
		const amount = (value: number) => (shown.show === "time" ? time(value) : count(value));

		const chart = card.createDiv({ cls: "ob-reader-stats-chart" });
		const axis = chart.createDiv({ cls: "ob-reader-stats-axis" });
		axis.createDiv({ text: amount(top) });
		axis.createDiv({ text: amount(top / 2) });
		axis.createDiv({ text: "0" });

		const plot = chart.createDiv({ cls: "ob-reader-stats-plot" });
		plot.createDiv({ cls: "ob-reader-stats-gridline is-top" });
		plot.createDiv({ cls: "ob-reader-stats-gridline is-mid" });
		plot.createDiv({ cls: "ob-reader-stats-gridline is-bot" });
		const hover = plot.createDiv({ cls: "ob-reader-stats-hover is-hidden" });
		const slotsEl = plot.createDiv({ cls: "ob-reader-stats-bar-slots" });

		bars.forEach((bar, i) => {
			const slot = slotsEl.createDiv({ cls: "ob-reader-stats-bar-slot" });
			const pieces = barPieces(bar, shown).filter((piece) => piece.value > 0);
			const total = pieces.reduce((sum, piece) => sum + piece.value, 0);
			const pctHeight = top <= 0 ? 0 : Math.min(100, (total / top) * 100);
			const isTodayBar = bar.from <= today && today <= bar.to;

			if (total > 0) {
				const stack = slot.createDiv({ cls: "ob-reader-stats-bar-stack" });
				if (isTodayBar) stack.addClass("is-today");
				stack.setCssProps({ height: `${pctHeight}%` });
				for (const piece of pieces) {
					const el = stack.createDiv({ cls: `ob-reader-stats-bar-piece ob-reader-stats-${piece.part}` });
					el.setCssProps({ "--ob-reader-piece": String(piece.value) });
				}
			}
			const centre = ((i + 0.5) / Math.max(1, bars.length)) * 100;
			const topPct = 100 - pctHeight;
			slot.addEventListener("mouseenter", () => this.showHover(hover, bar, step, shown, centre, topPct));
			slot.addEventListener("mouseleave", () => hover.addClass("is-hidden"));
		});

		// X-axis labels: Mon–Sun for Week, Jan–Dec for <=12 months, ~8 labels otherwise.
		const daysEl = chart.createDiv({ cls: "ob-reader-stats-days" });
		const firstYear = bars[0]?.from.slice(0, 4);
		const lastYear = bars[bars.length - 1]?.from.slice(0, 4);
		const crossesYears = firstYear !== undefined && firstYear !== lastYear;

		if (isWeek || (step === "month" && bars.length > 0 && bars.length <= 12)) {
			daysEl.addClass("is-even");
			for (const bar of bars) {
				const isTodayBar = bar.from <= today && today <= bar.to;
				const text = isWeek
					? `${TEXTS.statsWeekdays[weekdayOf(bar.from)] ?? ""}${isTodayBar ? " •" : ""}`
					: TEXTS.statsShortMonth(bar.from, crossesYears);
				const span = daysEl.createSpan({ cls: "ob-reader-stats-day-even", text });
				if (isTodayBar) span.addClass("is-today");
			}
		} else {
			bars.forEach((bar, i) => {
				if (!labelled(i, bars.length)) return;
				const labelText = step === "month" ? TEXTS.statsShortMonth(bar.from, crossesYears) : TEXTS.statsShortDay(bar.from);
				const label = daysEl.createSpan({ cls: "ob-reader-stats-day-pos", text: labelText });
				label.setCssProps({ left: `${((i + 0.5) / bars.length) * 100}%` });
			});
		}
	}

	private drawInlineLegend(parent: HTMLElement, choice: BarChoice, onToggleKind: (kind: TimeKind) => void): void {
		const legend = parent.createDiv({ cls: "ob-reader-stats-inline-legend" });
		if (choice.show === "time") {
			for (const kind of TIME_KINDS) {
				const chip = legend.createEl("button", { cls: "ob-reader-stats-legend-chip" });
				if (choice.kind === kind) chip.addClass("is-active");
				else if (choice.kind !== "all") chip.addClass("is-dimmed");
				chip.createSpan({ cls: `ob-reader-stats-swatch ob-reader-stats-${kind}` });
				chip.appendText(partName(kind));
				setTooltip(chip, `${TEXTS.statsKindHints[kind]}\n${TEXTS.statsSoloKindHint}`, { delay: TOOLTIP_DELAY_MS });
				chip.addEventListener("click", () => onToggleKind(kind));
			}
			return;
		}
		const parts: PiecePart[] = choice.show === "words" ? ["words", "estimated"] : ["pages"];
		for (const part of parts) {
			const item = legend.createSpan({ cls: "ob-reader-stats-legend-item" });
			item.createSpan({ cls: `ob-reader-stats-swatch ob-reader-stats-${part}` });
			item.appendText(partName(part));
			setTooltip(item, TEXTS.statsWordsHint, { delay: TOOLTIP_DELAY_MS });
		}
	}

	private showHover(hover: HTMLElement, bar: Bar, step: BarStep, choice: BarChoice, left: number, top: number): void {
		hover.empty();
		const when =
			step === "day"
				? TEXTS.fullDay(bar.from)
				: bar.from.slice(8) === "01" && bar.to === periodAround("month", bar.from).to
					? TEXTS.statsPeriodName("month", bar.from, bar.to)
					: TEXTS.statsPeriodName("custom", bar.from, bar.to);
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
			hover.createDiv({
				cls: "ob-reader-stats-hover-total",
				text: TEXTS.statsTipLine(TEXTS.statsKinds.total, amount(barTotal(bar, choice))),
			});
		}
		hover.setCssProps({ left: `${left}%`, top: `${top}%` });
		hover.toggleClass("is-left-edge", left < 15);
		hover.toggleClass("is-right-edge", left > 85);
		hover.removeClass("is-hidden");
	}

	// --- Row 3: Dual Synced Month + Year Heatmaps & Fixed Day-Inspector Bar ---

	private barChoice(rows: readonly ReadRow[]): BarChoice {
		const choice = this.plugin.settings.stats.bars;
		const known = rows.some((row) => languageKey(row) === choice.language);
		return { ...choice, language: known ? choice.language : "" };
	}

	private drawDualHeatmaps(rows: readonly ReadRow[], range: DayRange, today: string): void {
		const choice = this.barChoice(rows);
		const amount = (value: number) => (choice.show === "time" ? time(value) : count(value));
		const what = choice.show === "time" && choice.kind !== "all" ? TEXTS.statsKinds[choice.kind] : TEXTS.statsBarShows[choice.show];

		const lastDay = heatAnchor(range, today);
		const anchorDay = this.heatMonth ?? lastDay;
		const yearRange = periodAround("year", anchorDay);
		const yearFrom = yearRange.from ?? anchorDay;
		const yearHeat = heatDays(rows, yearRange, today, choice);
		const monthCal = monthCalendar(rows, anchorDay, today, choice, yearHeat.top);

		const card = this.body.createDiv({ cls: "ob-reader-stats-card ob-reader-stats-heat-card" });
		const split = card.createDiv({ cls: "ob-reader-stats-heat-split" });

		// 1. Left (4 cols): 7-column Monday-first Month Calendar (42 fixed cells).
		const monthPane = split.createDiv({ cls: "ob-reader-stats-month-pane" });
		const monthHead = monthPane.createDiv({ cls: "ob-reader-stats-subhead" });
		const monthTitle = monthHead.createSpan({
			cls: "ob-reader-stats-subhead-title",
			text: `${TEXTS.statsHeatUnits.month} · ${TEXTS.statsMonthShort(monthCal.range.from)}`,
		});
		setTooltip(monthTitle, TEXTS.statsHeatmapHint, { delay: TOOLTIP_DELAY_MS });

		const firstRowDay = rows.reduce<string | null>((min, row) => (isDay(row.date) && (min === null || row.date < min) ? row.date : min), null);
		const minAllowed = range.from ?? firstRowDay ?? lastDay;
		const multiMonth = minAllowed.slice(0, 7) < lastDay.slice(0, 7);
		if (multiMonth) {
			const peek = monthHead.createDiv({ cls: "ob-reader-stats-peek-group" });
			const prevM = peek.createEl("button", { cls: "clickable-icon ob-reader-stats-peek" });
			setIcon(prevM, "chevron-left");
			prevM.disabled = monthCal.range.from <= `${minAllowed.slice(0, 7)}-01`;
			prevM.addEventListener("click", () => {
				this.heatMonth = stepPeriod("month", monthCal.range, -1).from;
				this.draw();
			});
			const nextM = peek.createEl("button", { cls: "clickable-icon ob-reader-stats-peek" });
			setIcon(nextM, "chevron-right");
			nextM.disabled = monthCal.range.to >= lastDay;
			nextM.addEventListener("click", () => {
				this.heatMonth = stepPeriod("month", monthCal.range, 1).from;
				this.draw();
			});
		} else if (this.currentUnit === "week" || this.currentUnit === "custom") {
			monthHead.createSpan({
				cls: "ob-reader-stats-subhead-note",
				text: TEXTS.statsOutlineNote(this.currentUnit === "week" ? "week" : "custom"),
			});
		}

		const wdRow = monthPane.createDiv({ cls: "ob-reader-stats-cal-weekdays" });
		for (const wd of TEXTS.statsWeekdayNarrow) wdRow.createSpan({ text: wd });

		const calGrid = monthPane.createDiv({ cls: "ob-reader-stats-cal-grid" });
		const highlightRange = this.currentUnit === "week" || this.currentUnit === "custom";
		for (const cellData of monthCal.cells) {
			if (cellData === null) {
				calGrid.createDiv({ cls: "ob-reader-stats-cal-empty" });
				continue;
			}
			const cell = calGrid.createDiv({
				cls: ["ob-reader-stats-heat-cell", "is-cal-cell", `ob-reader-stats-shade-${cellData.shade}`],
			});
			cell.createSpan({ cls: "ob-reader-stats-cal-num", text: String(Number(cellData.day.slice(8))) });
			if (highlightRange && inRange(cellData.day, range)) cell.addClass("is-in-range");
			this.wireHeatCell(cell, cellData, what, amount);
		}

		// 2. Right (8 cols): 73 × 5 Square Year Grid.
		const yearPane = split.createDiv({ cls: "ob-reader-stats-year-pane" });
		const yearHead = yearPane.createDiv({ cls: "ob-reader-stats-subhead" });
		const yearTitle = yearHead.createSpan({
			cls: "ob-reader-stats-subhead-title",
			text: `${TEXTS.statsHeatUnits.year} · ${TEXTS.statsPeriodName("year", yearFrom, yearRange.to)}`,
		});
		yearTitle.createSpan({ cls: "ob-reader-stats-subhead-metric", text: ` (${what})` });
		setTooltip(yearTitle, TEXTS.statsHeatmapHint, { delay: TOOLTIP_DELAY_MS });

		const yearActive = yearHeat.days.filter((d) => !d.future && d.value > 0).length;
		const yearTotalVal = yearHeat.days.reduce((sum, d) => sum + (d.future ? 0 : d.value), 0);
		yearHead.createSpan({
			cls: "ob-reader-stats-subhead-note",
			text: TEXTS.statsHeatSummary(choice.show, count(yearTotalVal), yearActive),
		});

		const yearGrid = yearPane
			.createDiv({ cls: "ob-reader-stats-heat-box" })
			.createDiv({ cls: ["ob-reader-stats-heat", "is-year"] });
		yearGrid.setCssProps({
			"grid-template-columns": `repeat(${heatColumns(yearHeat.days.length)}, minmax(0, 1fr))`,
			"grid-template-rows": `repeat(${YEAR_LINES}, minmax(0, 1fr))`,
		});
		yearHeat.days.forEach((day, i) => {
			const place = heatPlace(i);
			const cell = yearGrid.createDiv({ cls: ["ob-reader-stats-heat-cell", `ob-reader-stats-shade-${day.shade}`] });
			cell.setCssProps({ "grid-row": String(place.line + 1), "grid-column": String(place.column + 1) });
			this.wireHeatCell(cell, day, what, amount);
		});

		const onPickDay = (event: MouseEvent) => {
			const picked = (event.target as Element | null)?.closest("[data-day]")?.getAttribute("data-day") ?? null;
			if (picked === null) return;
			this.heatDay = picked === this.heatDay ? null : picked;
			this.dayMoreOpen = false;
			this.draw();
		};
		calGrid.addEventListener("click", onPickDay);
		yearGrid.addEventListener("click", onPickDay);

		// 3. Shared Fixed Bottom Bar: clicked day's book chips (max 3 + "+N more" popover) + Less/More legend.
		const foot = card.createDiv({ cls: "ob-reader-stats-heat-foot" });
		const validDay = this.heatDay !== null && this.heatDay >= yearFrom && this.heatDay <= yearRange.to ? this.heatDay : null;
		this.drawDayInspector(foot, rows, validDay, choice);
		this.heatLegend(foot, yearHeat.top, amount);
	}

	private wireHeatCell(cell: HTMLElement, day: HeatDay, what: string, amount: (v: number) => string): void {
		if (day.future) {
			cell.addClass("is-future");
			return;
		}
		cell.setAttribute("data-day", day.day);
		if (day.day === this.heatDay) cell.addClass("is-chosen");
		const value = day.value === 0 ? TEXTS.statsNothing : TEXTS.statsTipLine(what, amount(day.value));
		setTooltip(cell, `${TEXTS.fullDay(day.day)}\n${value}`, { delay: TOOLTIP_DELAY_MS });
	}

	private drawDayInspector(foot: HTMLElement, rows: readonly ReadRow[], day: string | null, choice: BarChoice): void {
		const bar = foot.createDiv({ cls: "ob-reader-stats-day-bar" });
		if (day === null) {
			bar.createSpan({ cls: "ob-reader-stats-day-hint", text: TEXTS.statsClickDayHint });
			return;
		}
		bar.createSpan({ cls: "ob-reader-stats-day-date", text: `${TEXTS.fullDay(day)}:` });
		const books = dayBooks(rows, day, choice);
		if (books.length === 0) {
			bar.createSpan({ cls: "ob-reader-stats-day-hint", text: TEXTS.statsDayEmpty });
		} else {
			for (const book of books.slice(0, MAX_DAY_BOOK_CHIPS)) {
				this.drawDayBookChip(bar, book, choice);
			}
			const hidden = books.slice(MAX_DAY_BOOK_CHIPS);
			if (hidden.length > 0) {
				const moreWrap = bar.createSpan({ cls: "ob-reader-stats-more-wrap" });
				const moreBtn = moreWrap.createEl("button", {
					cls: "ob-reader-stats-day-more",
					text: TEXTS.statsMoreCount(hidden.length),
				});
				moreBtn.addEventListener("click", () => {
					this.dayMoreOpen = !this.dayMoreOpen;
					this.draw();
				});
				if (this.dayMoreOpen) {
					const pop = moreWrap.createDiv({ cls: "ob-reader-stats-more-pop" });
					for (const book of hidden) this.drawDayBookChip(pop, book, choice);
				}
			}
		}
		const close = bar.createEl("button", { cls: "clickable-icon ob-reader-stats-day-close" });
		setIcon(close, "x");
		setTooltip(close, TEXTS.statsCloseDay, { delay: TOOLTIP_DELAY_MS });
		close.addEventListener("click", () => {
			this.heatDay = null;
			this.dayMoreOpen = false;
			this.draw();
		});
	}

	private drawDayBookChip(parent: HTMLElement, book: DayBook, choice: BarChoice): void {
		const chip = parent.createSpan({ cls: "ob-reader-stats-day-chip" });
		const file = this.plugin.app.vault.getFileByPath(book.file);
		const name = chip.createSpan({ cls: "ob-reader-stats-day-name", text: this.plugin.shownNameOf(book.file) });
		if (file === null) {
			chip.addClass("is-away");
			setTooltip(name, TEXTS.notInThisVault, { delay: TOOLTIP_DELAY_MS });
		} else {
			name.addClass("is-link");
			setTooltip(name, book.file, { delay: TOOLTIP_DELAY_MS });
			name.addEventListener("click", (event) => this.open.book(file, event));
		}
		if (choice.show === "time" && choice.kind === "all") {
			for (const kind of TIME_KINDS) {
				if (book.time[kind] > 0) chip.createSpan({ cls: `ob-reader-stats-swatch ob-reader-stats-${kind}` });
			}
		} else {
			const swatchCls = choice.show === "time" ? choice.kind : choice.show === "words" ? "words" : "pages";
			chip.createSpan({ cls: `ob-reader-stats-swatch ob-reader-stats-${swatchCls}` });
		}
		chip.createSpan({ cls: "ob-reader-stats-day-val", text: formatBookMetric(book, choice) });
	}

	private heatLegend(parent: HTMLElement, top: number, amount: (value: number) => string): void {
		const legend = parent.createDiv({ cls: "ob-reader-stats-heat-legend" });
		legend.createSpan({ text: TEXTS.statsLess });
		for (let shade = 0; shade <= SHADES; shade++) {
			const square = legend.createSpan({ cls: ["ob-reader-stats-heat-square", `ob-reader-stats-shade-${shade}`] });
			const hint = shade === 0 ? TEXTS.statsNothing : `${amount((top * (shade - 1)) / SHADES)}–${amount((top * shade) / SHADES)}`;
			setTooltip(square, hint, { delay: TOOLTIP_DELAY_MS });
		}
		legend.createSpan({ text: TEXTS.statsMore });
	}

	// --- Row 4: Symmetric Triad (By Language now; Books & Words in steps 10 & 11) ---

	private drawByLanguage(parent: HTMLElement, periodRows: readonly ReadRow[]): void {
		const card = parent.createDiv({ cls: "ob-reader-stats-card ob-reader-stats-triad-card" });
		const heading = card.createDiv({ cls: "ob-reader-stats-heading" });
		const titleEl = heading.createSpan({ text: TEXTS.statsByLanguage });
		setTooltip(titleEl, TEXTS.statsWordsHint, { delay: TOOLTIP_DELAY_MS });

		const controls = heading.createDiv({ cls: "ob-reader-stats-heading-end" });
		const seg = controls.createDiv({ cls: "ob-reader-stats-seg is-compact" });
		for (const show of BAR_SHOWS) {
			const btn = seg.createEl("button", {
				cls: "ob-reader-stats-seg-btn",
				text: TEXTS.statsBarShowsShort[show],
			});
			btn.toggleClass("is-active", this.langShow === show);
			btn.addEventListener("click", () => {
				this.langShow = show;
				this.draw();
			});
		}

		const languages = [...byLanguage(periodRows)].sort(
			(a, b) => languageMetric(b, this.langShow) - languageMetric(a, this.langShow) || b.time.total - a.time.total || a.name.localeCompare(b.name),
		);
		const longest = Math.max(1, ...languages.map((line) => languageMetric(line, this.langShow)));

		const list = card.createDiv({ cls: "ob-reader-stats-hbars is-fixed-slots" });
		for (let i = 0; i < MAX_CARD_ROWS; i++) {
			const line = languages[i];
			if (!line) {
				list.createDiv({ cls: "ob-reader-stats-hbar-name is-placeholder", text: TEXTS.noNumber });
				list.createDiv({ cls: "ob-reader-stats-hbar-track is-placeholder" });
				list.createDiv({ cls: "ob-reader-stats-hbar-value is-placeholder", text: TEXTS.noNumber });
				continue;
			}
			this.drawLanguageRow(list, line, longest);
		}

		// Fixed bottom footer slot (never shifts card height).
		const foot = card.createDiv({ cls: "ob-reader-stats-card-foot" });
		if (languages.length === 0) {
			foot.createSpan({ cls: "ob-reader-stats-foot-note", text: TEXTS.statsPeriodEmpty });
		} else if (languages.length > MAX_CARD_ROWS) {
			foot.createSpan({ cls: "ob-reader-stats-foot-note", text: TEXTS.statsMoreLanguages(languages.length - MAX_CARD_ROWS) });
			const allBtn = foot.createEl("button", { cls: "ob-reader-stats-link-btn", text: TEXTS.statsShowAll });
			allBtn.addEventListener("click", () => {
				this.showAllLanguages = true;
				this.draw();
			});
		} else {
			foot.createSpan({ cls: "ob-reader-stats-foot-note", text: TEXTS.statsLanguagesCount(languages.length) });
		}

		// In-card overlay when "Show all ▸" is clicked (0 px card height change).
		if (this.showAllLanguages && languages.length > MAX_CARD_ROWS) {
			const overlay = card.createDiv({ cls: "ob-reader-stats-card-overlay" });
			const overHead = overlay.createDiv({ cls: "ob-reader-stats-overlay-head" });
			overHead.createSpan({ text: `${TEXTS.statsByLanguage} (${languages.length})` });
			const close = overHead.createEl("button", { cls: "clickable-icon" });
			setIcon(close, "x");
			setTooltip(close, TEXTS.statsCloseDay, { delay: TOOLTIP_DELAY_MS });
			close.addEventListener("click", () => {
				this.showAllLanguages = false;
				this.draw();
			});
			const overList = overlay.createDiv({ cls: "ob-reader-stats-overlay-body ob-reader-stats-hbars" });
			for (const line of languages) this.drawLanguageRow(overList, line, longest);
		}
	}

	private drawLanguageRow(list: HTMLElement, line: LanguageLine, longest: number): void {
		const nameEl = list.createDiv({ cls: "ob-reader-stats-hbar-name", text: line.name || TEXTS.statsNoLanguage });
		const track = list.createDiv({ cls: "ob-reader-stats-hbar-track" });
		const rowTotal = languageMetric(line, this.langShow);
		const pieces =
			this.langShow === "time"
				? TIME_KINDS.map((kind) => ({ cls: `ob-reader-stats-${kind}`, value: line.time[kind] }))
				: this.langShow === "words"
					? [
							{ cls: "ob-reader-stats-words", value: line.words ?? 0 },
							{ cls: "ob-reader-stats-estimated", value: line.wordsEstimated ?? 0 },
						]
					: [{ cls: "ob-reader-stats-pages", value: line.pages }];
		if (rowTotal > 0 && longest > 0) {
			const fill = track.createDiv({ cls: "ob-reader-stats-hbar-fill" });
			fill.setCssProps({ width: `${Math.min(100, (rowTotal / longest) * 100)}%` });
			for (const piece of pieces) {
				if (piece.value <= 0) continue;
				const el = fill.createDiv({ cls: `ob-reader-stats-hbar-piece ${piece.cls}` });
				el.setCssProps({ "--ob-reader-piece": String(piece.value) });
			}
		}
		const valEl = list.createDiv({ cls: "ob-reader-stats-hbar-value", text: formatLanguageMetric(line, this.langShow) });
		const fullWords = formatWordsText(line.words, line.wordsEstimated);
		const fullLine = TEXTS.statsLanguageLine(time(line.time.total), fullWords, line.pages === 0 ? null : line.pages);
		const tip = [fullLine, ...kindLines(line.time)].join("\n");
		setTooltip(nameEl, tip, { delay: TOOLTIP_DELAY_MS });
		setTooltip(track, tip, { delay: TOOLTIP_DELAY_MS });
		setTooltip(valEl, tip, { delay: TOOLTIP_DELAY_MS });
	}

	// --- Row 4 Center (5fr): Books / Time by book (Step 10, spec §9.3) ---

	private drawBooksCard(parent: HTMLElement, periodRows: readonly ReadRow[]): void {
		const card = parent.createDiv({ cls: "ob-reader-stats-card ob-reader-stats-triad-card ob-reader-stats-books-card" });
		const books = booksInPeriod(periodRows);
		const longest = Math.max(1, ...books.map((book) => book.time.total));

		const heading = card.createDiv({ cls: "ob-reader-stats-heading" });
		heading.createSpan({ text: TEXTS.statsBooksTitle });
		heading.createSpan({ cls: "ob-reader-stats-heading-note", text: TEXTS.statsBooksRead(books.length) });

		const list = card.createDiv({ cls: "ob-reader-stats-book-list" });
		for (let i = 0; i < MAX_CARD_ROWS; i++) {
			const book = books[i];
			if (!book) {
				const slot = list.createDiv({ cls: "ob-reader-stats-book-slot is-placeholder" });
				const top = slot.createDiv({ cls: "ob-reader-stats-book-top" });
				top.createSpan({ text: TEXTS.noNumber });
				top.createSpan({ text: TEXTS.noNumber });
				slot.createDiv({ cls: "ob-reader-stats-book-track" });
				continue;
			}
			this.drawBookRow(list, book, longest);
		}

		const foot = card.createDiv({ cls: "ob-reader-stats-card-foot" });
		if (books.length === 0) {
			foot.createSpan({ cls: "ob-reader-stats-foot-note", text: TEXTS.statsPeriodEmpty });
		} else if (books.length > MAX_CARD_ROWS) {
			foot.createSpan({ cls: "ob-reader-stats-foot-note", text: TEXTS.statsMoreBooks(books.length - MAX_CARD_ROWS) });
			const allBtn = foot.createEl("button", { cls: "ob-reader-stats-link-btn", text: TEXTS.statsShowAll });
			allBtn.addEventListener("click", () => {
				this.showAllBooks = true;
				this.draw();
			});
		} else {
			foot.createSpan({ cls: "ob-reader-stats-foot-note", text: TEXTS.statsBooksCount(books.length) });
		}

		if (this.showAllBooks && books.length > MAX_CARD_ROWS) {
			const overlay = card.createDiv({ cls: "ob-reader-stats-card-overlay" });
			const overHead = overlay.createDiv({ cls: "ob-reader-stats-overlay-head" });
			overHead.createSpan({ text: `${TEXTS.statsBooksTitle} (${books.length})` });
			const close = overHead.createEl("button", { cls: "clickable-icon" });
			setIcon(close, "x");
			setTooltip(close, TEXTS.statsCloseDay, { delay: TOOLTIP_DELAY_MS });
			close.addEventListener("click", () => {
				this.showAllBooks = false;
				this.draw();
			});
			const overList = overlay.createDiv({ cls: "ob-reader-stats-overlay-body ob-reader-stats-book-list" });
			for (const book of books) this.drawBookRow(overList, book, longest);
		}
	}

	private drawBookRow(list: HTMLElement, book: BookLine, longest: number): void {
		const slot = list.createDiv({ cls: "ob-reader-stats-book-slot" });
		const top = slot.createDiv({ cls: "ob-reader-stats-book-top" });
		const left = top.createDiv({ cls: "ob-reader-stats-book-left" });

		const type = fileType(book.file).toUpperCase();
		if (type !== "") left.createSpan({ cls: "ob-reader-stats-book-tag", text: type });

		const file = this.plugin.app.vault.getFileByPath(book.file);
		const nameEl = left.createSpan({ cls: "ob-reader-stats-book-name", text: this.plugin.shownNameOf(book.file) });
		const fullWords = formatWordsText(book.words, book.wordsEstimated);
		const tipLines = [
			file === null ? `${book.file} (${TEXTS.notInThisVault})` : book.file,
			TEXTS.statsLanguageLine(time(book.time.total), fullWords, book.pages === 0 ? null : book.pages),
			...kindLines(book.time),
		];
		setTooltip(nameEl, tipLines.join("\n"), { delay: TOOLTIP_DELAY_MS });
		if (file === null) {
			nameEl.addClass("is-away");
		} else {
			nameEl.addClass("is-link");
			nameEl.addEventListener("click", (event) => this.open.book(file, event));
		}

		top.createSpan({ cls: "ob-reader-stats-book-val", text: `${time(book.time.total)} · ${book.share}%` });

		const track = slot.createDiv({ cls: "ob-reader-stats-book-track" });
		if (book.time.total > 0 && longest > 0) {
			const fill = track.createDiv({ cls: "ob-reader-stats-hbar-fill" });
			fill.setCssProps({ width: `${Math.min(100, (book.time.total / longest) * 100)}%` });
			for (const kind of TIME_KINDS) {
				if (book.time[kind] <= 0) continue;
				const piece = fill.createDiv({ cls: `ob-reader-stats-hbar-piece ob-reader-stats-${kind}` });
				piece.setCssProps({ "--ob-reader-piece": String(book.time[kind]) });
			}
		}
		setTooltip(track, tipLines.slice(1).join("\n"), { delay: TOOLTIP_DELAY_MS });
	}

	// --- Row 4 Right (3.5fr): Vocabulary & Words (Step 11, spec §9.4) ---

	private drawWordsCard(parent: HTMLElement, allRows: readonly ReadRow[], range: DayRange): void {
		const card = parent.createDiv({ cls: "ob-reader-stats-card ob-reader-stats-triad-card ob-reader-stats-words-card" });
		const allVocabs = this.plugin.savedVocabularies();
		const nonEmpty = allVocabs.filter((v) => v.entries.length > 0);
		const vocabs = nonEmpty.length > 0 ? nonEmpty : allVocabs;
		const savedCode = this.plugin.settings.stats.wordsLanguage;
		const chosen = vocabs.find((v) => v.code === savedCode) ?? vocabs[0];

		const heading = card.createDiv({ cls: "ob-reader-stats-heading" });
		heading.createSpan({ text: TEXTS.statsWordsTitle });

		if (chosen === undefined) {
			card.createDiv({ cls: "ob-reader-stats-words-empty", text: TEXTS.statsWordsEmpty });
			card.createDiv({ cls: "ob-reader-stats-card-foot" });
			return;
		}

		const controls = heading.createDiv({ cls: "ob-reader-stats-heading-end" });
		const langBox = new DropdownComponent(controls);
		for (const v of vocabs) langBox.addOption(v.code, `${v.name} (${count(v.entries.length)})`);
		langBox.setValue(chosen.code).onChange((code) => {
			this.plugin.settings.stats.wordsLanguage = code;
			this.draw();
			void this.plugin.saveSettings();
		});

		const changes = this.plugin.wordChangeRows();
		const stats = wordStats(chosen.entries, changes, allRows, chosen.code, range);

		// Stage 5 step 5 (spec §7): a click on a number or a piece of the bar opens the Vocabulary page there.
		const toWords = (el: HTMLElement, statuses: SavedStatus[]) => {
			el.addClass("ob-reader-stats-to-words");
			el.addEventListener("click", () => this.open.words({ language: chosen.code, statuses: [...statuses] }));
		};

		// 1. Vocabulary Now: full-width Status bar + Known / Learning summary line.
		const nowSection = card.createDiv({ cls: "ob-reader-stats-words-now" });
		const statusTrack = nowSection.createDiv({ cls: "ob-reader-stats-status-track" });
		const statusOrder: SavedStatus[] = ["known", "learning-1", "learning-2", "learning-3", "ignored"];
		if (stats.now.total > 0) {
			const fill = statusTrack.createDiv({ cls: "ob-reader-stats-split-fill" });
			for (const status of statusOrder) {
				if (stats.now[status] <= 0) continue;
				const piece = fill.createDiv({ cls: `ob-reader-stats-hbar-piece ob-reader-stats-status-${status}` });
				toWords(piece, [status]);
				piece.setCssProps({ "--ob-reader-piece": String(stats.now[status]) });
			}
		}
		setTooltip(statusTrack, statusBreakdownLines(stats.now).join("\n"), { delay: TOOLTIP_DELAY_MS });

		const countsRow = nowSection.createDiv({ cls: "ob-reader-stats-words-counts" });
		const knownSpan = countsRow.createSpan({ cls: "ob-reader-stats-words-count-item" });
		knownSpan.createSpan({ cls: "ob-reader-stats-label", text: TEXTS.statusNames.known });
		knownSpan.createSpan({ cls: "ob-reader-stats-value", text: count(stats.now.known) });
		toWords(knownSpan, ["known"]);
		const learnSpan = countsRow.createSpan({ cls: "ob-reader-stats-words-count-item" });
		learnSpan.createSpan({ cls: "ob-reader-stats-label", text: TEXTS.statsWordsLearning });
		learnSpan.createSpan({ cls: "ob-reader-stats-value", text: count(stats.now.learning) });
		toWords(learnSpan, [...LEARNING_STATUSES]);
		setTooltip(countsRow, statusBreakdownLines(stats.now).join("\n"), { delay: TOOLTIP_DELAY_MS });

		// 2. Period tiles: Words saved + Became Known.
		const tiles = card.createDiv({ cls: "ob-reader-stats-words-tiles" });
		const savedTile = tiles.createDiv({ cls: "ob-reader-stats-words-tile" });
		savedTile.createDiv({ cls: "ob-reader-stats-words-tile-label", text: TEXTS.statsWordsSaved });
		savedTile.createDiv({ cls: "ob-reader-stats-words-tile-val", text: `+${count(stats.saved.total)}` });
		const savedTip = stats.saved.total > 0 ? statusBreakdownLines(stats.saved).join("\n") : TEXTS.statsNothing;
		setTooltip(savedTile, savedTip, { delay: TOOLTIP_DELAY_MS });

		const knownTile = tiles.createDiv({ cls: "ob-reader-stats-words-tile" });
		knownTile.createDiv({ cls: "ob-reader-stats-words-tile-label", text: TEXTS.statsWordsBecameKnown });
		const knownVal = knownTile.createDiv({ cls: "ob-reader-stats-words-tile-val is-known" });
		knownVal.setText(`★ ${count(stats.becameKnown)}`);
		const knownTipLines = [TEXTS.statsWordsMovedUp(stats.movedUp)];
		const readWordsText = formatWordsText(stats.wordsRead, stats.wordsEstimated);
		if (readWordsText !== null) knownTipLines.push(TEXTS.statsWordsReadLine(readWordsText));
		if (needsCountedSinceNote(range, stats.countedSince) && stats.countedSince !== null) {
			knownTipLines.push(TEXTS.statsWordsCountedSince(TEXTS.fullDay(stats.countedSince)));
		}
		setTooltip(knownTile, knownTipLines.join("\n"), { delay: TOOLTIP_DELAY_MS });

		// 3. Footer: [From ▾] → [To ▾] = N. The last pair chosen is remembered (the human's change: no pin).
		const foot = card.createDiv({ cls: "ob-reader-stats-card-foot ob-reader-stats-words-foot" });
		const pairRow = foot.createDiv({ cls: "ob-reader-stats-pair-controls" });
		const pair = this.plugin.settings.stats.statusPair;
		const choosePair = (chosenPair: StatusPair) => {
			this.plugin.settings.stats.statusPair = chosenPair;
			this.draw();
			void this.plugin.saveSettings();
		};
		const fromSel = pairRow.createEl("select", { cls: "ob-reader-stats-pair-select" });
		for (const s of STATUSES) fromSel.createEl("option", { value: s, text: TEXTS.statusNames[s] });
		fromSel.value = pair.from;
		fromSel.addEventListener("change", () => {
			choosePair({ ...pair, from: fromSel.value as Status });
		});

		pairRow.createSpan({ cls: "ob-reader-stats-pair-arrow", text: "→" });

		const toSel = pairRow.createEl("select", { cls: "ob-reader-stats-pair-select" });
		for (const s of STATUSES) toSel.createEl("option", { value: s, text: TEXTS.statusNames[s] });
		toSel.value = pair.to;
		toSel.addEventListener("change", () => {
			choosePair({ ...pair, to: toSel.value as Status });
		});

		const rightFoot = foot.createDiv({ cls: "ob-reader-stats-pair-right" });
		const n = pairCount(changes, chosen.code, range, pair.from, pair.to);
		const numEl = rightFoot.createSpan({ cls: "ob-reader-stats-value", text: count(n) });
		if (needsCountedSinceNote(range, stats.countedSince) && stats.countedSince !== null) {
			setTooltip(numEl, TEXTS.statsWordsCountedSince(TEXTS.fullDay(stats.countedSince)), { delay: TOOLTIP_DELAY_MS });
		}
	}

	// --- Helpers ---

	private metricLine(parent: HTMLElement, label: string, value: string, hint: string, under?: string): void {
		const el = parent.createSpan({ cls: "ob-reader-stats-item" });
		el.createSpan({ cls: "ob-reader-stats-label", text: label });
		el.createSpan({ cls: "ob-reader-stats-value", text: value });
		if (under !== undefined) el.createSpan({ cls: "ob-reader-stats-under", text: under });
		// The whole line in the hover too: in a narrow card the part in brackets may not fit.
		setTooltip(el, under === undefined ? hint : `${label} ${value} ${under}\n${hint}`, { delay: TOOLTIP_DELAY_MS });
	}

	private card(parent: HTMLElement, heading: string, hint?: string): HTMLElement {
		const card = parent.createDiv({ cls: "ob-reader-stats-card" });
		const el = card.createDiv({ cls: "ob-reader-stats-heading" });
		const span = el.createSpan({ text: heading });
		if (hint !== undefined) setTooltip(span, hint, { delay: TOOLTIP_DELAY_MS });
		return card;
	}

	private allShelfRecords(): [string, Readonly<FileRecord>][] {
		const away = this.plugin.fileRecords
			.awayBooks()
			.filter(([path]) => BOOK_FILE_EXTENSIONS.includes(fileType(path)));
		return [...this.vaultBooks(), ...away];
	}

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

// --- Pure Formatting Helpers ---

function kindLines(sums: { learning: number; reading: number; listening: number }): string[] {
	return TIME_KINDS.filter((kind) => sums[kind] > 0).map((kind) => TEXTS.statsTipLine(TEXTS.statsKinds[kind], time(sums[kind])));
}

function statusBreakdownLines(counts: StatusCounts): string[] {
	const order: SavedStatus[] = ["known", "learning-1", "learning-2", "learning-3", "ignored"];
	return order
		.filter((s) => counts[s] > 0)
		.map((s) => TEXTS.statsTipLine(TEXTS.statusNames[s], count(counts[s])));
}

function partName(part: PiecePart): string {
	if (part === "words") return TEXTS.statsCounted;
	if (part === "estimated") return TEXTS.statsEstimated;
	if (part === "pages") return TEXTS.statsBarShows.pages;
	return TEXTS.statsKinds[part];
}

function formatWordsText(words: number | null, estimated: number | null): string | null {
	if (words === null && (estimated ?? 0) === 0) return null;
	return TEXTS.statsWords(
		words === null ? null : count(words),
		estimated === null || estimated === 0 ? null : count(estimated),
	);
}

function languageMetric(line: LanguageLine, show: BarShow): number {
	if (show === "words") return (line.words ?? 0) + (line.wordsEstimated ?? 0);
	if (show === "pages") return line.pages;
	return line.time.total;
}

function formatLanguageMetric(line: LanguageLine, show: BarShow): string {
	if (show === "words") return formatWordsText(line.words, line.wordsEstimated) ?? TEXTS.noNumber;
	if (show === "pages") return line.pages === 0 ? TEXTS.noNumber : TEXTS.statsPagesShort(line.pages);
	return time(line.time.total);
}

function formatBookMetric(book: DayBook, choice: BarChoice): string {
	if (choice.show === "words") {
		const wText = formatWordsText(book.words === 0 ? null : book.words, book.wordsEstimated === 0 ? null : book.wordsEstimated);
		return wText === null ? TEXTS.statsWordsShort("0") : TEXTS.statsWordsShort(wText);
	}
	if (choice.show === "pages") return TEXTS.statsPagesShort(book.pages);
	return time(dayBookValue(book, choice));
}

function time(seconds: number): string {
	return TEXTS.statsTime(timeParts(seconds));
}

function count(value: number): string {
	return Math.round(value).toLocaleString("en-US");
}

function hour(value: number): string {
	return `${String(value).padStart(2, "0")}:00`;
}

function changeText(percent: number | null): string {
	if (percent === null) return TEXTS.noNumber;
	if (percent > 0) return `↑ ${percent}%`;
	if (percent < 0) return `↓ ${-percent}%`;
	return "0%";
}
