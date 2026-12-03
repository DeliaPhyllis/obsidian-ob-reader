// Automatic tests for vocabulary.ts: the Vocabulary in memory, and its CSV text (spec §9).

import { test } from "node:test";
import assert from "node:assert/strict";
import { Vocabulary, todayString } from "../src/words/vocabulary.ts";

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

// --- Meanings and Sentences (step 10) ---

test("Meanings are added in the order you pick them, and each gets its own column", () => {
	const vocabulary = new Vocabulary();
	vocabulary.setStatus("run", "learning-1", "2026-11-27");
	assert.equal(vocabulary.addMeaning("run", "vt. 经营"), true);
	assert.equal(vocabulary.addMeaning("run", "vi. 运转"), true);
	assert.equal(vocabulary.addMeaning("run", "vt. 经营"), false); // already there
	assert.equal(
		vocabulary.toCsv(),
		"Word,Status,Added,Status changed,Meaning 1,Meaning 2\r\n" + "run,Learning 1,2026-11-27,2026-11-27,vt. 经营,vi. 运转\r\n",
	);
});

test("a Word with more Meanings than any before it adds Meaning columns", () => {
	const vocabulary = new Vocabulary();
	vocabulary.setStatus("shop", "learning-1", "2026-11-27");
	vocabulary.addMeaning("shop", "n. 商店");
	vocabulary.setStatus("run", "learning-1", "2026-11-27");
	for (const meaning of ["n. 跑", "vi. 跑", "vt. 经营", "我的意思"]) vocabulary.addMeaning("run", meaning);
	const [header, shop] = vocabulary.toCsv().split("\r\n");
	assert.equal(header, "Word,Status,Added,Status changed,Meaning 1,Meaning 2,Meaning 3,Meaning 4");
	assert.equal(shop, "shop,Learning 1,2026-11-27,2026-11-27,n. 商店,,,"); // empty cells, no gaps
});

test("removing a Meaning moves the next ones up, and the last one keeps the Status", () => {
	const vocabulary = new Vocabulary();
	vocabulary.setStatus("run", "learning-1", "2026-11-27");
	vocabulary.addMeaning("run", "n. 跑");
	vocabulary.addMeaning("run", "vt. 经营");
	assert.equal(vocabulary.removeMeaning("run", "n. 跑"), true);
	assert.deepEqual(vocabulary.entryOf("run")?.meanings, ["vt. 经营"]);
	assert.equal(vocabulary.removeMeaning("run", "n. 跑"), false); // not there any more
	vocabulary.removeMeaning("run", "vt. 经营");
	assert.equal(vocabulary.statusOf("run"), "learning-1");
	assert.equal(vocabulary.toCsv(), HEADER + "run,Learning 1,2026-11-27,2026-11-27\r\n");
});

test("a New Word can't get a Meaning or a Sentence (it has no row)", () => {
	const vocabulary = new Vocabulary();
	assert.equal(vocabulary.addMeaning("run", "vt. 经营"), false);
	assert.equal(vocabulary.addSentence("run", { sentence: "They run a shop.", text: "a.md" }), false);
	assert.equal(vocabulary.size, 0);
});

test("the first Sentence is saved next to its Text", () => {
	const vocabulary = new Vocabulary();
	vocabulary.setStatus("run", "learning-1", "2026-11-27");
	vocabulary.addMeaning("run", "vt. 经营");
	vocabulary.addSentence("run", { sentence: "They run a small shop, in the town.", text: "Sample Texts/BBC shops.md" });
	assert.equal(
		vocabulary.toCsv(),
		"Word,Status,Added,Status changed,Sentence 1,Text 1,Meaning 1\r\n" +
			'run,Learning 1,2026-11-27,2026-11-27,"They run a small shop, in the town.",Sample Texts/BBC shops.md,vt. 经营\r\n',
	);
});

test("at most 5 Sentences, and the same one isn't saved twice", () => {
	const vocabulary = new Vocabulary();
	vocabulary.setStatus("run", "learning-1", "2026-11-27");
	assert.equal(vocabulary.addSentence("run", { sentence: "One.", text: "a.md" }), true);
	assert.equal(vocabulary.addSentence("run", { sentence: "One.", text: "a.md" }), false);
	for (const sentence of ["Two.", "Three.", "Four.", "Five."]) vocabulary.addSentence("run", { sentence, text: "a.md" });
	assert.equal(vocabulary.addSentence("run", { sentence: "Six.", text: "a.md" }), false);
	assert.equal(vocabulary.entryOf("run")?.sentences.length, 5);
});

test("Meanings and Sentences come back from the file", () => {
	const vocabulary = new Vocabulary();
	vocabulary.setStatus("run", "learning-1", "2026-11-27");
	vocabulary.addSentence("run", { sentence: "They run a shop.", text: "a.md" });
	vocabulary.addMeaning("run", "vt. 经营");
	vocabulary.addMeaning("run", "我的意思");
	const again = Vocabulary.fromCsv(vocabulary.toCsv()).vocabulary;
	assert.deepEqual(again.entryOf("run")?.meanings, ["vt. 经营", "我的意思"]);
	assert.deepEqual(again.entryOf("run")?.sentences, [{ sentence: "They run a shop.", text: "a.md" }]);
});

