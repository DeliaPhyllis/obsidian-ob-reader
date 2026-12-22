// Automatic tests for reading-log.ts: adding rows to Reading log.csv, following renamed files,
// what happens after a hand edit (spec §11, the six rules of §9.5), and the three upgrades:
// step 15 (View and Language), stage 2a step 11 (Text → File, Language code) and stage 11.5 step 1
// (Seconds, Words estimated), on every old shape of the file (stage 2a spec §12.2).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readLogRows, readTime, readingKind, readingLogDataFrom, updateLog } from "../src/records/reading-log.ts";
import { Languages } from "../src/languages.ts";
import type { LogRow } from "../src/records/reading-session.ts";

const BOM = "﻿";
const HEADER = "Date,Start,Minutes,Seconds,File,View,Language,Language code,Pages read,Words read,Words estimated\r\n";
// The header stage 2a wrote (1.1.0 to 1.11.1).
const HEADER_2A = "Date,Start,Minutes,File,View,Language,Language code,Pages read,Words read\r\n";
// The header step 15 wrote (v1's last shape).
const STEP_15_HEADER = "Date,Start,Minutes,Text,View,Language,Pages read,Words read\r\n";
// The header step 14 wrote, before View and Language.
const STEP_14_HEADER = "Date,Start,Minutes,Text,Pages read,Words read\r\n";
const row = (more: Partial<LogRow> = {}): LogRow => ({
	date: "2026-11-27",
	start: "20:15",
	minutes: 23,
	seconds: 1380,
	file: "Reading/BBC shops.md",
	view: "Reader",
	language: "English",
	languageCode: "en",
	pages: 3,
	words: 270,
	wordsEstimated: null,
	...more,
});
const ROW_LINE = "2026-11-27,20:15,23,1380,Reading/BBC shops.md,Reader,English,en,3,270,\r\n";

function result(update: ReturnType<typeof updateLog>): { text: string | null; upgraded: boolean } {
	assert.ok(!("problem" in update), "no problem expected");
	return update;
}
function newText(update: ReturnType<typeof updateLog>): string | null {
	return result(update).text;
}

test("the first row makes the file, with the column names and the BOM for Excel", () => {
	assert.equal(newText(updateLog(null, [row()], [], "mdy")), BOM + HEADER + ROW_LINE);
});

test("new rows go at the end; a file name with a comma is put in quote marks", () => {
	const file = BOM + HEADER + "2026-11-26,09:00,5,300,a.md,Reader,English,en,1,180,\r\n";
	assert.equal(
		newText(updateLog(file, [row({ file: "Reading/Shops, markets.md" })], [], "mdy")),
		file + '2026-11-27,20:15,23,1380,"Reading/Shops, markets.md",Reader,English,en,3,270,\r\n',
	);
});

test("nothing to do: no write", () => {
	const file = BOM + HEADER + "2026-11-26,09:00,5,300,a.md,Reader,English,en,1,180,\r\n";
	assert.equal(newText(updateLog(file, [], [{ oldPath: "b.md", newPath: "c.md" }], "mdy")), null);
	assert.equal(newText(updateLog(file, [], [], "mdy")), null);
	assert.equal(newText(updateLog(null, [], [{ oldPath: "b.md", newPath: "c.md" }], "mdy")), null);
	assert.equal(newText(updateLog(null, [], [], "mdy")), null);
	// And a file that's already new isn't "upgraded".
	assert.equal(result(updateLog(file, [row()], [], "mdy")).upgraded, false);
});

test("the same row twice (after Obsidian quit) = the same Date, Start, File and View", () => {
	const file = BOM + HEADER + "2026-11-27,20:15,25,1500,Reading/BBC shops.md,Reader,English,en,3,270,\r\n";
	assert.equal(newText(updateLog(file, [row()], [], "mdy")), null);
	// Another View at the same minute is another session (🎓 from Plain view into the Reader).
	assert.equal(
		newText(updateLog(file, [row({ view: "Plain view" })], [], "mdy")),
		file + "2026-11-27,20:15,23,1380,Reading/BBC shops.md,Plain view,English,en,3,270,\r\n",
	);
});

