// Automatic tests for anki-export.ts: the text of _Ob Reader/Anki export.csv (step 17, spec §10).

import { test } from "node:test";
import assert from "node:assert/strict";
import { ANKI_COLUMNS, ankiExport, ankiExportLanguages, withTextName } from "../src/tools/anki-export.ts";
import { ENGLISH } from "../src/language-records.ts";
import { readCsv } from "../src/csv.ts";
import type { VocabularyEntry } from "../src/words/vocabulary.ts";

const HEADER =
	"#separator:Comma\r\n" +
	"#html:false\r\n" +
	"#notetype:Ob Reader\r\n" +
	"#deck:Ob Reader English\r\n" +
	"#if matches:update current\r\n" +
	"#columns:Word,Phonetics,Meanings,Sentences,Status\r\n";

function entry(word: string, status: VocabularyEntry["status"], more: Partial<VocabularyEntry> = {}): VocabularyEntry {
	return {
		word,
		status,
		added: "2026-11-25",
		statusChanged: "2026-11-28",
		sentences: [],
		meanings: [],
		ownCells: [],
		...more,
	};
}

const PHONETICS: Record<string, string> = { run: "rʌn", shop: "ʃɔp" };
const phoneticOf = (word: string) => PHONETICS[word] ?? "";

// The rows after the six header lines, read back the way Anki and Excel read CSV.
function cardRows(text: string): string[][] {
	return readCsv(text.slice(HEADER.length)).rows;
}

test("the file starts with Anki's header lines, columns with their commas", () => {
	const { text } = ankiExport([entry("run", "learning-1")], phoneticOf, ENGLISH.ankiDeck);
	assert.ok(text.startsWith(HEADER));
	assert.deepEqual(ANKI_COLUMNS, ["Word", "Phonetics", "Meanings", "Sentences", "Status"]);
});

test("only Learning 1, 2 and 3 Words, in the Vocabulary's order", () => {
	const { text, count } = ankiExport(
		[
			entry("the", "known"),
			entry("run", "learning-2"),
			entry("peter", "ignored"),
			entry("shop", "learning-1"),
			entry("ran", "learning-3"),
		],
		phoneticOf,
		ENGLISH.ankiDeck,
	);
	assert.equal(count, 3);
	assert.deepEqual(
		cardRows(text).map((row) => [row[0], row[4]]),
		[
			["run", "Learning 2"],
			["shop", "Learning 1"],
			["ran", "Learning 3"],
		],
	);
});

test("phonetics come from the Dictionary, between slashes; none = an empty cell", () => {
	const { text } = ankiExport([entry("run", "learning-1"), entry("well-known", "learning-1")], phoneticOf, ENGLISH.ankiDeck);
	assert.deepEqual(
		cardRows(text).map((row) => row[1]),
		["/rʌn/", ""],
	);
});

test("several Meanings and Sentences: one per line inside the cell, Text name after 📖", () => {
	const { text } = ankiExport(
		[
			entry("run", "learning-1", {
				meanings: ["vt. 经营", "vi. 运转"],
				sentences: [
					{ sentence: "They run a small shop.", text: "Sample Texts/BBC shops.md" },
					{ sentence: "The bus runs every hour.", text: "Buses.txt" },
				],
			}),
		],
		phoneticOf,
		ENGLISH.ankiDeck,
	);
	assert.deepEqual(cardRows(text), [
		[
			"run",
			"/rʌn/",
			"vt. 经营\nvi. 运转",
			"They run a small shop. 📖 BBC shops\nThe bus runs every hour. 📖 Buses",
			"Learning 1",
		],
	]);
	// Inside a cell the line break is \n only (Anki would keep a stray \r), and the cell is quoted.
	assert.ok(text.includes('"vt. 经营\nvi. 运转"'));
});

