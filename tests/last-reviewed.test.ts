// Automatic tests for the "Last reviewed" column (release 1.15.0, spec §9): one part for each line of
// the spec's table "Is it safe?". The only thing kept about a quick review is the day.

import { test } from "node:test";
import assert from "node:assert/strict";
import { isDay, laterDay } from "../src/dates.ts";
import { applyChanges, changesBetween, changesFrom } from "../src/records/merge.ts";
import { waitingClicksFrom, waitingClicksOf } from "../src/records/vocabulary-data.ts";
import { ankiExport } from "../src/tools/anki-export.ts";
import { Vocabulary } from "../src/words/vocabulary.ts";

const HEADER = "Word,Status,Added,Status changed\r\n";
const HEADER_WITH_DAY = "Word,Status,Added,Status changed,Last reviewed\r\n";

function read(text: string, order: "mdy" | "dmy" = "mdy"): Vocabulary {
	const { vocabulary, problems } = Vocabulary.fromCsv(text, order);
	assert.deepEqual(problems, []);
	return vocabulary;
}

// A file from before 1.15.0, with everything a file can have: Sentences, Meanings, a column of your own.
const OLD_FILE =
	"Word,Status,Added,Status changed,Sentence 1,Text 1,Sentence 2,Text 2,Meaning 1,Meaning 2,My note\r\n" +
	'stiff,Learning 2,2026-12-07,2026-12-25,"A stiff, ""Eton"" collar.",Books/Narnia.epub,,,adj. 坚硬的,adj. 僵硬的,\r\n' +
	"the,Known,2026-12-07,2026-12-07,,,,,,, kept as typed \r\n" +
	"run,Learning 1,2026-12-08,2026-12-08,They run.,a.md,We run.,b.md,vi. 跑,,\r\n";

const dayOf = (vocabulary: Vocabulary, word: string) => vocabulary.entryOf(word)?.lastReviewed;

// --- Writing the day ---

test("a review writes the day; the same day again changes nothing", () => {
	const vocabulary = read(HEADER + "shop,Learning 1,2026-12-01,2026-12-02\r\n" + "cat,Known,2026-12-01,2026-12-01\r\n");
	assert.equal(dayOf(vocabulary, "shop"), "");
	assert.equal(vocabulary.markReviewed("Shop", "2026-12-28"), true);
	assert.equal(vocabulary.markReviewed("shop", "2026-12-28"), false);
	// After "Status changed"; a Word never reviewed has an empty cell. No other date moves.
	assert.equal(
		vocabulary.toCsv(),
		HEADER_WITH_DAY + "shop,Learning 1,2026-12-01,2026-12-02,2026-12-28\r\n" + "cat,Known,2026-12-01,2026-12-01,\r\n",
	);
	assert.equal(vocabulary.markReviewed("shop", "2026-12-30"), true);
	assert.equal(dayOf(vocabulary, "shop"), "2026-12-30"); // only the last day, never a list
});

test("a Word that isn't saved gets no day, and no row", () => {
	const vocabulary = new Vocabulary();
	assert.equal(vocabulary.markReviewed("shop", "2026-12-28"), false);
	assert.equal(vocabulary.size, 0);
});

test("a new Status keeps the day; New loses it with everything else", () => {
	const vocabulary = read(HEADER_WITH_DAY + "shop,Learning 1,2026-12-01,2026-12-02,2026-12-20\r\n");
	vocabulary.setStatus("shop", "learning-2", "2026-12-28");
	assert.equal(dayOf(vocabulary, "shop"), "2026-12-20");
	vocabulary.setStatus("shop", "new", "2026-12-28");
	vocabulary.setStatus("shop", "learning-1", "2026-12-29");
	assert.equal(dayOf(vocabulary, "shop"), "");
	assert.equal(vocabulary.toCsv(), HEADER + "shop,Learning 1,2026-12-29,2026-12-29\r\n"); // no day left: no column
});

// --- Table, line 1: an old file without the column ---

