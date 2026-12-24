// The Statistics page's two charts (stage 11.5 step 9, spec §9.2 second half): the time bars and the
// heatmap (热力图), with no Obsidian, so the tests can check them (tests/stats-chart.test.ts).
// stats-view.ts draws both from what these give.
//
// The time bars follow the period picker's range:
// - one bar per day while the range is 62 days or shorter (BAR_DAYS_UP_TO: Week, Month, a Custom of
//   up to about two months); one bar per calendar month when it's longer (Year, All time, a longer
//   Custom). 62 = the longest two months in a row (July + August).
// - A month bar at the range's edge covers only the range's days in it.
// - Each bar is split into Learning / Reading / Listening (by View, as stats-time.ts sumTime and timeKindOf), bottom up in
//   that order. Rows with a View Ob Reader doesn't know (a hand edit) aren't in a bar.
// - Drop-downs choose what the bars show (BarChoice): Time / Words read / Pages read, one kind, one
//   language.
// - The chart's top is a round time just over the tallest bar (scaleTop), so the grey lines say
//   "30 min" or "2 h", not "37 min".
//
// The heatmap: see its part below.

import type { ReadRow } from "../records/reading-log.ts";
import { type DayRange, addDays, daysBetween, isDay, periodAround, weekdayOf } from "./stats-periods.ts";
import { TIME_KINDS, type TimeKind, type TimeSums, languageKey, rowsIn, sumTime } from "./stats-time.ts";

// --- The time bars ---

export const BAR_DAYS_UP_TO = 62;

export type BarStep = "day" | "month";

export interface Bar {
	from: string; // its first day ("2026-12-15")
	to: string; // its last day (the same for a day bar)
	time: TimeSums;
	words: number; // Words read, counted
	wordsEstimated: number; // Words estimated (spec §4.4)
	pages: number; // Pages read
}

// What the bars show (A, the human's wish in step 9: a drop-down instead of a table): Time, Words
// read or Pages read; for Time, all three kinds or one; all languages or one (its key: the
// Language code, else the name, as By language groups them). Remembered in data.json.
export const BAR_SHOWS = ["time", "words", "pages"] as const;
export type BarShow = (typeof BAR_SHOWS)[number];
export const BAR_KINDS = ["all", ...TIME_KINDS] as const;
export type BarKind = (typeof BAR_KINDS)[number];

export interface BarChoice {
	show: BarShow;
	kind: BarKind;
	language: string; // "" = all languages
}

export function barChoiceFrom(saved: unknown): BarChoice {
	const data = (saved ?? {}) as Partial<Record<keyof BarChoice, unknown>>;
	return {
		show: BAR_SHOWS.find((show) => show === data.show) ?? "time",
		kind: BAR_KINDS.find((kind) => kind === data.kind) ?? "all",
		language: typeof data.language === "string" ? data.language : "",
	};
}

export function barStepFor(range: DayRange, rows: readonly ReadRow[]): BarStep {
	const from = range.from ?? firstDay(rows);
	if (from === null) return "day";
	return daysBetween(from, range.to) + 1 <= BAR_DAYS_UP_TO ? "day" : "month";
}

// Every bar of the range, empty ones too (so the days or months stay in their places), oldest first.
// Up to 62 days: one bar per day (7 weekday bars for a Week, 28–31 daily bars for a Month).
// Past 62 days: one bar per calendar month (12 monthly bars Jan–Dec for a Year; clipped to the
// range's edges for Custom or All time). All time with no rows: no bars.
export function timeBars(rows: readonly ReadRow[], range: DayRange, language = ""): { step: BarStep; bars: Bar[] } {
	const step = barStepFor(range, rows);
	const from = range.from ?? firstDay(rows);
	if (from === null || from > range.to) return { step, bars: [] };
	const inside = rowsIn(rows, { from, to: range.to }).filter((row) => language === "" || languageKey(row) === language);
	const bars: Bar[] = [];
	if (step === "day") {
		for (let day = from; day <= range.to; day = addDays(day, 1)) {
			bars.push(barOf(day, day, inside.filter((row) => row.date === day)));
		}
		return { step, bars };
	}
	for (let monthStart = `${from.slice(0, 7)}-01`; monthStart <= range.to; ) {
		const monthEnd = periodAround("month", monthStart).to;
		const barFrom = monthStart < from ? from : monthStart;
		const barTo = monthEnd > range.to ? range.to : monthEnd;
		bars.push(barOf(barFrom, barTo, inside.filter((row) => row.date >= barFrom && row.date <= barTo)));
		monthStart = addDays(monthEnd, 1);
	}
	return { step, bars };
}

