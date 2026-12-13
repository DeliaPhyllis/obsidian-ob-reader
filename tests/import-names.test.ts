// Automatic tests for import-names.ts: the name a copied-in book gets (stage 2b spec §7.3, §7.4).

import { test } from "node:test";
import assert from "node:assert/strict";
import { bookFileName, importPlan } from "../src/shelf/import-names.ts";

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