test("a renamed file, or a renamed folder: the File column follows", () => {
	const file =
		BOM +
		HEADER +
		"2026-11-26,09:00,5,300,Sample Texts/a.md,Reader,English,en,1,180,\r\n" +
		"2026-11-26,10:00,5,300,Other/a.md,Reader,English,en,1,180,\r\n";
	assert.equal(
		newText(updateLog(file, [], [{ oldPath: "Sample Texts/a.md", newPath: "Sample Texts/b.md" }], "mdy")),
		BOM +
			HEADER +
			"2026-11-26,09:00,5,300,Sample Texts/b.md,Reader,English,en,1,180,\r\n" +
			"2026-11-26,10:00,5,300,Other/a.md,Reader,English,en,1,180,\r\n",
	);
	assert.equal(
		newText(updateLog(file, [], [{ oldPath: "Sample Texts", newPath: "Texts" }], "mdy")),
		BOM +
			HEADER +
			"2026-11-26,09:00,5,300,Texts/a.md,Reader,English,en,1,180,\r\n" +
			"2026-11-26,10:00,5,300,Other/a.md,Reader,English,en,1,180,\r\n",
	);
});

test("rule 3: dates and times Excel changed are written back Ob Reader's way", () => {
	const file =
		HEADER + "11/26/2026,8:15 PM,5,300,a.md,Reader,English,en,1,180,\r\n3/4/2026,20:15:00,5,300,a.md,Reader,English,en,1,180,\r\n";
	assert.equal(
		newText(updateLog(file, [], [], "dmy")),
		BOM +
			HEADER +
			"2026-11-26,20:15,5,300,a.md,Reader,English,en,1,180,\r\n" +
			"2026-03-04,20:15,5,300,a.md,Reader,English,en,1,180,\r\n",
	);
});

test("rule 4: your own column, and columns in another order, are kept", () => {
	const file =
		BOM +
		"File,Date,Start,Minutes,Seconds,Language code,Language,View,Pages read,Words read,Words estimated,My note\r\n" +
		"a.md,2026-11-26,09:00,5,300,en,English,Reader,1,180,,good\r\n";
	assert.equal(
		newText(updateLog(file, [row()], [], "mdy")),
		file + "Reading/BBC shops.md,2026-11-27,20:15,23,1380,en,English,Reader,3,270,,\r\n",
	);
});

test("rule 6: a broken file is left alone", () => {
	assert.deepEqual(updateLog(HEADER + 'x,"open', [row()], [], "mdy"), { problem: { kind: "open-quote" } });
	assert.deepEqual(updateLog(HEADER + "2026-11-26,09:00,5,300,�.md,Reader,English,en,1,180,\r\n", [row()], [], "mdy"), {
		problem: { kind: "not-utf8" },
	});
	assert.deepEqual(
		updateLog("Date,Start,Minutes,View,Language,Language code,Pages read,Words read\r\n", [row()], [], "mdy"),
		{ problem: { kind: "missing-column", column: "File" } },
	);
});

test("an empty file gets the column names", () => {
	assert.equal(newText(updateLog(BOM, [row()], [], "mdy")), BOM + HEADER + ROW_LINE);
});

// --- Stage 2a step 11: the upgrade of a file from step 15 ---

test("upgrade from step 15: Text becomes File, Language code goes in after Language, old rows say en", () => {
	const old =
		BOM +
		STEP_15_HEADER +
		"2026-11-27,16:53,2,Test.md,Reader,English,0,0\r\n" +
		"2026-11-27,17:03,1,Sample Texts/The lighthouse keeper.md,Reader,English,3,551\r\n";
	const upgraded =
		BOM +
		HEADER +
		"2026-11-27,16:53,2,120,Test.md,Reader,English,en,0,0,\r\n" +
		"2026-11-27,17:03,1,60,Sample Texts/The lighthouse keeper.md,Reader,English,en,3,551,\r\n";
	// At start, with nothing to add: the file is still upgraded (so you see it at once).
	assert.deepEqual(result(updateLog(old, [], [], "mdy")), { text: upgraded, upgraded: true });
	// With a new row: upgraded, and the new row goes at the end.
	assert.equal(newText(updateLog(old, [row()], [], "mdy")), upgraded + ROW_LINE);
	// Upgraded once: the next time, there's nothing to change.
	assert.deepEqual(result(updateLog(upgraded, [], [], "mdy")), { text: null, upgraded: false });
});

