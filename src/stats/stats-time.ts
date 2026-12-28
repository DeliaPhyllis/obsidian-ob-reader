// The Statistics page's time (stage 11.5 step 8, spec §9.1, §9.2): By language,
// the comparison and the insights, with no Obsidian, so the tests can check them
// (tests/stats-time.test.ts).
//
// Rows come from plugin.statsRows() (the Reading log, the rows waiting in data.json, the sessions
// going on now). Time is a row's Seconds (a negative cell, a hand edit, counts as 0). Its kind is
// its View: Reader = Learning, Plain view = Reading, Audio = Listening. Total is every row's time,
// a row with a View Ob Reader doesn't know (a hand edit) too, as the number row's Total time.
// Reading while listening counts in both (GLOSSARY: Listening time).

import { VIEWS, type ReadRow } from "../records/reading-log.ts";
import { compareTitles } from "../shelf/shelf-list.ts";
import {
	type DayRange,
	comparisonRanges,
	daysBetween,
	inRange,
	isDay,
} from "./stats-periods.ts";

export const TIME_KINDS = ["learning", "reading", "listening"] as const;
export type TimeKind = (typeof TIME_KINDS)[number];

export interface TimeSums {
	learning: number; // seconds
	reading: number;
	listening: number;
	total: number;
}

export function timeKindOf(view: string): TimeKind | null {
	if (view === VIEWS.reader) return "learning";
	if (view === VIEWS.plainView) return "reading";
	if (view === VIEWS.audio) return "listening";
	return null;
}

export function rowsIn(rows: readonly ReadRow[], range: DayRange): ReadRow[] {
	return rows.filter((row) => inRange(row.date, range));
}

export function sumTime(rows: readonly ReadRow[]): TimeSums {
	const sums: TimeSums = { learning: 0, reading: 0, listening: 0, total: 0 };
	for (const row of rows) {
		const seconds = Math.max(0, row.seconds);
		const kind = timeKindOf(row.view);
		if (kind !== null) sums[kind] += seconds;
		sums.total += seconds;
	}
	return sums;
}

// --- By language: one line per language, for the period's rows ---

export interface LanguageLine {
	code: string; // "de"; the language's name when the row has no code
	name: string; // "Deutsch": the newest row's Language cell ("" = none)
	time: TimeSums;
	pages: number; // Pages read (an empty cell adds nothing)
	words: number | null; // Words read, counted; null = no row counted any
	wordsEstimated: number | null; // Words estimated (spec §4.4); null = none guessed
}

// A row's language, as By language and the bars' Language drop-down group them: its Language code,
// else its Language name.
export function languageKey(row: ReadRow): string {
	return row.languageCode || row.language;
}

// Most time first; the same time: by name.
export function byLanguage(rows: readonly ReadRow[]): LanguageLine[] {
	const groups = new Map<string, ReadRow[]>();
	for (const row of rows) {
		const key = languageKey(row);
		groups.set(key, [...(groups.get(key) ?? []), row]);
	}
	const lines = [...groups].map(([code, group]): LanguageLine => {
		const named = group.filter((row) => row.language !== "");
		return {
			code,
			name: named[named.length - 1]?.language ?? "",
			time: sumTime(group),
			pages: group.reduce((sum, row) => sum + Math.max(0, row.pages ?? 0), 0),
			words: sumOrNull(group.map((row) => row.words)),
			wordsEstimated: sumOrNull(group.map((row) => row.wordsEstimated)),
		};
	});
	return lines.sort((a, b) => b.time.total - a.time.total || a.name.localeCompare(b.name));
}

// --- Time by book (stage 11.5 step 10, spec §9.3): one line per book/note in the period ---

export interface BookLine {
	file: string;
	time: TimeSums;
	share: number; // whole % of total time in the period (0–100)
	pages: number;
	words: number | null;
	wordsEstimated: number | null;
}

// Most time first; the same time: most pages, then by path.
export function booksInPeriod(rows: readonly ReadRow[]): BookLine[] {
	const groups = new Map<string, ReadRow[]>();
	for (const row of rows) {
		if (row.file === "") continue;
		groups.set(row.file, [...(groups.get(row.file) ?? []), row]);
	}
	const totals = [...groups].map(([file, group]) => ({
		file,
		time: sumTime(group),
		pages: group.reduce((sum, row) => sum + Math.max(0, row.pages ?? 0), 0),
		words: sumOrNull(group.map((row) => row.words)),
		wordsEstimated: sumOrNull(group.map((row) => row.wordsEstimated)),
	}));
	const allTime = totals.reduce((sum, item) => sum + item.time.total, 0);
	return totals
		.map((item): BookLine => ({
			...item,
			share: allTime <= 0 ? 0 : Math.round((item.time.total / allTime) * 100),
		}))
		.sort((a, b) => b.time.total - a.time.total || b.pages - a.pages || a.file.localeCompare(b.file));
}

// --- The comparison: this week vs last week, this month vs last month (both up to the same day) ---

export interface Change {
	now: number; // seconds
	before: number;
	percent: number | null; // whole %, + up / − down; null when "before" had no time
}

