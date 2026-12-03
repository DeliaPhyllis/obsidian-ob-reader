// Automatic tests for plain-moving.ts: the mouse wheel and the Progress line (spec §4).

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	ROLL_GAP_MS,
	WHEEL_PAUSE_MS,
	type WheelPlace,
	WheelRolls,
	barFraction,
	chapterName,
	progressPercent,
} from "../src/books/plain-moving.ts";
import { TEXTS } from "../src/texts.ts";

const PAGES: WheelPlace = { scrolled: false, atTop: false, atBottom: false };
const MIDDLE: WheelPlace = { scrolled: true, atTop: false, atBottom: false };
const BOTTOM: WheelPlace = { scrolled: true, atTop: false, atBottom: true };
const TOP: WheelPlace = { scrolled: true, atTop: true, atBottom: false };

// Wheel events every "gap" ms, starting at "start"; the actions they give.
function roll(wheel: WheelRolls, start: number, events: number, gap: number, place: WheelPlace, deltaY = 100) {
	const actions = [];
	for (let i = 0; i < events; i++) actions.push(wheel.decide(start + i * gap, deltaY, place));
	return actions;
}

test("turning pages: one fast roll turns one page", () => {
	const wheel = new WheelRolls();
	assert.deepEqual(roll(wheel, 0, 6, 30, PAGES), ["next", "nothing", "nothing", "nothing", "nothing", "nothing"]);
});

test("turning pages: a long touchpad roll still turns one page", () => {
	const wheel = new WheelRolls();
	const actions = roll(wheel, 0, 100, 16, PAGES); // 1.6 seconds of small events
	assert.equal(actions.filter((a) => a === "next").length, 1);
});

test("turning pages: a second roll after a quiet moment turns the next page", () => {
	const wheel = new WheelRolls();
	roll(wheel, 0, 3, 30, PAGES);
	assert.deepEqual(roll(wheel, 60 + WHEEL_PAUSE_MS, 3, 30, PAGES), ["next", "nothing", "nothing"]);
	assert.deepEqual(roll(wheel, 2000, 1, 0, PAGES, -100), ["prev"]);
});

test("turning pages: a roll that starts during the pause does nothing, to its end", () => {
	const wheel = new WheelRolls();
	roll(wheel, 0, 1, 0, PAGES); // turns at 0
	const start = ROLL_GAP_MS + 50; // a new roll, but still in the pause
	assert.ok(start < WHEEL_PAUSE_MS);
	assert.deepEqual(roll(wheel, start, 20, 30, PAGES), Array(20).fill("nothing"));
});

test("rolling the other way starts a new roll", () => {
	const wheel = new WheelRolls();
	assert.equal(wheel.decide(0, 100, PAGES), "next");
	assert.equal(wheel.decide(WHEEL_PAUSE_MS + 10, -100, PAGES), "prev");
});

test("scrolling: in the middle of a section the wheel just scrolls", () => {
	const wheel = new WheelRolls();
	assert.deepEqual(roll(wheel, 0, 4, 30, MIDDLE), ["scroll", "scroll", "scroll", "scroll"]);
});

test("scrolling: the roll that reaches the bottom stops there; one more roll goes on", () => {
	const wheel = new WheelRolls();
	assert.deepEqual(roll(wheel, 0, 3, 30, MIDDLE), ["scroll", "scroll", "scroll"]);
	// The same roll goes on at the bottom: nothing new happens.
	assert.deepEqual(roll(wheel, 90, 3, 30, BOTTOM), ["scroll", "scroll", "scroll"]);
	// One more roll, after a quiet moment: the next section. The rest of that roll does nothing,
	// so the next section stays at its top.
	assert.deepEqual(roll(wheel, 1000, 4, 30, BOTTOM), ["next", "nothing", "nothing", "nothing"]);
});

test("scrolling: a fast roll doesn't run through the next section", () => {
	const wheel = new WheelRolls();
	assert.equal(wheel.decide(0, 100, BOTTOM), "next");
	// The next section is short, so the screen is at its bottom at once; the roll goes on.
	assert.deepEqual(roll(wheel, 30, 30, 30, BOTTOM), Array(30).fill("nothing"));
	// Only a new roll, after a quiet moment, goes on to the section after it.
	assert.equal(wheel.decide(30 * 30 + ROLL_GAP_MS + 10, 100, BOTTOM), "next");
});

test("scrolling: rolling up at the top goes to the section before", () => {
	const wheel = new WheelRolls();
	assert.deepEqual(roll(wheel, 0, 2, 30, TOP, -100), ["prev", "nothing"]);
	// Rolling down at the top just scrolls.
	assert.equal(wheel.decide(5000, 100, TOP), "scroll");
});

test("the % is rounded down, and 100% shows only at the very end", () => {
	assert.equal(progressPercent(0, false), 0);
	assert.equal(progressPercent(0.319, false), 31);
	assert.equal(progressPercent(0.999, false), 99);
	assert.equal(progressPercent(1, false), 99);
	assert.equal(progressPercent(0.97, true), 100);
	assert.equal(progressPercent(Number.NaN, false), 0);
	assert.equal(barFraction(0.97, true), 1);
	assert.equal(barFraction(-0.1, false), 0);
});

test("the Progress line's words", () => {
	assert.equal(TEXTS.progressLine(chapterName("Chapter III.\n  A Caucus-Race "), 31), "Chapter III. A Caucus-Race · 31%");
	assert.equal(TEXTS.progressLine(chapterName(""), 5), "5%");
	assert.equal(TEXTS.progressLine(chapterName(undefined), 0), "0%");
});
