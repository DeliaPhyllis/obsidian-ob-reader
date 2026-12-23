// The Statistics page's Words part (stage 11.5 step 11, spec §9.4), with no Obsidian,
// so the tests can check it (tests/stats-words.test.ts).
//
// Combines:
// - The chosen language's Vocabulary (Now counts + Words saved in the period via entry.added).
// - Word changes.csv + waiting counts (Became Known, moved up a level, custom From → To pair,
//   and the earliest date Status changes were counted).
// - The Reading log's Words read & Words estimated in that language for the period.

import { STATUS_WORDS, type WordChange } from "../records/word-changes.ts";
import type { ReadRow } from "../records/reading-log.ts";
import { STATUSES, type Status } from "../words/statuses.ts";
import type { SavedStatus, VocabularyEntry } from "../words/vocabulary.ts";
import { type DayRange, inRange, isDay } from "./stats-periods.ts";
import { languageKey, rowsIn } from "./stats-time.ts";

export interface StatusPair {
	from: Status;
	to: Status;
}

export const DEFAULT_PINNED_PAIR: StatusPair = { from: "new", to: "known" };

// data.json → a saved From → To Status pair. Anything invalid falls back to New → Known.
export function statusPairFrom(saved: unknown): StatusPair {
	const data = (saved ?? {}) as Partial<Record<keyof StatusPair, unknown>>;
	const from = STATUSES.find((s) => s === data.from) ?? DEFAULT_PINNED_PAIR.from;
	const to = STATUSES.find((s) => s === data.to) ?? DEFAULT_PINNED_PAIR.to;
	return { from, to };
}

export interface StatusCounts {
	known: number;
	"learning-1": number;
	"learning-2": number;
	"learning-3": number;
	ignored: number;
	learning: number; // learning-1 + learning-2 + learning-3
	total: number;
}

export interface WordStats {
	now: StatusCounts;
	saved: StatusCounts; // entries whose Added day falls in the period, split by their Status now
	becameKnown: number; // To = Known, From ≠ Known
	movedUp: number; // L1 → L2/L3/Known, L2 → L3/Known, L3 → Known
	countedSince: string | null; // earliest valid Date in Word changes (for the "counted since" note)
	wordsRead: number | null; // Reading log Words read in this language in the period
	wordsEstimated: number | null; // Reading log Words estimated in this language in the period
}

// Learning rank for "moved up a level" (spec §9.4: L1 → L2, L2 → L3, any Learning → Known).
const LEARNING_RANK: Partial<Record<string, number>> = {
	[STATUS_WORDS["learning-1"]]: 1,
	[STATUS_WORDS["learning-2"]]: 2,
	[STATUS_WORDS["learning-3"]]: 3,
	[STATUS_WORDS.known]: 4,
};

export function countStatuses(entries: readonly Pick<VocabularyEntry, "status">[]): StatusCounts {
	const counts: Record<SavedStatus, number> = {
		known: 0,
		"learning-1": 0,
		"learning-2": 0,
		"learning-3": 0,
		ignored: 0,
	};
	for (const entry of entries) counts[entry.status] += 1;
	const learning = counts["learning-1"] + counts["learning-2"] + counts["learning-3"];
	return { ...counts, learning, total: counts.known + learning + counts.ignored };
}

export function wordStats(
	entries: readonly Pick<VocabularyEntry, "status" | "added">[],
	changes: readonly WordChange[],
	readRows: readonly ReadRow[],
	languageCode: string,
	range: DayRange,
): WordStats {
	const now = countStatuses(entries);
	const savedEntries = entries.filter((entry) => isDay(entry.added) && inRange(entry.added, range));
	const saved = countStatuses(savedEntries);

	const langChanges = changes.filter((c) => c.languageCode === languageCode);
	const periodChanges = langChanges.filter((c) => isDay(c.date) && inRange(c.date, range));

	const knownWord = STATUS_WORDS.known;
	let becameKnown = 0;
	let movedUp = 0;
	for (const change of periodChanges) {
		const n = Math.max(0, change.count);
		if (change.to === knownWord && change.from !== knownWord) becameKnown += n;
		const fromRank = LEARNING_RANK[change.from];
		const toRank = LEARNING_RANK[change.to];
		if (fromRank !== undefined && fromRank < 4 && toRank !== undefined && toRank > fromRank) {
			movedUp += n;
		}
	}

	const allDates = (langChanges.length > 0 ? langChanges : changes)
		.map((c) => c.date)
		.filter((d) => isDay(d));
	const countedSince = allDates.length === 0 ? null : allDates.reduce((min, d) => (d < min ? d : min));

	const langRows = rowsIn(readRows, range).filter((row) => languageKey(row) === languageCode);
	const countedWords = langRows.map((row) => row.words).filter((v): v is number => v !== null);
	const estWords = langRows.map((row) => row.wordsEstimated).filter((v): v is number => v !== null);

	return {
		now,
		saved,
		becameKnown,
		movedUp,
		countedSince,
		wordsRead: countedWords.length === 0 ? null : countedWords.reduce((s, v) => s + Math.max(0, v), 0),
		wordsEstimated: estWords.length === 0 ? null : estWords.reduce((s, v) => s + Math.max(0, v), 0),
	};
}

// How many Words changed from → to in this language during the period (spec §9.4).
export function pairCount(
	changes: readonly WordChange[],
	languageCode: string,
	range: DayRange,
	from: Status,
	to: Status,
): number {
	const fromWord = STATUS_WORDS[from];
	const toWord = STATUS_WORDS[to];
	let total = 0;
	for (const change of changes) {
		if (change.languageCode !== languageCode) continue;
		if (!isDay(change.date) || !inRange(change.date, range)) continue;
		if (change.from === fromWord && change.to === toWord) total += Math.max(0, change.count);
	}
	return total;
}

// Show the "Status changes counted since YYYY-MM-DD" note when the period reaches before countedSince.
export function needsCountedSinceNote(range: DayRange, countedSince: string | null): boolean {
	if (countedSince === null) return false;
	return range.from === null || range.from < countedSince;
}
