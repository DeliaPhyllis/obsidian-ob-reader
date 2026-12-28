// The Vocabulary page's list rules (生词本, stage 5 step 2, spec §3.5, §4.1, §4.2), with no Obsidian in
// it, so the tests can check them (tests/word-list.test.ts):
// - what one row shows: the Word, its Meanings, one Sentence, its Status (its article: articles.ts);
// - the Word card's Word when you click a row (step 4, spec §6);
// - how many rows changed their Status since the list was made (step 3, spec §5);
// - which Words are in the list: the ticked Statuses, and the search in Words and Meanings;
// - which saved Sentence it shows: the chosen book's, if it has one (step 5, spec §4.3);
// - in which order: Status changed, Date added or Word, each both ways (⇅, release 1.14.1), as on the Shelf;
// - the Status box: "All Learning" and "All" (a second click unticks, release 1.14.1), and what the closed
//   box says;
// - the page's choices read back from data.json ("vocabularyPage").
// vocabulary-part.ts draws the page, status-box.ts the Status box.

import type { LanguageRecord } from "../language-records.ts";
import { matchesSearch, searchWords } from "../shelf/shelf-list.ts";
import { type ClickedWord, writtenIn } from "../words/sentences.ts";
import type { Status } from "../words/statuses.ts";
import type { SavedStatus, VocabularyEntry } from "../words/vocabulary.ts";
import { shownWord } from "./articles.ts";

// --- The Statuses ---

// The Statuses in the box, in its order. (New isn't there: a New Word has no row in the Vocabulary.)
export const LIST_STATUSES: readonly SavedStatus[] = ["learning-1", "learning-2", "learning-3", "known", "ignored"];
export const LEARNING_STATUSES: readonly SavedStatus[] = ["learning-1", "learning-2", "learning-3"];

// The Status buttons of a row (spec §3.2). New and Ignored stay on the Word card.
export const ROW_STATUSES = ["learning-1", "learning-2", "learning-3", "known"] as const;
export type RowStatus = (typeof ROW_STATUSES)[number];

// One Status ticked or unticked. The ticks always stay in the box's order.
export function withTick(ticked: readonly SavedStatus[], status: SavedStatus, on: boolean): SavedStatus[] {
	return LIST_STATUSES.filter((one) => (one === status ? on : ticked.includes(one)));
}

// A click on the shortcut "All" or "All Learning" (release 1.14.1): exactly that group is ticked, or, when it
// is already, nothing.
export function shortcutTicks(ticked: readonly SavedStatus[], group: readonly SavedStatus[]): SavedStatus[] {
	return isExactly(ticked, group) ? [] : [...group];
}

export function isExactly(ticked: readonly SavedStatus[], group: readonly SavedStatus[]): boolean {
	return ticked.length === group.length && ticked.every((status) => group.includes(status));
}

// What the closed box says: "Learning", "All", "Known", "2 Statuses", or that nothing is ticked.
export type TickedSummary = { kind: "none" | "learning" | "all" } | { kind: "one"; status: SavedStatus } | { kind: "some"; count: number };

export function tickedSummary(ticked: readonly SavedStatus[]): TickedSummary {
	const [first] = ticked;
	if (first === undefined) return { kind: "none" };
	if (ticked.length === LIST_STATUSES.length) return { kind: "all" };
	if (ticked.length === 1) return { kind: "one", status: first };
	return isExactly(ticked, LEARNING_STATUSES) ? { kind: "learning" } : { kind: "some", count: ticked.length };
}

// --- The order ---

export const WORD_ORDERS = ["unchanged", "added", "a-z"] as const;
export type WordOrder = (typeof WORD_ORDERS)[number];

// Choosing a sort starts it in its natural direction (as the Shelf's naturalSort): Status changed the oldest
// first (the Words that have waited longest), Date added the newest first, Word A → Z.
export function naturalOrder(order: WordOrder): { order: WordOrder; descending: boolean } {
	return { order, descending: order === "added" };
}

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
function inOrder(entries: VocabularyEntry[], order: WordOrder, descending: boolean, language: string): VocabularyEntry[] {
	if (order === "a-z") {
		const letters = new Intl.Collator(language);
		const way = descending ? -1 : 1;
		return entries.sort((a, b) => way * letters.compare(a.word, b.word));
	}
	if (order === "added") return entries.sort((a, b) => compareDays(a.added, b.added, descending));
	return entries.sort((a, b) => compareDays(a.statusChanged, b.statusChanged, descending));
}

// --- The rows ---

