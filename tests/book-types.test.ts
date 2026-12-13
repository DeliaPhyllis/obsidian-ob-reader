// Automatic tests for book-types.ts: the one list of book file types (stage 3.5, spec §5).
// The lists made from it must be exactly the ones written by hand before stage 3.5, plus PDF (stage 4.7),
// which is on the Shelf but never in Plain view's or the view used last's lists (the PDF warning).

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	BOOK_ENDINGS,
	BOOK_TYPE_NAMES,
	COVER_ENDINGS,
	OBSIDIAN_ENDINGS,
	PLAIN_ENDINGS,
	READER_ENDINGS,
	bookTypeName,
} from "../src/books/book-types.ts";
import { BOOK_FILE_EXTENSIONS, READER_BOOK_EXTENSIONS, isBookPath } from "../src/records/last-view.ts";
import { FILE_TYPES } from "../src/shelf/shelf-list.ts";
import { bookFileName } from "../src/shelf/import-names.ts";
import { TEXTS } from "../src/texts.ts";

test("every book ending, in the Shelf's order (stage 4.7: PDF last)", () => {
	assert.deepEqual(BOOK_ENDINGS, ["epub", "cbz", "txt", "pdf"]);
	assert.deepEqual(BOOK_FILE_EXTENSIONS, ["epub", "cbz", "txt", "pdf"]);
	assert.deepEqual(FILE_TYPES, ["epub", "cbz", "txt", "pdf"]);
});

test("stage 4.7: Plain view never gets PDF (the PDF warning); Obsidian's own view opens it", () => {
	// PLAIN_VIEW_EXTENSIONS (registerExtensions) is PLAIN_ENDINGS: one bad ending there would stop them all.
	assert.deepEqual(PLAIN_ENDINGS, ["epub", "cbz", "txt"]);
	assert.deepEqual(OBSIDIAN_ENDINGS, ["pdf"]);
	assert.equal(isBookPath("Books/Paper.pdf"), false); // the view used last leaves it alone
	assert.equal(isBookPath("Books/Emma.epub"), true);
});

test("EPUB, CBZ and (stage 4.7) PDF have a Cover", () => {
	assert.deepEqual(COVER_ENDINGS, ["epub", "cbz", "pdf"]);
});

test("the Reader shows .txt, EPUB and (since stage 4) comics", () => {
	// Before 3.5 it was written ["txt", "epub"]; only "is it in the list" is ever asked.
	assert.deepEqual([...READER_BOOK_EXTENSIONS].sort(), ["cbz", "epub", "txt"]);
	assert.deepEqual(READER_ENDINGS, READER_BOOK_EXTENSIONS);
	assert.ok(!READER_ENDINGS.includes("pdf")); // PDF in the Reader is roadmap stage 10
});

test("names on screen", () => {
	assert.deepEqual(BOOK_TYPE_NAMES, ["EPUB", "CBZ", ".txt", "PDF"]);
	assert.equal(bookTypeName("epub"), "EPUB");
	assert.equal(bookTypeName("txt"), ".txt");
	assert.equal(bookTypeName("pdf"), "PDF");
	assert.equal(bookTypeName("mobi"), "mobi");
	assert.equal(TEXTS.bookType("pdf"), "PDF"); // the label in the cover's corner
});

test("copying in still knows the same endings", () => {
	assert.equal(bookFileName("Emma.EPUB"), "Emma.epub");
	assert.equal(bookFileName("Manga.cbz"), "Manga.cbz");
	assert.equal(bookFileName("Story.txt"), "Story.txt");
	assert.equal(bookFileName("Paper.pdf"), "Paper.pdf");
	assert.equal(bookFileName("Notes.mobi"), null);
});

test("the messages that name the types (stage 4.7: PDF too)", () => {
	assert.equal(TEXTS.notABookFile(BOOK_TYPE_NAMES, "a.mobi"), "Only EPUB, CBZ, .txt and PDF files can be added: a.mobi");
	assert.equal(TEXTS.importNoFiles(BOOK_TYPE_NAMES), "There are no EPUB, CBZ, .txt or PDF files in this vault yet.");
	assert.equal(
		TEXTS.shelfEmptyTip(BOOK_TYPE_NAMES),
		"Tip: Import adds EPUB, CBZ, .txt and PDF books from your vault or your computer.",
	);
	// a list of one or two (the general rule)
	assert.equal(TEXTS.importNoFiles(["EPUB"]), "There are no EPUB files in this vault yet.");
	assert.equal(TEXTS.importNoFiles(["EPUB", "CBZ"]), "There are no EPUB or CBZ files in this vault yet.");
});
