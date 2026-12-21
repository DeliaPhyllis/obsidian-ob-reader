// Automatic tests for shelf-numbers.ts: a Book card's numbers (stage 2b spec §4.1, §11).
// Adding up the Reading log: Plain view vs Reader rows, renamed paths (also renames still waiting),
// waiting rows, the session going on, a row deleted by hand. Then the % and how numbers are written.

import { test } from "node:test";
import assert from "node:assert/strict";
import { addUpReading, cardNumbers, cardProgress, dayAgo, logRows, lwtProgress } from "../src/shelf/shelf-numbers.ts";
import type { LogRow, SessionSnapshot } from "../src/records/reading-session.ts";
import { TEXTS } from "../src/texts.ts";

const HEADER = "Date,Start,Minutes,File,View,Language,Language code,Pages read,Words read";
const csv = (...rows: string[]) => [HEADER, ...rows].join("\r\n") + "\r\n";

const LOG = csv(
	"2026-12-01,20:06,23,Books/Alice.epub,Plain view,English,en,10,2000",
	"2026-12-02,09:00,7,Books/Alice.epub,Plain view,English,en,3,600",
	"2026-12-03,21:15,40,Books/Alice.epub,Reader,English,en,5,900", // Learning time: not Reading time
	"2026-12-02,10:00,12,Comics/Batman.cbz,Plain view,English,en,8,",
	"2026-11-30,18:00,5,Notes/Town.md,Reader,English,en,2,300",
);

// Seconds = Minutes × 60 unless the test gives its own.
function waitingRow(row: Partial<LogRow>): LogRow {
	const minutes = row.minutes ?? 1;
	return { date: "2026-12-04", start: "10:00", minutes, seconds: minutes * 60, file: "x", view: "Plain view", language: "English", languageCode: "en", pages: 1, words: 1, wordsEstimated: null, ...row };
}

function numbers(text: string | null, waiting: LogRow[] = [], renames: { oldPath: string; newPath: string }[] = [], open: SessionSnapshot[] = []) {
	return addUpReading(logRows(text, waiting, renames, "dmy"), open);
}

// The Reader's numbers of Alice in LOG (one Reader row).
const ALICE_READER = { learningMinutes: 40, lastStudied: "2026-12-03" };

test("Plain view rows: Reading time and Last read day; Reader rows: Learning time and Last studied day", () => {
	const books = numbers(LOG);
	assert.deepEqual(books.get("Books/Alice.epub"), { minutes: 30, lastDay: "2026-12-02", ...ALICE_READER });
	assert.deepEqual(books.get("Comics/Batman.cbz"), { minutes: 12, lastDay: "2026-12-02", learningMinutes: null, lastStudied: null });
	// Read only in the Reader: no Reading time and no Last read day (stage 3), only the Reader's numbers.
	assert.deepEqual(books.get("Notes/Town.md"), { minutes: null, lastDay: null, learningMinutes: 5, lastStudied: "2026-11-30" });
	assert.equal(books.get("Never read.epub"), undefined);
});

test("a row deleted by hand is simply not counted", () => {
	const without = csv(
		"2026-12-01,20:06,23,Books/Alice.epub,Plain view,English,en,10,2000",
		"2026-12-03,21:15,40,Books/Alice.epub,Reader,English,en,5,900",
	);
	assert.deepEqual(numbers(without).get("Books/Alice.epub"), { minutes: 23, lastDay: "2026-12-01", ...ALICE_READER });
});

test("renamed paths: the File column already follows; renames still waiting are applied", () => {
	// A folder renamed while the log was locked: its rows still say the old path in the file.
	const books = numbers(LOG, [], [{ oldPath: "Books", newPath: "Library" }]);
	assert.equal(books.get("Books/Alice.epub"), undefined);
	assert.deepEqual(books.get("Library/Alice.epub"), { minutes: 30, lastDay: "2026-12-02", ...ALICE_READER });
	// Two renames one after the other: Alice → Wonderland, then the folder.
	const twice = numbers(LOG, [], [
		{ oldPath: "Books/Alice.epub", newPath: "Books/Wonderland.epub" },
		{ oldPath: "Books", newPath: "Library" },
	]);
	assert.deepEqual(twice.get("Library/Wonderland.epub"), { minutes: 30, lastDay: "2026-12-02", ...ALICE_READER });
});

