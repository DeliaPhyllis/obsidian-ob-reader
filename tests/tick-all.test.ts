// Automatic tests for shelf/tick-all.ts: "Tick all shown" / "Untick all shown" in Import and the
// Audio… box (release 1.14.1, spec §7). The rows given are the ones shown, without the locked ones.

import { test } from "node:test";
import assert from "node:assert/strict";
import { tickAll } from "../src/shelf/tick-all.ts";

test("none or only some shown are ticked: a click ticks the rest", () => {
	assert.deepEqual(tickAll(["a", "b"], new Set()), { kind: "tick", ticks: new Set(["a", "b"]) });
	assert.deepEqual(tickAll(["a", "b"], new Set(["b"])), { kind: "tick", ticks: new Set(["a", "b"]) });
});

test("all shown are ticked: a click unticks them", () => {
	assert.deepEqual(tickAll(["a", "b"], new Set(["a", "b"])), { kind: "untick", ticks: new Set() });
});

test("ticks made in another search stay, both ways", () => {
	const other = new Set(["x"]);
	const ticked = tickAll(["a", "b"], other);
	assert.deepEqual(ticked.ticks, new Set(["x", "a", "b"]));
	assert.deepEqual(tickAll(["a", "b"], ticked.ticks), { kind: "untick", ticks: new Set(["x"]) });
	assert.deepEqual(other, new Set(["x"])); // the ticks given aren't changed
});

test("nothing shown that can be ticked: nothing to do, the ticks stay", () => {
	assert.deepEqual(tickAll([], new Set(["x"])), { kind: "nothing", ticks: new Set(["x"]) });
	assert.deepEqual(tickAll([], new Set()), { kind: "nothing", ticks: new Set() });
});
