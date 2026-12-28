// Merging (合并) your clicks into a file that changed on disk (step 13, spec §9.5 rule 2).
//
// While Obsidian runs, Ob Reader keeps two versions of your Vocabulary:
// - "saved": the file as Ob Reader last read it or wrote it, and
// - "memory": the same, plus your clicks that aren't in the file yet.
// The difference between the two is your unsaved clicks, one "change" per Word
// (how the Word's row looked before, and after your clicks).
//
// When you save the file in Excel, Ob Reader reads it again ("disk") and puts each change
// back in, Word by Word:
// - Excel didn't touch that Word (its row on disk is still the "before" row) → your click is added.
// - Excel did change that Word too → the hand edit wins, and your click for that Word is dropped.
// Words you only changed in Excel simply come from the file. A row you deleted in Excel
// makes the Word New (rule 5), unless you also clicked it... then the hand edit still wins.
//
// The same changes are kept in data.json while the file can't be saved (Excel holds it, or it's
// broken), so they survive closing Obsidian: at the next start they're merged the same way.
//
// This file knows nothing about Obsidian, so the tests can check it (tests/merge.test.ts).

import { type Vocabulary, type WordRow, isLastReviewedColumn } from "../words/vocabulary.ts";

// One Word's unsaved change: its row before your clicks, and after. null = no row (New).
export interface Change {
	word: string;
	before: WordRow | null;
	after: WordRow | null;
}

// Are two rows the same? (Two New Words, null and null, are the same too.)
export function sameRow(a: WordRow | null, b: WordRow | null): boolean {
	return JSON.stringify(a) === JSON.stringify(b);
}

// Every Word whose row is different in "mine" than in "base": your unsaved clicks.
// Words in "mine" order first, then the Words "mine" took out (picked New).
export function changesBetween(base: Vocabulary, mine: Vocabulary): Change[] {
	const changes: Change[] = [];
	const words = new Set([...mine.words(), ...base.words()]);
	for (const word of words) {
		const before = base.rowOf(word);
		const after = mine.rowOf(word);
		if (!sameRow(before, after)) changes.push({ word, before, after });
	}
	return changes;
}

// Put the changes back into the version from disk. Returns the merged Vocabulary (disk itself
// isn't changed), and the Words whose click was dropped because the hand edit won.
export function applyChanges(disk: Vocabulary, changes: Change[]): { vocabulary: Vocabulary; handEditWon: string[] } {
	const vocabulary = disk.clone();
	const handEditWon: string[] = [];
	for (const change of changes) {
		const onDisk = disk.rowOf(change.word);
		if (sameRow(onDisk, change.before)) vocabulary.setRow(change.word, change.after);
		else if (!sameRow(onDisk, change.after)) handEditWon.push(change.word);
	}
	return { vocabulary, handEditWon };
}

// Changes kept in data.json: check each one, because anyone can edit that file.
// Anything that doesn't look right is left out.
export function changesFrom(saved: unknown): Change[] {
	if (!Array.isArray(saved)) return [];
	return saved
		.filter(
			(change: unknown): change is Change =>
				typeof change === "object" &&
				change !== null &&
				typeof (change as Change).word === "string" &&
				isRowOrNull((change as Change).before) &&
				isRowOrNull((change as Change).after),
		)
		.map((change) => ({ ...change, before: withReviewDay(change.before), after: withReviewDay(change.after) }));
}

// Rows kept by 1.14.1 or older don't know "lastReviewed" (release 1.15.0, spec §9). Compared as they
// are, they'd look different from the file, and your waiting clicks would be dropped. So: no field =
// never reviewed. Only if you went back from 1.15.0 to 1.14.1 for a while, the day is among your own
// columns: it moves to its place. (The fields' order is rowOf's: sameRow compares the written text.)
function withReviewDay(row: WordRow | null): WordRow | null {
	if (row === null || row.lastReviewed !== undefined) return row;
	const { status, added, statusChanged, sentences, meanings, own } = row;
	const lastReviewed = own.find(([column]) => isLastReviewedColumn(column))?.[1].trim() ?? "";
	return {
		status,
		added,
		statusChanged,
		lastReviewed,
		sentences,
		meanings,
		own: own.filter(([column]) => !isLastReviewedColumn(column)),
	};
}

const SAVED_STATUSES: string[] = ["learning-1", "learning-2", "learning-3", "known", "ignored"];

function isRowOrNull(row: unknown): boolean {
	if (row === null) return true;
	if (typeof row !== "object") return false;
	const r = row as WordRow;
	return (
		SAVED_STATUSES.includes(r.status) &&
		typeof r.added === "string" &&
		typeof r.statusChanged === "string" &&
		(r.lastReviewed === undefined || typeof r.lastReviewed === "string") &&
		Array.isArray(r.sentences) &&
		Array.isArray(r.meanings) &&
		Array.isArray(r.own)
	);
}
