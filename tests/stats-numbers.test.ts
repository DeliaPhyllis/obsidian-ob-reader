// Automatic tests for stats-numbers.ts: the Statistics part's number row (stage 11.5 spec §7), and
// its time words in both text sets.

import { test } from "node:test";
import assert from "node:assert/strict";
import { longestStreak, statsNumbers, streakOf, timeParts } from "../src/stats/stats-numbers.ts";
import { dayBefore } from "../src/stats/stats-periods.ts";
import { withOpenSessions } from "../src/shelf/shelf-numbers.ts";
import type { ReadRow } from "../src/records/reading-log.ts";
import { EN } from "../src/texts/en.ts";
import { ZH } from "../src/texts/zh.ts";

const TODAY = "2026-12-20";

function row(date: string, seconds: number, file = "Books/Alice.epub", view = "Reader", start = "10:00"): ReadRow {
	const kind = { language: "English", languageCode: "en", pages: 1, words: 100, wordsEstimated: null };
	return { date, start, minutes: Math.round(seconds / 60), seconds, file, view, ...kind };
}

test("an empty Reading log: every number 0, and marked empty", () => {
	assert.deepEqual(statsNumbers([], ["Books/Alice.epub"], TODAY), {
		totalSeconds: 0,
		todaySeconds: 0,
		activeDays: 0,
		streak: 0,
		longest: null,
		sessions: 0,
		averageSeconds: 0,
		readBooks: 0,
		shelfBooks: 1,
		empty: true,
	});
});

test("Total time adds every row's Seconds, all Views; Today only today's rows", () => {
	const rows = [
		row("2026-12-18", 600, "Books/Alice.epub", "Reader"),
		row("2026-12-20", 45, "Books/Alice.epub", "Plain view"),
		row("2026-12-20", 1200, "Books/Alice.epub", "Audio"),
	];
	const numbers = statsNumbers(rows, [], TODAY);
	assert.equal(numbers.totalSeconds, 1845);
	assert.equal(numbers.todaySeconds, 1245);
	assert.equal(numbers.empty, false);
});

test("a negative Seconds cell (a hand edit) counts as 0", () => {
	const numbers = statsNumbers([row("2026-12-20", -300), row("2026-12-20", 60)], [], TODAY);
	assert.equal(numbers.totalSeconds, 60);
	assert.equal(numbers.sessions, 2);
});

test("Active days: days with at least one row (an old Minutes 0 row too); a broken date doesn't count", () => {
	const rows = [row("2026-12-01", 60), row("2026-12-01", 30), row("2026-12-05", 0), row("12/7/2026x", 60), row("2026-12-09", 5)];
	assert.equal(statsNumbers(rows, [], TODAY).activeDays, 3);
});

test("Sessions · avg: every row counts, the average in whole seconds", () => {
	const numbers = statsNumbers([row("2026-12-19", 100), row("2026-12-20", 0), row("2026-12-20", 201)], [], TODAY);
	assert.equal(numbers.sessions, 3);
	assert.equal(numbers.averageSeconds, 100); // 301 / 3 = 100.33
});

test("Streak: up to today when today has time, else up to yesterday; a gap breaks it", () => {
	const days = new Set(["2026-12-15", "2026-12-17", "2026-12-18", "2026-12-19"]);
	assert.equal(streakOf(days, "2026-12-19"), 3); // read today
	assert.equal(streakOf(days, "2026-12-20"), 3); // not yet today: up to yesterday
	assert.equal(streakOf(days, "2026-12-21"), 0); // yesterday had none
	assert.equal(streakOf(new Set(["2026-12-20"]), "2026-12-20"), 1);
	assert.equal(streakOf(new Set(), "2026-12-20"), 0);
	// Across a month and a year.
	assert.equal(streakOf(new Set(["2025-12-31", "2026-01-01", "2026-01-02"]), "2026-01-02"), 3);
});

test("the longest streak: its days, first and last day; the later one when two are as long", () => {
	const days = new Set(["2026-12-19", "2026-12-03", "2026-12-05", "2026-12-04", "2026-12-18", "2026-12-10"]); // any order
	assert.deepEqual(longestStreak(days), { days: 3, from: "2026-12-03", to: "2026-12-05" });
	assert.deepEqual(longestStreak(new Set([...days, "2026-12-20"])), { days: 3, from: "2026-12-18", to: "2026-12-20" });
	// Over New Year.
	assert.deepEqual(longestStreak(new Set(["2025-12-30", "2025-12-31", "2026-01-01", "2026-01-03"])), {
		days: 3,
		from: "2025-12-30",
		to: "2026-01-01",
	});
	assert.deepEqual(longestStreak(new Set(["2026-12-20"])), { days: 1, from: "2026-12-20", to: "2026-12-20" });
	assert.equal(longestStreak(new Set()), null);
});

