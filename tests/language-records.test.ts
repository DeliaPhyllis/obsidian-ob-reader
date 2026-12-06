// Automatic tests for language-records.ts: the English Language record (stage 3.5, spec §6).
// Every place that reads from it must get exactly the value written by hand before stage 3.5.

import { test } from "node:test";
import assert from "node:assert/strict";
import { ENGLISH, READER_LANGUAGE_RECORD } from "../src/language-records.ts";
import { READER_LANGUAGE } from "../src/records/last-view.ts";
import { VOCABULARY_BACKUP, backupName } from "../src/records/backups.ts";
import { ANKI_DECK } from "../src/tools/anki-export.ts";
import { TEXTS } from "../src/texts.ts";

test("the English record", () => {
	assert.deepEqual(ENGLISH, {
		code: "en",
		vocabularyFile: "English Vocabulary.csv",
		vocabularyBackup: "English Vocabulary",
		ankiDeck: "Ob Reader English",
		dictionaryPair: "en-zh",
		dictionaryFile: "dictionary.tsv",
		meaningLanguage: "zh",
	});
	assert.equal(READER_LANGUAGE_RECORD, ENGLISH);
});

test("each place gets today's value", () => {
	assert.equal(READER_LANGUAGE, "en");
	assert.equal(VOCABULARY_BACKUP, "English Vocabulary");
	assert.equal(backupName("2026-12-06"), "English Vocabulary 2026-12-06.csv");
	assert.equal(ANKI_DECK, "Ob Reader English");
	// VOCABULARY_PATH and DICTIONARY_FILE live in files that need Obsidian; tsc checks them, and
	// they read ENGLISH.vocabularyFile and ENGLISH.dictionaryFile, checked above.
});

test("the Vocabulary messages read exactly as before", () => {
	const file = ENGLISH.vocabularyFile;
	assert.equal(
		TEXTS.vocabularyUnreadable(file),
		"Ob Reader couldn't read English Vocabulary.csv. It stopped saving, and keeps your clicks until the file can be read.",
	);
	assert.equal(
		TEXTS.vocabularyNotSaved(file),
		"Ob Reader couldn't save English Vocabulary.csv. Your words are kept, and the next click tries again.",
	);
	assert.equal(
		TEXTS.closeExcelToRead(file),
		"Close English Vocabulary.csv in Excel: Ob Reader can't read your words while Excel has the file open. Your clicks are kept.",
	);
	assert.equal(TEXTS.closeExcel(file), "Close English Vocabulary.csv in Excel to save your words");
	assert.equal(TEXTS.savedAfterExcel(file), "Excel let go of English Vocabulary.csv: your words are saved.");
	assert.equal(TEXTS.vocabularyFixed(file), "English Vocabulary.csv can be read again: Ob Reader saves your words again.");
	assert.equal(
		TEXTS.readAgain(file, 2),
		"English Vocabulary.csv changed outside Obsidian, so Ob Reader read it again (2 words changed).",
	);
	assert.equal(
		TEXTS.handEditWon(file, ["run"]),
		'You also changed "run" by hand in English Vocabulary.csv. The hand edit wins, so your click on it wasn\'t saved.',
	);
	assert.equal(
		TEXTS.dropText(file, 10, 500),
		"English Vocabulary.csv now has 10 words, but it had 500 when Ob Reader last saved it. The file may be cut short or misread, or you deleted many rows by hand. Ob Reader has stopped saving until you choose.",
	);
	assert.equal(
		TEXTS.stoppedSaving(file),
		"Ob Reader stopped saving English Vocabulary.csv, because a lot of words are missing from it. Your clicks are kept. To put a backup back: close Obsidian, copy a file from _Ob Reader/Backups over English Vocabulary.csv, then start Obsidian again.",
	);
	assert.equal(
		TEXTS.vocabularyProblem(file, { kind: "no-word", row: 3 }),
		"Row 3 of English Vocabulary.csv has no Word. Ob Reader stopped saving, and keeps your clicks until you fix the file or put a backup back.",
	);
	assert.equal(
		TEXTS.vocabularyProblem(file, { kind: "not-utf8" }),
		'English Vocabulary.csv isn\'t saved as UTF-8, so its Chinese can\'t be read. In Excel, use File → Save As → "CSV UTF-8 (Comma delimited)". Ob Reader stopped saving, and keeps your clicks until you fix the file or put a backup back.',
	);
});
