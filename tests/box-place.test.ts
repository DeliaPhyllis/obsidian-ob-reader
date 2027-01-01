// Automatic tests for box-place.ts (stage 4.9 spec §8.2): where the small box stands.

import { test } from "node:test";
import assert from "node:assert/strict";
import { boxLeft, boxSide, edgeByLine, roomOn } from "../src/notes/box-place.ts";

const tab = { left: 100, top: 50, right: 900, bottom: 650 };
const line = (top: number) => ({ left: 200, top, right: 600, bottom: top + 20 });

test("below the line when it fits there, above when it doesn't", () => {
	assert.equal(boxSide(line(100), tab, 200), "below");
	assert.equal(boxSide(line(600), tab, 200), "above");
});

test("no room on either side: the side with more, and no higher than its room", () => {
	assert.equal(boxSide(line(200), tab, 2000), "below");
	assert.equal(boxSide(line(500), tab, 2000), "above");
	assert.equal(roomOn("below", line(200), tab), 650 - 8 - 220 - 6);
	assert.equal(roomOn("above", line(500), tab), 500 - 6 - 50 - 8);
});

test("it never covers the line", () => {
	assert.ok(edgeByLine("below", line(100)) > 120);
	assert.ok(edgeByLine("above", line(600)) < 600);
});

test("its middle under the mouse, but inside the tab", () => {
	assert.equal(boxLeft(500, tab, 360), 320);
	assert.equal(boxLeft(110, tab, 360), 108);
	assert.equal(boxLeft(890, tab, 360), 532);
});