test("upgrade from step 15: your own columns stay, and so does a different column order", () => {
	const old =
		BOM +
		"My note,Language,Text,Date,Start,Minutes,View,Pages read,Words read,Mood\r\n" +
		"nice,English,a.md,2026-11-26,09:00,5,Reader,1,180,happy\r\n";
	assert.equal(
		newText(updateLog(old, [row()], [], "mdy")),
		BOM +
			"My note,Language,Language code,File,Date,Start,Minutes,Seconds,View,Pages read,Words read,Words estimated,Mood\r\n" +
			"nice,English,en,a.md,2026-11-26,09:00,5,300,Reader,1,180,,happy\r\n" +
			",English,en,Reading/BBC shops.md,2026-11-27,20:15,23,1380,Reader,3,270,,\r\n",
	);
});

test("upgrade from step 15: a short row (cut off by hand) still gets its cell in the right place", () => {
	const old = STEP_15_HEADER + "2026-11-26,09:00,5\r\n" + "\r\n" + "2026-11-26,10:00,7,b.md,Reader,English,2,300\r\n";
	assert.equal(
		newText(updateLog(old, [], [], "mdy")),
		BOM + HEADER + "2026-11-26,09:00,5,300,,,,en,,,\r\n" + "2026-11-26,10:00,7,420,b.md,Reader,English,en,2,300,\r\n",
	);
});

test("upgrade from step 15: a row from before the upgrade isn't added twice either", () => {
	const old = BOM + STEP_15_HEADER + "2026-11-27,20:15,25,Reading/BBC shops.md,Reader,English,3,270\r\n";
	assert.equal(
		newText(updateLog(old, [row()], [], "mdy")),
		BOM + HEADER + "2026-11-27,20:15,25,1500,Reading/BBC shops.md,Reader,English,en,3,270,\r\n",
	);
});

// --- A file from step 14 gets both upgrades at once ---

test("upgrade from step 14: View, Language and Language code after Text, and Text becomes File", () => {
	const old =
		BOM +
		STEP_14_HEADER +
		"2026-11-27,16:53,2,Test.md,0,0\r\n" +
		"2026-11-27,17:03,1,Sample Texts/The lighthouse keeper.md,3,551\r\n";
	const upgraded =
		BOM +
		HEADER +
		"2026-11-27,16:53,2,120,Test.md,Reader,English,en,0,0,\r\n" +
		"2026-11-27,17:03,1,60,Sample Texts/The lighthouse keeper.md,Reader,English,en,3,551,\r\n";
	assert.deepEqual(result(updateLog(old, [], [], "mdy")), { text: upgraded, upgraded: true });
	assert.equal(newText(updateLog(old, [row()], [], "mdy")), upgraded + ROW_LINE);
	assert.equal(newText(updateLog(upgraded, [], [], "mdy")), null);
});

test("upgrade from step 14: your own columns stay, and so does a different column order", () => {
	const old = BOM + "My note,Text,Date,Start,Minutes,Pages read,Words read,Mood\r\n" + "nice,a.md,2026-11-26,09:00,5,1,180,happy\r\n";
	assert.equal(
		newText(updateLog(old, [row()], [], "mdy")),
		BOM +
			"My note,File,View,Language,Language code,Date,Start,Minutes,Seconds,Pages read,Words read,Words estimated,Mood\r\n" +
			"nice,a.md,Reader,English,en,2026-11-26,09:00,5,300,1,180,,happy\r\n" +
			",Reading/BBC shops.md,Reader,English,en,2026-11-27,20:15,23,1380,3,270,,\r\n",
	);
});

