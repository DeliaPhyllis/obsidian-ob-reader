// Automatic tests for away.ts: which book Not in this vault a file that appears is (stage 4.6,
// spec §4), and the "Find the file…" rules (spec §5).

import { test } from "node:test";
import assert from "node:assert/strict";
import type { FileRecords } from "../src/records/file-records.ts";
import { awayMatch, canPick, nameOf, sizeDiffers } from "../src/shelf/away.ts";

const TYPES = ["epub", "cbz", "txt"];

function grey(size: number | undefined, deletedOn = "2026-12-10") {
	return { shelf: { added: "2026-12-04T10:31", ...(size === undefined ? {} : { size }) }, deletedOn };
}

test("nameOf: the file name at the end of a path", () => {
	assert.equal(nameOf("Comics/Batman.cbz"), "Batman.cbz");
	assert.equal(nameOf("Batman.cbz"), "Batman.cbz");
});

test("the same name in another folder, the same size: back", () => {
	const records: FileRecords = { "Comics/Batman - Year One.cbz": grey(1000) };
	assert.equal(awayMatch(records, "Elsewhere/Batman - Year One.cbz", 1000, TYPES), "Comics/Batman - Year One.cbz");
	assert.equal(awayMatch(records, "Batman - Year One.cbz", 1000, TYPES), "Comics/Batman - Year One.cbz");
});

test("capitals don't count, the type is part of the name", () => {
	const records: FileRecords = { "Comics/Batman.cbz": grey(1000) };
	assert.equal(awayMatch(records, "x/BATMAN.CBZ", 1000, TYPES), "Comics/Batman.cbz");
	assert.equal(awayMatch(records, "x/Batman.epub", 1000, TYPES), null);
	assert.equal(awayMatch(records, "x/Batman 2.cbz", 1000, TYPES), null);
});

test("another size: not back; no size saved: the name alone", () => {
	const records: FileRecords = { "a/Sized.cbz": grey(1000), "a/Unsized.epub": grey(undefined) };
	assert.equal(awayMatch(records, "b/Sized.cbz", 999, TYPES), null);
	assert.equal(awayMatch(records, "b/Unsized.epub", 12345, TYPES), "a/Unsized.epub");
});

test("only grey books are candidates; a Shelf book file is never matched", () => {
	const records: FileRecords = {
		"a/Book.epub": { shelf: { added: "2026-12-04T10:31", size: 5 } }, // a Shelf book, here
		"a/Note.txt": { reader: 3, deletedOn: "2026-12-10" }, // deleted, never on the Shelf
		"old/Grey.epub": grey(5),
		"b/Grey.epub": { shelf: { added: "2026-12-04T10:31" } }, // the new path is a Shelf book already
	};
	assert.equal(awayMatch(records, "c/Book.epub", 5, TYPES), null);
	assert.equal(awayMatch(records, "c/Note.txt", 5, TYPES), null);
	assert.equal(awayMatch(records, "b/Grey.epub", 5, TYPES), null);
	// A file with a small record without a shelf group (opened once in Plain view) still matches.
	records["d/Grey.epub"] = { plainView: { fraction: 0.1 } as never };
	assert.equal(awayMatch(records, "d/Grey.epub", 5, TYPES), "old/Grey.epub");
});

test("not a book type: never", () => {
	const records: FileRecords = { "a/Pic.png": grey(5) };
	assert.equal(awayMatch(records, "b/Pic.png", 5, TYPES), null);
});

test("two grey books match: the one that went missing last", () => {
	const records: FileRecords = {
		"a/Same.cbz": grey(7, "2026-11-01"),
		"b/Same.cbz": grey(7, "2026-12-01"),
		"c/Same.cbz": grey(undefined, "2026-10-01"),
	};
	assert.equal(awayMatch(records, "new/Same.cbz", 7, TYPES), "b/Same.cbz");
	// The same day: the first path A → Z.
	records["0/Same.cbz"] = grey(7, "2026-12-01");
	assert.equal(awayMatch(records, "new/Same.cbz", 7, TYPES), "0/Same.cbz");
});

test("Find the file…: the size question and which files may be picked", () => {
	const records: FileRecords = { "a/Sized.cbz": grey(1000), "a/Unsized.cbz": grey(undefined), "s/Shelf.cbz": { shelf: {} } };
	assert.equal(sizeDiffers(records, "a/Sized.cbz", 1000), false);
	assert.equal(sizeDiffers(records, "a/Sized.cbz", 1001), true);
	assert.equal(sizeDiffers(records, "a/Unsized.cbz", 1), false);
	assert.equal(canPick(records, "a/Sized.cbz", "x/Renamed.CBZ"), true);
	assert.equal(canPick(records, "a/Sized.cbz", "x/Renamed.epub"), false);
	assert.equal(canPick(records, "a/Sized.cbz", "s/Shelf.cbz"), false);
	assert.equal(canPick(records, "a/Sized.cbz", "a/Unsized.cbz"), false); // another grey book's path
});