test("rows waiting in data.json count too (Excel held the file)", () => {
	const waiting = [waitingRow({ file: "Books/Alice.epub", date: "2026-12-04", minutes: 5 })];
	assert.deepEqual(numbers(LOG, waiting).get("Books/Alice.epub"), { minutes: 35, lastDay: "2026-12-04", ...ALICE_READER });
	// No file at all yet: only the waiting rows.
	assert.deepEqual(numbers(null, waiting).get("Books/Alice.epub"), { minutes: 5, lastDay: "2026-12-04", learningMinutes: null, lastStudied: null });
});

test("a broken log: only the waiting rows (2a's rule 6)", () => {
	const broken = 'Date,Start,Minutes,File,View\r\n2026-12-01,"20:06'; // a quote never closed
	const waiting = [waitingRow({ file: "Books/Alice.epub", minutes: 2 })];
	assert.deepEqual(numbers(broken, waiting).get("Books/Alice.epub"), { minutes: 2, lastDay: "2026-12-04", learningMinutes: null, lastStudied: null });
});

test("a row both in the file and still waiting counts once", () => {
	const waiting = [waitingRow({ file: "Books/Alice.epub", date: "2026-12-02", start: "09:00", minutes: 7 })];
	assert.equal(numbers(LOG, waiting).get("Books/Alice.epub")?.minutes, 30);
});

test("the session going on now counts, as the row it would become", () => {
	const startMs = new Date(2026, 11, 4, 8, 0).getTime();
	const session: SessionSnapshot = {
		file: "Books/Alice.epub",
		view: "Plain view",
		language: "English",
		languageCode: "en",
		startMs,
		activeMs: 4 * 60000 + 40000, // 4 min 40 s → 5 (rounded, as its row will be)
		pages: 2,
		words: 300,
	};
	assert.deepEqual(numbers(LOG, [], [], [session]).get("Books/Alice.epub"), { minutes: 35, lastDay: "2026-12-04", ...ALICE_READER });
	// Just opened, nothing read yet: not counted (it wouldn't become a row).
	const nothing = { ...session, activeMs: 0, pages: 0, words: 0 };
	assert.deepEqual(numbers(LOG, [], [], [nothing]).get("Books/Alice.epub"), { minutes: 30, lastDay: "2026-12-02", ...ALICE_READER });
	// A Reader session on the same book: Learning time and a Last studied day, not Plain view's numbers.
	const reader = { ...session, view: "Reader" };
	assert.deepEqual(numbers(LOG, [], [], [reader]).get("Books/Alice.epub"), {
		minutes: 30,
		lastDay: "2026-12-02",
		learningMinutes: 45,
		lastStudied: "2026-12-04",
	});
});

test("Audio rows (Listening time, stage 4.5 spec §8) change no number on the card", () => {
	const withAudio = csv(
		"2026-12-01,20:06,23,Books/Alice.epub,Plain view,English,en,10,2000",
		"2026-12-02,09:00,7,Books/Alice.epub,Plain view,English,en,3,600",
		"2026-12-03,21:15,40,Books/Alice.epub,Reader,English,en,5,900",
		"2026-12-05,07:30,55,Books/Alice.epub,Audio,English,en,0,", // newer than every other row
		"2026-12-05,07:30,20,Books/Only heard.epub,Audio,English,en,0,",
	);
	const alice = { minutes: 30, lastDay: "2026-12-02", ...ALICE_READER };
	assert.deepEqual(numbers(withAudio).get("Books/Alice.epub"), alice);
	// Waiting in data.json, or a listening session going on now: not counted either.
	const waiting = [waitingRow({ file: "Books/Alice.epub", date: "2026-12-06", view: "Audio", minutes: 9, pages: 0, words: null })];
	const listening: SessionSnapshot = {
		file: "Books/Alice.epub",
		view: "Audio",
		language: "English",
		languageCode: "en",
		startMs: new Date(2026, 11, 7, 8, 0).getTime(),
		activeMs: 12 * 60000,
		pages: 0,
		words: null,
	};
	assert.deepEqual(numbers(withAudio, waiting, [], [listening]).get("Books/Alice.epub"), alice);
	// A book only listened to: no Reading time, no Learning time, no days.
	const heard = numbers(withAudio).get("Books/Only heard.epub");
	assert.ok(heard === undefined || (heard.minutes === null && heard.lastDay === null && heard.learningMinutes === null && heard.lastStudied === null));
});