test("Undo after picking New brings the Meanings and the Sentence back", () => {
	const vocabulary = new Vocabulary();
	vocabulary.setStatus("run", "learning-1", "2026-11-27");
	vocabulary.addSentence("run", { sentence: "They run a shop.", text: "a.md" });
	vocabulary.addMeaning("run", "vt. 经营");
	const before = vocabulary.toCsv();
	const picture = vocabulary.takePicture(["run"]);
	vocabulary.setStatus("run", "new", "2026-11-28");
	vocabulary.putBack(picture);
	assert.equal(vocabulary.toCsv(), before);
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

// Step 13 changed this (spec §9.5 rule 3): dates in another style are written back as 2026-11-25.
test("dates in another style are written back as 2026-11-25", () => {
	const { vocabulary } = Vocabulary.fromCsv(HEADER + "shop,Known,2026/11/25,25.11.2026\r\n");
	assert.equal(vocabulary.toCsv(), HEADER + "shop,Known,2026-11-25,2026-11-25\r\n");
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

// --- Undo: the before picture (step 8, spec §7) ---

test("Finish page, then Undo: the Words are New again and the CSV is exactly as before", () => {
	const { vocabulary } = Vocabulary.fromCsv(HEADER + "the,Known,2026-11-20,2026-11-20\r\nshop,Learning 1,2026-11-21,2026-11-22\r\n");
	const before = vocabulary.toCsv();
	const picture = vocabulary.takePicture(["cat", "Bread", "cat"]);
	vocabulary.setStatus("cat", "known", "2026-11-27");
	vocabulary.setStatus("bread", "known", "2026-11-27");
	assert.equal(vocabulary.statusOf("cat"), "known");

	vocabulary.putBack(picture);
	assert.equal(vocabulary.statusOf("cat"), "new");
	assert.equal(vocabulary.statusOf("bread"), "new");
	assert.equal(vocabulary.toCsv(), before);
});

test("New on a saved Word, then Undo: it comes back in its own row, with its dates, Sentences and Meanings", () => {
	const text =
		"Word,Status,Added,Status changed,Sentence 1,Text 1,Meaning 1,Meaning 2,My note\r\n" +
		"the,Known,2026-11-20,2026-11-20,,,,,\r\n" +
		"run,Learning 2,2026-11-21,2026-11-25,They run a shop.,Reading/BBC shops.md,vt. 经营,vi. 运转,a note\r\n" +
		"shop,Learning 1,2026-11-22,2026-11-22,,,,,\r\n";
	const { vocabulary } = Vocabulary.fromCsv(text);
	const before = vocabulary.toCsv();

	const picture = vocabulary.takePicture(["Run"]);
	vocabulary.setStatus("run", "new", "2026-11-27");
	assert.equal(vocabulary.statusOf("run"), "new");
	// The deleted Word had the only Sentence and Meanings, so those columns went too.
	assert.equal(vocabulary.toCsv().split("\r\n")[0], "Word,Status,Added,Status changed,My note");

	vocabulary.putBack(picture);
	assert.equal(vocabulary.statusOf("run"), "learning-2");
	assert.equal(vocabulary.entryOf("run")?.added, "2026-11-21");
	assert.equal(vocabulary.toCsv(), before); // in the middle again, not at the end
});

test("the picture is a copy: changes after it don't change what Undo puts back", () => {
	const vocabulary = new Vocabulary();
	vocabulary.setStatus("shop", "learning-1", "2026-11-20");
	const picture = vocabulary.takePicture(["shop"]);
	vocabulary.entryOf("shop")?.meanings.push("n. 商店");
	vocabulary.setStatus("shop", "known", "2026-11-27");
	vocabulary.putBack(picture);
	assert.equal(vocabulary.statusOf("shop"), "learning-1");
	assert.deepEqual(vocabulary.entryOf("shop")?.meanings, []);
	assert.equal(vocabulary.entryOf("shop")?.statusChanged, "2026-11-20");
});

test("Undo only touches the Words in the picture", () => {
	const vocabulary = new Vocabulary();
	vocabulary.setStatus("a", "known", "2026-11-20");
	const picture = vocabulary.takePicture(["cat"]);
	vocabulary.setStatus("cat", "known", "2026-11-27");
	// Another Word changes before Undo is clicked (from the Word card, for example).
	vocabulary.setStatus("dog", "learning-1", "2026-11-27");
	vocabulary.putBack(picture);
	assert.equal(vocabulary.statusOf("cat"), "new");
	assert.equal(vocabulary.statusOf("dog"), "learning-1");
	assert.equal(vocabulary.statusOf("a"), "known");
});
