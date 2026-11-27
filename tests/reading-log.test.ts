// Automatic tests for reading-log.ts: adding rows to Reading log.csv, following renamed Texts,
// what happens after a hand edit (spec §11, the six rules of §9.5), and the step-15 upgrade
// (a file from step 14 gets the View and Language columns).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readTime, readingLogDataFrom, updateLog } from "../src/reading-log.ts";
import type { LogRow } from "../src/reading-session.ts";

const BOM = "﻿";
const HEADER = "Date,Start,Minutes,Text,View,Language,Pages read,Words read\r\n";
// The header step 14 wrote, before View and Language.
const OLD_HEADER = "Date,Start,Minutes,Text,Pages read,Words read\r\n";
const row = (more: Partial<LogRow> = {}): LogRow => ({
	date: "2026-11-27",
	start: "20:15",
	minutes: 23,
	text: "Reading/BBC shops.md",
	view: "Reader",
	language: "English",
	pages: 3,
	words: 270,
	...more,
});
const ROW_LINE = "2026-11-27,20:15,23,Reading/BBC shops.md,Reader,English,3,270\r\n";

function newText(result: ReturnType<typeof updateLog>): string | null {
	assert.ok(!("problem" in result), "no problem expected");
	return result.text;
}

test("the first row makes the file, with the column names and the BOM for Excel", () => {
	assert.equal(newText(updateLog(null, [row()], [], "mdy")), BOM + HEADER + ROW_LINE);
});

test("new rows go at the end; a Text name with a comma is put in quote marks", () => {
	const file = BOM + HEADER + "2026-11-26,09:00,5,a.md,Reader,English,1,180\r\n";
	assert.equal(
		newText(updateLog(file, [row({ text: "Reading/Shops, markets.md" })], [], "mdy")),
		file + '2026-11-27,20:15,23,"Reading/Shops, markets.md",Reader,English,3,270\r\n',
	);
});

test("nothing to do: no write", () => {
	const file = BOM + HEADER + "2026-11-26,09:00,5,a.md,Reader,English,1,180\r\n";
	assert.equal(newText(updateLog(file, [], [{ oldPath: "b.md", newPath: "c.md" }], "mdy")), null);
	assert.equal(newText(updateLog(file, [], [], "mdy")), null);
	assert.equal(newText(updateLog(null, [], [{ oldPath: "b.md", newPath: "c.md" }], "mdy")), null);
	assert.equal(newText(updateLog(null, [], [], "mdy")), null);
});

test("a row that's already there (after Obsidian quit) isn't added twice", () => {
	const file = BOM + HEADER + "2026-11-27,20:15,25,Reading/BBC shops.md,Reader,English,3,270\r\n";
	assert.equal(newText(updateLog(file, [row()], [], "mdy")), null);
});

test("a renamed Text, or a renamed folder: the Text column follows", () => {
	const file =
		BOM +
		HEADER +
		"2026-11-26,09:00,5,Sample Texts/a.md,Reader,English,1,180\r\n" +
		"2026-11-26,10:00,5,Other/a.md,Reader,English,1,180\r\n";
	assert.equal(
		newText(updateLog(file, [], [{ oldPath: "Sample Texts/a.md", newPath: "Sample Texts/b.md" }], "mdy")),
		BOM +
			HEADER +
			"2026-11-26,09:00,5,Sample Texts/b.md,Reader,English,1,180\r\n" +
			"2026-11-26,10:00,5,Other/a.md,Reader,English,1,180\r\n",
	);
	assert.equal(
		newText(updateLog(file, [], [{ oldPath: "Sample Texts", newPath: "Texts" }], "mdy")),
		BOM +
			HEADER +
			"2026-11-26,09:00,5,Texts/a.md,Reader,English,1,180\r\n" +
			"2026-11-26,10:00,5,Other/a.md,Reader,English,1,180\r\n",
	);
});

