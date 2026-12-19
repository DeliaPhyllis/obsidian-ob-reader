// Automatic tests for word-changes.ts (stage 11.5 spec §3): adding counts to Word changes.csv, Undo
// taking them back (never below 0, a row at 0 removed), the counts waiting in data.json, and the six
// hand-edit rules of the Reading log.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	STATUS_WORDS,
	type WordChange,
	undoneChanges,
	updateChanges,
	withChange,
	wordChangesFrom,
} from "../src/records/word-changes.ts";
import { Vocabulary } from "../src/words/vocabulary.ts";

const BOM = "﻿";
const HEADER = "Date,Language,Language code,From,To,Count\r\n";
const change = (more: Partial<WordChange> = {}): WordChange => ({
	date: "2026-12-20",
	language: "English",
	languageCode: "en",
	from: "New",
	to: "Learning 1",
	count: 1,
	...more,
});

function newText(update: ReturnType<typeof updateChanges>): string | null {
	assert.ok(!("problem" in update), "no problem expected");
	return update.text;
}

test("the Status words are the Vocabulary file's own, and New", () => {
	assert.equal(STATUS_WORDS.new, "New");
	assert.equal(STATUS_WORDS["learning-2"], "Learning 2");
	assert.equal(STATUS_WORDS.known, "Known");
	assert.equal(STATUS_WORDS.ignored, "Ignored");
});

test("the first count makes the file, with the column names and the BOM for Excel", () => {
	assert.equal(newText(updateChanges(null, [change()], "mdy")), BOM + HEADER + "2026-12-20,English,en,New,Learning 1,1\r\n");
});

test("a count for a row already there adds to it: one row per day, language and pair", () => {
	const file = BOM + HEADER + "2026-12-20,English,en,New,Learning 1,1\r\n2026-12-20,English,en,New,Known,10\r\n";
	assert.equal(
		newText(updateChanges(file, [change(), change({ to: "Known", count: 30 })], "mdy")),
		BOM + HEADER + "2026-12-20,English,en,New,Learning 1,2\r\n2026-12-20,English,en,New,Known,40\r\n",
	);
});

test("another day, language or pair is a new row", () => {
	const file = BOM + HEADER + "2026-12-20,English,en,New,Learning 1,1\r\n";
	assert.equal(
		newText(
			updateChanges(
				file,
				[
					change({ date: "2026-12-21" }),
					change({ language: "Deutsch", languageCode: "de" }),
					change({ from: "Learning 1", to: "Learning 2" }),
				],
				"mdy",
			),
		),
		file +
			"2026-12-21,English,en,New,Learning 1,1\r\n2026-12-20,Deutsch,de,New,Learning 1,1\r\n2026-12-20,English,en,Learning 1,Learning 2,1\r\n",
	);
});

test("Undo takes counts back; a row at 0 is removed; never below 0", () => {
	const file = BOM + HEADER + "2026-12-20,English,en,New,Known,30\r\n2026-12-20,English,en,New,Learning 1,2\r\n";
	assert.equal(
		newText(updateChanges(file, [change({ to: "Known", count: -30 }), change({ count: -1 })], "mdy")),
		BOM + HEADER + "2026-12-20,English,en,New,Learning 1,1\r\n",
	);
	// You lowered the count by hand to 5: Undo of 30 stops at 0 (the row goes).
	const lowered = BOM + HEADER + "2026-12-20,English,en,New,Known,5\r\n";
	assert.equal(newText(updateChanges(lowered, [change({ to: "Known", count: -30 })], "mdy")), BOM + HEADER);
});

test("Undo of a row you deleted (or never written) adds nothing, and makes no file", () => {
	const file = BOM + HEADER + "2026-12-20,English,en,New,Known,3\r\n";
	assert.equal(newText(updateChanges(file, [change({ count: -1 })], "mdy")), null);
	assert.equal(newText(updateChanges(null, [change({ count: -1 })], "mdy")), null);
});

test("nothing to do: no write", () => {
	const file = BOM + HEADER + "2026-12-20,English,en,New,Known,3\r\n";
	assert.equal(newText(updateChanges(file, [], "mdy")), null);
	assert.equal(newText(updateChanges(null, [], "mdy")), null);
});

test("rule 3: dates Excel changed come back as 2026-12-20, and the row is still found", () => {
	const file = BOM + HEADER + "12/20/2026,English,en,New,Learning 1,4\r\n12/21/2026,English,en,New,Known,1\r\n";
	assert.equal(
		newText(updateChanges(file, [change()], "mdy")),
		BOM + HEADER + "2026-12-20,English,en,New,Learning 1,5\r\n2026-12-21,English,en,New,Known,1\r\n",
	);
});

