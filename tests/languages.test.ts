// Automatic tests for languages.ts: the list of languages, their names, and what the language
// box understands (spec §9). Most tests use Node's own Intl, the same knowledge of languages
// the browser inside Obsidian has; a few use made-up names, to check one rule at a time.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LANGUAGE_CODES, Languages, type NameOf, propertyLabel, simple } from "../src/languages.ts";

const english = new Languages("en");
const chinese = new Languages("zh");

function labels(languages: Languages, typed: string, count: number): string[] {
	return languages.suggest(typed).slice(0, count).map((language) => language.label);
}

test("the list has every two-letter code once", () => {
	assert.equal(LANGUAGE_CODES.length, 183);
	assert.equal(new Set(LANGUAGE_CODES).size, LANGUAGE_CODES.length);
	assert.ok(LANGUAGE_CODES.every((code) => /^[a-z]{2}$/.test(code)));
	// About 180 lines in the list, each once (a language with the same line as another is left out).
	const lines = english.all().map((language) => language.label);
	assert.ok(lines.length >= 180, `${lines.length} lines`);
	assert.equal(new Set(lines).size, lines.length);
	assert.equal(new Set(chinese.all().map((language) => language.label)).size, chinese.all().length);
});

test("the full list: English first, then A–Z by the own name", () => {
	const all = english.all();
	assert.equal(all[0]?.code, "en");
	assert.equal(english.suggest("").length, all.length);
	assert.equal(english.suggest("   ")[0]?.code, "en");
	const collator = new Intl.Collator("en", { sensitivity: "base" });
	for (let i = 2; i < all.length; i++) {
		assert.ok(collator.compare(all[i - 1]!.ownName, all[i]!.ownName) <= 0, `${all[i - 1]!.ownName} before ${all[i]!.ownName}`);
	}
});

test("a name: its own name with a capital, and the interface language's name in brackets", () => {
	assert.equal(english.find("de")?.label, "Deutsch (German)");
	assert.equal(english.find("fr")?.label, "Français (French)");
	assert.equal(english.find("fr")?.ownName, "Français");
	// Shown once when both names are the same.
	assert.equal(english.find("en")?.label, "English");
	// Chinese Obsidian: Chinese names, full-width brackets.
	assert.equal(chinese.find("de")?.label, "Deutsch（德语）");
	assert.equal(chinese.find("zh")?.label, "中文");
	assert.equal(new Languages("ja").find("de")?.label, "Deutsch（ドイツ語）");
});

test("the box understands a code, an own name, an English name, a name in Obsidian's language", () => {
	for (const typed of ["de", "DE", " de ", "Deutsch", "deutsch", "German", "Deutsch (German)"]) {
		assert.equal(english.find(typed)?.code, "de", typed);
	}
	assert.equal(chinese.find("德语")?.code, "de");
	assert.equal(chinese.find("Deutsch（德语）")?.code, "de");
	assert.equal(chinese.find("German")?.code, "de"); // English names work in every Obsidian language
	assert.equal(english.find("Français")?.code, "fr");
	assert.equal(english.find("francais")?.code, "fr"); // accents don't matter
	assert.equal(english.find("Swahilii"), null);
	assert.equal(english.find(""), null);
});

test("typing filters the list: exact first, then starts with, then a word, then contains", () => {
	assert.deepEqual(labels(english, "Swah", 1), ["Kiswahili (Swahili)"]);
	assert.deepEqual(labels(chinese, "德语", 1), ["Deutsch（德语）"]);
	assert.deepEqual(labels(english, "DE", 1), ["Deutsch (German)"]);
	assert.deepEqual(labels(english, "Français", 1), ["Français (French)"]);
	assert.equal(english.suggest("Swahilii").length, 0);
	// "bokmål" is a word inside "Norsk bokmål".
	assert.ok(english.suggest("bokmal").some((language) => language.code === "nb"));
});

test("a file's label fills the box", () => {
	assert.equal(english.fromLabel("en"), "English");
	assert.equal(english.fromLabel("en-US"), "English");
	assert.equal(english.fromLabel("en_GB"), "English");
	assert.equal(english.fromLabel("fr"), "Français (French)");
	assert.equal(english.fromLabel("fre"), "Français (French)"); // an old three-letter code
	assert.equal(english.fromLabel("German"), "Deutsch (German)");
	// Not one of our codes, but the browser knows its own name.
	assert.equal(english.fromLabel("yue"), "粵語");
	// Nothing usable: the box starts empty.
	assert.equal(english.fromLabel(null), "");
	assert.equal(english.fromLabel(""), "");
	assert.equal(english.fromLabel("und"), "");
	assert.equal(english.fromLabel("not a language at all"), "");
});

test("a saved language is shown by its name; a name not found as it was typed", () => {
	assert.equal(english.labelOf("de"), "Deutsch (German)");
	assert.equal(chinese.labelOf("en"), "English（英语）");
	assert.equal(english.labelOf("Swahilii"), "Swahilii");
});

test("names the browser doesn't know fall back to the English name, then the code", () => {
	const names: Record<string, Record<string, string>> = {
		en: { aa: "Afar", bb: "Bee" },
		aa: { aa: "Qafar af" },
	};
	const nameOf: NameOf = (code, inLanguage) => names[inLanguage]?.[code];
	const languages = new Languages("en", nameOf, ["aa", "bb", "cc"]);
	assert.equal(languages.find("aa")?.label, "Qafar af (Afar)");
	assert.equal(languages.find("bb")?.label, "Bee");
	assert.equal(languages.find("cc")?.label, "Cc");
});

test("two languages with the same name: the first wins, and a code always means its own language", () => {
	const nameOf: NameOf = (code) => (code === "xa" || code === "xb" ? "Same" : code === "xc" ? "Xa" : undefined);
	const languages = new Languages("en", nameOf, ["xa", "xb", "xc"]);
	assert.equal(languages.find("same")?.code, "xa");
	assert.equal(languages.find("xa")?.code, "xa"); // the code, not xc's name "Xa"
	assert.equal(languages.find("xc")?.code, "xc");
	// The list shows "Same" once; "xb" is still found by its code.
	assert.deepEqual(
		languages.all().map((language) => language.code),
		["xa", "xc"],
	);
	assert.equal(languages.find("xb")?.code, "xb");
});

test("simple(): no capitals, no accents, no spaces around", () => {
	assert.equal(simple("  Français "), "francais");
	assert.equal(simple("Norsk Bokmål"), "norsk bokmal");
	assert.equal(simple("德语"), "德语");
});

test("2b: a note's language: property fills the box (spec §14)", () => {
	assert.equal(propertyLabel("de"), "de");
	assert.equal(propertyLabel(["German", "en"]), "German");
	assert.equal(propertyLabel([3, "fr"]), "fr");
	assert.equal(propertyLabel(7), undefined);
	assert.equal(propertyLabel(null), undefined);
	assert.equal(propertyLabel(undefined), undefined);
	assert.equal(english.fromLabel(propertyLabel("Deutsch")), "Deutsch (German)");
	assert.equal(english.fromLabel(propertyLabel("German")), "Deutsch (German)");
});

// Stage 3.5 (spec §2.2): the names on screen follow Ob Reader's interface language; a name typed in
// Obsidian's own language is still understood.
test("English interface in a Chinese Obsidian: English labels, and 德语 is still understood", () => {
	const languages = new Languages("en", undefined, LANGUAGE_CODES, "zh");
	assert.equal(languages.find("de")?.label, "Deutsch (German)");
	assert.equal(languages.find("德语")?.code, "de");
	assert.equal(english.find("德语"), null); // without it, an English interface doesn't know 德语
});
