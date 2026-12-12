// Automatic tests for book-blocks.ts: an EPUB section's pieces → the Reader's text blocks
// (stage 3, spec §4, ticket 6's list).

import { test } from "node:test";
import assert from "node:assert/strict";
import { type BookPiece, blocksFromPieces, isNoteMark } from "../src/reader/book-blocks.ts";

// Small helpers to write pieces quickly.
const block = (tag: string, target = false): BookPiece => ({ kind: "block", tag, target });
const text = (words: string, wrapper: string | null = null): BookPiece => ({ kind: "text", text: words, wrapper });
const br: BookPiece = { kind: "break" };
const mark = (id: string): BookPiece => ({ kind: "mark", id });

const texts = (pieces: BookPiece[]) => blocksFromPieces(pieces).map((one) => one.text);

test("<br> is a line break inside the paragraph: no more 'afternoonFull'", () => {
	assert.deepEqual(texts([block("p"), text("All in the golden afternoon"), br, text("Full leisurely we glide")]), [
		"All in the golden afternoon\nFull leisurely we glide",
	]);
});

test("<br> with a new line and spaces is one line break; several become one; none at the ends", () => {
	assert.deepEqual(texts([block("p"), br, text("I.  "), br, text("\n   "), br, text("  THE RIVER BANK"), br]), ["I.\nTHE RIVER BANK"]);
});

test("the file's own wrapping becomes single spaces", () => {
	assert.deepEqual(texts([block("p"), text("The Mole had been working\n  very hard all the\r\nmorning")]), [
		"The Mole had been working very hard all the morning",
	]);
});

test("footnote marks are dropped; real words in links and <sup> stay", () => {
	assert.deepEqual(texts([block("p"), text("representation"), text("1", "1"), text(" of the people.")]), ["representation of the people."]);
	assert.deepEqual(texts([block("p"), text("Hublander,"), text("*", " * "), text(" he said")]), ["Hublander, he said"]);
	assert.deepEqual(texts([block("p"), text("the 4"), text("th", "th"), text(" of July, 1990, in "), text("the city", "the city")]), [
		"the 4th of July, 1990, in the city",
	]);
	assert.equal(isNoteMark(" 12 "), true);
	assert.equal(isNoteMark("†"), true);
	assert.equal(isNoteMark("1990"), false);
	assert.equal(isNoteMark("th"), false);
	assert.equal(isNoteMark(""), false);
});

test("block kinds: headings from <h1>–<h6>, list items, quotes and cells as paragraphs", () => {
	const blocks = blocksFromPieces([
		block("h3"),
		text("Prologue"),
		block("li"),
		text("one"),
		block("blockquote"),
		text("A quote."),
		block("td"),
		text("I. THE RIVER BANK"),
		block("td"),
		text("  "),
		block("td"),
		text("II. THE OPEN ROAD"),
	]);
	assert.deepEqual(
		blocks.map(({ kind, level, text: words }) => [kind, level, words]),
		[
			["heading", 3, "Prologue"],
			["list-item", 0, "one"],
			["paragraph", 0, "A quote."],
			["paragraph", 0, "I. THE RIVER BANK"],
			["paragraph", 0, "II. THE OPEN ROAD"],
		],
	);
});

test("the element a Contents line points to is a heading (Alice's <p class=\"Heading-1\">)", () => {
	const [heading] = blocksFromPieces([mark("_idParaDest-2"), block("p", true), text("Chapter I. "), br, text("Down the Rabbit-Hole")]);
	assert.deepEqual(heading, { kind: "heading", level: 1, text: "Chapter I.\nDown the Rabbit-Hole", line: 0, marks: ["_idParaDest-2"] });
});

test("a mark goes to the next block with words; an empty block passes it on", () => {
	const blocks = blocksFromPieces([
		block("p"),
		text("Before."),
		mark("chap01"),
		block("p"),
		br, // Narnia's page-break <p><br/></p>: nothing
		block("h2"),
		text("I. THE RIVER BANK"),
	]);
	assert.deepEqual(
		blocks.map((one) => [one.text, one.marks]),
		[
			["Before.", []],
			["I. THE RIVER BANK", ["chap01"]],
		],
	);
	assert.deepEqual(
		blocksFromPieces([block("p"), text("x"), mark("end")]).map((one) => one.marks),
		[[]],
	);
});
