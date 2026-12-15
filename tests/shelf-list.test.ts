// Automatic tests for shelf-list.ts: the Shelf's search, filters and sorting (stage 2b spec §6).

import { test } from "node:test";
import assert from "node:assert/strict";
import type { FileRecord } from "../src/records/file-records.ts";
import {
	ALL,
	FILTERS,
	FIRST_SORT,
	filtersFrom,
	sortFrom,
	type ListBook,
	NOT_SET,
	CARD_WIDTHS,
	allChoices,
	cardSizeFrom,
	isNarrowed,
	matchesSearch,
	naturalSort,
	searchWords,
	shelfList,
	sortBooks,
	booksInGroup,
	groupCards,
} from "../src/shelf/shelf-list.ts";

function book(path: string, title: string, record: FileRecord = {}, lastDay: string | null = null): ListBook {
	return { path, title, record: { shelf: {}, ...record }, reading: lastDay === null ? null : { minutes: 5, lastDay, learningMinutes: null, lastStudied: null } };
}

const titles = (books: ListBook[]) => books.map((b) => b.title);

// --- Search ---

test("search: every word, any order, over the title and the path, capitals don't matter", () => {
	const texts = ["Emma", "Books/Austen/Emma.epub"];
	assert.equal(matchesSearch(searchWords("austen epub"), texts), true);
	assert.equal(matchesSearch(searchWords("EPUB   Austen"), texts), true);
	assert.equal(matchesSearch(searchWords("emma"), texts), true);
	assert.equal(matchesSearch(searchWords("austen cbz"), texts), false); // every word must be there
	assert.equal(matchesSearch(searchWords(""), texts), true); // an empty box: everything
	assert.equal(matchesSearch(searchWords("   "), texts), true);
});

test("search: accents don't matter, and the title shown counts", () => {
	assert.equal(matchesSearch(searchWords("francais"), ["Le Français facile", "x.epub"]), true);
	assert.equal(matchesSearch(searchWords("wonderland"), ["Alice's Adventures in Wonderland", "Books/alice.epub"]), true);
});

// --- Filters ---

const shelf: ListBook[] = [
	book("A/Emma.epub", "Emma", { language: "en", plainView: { fraction: 0.5 } }, "2026-12-03"),
	book("A/Manga v2.cbz", "Manga v2", { language: "ja" }),
	book("A/Notes.txt", "Notes", { language: "de", shelf: { finished: "2026-12-01T10:00" } }),
	book("A/New.epub", "New"), // language never asked
	book("A/Old.epub", "Old", { language: "en", shelf: { abandoned: "2026-11-01T10:00" }, reader: 3 }),
];

test("the filters: language, Reading state (stage 4.8: no File type filter)", () => {
	const only = (id: string, value: string) => titles(shelfList(shelf, "", { ...allChoices(), [id]: value }, naturalSort("title")));
	assert.deepEqual(only("language", "en"), ["Emma", "Old"]);
	assert.deepEqual(only("language", NOT_SET), ["New"]);
	assert.deepEqual(only("state", "not-started"), ["Manga v2", "New"]);
	assert.deepEqual(only("state", "reading"), ["Emma"]);
	assert.deepEqual(only("state", "finished"), ["Notes"]);
	assert.deepEqual(only("state", "abandoned"), ["Old"]);
	// Two together, and with the search.
	assert.deepEqual(titles(shelfList(shelf, "epub", { language: "en", state: ALL, place: ALL }, naturalSort("title"))), ["Emma", "Old"]);
	assert.deepEqual(titles(shelfList(shelf, "old", { language: "en", state: ALL, place: ALL }, naturalSort("title"))), ["Old"]);
	assert.deepEqual(titles(shelfList(shelf, "cbz", { language: "en", state: ALL, place: ALL }, naturalSort("title"))), []);
	// The file type through the search (the path).
	assert.deepEqual(titles(shelfList(shelf, "txt", allChoices(), naturalSort("title"))), ["Notes"]);
});

test("the Language choices: each language on the Shelf, A–Z by name, Not set last only when needed", () => {
	const language = FILTERS.find((filter) => filter.id === "language");
	assert.ok(language);
	const names: Record<string, string> = { en: "English", ja: "日本語", de: "Deutsch", xx: "Klingon" };
	const nameOf = (value: string) => names[value] ?? value;
	assert.deepEqual(language.choices(shelf, nameOf), ["de", "en", "ja", NOT_SET]);
	assert.deepEqual(language.choices(shelf.slice(0, 2), nameOf), ["en", "ja"]); // no Not set
	// A language typed by hand is sorted by what was typed.
	assert.deepEqual(language.choices([book("a.epub", "a", { language: "Elvish" }), book("b.epub", "b", { language: "en" })], nameOf), [
		"Elvish",
		"en",
	]);
});

test("isNarrowed: a search word or a filter not on All", () => {
	assert.equal(isNarrowed("", allChoices()), false);
	assert.equal(isNarrowed("  ", allChoices()), false);
	assert.equal(isNarrowed("emma", allChoices()), true);
	assert.equal(isNarrowed("", { ...allChoices(), state: "reading" }), true);
});

