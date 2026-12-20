// The Statistics part's number row (统计数字行, stage 11.5 step 5, spec §7): the rules, with no
// Obsidian, so the tests can check them (tests/stats-numbers.test.ts).
//
// Six numbers, all time, worked out each time the part is drawn (nothing is saved ahead, spec §1):
// - Total time: every row's Seconds (Learning + Reading + Listening time).
// - Today: the Seconds of today's rows (by the row's Date: the day the session started).
// - Active days: days with at least one row. (Step 5: not "a row with time", as spec §7 first said:
//   rows from before stage 11.5 with Minutes 0 have Seconds 0, but they were real sessions under
//   30 seconds. Ob Reader never writes a row with nothing in it.)
// - Streak (连续天数): days in a row with a row, up to today; if there's none today yet, up to
//   yesterday (so the streak doesn't drop to 0 in the morning).
// - Sessions · avg: how many rows, and their average Seconds.
// - Read / on Shelf: Shelf books with at least one Reading log row / all Shelf books. The caller
//   gives every book the Shelf shows a card for, grey cards (books Not in this vault) too: the
//   human's choice in step 5 (spec §7 first left them out), so it matches the Shelf's "23 books".
// Rows come from logRows (shelf-numbers.ts): the file, the rows waiting in data.json, and the
// sessions going on now (withOpenSessions). Seconds: readLogRows already gives Minutes × 60 when a
// row's Seconds cell is empty or not a number (spec §2.2). A negative cell (a hand edit) counts as 0.

import type { ReadRow } from "../records/reading-log.ts";

// The six numbers, in the order they're drawn (their labels: TEXTS.statsLabels).
export const STATS_TILES = ["total", "today", "activeDays", "streak", "sessions", "read"] as const;
export type StatsTile = (typeof STATS_TILES)[number];

export interface StatsNumbers {
	totalSeconds: number;
	todaySeconds: number;
	activeDays: number;
	streak: number; // days
	sessions: number; // rows
	averageSeconds: number; // whole seconds; 0 with no rows
	readBooks: number;
	shelfBooks: number;
	empty: boolean; // no row at all: the part shows the one line under the zeros
}

// "today": "2026-12-20", by the computer's calendar (todayString). "shelfPaths": every Shelf book,
// grey cards too, by path.
export function statsNumbers(rows: readonly ReadRow[], shelfPaths: readonly string[], today: string): StatsNumbers {
	let totalSeconds = 0;
	let todaySeconds = 0;
	const days = new Set<string>();
	const files = new Set<string>();
	for (const row of rows) {
		const seconds = Math.max(0, row.seconds);
		totalSeconds += seconds;
		if (row.date === today) todaySeconds += seconds;
		if (isDay(row.date)) days.add(row.date);
		files.add(row.file);
	}
	const sessions = rows.length;
	return {
		totalSeconds,
		todaySeconds,
		activeDays: days.size,
		streak: streakOf(days, today),
		sessions,
		averageSeconds: sessions === 0 ? 0 : Math.round(totalSeconds / sessions),
		readBooks: shelfPaths.filter((path) => files.has(path)).length,
		shelfBooks: shelfPaths.length,
		empty: sessions === 0,
	};
}

// Days in a row with reading, ending today, or yesterday when today has none yet.
export function streakOf(days: ReadonlySet<string>, today: string): number {
	if (!isDay(today)) return 0;
	let day = days.has(today) ? today : dayBefore(today);
	let streak = 0;
	while (days.has(day)) {
		streak += 1;
		day = dayBefore(day);
	}
	return streak;
}

// --- Time words (spec §7): "3 h 27 min", "12 min", "45 s" ---
// The words themselves are in the text sets (TEXTS.statsTime); this says which shape a time has.
// Under a minute: seconds. Else whole minutes (rounded), and from 60 minutes on hours and minutes.
// 0 is "0 min" (a time you haven't had yet, not a 0-second session).

export type TimeParts =
	| { kind: "seconds"; seconds: number } // 1–59
	| { kind: "minutes"; minutes: number } // 0–59
	| { kind: "hours"; hours: number; minutes: number }; // minutes 0–59

export function timeParts(seconds: number): TimeParts {
	const whole = Math.max(0, Math.round(seconds));
	if (whole === 0) return { kind: "minutes", minutes: 0 };
	if (whole < 60) return { kind: "seconds", seconds: whole };
	const minutes = Math.round(whole / 60);
	if (minutes < 60) return { kind: "minutes", minutes };
	return { kind: "hours", hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

// --- Helpers ---

function isDay(value: string): boolean {
	return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

// The day before "2026-12-01" is "2026-11-30" (worked out in UTC, so a summer-time change can't
// skip or repeat a day).
export function dayBefore(day: string): string {
	const [year, month, date] = day.split("-").map(Number);
	const before = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (date ?? 1) - 1));
	const m = String(before.getUTCMonth() + 1).padStart(2, "0");
	const d = String(before.getUTCDate()).padStart(2, "0");
	return `${before.getUTCFullYear()}-${m}-${d}`;
}