test("line 1: an old file is read and written letter for letter the same", () => {
	assert.equal(read(OLD_FILE).toCsv(), OLD_FILE);
	const changed = read(OLD_FILE);
	changed.setStatus("run", "learning-2", "2026-12-28"); // a click isn't a review: still no column
	assert.equal(changed.toCsv(), OLD_FILE.replace("run,Learning 1,2026-12-08,2026-12-08", "run,Learning 2,2026-12-08,2026-12-28"));
});

test("line 1: the first review adds the column and changes nothing else", () => {
	const vocabulary = read(OLD_FILE);
	vocabulary.markReviewed("stiff", "2026-12-28");
	const expected = OLD_FILE.replace("Status changed,", "Status changed,Last reviewed,")
		.replace("2026-12-25,", "2026-12-25,2026-12-28,")
		.replace("2026-12-07,2026-12-07,", "2026-12-07,2026-12-07,,")
		.replace("2026-12-08,2026-12-08,", "2026-12-08,2026-12-08,,");
	assert.equal(vocabulary.toCsv(), expected);
	assert.equal(read(expected).toCsv(), expected);
});

// --- Line 2: 1.14.1 wrote the file. It takes the column for one of your own: behind the Meanings ---

test("line 2: the column is found by its name, wherever it stands, and goes back to its place", () => {
	const by1141 =
		"Word,Status,Added,Status changed,Meaning 1,My note,Last reviewed\r\n" +
		"shop,Learning 2,2026-12-01,2026-12-28,n. 商店,a note,2026-12-20\r\n" +
		"cat,Learning 1,2026-12-01,2026-12-01,n. 猫,,\r\n";
	const vocabulary = read(by1141);
	assert.equal(dayOf(vocabulary, "shop"), "2026-12-20");
	assert.equal(dayOf(vocabulary, "cat"), "");
	assert.equal(
		vocabulary.toCsv(),
		"Word,Status,Added,Status changed,Last reviewed,Meaning 1,My note\r\n" +
			"shop,Learning 2,2026-12-01,2026-12-28,2026-12-20,n. 商店,a note\r\n" +
			"cat,Learning 1,2026-12-01,2026-12-01,,n. 猫,\r\n",
	);
	assert.deepEqual(vocabulary.rowOf("shop")?.own, [["My note", "a note"]]); // not one of your own columns
});

test("line 2: capitals and spaces in the name don't matter; a second such column stays your own", () => {
	const text = "Word,Status, last  REVIEWED ,Last reviewed\r\n" + "shop,Known,2026-12-20,mine\r\n";
	const vocabulary = read(text);
	assert.equal(dayOf(vocabulary, "shop"), "2026-12-20");
	assert.deepEqual(vocabulary.rowOf("shop")?.own, [["Last reviewed", "mine"]]);
});

// --- Line 3: dates changed by Excel ---

test("line 3: every style Excel writes is read", () => {
	for (const written of ["12/28/2026", "2026/12/28", "46384", "28-Dec-26", "2026年12月28日", "2026-12-28 0:00"]) {
		const vocabulary = read(HEADER_WITH_DAY + `shop,Learning 1,2026-12-01,2026-12-01,${written}\r\n`);
		assert.equal(dayOf(vocabulary, "shop"), "2026-12-28", written);
	}
});

test("line 3: a review day can settle the file's date style, for the other columns too", () => {
	// Only the review day shows that the day comes first (28 can't be a month). The computer says month first.
	const file = HEADER_WITH_DAY + "shop,Learning 1,3/12/2026,4/12/2026,28/12/2026\r\n";
	assert.equal(read(file, "mdy").toCsv(), HEADER_WITH_DAY + "shop,Learning 1,2026-12-03,2026-12-04,2026-12-28\r\n");
	// And the other way: "Added" settles the review day.
	const other = HEADER_WITH_DAY + "shop,Learning 1,25/11/2026,25/11/2026,3/12/2026\r\n";
	assert.equal(dayOf(read(other, "mdy"), "shop"), "2026-12-03");
});