// --- Sorting ---

test("Title: natural order, capitals don't matter; ⇅ turns it round", () => {
	const books = [book("1.cbz", "Vol 10"), book("2.cbz", "vol 2"), book("3.cbz", "Vol 1"), book("4.epub", "alpha")];
	assert.deepEqual(titles(sortBooks(books, naturalSort("title"))), ["alpha", "Vol 1", "vol 2", "Vol 10"]);
	assert.deepEqual(titles(sortBooks(books, { key: "title", descending: true })), ["Vol 10", "vol 2", "Vol 1", "alpha"]);
});

test("Reading progress: most first; no Bookmark last both ways; equal by title", () => {
	const books = [
		book("a.epub", "B half", { plainView: { fraction: 0.5 } }),
		book("b.epub", "None"),
		book("c.epub", "A half", { plainView: { fraction: 0.505 } }), // 50% too: by title
		book("d.epub", "End", { plainView: { fraction: 1, atEnd: true } }),
		book("e.epub", "Little", { plainView: { fraction: 0.1 } }),
		book("f.epub", "Also none"),
	];
	assert.deepEqual(titles(sortBooks(books, naturalSort("progress"))), ["End", "A half", "B half", "Little", "Also none", "None"]);
	assert.deepEqual(titles(sortBooks(books, { key: "progress", descending: false })), [
		"Little",
		"A half",
		"B half",
		"End",
		"Also none",
		"None",
	]);
});

test("Last read: newest first (the Shelf's first sort); never read last both ways", () => {
	const books = [
		book("a.epub", "Old", {}, "2026-11-01"),
		book("b.epub", "Never"),
		book("c.epub", "New", {}, "2026-12-04"),
		book("d.epub", "Also new", {}, "2026-12-04"),
	];
	assert.deepEqual(FIRST_SORT, { key: "lastRead", descending: true });
	assert.deepEqual(titles(sortBooks(books, FIRST_SORT)), ["Also new", "New", "Old", "Never"]);
	assert.deepEqual(titles(sortBooks(books, { key: "lastRead", descending: false })), ["Old", "Also new", "New", "Never"]);
});

test("\"Show LWT progress\" on: Reading progress and Last read sort by the Reader's numbers", () => {
	const reader = (fraction: number) => ({ chapter: 0, part: 0, block: 0, fraction, rule: "r1", size: 1, changed: 1 });
	const studied = (path: string, title: string, record: FileRecord, lastStudied: string | null): ListBook => ({
		path,
		title,
		record: { shelf: {}, ...record },
		reading: { minutes: 5, lastDay: "2026-12-05", learningMinutes: lastStudied === null ? null : 10, lastStudied },
	});
	const books = [
		studied("a.epub", "Far in Plain view", { plainView: { fraction: 0.9 }, reader: reader(0.1) }, "2026-11-01"),
		studied("b.epub", "Far in the Reader", { plainView: { fraction: 0.2 }, reader: reader(0.8) }, "2026-12-04"),
		studied("c.cbz", "Comic", { plainView: { fraction: 0.5 } }, null),
	];
	// Off: Plain view's numbers (all three read in Plain view on the same day: by title).
	assert.deepEqual(titles(sortBooks(books, naturalSort("progress"))), ["Far in Plain view", "Comic", "Far in the Reader"]);
	assert.deepEqual(titles(sortBooks(books, naturalSort("lastRead"))), ["Comic", "Far in Plain view", "Far in the Reader"]);
	// On: the Reader's; the comic has none, so it goes last.
	assert.deepEqual(titles(sortBooks(books, naturalSort("progress"), true)), ["Far in the Reader", "Far in Plain view", "Comic"]);
	assert.deepEqual(titles(sortBooks(books, naturalSort("lastRead"), true)), ["Far in the Reader", "Far in Plain view", "Comic"]);
	assert.deepEqual(titles(shelfList(books, "", allChoices(), naturalSort("lastRead"), true)), ["Far in the Reader", "Far in Plain view", "Comic"]);
});

test("Date added: newest first; imported together (the same time) by title; none last", () => {
	const books = [
		book("a.epub", "Zed", { shelf: { added: "2026-12-04T10:31" } }),
		book("b.epub", "First", { shelf: { added: "2026-11-30T09:00" } }),
		book("c.epub", "Amy", { shelf: { added: "2026-12-04T10:31" } }),
		book("d.epub", "Bad time", { shelf: {} }),
	];
	assert.deepEqual(titles(sortBooks(books, naturalSort("added"))), ["Amy", "Zed", "First", "Bad time"]);
	assert.deepEqual(titles(sortBooks(books, { key: "added", descending: false })), ["First", "Amy", "Zed", "Bad time"]);
});

test("sorting doesn't change the list it's given", () => {
	const books = [book("b.epub", "B"), book("a.epub", "A")];
	sortBooks(books, naturalSort("title"));
	assert.deepEqual(titles(books), ["B", "A"]);
});

