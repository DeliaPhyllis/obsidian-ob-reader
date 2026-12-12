// Automatic tests for book-chapters.ts: a book's Chapters and Parts in the Reader (stage 3, spec §3,
// §4.2), on made-up books. Words are counted by spaces here (the Reader uses its tokenizer).

import { test } from "node:test";
import assert from "node:assert/strict";
import { type BookLine, type BookSource, equalCuts, makeReaderBook, sameWords } from "../src/reader/book-chapters.ts";
import type { BookBlock } from "../src/reader/book-blocks.ts";
import { makeTxtBook, txtBookSource } from "../src/books/txt-book.ts";

const countWords = (text: string) => text.split(/\s+/).filter((word) => word !== "").length;
const names = { part: (name: string, number: number) => `${name} (part ${number})`, bookPart: (number: number) => `Part ${number}` };

// A paragraph of "count" Words.
const words = (count: number, marks: string[] = []): BookBlock => ({
	kind: "paragraph",
	level: 0,
	text: Array.from({ length: count }, (_, index) => `w${index}`).join(" "),
	line: 0,
	marks,
});
const heading = (text: string, marks: string[] = [], level = 2): BookBlock => ({ kind: "heading", level, text, line: 0, marks });
const line = (name: string, section: number | null, fragment: string | null = null): BookLine => ({ name, section, fragment });

const book = (source: Partial<BookSource>) => makeReaderBook({ title: "The Book", sections: [], lines: [], ...source }, countWords, names);
const textNames = (source: Partial<BookSource>) => book(source).texts.map((text) => text.name);

test("each Contents line starts a Chapter, across files; a file with no line belongs to the one before", () => {
	const result = book({
		sections: [[heading("I. ONE"), words(100)], [heading("II. TWO"), words(100)], [words(80)]],
		lines: [line("I. ONE", 0), line("II. TWO", 1)],
	});
	assert.deepEqual(
		result.texts.map((text) => [text.name, text.words]),
		[
			["I. ONE", 100],
			["II. TWO", 180],
		],
	);
	assert.deepEqual(result.lineChapter, [0, 1]);
});

test("a line with an #id starts the Chapter at that block inside a file (Alice: one file, many Chapters)", () => {
	const result = book({
		sections: [[words(60), heading("Chapter I.\nDown the Rabbit-Hole", ["c1"], 1), words(100), heading("Chapter II. The Pool", ["c2"], 1), words(100)]],
		lines: [line("Chapter I. Down the Rabbit-Hole", 0, "c1"), line("Chapter II. The Pool", 0, "c2")],
	});
	// The text before the first line is a Chapter named after the book; each heading is hidden once.
	assert.deepEqual(
		result.texts.map((text) => [text.name, text.words, text.blocks.length]),
		[
			["The Book", 60, 1],
			["Chapter I. Down the Rabbit-Hole", 100, 1],
			["Chapter II. The Pool", 100, 1],
		],
	);
});

test("every level counts; pieces under 50 Words join the next, with joined names (Narnia)", () => {
	// A 20-Word front piece (no line), "CHAPTER I" (0 Words once its heading is hidden), "The Wrong Door".
	const result = book({
		sections: [[words(20)], [heading("CHAPTER I"), heading("The Wrong Door", ["toc1"]), words(300)]],
		lines: [line("CHAPTER I", 1), line("The Wrong Door", 1, "toc1")],
	});
	assert.deepEqual(
		result.texts.map((text) => [text.name, text.words]),
		[["CHAPTER I · The Wrong Door", 320]], // the front piece joins too, but gives no name
	);
	// Both lines' repeats are hidden, each at its own place.
	assert.deepEqual(
		result.texts[0]?.blocks.map((block) => block.text.slice(0, 3)),
		["w0 ", "w0 "],
	);
	assert.deepEqual(result.chapters[0]?.lines, [0, 1]);
});

test("0 Words joins too; two lines at the same place make one Chapter", () => {
	assert.deepEqual(
		textNames({ sections: [[words(0)], [words(200)]], lines: [line("Cover", 0), line("Prologue", 1)] }),
		["Cover · Prologue"],
	);
	assert.deepEqual(textNames({ sections: [[words(200)]], lines: [line("Title", 0), line("Start", 0)] }), ["Title · Start"]);
});

test("the book's last piece joins the one before", () => {
	assert.deepEqual(
		textNames({ sections: [[words(200)], [words(10)]], lines: [line("One", 0), line("The End", 1)] }),
		["One · The End"],
	);
});

