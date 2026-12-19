// Automatic tests for plain-reading.ts: what Plain view counts as moved past (stage 2a spec §12.4).
// The "pages" here are made by hand: a section's paragraphs, and which text is on screen.

import { test } from "node:test";
import assert from "node:assert/strict";
import { MIN_PAGE_MS, PagePause, type ShownBook, type ShownComic, countWords, movedPast, passedBlocks } from "../src/records/plain-reading.ts";

// A section of 5 paragraphs, 4 words each ("p0 word word word" …).
const BLOCKS = [0, 1, 2, 3, 4].map((i) => `p${i} one two three`);
const LENGTH = BLOCKS[0]?.length ?? 0;

// A page (book) showing the text from paragraph a (offset x) to paragraph b (offset y).
const page = (a: number, x: number, b: number, y: number, extra: Partial<ShownBook> = {}): ShownBook => ({
	kind: "book",
	section: 0,
	blocks: BLOCKS,
	start: { block: a, offset: x },
	end: { block: b, offset: y },
	columns: 1,
	scroll: null,
	...extra,
});
const words = (moved: { paragraphs: { words: number }[] }) => moved.paragraphs.reduce((sum, p) => sum + p.words, 0);
const pages = (moved: { pages: { count: number }[] }) => moved.pages.reduce((sum, p) => sum + p.count, 0);

test("the word cutter counts words in every language, not characters", () => {
	assert.equal(countWords("Alice was beginning to get very tired.", "en"), 7);
	assert.equal(countWords("我喜欢读书。", "zh"), 3);
	assert.equal(countWords("  , — !", "en"), 0);
	// A language the browser doesn't know (a name saved as typed) uses the general rules.
	assert.equal(countWords("one two", "Klingon language"), 2);
});

test("turning forward: the paragraphs that ENDED on the page you left count; the one going on waits", () => {
	// The page shows p0 to the middle of p2.
	const moved = movedPast(page(0, 0, 2, 5), page(2, 5, 4, 3), "turn", false, "en");
	assert.deepEqual(
		moved.paragraphs.map((p) => p.key),
		["0:0", "0:1"],
	);
	assert.equal(words(moved), 8);
	assert.equal(pages(moved), 1);
});

test("Two pages side by side: a turn counts 2 pages", () => {
	const moved = movedPast(page(0, 0, 2, 5, { columns: 2 }), page(2, 5, 4, 3, { columns: 2 }), "turn", false, "en");
	assert.equal(pages(moved), 2);
});

test("turning back, a jump, and foliate's own moves count nothing", () => {
	assert.equal(pages(movedPast(page(2, 5, 4, 3), page(0, 0, 2, 5), "turn", false, "en")), 0);
	assert.equal(pages(movedPast(page(0, 0, 2, 5), page(2, 5, 4, 3), "jump", false, "en")), 0);
	assert.equal(pages(movedPast(page(0, 0, 2, 5), page(2, 5, 4, 3), null, false, "en")), 0);
	assert.equal(words(movedPast(page(0, 0, 2, 5), page(2, 5, 4, 3), "jump", false, "en")), 0);
});

test("on to the next section: the page you left counts (its paragraphs that ended there)", () => {
	const lastPage = page(3, 0, 4, LENGTH);
	const moved = movedPast(lastPage, page(0, 0, 1, 2, { section: 1 }), "turn", false, "en");
	assert.deepEqual(
		moved.paragraphs.map((p) => p.key),
		["0:3", "0:4"],
	);
	assert.equal(pages(moved), 1);
	// Going back from the next section counts nothing.
	assert.equal(pages(movedPast(page(0, 0, 1, 2, { section: 1 }), lastPage, "turn", false, "en")), 0);
});

test("the book's last page counts as soon as it shows", () => {
	const moved = movedPast(page(0, 0, 2, 5), page(2, 5, 4, LENGTH), "turn", true, "en");
	// p0, p1 from the page left; p2, p3, p4 from the last page.
	assert.equal(moved.paragraphs.length, 5);
	assert.equal(pages(moved), 2);
});

test("a paragraph longer than the page counts piece by piece", () => {
	// One giant paragraph: each page shows a piece of it.
	const giant = ["word ".repeat(300).trim()];
	const first = page(0, 0, 0, 500, { blocks: giant });
	const second = page(0, 500, 0, 1000, { blocks: giant });
	const moved = movedPast(first, second, "turn", false, "en");
	assert.deepEqual(moved.paragraphs, [{ key: "0:0", words: 100 }]);
	// The next turn counts up to the end of the second page (the tracker keeps the biggest count).
	const third = page(0, 1000, 0, 1499, { blocks: giant });
	assert.deepEqual(movedPast(second, third, "turn", false, "en").paragraphs, [{ key: "0:0", words: 200 }]);
});

test("passedBlocks: spaces at a paragraph's end don't keep it from ending on the page", () => {
	const blocks = ["one two  \n", "three"];
	const passed = passedBlocks(blocks, { block: 0, offset: 0 }, { block: 0, offset: 7 }, {
		start: { block: 0, offset: 0 },
		end: { block: 0, offset: 7 },
	});
	assert.deepEqual(passed, [{ block: 0, chars: 7 }]);
});

