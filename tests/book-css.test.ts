// Automatic tests for book-css.ts: the Aa panel's numbers and the book's font sizes (spec §6).

import { test } from "node:test";
import assert from "node:assert/strict";
import { FONT_SIZE, LINE_SPACING, allSteps, bookCss, scaleFontSizes, stepped, withinLimits } from "../src/books/book-css.ts";

test("Font size: A+ and A− move 10% and stop at 60% and 200%", () => {
	assert.equal(stepped(100, 1, FONT_SIZE), 110);
	assert.equal(stepped(100, -1, FONT_SIZE), 90);
	assert.equal(stepped(200, 1, FONT_SIZE), 200);
	assert.equal(stepped(60, -1, FONT_SIZE), 60);
});

test("Line spacing: − and + move 0.1, with no long decimals, and stop at 1.0 and 2.4", () => {
	assert.equal(stepped(1.4, 1, LINE_SPACING), 1.5);
	assert.equal(stepped(1.4, -1, LINE_SPACING), 1.3);
	assert.equal(stepped(2.4, 1, LINE_SPACING), 2.4);
	assert.equal(stepped(1, -1, LINE_SPACING), 1);
	// Many clicks in a row still land on clean numbers.
	let spacing = 1;
	for (let i = 0; i < 9; i++) spacing = stepped(spacing, 1, LINE_SPACING);
	assert.equal(spacing, 1.9);
});

test("a value from data.json: kept inside the limits, on a step, or the default", () => {
	assert.equal(withinLimits(130, FONT_SIZE), 130);
	assert.equal(withinLimits(500, FONT_SIZE), 200);
	assert.equal(withinLimits(10, FONT_SIZE), 60);
	assert.equal(withinLimits(104, FONT_SIZE), 100);
	assert.equal(withinLimits("big", FONT_SIZE), 100);
	assert.equal(withinLimits(undefined, LINE_SPACING), 1.4);
	assert.equal(withinLimits(Number.NaN, LINE_SPACING), 1.4);
	assert.equal(withinLimits(1.44, LINE_SPACING), 1.4);
});

test("every step, for the drop-downs in Settings", () => {
	assert.deepEqual(allSteps(FONT_SIZE), [60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200]);
	const spacings = allSteps(LINE_SPACING);
	assert.equal(spacings.length, 15);
	assert.equal(spacings[0], 1);
	assert.equal(spacings[4], 1.4);
	assert.equal(spacings[14], 2.4);
});

test("the book's CSS has the font size and line spacing, winning over the book's own", () => {
	const css = bookCss({ background: "#fff", text: "#222", link: "#05f", dark: false }, { fontSize: 120, lineSpacing: 1.6 });
	assert.match(css, /html \{[^}]*font-size: 120% !important;[^}]*--ob-reader-font-scale: 1\.2;/);
	assert.match(css, /html, body, body \* \{ line-height: 1\.6 !important; \}/);
});

test("fixed font sizes in a book follow the Font size", () => {
	assert.equal(scaleFontSizes("p { font-size: 12pt; }"), "p { font-size: calc(12pt * var(--ob-reader-font-scale, 1)); }");
	assert.equal(scaleFontSizes("p{font-size:14px}"), "p{font-size:calc(14px * var(--ob-reader-font-scale, 1))}");
	assert.equal(
		scaleFontSizes("h1 { font-size: 0.5in !important }"),
		"h1 { font-size: calc(0.5in * var(--ob-reader-font-scale, 1)) !important }",
	);
	assert.equal(scaleFontSizes("font-size: small"), "font-size: 0.8125rem");
	assert.equal(scaleFontSizes(".x { FONT-SIZE: X-Large; }"), ".x { FONT-SIZE: 1.5rem; }");
});

test("sizes that already follow the page's size stay as they are", () => {
	for (const css of [
		"p { font-size: 0.833em; }",
		"p { font-size: 80%; }",
		"p { font-size: 1.2rem; }",
		"small { font-size: smaller; }",
		"p { font-size: inherit; }",
		"p { font-size: var(--size); }",
		"p { font-size: calc(1em + 2px); }",
		"p { font: 12pt serif; }",
	]) {
		assert.equal(scaleFontSizes(css), css);
	}
});

test("a size made to follow is never changed twice", () => {
	const once = scaleFontSizes("p { font-size: 12pt; } q { font-size: large }");
	assert.equal(scaleFontSizes(once), once);
});