test("line 3: something that isn't a date is kept as written, and the next review replaces it", () => {
	const vocabulary = read(HEADER_WITH_DAY + "shop,Learning 1,2026-12-01,2026-12-01,last week\r\n");
	assert.equal(dayOf(vocabulary, "shop"), "last week");
	assert.equal(vocabulary.toCsv(), HEADER_WITH_DAY + "shop,Learning 1,2026-12-01,2026-12-01,last week\r\n");
	assert.equal(vocabulary.markReviewed("shop", "2026-12-28"), true);
	assert.equal(dayOf(vocabulary, "shop"), "2026-12-28");
});

// --- Line 4: the file is open in Excel: a review day waits like a click ---

test("line 4: a review day counts as an unsaved click, and comes back after a restart", () => {
	const file = read(OLD_FILE);
	const memory = file.clone();
	memory.markReviewed("stiff", "2026-12-28");
	const waiting = changesBetween(file, memory);
	assert.deepEqual(
		waiting.map((change) => [change.word, change.before?.lastReviewed, change.after?.lastReviewed]),
		[["stiff", "", "2026-12-28"]],
	);
	// data.json, closing Obsidian, starting again:
	const kept: unknown = JSON.parse(JSON.stringify(waiting.map((change) => ({ language: "en", ...change }))));
	const back = waitingClicksOf(waitingClicksFrom(kept), "en");
	assert.deepEqual(back, waiting);
	const { vocabulary, handEditWon } = applyChanges(read(OLD_FILE), back);
	assert.deepEqual(handEditWon, []);
	assert.equal(vocabulary.toCsv(), memory.toCsv());
});

test("line 4: you changed other Words in Excel meanwhile: both are kept", () => {
	const file = read(OLD_FILE);
	const memory = file.clone();
	memory.markReviewed("stiff", "2026-12-28");
	const disk = read(OLD_FILE.replace("run,Learning 1", "run,Known"));
	const { vocabulary, handEditWon } = applyChanges(disk, changesBetween(file, memory));
	assert.deepEqual(handEditWon, []);
	assert.equal(vocabulary.statusOf("run"), "known");
	assert.equal(dayOf(vocabulary, "stiff"), "2026-12-28");
});

// --- Line 5 (a trap): clicks that waited in data.json under 1.14.1 have no such field ---

// A row as 1.14.1 kept it.
const oldRow = (status: string, own: [string, string][] = []) => ({
	status,
	added: "2026-12-01",
	statusChanged: "2026-12-01",
	sentences: [],
	meanings: ["n. 商店"],
	own,
});
const SHOP_FILE = "Word,Status,Added,Status changed,Meaning 1\r\nshop,Learning 1,2026-12-01,2026-12-01,n. 商店\r\n";

test("line 5: a click that waited under 1.14.1 goes in, not dropped as \"changed by hand\"", () => {
	const kept: unknown = JSON.parse(
		JSON.stringify([
			{ language: "en", word: "shop", before: oldRow("learning-1"), after: oldRow("known") },
			{ language: "en", word: "cat", before: null, after: oldRow("learning-1") },
		]),
	);
	const { vocabulary, handEditWon } = applyChanges(read(SHOP_FILE), waitingClicksOf(waitingClicksFrom(kept), "en"));
	assert.deepEqual(handEditWon, []);
	assert.equal(vocabulary.statusOf("shop"), "known");
	assert.equal(dayOf(vocabulary, "shop"), "");
	assert.equal(vocabulary.statusOf("cat"), "learning-1");
	assert.ok(!vocabulary.toCsv().includes("undefined"));
	assert.ok(!vocabulary.toCsv().includes("Last reviewed"));
});

test("line 5: back to 1.14.1 for a while, a click waited there: the day in \"your own\" columns is found", () => {
	const own: [string, string][] = [
		["My note", "a note"],
		["Last reviewed", "2026-12-20"],
	];
	const file = "Word,Status,Added,Status changed,Meaning 1,My note,Last reviewed\r\nshop,Learning 1,2026-12-01,2026-12-01,n. 商店,a note,2026-12-20\r\n";
	const clicks = changesFrom([{ word: "shop", before: oldRow("learning-1", own), after: oldRow("known", own) }]);
	const { vocabulary, handEditWon } = applyChanges(read(file), clicks);
	assert.deepEqual(handEditWon, []);
	assert.equal(vocabulary.statusOf("shop"), "known");
	assert.equal(dayOf(vocabulary, "shop"), "2026-12-20");
});