test("scrolling: a paragraph counts once it has gone off the top; a screen height scrolled past is a page", () => {
	const scroll = (top: number) => ({ top, screen: 100, height: 450 });
	// The screen's top moved from p0 to the middle of p2, and down 250 pixels.
	const before = page(0, 0, 2, 0, { scroll: scroll(0) });
	const after = page(2, 5, 3, 5, { scroll: scroll(250) });
	const moved = movedPast(before, after, "turn", false, "en");
	assert.deepEqual(
		moved.paragraphs.map((p) => p.key),
		["0:0", "0:1"],
	);
	assert.equal(pages(moved), 2); // slices 0–100 and 100–200; 200–300 isn't past yet
});

test("scrolling on to the next section: the rest of the section and its leftover slice count", () => {
	const before = page(3, 0, 4, LENGTH, { scroll: { top: 380, screen: 100, height: 450 } });
	const moved = movedPast(before, page(0, 0, 1, 0, { section: 1, scroll: { top: 0, screen: 100, height: 900 } }), "turn", false, "en");
	assert.deepEqual(
		moved.paragraphs.map((p) => p.key),
		["0:3", "0:4"],
	);
	assert.equal(pages(moved), 2); // the slice 300–400 and the leftover 400–450
});

test("a comic: the pages turned forward from, and the last pair as soon as it shows", () => {
	const shown = (first: number, last: number): ShownComic => ({ kind: "comic", first, last });
	const forward = movedPast(shown(1, 2), shown(3, 4), "turn", false, "en");
	assert.deepEqual(
		forward.pages.map((p) => p.key),
		["c1", "c2"],
	);
	assert.equal(forward.paragraphs.length, 0);
	assert.equal(pages(movedPast(shown(3, 4), shown(1, 2), "turn", false, "en")), 0); // back
	assert.equal(pages(movedPast(shown(1, 2), shown(7, 8), "jump", false, "en")), 0); // the page box
	assert.deepEqual(
		movedPast(shown(9, 10), shown(11, 11), "turn", true, "en").pages.map((p) => p.key),
		["c9", "c10", "c11"],
	);
});

test("stage 11.5 step 3: a page you only passed through (quick) counts nothing when you turn away", () => {
	// A book page turned quickly: no page, no words. The same turn after a stop counts.
	const quick = movedPast(page(0, 0, 2, 5), page(2, 5, 4, 3), "turn", false, "en", true);
	assert.deepEqual([pages(quick), words(quick)], [0, 0]);
	assert.equal(pages(movedPast(page(0, 0, 2, 5), page(2, 5, 4, 3), "turn", false, "en", false)), 1);
	// On to the next section, turning pages: the same.
	assert.equal(pages(movedPast(page(3, 0, 4, LENGTH), page(0, 0, 1, 0, { section: 1 }), "turn", false, "en", true)), 0);
	// A comic flipped through: nothing.
	const shown = (first: number, last: number): ShownComic => ({ kind: "comic", first, last });
	assert.equal(pages(movedPast(shown(1, 2), shown(3, 4), "turn", false, "en", true)), 0);
	// The last page still counts as soon as it shows (there's no turning away from it).
	assert.deepEqual(
		movedPast(shown(9, 10), shown(11, 11), "turn", true, "en", true).pages.map((p) => p.key),
		["c11"],
	);
	// Scrolling is left as it was: a gentle scroll moves a few lines at a time.
	const scroll = (top: number) => ({ top, screen: 100, height: 450 });
	const scrolled = movedPast(page(0, 0, 2, 0, { scroll: scroll(0) }), page(2, 5, 3, 5, { scroll: scroll(250) }), "turn", false, "en", true);
	assert.equal(pages(scrolled), 2);
	assert.equal(MIN_PAGE_MS, 2000);
});

test("stage 11.5 step 3: PagePause — a page counts when you stopped on it, not when it stayed long", () => {
	const s = (seconds: number) => seconds * 1000;
	// Turning pages: 4 seconds on the page, then → : read. 1 second, then → : passed through.
	// (MIN_PAGE_MS is 2 seconds.)
	const turns = new PagePause(0);
	assert.equal(turns.turnedAway(s(4)), false);
	assert.equal(turns.turnedAway(s(5)), true);
	// Reading with the wheel: 3 notches at a time (a burst), then a long stop, again and again. The
	// page changes during a burst: still read.
	const reading = new PagePause(0);
	for (const t of [10, 10.05, 10.1, 25, 25.05, 25.1]) reading.action(s(t));
	assert.equal(reading.turnedAway(s(25.15)), false);
	// Rolling on slowly to find a place: a notch every second for 20 seconds. The page stays 20
	// seconds, but you never stopped: passed through.
	const rolling = new PagePause(0);
	for (let t = 1; t <= 20; t++) rolling.action(s(t));
	assert.equal(rolling.turnedAway(s(20.1)), true);
	// The clock starts again for each page: a stop on the page before doesn't count for this one.
	const next = new PagePause(0);
	next.action(s(10)); // a long stop on page 1…
	assert.equal(next.turnedAway(s(10.1)), false); // …so page 1 counts
	assert.equal(next.turnedAway(s(11)), true); // page 2 only passed through
	// A page that came on screen by itself (opening): the clock starts then.
	const opened = new PagePause(0);
	opened.restart(s(100));
	assert.equal(opened.turnedAway(s(101)), true);
	assert.equal(MIN_PAGE_MS, s(2));
});