test("dates written by Excel are read; a Minutes cell that isn't a number is 0", () => {
	const excel = csv("3/12/2026,8:15 PM,abc,Books/Alice.epub,Plain view,English,en,1,1", "4/12/2026,9:00,6,Books/Alice.epub,Plain view,English,en,1,1");
	assert.deepEqual(numbers(excel).get("Books/Alice.epub"), { minutes: 6, lastDay: "2026-12-04", learningMinutes: null, lastStudied: null });
});

test("stage 11.5: times add up Seconds, rounded to whole minutes once (as the Statistics tab)", () => {
	const header = "Date,Start,Minutes,Seconds,File,View,Language,Language code,Pages read,Words read,Words estimated";
	const log = [
		header,
		// Three short Plain view sessions: Minutes 0 + 0 + 1 = 1, but 50 + 45 + 40 s = 135 s ≈ 2 min.
		"2026-12-20,10:00,0,50,Books/Alice.epub,Plain view,English,en,1,200,",
		"2026-12-20,11:00,0,45,Books/Alice.epub,Plain view,English,en,1,200,",
		"2026-12-20,12:00,1,40,Books/Alice.epub,Plain view,English,en,1,200,",
		// The Reader: 20 s alone → 0 min (the card says "< 1 min").
		"2026-12-20,13:00,0,20,Books/Alice.epub,Reader,English,en,1,100,",
		// An empty Seconds cell (a row added by hand): Minutes × 60.
		"2026-12-20,14:00,3,,Books/Batman.cbz,Plain view,English,en,2,,",
	].join("\r\n") + "\r\n";
	const books = numbers(log);
	assert.deepEqual(books.get("Books/Alice.epub"), { minutes: 2, lastDay: "2026-12-20", learningMinutes: 0, lastStudied: "2026-12-20" });
	assert.equal(books.get("Books/Batman.cbz")?.minutes, 3);
	assert.equal(TEXTS.readingTime(books.get("Books/Alice.epub")?.learningMinutes ?? -1), "< 1 min");
});

test("Reading progress: Plain view's own rule", () => {
	assert.equal(cardProgress(undefined), null);
	assert.equal(cardProgress({ page: 7, image: "p7.png" }), null); // a comic's Bookmark from before 2b
	assert.deepEqual(cardProgress({ cfi: "x", fraction: 0.556 }), { percent: 55, bar: 0.556 });
	assert.deepEqual(cardProgress({ cfi: "x", fraction: 0.999 }), { percent: 99, bar: 0.999 }); // 100% only at the end
	assert.deepEqual(cardProgress({ cfi: "x", fraction: 0.97, atEnd: true }), { percent: 100, bar: 1 });
	assert.deepEqual(cardProgress({ page: 1, fraction: 0, pages: 30 }), { percent: 0, bar: 0 });
});

const READER_BOOKMARK = { chapter: 2, part: 0, block: 5, fraction: 0.236, rule: "r1", size: 100, changed: 1 };

