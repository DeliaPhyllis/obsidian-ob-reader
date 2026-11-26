// Automatic tests for vocabulary.ts: the Vocabulary in memory, and its CSV text (spec §9).

import { test } from "node:test";
import assert from "node:assert/strict";
import { Vocabulary, todayString } from "../src/vocabulary.ts";

const HEADER = "Word,Status,Added,Status changed\r\n";

test("a Word that isn't saved is New", () => {
	assert.equal(new Vocabulary().statusOf("shop"), "new");
});

test("saving a New Word gives it today as Added and Status changed", () => {
	const vocabulary = new Vocabulary();
	assert.equal(vocabulary.setStatus("shop", "learning-1", "2026-11-26"), true);
	assert.equal(vocabulary.statusOf("shop"), "learning-1");
	assert.equal(vocabulary.toCsv(), HEADER + "shop,Learning 1,2026-11-26,2026-11-26\r\n");
});

test("changing a Status keeps Added and changes Status changed", () => {
	const vocabulary = new Vocabulary();
	vocabulary.setStatus("shop", "learning-1", "2026-11-26");
	vocabulary.setStatus("shop", "known", "2026-11-28");
	assert.equal(vocabulary.toCsv(), HEADER + "shop,Known,2026-11-26,2026-11-28\r\n");
});

test("the same Status again changes nothing", () => {
	const vocabulary = new Vocabulary();
	vocabulary.setStatus("shop", "learning-2", "2026-11-26");
	assert.equal(vocabulary.setStatus("shop", "learning-2", "2026-11-30"), false);
	assert.equal(vocabulary.entryOf("shop")?.statusChanged, "2026-11-26");
});

test("New takes the Word out at once", () => {
	const vocabulary = new Vocabulary();
	vocabulary.setStatus("shop", "known", "2026-11-26");
	assert.equal(vocabulary.setStatus("shop", "new", "2026-11-27"), true);
	assert.equal(vocabulary.statusOf("shop"), "new");
	assert.equal(vocabulary.size, 0);
	assert.equal(vocabulary.toCsv(), HEADER);
	// New on a Word that isn't saved: nothing to do.
	assert.equal(vocabulary.setStatus("shop", "new", "2026-11-27"), false);
});

test("capitals and the curly apostrophe don't matter: Shop is shop, don’t is don't", () => {
	const vocabulary = new Vocabulary();
	vocabulary.setStatus("Shop", "learning-1", "2026-11-26");
	vocabulary.setStatus("DON’T", "ignored", "2026-11-26");
	assert.equal(vocabulary.statusOf("shop"), "learning-1");
	assert.equal(vocabulary.statusOf("SHOP"), "learning-1");
	assert.equal(vocabulary.statusOf("don't"), "ignored");
	assert.equal(vocabulary.toCsv(), HEADER + "shop,Learning 1,2026-11-26,2026-11-26\r\ndon't,Ignored,2026-11-26,2026-11-26\r\n");
});

test("all five saved Statuses are written and read back", () => {
	const vocabulary = new Vocabulary();
	vocabulary.setStatus("a", "learning-1", "2026-11-26");
	vocabulary.setStatus("b", "learning-2", "2026-11-26");
	vocabulary.setStatus("c", "learning-3", "2026-11-26");
	vocabulary.setStatus("d", "known", "2026-11-26");
	vocabulary.setStatus("e", "ignored", "2026-11-26");
	const { vocabulary: readBack, problems } = Vocabulary.fromCsv(vocabulary.toCsv());
	assert.deepEqual(problems, []);
	assert.deepEqual(
		["a", "b", "c", "d", "e"].map((word) => readBack.statusOf(word)),
		["learning-1", "learning-2", "learning-3", "known", "ignored"],
	);
	assert.equal(readBack.toCsv(), vocabulary.toCsv());
});

test("an empty file, or one with only the column names, has no Words and no problems", () => {
	for (const text of ["", "\r\n", HEADER]) {
		const { vocabulary, problems } = Vocabulary.fromCsv(text);
		assert.equal(vocabulary.size, 0);
		assert.deepEqual(problems, []);
	}
});

