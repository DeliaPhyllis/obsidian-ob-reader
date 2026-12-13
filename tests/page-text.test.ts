// Automatic tests for pdf/page-text.ts: the Page text file's rules (stage 4.7 spec §7.3).
// Run them with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	newPageText,
	pageTextBlocks,
	pageTextForCopy,
	pageTextJson,
	pageTextOf,
	readPageText,
	savedPageText,
	withBookPath,
	withPageText,
} from "../src/pdf/page-text.ts";

const BOOK = "14-BookFiles/Some book.pdf";

test("a new file: version 1, the PDF's path, no pages", () => {
	assert.deepEqual(newPageText(BOOK), { version: 1, book: BOOK, pages: {} });
});

test("a page read: its paragraphs; no paragraphs → empty (never sent again)", () => {
	assert.deepEqual(savedPageText("gemini-3.5-flash-lite", "2026-12-14T20:14", ["A.", "B."]), {
		readBy: "gemini-3.5-flash-lite",
		at: "2026-12-14T20:14",
		paragraphs: ["A.", "B."],
	});
	assert.deepEqual(savedPageText("m", "t", []), { readBy: "m", at: "t", empty: true });
});

test("pages are kept by their number; a page replaced; the old file isn't changed", () => {
	const empty = newPageText(BOOK);
	const one = withPageText(empty, 57, savedPageText("m", "t1", ["Old."]));
	const two = withPageText(one, 57, savedPageText("m", "t2", ["New."]));
	assert.deepEqual(Object.keys(one.pages), ["57"]);
	assert.deepEqual(pageTextOf(one, 57)?.paragraphs, ["Old."]);
	assert.deepEqual(pageTextOf(two, 57)?.paragraphs, ["New."]);
	assert.equal(pageTextOf(two, 58), null);
	assert.deepEqual(empty.pages, {});
});

test("the shape the spec shows, written and read back the same", () => {
	const text = withPageText(withPageText(newPageText(BOOK), 57, savedPageText("g", "2026-12-14T20:14", ["…", "…"])), 58, savedPageText("g", "2026-12-14T20:15", []));
	const json = pageTextJson(text);
	assert.ok(json.endsWith("\n"));
	assert.deepEqual(JSON.parse(json), {
		version: 1,
		book: BOOK,
		pages: { "57": { readBy: "g", at: "2026-12-14T20:14", paragraphs: ["…", "…"] }, "58": { readBy: "g", at: "2026-12-14T20:15", empty: true } },
	});
	assert.deepEqual(readPageText(json), text);
});

test("a file Ob Reader can't read → null (set aside, never written over)", () => {
	assert.equal(readPageText("not json"), null);
	assert.equal(readPageText("[]"), null);
	assert.equal(readPageText(JSON.stringify({ version: 2, book: BOOK, pages: {} })), null);
	assert.equal(readPageText(JSON.stringify({ version: 1, pages: {} })), null);
	assert.equal(readPageText(JSON.stringify({ version: 1, book: BOOK })), null);
});

test("a broken page inside a good file is left out (read again); so is a key that isn't a page number", () => {
	const json = JSON.stringify({
		version: 1,
		book: BOOK,
		pages: {
			"1": { readBy: "g", at: "t", paragraphs: ["Good.", 3, " "] },
			"2": { readBy: "g", at: "t" }, // neither paragraphs nor empty
			"3": { at: "t", paragraphs: ["No readBy."] },
			"4": { readBy: "g", at: "t", paragraphs: [], empty: true },
			cover: { readBy: "g", at: "t", paragraphs: ["Not a page."] },
			"0": { readBy: "g", at: "t", paragraphs: ["No page 0."] },
		},
	});
	assert.deepEqual(readPageText(json), {
		version: 1,
		book: BOOK,
		pages: { "1": { readBy: "g", at: "t", paragraphs: ["Good."] }, "4": { readBy: "g", at: "t", empty: true } },
	});
});

test("a renamed PDF: only the path inside changes", () => {
	const text = withPageText(newPageText(BOOK), 3, savedPageText("g", "t", ["A."]));
	const moved = withBookPath(text, "Books/Renamed.pdf");
	assert.equal(moved.book, "Books/Renamed.pdf");
	assert.deepEqual(moved.pages, text.pages);
	assert.equal(text.book, BOOK);
});

test("[Copy]: the paragraphs with an empty line between them; an empty page copies nothing", () => {
	assert.equal(pageTextForCopy(savedPageText("g", "t", ["One.", "Two."])), "One.\n\nTwo.");
	assert.equal(pageTextForCopy(savedPageText("g", "t", [])), "");
});

test("for stage 10: a page's paragraphs become the Reader's text blocks", () => {
	assert.deepEqual(pageTextBlocks(savedPageText("g", "t", ["One.", "Two."])), [
		{ kind: "paragraph", level: 0, text: "One.", line: 0 },
		{ kind: "paragraph", level: 0, text: "Two.", line: 1 },
	]);
	assert.deepEqual(pageTextBlocks(savedPageText("g", "t", [])), []);
});
