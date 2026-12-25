// The Vocabulary page's list rules (生词本, stage 5 step 2, spec §3.5, §4.1, §4.2), with no Obsidian in
// it, so the tests can check them (tests/word-list.test.ts):
// - what one row shows: the Word, its Meanings, one Sentence;
// - which Words are in the list: the ticked Statuses, and the search in Words and Meanings;
// - in which order: Longest without a Status change, Newest added, A–Z;
// - the Status box: "All Learning" and "All", and what the closed box says;
// - the page's choices read back from data.json ("vocabularyPage").
// vocabulary-part.ts draws the page, status-box.ts the Status box.

import { matchesSearch, searchWords } from "../shelf/shelf-list.ts";
import type { SavedStatus, VocabularyEntry } from "../words/vocabulary.ts";

// --- The Statuses ---

// The Statuses in the box, in its order. (New isn't there: a New Word has no row in the Vocabulary.)
export const LIST_STATUSES: readonly SavedStatus[] = ["learning-1", "learning-2", "learning-3", "known", "ignored"];
export const LEARNING_STATUSES: readonly SavedStatus[] = ["learning-1", "learning-2", "learning-3"];

// One Status ticked or unticked. The ticks always stay in the box's order.
export function withTick(ticked: readonly SavedStatus[], status: SavedStatus, on: boolean): SavedStatus[] {
	return LIST_STATUSES.filter((one) => (one === status ? on : ticked.includes(one)));
}

// What the closed box says: "Learning", "All", "Known", "2 Statuses", or that nothing is ticked.
export type TickedSummary = { kind: "none" | "learning" | "all" } | { kind: "one"; status: SavedStatus } | { kind: "some"; count: number };

export function tickedSummary(ticked: readonly SavedStatus[]): TickedSummary {
	const [first] = ticked;
	if (first === undefined) return { kind: "none" };
	if (ticked.length === LIST_STATUSES.length) return { kind: "all" };
	if (ticked.length === 1) return { kind: "one", status: first };
	const onlyLearning = ticked.length === LEARNING_STATUSES.length && ticked.every((status) => LEARNING_STATUSES.includes(status));
	return onlyLearning ? { kind: "learning" } : { kind: "some", count: ticked.length };
}

// --- The order ---

export const WORD_ORDERS = ["unchanged", "added", "a-z"] as const;
export type WordOrder = (typeof WORD_ORDERS)[number];

const DAY = /^\d{4}-\d{2}-\d{2}$/;

// Two days, the earlier one first (or the later one, with "newest"). A date that can't be read
// (typed by hand, or empty) goes last either way.
function compareDays(a: string, b: string, newest: boolean): number {
	const aIsDay = DAY.test(a);
	const bIsDay = DAY.test(b);
	if (!aIsDay || !bIsDay) return Number(bIsDay) - Number(aIsDay);
	if (a === b) return 0;
	return a < b === newest ? 1 : -1;
}

// The same day → the Vocabulary file's order, the order you met the Words in (spec §3.5): sort()
// keeps equal ones in place, and "entries" comes in the file's order.
// A–Z follows the language's own alphabet: "ø" after "z" in Danish, "ä" beside "a" in German.
function inOrder(entries: VocabularyEntry[], order: WordOrder, language: string): VocabularyEntry[] {
	if (order === "a-z") {
		const letters = new Intl.Collator(language);
		return entries.sort((a, b) => letters.compare(a.word, b.word));
	}
	if (order === "added") return entries.sort((a, b) => compareDays(a.added, b.added, true));
	return entries.sort((a, b) => compareDays(a.statusChanged, b.statusChanged, false));
}

// --- The rows ---

// What one row shows.
export interface WordRow {
	word: string;
	meanings: string; // all of them: "n. month · n. moon"; "" without any
	sentence: string; // the first saved one; "" without any
}

export function wordRow(entry: VocabularyEntry): WordRow {
	return { word: entry.word, meanings: entry.meanings.join(" · "), sentence: entry.sentences[0]?.sentence ?? "" };
}

export function sameRow(a: WordRow, b: WordRow): boolean {
	return a.word === b.word && a.meanings === b.meanings && a.sentence === b.sentence;
}

// What you chose above the list.
export interface ListChoice {
	language: string; // whose Vocabulary: "en"
	statuses: readonly SavedStatus[];
	order: WordOrder;
	search: string;
}

// The list: the Words with a ticked Status that match the search, in the chosen order. The search is
// the Shelf's (every word you type, capitals and accents don't matter), in the Word and its Meanings.
export function wordRows(entries: readonly VocabularyEntry[], choice: ListChoice): WordRow[] {
	const typed = searchWords(plainApostrophes(choice.search));
	const shown = entries.filter(
		(entry) =>
			choice.statuses.includes(entry.status) && matchesSearch(typed, [entry.word, ...entry.meanings].map(plainApostrophes)),
	);
	return inOrder(shown, choice.order, choice.language).map(wordRow);
}

// "don’t" finds "don't": the Vocabulary keeps Words with a straight '.
function plainApostrophes(text: string): string {
	return text.replace(/’/g, "'");
}

// --- data.json ---

// data.json's "vocabularyPage" group (spec §9): the page opens as you left it. Not the search.
export interface VocabularyPageSettings {
	language: string; // "" = never chosen: the first language with Words
	statuses: SavedStatus[]; // Learning 1–3 at first; [] = you unticked them all
	order: WordOrder;
	showMeanings: boolean; // 👁
}

// Missing or wrong values → Learning 1–3, Longest without a Status change, Meanings shown.
export function vocabularyPageFrom(saved: unknown): VocabularyPageSettings {
	const data = (saved ?? {}) as Partial<Record<keyof VocabularyPageSettings, unknown>>;
	const statuses: unknown[] | null = Array.isArray(data.statuses) ? data.statuses : null;
	const known = LIST_STATUSES.filter((status) => statuses?.includes(status));
	return {
		language: typeof data.language === "string" ? data.language : "",
		statuses: known.length > 0 || statuses?.length === 0 ? known : [...LEARNING_STATUSES],
		order: WORD_ORDERS.find((order) => order === data.order) ?? "unchanged",
		showMeanings: data.showMeanings !== false,
	};
}
