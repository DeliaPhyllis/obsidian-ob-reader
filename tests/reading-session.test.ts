// Automatic tests for reading-session.ts: when a session starts and ends, and which minutes,
// Pages and Words count (spec §11). The clock is fake: each test says what time it is, so
// "10 minutes later" takes no time at all.

import { test } from "node:test";
import assert from "node:assert/strict";
import { ReadingTracker, rowFrom, timeString, worthKeeping } from "../src/records/reading-session.ts";

// How every v1 session is read: in the Reader, in English (step 15; Language code: stage 2a).
const KIND = { view: "Reader", language: "English", languageCode: "en" };

// The fake clock: 20:15 on 2026-11-27, plus some minutes and seconds.
const START = new Date(2026, 10, 27, 20, 15).getTime();
const at = (minutes: number, seconds = 0) => START + minutes * 60000 + seconds * 1000;

// A Page of 3 blocks with 60 Words each.
const page = (first: number) => [0, 1, 2].map((i) => ({ index: first + i, words: 60 }));

test("5 minutes of reading with a click every minute, 2 Pages turned, then the Text closed", () => {
	const tracker = new ReadingTracker("Sample Texts/Short story.md", KIND, true);
	tracker.activity(at(0)); // you open the Text
	tracker.activity(at(1)); // a click on a Word
	tracker.pagePassed(at(2), 0, page(0)); // →
	tracker.activity(at(3)); // a scroll
	tracker.pagePassed(at(4), 3, page(3)); // →
	const rows = tracker.end(at(5));
	assert.deepEqual(rows, [
		{
			date: "2026-11-27",
			start: "20:15",
			minutes: 5,
			seconds: 300,
			file: "Sample Texts/Short story.md",
			view: "Reader",
			language: "English",
			languageCode: "en",
			pages: 2,
			words: 360,
			wordsEstimated: null,
		},
	]);
});

test("open a Text and leave Obsidian alone for 10 minutes: nothing counts, and no row", () => {
	const tracker = new ReadingTracker("a.md", KIND, true);
	tracker.activity(at(0));
	for (let second = 15; second < 10 * 60; second += 15) assert.deepEqual(tracker.tick(at(0, second)), []);
	assert.deepEqual(tracker.tick(at(10)), []); // the break ends the session, but it has nothing to say
	assert.equal(tracker.snapshot(), null);
});

test("a long quiet read counts only 2 minutes after the last click", () => {
	const tracker = new ReadingTracker("a.md", KIND, true);
	tracker.activity(at(0));
	tracker.activity(at(5)); // 5 minutes without a click: only 2 count
	tracker.activity(at(6)); // then a click a minute later: 1 more
	assert.equal(tracker.snapshot()?.activeMs, 3 * 60000);
});

test("walking away: the minutes after the last click don't count, and the break ends the session", () => {
	const tracker = new ReadingTracker("a.md", KIND, true);
	tracker.activity(at(0));
	tracker.activity(at(3));
	tracker.activity(at(6)); // 2 + 2 minutes (each gap of 3 counts 2)
	assert.deepEqual(tracker.tick(at(15)), []); // 9 minutes after the last click: still the same session
	const rows = tracker.tick(at(16)); // 10 minutes: a break
	assert.equal(rows.length, 1);
	assert.equal(rows[0]?.minutes, 4);
	assert.equal(tracker.snapshot(), null);
});

test("coming back after a break starts a new session (a new row)", () => {
	const tracker = new ReadingTracker("a.md", KIND, true);
	tracker.activity(at(0));
	tracker.activity(at(2));
	// No timer ran (the computer was asleep): the next click itself finds the break.
	const ended = tracker.activity(at(30));
	assert.equal(ended.length, 1);
	assert.equal(ended[0]?.minutes, 2);
	assert.equal(ended[0]?.start, "20:15");
	tracker.activity(at(33));
	const rows = tracker.end(at(34));
	assert.equal(rows[0]?.start, "20:45");
	assert.equal(rows[0]?.minutes, 3); // 2 (the gap of 3) + 1
});

test("only time with the Reader in front counts", () => {
	const tracker = new ReadingTracker("a.md", KIND, true);
	tracker.activity(at(0));
	tracker.setInFront(at(1), false); // another tab, or another window: the minute before counts
	tracker.activity(at(1, 30)); // a scroll while it's behind (a side-by-side pane): doesn't count
	tracker.setInFront(at(4), true); // back after 3 minutes: counts as a click, the 3 minutes don't count
	const rows = tracker.end(at(5)); // 1 more minute
	assert.equal(rows[0]?.minutes, 2);
});

