// Automatic tests for finish-page.ts: which Words Finish page marks Known (spec §3.4).

import { test } from "node:test";
import assert from "node:assert/strict";
import { newWordsOnPage } from "../src/words/finish-page.ts";
import { tokenize } from "../src/words/tokenizer.ts";
import type { Status } from "../src/words/statuses.ts";
import { TEXTS } from "../src/texts.ts";

// Helper: a Page with these paragraphs, cut into Words the way the Reader does it.
function page(...paragraphs: string[]) {
	return paragraphs.map((paragraph) => tokenize(paragraph));
}

// Helper: a pretend Vocabulary. Words not in the list are New.
function vocabulary(saved: Record<string, Status>) {
	return (word: string): Status => saved[word] ?? "new";
}

test("every different New Word on the Page, once each, in reading order", () => {
	const words = newWordsOnPage(page("The cat saw the cat.", "The dog saw it."), vocabulary({ the: "known" }));
	assert.deepEqual(words, ["cat", "saw", "dog", "it"]);
});

test("saved Words are left alone, whatever their Status", () => {
	const words = newWordsOnPage(
		page("Run, shop, bread and milk."),
		vocabulary({ run: "learning-1", shop: "learning-3", bread: "ignored", milk: "known" }),
	);
	assert.deepEqual(words, ["and"]);
});

test("capitals and owning 's are one Word; numbers aren't Words", () => {
	const words = newWordsOnPage(page("Shop shop SHOP. The teacher's 3 books."), vocabulary({}));
	assert.deepEqual(words, ["shop", "the", "teacher", "books"]);
});

test("a Page with no New Words gives an empty list", () => {
	assert.deepEqual(newWordsOnPage(page("The cat."), vocabulary({ the: "known", cat: "known" })), []);
});

test("the button text: next page, or Finish on the last Page", () => {
	assert.equal(TEXTS.finishPage(27, "page"), "✓ 27 New → Known, next page");
	assert.equal(TEXTS.finishPage(27, "end"), "✓ Finish: 27 New → Known");
	assert.equal(TEXTS.finishPage(0, "page"), "✓ Next page");
});
