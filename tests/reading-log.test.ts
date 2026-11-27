// Automatic tests for reading-log.ts: adding rows to Reading log.csv, following renamed Texts,
// and what happens after a hand edit (spec §11, the six rules of §9.5).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readTime, readingLogDataFrom, updateLog } from "../src/reading-log.ts";
import type { LogRow } from "../src/reading-session.ts";

const BOM = "﻿";
const HEADER = "Date,Start,Minutes,Text,Pages read,Words read\r\n";
const row = (more: Partial<LogRow> = {}): LogRow => ({
	date: "2026-11-27",
	start: "20:15",
	minutes: 23,
	text: "Reading/BBC shops.md",
	pages: 3,
	words: 270,
	...more,
});

function newText(result: ReturnType<typeof updateLog>): string | null {
	assert.ok(!("problem" in result), "no problem expected");
	return result.text;
}

test("the first row makes the file, with the column names and the BOM for Excel", () => {
	assert.equal(newText(updateLog(null, [row()], [], "mdy")), BOM + HEADER + "2026-11-27,20:15,23,Reading/BBC shops.md,3,270\r\n");
});

test("new rows go at the end; a Text name with a comma is put in quote marks", () => {
	const file = BOM + HEADER + "2026-11-26,09:00,5,a.md,1,180\r\n";
	assert.equal(
		newText(updateLog(file, [row({ text: "Reading/Shops, markets.md" })], [], "mdy")),
		file + '2026-11-27,20:15,23,"Reading/Shops, markets.md",3,270\r\n',
	);
});

test("nothing to do: no write", () => {
	const file = BOM + HEADER + "2026-11-26,09:00,5,a.md,1,180\r\n";
	assert.equal(newText(updateLog(file, [], [{ oldPath: "b.md", newPath: "c.md" }], "mdy")), null);
	assert.equal(newText(updateLog(null, [], [{ oldPath: "b.md", newPath: "c.md" }], "mdy")), null);
});

test("a row that's already there (after Obsidian quit) isn't added twice", () => {
	const file = BOM + HEADER + "2026-11-27,20:15,25,Reading/BBC shops.md,3,270\r\n";
	assert.equal(newText(updateLog(file, [row()], [], "mdy")), null);
});

test("a renamed Text, or a renamed folder: the Text column follows", () => {
	const file = BOM + HEADER + "2026-11-26,09:00,5,Sample Texts/a.md,1,180\r\n" + "2026-11-26,10:00,5,Other/a.md,1,180\r\n";
	assert.equal(
		newText(updateLog(file, [], [{ oldPath: "Sample Texts/a.md", newPath: "Sample Texts/b.md" }], "mdy")),
		BOM + HEADER + "2026-11-26,09:00,5,Sample Texts/b.md,1,180\r\n" + "2026-11-26,10:00,5,Other/a.md,1,180\r\n",
	);
	assert.equal(
		newText(updateLog(file, [], [{ oldPath: "Sample Texts", newPath: "Texts" }], "mdy")),
		BOM + HEADER + "2026-11-26,09:00,5,Texts/a.md,1,180\r\n" + "2026-11-26,10:00,5,Other/a.md,1,180\r\n",
	);
});

test("rule 3: dates and times Excel changed are written back Ob Reader's way", () => {
	const file = "Date,Start,Minutes,Text,Pages read,Words read\r\n11/26/2026,8:15 PM,5,a.md,1,180\r\n3/4/2026,20:15:00,5,a.md,1,180\r\n";
	assert.equal(
		newText(updateLog(file, [], [], "dmy")),
		BOM + HEADER + "2026-11-26,20:15,5,a.md,1,180\r\n" + "2026-03-04,20:15,5,a.md,1,180\r\n",
	);
});

test("rule 4: your own column, and columns in another order, are kept", () => {
	const file = BOM + "Text,Date,Start,Minutes,Pages read,Words read,My note\r\n" + "a.md,2026-11-26,09:00,5,1,180,good\r\n";
	assert.equal(
		newText(updateLog(file, [row()], [], "mdy")),
		file + "Reading/BBC shops.md,2026-11-27,20:15,23,3,270,\r\n",
	);
});

test("rule 6: a broken file is left alone", () => {
	assert.deepEqual(updateLog(HEADER + 'x,"open', [row()], [], "mdy"), { problem: { kind: "open-quote" } });
	assert.deepEqual(updateLog(HEADER + "2026-11-26,09:00,5,�.md,1,180\r\n", [row()], [], "mdy"), {
		problem: { kind: "not-utf8" },
	});
	assert.deepEqual(updateLog("Date,Start,Minutes,Pages read,Words read\r\n", [row()], [], "mdy"), {
		problem: { kind: "missing-column", column: "Text" },
	});
});

test("an empty file gets the column names", () => {
	assert.equal(newText(updateLog(BOM, [row()], [], "mdy")), BOM + HEADER + "2026-11-27,20:15,23,Reading/BBC shops.md,3,270\r\n");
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
		readingLogDataFrom({ open: [{ text: "a.md" }], waiting: [row(), "x"], renames: [{ oldPath: "a", newPath: "b" }] }),
		{ open: [], waiting: [row()], renames: [{ oldPath: "a", newPath: "b" }] },
	);
});
