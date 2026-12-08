// Automatic tests for reader-bookmark.ts: the Reader's Bookmark in a book (stage 3, spec §8),
// and how Files.json keeps it next to a note's number (file-records.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	type TextSize,
	bookFraction,
	comicPageToOpen,
	isComicBookmark,
	isReaderBookmark,
	makeBookmark,
	makeComicBookmark,
	placeAtFraction,
	placeToOpen,
	readerBookmarkKind,
	readerRule,
} from "../src/records/reader-bookmark.ts";
import { readFilesJson, readerPlace, setReaderBookmark } from "../src/records/file-records.ts";

// A made-up book: Chapter 0 (one Text, 2 blocks), Chapter 1 cut into 2 Parts, Chapter 2.
// 400 Words in all, 100 in each Text.
const TEXTS: TextSize[] = [
	{ chapter: 0, part: 0, blockWords: [50, 50] },
	{ chapter: 1, part: 0, blockWords: [0, 100] }, // block 0: a heading with no Words (a picture's place)
	{ chapter: 1, part: 1, blockWords: [25, 25, 25, 25] },
	{ chapter: 2, part: 0, blockWords: [100] },
];
const STAMPS = { rule: "r1", size: 1000, changed: 5 };

test("the fraction counts the Words before the block, in the whole book", () => {
	assert.equal(bookFraction(TEXTS, { text: 0, block: 0 }), 0);
	assert.equal(bookFraction(TEXTS, { text: 0, block: 1 }), 50 / 400);
	assert.equal(bookFraction(TEXTS, { text: 2, block: 2 }), 250 / 400);
	assert.equal(bookFraction(TEXTS, { text: 3, block: 0 }), 300 / 400);
	assert.equal(bookFraction([], { text: 0, block: 0 }), 0);
});

test("the place at a fraction is the block that many Words in; a block with no Words is skipped", () => {
	assert.deepEqual(placeAtFraction(TEXTS, 0), { text: 0, block: 0 });
	assert.deepEqual(placeAtFraction(TEXTS, 0.25), { text: 1, block: 1 });
	assert.deepEqual(placeAtFraction(TEXTS, 0.6), { text: 2, block: 1 });
	assert.deepEqual(placeAtFraction(TEXTS, 1), { text: 3, block: 0 });
	assert.deepEqual(placeAtFraction(TEXTS, 7), { text: 3, block: 0 });
});

test("every place goes there and back: the fraction leads to the same block", () => {
	TEXTS.forEach((text, index) =>
		text.blockWords.forEach((words, block) => {
			if (words === 0) return;
			const bookmark = makeBookmark(TEXTS, { text: index, block }, STAMPS, false);
			assert.deepEqual(placeAtFraction(TEXTS, bookmark.fraction), { text: index, block });
		}),
	);
});

test("a Bookmark names the Chapter, Part, block, fraction and stamps; atEnd only on the last Page", () => {
	assert.deepEqual(makeBookmark(TEXTS, { text: 2, block: 2 }, STAMPS, false), {
		chapter: 1,
		part: 1,
		block: 2,
		fraction: 0.625,
		rule: "r1",
		size: 1000,
		changed: 5,
	});
	assert.equal(makeBookmark(TEXTS, { text: 3, block: 0 }, STAMPS, true).atEnd, true);
});

test("opening: stamps match → the exact place", () => {
	const saved = makeBookmark(TEXTS, { text: 2, block: 3 }, STAMPS, false);
	assert.deepEqual(placeToOpen(saved, TEXTS, STAMPS), { text: 2, block: 3 });
});

test("opening: a stamp changed (the file, or the rules) → the place at the fraction", () => {
	const saved = { ...makeBookmark(TEXTS, { text: 2, block: 3 }, STAMPS, false), block: 0, part: 0 };
	// The exact place would be Chapter 1 Part 0; the fraction (0.6875) says Chapter 1 Part 1 block 3.
	assert.deepEqual(placeToOpen(saved, TEXTS, { ...STAMPS, size: 999 }), { text: 2, block: 3 });
	assert.deepEqual(placeToOpen(saved, TEXTS, { ...STAMPS, changed: 6 }), { text: 2, block: 3 });
	assert.deepEqual(placeToOpen(saved, TEXTS, { ...STAMPS, rule: "r2" }), { text: 2, block: 3 });
});

test("opening: the exact place isn't there any more → the fraction", () => {
	const gone = { ...makeBookmark(TEXTS, { text: 3, block: 0 }, STAMPS, false), chapter: 9 };
	assert.deepEqual(placeToOpen(gone, TEXTS, STAMPS), { text: 3, block: 0 });
	const noBlock = { ...makeBookmark(TEXTS, { text: 0, block: 1 }, STAMPS, false), block: 30 };
	assert.deepEqual(placeToOpen(noBlock, TEXTS, STAMPS), { text: 0, block: 1 });
});

test("opening: nothing saved, or an old .txt number → the start", () => {
	assert.deepEqual(placeToOpen(undefined, TEXTS, STAMPS), { text: 0, block: 0 });
	assert.deepEqual(placeToOpen(42, TEXTS, STAMPS), { text: 0, block: 0 });
	assert.deepEqual(placeToOpen({ chapter: 1 }, TEXTS, STAMPS), { text: 0, block: 0 });
});

test("the rule stamp: r1 for an EPUB, r1 + the heading stamp for a .txt", () => {
	assert.equal(readerRule(), "r1");
	assert.equal(readerRule("en-1"), "r1 en-1");
});