test("rule 4: your own columns and moved columns are kept; new rows leave yours empty", () => {
	const file = BOM + "Count,Date,Note,Language,Language code,From,To\r\n4,2026-12-20,good day,English,en,New,Learning 1\r\n";
	assert.equal(
		newText(updateChanges(file, [change(), change({ to: "Known" })], "mdy")),
		BOM + "Count,Date,Note,Language,Language code,From,To\r\n5,2026-12-20,good day,English,en,New,Learning 1\r\n1,2026-12-20,,English,en,New,Known\r\n",
	);
});

test("spaces Excel or you left around a cell don't make a second row", () => {
	const file = BOM + HEADER + "2026-12-20,English, en ,New ,Learning 1, 4\r\n";
	assert.equal(
		newText(updateChanges(file, [change()], "mdy")),
		BOM + HEADER + "2026-12-20,English, en ,New ,Learning 1,5\r\n",
	);
});

test("empty rows Excel left at the end are dropped", () => {
	const file = BOM + HEADER + "2026-12-20,English,en,New,Known,3\r\n,,,,,\r\n";
	assert.equal(
		newText(updateChanges(file, [change({ to: "Known" })], "mdy")),
		BOM + HEADER + "2026-12-20,English,en,New,Known,4\r\n",
	);
});

test("rule 6: a broken file isn't touched", () => {
	const problem = (text: string) => {
		const result = updateChanges(text, [change()], "mdy");
		assert.ok("problem" in result);
		return result.problem;
	};
	assert.deepEqual(problem(BOM + "Date,Language,From,To,Count\r\n"), { kind: "missing-column", column: "Language code" });
	assert.deepEqual(problem(BOM + HEADER + '2026-12-20,"English,en,New,Known,3\r\n'), { kind: "open-quote" });
	assert.deepEqual(problem(BOM + HEADER + "2026-12-20,English,en,New,Known,3 words\r\n"), {
		kind: "not-a-count",
		line: 2,
		cell: "3 words",
	});
	assert.deepEqual(problem(BOM + HEADER + "2026-12-20,English,en,New,Known,\r\n"), { kind: "not-a-count", line: 2, cell: "" });
	assert.deepEqual(problem(HEADER + "2026-12-20,English,en,New,Known,3\r\n".replace("English", "Engl\ufffdsh")), {
		kind: "not-utf8",
	});
});

test("an empty file gets the column names", () => {
	assert.equal(newText(updateChanges("", [change()], "mdy")), BOM + HEADER + "2026-12-20,English,en,New,Learning 1,1\r\n");
});

test("waiting counts: the same day, language and pair is one count; +1 and -1 make nothing", () => {
	let waiting: WordChange[] = [];
	waiting = withChange(waiting, change());
	waiting = withChange(waiting, change());
	waiting = withChange(waiting, change({ to: "Known", count: 300 }));
	assert.deepEqual(waiting, [change({ count: 2 }), change({ to: "Known", count: 300 })]);
	waiting = withChange(waiting, change({ to: "Known", count: -300 }));
	assert.deepEqual(waiting, [change({ count: 2 })]);
	// An Undo whose count was already written waits as a negative count.
	assert.deepEqual(withChange([], change({ count: -1 })), [change({ count: -1 })]);
	assert.deepEqual(withChange([], change({ count: 0 })), []);
});

test("data.json: good counts are kept, anything broken is left out", () => {
	assert.deepEqual(wordChangesFrom(undefined), []);
	assert.deepEqual(wordChangesFrom({ not: "a list" }), []);
	assert.deepEqual(wordChangesFrom([change(), { date: "2026-12-20" }, change({ count: 1.5 }), null]), [change()]);
});

test("Undo takes back each Word's Status in the picture → its Status now", () => {
	const vocabulary = new Vocabulary();
	vocabulary.setStatus("cat", "learning-1", "2026-12-19");
	vocabulary.setStatus("dog", "known", "2026-12-19");
	// Finish page: cat (Learning 1) and two New Words → Known. Only the New ones changed.
	const picture = vocabulary.takePicture(["cat", "bird", "fish"]);
	vocabulary.setStatus("bird", "known", "2026-12-20");
	vocabulary.setStatus("fish", "known", "2026-12-20");
	vocabulary.setStatus("cat", "learning-2", "2026-12-20");
	assert.deepEqual(
		undoneChanges(picture, (word) => vocabulary.statusOf(word)),
		[
			{ from: "learning-1", to: "learning-2" },
			{ from: "new", to: "known" },
			{ from: "new", to: "known" },
		],
	);
	// Picking New on a saved Word (it leaves the Vocabulary): Undo takes back Known → New.
	const removed = vocabulary.takePicture(["dog"]);
	vocabulary.setStatus("dog", "new", "2026-12-20");
	assert.deepEqual(undoneChanges(removed, (word) => vocabulary.statusOf(word)), [{ from: "known", to: "new" }]);
	// A Sentence put back changes no Status: nothing to take back.
	const sentence = vocabulary.takePicture(["cat"]);
	assert.deepEqual(undoneChanges(sentence, (word) => vocabulary.statusOf(word)), []);
});
