// The Shelf's list rules (stage 2b, spec §6): search, filters and sorting, with no Obsidian, so the
// tests can check them (tests/shelf-list.test.ts).
//
// - Search (搜索, §6.1): every word you type must appear, in any order, in the title shown or the
//   path; capitals (and accents) don't matter. The Import box (step 5) uses the same matcher.
// - Filters (筛选, §6.2): a LIST of filters. Each one says how to read its value from a book and
//   which choices it has; the Shelf page draws them all the same way. One more filter later (tags)
//   is one more entry in FILTERS.
// - Sorting (排序, §6.3): Title, Reading progress, Last read, Date added, both ways. A book with no
//   value goes last whichever way; equal values are ordered by title. Stage 3 (spec §11.1): with
//   "Show LWT progress" on, Reading progress and Last read sort by the Reader's numbers (LWT
//   progress, Last studied day), the ones the cards show.

import type { FileRecord } from "../records/file-records";
import type { BookReading } from "./shelf-numbers";
import { cardNumbers } from "./shelf-numbers.ts";
import { type ReadingState, readingState } from "./shelf.ts";
import { simple } from "../languages.ts";
import { BOOK_ENDINGS } from "../books/book-types.ts";

// What the list rules need to know about one Shelf book.
export interface ListBook {
	path: string; // "Books/Austen/Emma.epub"
	title: string; // the title shown on the card (spec §4)
	record: Readonly<FileRecord>;
	reading: BookReading | null; // from the Reading log; null: never read
}

// --- Search (§6.1) ---

// The words you typed, made simple (no capitals, no accents). An empty box: no words.
export function searchWords(typed: string): string[] {
	return simple(typed)
		.split(/\s+/)
		.filter((word) => word !== "");
}

// true when every word appears somewhere in the texts (in any order). No words: everything matches.
// "austen epub" matches ["Emma", "Books/Austen/Emma.epub"].
export function matchesSearch(words: string[], texts: string[]): boolean {
	if (words.length === 0) return true;
	const all = texts.map(simple).join("\n");
	return words.every((word) => all.includes(word));
}

// --- Filters (§6.2) ---

// The value every filter has as its first choice: All (no filtering).
export const ALL = "all";
// The Language filter's value for a book whose language was never asked (未设置).
export const NOT_SET = "";

export type FilterId = "type" | "language" | "state";

export interface ShelfFilter {
	id: FilterId;
	// This book's value: "epub", "de", "reading"…
	valueOf: (book: ListBook) => string;
	// The choices after All, in their order. "nameOf" gives a value's name as the page shows it
	// (used to sort the languages A–Z by their own name).
	choices: (books: ListBook[], nameOf: (value: string) => string) => string[];
}

// The file types on the Shelf, in the drop-down's order.
// Made from the one list of book file types (book-types.ts).
export const FILE_TYPES: readonly string[] = BOOK_ENDINGS;
// The Reading states, in the drop-down's order (§6.2).
export const STATE_ORDER: readonly ReadingState[] = ["not-started", "reading", "abandoned", "finished"];

export function fileType(path: string): string {
	const dot = path.lastIndexOf(".");
	return dot < 0 ? "" : path.slice(dot + 1).toLowerCase();
}

export function languageValue(record: Readonly<FileRecord>): string {
	return record.language?.trim() ?? NOT_SET;
}

export const FILTERS: readonly ShelfFilter[] = [
	{ id: "type", valueOf: (book) => fileType(book.path), choices: () => [...FILE_TYPES] },
	{
		id: "language",
		valueOf: (book) => languageValue(book.record),
		// Each language on the Shelf, A–Z by its name; "Not set" last, only when such a book exists.
		choices: (books, nameOf) => {
			const values = new Set(books.map((book) => languageValue(book.record)));
			const collator = new Intl.Collator(undefined, { sensitivity: "base" });
			const named = [...values].filter((value) => value !== NOT_SET);
			named.sort((a, b) => collator.compare(nameOf(a), nameOf(b)) || a.localeCompare(b));
			return values.has(NOT_SET) ? [...named, NOT_SET] : named;
		},
	},
	{ id: "state", valueOf: (book) => readingState(book.record), choices: () => [...STATE_ORDER] },
];