test("the longest streak doesn't follow the period, and isn't shorter than the streak now", () => {
	const rows = ["2026-11-01", "2026-11-02", "2026-11-03", "2026-12-19", "2026-12-20"].map((day) => row(day, 60));
	const numbers = statsNumbers(rows, [], TODAY, { from: TODAY, to: TODAY });
	assert.equal(numbers.streak, 2);
	assert.deepEqual(numbers.longest, { days: 3, from: "2026-11-01", to: "2026-11-03" });
	assert.equal(statsNumbers(rows.slice(3), [], TODAY).longest?.days, 2);
});

test("Streak counts days with any row (an old Minutes 0 row too)", () => {
	const rows = [row("2026-12-18", 60), row("2026-12-19", 0), row("2026-12-20", 30)];
	assert.equal(statsNumbers(rows, [], TODAY).streak, 3);
});

test("the day before, across months, years and 29 February", () => {
	assert.equal(dayBefore("2026-12-01"), "2026-11-30");
	assert.equal(dayBefore("2026-01-01"), "2025-12-31");
	assert.equal(dayBefore("2028-03-01"), "2028-02-29");
	assert.equal(dayBefore("2026-03-30"), "2026-03-29"); // summer time starts the day before in Europe
});

test("Read / on Shelf: Shelf books (grey cards too) with any Reading log row, of the Shelf books given", () => {
	const rows = [
		row("2026-12-20", 60, "Books/Alice.epub"),
		row("2026-12-20", 60, "Books/Alice.epub", "Audio"),
		row("2026-12-20", 60, "Notes/Not a book.md"), // not on the Shelf
		row("2026-12-20", 60, "Books/Gone.epub"), // a grey card (Not in this vault): its rows still count
		row("2026-12-20", 60, "Books/Removed.epub"), // removed from the Shelf: not given
	];
	const numbers = statsNumbers(rows, ["Books/Alice.epub", "Books/Never opened.pdf", "Books/Gone.epub"], TODAY);
	assert.equal(numbers.readBooks, 2);
	assert.equal(numbers.shelfBooks, 3);
});

test("time shapes: 0 → 0 min, under a minute → seconds, else rounded minutes, from 60 min on hours", () => {
	assert.deepEqual(timeParts(0), { kind: "minutes", minutes: 0 });
	assert.deepEqual(timeParts(1), { kind: "seconds", seconds: 1 });
	assert.deepEqual(timeParts(45), { kind: "seconds", seconds: 45 });
	assert.deepEqual(timeParts(59.4), { kind: "seconds", seconds: 59 });
	assert.deepEqual(timeParts(60), { kind: "minutes", minutes: 1 });
	assert.deepEqual(timeParts(89), { kind: "minutes", minutes: 1 });
	assert.deepEqual(timeParts(90), { kind: "minutes", minutes: 2 });
	assert.deepEqual(timeParts(3569), { kind: "minutes", minutes: 59 });
	assert.deepEqual(timeParts(3570), { kind: "hours", hours: 1, minutes: 0 }); // 59.5 min rounds to 60
	assert.deepEqual(timeParts(12420), { kind: "hours", hours: 3, minutes: 27 });
	assert.deepEqual(timeParts(-5), { kind: "minutes", minutes: 0 });
});

test("time words in English and 简体中文 (spec §7)", () => {
	const words = (seconds: number) => [EN.statsTime(timeParts(seconds)), ZH.statsTime(timeParts(seconds))];
	assert.deepEqual(words(12420), ["3 h 27 min", "3 小时 27 分"]);
	assert.deepEqual(words(10800), ["3 h", "3 小时"]);
	assert.deepEqual(words(720), ["12 min", "12 分钟"]);
	assert.deepEqual(words(45), ["45 s", "45 秒"]);
	assert.deepEqual(words(0), ["0 min", "0 分钟"]);
	assert.deepEqual([EN.statsDays(1), EN.statsDays(4), ZH.statsDays(4)], ["1 day", "4 days", "4 天"]);
});

test("the sessions going on now are added once: a session already in the file isn't counted twice", () => {
	const inFile = row("2026-12-20", 300, "Books/Alice.epub", "Reader", "09:00");
	const start = new Date(2026, 11, 20, 9, 0).getTime();
	const sameSession = { file: "Books/Alice.epub", view: "Reader", language: "English", languageCode: "en", startMs: start, activeMs: 300000, pages: 1, words: 100 };
	const newSession = { ...sameSession, startMs: new Date(2026, 11, 20, 11, 0).getTime(), activeMs: 90000 };
	const rows = withOpenSessions([inFile], [sameSession, newSession]);
	assert.equal(rows.length, 2);
	assert.equal(statsNumbers(rows, [], TODAY).totalSeconds, 390);
});