// One bar (or one heatmap day): the rows' numbers added up.
function barOf(from: string, to: string, group: readonly ReadRow[]): Bar {
	return {
		from,
		to,
		time: sumTime(group),
		words: sumOf(group.map((row) => row.words)),
		wordsEstimated: sumOf(group.map((row) => row.wordsEstimated)),
		pages: sumOf(group.map((row) => row.pages)),
	};
}

// A bar's pieces, bottom up, as chosen: Time = Learning, Reading, Listening (or the one kind);
// Words read = counted, then estimated (≈) on top; Pages read = one piece.
export type PiecePart = TimeKind | "words" | "estimated" | "pages";

export function barPieces(bar: Bar, choice: BarChoice): { part: PiecePart; value: number }[] {
	if (choice.show === "words") {
		return [
			{ part: "words" as const, value: bar.words },
			{ part: "estimated" as const, value: bar.wordsEstimated },
		];
	}
	if (choice.show === "pages") return [{ part: "pages", value: bar.pages }];
	return TIME_KINDS.filter((kind) => choice.kind === "all" || choice.kind === kind).map((kind) => ({ part: kind, value: bar.time[kind] }));
}

// A bar's height as chosen.
export function barTotal(bar: Bar, choice: BarChoice): number {
	return barPieces(bar, choice).reduce((sum, piece) => sum + piece.value, 0);
}

// The round times the chart's top can be (seconds): 10 min … 1 h 30 min, then whole hours. Each
// one's half (the middle grey line) is round too: no 15 or 45 min, whose half is 7.5 or 22.5 min.
const SCALE_TOPS = [600, 1200, 1800, 3600, 5400];

// The chart's top: just over the tallest bar, round, and its half round too. Time: 10 min … 1 h
// 30 min, then an even number of hours; nothing: 30 min. Words and pages: 2, 4, 6, 8 or 10 × 1,
// 10, 100 …; nothing: 10.
export function scaleTop(tallest: number, show: BarShow): number {
	if (show === "time") {
		if (tallest <= 0) return 1800;
		return SCALE_TOPS.find((top) => top >= tallest) ?? Math.ceil(tallest / 7200) * 7200;
	}
	if (tallest <= 0) return 10;
	let power = 1;
	while (power * 10 < tallest) power *= 10;
	return ([2, 4, 6, 8, 10].map((n) => n * power).find((top) => top >= tallest) ?? 10 * power);
}

// The days under the bars: every bar up to 12 (7 weekdays for a Week, 12 months for a Year),
// else every 2nd, 3rd … bar's so about 8 show (always the first one).
export const ALL_BAR_LABELS_UP_TO = 12;
export const MOST_DAY_LABELS = 8;

export function labelled(index: number, count: number): boolean {
	if (count <= ALL_BAR_LABELS_UP_TO) return true;
	return index % Math.ceil(count / MOST_DAY_LABELS) === 0;
}

// --- The heatmap ---

// A Month calendar (Monday first) and a Year grid side by side, always whole calendar periods (the
// human's change in step 9: never a rolling "last 52 weeks"). Which ones: around heatAnchor, so ‹ ›
// moves them too. They follow the bars' choice: a day's number is what its bar would show (Time, one
// kind, Words read, Pages read; one language), and the shades are quarters of the round top over the
// busiest day (scaleTop), so one rule fits minutes, words and pages alike.
// The Year's days are in order, no weekdays: columns of 5 days from 1 January.
export const SHADES = 4;
export type Shade = 0 | 1 | 2 | 3 | 4;

// 0 = nothing; 1 = up to a quarter of the top, … 4 = over three quarters.
export function shadeOf(value: number, top: number): Shade {
	if (value <= 0) return 0;
	return Math.min(SHADES, Math.max(1, Math.ceil((value / top) * SHADES))) as Shade;
}

export interface HeatDay {
	day: string;
	value: number; // what the bars show for this day (seconds, words or pages)
	shade: Shade;
	future: boolean; // after today: drawn as an empty outline, nothing to click
}

// Every day of the range in order, and the top the shades are quarters of.
// Pass "sharedTop" so a Month calendar and a Year grid sharing one legend use the same top scale.
export function heatDays(
	rows: readonly ReadRow[],
	whole: DayRange,
	today: string,
	choice: BarChoice,
	sharedTop?: number,
): { days: HeatDay[]; top: number } {
	const range = { from: whole.from ?? whole.to, to: whole.to };
	const byDay = new Map<string, ReadRow[]>();
	for (const row of rowsIn(rows, range)) {
		if (choice.language !== "" && languageKey(row) !== choice.language) continue;
		byDay.set(row.date, [...(byDay.get(row.date) ?? []), row]);
	}
	const values: { day: string; value: number }[] = [];
	for (let day = range.from; day <= range.to; day = addDays(day, 1)) {
		values.push({ day, value: barTotal(barOf(day, day, byDay.get(day) ?? []), choice) });
	}
	const top = sharedTop ?? scaleTop(Math.max(0, ...values.map((day) => day.value)), choice.show);
	return { days: values.map(({ day, value }) => ({ day, value, shade: shadeOf(value, top), future: day > today })), top };
}

