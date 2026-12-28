// Automatic tests for vocabulary-page/book-words.ts: the Vocabulary page's Book and Chapter filters
// (stage 5 spec §4.3), on made-up books. (Which Sentence a row shows: word-list.test.ts.)

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	type BookMenuFacts,
	type CardBook,
	bookMenu,
	bookMenuLines,
	chapterLines,
	chapterMenuLines,
	entriesIn,
	hasChapterMenu,
	linesThatFit,
	wordsOfTexts,
	wordsSavedFrom,
} from "../src/vocabulary-page/book-words.ts";
import type { ContentsItem } from "../src/books/foliate.ts";
import type { BookChapter } from "../src/reader/book-chapters.ts";
import type { ContentsShape } from "../src/reader/chapters-done.ts";
import type { VocabularyEntry } from "../src/words/vocabulary.ts";

function entry(word: string, ...texts: string[]): VocabularyEntry {
	const sentences = texts.map((text) => ({ sentence: `A sentence with ${word}.`, text }));
	return { word, status: "learning-1", added: "2026-12-01", statusChanged: "2026-12-01", lastReviewed: "", sentences, meanings: [], ownCells: [] };
}

// --- The Book menu ---

const card = (path: string, title: string, facts: Partial<CardBook> = {}): CardBook => ({ path, title, language: "de", away: false, ...facts });
function menu(facts: Partial<BookMenuFacts>): { shelf: string[]; others: string[] } {
	const { shelf, others } = bookMenu({ language: "de", entries: [], cards: [], comicTexts: new Set(), chosen: "", ...facts });
	return { shelf: shelf.map((line) => line.title), others: others.map((line) => line.title) };
}

test("the Shelf's books of the chosen language, A–Z by the Shown name, also with no Words saved from them", () => {
	const cards = [
		card("b/kafka.epub", "Die Verwandlung"),
		card("a/2.txt", "Band 10"),
		card("a/1.txt", "Band 2"),
		card("comic.cbz", "Comic"),
		card("tine.epub", "Tine", { language: "da" }),
		card("new.epub", "No language yet", { language: undefined }),
	];
	assert.deepEqual(menu({ cards }), { shelf: ["Band 2", "Band 10", "Comic", "Die Verwandlung"], others: [] });
});

test("no PDFs: the Reader can't open them", () => {
	const cards = [card("scan.pdf", "Scan")];
	assert.deepEqual(menu({ cards, entries: [entry("haus", "scan.pdf")] }), { shelf: [], others: [] });
});

test("then the other Texts the saved Sentences come from, once each: notes, books not on the Shelf", () => {
	const entries = [entry("haus", "Notes/Berlin.md", "Old/Emma.epub"), entry("tag", "Notes/Berlin.md", "kafka.epub"), entry("ohne")];
	const cards = [card("kafka.epub", "Die Verwandlung")];
	assert.deepEqual(menu({ cards, entries }), { shelf: ["Die Verwandlung"], others: ["Berlin", "Emma"] });
});

test("a Shelf book in another language that gave this language a Sentence keeps its Shown name", () => {
	const cards = [card("x.epub", "My book", { language: "en" })];
	assert.deepEqual(menu({ cards, entries: [entry("haus", "x.epub")] }), { shelf: [], others: ["My book"] });
});

test("a grey card only when it can give Words: a saved Sentence, or a Comic text file", () => {
	const cards = [
		card("gone.epub", "Gone, with Words", { away: true }),
		card("empty.epub", "Gone, no Words", { away: true }),
		card("read.cbz", "Gone comic, read", { away: true }),
		card("unread.cbz", "Gone comic, not read", { away: true }),
	];
	const facts = { cards, entries: [entry("haus", "gone.epub")], comicTexts: new Set(["read.cbz"]) };
	assert.deepEqual(menu(facts).shelf, ["Gone comic, read", "Gone, with Words"]);
});

test("the chosen Text stays in the menu, also after its last Sentence is deleted", () => {
	assert.deepEqual(menu({ chosen: "Notes/Berlin.md" }).others, ["Berlin"]);
	assert.deepEqual(menu({ chosen: "kafka.epub", cards: [card("kafka.epub", "Die Verwandlung")] }), { shelf: ["Die Verwandlung"], others: [] });
});

