// Automatic tests for sentences.ts: finding the sentence around a clicked Word (spec §5.3, §5.4).
// Run them with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { sentenceAround } from "../src/words/sentences.ts";
import { type HasWord, tokenize } from "../src/words/tokenizer.ts";
import { GERMAN } from "../src/language-records.ts";

// Helper: the sentence around the first token with this Word.
function sentenceOf(text: string, word: string): string {
	const tokens = tokenize(text);
	const index = tokens.findIndex((token) => token.word === word);
	assert.ok(index >= 0, `"${word}" is in the text`);
	return sentenceAround(tokens, index);
}

const SHOPS = "They run a small shop in the town. The shop sells bread! Do you like it? Yes.";

test("the sentence you clicked in, with its end mark", () => {
	assert.equal(sentenceOf(SHOPS, "run"), "They run a small shop in the town.");
	assert.equal(sentenceOf(SHOPS, "sells"), "The shop sells bread!");
	assert.equal(sentenceOf(SHOPS, "like"), "Do you like it?");
	assert.equal(sentenceOf(SHOPS, "yes"), "Yes.");
});

test("Mr. and U.S. don't end a sentence", () => {
	assert.equal(sentenceOf("Hello. Mr. Smith runs a shop. Bye.", "smith"), "Mr. Smith runs a shop.");
	assert.equal(sentenceOf("She moved to the U.S. last year. It was cold.", "moved"), "She moved to the U.S. last year.");
});

test("the dot in 3.5 doesn't end a sentence", () => {
	assert.equal(sentenceOf("Bread costs 3.5 dollars now. Cheap.", "bread"), "Bread costs 3.5 dollars now.");
});

test("quote marks and runs of marks stay with their sentence", () => {
	assert.equal(sentenceOf("He shouted, “Run!” Then he left.", "shouted"), "He shouted, “Run!”");
	assert.equal(sentenceOf("Wait... What?! Really.", "what"), "What?!");
});

test("a line break inside a paragraph doesn't end a sentence, and becomes a space", () => {
	assert.equal(sentenceOf("The cat\nsat on the mat. Then it slept.", "sat"), "The cat sat on the mat.");
});

test("a block with no end mark is one sentence (a heading, a list item)", () => {
	assert.equal(sentenceOf("Small shops in the town", "shops"), "Small shops in the town");
});

test("the last sentence of a block may have no end mark", () => {
	assert.equal(sentenceOf("It rained. We stayed home", "stayed"), "We stayed home");
});

// --- Stage 11 step 4 (spec §5): German sentences ---

const germanDictionary: HasWord = (word) => ["geht's", "usw.", "z.b."].includes(word);

// The sentence around the first token with this Word, cut with German's rules.
function germanSentenceOf(text: string, word: string): string {
	const tokens = tokenize(text, germanDictionary, GERMAN.wordRules);
	const index = tokens.findIndex((token) => token.word === word);
	assert.ok(index >= 0, `"${word}" is in the text`);
	return sentenceAround(tokens, index);
}

test("German short forms don't end a sentence: usw., z.B., Nr.", () => {
	const text = "Er kauft Äpfel, Birnen usw. und geht. Sie mag z.B. Tee. Haus Nr. 5 ist rot.";
	assert.equal(germanSentenceOf(text, "birnen"), "Er kauft Äpfel, Birnen usw. und geht.");
	assert.equal(germanSentenceOf(text, "tee"), "Sie mag z.B. Tee.");
	assert.equal(germanSentenceOf(text, "rot"), "Haus Nr. 5 ist rot.");
});

test("German quotes „…“ and »…« close a sentence with their end mark", () => {
	const text = "„Wie geht's?“ Er lachte. »Gut!« Dann ging er.";
	assert.equal(germanSentenceOf(text, "geht's"), "„Wie geht's?“");
	assert.equal(germanSentenceOf(text, "lachte"), "Er lachte.");
	assert.equal(germanSentenceOf(text, "gut"), "»Gut!«");
	assert.equal(germanSentenceOf(text, "ging"), "Dann ging er.");
	assert.equal(germanSentenceOf("Sie sagte ‚nein.‘ Er ging.", "nein"), "Sie sagte ‚nein.‘");
});