test("upgrade from step 14: a short row still gets its cells in the right place, and no row is lost", () => {
	const old = STEP_14_HEADER + "2026-11-26,09:00,5\r\n" + "\r\n" + "2026-11-26,10:00,7,b.md,2,300\r\n";
	assert.equal(
		newText(updateLog(old, [], [], "mdy")),
		BOM + HEADER + "2026-11-26,09:00,5,300,,Reader,English,en,,,\r\n" + "2026-11-26,10:00,7,420,b.md,Reader,English,en,2,300,\r\n",
	);
});

// --- Half-changed and really broken files are refused (rule 6) ---

test("a half-changed file (changed by hand) is broken: Ob Reader doesn't guess", () => {
	// File, but no Language code.
	assert.deepEqual(
		updateLog("Date,Start,Minutes,File,View,Language,Pages read,Words read\r\n", [row()], [], "mdy"),
		{ problem: { kind: "missing-column", column: "Language code" } },
	);
	// Language code, but still Text (File changed back to Text by hand).
	assert.deepEqual(
		updateLog("Date,Start,Minutes,Text,View,Language,Language code,Pages read,Words read\r\n", [row()], [], "mdy"),
		{ problem: { kind: "missing-column", column: "File" } },
	);
	// Language code in a step-14 file.
	assert.deepEqual(
		updateLog("Date,Start,Minutes,Text,Language code,Pages read,Words read\r\n", [row()], [], "mdy"),
		{ problem: { kind: "missing-column", column: "View" } },
	);
	// Step 15 half done: View there but Language gone (or the other way round).
	assert.deepEqual(updateLog("Date,Start,Minutes,Text,View,Pages read,Words read\r\n", [row()], [], "mdy"), {
		problem: { kind: "missing-column", column: "Language" },
	});
	assert.deepEqual(updateLog("Date,Start,Minutes,Text,Language,Pages read,Words read\r\n", [row()], [], "mdy"), {
		problem: { kind: "missing-column", column: "View" },
	});
});

test("a really broken old file is still refused", () => {
	// A step-14 file with a column missing.
	assert.deepEqual(updateLog("Date,Start,Minutes,Text,Words read\r\n", [row()], [], "mdy"), {
		problem: { kind: "missing-column", column: "Pages read" },
	});
	// A step-15 file with a column missing.
	assert.deepEqual(updateLog("Date,Start,Minutes,Text,View,Language,Pages read\r\n", [row()], [], "mdy"), {
		problem: { kind: "missing-column", column: "Words read" },
	});
	// Neither Text nor File.
	assert.deepEqual(updateLog("Date,Start,Minutes,Pages read,Words read\r\n", [row()], [], "mdy"), {
		problem: { kind: "missing-column", column: "File" },
	});
	// An old file with a quote mark never closed.
	assert.deepEqual(updateLog(STEP_15_HEADER + '2026-11-26,09:00,5,"a.md,Reader,English,1,180\r\n', [], [], "mdy"), {
		problem: { kind: "open-quote" },
	});
});

// --- The Language and Language code cells ---

test("Language is the language's own name, Language code its code", () => {
	const languages = new Languages("en");
	assert.deepEqual(readingKind("Reader", "en", languages), { view: "Reader", language: "English", languageCode: "en" });
	assert.deepEqual(readingKind("Plain view", "de", languages), {
		view: "Plain view",
		language: "Deutsch",
		languageCode: "de",
	});
	assert.equal(readingKind("Plain view", "zh", languages).language, "中文");
	assert.equal(readingKind("Plain view", "ja", languages).language, "日本語");
	// The own name, whatever Obsidian's language is.
	assert.equal(readingKind("Plain view", "de", new Languages("zh")).language, "Deutsch");
	// A language Ob Reader doesn't know (saved as typed): what was typed, in both cells.
	assert.deepEqual(readingKind("Plain view", "Klingonisch", languages), {
		view: "Plain view",
		language: "Klingonisch",
		languageCode: "Klingonisch",
	});
});

