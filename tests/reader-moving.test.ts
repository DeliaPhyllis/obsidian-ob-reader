// Automatic tests for reader-moving.ts: where ← and → go in the Reader (stage 3, spec §6).

import { test } from "node:test";
import assert from "node:assert/strict";
import { READER_EXTRA_KEYS, READER_KEYS, isEndOfAll, keyScrollsFirst, whereTo } from "../src/reader/reader-moving.ts";
import { TEXTS } from "../src/texts.ts";

// Helper: Page "page" of "pages", in Text "text" of a book with "texts" Texts (0: a note).
function at(page: number, pages: number, text: number, texts: number) {
	return { pageIndex: page, pageCount: pages, textIndex: text, textCount: texts };
}

test("inside a Text, ← and → turn one Page", () => {
	assert.deepEqual(whereTo(at(1, 3, 4, 10), 1), { kind: "page", page: 2 });
	assert.deepEqual(whereTo(at(1, 3, 4, 10), -1), { kind: "page", page: 0 });
});

test("on a Chapter's last Page, → opens the next Chapter at its first Page", () => {
	assert.deepEqual(whereTo(at(2, 3, 4, 10), 1), { kind: "text", text: 5, at: "first" });
});

test("on a Chapter's first Page, ← opens the one before at its last Page", () => {
	assert.deepEqual(whereTo(at(0, 3, 4, 10), -1), { kind: "text", text: 3, at: "last" });
});

test("a one-Page Chapter: ← and → both cross", () => {
	assert.deepEqual(whereTo(at(0, 1, 4, 10), 1), { kind: "text", text: 5, at: "first" });
	assert.deepEqual(whereTo(at(0, 1, 4, 10), -1), { kind: "text", text: 3, at: "last" });
});

test("the book's first and last Page: nowhere to go", () => {
	assert.equal(whereTo(at(0, 3, 0, 10), -1), null);
	assert.equal(whereTo(at(2, 3, 9, 10), 1), null);
	assert.equal(isEndOfAll(at(2, 3, 9, 10)), true);
	assert.equal(isEndOfAll(at(2, 3, 8, 10)), false); // a Chapter's last Page isn't the end
	assert.equal(isEndOfAll(at(1, 3, 9, 10)), false);
});

test("a note (no book): ← and → stay inside it", () => {
	assert.deepEqual(whereTo(at(0, 2, 0, 0), 1), { kind: "page", page: 1 });
	assert.equal(whereTo(at(1, 2, 0, 0), 1), null);
	assert.equal(whereTo(at(0, 2, 0, 0), -1), null);
	assert.equal(isEndOfAll(at(1, 2, 0, 0)), true);
});

test("a key on a tall Page scrolls first, and turns only at the bottom or the top", () => {
	const middle = { top: 500, height: 800, total: 3000 };
	assert.equal(keyScrollsFirst(middle, 1), "scroll");
	assert.equal(keyScrollsFirst(middle, -1), "scroll");
	const bottom = { top: 2200, height: 800, total: 3000 };
	assert.equal(keyScrollsFirst(bottom, 1), "turn");
	assert.equal(keyScrollsFirst(bottom, -1), "scroll");
	const top = { top: 0, height: 800, total: 3000 };
	assert.equal(keyScrollsFirst(top, -1), "turn");
	assert.equal(keyScrollsFirst(top, 1), "scroll");
	// A Page that fits on the screen: the keys turn at once, both ways.
	const short = { top: 0, height: 800, total: 800 };
	assert.equal(keyScrollsFirst(short, 1), "turn");
	assert.equal(keyScrollsFirst(short, -1), "turn");
});

test("release 1.11.1: the more keys (↑ ↓ Space Esc) are one list, apart from the moving keys", () => {
	// No key is in both lists (one key, one job), and every kind of more key has a key.
	for (const { shift, key } of READER_EXTRA_KEYS) assert.ok(shift || !(key in READER_KEYS), key);
	const kinds = new Set(READER_EXTRA_KEYS.map((k) => k.extraKey));
	assert.deepEqual([...kinds].sort(), ["down", "escape", "shiftSpace", "space", "up"]);
});

test("the Finish button: next page, next chapter, or Finish on the book's last Page", () => {
	assert.equal(TEXTS.finishPage(27, "page"), "✓ 27 New → Known, next page");
	assert.equal(TEXTS.finishPage(27, "chapter"), "✓ 27 New → Known, next chapter");
	assert.equal(TEXTS.finishPage(0, "chapter"), "✓ Next chapter");
	assert.equal(TEXTS.finishPage(27, "end"), "✓ Finish: 27 New → Known");
});
