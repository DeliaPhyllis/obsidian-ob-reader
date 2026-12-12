// Automatic tests for audio-moving.ts: the player's sums (stage 4.5 spec §4, §5).

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	atTapeEnd,
	audioSettingsFrom,
	backTarget,
	fileTitle,
	forwardTarget,
	nextFile,
	previousFile,
	secondAt,
	secondOf,
	startTarget,
	timeText,
} from "../src/audio/audio-moving.ts";

const FILES = ["a/01.mp3", "a/02.mp3", "a/03.mp3", "a/04.mp3"];
const all = () => true;
const without =
	(...missing: string[]) =>
	(path: string) =>
		!missing.includes(path);

test("data.json's audio group: missing or wrong values → 1× and shown", () => {
	assert.deepEqual(audioSettingsFrom(undefined), { speed: 1, showBar: true });
	assert.deepEqual(audioSettingsFrom("x"), { speed: 1, showBar: true });
	assert.deepEqual(audioSettingsFrom({ speed: 3, showBar: "no" }), { speed: 1, showBar: true });
	assert.deepEqual(audioSettingsFrom({ speed: "1.5" }), { speed: 1, showBar: true });
	assert.deepEqual(audioSettingsFrom({ speed: 1.5, showBar: false }), { speed: 1.5, showBar: false });
	assert.deepEqual(audioSettingsFrom({ speed: 0.75 }), { speed: 0.75, showBar: true });
});

test("where the Audio starts: the place, else the start of file 1; missing files skipped", () => {
	assert.deepEqual(startTarget(FILES, { file: "a/02.mp3", second: 760.4 }, all), { file: "a/02.mp3", second: 760.4 });
	assert.deepEqual(startTarget(FILES, undefined, all), { file: "a/01.mp3", second: 0 });
	// a place in a file no longer on the list → the start of file 1
	assert.deepEqual(startTarget(FILES, { file: "b/x.mp3", second: 9 }, all), { file: "a/01.mp3", second: 0 });
	// the place's file can't be found → the start of the next one that can
	assert.deepEqual(startTarget(FILES, { file: "a/02.mp3", second: 9 }, without("a/02.mp3")), { file: "a/03.mp3", second: 0 });
	// file 1 missing → file 2
	assert.deepEqual(startTarget(FILES, undefined, without("a/01.mp3")), { file: "a/02.mp3", second: 0 });
	// the place is in the last file and it's missing → the first that can be found
	assert.deepEqual(startTarget(FILES, { file: "a/04.mp3", second: 9 }, without("a/04.mp3")), { file: "a/01.mp3", second: 0 });
	// nothing can be found
	assert.equal(startTarget(FILES, undefined, () => false), null);
	assert.equal(startTarget([], undefined, all), null);
});

test("next file: the one after, skipping missing files; after the last → null", () => {
	assert.equal(nextFile(FILES, "a/01.mp3", all), "a/02.mp3");
	assert.equal(nextFile(FILES, "a/01.mp3", without("a/02.mp3", "a/03.mp3")), "a/04.mp3");
	assert.equal(nextFile(FILES, "a/04.mp3", all), null);
	assert.equal(nextFile(FILES, "a/03.mp3", without("a/04.mp3")), null);
	assert.equal(nextFile(FILES, "gone.mp3", all), "a/01.mp3");
});

test("file before: skipping missing files; the first has none", () => {
	assert.equal(previousFile(FILES, "a/03.mp3", all), "a/02.mp3");
	assert.equal(previousFile(FILES, "a/03.mp3", without("a/02.mp3")), "a/01.mp3");
	assert.equal(previousFile(FILES, "a/01.mp3", all), null);
	assert.equal(previousFile(FILES, "a/02.mp3", without("a/01.mp3")), null);
});

test("back 5 s: in the file, across into the end of the file before, or to the start of file 1", () => {
	assert.deepEqual(backTarget(FILES, "a/02.mp3", 100, all), { file: "a/02.mp3", second: 95 });
	assert.deepEqual(backTarget(FILES, "a/02.mp3", 5, all), { file: "a/02.mp3", second: 0 });
	assert.deepEqual(backTarget(FILES, "a/02.mp3", 2, all), { file: "a/01.mp3", fromEnd: 3 });
	assert.deepEqual(backTarget(FILES, "a/03.mp3", 0, without("a/02.mp3")), { file: "a/01.mp3", fromEnd: 5 });
	assert.deepEqual(backTarget(FILES, "a/01.mp3", 2, all), { file: "a/01.mp3", second: 0 });
});

test("a target's second once the file's length is known", () => {
	assert.equal(secondOf({ file: "x", second: 95 }, 1000), 95);
	assert.equal(secondOf({ file: "x", fromEnd: 3 }, 1000), 997);
	assert.equal(secondOf({ file: "x", fromEnd: 3 }, 2), 0);
	assert.equal(secondOf({ file: "x", second: 2000 }, 1000), 1000);
	assert.equal(secondOf({ file: "x", second: -4 }, 1000), 0);
});

test("the end of the tape: the last file that can be found, at its end", () => {
	assert.equal(atTapeEnd(FILES, "a/04.mp3", 999.8, 1000, all), true);
	assert.equal(atTapeEnd(FILES, "a/04.mp3", 500, 1000, all), false);
	assert.equal(atTapeEnd(FILES, "a/03.mp3", 1000, 1000, all), false);
	assert.equal(atTapeEnd(FILES, "a/03.mp3", 1000, 1000, without("a/04.mp3")), true);
	assert.equal(atTapeEnd(FILES, "a/04.mp3", 0, Number.NaN, all), false);
});

test("the seek line → a second", () => {
	assert.equal(secondAt(0.5, 3000), 1500);
	assert.equal(secondAt(1.2, 3000), 3000);
	assert.equal(secondAt(0.5, Number.NaN), 0);
});

test("what the bar shows: times and file names", () => {
	assert.equal(timeText(760.4), "12:40");
	assert.equal(timeText(5), "0:05");
	assert.equal(timeText(3725), "1:02:05");
	assert.equal(timeText(null), "–:––");
	assert.equal(timeText(Number.NaN), "–:––");
	assert.equal(fileTitle("_Ob Reader/Audio/Wind/02 - The Open Road.mp3"), "02 - The Open Road");
	assert.equal(fileTitle("P1-CoM CD01.m4a"), "P1-CoM CD01");
});

test("forward 5 s: in this file; past its end into the next file; the last file → its end", () => {
	assert.deepEqual(forwardTarget(FILES, "a/01.mp3", 100, 1000, all), { file: "a/01.mp3", second: 105 });
	assert.deepEqual(forwardTarget(FILES, "a/01.mp3", 998, 1000, all), { file: "a/02.mp3", second: 3 });
	assert.deepEqual(forwardTarget(FILES, "a/01.mp3", 998, 1000, without("a/02.mp3")), { file: "a/03.mp3", second: 3 });
	assert.deepEqual(forwardTarget(FILES, "a/04.mp3", 998, 1000, all), { file: "a/04.mp3", second: 1000 });
	assert.deepEqual(forwardTarget(FILES, "a/01.mp3", 7, Number.NaN, all), { file: "a/01.mp3", second: 12 });
});