test("LWT progress: the Reader's Bookmark in a book, the same rule (rounded down, 100% only at the end)", () => {
	assert.equal(lwtProgress(undefined), null);
	assert.equal(lwtProgress(12), null); // a note's Reader place: not a book's Bookmark
	assert.deepEqual(lwtProgress(READER_BOOKMARK), { percent: 23, bar: 0.236 });
	assert.deepEqual(lwtProgress({ ...READER_BOOKMARK, fraction: 0.999 }), { percent: 99, bar: 0.999 });
	assert.deepEqual(lwtProgress({ ...READER_BOOKMARK, fraction: 0.97, atEnd: true }), { percent: 100, bar: 1 });
});

test("a card's numbers with \"Show LWT progress\" off and on", () => {
	const record = { plainView: { cfi: "x", fraction: 0.556 }, reader: READER_BOOKMARK };
	const reading = numbers(LOG).get("Books/Alice.epub") ?? null;
	// Off: Plain view's numbers, as in 2b, but the Last read day from Plain view rows only.
	assert.deepEqual(cardNumbers(record, reading, false), { progress: { percent: 55, bar: 0.556 }, minutes: 30, day: "2026-12-02" });
	// On: the Reader's.
	assert.deepEqual(cardNumbers(record, reading, true), { progress: { percent: 23, bar: 0.236 }, minutes: 40, day: "2026-12-03" });
	// A comic (only Plain view): nothing at all with the button on ("No data").
	const comic = numbers(LOG).get("Comics/Batman.cbz") ?? null;
	assert.deepEqual(cardNumbers({ plainView: { page: 3, fraction: 0.5, pages: 6 } }, comic, true), { progress: null, minutes: null, day: null });
	// Read only in the Reader yesterday: with the button off, no "Yesterday" any more.
	const town = numbers(LOG).get("Notes/Town.md") ?? null;
	assert.deepEqual(cardNumbers({}, town, false), { progress: null, minutes: null, day: null });
	// Never read: nothing either way.
	assert.deepEqual(cardNumbers({}, null, true), { progress: null, minutes: null, day: null });
});

test("Reading time is written < 1 min, 45 min, 3 h, 3 h 20 min", () => {
	assert.equal(TEXTS.readingTime(0.6), "< 1 min");
	assert.equal(TEXTS.readingTime(0), "< 1 min");
	assert.equal(TEXTS.readingTime(45), "45 min");
	assert.equal(TEXTS.readingTime(60), "1 h");
	assert.equal(TEXTS.readingTime(180), "3 h");
	assert.equal(TEXTS.readingTime(200), "3 h 20 min");
});

test("the Last read day: Today, Yesterday, 3 days ago, 4 Dec, 4 Dec 2025", () => {
	const today = "2026-12-04";
	const said = (day: string) => {
		const ago = dayAgo(day, today);
		return ago === null ? null : TEXTS.lastRead(ago);
	};
	assert.equal(said("2026-12-04"), "Today");
	assert.equal(said("2026-12-05"), "Today"); // a clock that was wrong
	assert.equal(said("2026-12-03"), "Yesterday");
	assert.equal(said("2026-12-01"), "3 days ago");
	assert.equal(said("2026-11-28"), "6 days ago");
	assert.equal(said("2026-11-27"), "27 Nov");
	assert.equal(said("2026-01-04"), "4 Jan");
	assert.equal(said("2025-12-04"), "4 Dec 2025");
	assert.equal(said("not a day"), null);
	// Across a month and a year end.
	assert.deepEqual(dayAgo("2025-12-31", "2026-01-01"), { kind: "yesterday" });
	// Across the summer-time change (Europe, 29 March 2026): still whole days.
	assert.deepEqual(dayAgo("2026-03-28", "2026-03-30"), { kind: "days", days: 2 });
});

test("LWT progress in a comic (stage 4, spec §11.3): the Reader's comic Bookmark's fraction", () => {
	assert.deepEqual(lwtProgress({ page: 9, image: "0009.jpg", fraction: 0.375 }), { percent: 37, bar: 0.375 });
	assert.deepEqual(lwtProgress({ page: 24, image: "0024.jpg", fraction: 1 }), { percent: 100, bar: 1 });
});
