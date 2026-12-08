// Automatic tests for comics/read-when.ts (stage 4.1 spec §2–§4, §6): the "When a page is read"
// setting, what it does with an unread page, and the order "Read all pages" goes in.
// Run them with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { pagePlan, readAllOrder, readWhenFrom } from "../src/comics/read-when.ts";
import { comicReaderFrom, defaultComicReader, withEngine } from "../src/comics/engines.ts";

test("When a page is read from data.json: each choice; missing or unknown → Only when I click", () => {
	assert.equal(readWhenFrom("click"), "click");
	assert.equal(readWhenFrom("next"), "next");
	assert.equal(readWhenFrom("whole"), "whole");
	assert.equal(readWhenFrom(undefined), "click"); // a data.json from 1.5.0
	assert.equal(readWhenFrom("always"), "click");
	assert.equal(readWhenFrom(1), "click");
});

test("the comic settings keep When a page is read; 1.5.0's settings get Only when I click", () => {
	assert.equal(defaultComicReader().readWhen, "click");
	assert.equal(comicReaderFrom(undefined).readWhen, "click");
	assert.equal(comicReaderFrom({ engine: "ollama", secretName: "" }).readWhen, "click");
	assert.equal(comicReaderFrom({ readWhen: "whole" }).readWhen, "whole");
	assert.equal(comicReaderFrom({ readWhen: "nonsense" }).readWhen, "click");
	// Picking another engine doesn't change it.
	assert.equal(withEngine({ ...defaultComicReader(), readWhen: "next" }, "ollama").readWhen, "next");
});

test("Only when I click: an unread page waits for a click, nothing read ahead, nothing read by itself", () => {
	const plan = { read: false, readAhead: false, readAll: false };
	assert.deepEqual(pagePlan("click", false), plan);
	assert.deepEqual(pagePlan("click", true), plan);
});

test("This page and the next: an unread page is read, then the next one ahead (1.5.0's way)", () => {
	const plan = { read: true, readAhead: true, readAll: false };
	assert.deepEqual(pagePlan("next", false), plan);
	assert.deepEqual(pagePlan("next", true), plan);
});

test("The whole comic: the page is read; Read all pages starts only when the comic opens", () => {
	assert.deepEqual(pagePlan("whole", true), { read: true, readAhead: false, readAll: true });
	assert.deepEqual(pagePlan("whole", false), { read: true, readAhead: false, readAll: false });
});

test("Read all pages goes from the page on screen first, then the others from the start", () => {
	assert.deepEqual(readAllOrder(5), [0, 1, 2, 3, 4]);
	assert.deepEqual(readAllOrder(5, 0), [0, 1, 2, 3, 4]);
	assert.deepEqual(readAllOrder(5, 3), [3, 0, 1, 2, 4]);
	assert.deepEqual(readAllOrder(5, 4), [4, 0, 1, 2, 3]);
	assert.deepEqual(readAllOrder(5, 9), [0, 1, 2, 3, 4]); // outside the comic: from the start
	assert.deepEqual(readAllOrder(5, -1), [0, 1, 2, 3, 4]);
	assert.deepEqual(readAllOrder(0, 0), []);
});