test("reading is kind about capitals, spaces and empty rows", () => {
	const text = " word , STATUS ,added,status  changed\r\n Shop ,learning 1,2026-11-26,2026-11-27\r\n,,,\r\n";
	const { vocabulary, problems } = Vocabulary.fromCsv(text);
	assert.deepEqual(problems, []);
	assert.equal(vocabulary.statusOf("shop"), "learning-1");
	assert.equal(vocabulary.toCsv(), HEADER + "shop,Learning 1,2026-11-26,2026-11-27\r\n");
});

test("Sentences and Meanings are read and written back in place (for steps 10 and 12)", () => {
	const text =
		"Word,Status,Added,Status changed,Sentence 1,Text 1,Sentence 2,Text 2,Meaning 1,Meaning 2\r\n" +
		'run,Learning 1,2026-11-25,2026-11-28,"They run a small shop, in town.",Reading/BBC shops.md,,,vt. 经营,vi. 运转\r\n' +
		"shop,Known,2026-11-25,2026-11-25,,,,,,\r\n";
	const { vocabulary, problems } = Vocabulary.fromCsv(text);
	assert.deepEqual(problems, []);
	const run = vocabulary.entryOf("run");
	assert.deepEqual(run?.sentences, [{ sentence: "They run a small shop, in town.", text: "Reading/BBC shops.md" }]);
	assert.deepEqual(run?.meanings, ["vt. 经营", "vi. 运转"]);
	// No gaps: the empty Sentence 2 columns aren't needed any more, so they go.
	assert.equal(
		vocabulary.toCsv(),
		"Word,Status,Added,Status changed,Sentence 1,Text 1,Meaning 1,Meaning 2\r\n" +
			'run,Learning 1,2026-11-25,2026-11-28,"They run a small shop, in town.",Reading/BBC shops.md,vt. 经营,vi. 运转\r\n' +
			"shop,Known,2026-11-25,2026-11-25,,,,\r\n",
	);
});

test("your own columns are kept, after the Meanings", () => {
	const text = "My note,Word,Status,Added,Status changed\r\nlike a store,shop,Known,2026-11-25,2026-11-25\r\n";
	const { vocabulary } = Vocabulary.fromCsv(text);
	vocabulary.setStatus("bread", "learning-1", "2026-11-26");
	assert.equal(
		vocabulary.toCsv(),
		"Word,Status,Added,Status changed,My note\r\n" +
			"shop,Known,2026-11-25,2026-11-25,like a store\r\n" +
			"bread,Learning 1,2026-11-26,2026-11-26,\r\n",
	);
});

test("dates are kept exactly as written", () => {
	const { vocabulary } = Vocabulary.fromCsv(HEADER + "shop,Known,2026/11/25,25.11.2026\r\n");
	assert.equal(vocabulary.toCsv(), HEADER + "shop,Known,2026/11/25,25.11.2026\r\n");
});

test("problems are listed, with Excel's row numbers", () => {
	const text = HEADER + "shop,Learnin 1,,\r\n,Known,,\r\nbread,Known,,\r\nBread,Ignored,,\r\nmilk,New,,\r\n";
	const { vocabulary, problems } = Vocabulary.fromCsv(text);
	assert.deepEqual(problems, [
		{ kind: "unknown-status", row: 2, status: "Learnin 1" },
		{ kind: "no-word", row: 3 },
		{ kind: "twice", row: 5, word: "bread" },
		// New is never saved, so a row with New is a problem too.
		{ kind: "unknown-status", row: 6, status: "New" },
	]);
	assert.equal(vocabulary.statusOf("bread"), "known");
});

test("a file without a Word or Status column is a problem", () => {
	const { problems } = Vocabulary.fromCsv("Name,Level\r\nshop,1\r\n");
	assert.deepEqual(problems, [
		{ kind: "missing-column", column: "Word" },
		{ kind: "missing-column", column: "Status" },
	]);
});

test("today is written as year-month-day, with two-digit months and days", () => {
	assert.equal(todayString(new Date(2026, 0, 5)), "2026-01-05");
	assert.equal(todayString(new Date(2026, 10, 26)), "2026-11-26");
});
