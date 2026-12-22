// Automatic tests for stats-time.ts: the time ledger, By language, the comparison and the insights
// (stage 11.5 step 8, spec §9.1, §9.2).

import { test } from "node:test";
import assert from "node:assert/strict";
import type { ReadRow } from "../src/records/reading-log.ts";
import { bestDay, byLanguage, comparison, idleBooks, peakHour, sumTime, timeLedger } from "../src/stats/stats-time.ts";
import { statsNumbers } from "../src/stats/stats-numbers.ts";
import { periodAround } from "../src/stats/stats-periods.ts";

const TODAY = "2026-12-22"; // a Tuesday

function row(date: string, seconds: number, more: Partial<ReadRow> = {}): ReadRow {
	return {
		date,
		start: "10:00",
		minutes: Math.round(seconds / 60),
		seconds,
		file: "Books/Alice.epub",
		view: "Reader",
		language: "English",
		languageCode: "en",
		pages: 1,
		words: 100,
		wordsEstimated: null,
		...more,
	};
}

test("each View is its own kind of time; Audio only under Listening; Total has every row", () => {
	const sums = sumTime([
		row(TODAY, 60, { view: "Reader" }),
		row(TODAY, 120, { view: "Plain view" }),
		row(TODAY, 300, { view: "Audio" }),
		row(TODAY, 7, { view: "Typed by hand" }),
		row(TODAY, -50),
	]);
	assert.deepEqual(sums, { learning: 60, reading: 120, listening: 300, total: 487 });
});

test("the ledger: Today, This week, This month, This year, All time", () => {
	const rows = [
		row(TODAY, 60),
		row("2026-12-21", 60), // Monday: this week
		row("2026-12-20", 60), // Sunday: last week, this month
		row("2026-11-30", 60), // this year
		row("2025-12-31", 60), // last year
	];
	const totals = timeLedger(rows, TODAY).map(({ row, time }) => [row, time.total]);
	assert.deepEqual(totals, [
		["today", 60],
		["week", 120],
		["month", 180],
		["year", 240],
		["all", 300],
	]);
});

test("By language: one line per language, most time first, with Pages, Words read and Words estimated", () => {
	const lines = byLanguage([
		row(TODAY, 100, { language: "English", languageCode: "en", pages: 2, words: 300 }),
		row(TODAY, 600, { language: "Deutsch", languageCode: "de", view: "Reader", pages: 1, words: 175 }),
		row(TODAY, 300, { language: "Deutsch", languageCode: "de", view: "Audio", pages: 0, words: null }),
		row(TODAY, 50, { language: "中文", languageCode: "zh", view: "Plain view", pages: 6, words: 2410, wordsEstimated: 1500 }),
		row(TODAY, 40, { language: "中文", languageCode: "zh", view: "Plain view", pages: 3, words: null, wordsEstimated: 750 }),
	]);
	assert.deepEqual(
		lines.map((line) => [line.code, line.name, line.time.total, line.pages, line.words, line.wordsEstimated]),
		[
			["de", "Deutsch", 900, 1, 175, null],
			["en", "English", 100, 2, 300, null],
			["zh", "中文", 90, 9, 2410, 2250],
		],
	);
	assert.deepEqual(lines[0]?.time, { learning: 600, reading: 0, listening: 300, total: 900 });
});

test("By language: a comic in Plain view (Words read empty) gives no Words read, not 0", () => {
	const [line] = byLanguage([row(TODAY, 60, { view: "Plain view", words: null, pages: 3 })]);
	assert.equal(line?.words, null);
	assert.equal(line?.wordsEstimated, null);
	assert.equal(line?.pages, 3);
});

test("the comparison: up to the same day, the change in %; no time before → no %", () => {
	const rows = [
		row(TODAY, 600),
		row("2026-12-15", 300), // last Tuesday: counts
		row("2026-12-16", 900), // last Wednesday: after the same day, doesn't
		row("2026-11-10", 1200), // last month, before the 22nd
	];
	const { week, month } = comparison(rows, TODAY);
	assert.deepEqual(week, { now: 600, before: 300, percent: 100 });
	assert.deepEqual(month, { now: 1800, before: 1200, percent: 50 }); // all three December rows count
	assert.equal(comparison([row(TODAY, 60)], TODAY).week.percent, null);
});

test("Best day: the day with the most time; Peak hours: the start hour with the most time", () => {
	const rows = [
		row("2026-12-20", 600, { start: "22:15" }),
		row("2026-12-21", 300, { start: "09:00" }),
		row("2026-12-21", 400, { start: "22:50" }),
		row("2026-12-22", 0, { start: "08:00" }),
	];
	assert.deepEqual(bestDay(rows), { day: "2026-12-21", seconds: 700 });
	assert.deepEqual(peakHour(rows), { hour: 22, seconds: 1000 });
	assert.equal(bestDay([]), null);
	assert.equal(peakHour([row(TODAY, 60, { start: "later" })]), null);
});

test("Idle books: Reading books with no row for 14 days or more (or none at all), longest first", () => {
	const rows = [
		row("2026-12-21", 60, { file: "Books/Fresh.epub" }),
		row("2026-12-08", 60, { file: "Books/Old.epub", view: "Audio" }),
		row("2026-11-01", 60, { file: "Books/Older.epub" }),
		row("2026-12-09", 60, { file: "Books/Nearly.epub" }),
	];
	const reading = ["Books/Fresh.epub", "Books/Old.epub", "Books/Older.epub", "Books/Nearly.epub", "Books/NoRow.epub"];
	assert.deepEqual(
		idleBooks(rows, reading, TODAY).map((book) => [book.path, book.days]),
		[
			["Books/NoRow.epub", null],
			["Books/Older.epub", 51],
			["Books/Old.epub", 14],
		],
	);
});

test("the number row follows the period; Today and Streak don't", () => {
	const rows = [row(TODAY, 60), row("2026-12-21", 120), row("2026-12-01", 600, { file: "Books/Other.epub" })];
	const week = statsNumbers(rows, ["Books/Alice.epub", "Books/Other.epub"], TODAY, periodAround("week", TODAY));
	assert.equal(week.totalSeconds, 180);
	assert.equal(week.sessions, 2);
	assert.equal(week.activeDays, 2);
	assert.equal(week.readBooks, 1);
	assert.equal(week.todaySeconds, 60);
	assert.equal(week.streak, 2);
	const today = statsNumbers([row("2026-12-21", 120)], [], TODAY, periodAround("day", TODAY));
	assert.equal(today.totalSeconds, 0);
	assert.equal(today.streak, 1); // up to yesterday
	assert.equal(today.empty, false); // the Reading log has rows; only the period has none
});