test("rule 3: dates and times Excel changed are written back Ob Reader's way", () => {
	const file = HEADER + "11/26/2026,8:15 PM,5,a.md,Reader,English,1,180\r\n3/4/2026,20:15:00,5,a.md,Reader,English,1,180\r\n";
	assert.equal(
		newText(updateLog(file, [], [], "dmy")),
		BOM + HEADER + "2026-11-26,20:15,5,a.md,Reader,English,1,180\r\n" + "2026-03-04,20:15,5,a.md,Reader,English,1,180\r\n",
	);
});

test("rule 4: your own column, and columns in another order, are kept", () => {
	const file =
		BOM + "Text,Date,Start,Minutes,Language,View,Pages read,Words read,My note\r\n" + "a.md,2026-11-26,09:00,5,English,Reader,1,180,good\r\n";
	assert.equal(
		newText(updateLog(file, [row()], [], "mdy")),
		file + "Reading/BBC shops.md,2026-11-27,20:15,23,English,Reader,3,270,\r\n",
	);
});

test("rule 6: a broken file is left alone", () => {
	assert.deepEqual(updateLog(HEADER + 'x,"open', [row()], [], "mdy"), { problem: { kind: "open-quote" } });
	assert.deepEqual(updateLog(HEADER + "2026-11-26,09:00,5,�.md,Reader,English,1,180\r\n", [row()], [], "mdy"), {
		problem: { kind: "not-utf8" },
	});
	assert.deepEqual(updateLog("Date,Start,Minutes,View,Language,Pages read,Words read\r\n", [row()], [], "mdy"), {
		problem: { kind: "missing-column", column: "Text" },
	});
});

test("an empty file gets the column names", () => {
	assert.equal(newText(updateLog(BOM, [row()], [], "mdy")), BOM + HEADER + ROW_LINE);
});

// --- Step 15: the upgrade (文件升级) ---

test("upgrade: a file from step 14 gets View and Language after Text; the old rows say Reader and English", () => {
	const old =
		BOM +
		OLD_HEADER +
		"2026-11-27,16:53,2,Test.md,0,0\r\n" +
		"2026-11-27,17:03,1,Sample Texts/The lighthouse keeper.md,3,551\r\n";
	const upgraded =
		BOM +
		HEADER +
		"2026-11-27,16:53,2,Test.md,Reader,English,0,0\r\n" +
		"2026-11-27,17:03,1,Sample Texts/The lighthouse keeper.md,Reader,English,3,551\r\n";
	// At start, with nothing to add: the file is still upgraded (so you see it at once).
	assert.equal(newText(updateLog(old, [], [], "mdy")), upgraded);
	// With a new row: upgraded, and the new row goes at the end.
	assert.equal(newText(updateLog(old, [row()], [], "mdy")), upgraded + ROW_LINE);
	// Upgraded once: the next time, there's nothing to change.
	assert.equal(newText(updateLog(upgraded, [], [], "mdy")), null);
});

test("upgrade: your own columns stay, and so does a different column order", () => {
	const old = BOM + "My note,Text,Date,Start,Minutes,Pages read,Words read,Mood\r\n" + "nice,a.md,2026-11-26,09:00,5,1,180,happy\r\n";
	assert.equal(
		newText(updateLog(old, [row()], [], "mdy")),
		BOM +
			"My note,Text,View,Language,Date,Start,Minutes,Pages read,Words read,Mood\r\n" +
			"nice,a.md,Reader,English,2026-11-26,09:00,5,1,180,happy\r\n" +
			",Reading/BBC shops.md,Reader,English,2026-11-27,20:15,23,3,270,\r\n",
	);
});

test("upgrade: a short row (cut off by hand) still gets its cells in the right place, and no row is lost", () => {
	const old = OLD_HEADER + "2026-11-26,09:00,5\r\n" + "\r\n" + "2026-11-26,10:00,7,b.md,2,300\r\n";
	assert.equal(
		newText(updateLog(old, [], [], "mdy")),
		BOM + HEADER + "2026-11-26,09:00,5,,Reader,English\r\n" + "2026-11-26,10:00,7,b.md,Reader,English,2,300\r\n",
	);
});

