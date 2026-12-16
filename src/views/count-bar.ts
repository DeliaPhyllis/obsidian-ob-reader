// The Count bar's counting (spec §4): how many different Words of a Text have each Status.
//
// Example: the Text "The cat saw the cat." has the Words the, cat, saw, the, cat.
// "the" and "cat" come twice, but each different Word is counted once,
// so the Text has 3 different Words.
//
// Like tokenizer.ts, this file knows nothing about Obsidian or the screen,
// so it can be tested on its own (tests/count-bar.test.ts, run with "npm test").

import { STATUSES, type Status } from "../words/statuses.ts";
import type { Token } from "../words/tokenizer.ts";

// "How often will I meet a New word?" (the Count bar's "Reading:" line); from release 1.9.1 also
// "… a New or Learning word?" (its "With Learning:" line). The sums are the same.
export interface NewShare {
	percent: number; // how many of the words you'll read are New, out of 100 (rounded down)
	lessThanOnePercent: boolean; // some words are New, but fewer than 1 in 100: shown as "<1%"
	oneInEvery: number | null; // "1 New word in every 5"; null when no word is New, or almost every word is
}

// A part's share of the bar, for its tooltip: "New: 93%".
// Rounded to the nearest number, but never a lie at the edges:
// a tiny part that would round to 0% says "<1%", and a part that would round to 100%
// while other parts exist says ">99%".
export function barShare(count: number, total: number): string {
	if (count === 0 || total === 0) return "0%";
	if (count === total) return "100%";
	const percent = Math.round((count * 100) / total);
	if (percent === 0) return "<1%";
	if (percent === 100) return ">99%";
	return `${percent}%`;
}

// What the Count bar shows.
export interface StatusCounts {
	counts: Record<Status, number>; // how many different Words have each Status: { new: 27, … }
	total: number; // how many different Words the Text has (Ignored ones too)
	knownPercent: number; // how many of them are Known, out of 100
}

// Every different Word in a Text, once each.
// A set (集合) is a collection where each thing can be only once:
// adding "cat" a second time changes nothing. That is all the counting needs.
// "blockTokens" is the whole Text (every Page), cut into Words by the tokenizer.
// Plain text (numbers, links, Chinese) has word = null, so it isn't counted.
export function differentWords(blockTokens: Token[][]): Set<string> {
	const words = new Set<string>();
	for (const tokens of blockTokens) {
		for (const token of tokens) {
			if (token.word !== null) words.add(token.word);
		}
	}
	return words;
}

// How many Words the whole Text has, repeats too: "The cat saw the cat." has 5.
// This answers "how much will I read?". Plain text (numbers, links) isn't counted,
// so it can be a little smaller than Obsidian's own word count.
export function wordCount(blockTokens: Token[][]): number {
	let count = 0;
	for (const tokens of blockTokens) {
		for (const token of tokens) {
			if (token.word !== null) count += 1;
		}
	}
	return count;
}

// How many of the words you'll read have one of these Statuses, repeats too: in "The cat saw the cat."
// with only "the" Known, NEW_ONLY counts cat, saw, cat, so 3 (not 2: you meet "cat" twice).
// The Count bar's last two lines use it: New only, and New with Learning 1–3 (release 1.9.1).
export function wordsWithStatus(
	blockTokens: Token[][],
	statusOf: (word: string) => Status,
	statuses: readonly Status[],
): number {
	let count = 0;
	for (const tokens of blockTokens) {
		for (const token of tokens) {
			if (token.word !== null && statuses.includes(statusOf(token.word))) count += 1;
		}
	}
	return count;
}

// The Statuses each line counts. "Unfamiliar" (不熟悉): every word that isn't Known yet
// (Ignored words aren't counted: you chose not to learn them).
export const NEW_ONLY: readonly Status[] = ["new"];
export const UNFAMILIAR: readonly Status[] = ["new", "learning-1", "learning-2", "learning-3"];

// Turn "newCount New words out of wordCount words" into what the "Reading:" line says. The
// "With Learning:" line uses it too, with the New and Learning words as "newCount".
export function newWordShare(newCount: number, words: number): NewShare {
	if (newCount === 0 || words === 0) return { percent: 0, lessThanOnePercent: false, oneInEvery: null };
	// Rounded down, like Known: 100% only when every word is New.
	const percent = Math.floor((newCount * 100) / words);
	// "1 in every N": rounded to the nearest number. "1 in every 1" would be silly, so
	// when almost every word is New, this part is left out.
	const every = Math.round(words / newCount);
	return { percent, lessThanOnePercent: percent === 0, oneInEvery: every >= 2 ? every : null };
}

// Count the different Words by Status. "statusOf" answers "what Status does this Word
// have now?", from the Vocabulary (New if it isn't saved).
export function countStatuses(words: Iterable<string>, statusOf: (word: string) => Status): StatusCounts {
	// Start every Status at 0, so the legend can show "Learning 3 0".
	const counts = Object.fromEntries(STATUSES.map((status) => [status, 0])) as Record<Status, number>;
	let total = 0;
	for (const word of words) {
		counts[statusOf(word)] += 1;
		total += 1;
	}
	// Only Known counts as Known; Ignored is in the total but isn't Known (GLOSSARY).
	// Math.floor rounds down, so the bar says 100% only when every Word is Known.
	const knownPercent = total === 0 ? 0 : Math.floor((counts.known * 100) / total);
	return { counts, total, knownPercent };
}