export const CALENDAR_COLUMNS = 7;
export const CALENDAR_LINES = 6;
export const CALENDAR_CELLS = CALENDAR_COLUMNS * CALENDAR_LINES; // 42 fixed slots: 4-, 5- and 6-week months take the same height

// A 7-column Monday-first calendar month (42 slots; null before the 1st and after the month's end).
export function monthCalendar(
	rows: readonly ReadRow[],
	monthDay: string,
	today: string,
	choice: BarChoice,
	sharedTop?: number,
): { range: { from: string; to: string }; cells: (HeatDay | null)[]; top: number } {
	const whole = periodAround("month", monthDay);
	const range = { from: whole.from ?? monthDay, to: whole.to };
	const { days, top } = heatDays(rows, range, today, choice, sharedTop);
	const offset = weekdayOf(range.from); // Monday = 0 … Sunday = 6
	const cells: (HeatDay | null)[] = new Array<HeatDay | null>(CALENDAR_CELLS).fill(null);
	days.forEach((day, i) => {
		if (offset + i < CALENDAR_CELLS) cells[offset + i] = day;
	});
	return { range, cells, top };
}

// The day the heatmaps follow: the period's last day, or today while the period is still running
// (a week that ends in January still shows December until January comes; a Year shows this month).
// A period wholly after today (a date jumped to): its last day.
export function heatAnchor(range: DayRange, today: string): string {
	const running = range.to > today && (range.from === null || range.from <= today);
	return running ? today : range.to;
}

export const YEAR_LINES = 5; // the human's change: no month names, square boxes filling the width (styles.css uses 73 / 5)

// How many columns a Year needs: 365 days → 73.
export function heatColumns(days: number): number {
	return Math.ceil(days / YEAR_LINES);
}

// The place of the day at "index" (0 = 1 January): columns top to bottom, left to right.
export function heatPlace(index: number): { line: number; column: number } {
	return { line: index % YEAR_LINES, column: Math.floor(index / YEAR_LINES) };
}

// --- A day's books (a click on the heatmap) ---

export const MAX_DAY_BOOK_CHIPS = 3;
export const MAX_CARD_ROWS = 5;

export interface DayBook {
	file: string;
	time: TimeSums;
	words: number;
	wordsEstimated: number;
	pages: number;
}

export function dayBookValue(book: DayBook, choice: BarChoice): number {
	if (choice.show === "words") return book.words + book.wordsEstimated;
	if (choice.show === "pages") return book.pages;
	return choice.kind === "all" ? book.time.total : book.time[choice.kind];
}

// The files read on a day, sorted by the active metric (or total time) most first; a file with
// nothing of what's shown (no Listening, say) is left out.
export function dayBooks(
	rows: readonly ReadRow[],
	day: string,
	choice: BarChoice = { show: "time", kind: "all", language: "" },
): DayBook[] {
	const groups = new Map<string, ReadRow[]>();
	for (const row of rows) {
		if (row.date !== day) continue;
		if (choice.language !== "" && languageKey(row) !== choice.language) continue;
		groups.set(row.file, [...(groups.get(row.file) ?? []), row]);
	}
	return [...groups]
		.map(([file, group]): DayBook => ({
			file,
			time: sumTime(group),
			words: sumOf(group.map((row) => row.words)),
			wordsEstimated: sumOf(group.map((row) => row.wordsEstimated)),
			pages: sumOf(group.map((row) => row.pages)),
		}))
		.filter((book) => dayBookValue(book, choice) > 0)
		.sort((a, b) => dayBookValue(b, choice) - dayBookValue(a, choice) || b.time.total - a.time.total || a.file.localeCompare(b.file));
}

// --- Helpers ---

function firstDay(rows: readonly ReadRow[]): string | null {
	let first: string | null = null;
	for (const row of rows) if (isDay(row.date) && (first === null || row.date < first)) first = row.date;
	return first;
}

// Empty cells add nothing; a negative one (a hand edit) counts as 0.
function sumOf(values: (number | null)[]): number {
	return values.reduce<number>((sum, value) => sum + Math.max(0, value ?? 0), 0);
}

