// Automatic tests for the real Danish Dictionary, dictionaries/dictionary-da-en.tsv (stage 11.1 step 2):
// the Words of the step's "How to check" list, cut and shown as the Reader and the Word card do.
// The file is made by "npm run dictionary -- da-en <path>" and isn't in Git (it's a release file),
// so these tests are skipped where it isn't there. Run with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { Dictionary } from "../src/words/dictionary.ts";
import { tokenize } from "../src/words/tokenizer.ts";
import { cardMeanings } from "../src/words/meanings.ts";
import { sentenceAround } from "../src/words/sentences.ts";
import { DANISH } from "../src/language-records.ts";

const REAL_FILE = new URL("../dictionaries/dictionary-da-en.tsv", import.meta.url);
const skip = !existsSync(REAL_FILE);
// Read once for every test below.
const real = skip ? new Dictionary() : new Dictionary(readFileSync(REAL_FILE, "utf8"));
const hasWord = (word: string) => real.has(word);

function linesOf(word: string): string[] {
	const entry = real.lookup(word);
	assert.ok(entry, `"${word}" is in the Danish Dictionary`);
	return cardMeanings(entry.meaningLines, DANISH.dictionary.meaningShape).lines.map((line) => `${line.label} ${line.article ?? ""}`.trim());
}

test("the real Danish Dictionary: hus and barn are n. et, bil is n. en, with English meanings as buttons", { skip }, () => {
	assert.ok(real.size > 50000);
	const hus = real.lookup("hus");
	assert.ok(hus);
	const [line] = cardMeanings(hus.meaningLines, DANISH.dictionary.meaningShape).lines;
	assert.equal(line?.label, "n.");
	assert.equal(line?.article, "et");
	assert.ok(line?.pieces.includes("house"));
	assert.deepEqual(linesOf("barn"), ["n. et"]);
	assert.deepEqual(linesOf("bil"), ["n. en"]);
});

test("the real Danish Dictionary: øl keeps its et-line and its en-line apart", { skip }, () => {
	assert.deepEqual(linesOf("øl"), ["n. et", "n. en"]);
});

test("the real Danish Dictionary: every short form in Danish's list is there with its dot", { skip }, () => {
	for (const shortForm of DANISH.wordRules.shortForms) {
		assert.ok(real.lookup(`${shortForm}.`)?.meaningLines.length, `${shortForm}.`);
	}
	for (const dotted of ["f.eks.", "bl.a.", "d.v.s."]) assert.ok(real.lookup(dotted)?.meaningLines.length, dotted);
});

test("the real Danish Dictionary: f.eks., bl.a., osv., kl. are one Word each and don't end the sentence", { skip }, () => {
	const text = "Vi spiser f.eks. æbler, bl.a. røde, osv. kl. 8 i huset. Det er godt.";
	const tokens = tokenize(text, hasWord, DANISH.wordRules);
	const words = tokens.filter((token) => token.word !== null).map((token) => token.word);
	assert.deepEqual(words, ["vi", "spiser", "f.eks.", "æbler", "bl.a.", "røde", "osv.", "kl.", "i", "huset", "det", "er", "godt"]);
	const huset = tokens.findIndex((token) => token.word === "huset");
	assert.equal(sentenceAround(tokens, huset), "Vi spiser f.eks. æbler, bl.a. røde, osv. kl. 8 i huset.");
});