test("Files.json keeps a book's Bookmark and a note's number; anything else is dropped", () => {
	const bookmark = makeBookmark(TEXTS, { text: 1, block: 1 }, STAMPS, false);
	const read = readFilesJson(
		JSON.stringify({
			files: {
				"Books/Wind.epub": { reader: bookmark },
				"Note.md": { reader: 11 },
				"Bad.epub": { reader: { chapter: 1, block: 2 } },
			},
		}),
	);
	assert.ok("records" in read);
	assert.deepEqual(read.records["Books/Wind.epub"]?.reader, bookmark);
	assert.equal(read.records["Note.md"]?.reader, 11);
	assert.equal(read.records["Bad.epub"]?.reader, undefined);
	// A note's number is read as before; a book's group gives 0 there (it isn't a block number).
	assert.equal(readerPlace(read.records, "Note.md"), 11);
	assert.equal(readerPlace(read.records, "Books/Wind.epub"), 0);
	assert.equal(isReaderBookmark(bookmark), true);
	assert.equal(isReaderBookmark(11), false);
});

test("saving a book's Bookmark replaces an old number; the same Bookmark twice changes nothing", () => {
	const records = { "Old.txt": { reader: 3, language: "en" } };
	const bookmark = makeBookmark(TEXTS, { text: 0, block: 0 }, STAMPS, false);
	assert.equal(setReaderBookmark(records, "Old.txt", bookmark), true);
	assert.deepEqual(records["Old.txt"], { reader: bookmark, language: "en" });
	assert.equal(setReaderBookmark(records, "Old.txt", { ...bookmark }), false);
});

// --- Stage 4 (spec §11.1): the Reader's comic Bookmark ---

const PAGES = ["0001.jpg", "0002.jpg", "0003.jpg", "0004.jpg"];

test("a comic Bookmark: page from 1, its picture, page / pages", () => {
	assert.deepEqual(makeComicBookmark(PAGES, 0), { page: 1, image: "0001.jpg", fraction: 0.25 });
	assert.deepEqual(makeComicBookmark(PAGES, 3), { page: 4, image: "0004.jpg", fraction: 1 });
	assert.deepEqual(makeComicBookmark(["a.jpg", "b.jpg", "c.jpg"], 0), { page: 1, image: "a.jpg", fraction: 0.333333 });
});

test("a comic opens at its picture by name, else by number, else page 1", () => {
	assert.equal(comicPageToOpen({ page: 3, image: "0003.jpg", fraction: 0.75 }, PAGES), 2);
	// A page was added at the start: the same picture is now page 4.
	assert.equal(comicPageToOpen({ page: 3, image: "0003.jpg", fraction: 0.75 }, ["0000.jpg", ...PAGES]), 3);
	// The picture is gone: its number, if the comic still has it.
	assert.equal(comicPageToOpen({ page: 2, image: "gone.jpg", fraction: 0.5 }, PAGES), 1);
	assert.equal(comicPageToOpen({ page: 9, image: "gone.jpg", fraction: 1 }, PAGES), 0);
	// No Bookmark, a note's number, a book's group: page 1.
	assert.equal(comicPageToOpen(undefined, PAGES), 0);
	assert.equal(comicPageToOpen(5, PAGES), 0);
	assert.equal(comicPageToOpen(makeBookmark(TEXTS, { text: 1, block: 1 }, STAMPS, false), PAGES), 0);
});

test("the tagged union: a note's number, a book's group or a comic's group", () => {
	assert.equal(readerBookmarkKind(12), "note");
	assert.equal(readerBookmarkKind(makeBookmark(TEXTS, { text: 1, block: 1 }, STAMPS, false)), "book");
	assert.equal(readerBookmarkKind({ page: 9, image: "0009.jpg", fraction: 0.375 }), "comic");
	assert.equal(readerBookmarkKind({ page: 0, image: "0009.jpg", fraction: 0.375 }), null);
	assert.equal(readerBookmarkKind({ page: 2, fraction: 0.5 }), null);
	assert.equal(readerBookmarkKind(-1), null);
	assert.equal(readerBookmarkKind(undefined), null);
	assert.equal(isComicBookmark({ page: 2, image: "x.jpg", fraction: 1.5 }), false);
});

test("Files.json keeps a comic's Reader Bookmark, and a note's and a book's as before", () => {
	const json = JSON.stringify({
		files: {
			"Comics/Batman.cbz": { reader: { page: 9, image: "0009.jpg", fraction: 0.375 }, lastView: "reader" },
			"Broken.cbz": { reader: { page: "9", image: "0009.jpg", fraction: 0.375 } },
			"Note.md": { reader: 11 },
		},
	});
	const read = readFilesJson(json);
	assert.ok("records" in read);
	assert.deepEqual(read.records["Comics/Batman.cbz"]?.reader, { page: 9, image: "0009.jpg", fraction: 0.375 });
	assert.equal(read.records["Broken.cbz"]?.reader, undefined);
	assert.equal(readerPlace(read.records, "Note.md"), 11);
	assert.equal(readerPlace(read.records, "Comics/Batman.cbz"), 0); // a block number means nothing in a comic
	assert.equal(setReaderBookmark(read.records, "Comics/Batman.cbz", makeComicBookmark(PAGES, 1)), true);
	assert.deepEqual(read.records["Comics/Batman.cbz"]?.reader, { page: 2, image: "0002.jpg", fraction: 0.5 });
	assert.equal(setReaderBookmark(read.records, "Comics/Batman.cbz", makeComicBookmark(PAGES, 1)), false);
});
