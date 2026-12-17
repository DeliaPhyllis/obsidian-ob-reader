// What data.json keeps for the Vocabularies (step 13, spec §9.4, §9.5; stage 11 step 3, spec §4.2,
// §4.3), and its one-time upgrade (升级).
//
// Two things, both for keeping your Words safe. You never set them yourself:
// - vocabularyWords, the "good count": how many Words each language's Vocabulary file had when Ob
//   Reader last saved it, for the safety stop when Obsidian starts. ONE NUMBER PER LANGUAGE:
//     "vocabularyWords": { "en": 1890, "de": 12 }
//   (one count for all would make German's small file look like English's file "lost" Words).
// - waitingClicks: clicks that couldn't be saved yet (Excel held the file, or it was broken), so they
//   survive closing Obsidian. EACH ONE CARRIES ITS LANGUAGE, so it goes back into the right file:
//     "waitingClicks": [{ "language": "en", "word": "shop", "before": null, "after": { … } }]
//
// The upgrade: before 1.10.0 there was only English, and data.json had one number
// ("vocabularyWords": 1890) and clicks without a language. Both belong to English. It's done when
// data.json is read (settings.ts), and main.ts saves data.json once at start in the new shape
// (needsVocabularyDataUpgrade), so the old shape leaves the file. 1.9.1 can't read the new shape:
// you only move forward, through BRAT.
//
// This file knows nothing about Obsidian, so the tests can check it (tests/vocabulary-data.test.ts).

import { ENGLISH } from "../language-records.ts";
import { type Change, changesFrom } from "./merge.ts";

// One unsaved click, and the language of the Vocabulary it belongs to ("en").
export interface WaitingClick extends Change {
	language: string;
}

// A language's code ("en") → its good count.
export type GoodCounts = Record<string, number>;

// The language whatever data.json had before 1.10.0 belongs to.
const OLD_LANGUAGE = ENGLISH.code;

// The good counts from data.json. The old single number is English's. Missing or strange values fall
// back as before 1.10.0: no count = not known yet (the safety stop waits for the first good save).
export function goodCountsFrom(saved: unknown): GoodCounts {
	if (isCount(saved)) return { [OLD_LANGUAGE]: saved };
	if (typeof saved !== "object" || saved === null || Array.isArray(saved)) return {};
	const counts: GoodCounts = {};
	for (const [language, count] of Object.entries(saved)) {
		if (isCount(count)) counts[language] = count;
	}
	return counts;
}

// The waiting clicks from data.json. A click without a language (before 1.10.0) is English's.
// Strange ones are left out, as before (merge.ts changesFrom checks the click itself); so is one whose
// language isn't a name.
export function waitingClicksFrom(saved: unknown): WaitingClick[] {
	if (!Array.isArray(saved)) return [];
	const clicks: WaitingClick[] = [];
	for (const item of saved) {
		const change = changesFrom([item])[0];
		if (!change) continue;
		const language = (item as { language?: unknown }).language;
		if (language === undefined) clicks.push(withLanguage(OLD_LANGUAGE, change));
		else if (typeof language === "string" && language.trim() !== "") clicks.push(withLanguage(language, change));
	}
	return clicks;
}

// Does data.json still have the old shape (a single number, or a click without a language)? Then
// main.ts saves it once at start, in the new shape.
export function needsVocabularyDataUpgrade(saved: { vocabularyWords?: unknown; waitingClicks?: unknown } | null): boolean {
	if (saved === null) return false;
	if (typeof saved.vocabularyWords === "number") return true;
	const clicks = saved.waitingClicks;
	return Array.isArray(clicks) && clicks.some((click) => typeof click === "object" && click !== null && !("language" in click));
}

// --- One language's part (vocabulary-file.ts: each Vocabulary reads and writes only its own) ---

// This language's good count, or null: not known yet.
export function goodCountOf(counts: GoodCounts, language: string): number | null {
	return Object.prototype.hasOwnProperty.call(counts, language) ? (counts[language] ?? null) : null;
}

// The good counts with this language's changed; the others stay. (A new object: the old isn't changed.)
export function withGoodCount(counts: GoodCounts, language: string, count: number): GoodCounts {
	return { ...counts, [language]: count };
}

// This language's waiting clicks, without the language: merge.ts's changes, as before 1.10.0.
export function waitingClicksOf(all: WaitingClick[], language: string): Change[] {
	return all.filter((click) => click.language === language).map(({ word, before, after }) => ({ word, before, after }));
}

// All waiting clicks, with this language's replaced by "clicks" ([] = none waiting); the other
// languages' stay as they are. (A new list: the old isn't changed.)
export function withWaitingClicks(all: WaitingClick[], language: string, clicks: Change[]): WaitingClick[] {
	return [...all.filter((click) => click.language !== language), ...clicks.map((change) => withLanguage(language, change))];
}

function withLanguage(language: string, { word, before, after }: Change): WaitingClick {
	return { language, word, before, after };
}

// The rule before 1.10.0: a number, 0 or more.
function isCount(value: unknown): value is number {
	return typeof value === "number" && value >= 0;
}
