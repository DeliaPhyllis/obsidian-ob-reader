// Automatic tests for merge.ts and the step 13 parts of vocabulary.ts: the six hand-edit rules
// (spec §9.5) as far as they're about the file's text.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Vocabulary } from "../src/words/vocabulary.ts";
import { applyChanges, changesBetween, changesFrom } from "../src/records/merge.ts";

const HEADER = "Word,Status,Added,Status changed\r\n";

function read(text: string): Vocabulary {
	const { vocabulary, problems } = Vocabulary.fromCsv(text);
	assert.deepEqual(problems, []);
	return vocabulary;
}

// The file as Ob Reader last saved it: three Words.
const SAVED = HEADER + "shop,Learning 1,2026-11-25,2026-11-25\r\n" + "cat,Known,2026-11-25,2026-11-25\r\n" + "run,Learning 2,2026-11-25,2026-11-26\r\n";

// --- Rule 2: unsaved clicks are added back; the hand edit wins ---

test("no clicks: no changes", () => {
	const saved = read(SAVED);
	assert.deepEqual(changesBetween(saved, saved.clone()), []);
});

test("changes are the Words your clicks changed, before and after", () => {
	const saved = read(SAVED);
	const memory = saved.clone();
	memory.setStatus("shop", "learning-2", "2026-11-27");
	memory.setStatus("dog", "known", "2026-11-27");
	memory.setStatus("cat", "new", "2026-11-27");
	const changes = changesBetween(saved, memory);
	// "run" didn't change, so it isn't listed.
	assert.deepEqual(
		changes.map((change) => [change.word, change.before?.status ?? null, change.after?.status ?? null]),
		[
			["shop", "learning-1", "learning-2"],
			["dog", null, "known"],
			["cat", "known", null],
		],
	);
});

test("Excel changed one Word, you clicked another: both are kept", () => {
	const saved = read(SAVED);
	const memory = saved.clone();
	memory.setStatus("shop", "learning-2", "2026-11-27"); // your click, not saved yet
	memory.setStatus("dog", "known", "2026-11-27");
	// In Excel you changed "run" to Known and saved.
	const disk = read(SAVED.replace("run,Learning 2", "run,Known"));
	const { vocabulary, handEditWon } = applyChanges(disk, changesBetween(saved, memory));
	assert.deepEqual(handEditWon, []);
	assert.equal(vocabulary.statusOf("shop"), "learning-2");
	assert.equal(vocabulary.statusOf("dog"), "known");
	assert.equal(vocabulary.statusOf("run"), "known");
	assert.equal(vocabulary.statusOf("cat"), "known");
});

test("the same Word changed in both places: the hand edit wins", () => {
	const saved = read(SAVED);
	const memory = saved.clone();
	memory.setStatus("shop", "learning-2", "2026-11-27");
	memory.addMeaning("shop", "n. 商店");
	const disk = read(SAVED.replace("shop,Learning 1", "shop,Known"));
	const { vocabulary, handEditWon } = applyChanges(disk, changesBetween(saved, memory));
	assert.deepEqual(handEditWon, ["shop"]);
	assert.equal(vocabulary.statusOf("shop"), "known");
	assert.deepEqual(vocabulary.entryOf("shop")?.meanings, []);
});

test("merging doesn't change the version it starts from", () => {
	const saved = read(SAVED);
	const memory = saved.clone();
	memory.setStatus("dog", "known", "2026-11-27");
	const disk = read(SAVED);
	applyChanges(disk, changesBetween(saved, memory));
	assert.equal(disk.statusOf("dog"), "new");
	assert.equal(saved.statusOf("dog"), "new");
});

test("Words you added come after the file's rows, in the file's order (you may have sorted it)", () => {
	const saved = read(SAVED);
	const memory = saved.clone();
	memory.setStatus("dog", "known", "2026-11-27");
	// In Excel you sorted the rows A to Z.
	const sorted = HEADER + "cat,Known,2026-11-25,2026-11-25\r\n" + "run,Learning 2,2026-11-25,2026-11-26\r\n" + "shop,Learning 1,2026-11-25,2026-11-25\r\n";
	const { vocabulary } = applyChanges(read(sorted), changesBetween(saved, memory));
	assert.deepEqual(vocabulary.words(), ["cat", "run", "shop", "dog"]);
});

// --- Rule 3: dates in any style ---

test("dates Excel changed are read back, and written as 2026-11-25", () => {
	const excel = HEADER + "shop,Learning 1,11/25/2026,11/25/2026\r\n" + "cat,Known,3/4/2026,11/26/2026\r\n";
	const vocabulary = read(excel);
	assert.equal(vocabulary.toCsv(), HEADER + "shop,Learning 1,2026-11-25,2026-11-25\r\n" + "cat,Known,2026-03-04,2026-11-26\r\n");
});

test("day-first dates are read day first, when the file shows it", () => {
	const excel = HEADER + "shop,Learning 1,25/11/2026,3/4/2026\r\n";
	assert.equal(read(excel).toCsv(), HEADER + "shop,Learning 1,2026-11-25,2026-04-03\r\n");
});

test("your computer's date style settles a file where every date could be either", () => {
	const excel = HEADER + "shop,Learning 1,3/4/2026,3/4/2026\r\n";
	assert.equal(Vocabulary.fromCsv(excel, "dmy").vocabulary.entryOf("shop")?.added, "2026-04-03");
	assert.equal(Vocabulary.fromCsv(excel, "mdy").vocabulary.entryOf("shop")?.added, "2026-03-04");
});