export function comparison(rows: readonly ReadRow[], today: string): { week: Change; month: Change } {
	const ranges = comparisonRanges(today);
	const change = ([now, before]: [DayRange, DayRange]): Change => {
		const nowSeconds = sumTime(rowsIn(rows, now)).total;
		const beforeSeconds = sumTime(rowsIn(rows, before)).total;
		const percent = beforeSeconds === 0 ? null : Math.round(((nowSeconds - beforeSeconds) / beforeSeconds) * 100);
		return { now: nowSeconds, before: beforeSeconds, percent };
	};
	return { week: change(ranges.week), month: change(ranges.month) };
}

// --- Insights (spec §9.1) ---

// Best day: the day with the most time in the rows given (the period's). The same time: the later day.
export function bestDay(rows: readonly ReadRow[]): { day: string; seconds: number } | null {
	const days = new Map<string, number>();
	for (const row of rows) if (isDay(row.date)) days.set(row.date, (days.get(row.date) ?? 0) + Math.max(0, row.seconds));
	let best: { day: string; seconds: number } | null = null;
	for (const [day, seconds] of days) {
		if (seconds === 0) continue;
		if (best === null || seconds > best.seconds || (seconds === best.seconds && day > best.day)) best = { day, seconds };
	}
	return best;
}

// Peak hours: the hour of the day (0–23) with the most time, by each row's Start (a session counts in
// the hour it started). The same time: the earlier hour.
export function peakHour(rows: readonly ReadRow[]): { hour: number; seconds: number } | null {
	const hours = new Array<number>(24).fill(0);
	for (const row of rows) {
		const match = /^(\d{1,2}):\d{2}$/.exec(row.start);
		const hour = match ? Number(match[1]) : NaN;
		if (hour >= 0 && hour <= 23) hours[hour] = (hours[hour] ?? 0) + Math.max(0, row.seconds);
	}
	let best: { hour: number; seconds: number } | null = null;
	hours.forEach((seconds, hour) => {
		if (seconds > 0 && (best === null || seconds > best.seconds)) best = { hour, seconds };
	});
	return best;
}

export const IDLE_DAYS = 14; // spec §9.1 (Claude's detail)

export interface IdleBook {
	path: string;
	lastDay: string | null; // the newest Reading log row's Date, any View; null = none
	days: number | null; // days since then
}

// Idle books: the books in the Reading state ("reading": the paths given) not opened for 14 days or
// more, by every row (all time, any View), the longest idle first. A book with no row at all is idle
// too (it was opened before the Reading log knew it). Not by the period: it's about now.
export function idleBooks(rows: readonly ReadRow[], reading: readonly string[], today: string): IdleBook[] {
	const last = new Map<string, string>();
	for (const row of rows) {
		if (!isDay(row.date)) continue;
		const known = last.get(row.file);
		if (known === undefined || row.date > known) last.set(row.file, row.date);
	}
	const idle: IdleBook[] = [];
	for (const path of reading) {
		const lastDay = last.get(path) ?? null;
		const days = lastDay === null ? null : daysBetween(lastDay, today);
		if (days === null || days >= IDLE_DAYS) idle.push({ path, lastDay, days });
	}
	return idle.sort((a, b) => (b.days ?? Infinity) - (a.days ?? Infinity) || a.path.localeCompare(b.path));
}

// The Idle books window's sort (release 1.14.1, spec §4): by days idle or by Title (the Shown name), each
// both ways, with the Shelf's rules (shelf-list.ts): choosing a sort starts it in its natural
// direction, and equal days go by Title, A → Z. Days idle go by when you left the book, so the words are the
// Shelf's "Oldest first" / "Newest first"; "never" (no row) is the oldest.
export const IDLE_SORT_KEYS = ["idle", "title"] as const;
export type IdleSortKey = (typeof IDLE_SORT_KEYS)[number];

export interface IdleSort {
	key: IdleSortKey;
	descending: boolean; // newest first (the fewest days idle), Z → A
}

export function naturalIdleSort(key: IdleSortKey): IdleSort {
	return { key, descending: false }; // the longest idle on top; A → Z
}

export function sortIdle(books: readonly IdleBook[], sort: IdleSort, nameOf: (path: string) => string): IdleBook[] {
	const way = sort.descending ? -1 : 1;
	const byTitle = (a: IdleBook, b: IdleBook) =>
		compareTitles({ title: nameOf(a.path), path: a.path }, { title: nameOf(b.path), path: b.path });
	return [...books].sort((a, b) => {
		if (sort.key === "title") return way * byTitle(a, b);
		if (a.days === b.days) return byTitle(a, b);
		return way * ((a.days ?? Infinity) > (b.days ?? Infinity) ? -1 : 1);
	});
}

// --- Helpers ---

function sumOrNull(values: (number | null)[]): number | null {
	const counted = values.filter((value): value is number => value !== null);
	return counted.length === 0 ? null : counted.reduce((sum, value) => sum + Math.max(0, value), 0);
}