test("leaving the Reader for longer than the break ends the session", () => {
	const tracker = new ReadingTracker("a.md", KIND, true);
	tracker.activity(at(0));
	tracker.activity(at(1));
	tracker.setInFront(at(2), false);
	const rows = tracker.tick(at(11)); // 10 minutes after the last click
	assert.equal(rows.length, 1);
	assert.equal(rows[0]?.minutes, 2);
	assert.deepEqual(tracker.setInFront(at(20), true), []); // back, but no click yet: no session
	assert.equal(tracker.snapshot(), null);
	tracker.activity(at(21)); // the first click starts the new session
	assert.equal(tracker.snapshot()?.startMs, at(21));
});

test("Obsidian starting with the Reader open: no session until you do something", () => {
	const tracker = new ReadingTracker("a.md", KIND, false);
	tracker.setInFront(at(0), true); // the Reader tab comes to the front by itself
	assert.equal(tracker.snapshot(), null);
	tracker.activity(at(3)); // your first scroll, 3 minutes later
	tracker.activity(at(4));
	assert.equal(tracker.snapshot()?.startMs, at(3));
	assert.equal(tracker.snapshot()?.activeMs, 60000);
});

test("a session that starts behind (a scroll in a side-by-side pane) counts nothing until it's in front", () => {
	const tracker = new ReadingTracker("a.md", KIND, false);
	tracker.activity(at(0));
	tracker.activity(at(1));
	assert.equal(tracker.snapshot()?.activeMs, 0);
	tracker.setInFront(at(2), true);
	tracker.activity(at(3));
	assert.equal(tracker.snapshot()?.activeMs, 60000);
});

test("a Page read twice in one session counts once; so does a block scrolled past twice", () => {
	const tracker = new ReadingTracker("a.md", KIND, true);
	tracker.pagePassed(at(1), 0, page(0));
	tracker.pagePassed(at(2), 0, page(0)); // ← back, then → again
	tracker.scrolledPast(at(3), [
		{ index: 2, words: 60 },
		{ index: 7, words: 10 },
	]);
	const snapshot = tracker.snapshot();
	assert.equal(snapshot?.pages, 1);
	assert.equal(snapshot?.words, 190);
});

test("stage 3: a sitting across two Chapters of a book is one row, with the book's path", () => {
	const tracker = new ReadingTracker("Books/Wind.epub", KIND, true);
	tracker.activity(at(0));
	tracker.pagePassed(at(2), 0, page(0), "6:0"); // the last Page of Chapter 6 → Chapter 7
	tracker.pagePassed(at(4), 0, page(0), "7:0"); // the first Page of Chapter 7
	const rows = tracker.end(at(5));
	assert.equal(rows.length, 1);
	assert.equal(rows[0]?.file, "Books/Wind.epub");
	assert.equal(rows[0]?.minutes, 5);
	// The same block numbers in two Chapters count twice: 2 Pages, 360 Words.
	assert.equal(rows[0]?.pages, 2);
	assert.equal(rows[0]?.words, 360);
});

test("stage 3: in a book, the same Page of the same Chapter and Part read twice counts once", () => {
	const tracker = new ReadingTracker("Books/Wind.epub", KIND, true);
	tracker.pagePassed(at(1), 3, page(3), "2:1");
	tracker.pagePassed(at(2), 3, page(3), "2:1"); // ← back, then → again
	tracker.pagePassed(at(3), 3, page(3), "2:0"); // another Part: its own Page
	tracker.scrolledPast(at(4), [{ index: 3, words: 60 }], "2:1"); // scrolled past again: no more
	const snapshot = tracker.snapshot();
	assert.equal(snapshot?.pages, 2);
	assert.equal(snapshot?.words, 360);
});

test("a renamed Text: the row has its new path", () => {
	const tracker = new ReadingTracker("Sample Texts/a.md", KIND, true);
	tracker.activity(at(0));
	tracker.rename("Reading/b.md");
	assert.equal(tracker.end(at(1))[0]?.file, "Reading/b.md");
});

test("closing at once gives no row; 40 seconds or a quick Finish page does (stage 11.5: Seconds)", () => {
	const atOnce = new ReadingTracker("a.md", KIND, true);
	atOnce.activity(at(0));
	assert.deepEqual(atOnce.end(at(0) + 400), []); // under half a second: 0 seconds

	// Stage 11.5 spec §2.2: a session under a minute is written (before, it was dropped)…
	const quick = new ReadingTracker("a.md", KIND, true);
	quick.activity(at(0));
	const short = quick.end(at(0, 40));
	assert.equal(short.length, 1);
	assert.equal(short[0]?.minutes, 1);
	assert.equal(short[0]?.seconds, 40);
	// …but (step 3) not one under 30 seconds with nothing read.
	const tooShort = new ReadingTracker("a.md", KIND, true);
	tooShort.activity(at(0));
	assert.deepEqual(tooShort.end(at(0, 10)), []);

	const finish = new ReadingTracker("a.md", KIND, true);
	finish.pagePassed(at(0, 5), 0, page(0));
	const rows = finish.end(at(0, 10));
	assert.equal(rows[0]?.minutes, 0);
	assert.equal(rows[0]?.seconds, 5);
	assert.equal(rows[0]?.pages, 1);
});