test("a Chapter over 6,500 Words is cut into equal Parts, named \"(part n)\"", () => {
	const blocks = Array.from({ length: 100 }, () => words(186)); // 18,600 Words → 3 Parts
	const result = book({ sections: [[heading("THE LURE OF THE WYRM"), ...blocks]], lines: [line("THE LURE OF THE WYRM", 0)] });
	assert.deepEqual(
		result.texts.map((text) => [text.name, text.part, text.words]),
		[
			["THE LURE OF THE WYRM (part 1)", 0, 6138],
			["THE LURE OF THE WYRM (part 2)", 1, 6324],
			["THE LURE OF THE WYRM (part 3)", 2, 6138],
		],
	);
	assert.deepEqual(result.chapters[0]?.texts, [0, 1, 2]);
	// 6,500 itself isn't cut.
	assert.equal(book({ sections: [[words(6500)]], lines: [line("Long", 0)] }).texts.length, 1);
});

test("equal cutting never ends a Part right after a heading", () => {
	const sizes = [
		{ words: 100, isHeading: false },
		{ words: 2, isHeading: true },
		{ words: 100, isHeading: false },
	];
	assert.deepEqual(equalCuts(sizes, 2), [0, 1]); // the heading goes with the text under it
	assert.deepEqual(equalCuts([{ words: 10, isHeading: false }], 3), [0]);
});

test("Part 2 and the text before the first line hide nothing", () => {
	const result = book({
		sections: [[heading("The Book"), words(100)], [heading("ONE"), ...Array.from({ length: 2 }, () => words(4000)), heading("ONE"), words(10)]],
		lines: [line("ONE", 1)],
	});
	assert.equal(result.texts[0]?.blocks[0]?.text, "The Book"); // before the first line: kept
	assert.deepEqual(
		result.texts.map((text) => text.blocks[0]?.text.slice(0, 3)),
		["The", "w0 ", "w0 "], // Part 2 starts with a paragraph, and its "ONE" further down stays
	);
});

test("an EPUB with no Contents: one Chapter named after the book, or \"Part 1, Part 2\" when cut", () => {
	assert.deepEqual(textNames({ sections: [[words(300)]] }), ["The Book"]);
	assert.deepEqual(textNames({ sections: [[words(4000), words(4000)]], lines: [line("Nowhere", null)] }), ["Part 1", "Part 2"]);
	assert.equal(book({ sections: [[words(300)]] }).hasContents, false);
	// A book with nothing at all still has one empty Text.
	assert.deepEqual(book({}).texts, [{ name: "The Book", chapter: 0, part: 0, blocks: [], words: 0, blockWords: [] }]);
});

test("a line that points nowhere belongs to the Chapter of the line before", () => {
	const result = book({ sections: [[words(100)], [words(100)]], lines: [line("One", 0), line("Lost", null), line("Two", 1)] });
	assert.deepEqual(result.lineChapter, [0, 0, 1]);
});

test("\"the same\": only letters and digits count", () => {
	assert.equal(sameWords("I.\nTHE RIVER BANK", "I. THE RIVER BANK"), true);
	assert.equal(sameWords("Chapter I. Down the Rabbit-Hole", "chapter i down the rabbit hole"), true);
	assert.equal(sameWords("The Color of Magic", "Prologue"), false);
	assert.equal(sameWords("...", "..."), false);
});

test("a .txt with headings: the headings are its Chapters, shown once", () => {
	const text = "Some front matter here.\n\nCHAPTER I\n\n" + words(80).text + "\n\nCHAPTER II\n\n" + words(90).text;
	const txt = makeTxtBook(text, { title: "Story", language: "en", partLabel: (n, first) => `Part ${n}: ${first}` });
	const { source, labels } = txtBookSource(txt, names.bookPart);
	const result = makeReaderBook(source, countWords, names);
	assert.deepEqual(labels, ["CHAPTER I", "CHAPTER II"]);
	assert.deepEqual(
		result.texts.map((one) => [one.name, one.words]),
		[
			["CHAPTER I", 84], // the 4-Word front piece joined it (no line, so no name)
			["CHAPTER II", 90],
		],
	);
});

test("a .txt with no headings: Plain view's sections, named \"Part 1, Part 2\"", () => {
	const paragraph = words(1500).text; // about 9,000 characters each
	const txt = makeTxtBook([paragraph, paragraph, paragraph, "The end."].join("\n\n"), {
		title: "Story",
		language: "en",
		partLabel: (n, first) => `Part ${n}: ${first.slice(0, 5)}`,
	});
	const { source, labels } = txtBookSource(txt, names.bookPart);
	assert.deepEqual(labels, ["Part 1: w0 w1", "Part 2: w0 w1"]);
	assert.deepEqual(
		makeReaderBook(source, countWords, names).texts.map((one) => [one.name, one.words]),
		[
			["Part 1", 3000],
			["Part 2", 1502],
		],
	);
});
