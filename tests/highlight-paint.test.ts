// Automatic tests for highlight-paint.ts (stage 4.9 spec §4, §5): the parts that need no page.

import { test } from "node:test";
import assert from "node:assert/strict";
import { joinGaps, lineBottoms, transformed, turnedLine } from "../src/books/highlight-paint.ts";

test("capitals made by the book's CSS, as the browser gives them", () => {
	assert.equal(transformed("Chapter one, the straße", "uppercase"), "CHAPTER ONE, THE STRASSE");
	assert.equal(transformed("Chapter ONE", "lowercase"), "chapter one");
	assert.equal(transformed("some capital words, it's élan", "capitalize"), "Some Capital Words, It's Élan");
	assert.equal(transformed("As It Is", "none"), "As It Is");
});

test("the thin line is at the bottom of each line of text", () => {
	const boxes = [
		{ left: 0, top: 0, width: 100, height: 20 },
		{ left: 0, top: 30, width: 60, height: 20 },
	];
	assert.deepEqual(lineBottoms(boxes), [20, 50]);
});

test("a raised footnote number keeps the line of the words beside it", () => {
	const boxes = [
		{ left: 0, top: 10, width: 100, height: 20 },
		{ left: 100, top: 6, width: 10, height: 14 },
		{ left: 110, top: 10, width: 50, height: 20 },
	];
	assert.deepEqual(lineBottoms(boxes), [30, 30, 30]);
});

test("a big first letter doesn't pull the line of the words down", () => {
	const boxes = [
		{ left: 0, top: 0, width: 30, height: 52 },
		{ left: 30, top: 0, width: 200, height: 20 },
	];
	assert.deepEqual(lineBottoms(boxes), [52, 20]);
});

test("nothing painted: no lines", () => {
	assert.deepEqual(lineBottoms([]), []);
});

test("a PDF's line of text in pieces: the color goes on over a space, not into the next column", () => {
	const word = { left: 0, top: 0, width: 50, height: 20 };
	const next = { left: 58, top: 1, width: 40, height: 20 };
	const column = { left: 130, top: 0, width: 40, height: 20 };
	const below = { left: 175, top: 25, width: 40, height: 20 };
	assert.deepEqual(joinGaps([word, next, column, below]).map(({ width }) => width), [58, 40, 40, 40]);
});

test("the thin line of turned words is under their letters", () => {
	const box = { left: 10, top: 20, width: 16, height: 100 };
	assert.deepEqual(turnedLine(box, 90), { left: 10, top: 20, width: 1.5, height: 100 });
	assert.deepEqual(turnedLine(box, 270), { left: 24.5, top: 20, width: 1.5, height: 100 });
	assert.deepEqual(turnedLine(box, 180), { left: 10, top: 20, width: 16, height: 1.5 });
});