test("rows: minutes are rounded, times use the 24-hour clock", () => {
	const row = rowFrom({ ...KIND, file: "a.md", startMs: new Date(2026, 0, 5, 8, 7).getTime(), activeMs: 90000, pages: 0, words: 0 });
	assert.equal(row.date, "2026-01-05");
	assert.equal(row.start, "08:07");
	assert.equal(row.minutes, 2);
	assert.equal(row.seconds, 90);
	assert.equal(row.wordsEstimated, null);
	assert.equal(timeString(new Date(2026, 0, 5, 23, 59)), "23:59");
	assert.equal(worthKeeping({ ...row, minutes: 0, seconds: 0 }), false);
	// Stage 11.5 step 3: nothing read → written only from 30 seconds on.
	assert.equal(worthKeeping({ ...row, minutes: 0, seconds: 20 }), false);
	assert.equal(worthKeeping({ ...row, minutes: 1, seconds: 30 }), true);
	assert.equal(worthKeeping({ ...row, minutes: 0, seconds: 0, words: 5 }), true);
	assert.equal(worthKeeping({ ...row, minutes: 0, seconds: 5, pages: 1 }), true);
	assert.equal(worthKeeping({ ...row, minutes: 0, seconds: 5, words: null, wordsEstimated: 250 }), true);
	// Seconds are rounded like Minutes: 40.4 s → 40, 40.5 s → 41; 20 s is 0 minutes.
	const seconds = (activeMs: number) => rowFrom({ ...KIND, file: "a.md", startMs: 0, activeMs, pages: 0, words: 0 });
	assert.deepEqual([seconds(40400).seconds, seconds(40500).seconds, seconds(20000).minutes], [40, 41, 0]);
});

test("the row says how the file was read and its language (step 15; Language code: stage 2a)", () => {
	const kind = { view: "Plain view", language: "Español", languageCode: "es" };
	const tracker = new ReadingTracker("Books/Emma.epub", kind, true);
	tracker.activity(at(0));
	tracker.activity(at(1));
	assert.equal(tracker.snapshot()?.view, "Plain view");
	assert.equal(tracker.snapshot()?.languageCode, "es");
	const rows = tracker.end(at(2));
	assert.equal(rows[0]?.file, "Books/Emma.epub");
	assert.equal(rows[0]?.view, "Plain view");
	assert.equal(rows[0]?.language, "Español");
	assert.equal(rows[0]?.languageCode, "es");
});

test("Plain view (stage 2a): pages and paragraphs moved past, each once; a longer piece replaces a shorter", () => {
	const kind = { view: "Plain view", language: "English", languageCode: "en" };
	const tracker = new ReadingTracker("Books/Alice.epub", kind, true);
	tracker.movedPast(at(0), { pages: [{ key: "0:0:0", count: 2 }], paragraphs: [{ key: "0:1", words: 50 }] });
	// The same page and paragraph again (you turned back and forward): no double count.
	tracker.movedPast(at(1), { pages: [{ key: "0:0:0", count: 2 }], paragraphs: [{ key: "0:1", words: 50 }] });
	// A giant paragraph counted piece by piece: 100 words, then up to 200.
	tracker.movedPast(at(2), { pages: [{ key: "0:0:9", count: 2 }], paragraphs: [{ key: "0:2", words: 100 }] });
	tracker.movedPast(at(3), { pages: [], paragraphs: [{ key: "0:2", words: 200 }] });
	const snapshot = tracker.snapshot();
	assert.equal(snapshot?.pages, 4);
	assert.equal(snapshot?.words, 250);
});

test("a comic in Plain view: Words read is empty (null), not 0", () => {
	const kind = { view: "Plain view", language: "English", languageCode: "en" };
	const tracker = new ReadingTracker("Comics/Batman 01.cbz", kind, true, false);
	tracker.movedPast(at(0), { pages: [{ key: "c0", count: 1 }], paragraphs: [] });
	const rows = tracker.end(at(1));
	assert.equal(rows[0]?.pages, 1);
	assert.equal(rows[0]?.words, null);
});
