// Automatic tests for vocabulary-page/articles.ts: a noun's article and its capital letter on the
// Vocabulary page (stage 5 spec §3.4). The Dictionary lines below are the real files' (cut short).

import { test } from "node:test";
import assert from "node:assert/strict";
import { DANISH, ENGLISH, GERMAN, type LanguageRecord } from "../src/language-records.ts";
import { articleOf, articlesOf, isNoun, shownWord } from "../src/vocabulary-page/articles.ts";
import type { DictionaryEntry } from "../src/words/dictionary.ts";

function entry(word: string, meaningLines: string[], exchange = ""): DictionaryEntry {
	return { word, phonetic: "", meaningLines, examTags: [], exchange };
}

const article = (language: LanguageRecord, meanings: string[], found: DictionaryEntry | null) =>
	articleOf(meanings, found, language.dictionary.meaningShape);

test("a noun: a saved Meaning that starts with n.", () => {
	assert.equal(isNoun(["n. world"]), true);
	assert.equal(isNoun(["v. to live", "n. life"]), true);
	assert.equal(isNoun(["adj. nice"]), false);
	assert.equal(isNoun(["num. one", "no idea", "n.b. note well"]), false);
	assert.equal(isNoun([]), false);
});

test("a German noun gets its capital; a verb, an adjective and a Word without Meanings don't", () => {
	assert.equal(shownWord("monat", ["n. month"], GERMAN.nounsHaveCapital), "Monat");
	assert.equal(shownWord("übung", ["n. exercise"], GERMAN.nounsHaveCapital), "Übung");
	assert.equal(shownWord("gehen", ["v. to go, to walk"], GERMAN.nounsHaveCapital), "gehen");
	assert.equal(shownWord("schön", ["adj. beautiful"], GERMAN.nounsHaveCapital), "schön");
	assert.equal(shownWord("monat", [], GERMAN.nounsHaveCapital), "monat");
});

test("Danish and English nouns keep their small letter", () => {
	assert.equal(shownWord("hus", ["n. house"], DANISH.nounsHaveCapital), "hus");
	assert.equal(shownWord("stretcher", ["n. 担架"], ENGLISH.nounsHaveCapital), "stretcher");
});

test("the article from the Dictionary, German and Danish", () => {
	assert.equal(article(GERMAN, ["n. world"], entry("welt", ["n. die | world"])), "die");
	assert.equal(article(DANISH, ["n. book"], entry("bog", ["n. en | book | beechnut, beech mast"])), "en");
	// "hus" is also a form of the verb huse (to house): that isn't a noun's form.
	assert.equal(article(DANISH, ["n. house"], entry("hus", ["n. et | house | building"], "0:huse/1:m")), "et");
	// A Meaning you typed yourself: the Dictionary doesn't have it, its article still counts.
	assert.equal(article(GERMAN, ["n. 世界"], entry("welt", ["n. die | world"])), "die");
});

test("which languages have articles: their Dictionary record says so", () => {
	assert.deepEqual(articlesOf(GERMAN.dictionary.meaningShape), ["der", "die", "das"]);
	assert.deepEqual(articlesOf(DANISH.dictionary.meaningShape), ["en", "et"]);
	assert.deepEqual(articlesOf(ENGLISH.dictionary.meaningShape), []);
});

test("two articles: both, in the language's order, each once", () => {
	const see = entry("see", ["n. die | sea, ocean", "n. der | lake"]);
	assert.equal(article(GERMAN, ["n. lake"], see), "der/die");
	assert.equal(article(GERMAN, ["n. month"], entry("monat", ["n. der/das | month"])), "der/das");
	assert.equal(article(GERMAN, ["n. salary"], entry("gehalt", ["n. der | content", "n. der/das | salary"])), "der/das");
});

test("no article: not a noun, not in the Dictionary, no gender, English", () => {
	const essen = entry("essen", ["v. | to eat", "n. das | meal | food"]);
	assert.equal(article(GERMAN, ["v. to eat"], essen), "");
	assert.equal(article(GERMAN, ["v. to eat", "n. food"], essen), "das");
	assert.equal(article(GERMAN, [], essen), "");
	assert.equal(article(GERMAN, ["n. world"], null), "");
	assert.equal(article(GERMAN, ["n. people, folk"], entry("leute", ["n. | people, folk"])), "");
	assert.equal(article(ENGLISH, ["n. 跑"], entry("run", ["n. 跑, 赛跑"])), "");
});

test("a form of another noun has no article", () => {
	assert.equal(article(GERMAN, ["n. house, building"], entry("häuser", [], "0:haus/1:s")), "");
	assert.equal(article(DANISH, ["n. house"], entry("huset", [], "0:hus/1:b/+:huse:d")), "");
	// A plural that is a noun itself too: only with one of its own Meanings.
	const tausende = entry("tausende", ["n. das | thousands"], "0:tausend/1:s/w:Tausende");
	assert.equal(article(GERMAN, ["n. thousands"], tausende), "das");
	assert.equal(article(GERMAN, ["n. thousand"], tausende), "");
});
