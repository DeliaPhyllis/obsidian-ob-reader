// Automatic tests for listening-session.ts: Listening time in the Reading log (stage 4.5, spec §8).
// Only playing time counts; a 10-minute pause, another book, a closed tab or quitting end the
// session; the row has View "Audio", Pages 0 and Words empty. The clock is fake, as in
// reading-session.test.ts: each call says what time it is.

import { test } from "node:test";
import assert from "node:assert/strict";
import { ListeningTracker } from "../src/audio/listening-session.ts";
import { rowFrom } from "../src/records/reading-session.ts";

const ENGLISH = { language: "English", languageCode: "en" };
const WIND = "Books/Wind in the Willows.epub";

// The fake clock: 20:15 on 2026-12-12, plus some minutes and seconds.
const START = new Date(2026, 11, 12, 20, 15).getTime();
const at = (minutes: number, seconds = 0) => START + minutes * 60000 + seconds * 1000;

test("play 3 minutes, pause, close the tab: one Audio row of 3 minutes, Pages 0, Words empty", () => {
	const tracker = new ListeningTracker();
	assert.deepEqual(tracker.started(at(0), WIND, ENGLISH), []);
	tracker.stopped(at(3));
	assert.deepEqual(tracker.tick(at(5)), []); // a 2-minute pause: still the same session
	assert.deepEqual(tracker.end(at(6)), [
		{
			date: "2026-12-12",
			start: "20:15",
			minutes: 3,
			seconds: 180,
			file: WIND,
			view: "Audio",
			language: "English",
			languageCode: "en",
			pages: 0,
			words: null,
			wordsEstimated: null,
		},
	]);
	assert.equal(tracker.bookPath, null);
});

test("paused time doesn't count; a short pause keeps one session", () => {
	const tracker = new ListeningTracker();
	tracker.started(at(0), WIND, ENGLISH);
	tracker.stopped(at(2));
	tracker.started(at(9), WIND, ENGLISH); // 7 minutes paused: under 10
	tracker.stopped(at(12));
	const rows = tracker.end(at(13));
	assert.equal(rows.length, 1);
	assert.equal(rows[0]?.minutes, 5);
	assert.equal(rows[0]?.start, "20:15");
});

test("speed doesn't matter: 2 minutes of the clock are 2 minutes (the tracker never sees the speed)", () => {
	const tracker = new ListeningTracker();
	tracker.started(at(0), WIND, ENGLISH);
	assert.equal(tracker.end(at(2))[0]?.minutes, 2);
});

test("a pause of 10 minutes ends the session: the timer writes the row; playing again is a new row", () => {
	const tracker = new ListeningTracker();
	tracker.started(at(0), WIND, ENGLISH);
	tracker.stopped(at(4));
	for (let second = 15; second < 10 * 60; second += 15) assert.deepEqual(tracker.tick(at(4, second)), []);
	const first = tracker.tick(at(14));
	assert.equal(first.length, 1);
	assert.equal(first[0]?.minutes, 4);
	tracker.started(at(15), WIND, ENGLISH);
	const second = tracker.end(at(18));
	assert.equal(second[0]?.minutes, 3);
	assert.equal(second[0]?.start, "20:30");
});

test("playing again after 11 minutes (the timer didn't run yet): the old row, then a new session", () => {
	const tracker = new ListeningTracker();
	tracker.started(at(0), WIND, ENGLISH);
	tracker.stopped(at(2));
	const ended = tracker.started(at(13), WIND, ENGLISH);
	assert.equal(ended.length, 1);
	assert.equal(ended[0]?.minutes, 2);
	assert.equal(tracker.end(at(14))[0]?.start, "20:28");
});

test("another book playing ends the first book's session at once", () => {
	const tracker = new ListeningTracker();
	tracker.started(at(0), WIND, ENGLISH);
	tracker.stopped(at(3));
	const ended = tracker.started(at(4), "Books/Narnia.epub", ENGLISH);
	assert.deepEqual(ended.map((row) => [row.file, row.minutes]), [[WIND, 3]]);
	assert.equal(tracker.bookPath, "Books/Narnia.epub");
});

test("'started' twice in a row (the next file starts) doesn't restart the count", () => {
	const tracker = new ListeningTracker();
	tracker.started(at(0), WIND, ENGLISH);
	tracker.started(at(2), WIND, ENGLISH);
	tracker.stopped(at(3)); // a file ended…
	tracker.started(at(3), WIND, ENGLISH); // …and the next one started
	assert.equal(tracker.end(at(5))[0]?.minutes, 5);
});

test("the snapshot for data.json counts the playing time up to now; after a crash it becomes the row", () => {
	const tracker = new ListeningTracker();
	assert.equal(tracker.snapshot(at(0)), null);
	tracker.started(at(0), WIND, ENGLISH);
	const snapshot = tracker.snapshot(at(7, 30));
	assert.equal(snapshot?.activeMs, 7.5 * 60000);
	assert.equal(snapshot?.view, "Audio");
	assert.equal(snapshot?.pages, 0);
	assert.equal(snapshot?.words, null);
	assert.equal(snapshot && rowFrom(snapshot).minutes, 8); // rounded, like reading rows
	assert.equal(snapshot && rowFrom(snapshot).seconds, 450); // stage 11.5
	tracker.stopped(at(8));
	assert.equal(tracker.snapshot(at(9))?.activeMs, 8 * 60000); // paused: no more time
});

test("under a minute of playing: a row with its seconds (40 → 1 minute rounded); under 30 seconds, no row (stage 11.5)", () => {
	const tracker = new ListeningTracker();
	tracker.started(at(0), WIND, ENGLISH);
	const rows = tracker.end(at(0, 40));
	assert.deepEqual(rows.map((row) => [row.minutes, row.seconds, row.view]), [[1, 40, "Audio"]]);
	// 20 seconds (nothing read, under SHORTEST_EMPTY_SECONDS): no row (stage 11.5 step 3).
	const short = new ListeningTracker();
	short.started(at(0), WIND, ENGLISH);
	assert.deepEqual(short.end(at(0, 20)), []);
});

test("stopped or ended with no session: nothing happens", () => {
	const tracker = new ListeningTracker();
	tracker.stopped(at(1));
	assert.deepEqual(tracker.end(at(2)), []);
	assert.deepEqual(tracker.tick(at(20)), []);
});

test("a renamed book (or its folder): the row has the new path", () => {
	const tracker = new ListeningTracker();
	tracker.started(at(0), WIND, ENGLISH);
	tracker.rename("Books", "Library");
	tracker.rename("Library/Wind in the Willows.epub", "Library/Wind.epub");
	tracker.rename("Other", "Elsewhere");
	assert.equal(tracker.end(at(2))[0]?.file, "Library/Wind.epub");
});
