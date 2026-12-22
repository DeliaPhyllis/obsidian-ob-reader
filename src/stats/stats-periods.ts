// The Statistics page's periods (时间段) and the days they cover (stage 11.5 step 8, spec §9.1, §9.2),
// with no Obsidian, so the tests can check them (tests/stats-periods.test.ts).
//
// Every day is a "2026-12-22" string (the Reading log's Date column; the day a session started).
// Day sums are worked out in UTC, so a summer-time change can't skip or repeat a day.
// A range has a first and a last day, both counted; "from: null" = no first day (All time).
// - The period picker (the human's changes in step 8, spec §9.1): calendar periods, as in Bookshelf
//   and StoryGraph. A drop-down Day | Week | Month | Year | All time | Custom, then ‹ [from] [to] ›.
//   Day … Year: a date picked in either box jumps to the period around that day; ‹ › step one period.
//   Custom: the two dates as picked (swapped if the wrong way round); ‹ › step by the range's length.
//   Weeks are Monday to Sunday. › stops once the range reaches today.
// - The time ledger's rows: Today / This week (from Monday) / This month (from the 1st) / This year
//   (from 1 January) / All time.
// - The comparison: this week so far vs last week up to the same weekday; this month so far vs last
//   month up to the same day (the 31st compares with the last day of a shorter month). Both "up to
//   the same day", so a Monday doesn't look like a bad week (Claude's detail, rule 1: one way for both).

export const UNITS = ["day", "week", "month", "year", "all", "custom"] as const;
export type PeriodUnit = (typeof UNITS)[number];

export const LEDGER_ROWS = ["today", "week", "month", "year", "all"] as const;
export type LedgerRow = (typeof LEDGER_ROWS)[number];

export interface DayRange {
	from: string | null; // the first day; null = no first day
	to: string; // the last day
}

// data.json → a unit. Anything else: All time (at first).
export function unitFrom(saved: unknown): PeriodUnit {
	return UNITS.find((unit) => unit === saved) ?? "all";
}

// data.json → a Custom range, or null when there's none (then Custom starts on this month).
export function customFrom(saved: unknown): { from: string; to: string } | null {
	const data = (saved ?? {}) as { from?: unknown; to?: unknown };
	if (typeof data.from !== "string" || typeof data.to !== "string") return null;
	if (!isDay(data.from) || !isDay(data.to)) return null;
	return customRange(data.from, data.to);
}

// The period of a unit around a day: the day itself, its week (Monday–Sunday), month or year.
// All time: no first day, up to "day". Custom has no period of its own: this month (a start).
export function periodAround(unit: PeriodUnit, day: string): DayRange {
	const [year, month] = partsOf(day);
	switch (unit) {
		case "day":
			return { from: day, to: day };
		case "week": {
			const monday = mondayOf(day);
			return { from: monday, to: addDays(monday, 6) };
		}
		case "month":
		case "custom":
			return { from: dayString(year, month, 1), to: dayString(year, month, daysInMonth(year, month)) };
		case "year":
			return { from: dayString(year, 1, 1), to: dayString(year, 12, 31) };
		case "all":
			return { from: null, to: day };
	}
}

// A Custom range from two picked days, the earlier first.
export function customRange(a: string, b: string): { from: string; to: string } {
	return a <= b ? { from: a, to: b } : { from: b, to: a };
}

// ‹ (by = −1) or › (by = +1): the period before or after. Day … Year: the unit's period around the
// day one before the first or one after the last. Custom: the same number of days, moved.
// All time doesn't move.
export function stepPeriod(unit: PeriodUnit, range: DayRange, by: -1 | 1): DayRange {
	if (range.from === null || unit === "all") return range;
	if (unit === "custom") {
		const days = daysBetween(range.from, range.to) + 1;
		return { from: addDays(range.from, by * days), to: addDays(range.to, by * days) };
	}
	return periodAround(unit, by < 0 ? addDays(range.from, -1) : addDays(range.to, 1));
}

// › is off once the range reaches today (nothing to see after it).
export function canStepLater(range: DayRange, today: string): boolean {
	return range.from !== null && range.to < today;
}

export function ledgerRange(row: LedgerRow, today: string): DayRange {
	switch (row) {
		case "today":
			return { from: today, to: today };
		case "week":
			return { from: mondayOf(today), to: today };
		case "month":
			return { from: `${today.slice(0, 7)}-01`, to: today };
		case "year":
			return { from: `${today.slice(0, 4)}-01-01`, to: today };
		case "all":
			return { from: null, to: today };
	}
}

// The comparison's four ranges (see the top of this file).
export function comparisonRanges(today: string): { week: [DayRange, DayRange]; month: [DayRange, DayRange] } {
	const monday = mondayOf(today);
	const [year, month, day] = partsOf(today);
	const lastMonthYear = month === 1 ? year - 1 : year;
	const lastMonth = month === 1 ? 12 : month - 1;
	const lastDay = Math.min(day, daysInMonth(lastMonthYear, lastMonth));
	return {
		week: [
			{ from: monday, to: today },
			{ from: addDays(monday, -7), to: addDays(today, -7) },
		],
		month: [
			{ from: `${today.slice(0, 7)}-01`, to: today },
			{ from: dayString(lastMonthYear, lastMonth, 1), to: dayString(lastMonthYear, lastMonth, lastDay) },
		],
	};
}

// Is a day in a range? A Date that isn't a real day ("", a hand-typed word) is only in All time.
export function inRange(day: string, range: DayRange): boolean {
	if (range.from === null) return true;
	if (!isDay(day)) return false;
	return day >= range.from && day <= range.to;
}

// --- Days ---

export function isDay(value: string): boolean {
	return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

// "2026-12-22" + 3 → "2026-12-25"; − 1 → "2026-12-21".
export function addDays(day: string, days: number): string {
	const [year, month, date] = partsOf(day);
	const moved = new Date(Date.UTC(year, month - 1, date + days));
	return dayString(moved.getUTCFullYear(), moved.getUTCMonth() + 1, moved.getUTCDate());
}

export function dayBefore(day: string): string {
	return addDays(day, -1);
}

// The Monday of a day's week (a week starts on Monday). A Monday is its own.
export function mondayOf(day: string): string {
	const [year, month, date] = partsOf(day);
	const weekday = new Date(Date.UTC(year, month - 1, date)).getUTCDay(); // 0 = Sunday
	return addDays(day, -((weekday + 6) % 7));
}

// Whole days from one day to a later one: "2026-12-08" → "2026-12-22" = 14.
export function daysBetween(from: string, to: string): number {
	const [y1, m1, d1] = partsOf(from);
	const [y2, m2, d2] = partsOf(to);
	return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

function partsOf(day: string): [number, number, number] {
	const [year, month, date] = day.split("-").map(Number);
	return [year ?? 0, month ?? 1, date ?? 1];
}

function daysInMonth(year: number, month: number): number {
	return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function dayString(year: number, month: number, date: number): string {
	return `${year}-${String(month).padStart(2, "0")}-${String(date).padStart(2, "0")}`;
}