// What's chosen in each filter: its value, or ALL.
export type FilterChoices = Record<FilterId, string>;

export function allChoices(): FilterChoices {
	return { type: ALL, language: ALL, state: ALL };
}

// --- Sorting (§6.3) ---

export type SortKey = "title" | "progress" | "lastRead" | "added";
export const SORT_KEYS: readonly SortKey[] = ["title", "progress", "lastRead", "added"];

export interface Sort {
	key: SortKey;
	descending: boolean; // Z → A, most first, newest first
}

// Choosing a sort starts it in its natural direction: Title A → Z, the others most/newest first.
export function naturalSort(key: SortKey): Sort {
	return { key, descending: key !== "title" };
}

// The Shelf opens sorted by Last read, newest first (spec §3).
export const FIRST_SORT: Sort = naturalSort("lastRead");

// Natural title order: "Vol 2" before "Vol 10"; capitals don't matter.
const titles = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function compareTitles(a: ListBook, b: ListBook): number {
	return titles.compare(a.title, b.title) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
}

// The value a book is sorted by. null: it has none (it goes last). "lwt": "Show LWT progress" is on.
function sortValue(book: ListBook, key: Exclude<SortKey, "title">, lwt: boolean): number | string | null {
	if (key === "added") return book.record.shelf?.added ?? null;
	const numbers = cardNumbers(book.record, book.reading, lwt);
	return key === "progress" ? (numbers.progress?.percent ?? null) : numbers.day;
}

// The books in the chosen order (a new list).
export function sortBooks<B extends ListBook>(books: B[], sort: Sort, lwt = false): B[] {
	const way = sort.descending ? -1 : 1;
	return [...books].sort((a, b) => {
		if (sort.key === "title") return way * compareTitles(a, b);
		const valueA = sortValue(a, sort.key, lwt);
		const valueB = sortValue(b, sort.key, lwt);
		if (valueA !== valueB) {
			if (valueA === null) return 1; // no value: last, both ways
			if (valueB === null) return -1;
			return way * (valueA < valueB ? -1 : 1);
		}
		return compareTitles(a, b); // equal (or both none): by title, A → Z
	});
}

// --- All together ---

// The books to show: those matching the search and every filter, in the chosen order.
export function shelfList<B extends ListBook>(books: B[], typed: string, chosen: FilterChoices, sort: Sort, lwt = false): B[] {
	const words = searchWords(typed);
	const shown = books.filter(
		(book) =>
			matchesSearch(words, [book.title, book.path]) &&
			FILTERS.every((filter) => chosen[filter.id] === ALL || filter.valueOf(book) === chosen[filter.id]),
	);
	return sortBooks(shown, sort, lwt);
}

// true when the search or a filter hides books ("5 of 23 books").
export function isNarrowed(typed: string, chosen: FilterChoices): boolean {
	return searchWords(typed).length > 0 || FILTERS.some((filter) => chosen[filter.id] !== ALL);
}

// Stage 3.5 (spec §10, §14): the card size, S · M · L on the Shelf's top row, saved in data.json
// as "shelf.cardSize". Each size's card width in px (the grid stretches it a little to fill the row).
export type CardSize = "s" | "m" | "l";
export const CARD_SIZES: readonly CardSize[] = ["s", "m", "l"];
export const CARD_WIDTHS: Readonly<Record<CardSize, number>> = { s: 110, m: 150, l: 200 };

// A saved card size; missing or unknown → Medium (today's size).
export function cardSizeFrom(saved: unknown): CardSize {
	return CARD_SIZES.find((size) => size === saved) ?? "m";
}
