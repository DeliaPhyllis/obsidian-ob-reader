// Automatic tests for last-view.ts: which view a book file opens in (stage 3, spec §9).

import { test } from "node:test";
import assert from "node:assert/strict";
import { extensionOf, isBookPath, setLastView, viewToOpen } from "../src/records/last-view.ts";
import { type FileRecords, filesJsonText, readFilesJson } from "../src/records/file-records.ts";

test("nothing saved = Plain view", () => {
	assert.equal(viewToOpen(undefined, "Books/Story.txt"), "plain");
	assert.equal(viewToOpen({ language: "en" }, "Books/Story.txt"), "plain");
});

test("an English .txt switched to the Reader opens in the Reader", () => {
	assert.equal(viewToOpen({ language: "en", lastView: "reader" }, "Books/Story.txt"), "reader");
	assert.equal(viewToOpen({ language: " en ", lastView: "reader" }, "Books/Story.TXT"), "reader");
});

test("books the Reader can't show always open in Plain view", () => {
	// a language the Reader doesn't read (changed later), or never asked
	assert.equal(viewToOpen({ language: "fr", lastView: "reader" }, "Books/Histoire.txt"), "plain");
	assert.equal(viewToOpen({ lastView: "reader" }, "Books/Story.txt"), "plain");
	// a comic that isn't English
	assert.equal(viewToOpen({ language: "ja", lastView: "reader" }, "Comics/Manga.cbz"), "plain");
	// an English comic opens in the Reader since stage 4 step 3
	assert.equal(viewToOpen({ language: "en", lastView: "reader" }, "Comics/Spider-Man 001.cbz"), "reader");
	// an English EPUB opens in the Reader since stage 3 step 2
	assert.equal(viewToOpen({ language: "en", lastView: "reader" }, "Books/Alice.epub"), "reader");
	// German books and comics open in the Reader since stage 11 step 4
	assert.equal(viewToOpen({ language: "de", lastView: "reader" }, "Books/Geschichte.txt"), "reader");
	assert.equal(viewToOpen({ language: "de", lastView: "reader" }, "Books/Die Verwandlung.epub"), "reader");
	assert.equal(viewToOpen({ language: "de", lastView: "reader" }, "Comics/Asterix.cbz"), "reader");
	// Danish too since stage 11.1 step 2
	assert.equal(viewToOpen({ language: "da", lastView: "reader" }, "Books/Tine.epub"), "reader");
	assert.equal(viewToOpen({ language: "da", lastView: "reader" }, "Books/Pelle Erobreren.txt"), "reader");
});

test("🎓 saves the Reader, ✕ takes the value away", () => {
	const records: FileRecords = { "Books/Story.txt": { language: "en" } };
	assert.equal(setLastView(records, "Books/Story.txt", "reader"), true);
	assert.deepEqual(records["Books/Story.txt"], { language: "en", lastView: "reader" });
	assert.equal(setLastView(records, "Books/Story.txt", "reader"), false); // nothing changed
	assert.equal(setLastView(records, "Books/Story.txt", "plain"), true);
	assert.deepEqual(records["Books/Story.txt"], { language: "en" });
	assert.equal(setLastView(records, "Books/Story.txt", "plain"), false);
	// Plain view on a file with no record makes none
	assert.equal(setLastView(records, "Books/Other.txt", "plain"), false);
	assert.equal(records["Books/Other.txt"], undefined);
	// the Reader on a deleted file's old record: it's back
	records["Books/Gone.txt"] = { deletedOn: "2026-12-01" };
	assert.equal(setLastView(records, "Books/Gone.txt", "reader"), true);
	assert.deepEqual(records["Books/Gone.txt"], { lastView: "reader" });
});

test("lastView is kept in Files.json; a value it can't use is left out", () => {
	const text = filesJsonText({ "Books/Story.txt": { language: "en", lastView: "reader" } });
	const read = readFilesJson(text);
	assert.ok("records" in read);
	assert.equal(read.records["Books/Story.txt"]?.lastView, "reader");
	const odd = readFilesJson('{ "files": { "Books/Story.txt": { "lastView": "plain" } } }');
	assert.ok("records" in odd);
	assert.deepEqual(odd.records["Books/Story.txt"], {});
});

test("the file's ending, and which files are book files", () => {
	assert.equal(extensionOf("Books/v1.2 notes/Story.txt"), "txt");
	assert.equal(extensionOf("Books.old/README"), "");
	assert.equal(extensionOf(".hidden"), "");
	assert.equal(isBookPath("Books/Alice.epub"), true);
	assert.equal(isBookPath("Comics/Manga.cbz"), true);
	assert.equal(isBookPath("Notes/Town.md"), false);
	// Stage 4.7: a PDF can be on the Shelf, but Obsidian's own view opens it: never the view used last.
	assert.equal(isBookPath("Papers/Paper.pdf"), false);
	assert.equal(isBookPath("Books/Paper.PDF"), false);
});
