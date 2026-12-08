// Automatic tests for book-types.ts: the one list of book file types (stage 3.5, spec §5).
// The lists made from it must be exactly the ones written by hand before stage 3.5.

import { test } from "node:test";
import assert from "node:assert/strict";
import { BOOK_ENDINGS, BOOK_TYPE_NAMES, COVER_ENDINGS, READER_ENDINGS, bookTypeName } from "../src/records/book-types.ts";
import { BOOK_FILE_EXTENSIONS, READER_BOOK_EXTENSIONS } from "../src/records/last-view.ts";
import { FILE_TYPES } from "../src/records/shelf-list.ts";
import { bookFileName } from "../src/records/import-names.ts";
import { TEXTS } from "../src/texts.ts";

test("every book ending, in the Shelf's order, as before", () => {
	assert.deepEqual(BOOK_ENDINGS, ["epub", "cbz", "txt"]);
	assert.deepEqual(BOOK_FILE_EXTENSIONS, ["epub", "cbz", "txt"]); // also PLAIN_VIEW_EXTENSIONS
	assert.deepEqual(FILE_TYPES, ["epub", "cbz", "txt"]);
});

test("only EPUB and CBZ have a Cover", () => {
	assert.deepEqual(COVER_ENDINGS, ["epub", "cbz"]);
});

test("the Reader shows .txt, EPUB and (since stage 4) comics", () => {
	// Before 3.5 it was written ["txt", "epub"]; only "is it in the list" is ever asked.
	assert.deepEqual([...READER_BOOK_EXTENSIONS].sort(), ["cbz", "epub", "txt"]);
	assert.deepEqual(READER_ENDINGS, READER_BOOK_EXTENSIONS);
});

test("names on screen", () => {
	assert.deepEqual(BOOK_TYPE_NAMES, ["EPUB", "CBZ", ".txt"]);
	assert.equal(bookTypeName("epub"), "EPUB");
	assert.equal(bookTypeName("txt"), ".txt");
	assert.equal(bookTypeName("pdf"), "pdf");
});

test("copying in still knows the same endings", () => {
	assert.equal(bookFileName("Emma.EPUB"), "Emma.epub");
	assert.equal(bookFileName("Manga.cbz"), "Manga.cbz");
	assert.equal(bookFileName("Story.txt"), "Story.txt");
	assert.equal(bookFileName("Notes.pdf"), null);
});

test("the messages that name the types read as before", () => {
	assert.equal(TEXTS.notABookFile(BOOK_TYPE_NAMES, "a.pdf"), "Only EPUB, CBZ and .txt files can be added: a.pdf");
	assert.equal(TEXTS.importNoFiles(BOOK_TYPE_NAMES), "There are no EPUB, CBZ or .txt files in this vault yet.");
	assert.equal(
		TEXTS.shelfEmptyTip(BOOK_TYPE_NAMES),
		"Tip: Import adds EPUB, CBZ and .txt books from your vault or your computer.",
	);
	// a list of one or two (the general rule)
	assert.equal(TEXTS.importNoFiles(["EPUB"]), "There are no EPUB files in this vault yet.");
	assert.equal(TEXTS.importNoFiles(["EPUB", "CBZ"]), "There are no EPUB or CBZ files in this vault yet.");
});
