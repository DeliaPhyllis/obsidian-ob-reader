// Automatic tests for backups.ts: backup names, and which old copies are deleted (spec §9.4).

import { test } from "node:test";
import assert from "node:assert/strict";
import { backupDate, backupName, backupsToDelete, needsBackup } from "../src/records/backups.ts";

test("a backup is named after its day", () => {
	assert.equal(backupName("2026-11-25"), "English Vocabulary 2026-11-25.csv");
	assert.equal(backupDate("English Vocabulary 2026-11-25.csv"), "2026-11-25");
	assert.equal(backupDate("English Vocabulary.csv"), null);
	assert.equal(backupDate("my notes 2026-11-25.csv"), null);
	assert.equal(backupDate("English Vocabulary 2026-11-25.csv.tmp"), null);
});

test("only the first save of a day makes a backup", () => {
	assert.equal(needsBackup([], "2026-11-25"), true);
	assert.equal(needsBackup(["English Vocabulary 2026-11-24.csv"], "2026-11-25"), true);
	assert.equal(needsBackup(["English Vocabulary 2026-11-25.csv"], "2026-11-25"), false);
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
	assert.deepEqual(backupsToDelete(names), ["English Vocabulary 2026-10-31.csv", "English Vocabulary 2026-11-01.csv"]);
});

test("7 or fewer backups: nothing is deleted, even after a long break", () => {
	const names = ["English Vocabulary 2026-01-02.csv", "English Vocabulary 2026-11-25.csv"];
	assert.deepEqual(backupsToDelete(names), []);
});

test("files that aren't backups are never deleted", () => {
	const names = [
		"my copy.csv",
		"English Vocabulary 2026-11-01 (2).csv",
		"English Vocabulary 2026-11-02.csv",
		"English Vocabulary 2026-11-03.csv",
	];
	assert.deepEqual(backupsToDelete(names, 1), ["English Vocabulary 2026-11-02.csv"]);
});

test("the Reading log has its own backups, and its own 7", () => {
	assert.equal(backupName("2026-11-25", "Reading log"), "Reading log 2026-11-25.csv");
	assert.equal(backupDate("Reading log 2026-11-25.csv", "Reading log"), "2026-11-25");
	assert.equal(backupDate("Reading log 2026-11-25.csv"), null); // not a Vocabulary backup
	assert.equal(needsBackup(["English Vocabulary 2026-11-25.csv"], "2026-11-25", "Reading log"), true);
	const names = [
		...Array.from({ length: 8 }, (_, i) => `Reading log 2026-11-${String(10 + i)}.csv`),
		...Array.from({ length: 8 }, (_, i) => `English Vocabulary 2026-11-${String(10 + i)}.csv`),
	];
	assert.deepEqual(backupsToDelete(names, 7, "Reading log"), ["Reading log 2026-11-10.csv"]);
	assert.deepEqual(backupsToDelete(names), ["English Vocabulary 2026-11-10.csv"]);
});