// What one row shows.
export interface WordRow {
	word: string;
	status: Status; // "new": it was taken out of the Vocabulary while its row was in the list
	meanings: readonly string[]; // all of them: ["n. month", "n. moon"]
	sentence: string; // the first saved one, or the first from the chosen book; "" without any
	textPath: string; // the Text that Sentence came from; "" without one
	book: string; // the book chosen when the list was made ("" = All books), so rowNow picks its Sentence again
}

// "book": the chosen book's path. A Sentence saved from it comes first (step 5); without one, the row
// shows the Word's first Sentence, from another Text.
export function wordRow(entry: VocabularyEntry, book = ""): WordRow {
	const saved = entry.sentences.find((one) => book !== "" && one.text === book) ?? entry.sentences[0];
	const { sentence, text } = saved ?? { sentence: "", text: "" };
	return { word: entry.word, status: entry.status, meanings: [...entry.meanings], sentence, textPath: text, book };
}

// Step 4 (spec §6): a row's Word as the Word card, 🔊 and ✨ need it: with its Sentence, the Text beside
// it, and its own language. "written" is the Word as its Sentence has it ("Monat"); without a Sentence a
// German noun gets its capital, as in the row. No "translate": 🌐 needs the Reader's paragraph.
export function clickedRow(row: WordRow, language: Pick<LanguageRecord, "code" | "nounsHaveCapital">): ClickedWord {
	const { word, meanings, sentence, textPath } = row;
	const written = writtenIn(sentence, word) ?? shownWord(word, meanings, language.nounsHaveCapital);
	return { word, written, sentence, textPath, fromList: { language: language.code } };
}

// The same words in the row? Not its Sentence's Text (it isn't shown), and not its Status: that is shown by its buttons, which change in place, so
// only a row with other words is drawn again.
export function sameRowText(a: WordRow, b: WordRow): boolean {
	return a.word === b.word && a.sentence === b.sentence && a.meanings.join("\n") === b.meanings.join("\n");
}

// A row of the list whose Word is as it is in the Vocabulary now. No entry: the Word is New now. Its
// row keeps its words (spec §5), so you still see which Word it was, and Undo can bring it back.
export function rowNow(before: WordRow, entry: VocabularyEntry | undefined): WordRow {
	return entry === undefined ? { ...before, status: "new" } : wordRow(entry, before.book);
}

// "· 12 changed" (spec §5): the rows with another Status than when the list was made ("first", in the
// same order). A Word put back to its first Status isn't counted.
export function changedCount(rows: readonly WordRow[], first: readonly Status[]): number {
	return rows.filter((row, index) => row.status !== first[index]).length;
}

// What you chose above the list.
export interface ListChoice {
	language: string; // whose Vocabulary: "en"
	statuses: readonly SavedStatus[];
	order: WordOrder;
	descending: boolean; // newest first, Z → A
	search: string;
	book?: string; // the chosen book's path, for the rows' Sentences; none: All books
}

// The list: the Words with a ticked Status that match the search, in the chosen order. The search is
// the Shelf's (every word you type, capitals and accents don't matter), in the Word and its Meanings.
export function wordRows(entries: readonly VocabularyEntry[], choice: ListChoice): WordRow[] {
	const typed = searchWords(plainApostrophes(choice.search));
	const shown = entries.filter(
		(entry) =>
			choice.statuses.includes(entry.status) && matchesSearch(typed, [entry.word, ...entry.meanings].map(plainApostrophes)),
	);
	return inOrder(shown, choice.order, choice.descending, choice.language).map((entry) => wordRow(entry, choice.book));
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
	descending: boolean; // ⇅ (release 1.14.1); not saved yet: the order's natural direction
	showMeanings: boolean; // 👁
	showArticles: boolean; // the article button, apart from 👁 (step 3); one choice for every language with articles
}

// Missing or wrong values → Learning 1–3, Status changed (the oldest first), Meanings shown.
export function vocabularyPageFrom(saved: unknown): VocabularyPageSettings {
	const data = (saved ?? {}) as Partial<Record<keyof VocabularyPageSettings, unknown>>;
	const statuses: unknown[] | null = Array.isArray(data.statuses) ? data.statuses : null;
	const known = LIST_STATUSES.filter((status) => statuses?.includes(status));
	const order = WORD_ORDERS.find((one) => one === data.order) ?? "unchanged";
	return {
		language: typeof data.language === "string" ? data.language : "",
		statuses: known.length > 0 || statuses?.length === 0 ? known : [...LEARNING_STATUSES],
		order,
		descending: typeof data.descending === "boolean" ? data.descending : naturalOrder(order).descending,
		showMeanings: data.showMeanings !== false,
		showArticles: data.showArticles !== false,
	};
}