test("a date that can't be read is kept as written", () => {
	assert.equal(read(HEADER + "shop,Learning 1,last week,\r\n").entryOf("shop")?.added, "last week");
});

test("only the dates changed in Excel: no Word counts as hand-edited, so your clicks are kept", () => {
	const saved = read(SAVED);
	const memory = saved.clone();
	memory.setStatus("shop", "learning-2", "2026-11-27");
	const disk = read(SAVED.replace(/2026-11-25/g, "11/25/2026").replace(/2026-11-26/g, "11/26/2026"));
	const { vocabulary, handEditWon } = applyChanges(disk, changesBetween(saved, memory));
	assert.deepEqual(handEditWon, []);
	assert.equal(vocabulary.statusOf("shop"), "learning-2");
});

// --- Rule 4: your own columns ---

test("a column you add in Excel stays, and your clicks still go in", () => {
	const saved = read(SAVED);
	const memory = saved.clone();
	memory.setStatus("run", "known", "2026-11-27");
	memory.setStatus("dog", "known", "2026-11-27");
	const disk = read(
		"Word,Status,Added,Status changed,My note\r\n" +
			"shop,Learning 1,2026-11-25,2026-11-25,from the BBC\r\n" +
			"cat,Known,2026-11-25,2026-11-25,\r\n" +
			"run,Learning 2,2026-11-25,2026-11-26,\r\n",
	);
	const { vocabulary, handEditWon } = applyChanges(disk, changesBetween(saved, memory));
	assert.deepEqual(handEditWon, []); // an empty new cell isn't a hand edit
	assert.equal(
		vocabulary.toCsv(),
		"Word,Status,Added,Status changed,My note\r\n" +
			"shop,Learning 1,2026-11-25,2026-11-25,from the BBC\r\n" +
			"cat,Known,2026-11-25,2026-11-25,\r\n" +
			"run,Known,2026-11-25,2026-11-27,\r\n" +
			"dog,Known,2026-11-27,2026-11-27,\r\n",
	);
});

test("writing something in your own column for a Word you clicked: the hand edit wins", () => {
	const saved = read(SAVED);
	const memory = saved.clone();
	memory.setStatus("run", "known", "2026-11-27");
	const disk = read("Word,Status,Added,Status changed,My note\r\n" + "run,Learning 2,2026-11-25,2026-11-26,tricky\r\n");
	const { vocabulary, handEditWon } = applyChanges(disk, changesBetween(saved, memory));
	assert.deepEqual(handEditWon, ["run"]);
	assert.equal(vocabulary.statusOf("run"), "learning-2");
});

// --- Rule 5: a deleted row makes the Word New ---

test("a row you delete in Excel makes the Word New", () => {
	const saved = read(SAVED);
	const disk = read(SAVED.replace("cat,Known,2026-11-25,2026-11-25\r\n", ""));
	const { vocabulary } = applyChanges(disk, changesBetween(saved, saved.clone()));
	assert.equal(vocabulary.statusOf("cat"), "new");
	assert.equal(vocabulary.size, 2);
});

test("a row you delete in Excel, for a Word you also clicked: the hand edit wins, it's New", () => {
	const saved = read(SAVED);
	const memory = saved.clone();
	memory.setStatus("cat", "learning-1", "2026-11-27");
	const disk = read(SAVED.replace("cat,Known,2026-11-25,2026-11-25\r\n", ""));
	const { vocabulary, handEditWon } = applyChanges(disk, changesBetween(saved, memory));
	assert.deepEqual(handEditWon, ["cat"]);
	assert.equal(vocabulary.statusOf("cat"), "new");
});

// --- Rule 6: a broken file ---

test("a file saved in another encoding is broken (Chinese would be lost)", () => {
	const text = HEADER + "shop,Learning 1,2026-11-25,2026-11-25,n. " + String.fromCharCode(0xfffd) + "\r\n";
	assert.deepEqual(Vocabulary.fromCsv(text).problems, [{ kind: "not-utf8" }]);
});

test("a quote mark that's never closed makes the file broken", () => {
	const text = HEADER + 'shop,Learning 1,2026-11-25,"2026-11-25\r\n' + "cat,Known,2026-11-25,2026-11-25\r\n";
	assert.deepEqual(Vocabulary.fromCsv(text).problems, [{ kind: "open-quote" }]);
});

// --- Changes kept in data.json (they survive closing Obsidian) ---

test("changes go into data.json and come back the same", () => {
	const saved = read(SAVED);
	const memory = saved.clone();
	memory.setStatus("dog", "known", "2026-11-27");
	memory.addSentence("dog", { sentence: "A dog barked.", text: "a.md" });
	const changes = changesBetween(saved, memory);
	const fromJson = changesFrom(JSON.parse(JSON.stringify(changes)));
	assert.deepEqual(fromJson, changes);
	const { vocabulary } = applyChanges(read(SAVED), fromJson);
	assert.deepEqual(vocabulary.sentencesOf("dog"), [{ sentence: "A dog barked.", text: "a.md" }]);
});

test("anything wrong in data.json is left out", () => {
	assert.deepEqual(changesFrom(undefined), []);
	assert.deepEqual(changesFrom("hello"), []);
	const good = { word: "dog", before: null, after: null };
	const badStatus = { word: "cat", before: null, after: { status: "lerning", added: "", statusChanged: "", sentences: [], meanings: [], own: [] } };
	assert.deepEqual(changesFrom([good, badStatus, 7, null]), [good]);
});
