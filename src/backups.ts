// Daily backups (备份) of the Vocabulary (step 13, spec §9.4).
//
// The first save of each day first copies English Vocabulary.csv, as it is before that save, to
//   _Ob Reader/Backups/English Vocabulary 2026-11-25.csv
// and then deletes old copies, so the Backups folder holds the newest 7.
//
// "The newest 7 copies", not "the copies from the last 7 calendar days" (Claude's choice):
// if you don't read for two weeks, calendar days would delete every copy you have, and a copy
// from before the break is exactly what you might need. Reading every day, both are the same.
//
// Only files named exactly like a backup are ever deleted. Anything else you put in the
// Backups folder is left alone.
//
// This file only works with names, never with real files, so the tests can check it
// (tests/backups.test.ts). vocabulary-file.ts does the copying and deleting.

export const BACKUP_FOLDER_NAME = "Backups";
export const BACKUPS_KEPT = 7;

// "2026-11-25" → "English Vocabulary 2026-11-25.csv"
export function backupName(today: string): string {
	return `English Vocabulary ${today}.csv`;
}

// "English Vocabulary 2026-11-25.csv" → "2026-11-25". Any other name → null.
export function backupDate(name: string): string | null {
	const match = /^English Vocabulary (\d{4}-\d{2}-\d{2})\.csv$/.exec(name);
	return match?.[1] ?? null;
}

// Does today still need a backup? Not when the Backups folder already has today's copy.
// ("names" are the file names in the Backups folder.)
export function needsBackup(names: string[], today: string): boolean {
	return !names.includes(backupName(today));
}

// Which backups to delete: every backup except the newest "keep" ones.
// Dates written as 2026-11-25 sort by text in date order.
export function backupsToDelete(names: string[], keep: number = BACKUPS_KEPT): string[] {
	const backups = names.filter((name) => backupDate(name) !== null).sort();
	return backups.slice(0, Math.max(0, backups.length - keep));
}
