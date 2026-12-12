// Automatic tests for sync-place.ts: where "Sync reading progress" puts Plain view (stage 3, spec §10;
// stage 4: comics, at the end),
// on made-up books. Words are counted by spaces here (the Reader uses its tokenizer).

import { test } from "node:test";
import assert from "node:assert/strict";
import { type BookLine, type BookSource, makeReaderBook } from "../src/reader/book-chapters.ts";
import type { BookBlock } from "../src/reader/book-blocks.ts";
import { chapterStarts, comicSyncPlace, lineFraction, syncTarget } from "../src/reader/sync-place.ts";
import { makeTxtBook, txtBookSource } from "../src/books/txt-book.ts";

const countWords = (text: string) => text.split(/\s+/).filter((word) => word !== "").length;
const names = { part: (name: string, number: number) => `${name} (part ${number})`, bookPart: (number: number) => `Part ${number}` };

// A paragraph of "count" Words ("w0 w1 …").
const words = (count: number, marks: string[] = []): BookBlock => ({
	kind: "paragraph",
	level: 0,
	text: Array.from({ length: count }, (_, index) => `w${index}`).join(" "),
	line: 0,
	marks,
});
const heading = (text: string, marks: string[] = []): BookBlock => ({ kind: "heading", level: 2, text, line: 0, marks });
const line = (name: string, section: number | null, fragment: string | null = null): BookLine => ({ name, section, fragment });

// Every line's href: "s<section>#<fragment>".
const hrefs = (source: BookSource) => (at: number) => {
	const found = source.lines[at];
	if (!found || found.section === null) return null;
	return `s${found.section}${found.fragment ? `#${found.fragment}` : ""}`;
};

function sync(source: BookSource, sizes: number[], textIndex: number) {
	const book = makeReaderBook(source, countWords, names);
	const starts = chapterStarts(source, book, sizes, hrefs(source));
	return syncTarget(book, starts, textIndex);
}

test("a Chapter in its own file: its href, and the sizes of the files before it", () => {
	const source: BookSource = {
		title: "Wind",
		sections: [[heading("I. ONE"), words(100)], [heading("II. TWO"), words(100)], [heading("III. THREE"), words(100)]],
		lines: [line("I. ONE", 0), line("II. TWO", 1), line("III. THREE", 2)],
	};
	assert.deepEqual(sync(source, [100, 300, 600], 1), { name: "II. TWO", start: { href: "s1", fraction: 0.1 } });
	assert.deepEqual(sync(source, [100, 300, 600], 2), { name: "III. THREE", start: { href: "s2", fraction: 0.4 } });
});

test("Chapters by #id in one file (Alice): the href has the id; the fraction counts the text before it", () => {
	const source: BookSource = {
		title: "Alice",
		sections: [[words(100, ["c1"]), words(100, ["c2"]), words(200, ["c3"])]],
		lines: [line("Chapter I", 0, "c1"), line("Chapter II", 0, "c2"), line("Chapter III", 0, "c3")],
	};
	const third = sync(source, [1000], 2);
	assert.equal(third?.name, "Chapter III");
	assert.equal(third?.start.href, "s0#c3");
	// Two blocks of 100 Words come before Chapter III, one of 200 after: about 47% of the characters.
	assert.ok(Math.abs((third?.start.fraction ?? 0) - 0.467) < 0.01, String(third?.start.fraction));
	assert.equal(sync(source, [1000], 0)?.start.fraction, 0);
});

test("a joined Chapter (Narnia's \"CHAPTER I · The Wrong Door\"): its first Contents line", () => {
	const source: BookSource = {
		title: "Narnia",
		sections: [[words(100)], [heading("CHAPTER I", ["a"]), heading("The Wrong Door", ["b"]), words(200)], [words(100, ["c"])]],
		lines: [line("Title", 0), line("CHAPTER I", 1, "a"), line("The Wrong Door", 1, "b"), line("CHAPTER II", 2, "c")],
	};
	const result = sync(source, [100, 200, 100], 1);
	assert.equal(result?.name, "CHAPTER I · The Wrong Door");
	assert.equal(result?.start.href, "s1#a");
	assert.equal(result?.start.fraction, 0.25);
});

test("a file with no Contents line belongs to the Chapter before: Sync goes to that Chapter's start", () => {
	const source: BookSource = {
		title: "Book",
		sections: [[heading("ONE"), words(100)], [words(100)], [heading("TWO"), words(100)]],
		lines: [line("ONE", 0), line("TWO", 2)],
	};
	// Text 0 is "ONE" with the file after it.
	assert.deepEqual(sync(source, [10, 10, 10], 0)?.start, { href: "s0", fraction: 0 });
});

test("Part 3 of a cut Chapter: the Chapter's start, not the Part's", () => {
	const source: BookSource = {
		title: "Colour of Magic",
		sections: [[words(100)], [heading("THE LURE OF THE WYRM"), ...Array.from({ length: 20 }, () => words(1000))]],
		lines: [line("Front", 0), line("THE LURE OF THE WYRM", 1)],
	};
	const book = makeReaderBook(source, countWords, names);
	const last = book.texts.length - 1;
	assert.equal(book.texts[last]?.name, "THE LURE OF THE WYRM (part 4)");
	const starts = chapterStarts(source, book, [100, 900], hrefs(source));
	assert.deepEqual(syncTarget(book, starts, last), { name: "THE LURE OF THE WYRM", start: { href: "s1", fraction: 0.1 } });
});