test("upgrade: a row from before the upgrade isn't added twice either", () => {
	const old = BOM + OLD_HEADER + "2026-11-27,20:15,25,Reading/BBC shops.md,3,270\r\n";
	assert.equal(
		newText(updateLog(old, [row()], [], "mdy")),
		BOM + HEADER + "2026-11-27,20:15,25,Reading/BBC shops.md,Reader,English,3,270\r\n",
	);
});

test("upgrade: a really broken file is still refused", () => {
	// A step-14 file with a column missing.
	assert.deepEqual(updateLog("Date,Start,Minutes,Text,Words read\r\n", [row()], [], "mdy"), {
		problem: { kind: "missing-column", column: "Pages read" },
	});
	// No Text column: not a step-14 file.
	assert.deepEqual(updateLog("Date,Start,Minutes,Pages read,Words read\r\n", [row()], [], "mdy"), {
		problem: { kind: "missing-column", column: "Text" },
	});
	// View there but Language gone (deleted by hand): Ob Reader doesn't guess.
	assert.deepEqual(updateLog("Date,Start,Minutes,Text,View,Pages read,Words read\r\n", [row()], [], "mdy"), {
		problem: { kind: "missing-column", column: "Language" },
	});
	assert.deepEqual(updateLog("Date,Start,Minutes,Text,Language,Pages read,Words read\r\n", [row()], [], "mdy"), {
		problem: { kind: "missing-column", column: "View" },
	});
	// An old file with a quote mark never closed.
	assert.deepEqual(updateLog(OLD_HEADER + '2026-11-26,09:00,5,"a.md,1,180\r\n', [], [], "mdy"), {
		problem: { kind: "open-quote" },
	});
});

test("ready for stage 2a: a Plain view row says so, and isn't mixed up with a Reader row", () => {
	const file = BOM + HEADER + ROW_LINE;
	const plain = row({ view: "Plain view", minutes: 10 });
	assert.equal(
		newText(updateLog(file, [plain], [], "mdy")),
		file + "2026-11-27,20:15,10,Reading/BBC shops.md,Plain view,English,3,270\r\n",
	);
	assert.equal(
		newText(updateLog(null, [row({ language: "Spanish" })], [], "mdy")),
		BOM + HEADER + "2026-11-27,20:15,23,Reading/BBC shops.md,Reader,Spanish,3,270\r\n",
	);
});

test("times in any style", () => {
	assert.equal(readTime("20:15"), "20:15");
	assert.equal(readTime("8:05"), "08:05");
	assert.equal(readTime("12:30 AM"), "00:30");
	assert.equal(readTime("12:30 pm"), "12:30");
	assert.equal(readTime("8:15:00 PM"), "20:15");
	assert.equal(readTime("25:00"), null);
	assert.equal(readTime("soon"), null);
});

test("data.json: broken parts are left out", () => {
	assert.deepEqual(readingLogDataFrom(undefined), { open: [], waiting: [], renames: [] });
	assert.deepEqual(
		readingLogDataFrom({ open: [{ text: "a.md" }], waiting: [row(), "x", row({ view: 5 as unknown as string })], renames: [{ oldPath: "a", newPath: "b" }] }),
		{ open: [], waiting: [row()], renames: [{ oldPath: "a", newPath: "b" }] },
	);
});

test("data.json from step 14: waiting rows and open sessions get Reader and English", () => {
	const oldRow = { date: "2026-11-27", start: "20:15", minutes: 23, text: "Reading/BBC shops.md", pages: 3, words: 270 };
	const oldSession = { text: "a.md", startMs: 1000, activeMs: 60000, pages: 1, words: 180 };
	assert.deepEqual(readingLogDataFrom({ open: [oldSession], waiting: [oldRow], renames: [] }), {
		open: [{ ...oldSession, view: "Reader", language: "English" }],
		waiting: [row()],
		renames: [],
	});
});