test("line 5: a strange day in data.json: that click is left out, as with every strange value", () => {
	assert.deepEqual(changesFrom([{ word: "shop", before: null, after: { ...oldRow("known"), lastReviewed: 5 } }]), []);
});

// --- Line 6 (a trap): Undo puts a whole row back ---

test("line 6: Undo after a review: the Status goes back, the later day stays", () => {
	const vocabulary = read(HEADER_WITH_DAY + "shop,Learning 1,2026-12-01,2026-12-02,2026-12-20\r\n");
	const picture = vocabulary.takePicture(["shop"]);
	vocabulary.setStatus("shop", "learning-2", "2026-12-28");
	vocabulary.markReviewed("shop", "2026-12-28");
	vocabulary.putBack(picture);
	assert.equal(vocabulary.toCsv(), HEADER_WITH_DAY + "shop,Learning 1,2026-12-01,2026-12-02,2026-12-28\r\n");
});

test("line 6: the Word's first review, too: no day in the picture", () => {
	const vocabulary = read(HEADER + "shop,Learning 1,2026-12-01,2026-12-02\r\n");
	const picture = vocabulary.takePicture(["shop"]);
	vocabulary.setStatus("shop", "learning-2", "2026-12-28");
	vocabulary.markReviewed("shop", "2026-12-28");
	vocabulary.putBack(picture);
	assert.equal(dayOf(vocabulary, "shop"), "2026-12-28");
	assert.equal(vocabulary.statusOf("shop"), "learning-1");
});

test("line 6: Undo of New brings the Word back with its day", () => {
	const text = HEADER_WITH_DAY + "shop,Learning 1,2026-12-01,2026-12-02,2026-12-20\r\n";
	const vocabulary = read(text);
	const picture = vocabulary.takePicture(["shop"]);
	vocabulary.setStatus("shop", "new", "2026-12-28");
	vocabulary.putBack(picture);
	assert.equal(vocabulary.toCsv(), text);
});

test("the later of two days", () => {
	assert.equal(laterDay("2026-12-20", "2026-12-28"), "2026-12-28");
	assert.equal(laterDay("2026-12-28", "2026-12-20"), "2026-12-28");
	assert.equal(laterDay("", "2026-12-28"), "2026-12-28");
	assert.equal(laterDay("2026-12-28", ""), "2026-12-28");
	assert.equal(laterDay("last week", "2026-12-28"), "2026-12-28");
	assert.equal(laterDay("last week", ""), "last week");
	assert.equal(isDay("2026-12-28"), true);
	assert.equal(isDay("28.12.2026"), false);
});

// --- Line 7: backups are whole copies ---

test("line 7: a backup from before the first review, put back: read well, and the days are gone", () => {
	const vocabulary = read(OLD_FILE);
	vocabulary.markReviewed("stiff", "2026-12-28");
	// You put the old backup back. Nothing was unsaved, so the file's version is simply taken.
	const { vocabulary: after } = applyChanges(read(OLD_FILE), changesBetween(vocabulary, vocabulary.clone()));
	assert.equal(after.toCsv(), OLD_FILE);
});

// --- Line 8: Export for Anki ---

test("line 8: Export for Anki gives the same text with and without days", () => {
	const without = read(OLD_FILE);
	const withDays = read(OLD_FILE);
	for (const word of withDays.words()) withDays.markReviewed(word, "2026-12-28");
	const text = (vocabulary: Vocabulary) => ankiExport(vocabulary.allEntries(), () => "x", "Ob Reader English");
	assert.deepEqual(text(withDays), text(without));
	assert.equal(text(withDays).count, 2);
});
