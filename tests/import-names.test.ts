// Automatic tests for import-names.ts: the name a copied-in book gets (stage 2b spec §7.3, §7.4).

import { test } from "node:test";
import assert from "node:assert/strict";
import { bookFileName, fileSize, importPlan } from "../src/shelf/import-names.ts";

test("only EPUB, CBZ, .txt and (stage 4.7) PDF can be copied in; the ending becomes small letters", () => {
	assert.equal(bookFileName("Emma.epub"), "Emma.epub");
	assert.equal(bookFileName("Batman 01.CBZ"), "Batman 01.cbz");
	assert.equal(bookFileName("notes.v2.Txt"), "notes.v2.txt");
	assert.equal(bookFileName("Paper.PDF"), "Paper.pdf");
	assert.equal(bookFileName("Notes.mobi"), null);
	assert.equal(bookFileName("Notes.md"), null);
	assert.equal(bookFileName("epub"), null);
	assert.equal(bookFileName(".epub"), null);
});

test("a name not in the folder is copied as it is", () => {
	assert.deepEqual(importPlan("Emma.epub", 100, []), { kind: "copy", name: "Emma.epub" });
	assert.deepEqual(importPlan("Emma.epub", 100, [{ name: "Persuasion.epub", size: 100 }]), {
		kind: "copy",
		name: "Emma.epub",
	});
});

test("same name and same size: the same book, nothing copied", () => {
	assert.deepEqual(importPlan("Emma.epub", 100, [{ name: "Emma.epub", size: 100 }]), { kind: "same", name: "Emma.epub" });
});

test("same name, another size: (2), then (3)", () => {
	assert.deepEqual(importPlan("Emma.epub", 200, [{ name: "Emma.epub", size: 100 }]), {
		kind: "copy",
		name: "Emma (2).epub",
	});
	assert.deepEqual(
		importPlan("Emma.epub", 300, [
			{ name: "Emma.epub", size: 100 },
			{ name: "Emma (2).epub", size: 200 },
		]),
		{ kind: "copy", name: "Emma (3).epub" },
	);
});

test("the book already copied in as (2) is found again", () => {
	assert.deepEqual(
		importPlan("Emma.epub", 200, [
			{ name: "Emma.epub", size: 100 },
			{ name: "Emma (2).epub", size: 200 },
		]),
		{ kind: "same", name: "Emma (2).epub" },
	);
});

test("capitals don't count (Windows sees one file)", () => {
	assert.deepEqual(importPlan("emma.epub", 100, [{ name: "Emma.epub", size: 100 }]), { kind: "same", name: "Emma.epub" });
	assert.deepEqual(importPlan("emma.epub", 5, [{ name: "EMMA.epub", size: 100 }]), { kind: "copy", name: "emma (2).epub" });
});

test("a book and a comic with the same name don't clash", () => {
	assert.deepEqual(importPlan("Emma.cbz", 100, [{ name: "Emma.epub", size: 100 }]), { kind: "copy", name: "Emma.cbz" });
});

// Stage 11.5 step 4 (spec §6): the sizes in the Import list.
test("file sizes: KB as a whole number under 1 MB, MB and GB with one decimal", () => {
	assert.equal(fileSize(0), "0 KB");
	assert.equal(fileSize(300), "1 KB");
	assert.equal(fileSize(884 * 1024 + 100), "884 KB");
	assert.equal(fileSize(1023 * 1024), "1023 KB");
	assert.equal(fileSize(1024 * 1024 - 10), "1.0 MB"); // would round to 1024 KB
	assert.equal(fileSize(4 * 1024 * 1024), "4.0 MB");
	assert.equal(fileSize(52.37 * 1024 * 1024), "52.4 MB");
	assert.equal(fileSize(1024 * 1024 * 1024 - 1000), "1.0 GB"); // would show 1024.0 MB
	assert.equal(fileSize(1.23 * 1024 * 1024 * 1024), "1.2 GB");
});
