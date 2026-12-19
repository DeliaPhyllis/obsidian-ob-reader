// Daily backups (备份) of the Vocabulary (step 13, spec §9.4), and of the Reading log (step 14, §11).
//
// The first save of each day first copies English Vocabulary.csv, as it is before that save, to
//   _Ob Reader/Backups/English Vocabulary 2026-11-25.csv
// and then deletes old copies, so the Backups folder holds the newest 7.
// Stage 11 step 3 (spec §4.2): each language's Vocabulary has its own series, named by its Language
// record's vocabularyBackup ("German Vocabulary 2026-12-17.csv"), with its own 7.
// The Reading log works the same way, with its own name: Backups/Reading log 2026-11-25.csv.
// Each file keeps its own 7 copies.
// Stage 2a: Files.json too, as Backups/Files 2026-11-30.json (its own ending, ".json").
// Stage 11.5: Word changes.csv too, as Backups/Word changes 2026-12-20.csv.
//
// "The newest 7 copies", not "the copies from the last 7 calendar days" (Claude's choice):
// if you don't read for two weeks, calendar days would delete every copy you have, and a copy
// from before the break is exactly what you might need. Reading every day, both are the same.
//
// Only files named exactly like a backup are ever deleted. Anything else you put in the
// Backups folder is left alone.
//
// This file only works with names, never with real files, so the tests can check it
// (tests/backups.test.ts). vocabulary-file.ts and reading-log-file.ts do the copying and deleting.

export const BACKUP_FOLDER_NAME = "Backups";
export const BACKUPS_KEPT = 7;
// The start of each file's backup names. A Vocabulary's is in its Language record (vocabularyBackup:
// "English Vocabulary").
export const READING_LOG_BACKUP = "Reading log";
export const FILES_BACKUP = "Files";
export const WORD_CHANGES_BACKUP = "Word changes"; // stage 11.5: Backups/Word changes 2026-12-20.csv

// "2026-11-25" → "English Vocabulary 2026-11-25.csv" (or "Reading log 2026-11-25.csv").
// "base" is the start of the file's backup names; "ending" is the file type's ending: ".csv", or
// ".json" for Files.json.
export function backupName(today: string, base: string, ending = ".csv"): string {
	return `${base} ${today}${ending}`;
}

// "English Vocabulary 2026-11-25.csv" → "2026-11-25". Any other name → null.
export function backupDate(name: string, base: string, ending = ".csv"): string | null {
	if (!name.startsWith(base + " ") || !name.endsWith(ending)) return null;
	const day = name.slice(base.length + 1, name.length - ending.length);
	return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}

// Does today still need a backup? Not when the Backups folder already has today's copy.
// ("names" are the file names in the Backups folder.)
export function needsBackup(names: string[], today: string, base: string, ending = ".csv"): boolean {
	return !names.includes(backupName(today, base, ending));
}

// Which backups to delete: every backup of this file except the newest "keep" ones.
// Dates written as 2026-11-25 sort by text in date order.
export function backupsToDelete(
	names: string[],
	keep: number,
	base: string,
	ending = ".csv",
): string[] {
	const backups = names.filter((name) => backupDate(name, base, ending) !== null).sort();
	return backups.slice(0, Math.max(0, backups.length - keep));
}
