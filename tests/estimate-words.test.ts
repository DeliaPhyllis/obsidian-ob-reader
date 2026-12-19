// Automatic tests for estimate-words.ts (stage 11.5 step 3, spec §4): Words read and Words
// estimated for Shelf PDFs and comics in Plain view, and how they reach the Reading log's row.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	PDF_WORDS_PER_PAGE,
	averageWords,
	comicSessionWords,
	comicTextWords,
	pageTextWords,
	pdfSessionWords,
	textLayerText,
	wordsForPages,
} from "../src/records/estimate-words.ts";
import { ReadingTracker, rowFrom } from "../src/records/reading-session.ts";
import { pdfPageKey, pdfPageOfKey, pdfPagesPassed } from "../src/pdf/pdf-progress.ts";
import { comicPageOfKey, movedPast } from "../src/records/plain-reading.ts";
import { readingLogDataFrom } from "../src/records/reading-log.ts";

test("counted pages go to Words read, guessed pages to Words estimated, never mixed", () => {
	assert.deepEqual(wordsForPages([100, 200], 50), { words: 300, estimated: null });
	assert.deepEqual(wordsForPages([100, null, null], 150), { words: 100, estimated: 300 });
	assert.deepEqual(wordsForPages([null, null], 250), { words: null, estimated: 500 });
	// Nothing to guess with (a comic with no read page): both stay empty.
	assert.deepEqual(wordsForPages([null, null], null), { words: null, estimated: null });
	// A counted page with no words (a blank page) is still counted: 0, not empty.
	assert.deepEqual(wordsForPages([0], 250), { words: 0, estimated: null });
	assert.deepEqual(wordsForPages([], 250), { words: null, estimated: null });
	// The guess is rounded once, for all its pages: 3 × 33.4 = 100.2 → 100.
	assert.deepEqual(wordsForPages([null, null, null], 33.4), { words: null, estimated: 100 });
});

test("the average words per counted page", () => {
	assert.equal(averageWords([100, 200, 0]), 100);
	assert.equal(averageWords([]), null);
});

test("a PDF page's text layer: pieces joined as they are, a line end between lines", () => {
	const items = [{ str: "欧洲中世" }, { str: "纪史", hasEOL: true }, { str: "The end" }, { width: 3 }, null];
	assert.equal(textLayerText(items), "欧洲中世纪史\nThe end");
	// Without the line end, "page" and "turns" would be one word.
	assert.equal(textLayerText([{ str: "page", hasEOL: true }, { str: "turns" }]), "page\nturns");
});

test("Page text pages are counted with Plain view's word cutter; an empty page counts 0", () => {
	const words = pageTextWords(
		{ "3": { paragraphs: ["The Mole had been working.", "Very hard all the morning."] }, "4": {}, x: { paragraphs: ["no"] } },
		"en",
	);
	assert.deepEqual([...words], [
		[3, 10],
		[4, 0],
	]);
	assert.equal(pageTextWords({ "1": { paragraphs: ["我喜欢读书"] } }, "zh").get(1), 3);
});

test("a PDF: text layer first, then Page text, then the average, then 250", () => {
	const tab = new Map<number, number | null>([
		[1, 300], // text layer
		[2, null], // scanned, read by an engine
		[3, null], // scanned, not read
	]);
	const pageText = new Map([[2, 100]]);
	// Pages 1 and 2 are counted (300 + 100); page 3 gets their average (200); page 4 isn't ready
	// yet when the row is made, so it's guessed too.
	assert.deepEqual(pdfSessionWords([1, 2, 3, 4], tab, pageText), { words: 400, estimated: 400 });
	// Page text pages not passed in this tab still make the average.
	assert.deepEqual(pdfSessionWords([3], tab, new Map([[9, 120]])), { words: null, estimated: 210 }); // (300 + 120) ÷ 2
	// A text layer page also passed in the Page text file: the text layer counts.
	assert.deepEqual(pdfSessionWords([1], tab, new Map([[1, 5]])), { words: 300, estimated: null });
	// Nothing counted anywhere: 250 a page.
	assert.deepEqual(pdfSessionWords([3, 5], new Map([[3, null]]), new Map()), { words: null, estimated: 2 * PDF_WORDS_PER_PAGE });
	// Nothing passed: nothing.
	assert.deepEqual(pdfSessionWords([], tab, pageText), { words: null, estimated: null });
});

