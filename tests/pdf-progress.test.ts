// Automatic tests for pdf-progress.ts: a Shelf PDF's Pages read, its Bookmark and the page the Shelf
// opens it at (stage 4.7, spec §6).

import { test } from "node:test";
import assert from "node:assert/strict";
import { ReadingTracker } from "../src/records/reading-session.ts";
import { lastPageShown, pdfPageSubpath, pdfPagesPassed, pdfPageToOpen, pdfPlace } from "../src/pdf/pdf-progress.ts";

const keys = (read: { key: string }[]) => read.map((page) => page.key);

test("turning forward by 1 counts the page you left", () => {
	assert.deepEqual(keys(pdfPagesPassed(17, 18, 480, false)), ["page 17"]);
	assert.deepEqual(pdfPagesPassed(17, 18, 480, false), [{ key: "page 17", count: 1 }]);
});

test("a move of 2 counts both pages (a turn in a two-page layout)", () => {
	assert.deepEqual(keys(pdfPagesPassed(17, 19, 480, true)), ["page 17", "page 18"]);
	assert.deepEqual(keys(pdfPagesPassed(17, 19, 480, false)), ["page 17", "page 18"]);
});

test("a jump of more than 2 pages, a move back, no move, or no page before count nothing", () => {
	assert.deepEqual(pdfPagesPassed(120, 300, 480, false), []);
	assert.deepEqual(pdfPagesPassed(16, 19, 480, true), []);
	assert.deepEqual(pdfPagesPassed(19, 16, 480, true), []);
	assert.deepEqual(pdfPagesPassed(18, 18, 480, false), []);
	assert.deepEqual(pdfPagesPassed(null, 2, 480, false), []);
});

test("stage 11.5 step 3: a page you never stopped on (quick) counts nothing; the last page still does", () => {
	assert.deepEqual(pdfPagesPassed(17, 18, 480, false, true), []);
	assert.deepEqual(pdfPagesPassed(17, 19, 480, true, true), []);
	assert.deepEqual(keys(pdfPagesPassed(479, 480, 480, false, true)), ["page 480"]);
});

test("the last page counts as soon as it shows, even after a jump", () => {
	assert.deepEqual(keys(pdfPagesPassed(479, 480, 480, false)), ["page 479", "page 480"]);
	assert.deepEqual(keys(pdfPagesPassed(10, 480, 480, false)), ["page 480"]);
	// A two-page layout: the last pair, 479 and 480, shows from page 479.
	assert.deepEqual(keys(pdfPagesPassed(477, 479, 480, true)), ["page 477", "page 478", "page 479", "page 480"]);
	// A 1-page PDF: page 1 is the last page.
	assert.deepEqual(keys(pdfPagesPassed(null, 1, 1, false)), ["page 1"]);
	assert.equal(lastPageShown(479, 480, false), false);
	assert.equal(lastPageShown(479, 480, true), true);
});

test("in a session each page counts once: the two-page layout's back-and-forth, and a jump then 2 pages", () => {
	const tracker = new ReadingTracker("Book.pdf", { view: "Plain view", language: "中文", languageCode: "zh" }, true, false);
	// Build step 1 saw the page number go 18 → 16 → 19 → 16 → 19 → 18 → 19 while scrolling.
	const heard = [18, 16, 19, 16, 19, 18, 19];
	let before: number | null = 17;
	let now = 1_000;
	for (const page of heard) {
		tracker.movedPast((now += 1000), { pages: pdfPagesPassed(before, page, 480, true), paragraphs: [] });
		before = page;
	}
	// 17 → 18 (17), 18 → 19 (18): two pages, never more.
	assert.equal(tracker.snapshot()?.pages, 2);
	// The page box from 120 to 300, then 2 pages read: 2 more, not 180.
	tracker.movedPast((now += 1000), { pages: pdfPagesPassed(120, 300, 480, false), paragraphs: [] });
	tracker.movedPast((now += 1000), { pages: pdfPagesPassed(300, 301, 480, false), paragraphs: [] });
	tracker.movedPast((now += 1000), { pages: pdfPagesPassed(301, 302, 480, false), paragraphs: [] });
	assert.equal(tracker.snapshot()?.pages, 4);
	// Words read stays empty.
	assert.equal(tracker.snapshot()?.words, null);
});

test("the Bookmark: fraction = page ÷ pages, atEnd on the last page", () => {
	assert.deepEqual(pdfPlace(120, 480, false), { page: 120, pages: 480, fraction: 0.25, atEnd: false });
	assert.deepEqual(pdfPlace(480, 480, false), { page: 480, pages: 480, fraction: 1, atEnd: true });
	assert.deepEqual(pdfPlace(479, 480, true), { page: 479, pages: 480, fraction: 479 / 480, atEnd: true });
	assert.deepEqual(pdfPlace(1, 1, false), { page: 1, pages: 1, fraction: 1, atEnd: true });
});

test("the page the Shelf opens: the saved page, never past the last one; page 1 or none needs no link", () => {
	assert.equal(pdfPageToOpen({ page: 120, pages: 480, fraction: 0.25 }), 120);
	assert.equal(pdfPageToOpen({ page: 57, pages: 1 }), null);
	assert.equal(pdfPageToOpen({ page: 57, pages: 40 }), 40);
	assert.equal(pdfPageToOpen({ page: 57 }), 57);
	assert.equal(pdfPageToOpen({ page: 1, pages: 480 }), null);
	assert.equal(pdfPageToOpen({ fraction: 0.5 }), null);
	assert.equal(pdfPageToOpen({ page: 2.5, pages: 10 }), null);
	assert.equal(pdfPageToOpen(undefined), null);
	assert.equal(pdfPageSubpath(120), "#page=120");
});
