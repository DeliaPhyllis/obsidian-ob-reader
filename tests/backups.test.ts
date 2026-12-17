// Automatic tests for backups.ts: backup names, and which old copies are deleted (spec §9.4).

import { test } from "node:test";
import assert from "node:assert/strict";
import { backupDate, backupName, backupsToDelete, needsBackup } from "../src/records/backups.ts";
import { ENGLISH } from "../src/language-records.ts";

// Stage 11 step 3 (spec §4.2): each language's Vocabulary has its own backup series, named by its
// record. English's names are the same as before 1.10.0.
const EN = ENGLISH.vocabularyBackup;

test("a backup is named after its day", () => {
	assert.equal(backupName("2026-11-25", EN), "English Vocabulary 2026-11-25.csv");
	assert.equal(backupDate("English Vocabulary 2026-11-25.csv", EN), "2026-11-25");
	assert.equal(backupDate("English Vocabulary.csv", EN), null);
	assert.equal(backupDate("my notes 2026-11-25.csv", EN), null);
	assert.equal(backupDate("English Vocabulary 2026-11-25.csv.tmp", EN), null);
});

test("only the first save of a day makes a backup", () => {
	assert.equal(needsBackup([], "2026-11-25", EN), true);
	assert.equal(needsBackup(["English Vocabulary 2026-11-24.csv"], "2026-11-25", EN), true);
	assert.equal(needsBackup(["English Vocabulary 2026-11-25.csv"], "2026-11-25", EN), false);
});

test("the newest 7 backups are kept, older ones deleted", () => {
	const names = [
		"English Vocabulary 2026-11-25.csv",
		"English Vocabulary 2026-11-01.csv",
		"English Vocabulary 2026-11-20.csv",
		"English Vocabulary 2026-11-21.csv",
		"English Vocabulary 2026-10-31.csv",
		"English Vocabulary 2026-11-22.csv",
		"English Vocabulary 2026-11-23.csv",
		"English Vocabulary 2026-11-24.csv",
		"English Vocabulary 2026-11-19.csv",
	];
	assert.deepEqual(backupsToDelete(names, 7, EN), ["English Vocabulary 2026-10-31.csv", "English Vocabulary 2026-11-01.csv"]);
});

test("7 or fewer backups: nothing is deleted, even after a long break", () => {
	const names = ["English Vocabulary 2026-01-02.csv", "English Vocabulary 2026-11-25.csv"];
	assert.deepEqual(backupsToDelete(names, 7, EN), []);
});

test("files that aren't backups are never deleted", () => {
	const names = [
		"my copy.csv",
		"English Vocabulary 2026-11-01 (2).csv",
		"English Vocabulary 2026-11-02.csv",
		"English Vocabulary 2026-11-03.csv",
	];
	assert.deepEqual(backupsToDelete(names, 1, EN), ["English Vocabulary 2026-11-02.csv"]);
});

test("the Reading log has its own backups, and its own 7", () => {
	assert.equal(backupName("2026-11-25", "Reading log"), "Reading log 2026-11-25.csv");
	assert.equal(backupDate("Reading log 2026-11-25.csv", "Reading log"), "2026-11-25");
	assert.equal(backupDate("Reading log 2026-11-25.csv", EN), null); // not a Vocabulary backup
	assert.equal(needsBackup(["English Vocabulary 2026-11-25.csv"], "2026-11-25", "Reading log"), true);
	const names = [
		...Array.from({ length: 8 }, (_, i) => `Reading log 2026-11-${String(10 + i)}.csv`),
		...Array.from({ length: 8 }, (_, i) => `English Vocabulary 2026-11-${String(10 + i)}.csv`),
	];
	assert.deepEqual(backupsToDelete(names, 7, "Reading log"), ["Reading log 2026-11-10.csv"]);
	assert.deepEqual(backupsToDelete(names, 7, EN), ["English Vocabulary 2026-11-10.csv"]);
});

// Stage 11 step 3 (spec §4.2): one series per language, side by side in the same Backups folder.
test("each language's Vocabulary has its own backups, and its own 7", () => {
	const DE = "German Vocabulary"; // the German record's vocabularyBackup (spec §4.1), added in step 4
	assert.equal(backupName("2026-12-17", DE), "German Vocabulary 2026-12-17.csv");
	assert.equal(backupDate("German Vocabulary 2026-12-17.csv", EN), null); // not an English backup
	// English already has today's copy; German still needs one.
	assert.equal(needsBackup(["English Vocabulary 2026-12-17.csv"], "2026-12-17", EN), false);
	assert.equal(needsBackup(["English Vocabulary 2026-12-17.csv"], "2026-12-17", DE), true);
	const names = [
		...Array.from({ length: 8 }, (_, i) => `English Vocabulary 2026-12-${String(10 + i)}.csv`),
		...Array.from({ length: 2 }, (_, i) => `German Vocabulary 2026-12-${String(10 + i)}.csv`),
	];
	assert.deepEqual(backupsToDelete(names, 7, EN), ["English Vocabulary 2026-12-10.csv"]);
	assert.deepEqual(backupsToDelete(names, 7, DE), []); // English's 8 don't push German's out
});
