// Automatic tests for comics/comic-layout.ts: the sums for a comic page's picture side in the Reader
// (stage 4 spec §8.1, §8.3). Run them with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { PICTURE_SHARE, containRect, outlineRect, pictureShareFrom } from "../src/comics/comic-layout.ts";

test("the picture side's width: half at first, and the drag line stops at 0.2 and 0.8", () => {
	assert.equal(pictureShareFrom(undefined), PICTURE_SHARE.first);
	assert.equal(pictureShareFrom("wide"), 0.5);
	assert.equal(pictureShareFrom(Number.NaN), 0.5);
	assert.equal(pictureShareFrom(0.35), 0.35);
	assert.equal(pictureShareFrom(0.05), 0.2);
	assert.equal(pictureShareFrom(1.4), 0.8);
});

test("a tall page fits a wide box: as high as the box, in the middle", () => {
	// a 1000 × 1500 page in a 600 × 600 box → 400 × 600, 100 px free on each side
	assert.deepEqual(containRect(600, 600, 1000, 1500), { x: 100, y: 0, width: 400, height: 600 });
	// a wide spread in a tall box → as wide as the box, in the middle from top to bottom
	assert.deepEqual(containRect(400, 900, 2000, 1500), { x: 0, y: 300, width: 400, height: 300 });
	// no picture size known yet: the whole box
	assert.deepEqual(containRect(400, 900, 0, 0), { x: 0, y: 0, width: 400, height: 900 });
});

test("a Bubble's box (0–1 of the page) is placed on the picture as it shows", () => {
	const picture = { x: 100, y: 0, width: 400, height: 600 };
	assert.deepEqual(outlineRect([0.25, 0.5, 0.5, 0.1], picture), { x: 200, y: 300, width: 200, height: 60 });
	assert.deepEqual(outlineRect([0, 0, 1, 1], picture), picture);
});
