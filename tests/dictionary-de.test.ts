// Automatic tests for the real German Dictionary, dictionaries/dictionary-de-en.tsv (stage 11 step 4):
// the Words of the step's "How to check" list, cut and shown as the Reader and the Word card do.
// The file is made by "npm run dictionary -- de-en <path>" and isn't in Git (it's a release file),
// so these tests are skipped where it isn't there. Run with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { Dictionary, phoneticShown } from "../src/words/dictionary.ts";
import { tokenize } from "../src/words/tokenizer.ts";
import { cardMeanings } from "../src/words/meanings.ts";
import { sentenceAround } from "../src/words/sentences.ts";
import { GERMAN } from "../src/language-records.ts";

const REAL_FILE = new URL("../dictionaries/dictionary-de-en.tsv", import.meta.url);
const skip = !existsSync(REAL_FILE);
// Read once for every test below (about 1 second).
const real = skip ? new Dictionary() : new Dictionary(readFileSync(REAL_FILE, "utf8"));
const hasWord = (word: string) => real.has(word);

function cardOf(word: string) {
	const entry = real.lookup(word);
	assert.ok(entry, `"${word}" is in the German Dictionary`);
	return { phonetic: phoneticShown(entry.phonetic), meanings: cardMeanings(entry.meaningLines, GERMAN.dictionary.meaningShape) };
}

test("the real German Dictionary: Haus is n. das, with English meanings as buttons", { skip }, () => {
	assert.ok(real.size > 300000);
	const haus = cardOf("haus");
	assert.equal(haus.phonetic, "/haʊ̯s/");
	assert.equal(haus.meanings.lines[0]?.label, "n.");
	assert.equal(haus.meanings.lines[0]?.article, "das");
	assert.ok(haus.meanings.lines[0]?.pieces.includes("house, building"));
});

test("the real German Dictionary: Essen / essen has the verb's line and the noun's line", { skip }, () => {
	const lines = cardOf("essen").meanings.lines.map((line) => `${line.label} ${line.article ?? ""}`.trim());
	assert.deepEqual(lines, ["v.", "n. das"]);
});

test("the real German Dictionary: See keeps der and die apart", { skip }, () => {
	const lines = cardOf("see").meanings.lines.map((line) => `${line.label} ${line.article ?? ""}`.trim());
	assert.deepEqual(lines, ["n. der", "n. die"]);
});

test("the real German Dictionary: Haus at a sentence start and in the middle is one Word", { skip }, () => {
	const text = "Haus und Hof. Das Haus, z.B. sein Dach usw. ist alt. Wie geht's?";
	const tokens = tokenize(text, hasWord, GERMAN.wordRules);
	const words = tokens.filter((token) => token.word !== null).map((token) => token.word);
	assert.deepEqual(words, ["haus", "und", "hof", "das", "haus", "z.b.", "sein", "dach", "usw.", "ist", "alt", "wie", "geht's"]);
	for (const word of ["z.b.", "usw.", "geht's"]) assert.ok(real.lookup(word)?.meaningLines.length, word);
	// "z.B." and "usw." don't end the sentence.
	const dach = tokens.findIndex((token) => token.word === "dach");
	assert.equal(sentenceAround(tokens, dach), "Das Haus, z.B. sein Dach usw. ist alt.");
});