test("a comic: read pages counted, other pages guessed from the read ones, none read → nothing", () => {
	const comicText = comicTextWords(
		{
			"p01.jpg": { bubbles: [{ text: "I'M GONNA FIND HIM, MJ." }, { text: "Where?" }] },
			"p02.jpg": {},
			"p03.jpg": { bubbles: [{ text: "Here we go again" }] },
		},
		"en",
	);
	assert.deepEqual([...comicText.values()], [6, 0, 4]);
	assert.deepEqual(comicSessionWords(["p01.jpg", "p02.jpg", "p03.jpg"], comicText), { words: 10, estimated: null });
	// p04 and p05 aren't read: the average of the 3 read pages (10 ÷ 3) each.
	assert.deepEqual(comicSessionWords(["p04.jpg", "p05.jpg"], comicText), { words: null, estimated: 7 });
	assert.deepEqual(comicSessionWords(["p03.jpg", null], comicText), { words: 4, estimated: 3 });
	// No Comic text at all: both empty (no fixed guess for comics).
	assert.deepEqual(comicSessionWords(["p01.jpg"], new Map()), { words: null, estimated: null });
});

test("page keys give their page back", () => {
	assert.equal(pdfPageOfKey(pdfPageKey(17)), 17);
	assert.deepEqual(pdfPagesPassed(16, 17, 480, false).map((page) => pdfPageOfKey(page.key)), [16]);
	assert.equal(pdfPageOfKey("3:0:0"), null);
	const comic = movedPast({ kind: "comic", first: 2, last: 3 }, { kind: "comic", first: 4, last: 5 }, "turn", false, "en");
	assert.deepEqual(comic.pages.map((page) => comicPageOfKey(page.key)), [2, 3]);
	assert.equal(comicPageOfKey("page 2"), null);
});

const KIND = { view: "Plain view", language: "中文", languageCode: "zh" };
const START = new Date(2026, 11, 20, 21, 10).getTime();

test("the tracker asks for the words of the pages passed: they reach the row and the snapshot", () => {
	const asked: string[][] = [];
	const tracker = new ReadingTracker("Books/Scan.pdf", KIND, true, (keys) => {
		asked.push([...keys]);
		return pdfSessionWords(keys.map((key) => pdfPageOfKey(key) ?? 0), new Map([[1, 120]]), new Map());
	});
	tracker.activity(START);
	tracker.movedPast(START + 60_000, { pages: pdfPagesPassed(1, 3, 480, false), paragraphs: [] });
	// Every 15 seconds (data.json) the session's words so far, with the guess.
	const snapshot = tracker.snapshot();
	assert.equal(snapshot?.words, 120);
	assert.equal(snapshot?.wordsEstimated, 120);
	const [row] = tracker.end(START + 90_000);
	assert.equal(row?.pages, 2);
	assert.equal(row?.words, 120);
	assert.equal(row?.wordsEstimated, 120);
	assert.deepEqual(asked.at(-1), ["page 1", "page 2"]);
});

test("a tracker that counts blocks or nothing never guesses", () => {
	const blocks = new ReadingTracker("a.epub", KIND, true);
	blocks.movedPast(START, { pages: [{ key: "0:0:0", count: 1 }], paragraphs: [{ key: "0:1", words: 40 }] });
	assert.deepEqual([blocks.snapshot()?.words, blocks.snapshot()?.wordsEstimated], [40, null]);
	const none = new ReadingTracker("a.cbz", KIND, true, false);
	none.movedPast(START, { pages: [{ key: "c0", count: 1 }], paragraphs: [] });
	assert.deepEqual([none.snapshot()?.words, none.snapshot()?.wordsEstimated], [null, null]);
});

test("a session in data.json after a crash keeps its guess; one saved before step 3 has none", () => {
	const session = { ...KIND, file: "Books/Scan.pdf", startMs: START, activeMs: 60_000, pages: 2, words: null, wordsEstimated: 500 };
	assert.equal(rowFrom(session).wordsEstimated, 500);
	const { wordsEstimated: _left, ...before } = session;
	assert.equal(rowFrom(before).wordsEstimated, null);
	const data = readingLogDataFrom({ rows: [], open: [session, before, { ...session, wordsEstimated: "x" }] });
	assert.deepEqual(
		data.open.map((open) => open.wordsEstimated),
		[500, null],
	);
});