// --- The Chapter menu ---

const item = (label: string, children: ContentsItem[] = [], href: string | null = label): ContentsItem => ({ label, href, children });
const chapter = (lines: number[], texts: number[]): BookChapter => ({ name: "", lines, texts });

// Made the way reader-book.ts makes ☰ (withContents): a click opens the line's Chapter's first Text, and a cut
// Chapter gets "part n" lines under its last line. "lineChapter": each Contents line's Chapter.
function shape(contents: ContentsItem[], lines: ContentsItem[], chapters: BookChapter[], lineChapter: number[]): ContentsShape {
	const opens = new Map<ContentsItem, number>();
	const partItems = new Map<number, ContentsItem>();
	lines.forEach((line, index) => opens.set(line, chapters[lineChapter[index] ?? 0]?.texts[0] ?? 0));
	for (const { lines: own, texts } of chapters) {
		const last = lines[own[own.length - 1] ?? -1];
		if (texts.length < 2 || last === undefined) continue;
		texts.forEach((text, part) => {
			const partItem = item(`part ${part + 1}`);
			last.children.push(partItem);
			opens.set(partItem, text);
			partItems.set(text, partItem);
		});
	}
	return { book: { chapters, hasContents: true }, contents, lineItems: lines, partItems, opens };
}
const drawn = (shown: ContentsShape) => chapterLines(shown).map(({ label, depth, texts }) => [label, depth, texts]);

test("the Chapter menu: ☰'s lines, sub-lines pushed in; a Chapter cut into Parts is one line", () => {
	const one = item("One");
	const long = item("Long");
	const book = item("Book I", [one, long]);
	const shown = shape([book], [book, one, long], [chapter([0], [0]), chapter([1], [1]), chapter([2], [2, 3, 4])], [0, 1, 2]);
	// "Book I" is its own Chapter (the text before "One"), as when you click it in ☰.
	assert.deepEqual(drawn(shown), [["Book I", 0, [0]], ["One", 1, [1]], ["Long", 1, [2, 3, 4]]]);
});

test("two lines of a joined Chapter both stand for it", () => {
	const lines = [item("CHAPTER I"), item("The Wrong Door"), item("CHAPTER II")];
	const shown = shape(lines, lines, [chapter([0, 1], [0]), chapter([2], [1])], [0, 0, 1]);
	assert.deepEqual(drawn(shown), [["CHAPTER I", 0, [0]], ["The Wrong Door", 0, [0]], ["CHAPTER II", 0, [1]]]);
});

test("a heading that opens nothing in ☰ stands for everything under it; alone, for nothing", () => {
	const [one, two] = [item("One"), item("Two")];
	const heading = item("PART ONE", [one, two], null);
	const alone = item("PART TWO", [], null);
	const shown = shape([heading, alone], [heading, one, two, alone], [chapter([1], [0]), chapter([2], [1, 2])], [0, 0, 1, 1]);
	assert.deepEqual(drawn(shown), [["PART ONE", 0, [0, 1, 2]], ["One", 1, [0]], ["Two", 1, [1, 2]], ["PART TWO", 0, []]]);
});

test("a book with no Contents: its Parts, as ☰ lists them", () => {
	const parts = [item("Part 1: It was"), item("Part 2: Then he")];
	const both = new Map<number, ContentsItem>(parts.map((part, index) => [index, part]));
	const opens = new Map<ContentsItem, number>(parts.map((part, index) => [part, index]));
	const shown: ContentsShape = { book: { chapters: [chapter([], [0, 1])], hasContents: false }, contents: parts, lineItems: [], partItems: both, opens };
	assert.deepEqual(drawn(shown), [["Part 1: It was", 0, [0]], ["Part 2: Then he", 0, [1]]]);
});

test("a Chapter menu only when there is something to choose", () => {
	const line = (texts: number[]) => ({ label: "", depth: 0, texts });
	assert.equal(hasChapterMenu([line([0]), line([1])], 2), true);
	assert.equal(hasChapterMenu([line([0])], 2), true); // one line, and text before it
	assert.equal(hasChapterMenu([line([0])], 1), false);
	assert.equal(hasChapterMenu([line([0, 1])], 2), false); // one long Chapter, cut into Parts
	assert.equal(hasChapterMenu([], 1), false);
	assert.equal(hasChapterMenu([line([])], 1), false);
});