test("commas and quote marks are kept safe by the CSV rule", () => {
	const { text } = ankiExport(
		[
			entry("say", "learning-1", {
				meanings: ["v. 说, 讲"],
				sentences: [{ sentence: 'He said "hi", then left.', text: "a.md" }],
			}),
		],
		phoneticOf,
		ENGLISH.ankiDeck,
	);
	assert.ok(text.includes('"v. 说, 讲"'));
	assert.ok(text.includes('"He said ""hi"", then left. 📖 a"'));
	assert.deepEqual(cardRows(text)[0]?.slice(2, 4), ["v. 说, 讲", 'He said "hi", then left. 📖 a']);
});

test("html is off, so < and & are written as they are (Anki makes them safe itself)", () => {
	const { text } = ankiExport([entry("lt", "learning-1", { meanings: ["<, less than & more"] })], phoneticOf, ENGLISH.ankiDeck);
	assert.equal(cardRows(text)[0]?.[2], "<, less than & more");
});

test("a line break inside one Meaning or Sentence (a hand edit) becomes a space", () => {
	const { text } = ankiExport(
		[
			entry("run", "learning-1", {
				meanings: ["vt.\r\n经营"],
				sentences: [{ sentence: "They run\na shop.", text: "a.md" }],
			}),
		],
		phoneticOf,
		ENGLISH.ankiDeck,
	);
	assert.deepEqual(cardRows(text)[0]?.slice(2, 4), ["vt. 经营", "They run a shop. 📖 a"]);
});

test("no Learning Words: only the header lines", () => {
	const { text, count } = ankiExport([entry("the", "known")], phoneticOf, ENGLISH.ankiDeck);
	assert.equal(count, 0);
	assert.equal(text, HEADER);
});

test("a Sentence without a Text gets nothing added; a Sentence's own brackets stay", () => {
	assert.equal(withTextName("They run a shop.", ""), "They run a shop.");
	assert.equal(withTextName("They run a shop.", "Reading/Week 1/BBC shops.md"), "They run a shop. 📖 BBC shops");
	assert.equal(
		withTextName("They bind proteins (TIM23, TIM44, and TOM20).", "test note.md"),
		"They bind proteins (TIM23, TIM44, and TOM20). 📖 test note",
	);
});

// Stage 11 step 3 (spec §4.2): one file per language, each with its own deck.
test("English's file name and deck are the same as before 1.10.0", () => {
	assert.equal(ENGLISH.ankiFile, "Anki export.csv");
	assert.equal(ENGLISH.ankiDeck, "Ob Reader English"); // HEADER above has this deck
});

test("another language's export goes to its own deck", () => {
	const { text } = ankiExport([entry("haus", "learning-1")], () => "haʊ̯s", "Ob Reader German");
	assert.ok(text.includes("#deck:Ob Reader German\r\n"));
	assert.ok(!text.includes("Ob Reader English"));
	assert.ok(text.startsWith(HEADER.replace("Ob Reader English", "Ob Reader German")));
	const rows = readCsv(text.slice(HEADER.length - "English".length + "German".length)).rows;
	assert.deepEqual(rows, [["haus", "/haʊ̯s/", "", "", "Learning 1"]]);
});

test("which languages get a file: each one with Words; none with Words → the first (English), as before", () => {
	const words: Record<string, number> = { en: 1890, de: 0 };
	const languages = [{ code: "en" }, { code: "de" }];
	const wordsOf = (language: { code: string }) => words[language.code] ?? 0;
	assert.deepEqual(ankiExportLanguages(languages, wordsOf), [{ code: "en" }]);
	words.de = 12;
	assert.deepEqual(ankiExportLanguages(languages, wordsOf), languages);
	words.en = 0;
	assert.deepEqual(ankiExportLanguages(languages, wordsOf), [{ code: "de" }]);
	// No Words anywhere: English's file is still written ("No Learning words to export yet"), as before.
	words.de = 0;
	assert.deepEqual(ankiExportLanguages(languages, wordsOf), [{ code: "en" }]);
	assert.deepEqual(ankiExportLanguages([], wordsOf), []);
});