test("the text before the first Contents line: the book's very start (no href)", () => {
	const source: BookSource = {
		title: "Book",
		sections: [[words(100)], [heading("ONE"), words(100)]],
		lines: [line("ONE", 1)],
	};
	assert.deepEqual(sync(source, [50, 50], 0), { name: "Book", start: { href: null, fraction: 0 } });
});

test("a book with no Contents: the Part's start, by the Reader's fraction", () => {
	const source: BookSource = { title: "Book", sections: [Array.from({ length: 30 }, () => words(1000))], lines: [] };
	const book = makeReaderBook(source, countWords, names);
	const starts = chapterStarts(source, book, [1000], hrefs(source));
	assert.deepEqual(syncTarget(book, starts, 0), { name: "Part 1", start: { href: null, fraction: 0 } });
	const second = syncTarget(book, starts, 1);
	assert.equal(second?.name, "Part 2");
	assert.equal(second?.start.href, null);
	assert.equal(second?.start.fraction, 0.2); // 30,000 Words in 5 equal Parts
});

test("a section Plain view doesn't count (size 0) adds nothing to the fraction", () => {
	const source: BookSource = {
		title: "Book",
		sections: [[words(100)], [words(100)], [words(100)]],
		lines: [line("A", 0), line("B", 1), line("C", 2)],
	};
	assert.equal(lineFraction(source, [100, 0, 100], 2), 0.5);
	assert.equal(lineFraction(source, [0, 0, 0], 2), 0);
});

test("a .txt with headings and one without: the Plain view section's id", () => {
	const part = (number: number, first: string) => `Part ${number}: ${first}`;
	const filler = (count: number) => Array.from({ length: count }, (_, index) => `Word${index} goes here.`).join(" ");
	const withHeadings = makeTxtBook(`CHAPTER I\n\n${filler(80)}\n\nCHAPTER II\n\n${filler(80)}\n`, {
		title: "Story",
		language: "en",
		partLabel: part,
	});
	const { source } = txtBookSource(withHeadings, (number) => `Part ${number}`);
	const book = makeReaderBook(source, countWords, names);
	const sizes = withHeadings.sections.map((section) => section.size);
	const ids = (at: number) => {
		const section = source.lines[at]?.section;
		return section === null || section === undefined ? null : (withHeadings.sections[section]?.id ?? null);
	};
	const starts = chapterStarts(source, book, sizes, ids);
	const second = syncTarget(book, starts, 1);
	assert.equal(second?.start.href, withHeadings.sections[1]?.id);
	assert.ok((second?.start.fraction ?? 0) > 0.4 && (second?.start.fraction ?? 0) < 0.6);

	// No headings: cut by size into Plain view's parts; each part is a "Part n" Chapter.
	const plain = makeTxtBook(Array.from({ length: 6 }, () => filler(400)).join("\n\n"), { title: "Plain", language: "en", partLabel: part });
	assert.ok(plain.sections.length >= 2);
	const plainSource = txtBookSource(plain, (number) => `Part ${number}`).source;
	const plainBook = makeReaderBook(plainSource, countWords, names);
	const plainIds = (at: number) => {
		const section = plainSource.lines[at]?.section;
		return section === null || section === undefined ? null : (plain.sections[section]?.id ?? null);
	};
	const plainStarts = chapterStarts(plainSource, plainBook, plain.sections.map((section) => section.size), plainIds);
	assert.deepEqual(syncTarget(plainBook, plainStarts, 1)?.start.href, plain.sections[1]?.id);
	assert.equal(syncTarget(plainBook, plainStarts, 1)?.name, "Part 2");
});

// --- Stage 4 (spec §11.2): Sync in a comic ---

const pictures = ["0001.jpg", "0002.jpg", "0003.jpg", "0004.jpg", "0005.jpg", "0006.jpg", "0007.jpg"];

test("a comic: Plain view gets the Reader's page, its picture and page / pages", () => {
	assert.deepEqual(comicSyncPlace(pictures, 1), { page: 2, image: "0002.jpg", fraction: 0.285714, pages: 7, atEnd: false });
	assert.deepEqual(comicSyncPlace(pictures, 0), { page: 1, image: "0001.jpg", fraction: 0.142857, pages: 7, atEnd: false });
});

test("a comic's last page: fraction 1 and atEnd", () => {
	assert.deepEqual(comicSyncPlace(pictures, 6), { page: 7, image: "0007.jpg", fraction: 1, pages: 7, atEnd: true });
	assert.deepEqual(comicSyncPlace(["only.png"], 0), { page: 1, image: "only.png", fraction: 1, pages: 1, atEnd: true });
});

test("a comic: no such page gives null", () => {
	assert.equal(comicSyncPlace(pictures, 7), null);
	assert.equal(comicSyncPlace(pictures, -1), null);
	assert.equal(comicSyncPlace([], 0), null);
});