// --- Card size (stage 3.5, spec §10, §14) ---

test("card size: S, M, L are kept; missing or unknown is Medium", () => {
	assert.equal(cardSizeFrom("s"), "s");
	assert.equal(cardSizeFrom("m"), "m");
	assert.equal(cardSizeFrom("l"), "l");
	assert.equal(cardSizeFrom(undefined), "m");
	assert.equal(cardSizeFrom("xl"), "m");
	assert.equal(cardSizeFrom(150), "m");
	assert.deepEqual(CARD_WIDTHS, { s: 110, m: 150, l: 200 });
});

// --- Stage 4.6: the Place filter, and the filters and sort remembered (spec §7) ---

test("stage 4.6: the Place filter: In this vault / Not in this vault, with other filters too", () => {
	const books: ListBook[] = [
		book("A/Here.cbz", "Here"),
		book("A/Away.cbz", "Away", { deletedOn: "2026-12-10" }),
		book("A/Away done.epub", "Away done", { deletedOn: "2026-12-10", shelf: { finished: "2026-12-01T10:00" } }),
	];
	const list = (chosen: Partial<Record<string, string>>) => titles(shelfList(books, "", { ...allChoices(), ...chosen }, naturalSort("title")));
	assert.deepEqual(list({}), ["Away", "Away done", "Here"]);
	assert.deepEqual(list({ place: "here" }), ["Here"]);
	assert.deepEqual(list({ place: "away" }), ["Away", "Away done"]);
	assert.deepEqual(list({ place: "away", state: "finished" }), ["Away done"]);
	assert.equal(isNarrowed("", { ...allChoices(), place: "away" }), true);
	const place = FILTERS.find((filter) => filter.id === "place");
	assert.deepEqual(place?.choices([], (value) => value), ["here", "away"]);
});

test("stage 4.6: saved filters: kept when they fit, wrong ones → All", () => {
	assert.deepEqual(filtersFrom(undefined), allChoices());
	assert.deepEqual(filtersFrom("epub"), allChoices());
	assert.deepEqual(filtersFrom({ type: "cbz", language: "de", state: "finished", place: "away" }), {
		language: "de",
		state: "finished",
		place: "away",
	});
	assert.deepEqual(filtersFrom({ type: "mobi", language: 3, state: "lost", place: "moon", other: "x" }), allChoices());
	// A language is kept here; the Shelf page puts it back to All if no book has it now.
	assert.equal(filtersFrom({ language: "xx" }).language, "xx");
});

test("stage 4.6: saved sort: kept when it fits, else Last read newest first", () => {
	assert.deepEqual(sortFrom({ key: "title", descending: false }), { key: "title", descending: false });
	assert.deepEqual(sortFrom({ key: "added", descending: true }), { key: "added", descending: true });
	assert.deepEqual(sortFrom(undefined), FIRST_SORT);
	assert.deepEqual(sortFrom({ key: "pages", descending: true }), FIRST_SORT);
	assert.deepEqual(sortFrom({ key: "title" }), FIRST_SORT);
	assert.deepEqual(sortFrom("title"), FIRST_SORT);
});

// --- Stage 4.8 step 6: tags in the search, and Groups ---

const tidy: ListBook[] = [
	book("T/Rome.epub", "Rome", { shelf: { tags: ["History", "Fiction"], group: "Reading list" } }),
	book("T/Europe.epub", "Europe", { shelf: { tags: ["History/Europe"], group: "reading LIST" } }),
	book("T/Plain.txt", "Plain"),
	book("T/Alice.epub", "Alice", { shelf: { tags: ["Fiction"], group: "Classics" } }),
	book("T/Old history.epub", "Old history"),
];

test("search: a book's tags count, and #tag finds only the tag (and its nested tags)", () => {
	const found = (typed: string) => titles(shelfList(tidy, typed, allChoices(), naturalSort("title")));
	assert.deepEqual(found("fiction"), ["Alice", "Rome"]);
	assert.deepEqual(found("#history"), ["Europe", "Rome"]); // not "Old history"
	assert.deepEqual(found("#History/Europe"), ["Europe"]);
	assert.deepEqual(found("history"), ["Europe", "Old history", "Rome"]);
});

test("groups: a card per group A–Z (capitals don't matter, the first spelling), the rest loose, order kept", () => {
	const sorted = sortBooks(tidy, { key: "title", descending: true }); // Z → A
	const { groups, loose } = groupCards(sorted);
	assert.deepEqual(
		groups.map((group) => [group.name, titles(group.books)]),
		[
			["Classics", ["Alice"]],
			["Reading list", ["Rome", "Europe"]],
		],
	);
	assert.deepEqual(titles(loose), ["Plain", "Old history"]);
	assert.deepEqual(titles(booksInGroup(sorted, "READING LIST")), ["Rome", "Europe"]);
	assert.deepEqual(booksInGroup(sorted, "Gone"), []);
	assert.deepEqual(groupCards([]), { groups: [], loose: [] });
});