test("a Plain view row in another language", () => {
	const file = BOM + HEADER + ROW_LINE;
	const plain = row({ file: "Books/Der Prozess.txt", view: "Plain view", language: "Deutsch", languageCode: "de" });
	assert.equal(
		newText(updateLog(file, [plain], [], "mdy")),
		file + "2026-11-27,20:15,23,1380,Books/Der Prozess.txt,Plain view,Deutsch,de,3,270,\r\n",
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

// --- data.json ---

test("data.json: broken parts are left out", () => {
	assert.deepEqual(readingLogDataFrom(undefined), { open: [], waiting: [], renames: [] });
	assert.deepEqual(
		readingLogDataFrom({
			open: [{ file: "a.md" }],
			waiting: [row(), "x", row({ view: 5 as unknown as string }), row({ languageCode: 1 as unknown as string })],
			renames: [{ oldPath: "a", newPath: "b" }],
		}),
		{ open: [], waiting: [row()], renames: [{ oldPath: "a", newPath: "b" }] },
	);
});

test("data.json from step 15: waiting rows and open sessions get file and en", () => {
	const oldRow = {
		date: "2026-11-27",
		start: "20:15",
		minutes: 23,
		text: "Reading/BBC shops.md",
		view: "Reader",
		language: "English",
		pages: 3,
		words: 270,
	};
	const oldSession = { text: "a.md", view: "Reader", language: "English", startMs: 1000, activeMs: 60000, pages: 1, words: 180 };
	assert.deepEqual(readingLogDataFrom({ open: [oldSession], waiting: [oldRow], renames: [] }), {
		open: [{ file: "a.md", view: "Reader", language: "English", languageCode: "en", startMs: 1000, activeMs: 60000, pages: 1, words: 180, wordsEstimated: null }],
		waiting: [row()],
		renames: [],
	});
});

test("data.json from step 14: waiting rows and open sessions get file, Reader, English and en", () => {
	const oldRow = { date: "2026-11-27", start: "20:15", minutes: 23, text: "Reading/BBC shops.md", pages: 3, words: 270 };
	const oldSession = { text: "a.md", startMs: 1000, activeMs: 60000, pages: 1, words: 180 };
	assert.deepEqual(readingLogDataFrom({ open: [oldSession], waiting: [oldRow], renames: [] }), {
		open: [{ file: "a.md", view: "Reader", language: "English", languageCode: "en", startMs: 1000, activeMs: 60000, pages: 1, words: 180, wordsEstimated: null }],
		waiting: [row()],
		renames: [],
	});
});

test("data.json from 2a stays as it is", () => {
	const plain = row({ file: "Books/Der Prozess.txt", view: "Plain view", language: "Deutsch", languageCode: "de" });
	assert.deepEqual(readingLogDataFrom({ open: [], waiting: [plain], renames: [] }).waiting, [plain]);
});

test("a comic's row (stage 2a): Words read empty = not counted; 0 stays 0", () => {
	const comic = row({ file: "Comics/Batman 01.cbz", view: "Plain view", pages: 12, words: null });
	assert.equal(newText(updateLog(null, [comic], [], "mdy")), BOM + HEADER + "2026-11-27,20:15,23,1380,Comics/Batman 01.cbz,Plain view,English,en,12,,\r\n");
	const zero = row({ words: 0 });
	assert.ok(newText(updateLog(null, [zero], [], "mdy"))?.endsWith(",3,0,\r\n"));
	// A comic session waiting in data.json keeps its empty Words read.
	const saved = { open: [], waiting: [comic], renames: [] };
	assert.equal(readingLogDataFrom(saved).waiting[0]?.words, null);
});

test("2b: reading the rows back, in Ob Reader's style, with renames still waiting", () => {
	const text =
		BOM +
		"Date,Start,Minutes,File,View,Language,Language code,Pages read,Words read,My note\r\n" +
		"12/1/2026,8:06 PM,4,Books/Alice.epub,Plain view,English,en,22,3577,good\r\n" +
		"2026-12-02,09:00,x,Books/Alice.epub,Reader,English,en,1,10,\r\n";
	const rows = readLogRows(text, [{ oldPath: "Books", newPath: "Read" }], "mdy");
	assert.deepEqual(rows, [
		{ date: "2026-12-01", start: "20:06", minutes: 4, seconds: 240, file: "Read/Alice.epub", view: "Plain view", ...english(22, 3577) },
		{ date: "2026-12-02", start: "09:00", minutes: 0, seconds: 0, file: "Read/Alice.epub", view: "Reader", ...english(1, 10) },
	]);
	assert.ok("problem" in readLogRows("Date,Start\r\n", [], "mdy")); // a broken file
});

// Stage 11.5 step 8 (the Statistics page): the Language, Pages read, Words read and Words estimated
// cells too; an empty cell is null ("not counted").
function english(pages: number | null, words: number | null, wordsEstimated: number | null = null) {
	return { language: "English", languageCode: "en", pages, words, wordsEstimated };
}

test("step 8: rows read back with their Language, Pages read, Words read and Words estimated", () => {
	const text =
		BOM +
		HEADER +
		"2026-12-20,21:10,12,731,Books/Medieval.pdf,Plain view,中文,zh,6,2410,1500\r\n" +
		"2026-12-20,22:00,4,240,Comics/Batman.cbz,Plain view,English,en,8,,\r\n";
	const rows = readLogRows(text, [], "mdy");
	assert.ok(!("problem" in rows));
	assert.deepEqual(
		rows.map(({ language, languageCode, pages, words, wordsEstimated }) => [language, languageCode, pages, words, wordsEstimated]),
		[
			["中文", "zh", 6, 2410, 1500],
			["English", "en", 8, null, null],
		],
	);
});

// --- Stage 11.5 step 1: Seconds and Words estimated (the third upgrade) ---

test("upgrade from 2a: Seconds after Minutes (each row's Minutes × 60), Words estimated after Words read (empty)", () => {
	const old =
		BOM +
		HEADER_2A +
		"2026-12-01,20:06,4,Books/Alice.epub,Plain view,English,en,22,3577\r\n" +
		"2026-12-02,09:00,0,Books/Alice.epub,Reader,English,en,1,10\r\n" +
		"2026-12-02,10:00,12,Comics/Batman.cbz,Plain view,English,en,8,\r\n";
	const upgraded =
		BOM +
		HEADER +
		"2026-12-01,20:06,4,240,Books/Alice.epub,Plain view,English,en,22,3577,\r\n" +
		"2026-12-02,09:00,0,0,Books/Alice.epub,Reader,English,en,1,10,\r\n" +
		"2026-12-02,10:00,12,720,Comics/Batman.cbz,Plain view,English,en,8,,\r\n";
	// At start, with nothing to add: upgraded (so the backup is made, reading-log-file.ts).
	assert.deepEqual(result(updateLog(old, [], [], "mdy")), { text: upgraded, upgraded: true });
	// With a new row: upgraded, and the new row goes at the end with its own Seconds.
	assert.equal(newText(updateLog(old, [row({ seconds: 1384 })], [], "mdy")), upgraded + ROW_LINE.replace(",1380,", ",1384,"));
	// Upgraded once: the next time, there's nothing to change.
	assert.deepEqual(result(updateLog(upgraded, [], [], "mdy")), { text: null, upgraded: false });
});

test("upgrade from 2a: your own columns and column order stay; a Minutes cell changed by hand gives an empty Seconds", () => {
	const old =
		BOM +
		"My note,Words read,Pages read,File,Minutes,Date,Start,View,Language,Language code\r\n" +
		"nice,180,1,a.md,5,2026-11-26,09:00,Reader,English,en\r\n" +
		"odd,90,1,b.md,about 3,2026-11-26,10:00,Reader,English,en\r\n" +
		"short,30,1,c.md\r\n";
	assert.equal(
		newText(updateLog(old, [], [], "mdy")),
		BOM +
			"My note,Words read,Words estimated,Pages read,File,Minutes,Seconds,Date,Start,View,Language,Language code\r\n" +
			"nice,180,,1,a.md,5,300,2026-11-26,09:00,Reader,English,en\r\n" +
			"odd,90,,1,b.md,about 3,,2026-11-26,10:00,Reader,English,en\r\n" +
			"short,30,,1,c.md,,\r\n",
	);
});

test("upgrade from step 14 and 15 files: all three upgrades at once", () => {
	assert.deepEqual(result(updateLog(BOM + STEP_14_HEADER + "2026-11-27,16:53,2,Test.md,0,0\r\n", [], [], "mdy")), {
		text: BOM + HEADER + "2026-11-27,16:53,2,120,Test.md,Reader,English,en,0,0,\r\n",
		upgraded: true,
	});
	assert.deepEqual(result(updateLog(BOM + STEP_15_HEADER + "2026-11-27,16:53,3,Test.md,Reader,English,1,50\r\n", [], [], "mdy")), {
		text: BOM + HEADER + "2026-11-27,16:53,3,180,Test.md,Reader,English,en,1,50,\r\n",
		upgraded: true,
	});
});

test("only one of Seconds and Words estimated (changed by hand): broken, Ob Reader doesn't guess", () => {
	assert.deepEqual(
		updateLog("Date,Start,Minutes,Seconds,File,View,Language,Language code,Pages read,Words read\r\n", [row()], [], "mdy"),
		{ problem: { kind: "missing-column", column: "Words estimated" } },
	);
	assert.deepEqual(
		updateLog("Date,Start,Minutes,File,View,Language,Language code,Pages read,Words read,Words estimated\r\n", [row()], [], "mdy"),
		{ problem: { kind: "missing-column", column: "Seconds" } },
	);
	// A column that's really gone is named, not Seconds (which is only missing because there was no upgrade).
	assert.deepEqual(updateLog("Date,Start,File,View,Language,Language code,Pages read,Words read\r\n", [row()], [], "mdy"), {
		problem: { kind: "missing-column", column: "Minutes" },
	});
});

test("a row with Words estimated (stage 11.5 step 3): the number in its own column; null stays empty", () => {
	const pdf = row({ file: "Books/Scan.pdf", view: "Plain view", pages: 3, words: 180, wordsEstimated: 500 });
	assert.equal(
		newText(updateLog(null, [pdf], [], "mdy")),
		BOM + HEADER + "2026-11-27,20:15,23,1380,Books/Scan.pdf,Plain view,English,en,3,180,500\r\n",
	);
	assert.ok(newText(updateLog(null, [row()], [], "mdy"))?.endsWith(",270,\r\n"));
});

test("a short session: Minutes 0, Seconds 20", () => {
	assert.equal(
		newText(updateLog(null, [row({ minutes: 0, seconds: 20, pages: 0, words: 0 })], [], "mdy")),
		BOM + HEADER + "2026-11-27,20:15,0,20,Reading/BBC shops.md,Reader,English,en,0,0,\r\n",
	);
});

test("data.json from 1.11.1: a waiting row with no seconds gets Minutes × 60 and no estimate", () => {
	const oldRow: Partial<LogRow> = row({ minutes: 7 });
	delete oldRow.seconds;
	delete oldRow.wordsEstimated;
	assert.deepEqual(readingLogDataFrom({ open: [], waiting: [oldRow], renames: [] }).waiting, [row({ minutes: 7, seconds: 420 })]);
	// A row saved by 11.5 keeps its own seconds and estimate.
	const newRow = row({ minutes: 0, seconds: 25, wordsEstimated: 250 });
	assert.deepEqual(readingLogDataFrom({ open: [], waiting: [newRow], renames: [] }).waiting, [newRow]);
	// Broken ones are left out.
	const broken = [row({ seconds: "x" as unknown as number }), row({ wordsEstimated: "y" as unknown as number })];
	assert.deepEqual(readingLogDataFrom({ open: [], waiting: broken, renames: [] }).waiting, []);
});

test("reading the rows back: Seconds; an empty or not-a-number Seconds counts as Minutes × 60", () => {
	const text =
		BOM +
		HEADER +
		"2026-12-01,20:06,0,25,a.md,Reader,English,en,0,0,\r\n" +
		"2026-12-01,21:00,3,,b.md,Reader,English,en,1,10,\r\n" +
		"2026-12-01,22:00,2,soon,c.md,Reader,English,en,1,10,\r\n";
	const rows = readLogRows(text, [], "mdy");
	assert.ok(!("problem" in rows));
	assert.deepEqual(
		rows.map((r) => [r.file, r.minutes, r.seconds]),
		[
			["a.md", 0, 25],
			["b.md", 3, 180],
			["c.md", 2, 120],
		],
	);
});
