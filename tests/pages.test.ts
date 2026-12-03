// Automatic tests for pages.ts: cutting a Text into Pages (spec §3.1).

import { test } from "node:test";
import assert from "node:assert/strict";
import { pageWithBlock, splitIntoPages } from "../src/books/pages.ts";

// Helper: paragraphs with these Word counts.
function paragraphs(...counts: number[]) {
	return counts.map((words) => ({ words, isHeading: false }));
}

test("paragraphs fill a Page until about the chosen number of Words", () => {
	// 40 + 40 = 80 is close to 90; adding the next 40 would make 120, further away.
	assert.deepEqual(splitIntoPages(paragraphs(40, 40, 40, 40, 40), 90), [0, 2, 4]);
});

test("a very long paragraph makes a longer Page, never a cut paragraph", () => {
	assert.deepEqual(splitIntoPages(paragraphs(300, 20), 90), [0, 1]);
	assert.deepEqual(splitIntoPages(paragraphs(10, 300), 90), [0, 1]);
});

test("a heading stays with the paragraph under it", () => {
	const blocks = [
		{ words: 80, isHeading: false },
		{ words: 3, isHeading: true },
		{ words: 80, isHeading: false },
	];
	// Without the rule, the heading would end Page 1. With it, Page 2 starts at the heading.
	assert.deepEqual(splitIntoPages(blocks, 90), [0, 1]);
});

test("No pages: everything on one Page", () => {
	assert.deepEqual(splitIntoPages(paragraphs(100, 100, 100), null), [0]);
});

test("a short Text is one Page, and an empty Text still has one Page", () => {
	assert.deepEqual(splitIntoPages(paragraphs(20, 30), 90), [0]);
	assert.deepEqual(splitIntoPages([], 90), [0]);
});

test("Long pages hold more than Short pages", () => {
	const blocks = paragraphs(40, 40, 40, 40, 40, 40, 40, 40);
	assert.ok(splitIntoPages(blocks, 160).length < splitIntoPages(blocks, 90).length);
});

test("finding the Page a block is on", () => {
	const starts = [0, 2, 4];
	assert.equal(pageWithBlock(starts, 0), 0);
	assert.equal(pageWithBlock(starts, 3), 1);
	assert.equal(pageWithBlock(starts, 99), 2);
});
