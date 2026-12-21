// A Book card's numbers (stage 2b, spec §4.1, §11): the rules, with no Obsidian, so the tests can
// check them (tests/shelf-numbers.test.ts).
//
// - Reading progress: from Plain view's Bookmark only, by Plain view's own rule (progressPercent),
//   so the card always says what the Progress line says.
// - Reading time and the Last read day: added up from the Reading log each time the Shelf is drawn,
//   never kept as running totals. The log is the one place the truth lives, so a row you deleted
//   by hand is simply not counted any more.
//   - Reading time = the Seconds of the book's "Plain view" rows (Reader rows are Learning time),
//     in whole minutes (stage 11.5: before, their Minutes).
//   - Last read day = the newest Date of the book's "Plain view" rows (stage 3, spec §11.1: before,
//     rows from either view).
//   - Rows not in the file yet count too: rows waiting in data.json, and the sessions going on now.
// - Stage 3, "Show LWT progress" (spec §11.1): the same strip with the Reader's numbers instead.
//   LWT progress from the Reader's Bookmark (same rule: rounded down, 100% only at the very end),
//   Learning time = the "Reader" rows' Seconds, Last studied day = the newest "Reader" row.

import { type ReadRow, type Rename, VIEWS, readLogRows } from "../records/reading-log.ts";
import { type LogRow, type SessionSnapshot, rowFrom, worthKeeping } from "../records/reading-session.ts";
import type { FileRecord, PlainViewBookmark } from "../records/file-records";
import { isComicBookmark, isReaderBookmark } from "../reader/reader-bookmark.ts";
import { barFraction, progressPercent } from "../books/plain-moving.ts";
import type { DateOrder } from "../dates";

// What the Reading log says about one book.
export interface BookReading {
	minutes: number | null; // Reading time (Plain view rows). null: no Plain view row at all
	lastDay: string | null; // Last read day, "2026-12-04" (Plain view rows). null: never read there
	learningMinutes: number | null; // Learning time (Reader rows). null: no Reader row at all
	lastStudied: string | null; // Last studied day (Reader rows). null: never read in the Reader
}

// --- Adding up the Reading log (spec §11.2) ---

// Every row of the log: the rows in the file (renames still waiting applied), then the rows waiting
// in data.json. "text": the file (null = no file). A broken file gives only the waiting rows
// (2a's rule 6: it can't be read). Waiting rows already have their new paths (renameFile).
export function logRows(text: string | null, waiting: LogRow[], renames: Rename[], computerOrder: DateOrder): ReadRow[] {
	const fromWaiting = waiting.map(({ date, start, minutes, seconds, file, view }) => ({ date, start, minutes, seconds, file, view }));
	if (text === null) return fromWaiting;
	const read = readLogRows(text, renames, computerOrder);
	if ("problem" in read) return fromWaiting;
	return [...read, ...fromWaiting];
}