// --- The Words ---

test("the Words of the whole book, of a Chapter with two Parts, and of a Chapter that isn't there", () => {
	const texts = [["the", "cat"], ["the", "dog"], ["a", "bird"]];
	assert.deepEqual([...wordsOfTexts(texts, null)].sort(), ["a", "bird", "cat", "dog", "the"]);
	assert.deepEqual([...wordsOfTexts(texts, [1, 2])].sort(), ["a", "bird", "dog", "the"]);
	assert.deepEqual([...wordsOfTexts(texts, [7])], []);
});

test("every saved Word in the text counts, wherever it was saved; All books keeps every Word", () => {
	const entries = [entry("cat", "Other.epub"), entry("dog"), entry("fish", "This.epub")];
	const inBook = entriesIn(entries, new Set(["the", "cat", "dog"]));
	assert.deepEqual(inBook.map((one) => one.word), ["cat", "dog"]);
	assert.equal(entriesIn(entries, null).length, 3);
	assert.equal(entriesIn(entries, new Set()).length, 0);
});

test("a book whose file isn't here: the Words with a saved Sentence from it", () => {
	const entries = [entry("cat", "Other.epub", "Gone.epub"), entry("dog", "Other.epub"), entry("fish")];
	assert.deepEqual([...wordsSavedFrom(entries, "Gone.epub")], ["cat"]);
});

// --- The lines in the box (release 1.14.1) ---

const bookLines = bookMenuLines(
	{
		shelf: [
			{ path: "a/emma.epub", title: "Emma" },
			{ path: "a/pride.epub", title: "Pride and Prejudice" },
			{ path: "a/cafe.epub", title: "Café in Berlin" },
		],
		others: [{ path: "Notes/Pride.md", title: "Pride" }],
	},
	"All books",
	"Other Texts",
);
const keys = (lines: { key: string }[]) => lines.map((one) => one.key);

test("the Book box, nothing typed: All books, the Shelf, then the other Texts with their note", () => {
	assert.deepEqual(
		linesThatFit(bookLines, "").map(({ name, note }) => [name, note]),
		[["All books", ""], ["Emma", ""], ["Pride and Prejudice", ""], ["Café in Berlin", ""], ["Pride", "Other Texts"]],
	);
	assert.equal(linesThatFit(bookLines, "  ").length, 5);
});

test("typed: every word, in any order; capitals and accents don't matter; not the path, not All books", () => {
	assert.deepEqual(keys(linesThatFit(bookLines, "prejudice PRI")), ["a/pride.epub"]);
	assert.deepEqual(keys(linesThatFit(bookLines, "pride")), ["a/pride.epub", "Notes/Pride.md"]);
	assert.deepEqual(keys(linesThatFit(bookLines, "cafe")), ["a/cafe.epub"]);
	assert.deepEqual(keys(linesThatFit(bookLines, "epub")), []);
	assert.deepEqual(keys(linesThatFit(bookLines, "books")), []);
	assert.deepEqual(keys(linesThatFit(bookLines, "xyz")), []);
});

test("the Chapter box: the book's order; a heading with nothing under it can't be picked, and typing leaves it out", () => {
	const chapters = [
		{ label: "Part One", depth: 0, texts: [] },
		{ label: "The Storm", depth: 1, texts: [0] },
		{ label: "Part Two", depth: 0, texts: [1, 2] },
		{ label: "The Storm", depth: 1, texts: [2] },
	];
	const lines = chapterMenuLines(chapters, "All chapters");
	assert.deepEqual(
		linesThatFit(lines, "").map(({ key, depth, isHeading }) => [key, depth, isHeading]),
		[["", 0, false], ["0", 0, true], ["1", 1, false], ["2", 0, false], ["3", 1, false]],
	);
	assert.deepEqual(keys(linesThatFit(lines, "part")), ["2"]);
	assert.deepEqual(keys(linesThatFit(lines, "storm")), ["1", "3"]); // the same name: two numbers
});