// "rows": logRows(); "open": the sessions going on now (their last snapshot), added as the row they
// would become. A session that is in the file already (the same Date, Start, File and View, after
// Obsidian quit) is there once. Stage 11.5 step 5: the Statistics part uses it too.
export function withOpenSessions(rows: ReadRow[], open: SessionSnapshot[]): ReadRow[] {
	const all: ReadRow[] = [...rows];
	for (const snapshot of open) {
		const row = rowFrom(snapshot);
		if (worthKeeping(row)) all.push(row);
	}
	const seen = new Set<string>();
	return all.filter((row) => {
		const key = JSON.stringify([row.date, row.start, row.file, row.view]);
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}

// Each book's numbers, by its path, from withOpenSessions(). Stage 11.5 step 7: the rows' Seconds
// are added up (not their Minutes, which are 0 for a session under 30 seconds), then rounded to
// whole minutes once, the way the Statistics tab rounds (timeParts), so a card's time matches it.
export function addUpReading(rows: ReadRow[], open: SessionSnapshot[]): Map<string, BookReading> {
	const books = new Map<string, BookReading>();
	for (const row of withOpenSessions(rows, open)) {
		const book = books.get(row.file) ?? { minutes: null, lastDay: null, learningMinutes: null, lastStudied: null };
		const seconds = Math.max(0, row.seconds);
		if (row.view === VIEWS.plainView) {
			book.minutes = (book.minutes ?? 0) + seconds; // seconds until the end of the loop
			book.lastDay = newer(book.lastDay, row.date);
		} else if (row.view === VIEWS.reader) {
			book.learningMinutes = (book.learningMinutes ?? 0) + seconds;
			book.lastStudied = newer(book.lastStudied, row.date);
		}
		books.set(row.file, book);
	}
	const toMinutes = (seconds: number | null) => (seconds === null ? null : Math.round(seconds / 60));
	for (const book of books.values()) {
		book.minutes = toMinutes(book.minutes);
		book.learningMinutes = toMinutes(book.learningMinutes);
	}
	return books;
}

// --- Reading progress (spec §11.1) ---

// The card's % and the bar's length (0–1), from Plain view's Bookmark. null: no Reading progress
// (no Bookmark, or a comic's Bookmark from before 2b, with no fraction yet).
export function cardProgress(bookmark: PlainViewBookmark | undefined): { percent: number; bar: number } | null {
	if (bookmark?.fraction === undefined) return null;
	const atEnd = bookmark.atEnd === true;
	return { percent: progressPercent(bookmark.fraction, atEnd), bar: barFraction(bookmark.fraction, atEnd) };
}

// --- One card's numbers, with "Show LWT progress" off or on (stage 3, spec §11.1) ---

export interface CardNumbers {
	progress: { percent: number; bar: number } | null; // Reading progress, or LWT progress
	minutes: number | null; // Reading time, or Learning time
	day: string | null; // Last read day, or Last studied day
}

// Off ("lwt" false): Plain view's numbers. On: the Reader's. null: nothing at all for that view.
export function cardNumbers(record: Readonly<FileRecord>, reading: BookReading | null, lwt: boolean): CardNumbers {
	if (!lwt) return { progress: cardProgress(record.plainView), minutes: reading?.minutes ?? null, day: reading?.lastDay ?? null };
	return { progress: lwtProgress(record.reader), minutes: reading?.learningMinutes ?? null, day: reading?.lastStudied ?? null };
}

// LWT progress: from the Reader's Bookmark in a book (stage 3), or in a comic (stage 4, spec §11.3:
// its fraction; the last page = 1 is the end). A note's old Reader place (a number) or no Bookmark:
// none.
export function lwtProgress(bookmark: FileRecord["reader"]): { percent: number; bar: number } | null {
	if (isComicBookmark(bookmark)) {
		const atEnd = bookmark.fraction >= 1;
		return { percent: progressPercent(bookmark.fraction, atEnd), bar: barFraction(bookmark.fraction, atEnd) };
	}
	if (!isReaderBookmark(bookmark)) return null;
	const atEnd = bookmark.atEnd === true;
	return { percent: progressPercent(bookmark.fraction, atEnd), bar: barFraction(bookmark.fraction, atEnd) };
}

// --- How the numbers are written (spec §4.1) ---
// Reading time is written by TEXTS.readingTime; the Last read day by TEXTS.lastRead, from dayAgo.

// How long ago a day was, by the computer's own calendar (the same day the log's Date column uses).
export type DayAgo =
	| { kind: "today" }
	| { kind: "yesterday" }
	| { kind: "days"; days: number } // 2–6 days ago
	| { kind: "date"; day: number; month: number; year: number | null }; // month 0–11; year only if not this year

// "day" and "today": "2026-12-04". A day after today (a computer clock that was wrong) counts as today.
export function dayAgo(day: string, today: string): DayAgo | null {
	if (!isDay(day) || !isDay(today)) return null;
	const days = Math.round((utcOf(today) - utcOf(day)) / 86400000);
	if (days <= 0) return { kind: "today" };
	if (days === 1) return { kind: "yesterday" };
	if (days <= 6) return { kind: "days", days };
	const [year, month, date] = parts(day);
	return { kind: "date", day: date, month: month - 1, year: year === parts(today)[0] ? null : year };
}

// --- Helpers ---

// The newer of two days ("day" only if it is a real day).
function newer(known: string | null, day: string): string | null {
	return isDay(day) && (known === null || day > known) ? day : known;
}

function isDay(value: string): boolean {
	return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function parts(day: string): [number, number, number] {
	const [year, month, date] = day.split("-").map(Number);
	return [year ?? 0, month ?? 1, date ?? 1];
}

// Midnight of that day, in milliseconds, with no time zone (so a summer-time change can't make a
// day 23 hours long).
function utcOf(day: string): number {
	const [year, month, date] = parts(day);
	return Date.UTC(year, month - 1, date);
}
