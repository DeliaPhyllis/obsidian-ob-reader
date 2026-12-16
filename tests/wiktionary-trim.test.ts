// Automatic tests for the Wiktionary trimming rules (scripts/wiktionary-trim.ts, stage 11 step 1).
// The entries are made up, written in kaikki.org's shape (one JSON object per line), so the tests
// don't need the real 1 GB file. Run them with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_MEANINGS, WIKTIONARY_LANGUAGES, WiktionaryTrim, kindsOf } from "../scripts/wiktionary-trim.ts";

const GERMAN = WIKTIONARY_LANGUAGES.de!;

interface Sense {
	glosses?: string[];
	tags?: string[];
	form_of?: { word: string }[];
}

// One kaikki.org line.
function entry(word: string, pos: string, senses: Sense[], extra: Record<string, unknown> = {}): string {
	return JSON.stringify({ word, pos, lang_code: "de", lang: "German", senses, ...extra });
}
// A sense that is a Word form: "first/third-person singular preterite of gehen".
function formOf(base: string, tags: string[]): Sense {
	return { glosses: [`form of ${base}`], tags: ["form-of", ...tags], form_of: [{ word: base }] };
}

// Trim some lines; the rows after the header, each split into its 7 columns, by Word key.
function trim(...lines: string[]): { rows: Map<string, string[]>; text: string; trimmer: WiktionaryTrim } {
	const trimmer = new WiktionaryTrim(GERMAN);
	for (const line of lines) trimmer.addLine(line);
	const { text } = trimmer.finish();
	const rows = new Map<string, string[]>();
	for (const line of text.split("\n").slice(1)) {
		if (line === "") continue;
		const columns = line.split("\t");
		rows.set(columns[0] ?? "", columns);
	}
	return { rows, text, trimmer };
}

const HAUS = entry("Haus", "noun", [{ glosses: ["house, building"], tags: ["neuter", "strong"] }, { glosses: ["home"], tags: ["neuter"] }], {
	sounds: [{ ipa: "[haʊ̯s]" }],
});
const GEHEN = entry("gehen", "verb", [{ glosses: ["to go, to walk"], tags: ["intransitive"] }], {
	sounds: [{ ipa: "[ˈɡeː.ən]" }, { ipa: "/ˈɡeːən/" }],
});

test("writes the same 7 columns as dictionary-en-zh.tsv", () => {
	const { text, rows } = trim(HAUS);
	assert.equal(text.split("\n")[0], "word\tphonetic\ttranslation\ttag\texchange\tbnc\tfrq");
	assert.equal(rows.get("haus")?.length, 7);
});

test("a noun: lowercase key, IPA without brackets, label, article, meanings parted by |", () => {
	const { rows } = trim(HAUS);
	assert.deepEqual(rows.get("haus"), ["haus", "haʊ̯s", "n. das | house, building | home", "", "", "", ""]);
});

test("the IPA in / / is preferred to the one in [ ]; old ways of saying it are skipped", () => {
	assert.equal(trim(GEHEN).rows.get("gehen")?.[1], "ˈɡeːən");
	const ging = entry("ging", "verb", [formOf("gehen", ["preterite"])], { sounds: [{ ipa: "/ɡiːŋ/", tags: ["archaic"] }, { ipa: "/ɡɪŋ/" }] });
	assert.equal(trim(GEHEN, ging).rows.get("ging")?.[1], "ɡɪŋ");
});

test("a verb has no article; meanings with commas stay one meaning", () => {
	assert.equal(trim(GEHEN).rows.get("gehen")?.[2], "v. | to go, to walk");
});

test("a noun with two genders in one entry gets both articles; two entries get two lines", () => {
	const see = [
		entry("See", "noun", [{ glosses: ["lake"], tags: ["masculine"] }]),
		entry("See", "noun", [{ glosses: ["sea, ocean"], tags: ["feminine"] }]),
	];
	assert.equal(trim(...see).rows.get("see")?.[2], "n. der | lake\\nn. die | sea, ocean");
	const both = entry("Joghurt", "noun", [{ glosses: ["yogurt"], tags: ["masculine", "neuter"] }]);
	assert.equal(trim(both).rows.get("joghurt")?.[2], "n. der/das | yogurt");
});

test("a noun without a gender has no article", () => {
	assert.equal(trim(entry("NB", "noun", [{ glosses: ["abbreviation of Neubau"] }])).rows.get("nb")?.[2], "n. | abbreviation of Neubau");
});

test("Essen and essen are one key, one row, a line per part of speech", () => {
	const { rows } = trim(
		entry("Essen", "noun", [formOf("essen", ["gerund"]), { glosses: ["meal"], tags: ["neuter"] }, { glosses: ["food"], tags: ["neuter"] }]),
		entry("Essen", "noun", [formOf("Esse", ["plural"])]),
		entry("Essen", "name", [{ glosses: ["a city in Germany"], tags: ["neuter"] }]),
		entry("essen", "verb", [{ glosses: ["to eat"] }]),
		entry("Esse", "noun", [{ glosses: ["chimney"], tags: ["feminine"] }]),
	);
	// No "→ essen" (the same key), no "→ Esse" (the noun Essen has meanings of its own), no city.
	assert.deepEqual(rows.get("essen"), ["essen", "", "n. das | meal | food\\nv. | to eat", "", "", "", ""]);
});

test("a Word form: its Base form and kinds in the exchange column, ECDICT's shape", () => {
	const { rows } = trim(GEHEN, entry("ging", "verb", [formOf("gehen", ["first-person", "singular", "preterite", "third-person"])]));
	assert.deepEqual(rows.get("ging"), ["ging", "", "", "", "0:gehen/1:p", "", ""]);
});

test("the kinds of every entry for the same Base form are put together, in spec §7's order", () => {
	const geht = entry("geht", "verb", [
		formOf("gehen", ["plural", "present", "second-person"]),
		formOf("gehen", ["present", "singular", "third-person"]),
		formOf("gehen", ["imperative", "plural"]),
	]);
	const gehe = entry("gehe", "verb", [
		formOf("gehen", ["first-person", "present", "singular"]),
		formOf("gehen", ["subjunctive-i", "singular"]),
		formOf("gehen", ["imperative", "singular"]),
	]);
	const { rows } = trim(GEHEN, geht, gehe);
	assert.equal(rows.get("geht")?.[4], "0:gehen/1:nm");
	assert.equal(rows.get("gehe")?.[4], "0:gehen/1:nkm");
});

test("a form of no kind the card names keeps only its Base form", () => {
	const { rows } = trim(GEHEN, entry("gehend", "verb", [formOf("gehen", ["participle", "present"])]));
	assert.equal(rows.get("gehend")?.[4], "0:gehen");
});

test("verb kinds: past tense, past participle, present tense, subjunctive, imperative", () => {
	assert.deepEqual(kindsOf("verb", ["preterite", "singular"]), ["past-tense"]);
	assert.deepEqual(kindsOf("verb", ["participle", "past"]), ["past-participle"]);
	assert.deepEqual(kindsOf("verb", ["participle", "present"]), []);
	assert.deepEqual(kindsOf("verb", ["present", "second-person", "singular"]), ["present-tense"]);
	assert.deepEqual(kindsOf("verb", ["subjunctive-ii", "singular"]), ["subjunctive"]);
	assert.deepEqual(kindsOf("verb", ["imperative", "singular"]), ["imperative"]);
	assert.deepEqual(kindsOf("verb", ["infinitive", "infinitive-zu"]), []);
	// "plural" in a verb's tags is a person, not a plural noun.
	assert.deepEqual(kindsOf("verb", ["plural", "present", "second-person"]), ["present-tense"]);
});

test("noun kinds: plural, and a case form when the form isn't also nominative", () => {
	assert.deepEqual(kindsOf("noun", ["accusative", "genitive", "nominative", "plural"]), ["plural"]); // Häuser
	assert.deepEqual(kindsOf("noun", ["dative", "plural"]), ["plural", "case-form"]); // Häusern
	assert.deepEqual(kindsOf("noun", ["genitive", "singular"]), ["case-form"]); // Hauses
	assert.deepEqual(kindsOf("noun", ["diminutive", "neuter"]), []);
});

test("adjective kinds: comparative, superlative, inflected form", () => {
	assert.deepEqual(kindsOf("adj", ["comparative"]), ["comparative"]);
	assert.deepEqual(kindsOf("adj", ["superlative"]), ["superlative"]);
	assert.deepEqual(kindsOf("adj", ["dative", "plural", "strong"]), ["inflected-form"]); // schönen
	assert.deepEqual(kindsOf("adj", ["masculine", "nominative", "singular", "strong"]), ["inflected-form"]); // schöner
});

test("articles and pronouns get their Base form with no kind", () => {
	assert.deepEqual(kindsOf("article", ["feminine", "nominative", "plural"]), []);
	const der = entry("der", "article", [{ glosses: ["the"] }]);
	const die = entry("die", "article", [formOf("der", ["feminine", "nominative", "singular"]), formOf("der", ["nominative", "plural"])]);
	assert.equal(trim(der, die).rows.get("die")?.[4], "0:der");
});

test("a Word form whose Base form isn't in the file is left out", () => {
	const { rows, trimmer } = trim(entry("xyzen", "verb", [formOf("xyz", ["preterite"])]));
	assert.equal(rows.has("xyzen"), false);
	assert.equal(trimmer.finish().report.formsLost, 1);
});

test("a form of two Base forms: the first one in the file", () => {
	const liebe = [
		entry("liebe", "adj", [formOf("lieb", ["feminine", "nominative", "strong"])]),
		entry("liebe", "verb", [formOf("lieben", ["first-person", "present"])]),
		entry("lieb", "adj", [{ glosses: ["dear"] }]),
		entry("lieben", "verb", [{ glosses: ["to love"] }]),
	];
	assert.equal(trim(...liebe).rows.get("liebe")?.[4], "0:lieb/1:f");
});

test("w: a form that is written differently from the key's own Word (capitals)", () => {
	const hausen = entry("hausen", "verb", [{ glosses: ["to dwell"] }]);
	const haus = entry("haus", "verb", [formOf("hausen", ["imperative", "singular"])]);
	// "Haus" (the noun) has meanings; "haus" (small h) is a form of hausen only when written so.
	assert.equal(trim(HAUS, hausen, haus).rows.get("haus")?.[4], "0:hausen/1:m/w:haus");
	// Without the noun, "haus" is simply a form: no w:.
	assert.equal(trim(hausen, haus).rows.get("haus")?.[4], "0:hausen/1:m");
	// The same spelling with meanings for another part of speech ("schönen", to massage): no w:,
	// as in English ("saw → see", and saw the tool).
	const schoen = entry("schön", "adj", [{ glosses: ["beautiful"] }]);
	const schoenen = [entry("schönen", "adj", [formOf("schön", ["dative", "plural", "strong"])]), entry("schönen", "verb", [{ glosses: ["to massage"] }])];
	assert.equal(trim(schoen, ...schoenen).rows.get("schönen")?.[4], "0:schön/1:f");
});

test("a name only when the key is nothing else", () => {
	const deutschland = entry("Deutschland", "name", [{ glosses: ["Germany"], tags: ["neuter", "proper-noun"] }]);
	const haus = entry("Haus", "name", [{ glosses: ["a municipality of Styria, Austria"] }]);
	const { rows } = trim(deutschland, HAUS, haus);
	assert.equal(rows.get("deutschland")?.[2], "name. | Germany");
	assert.equal(rows.get("haus")?.[2], "n. das | house, building | home");
	const village = entry("Häusern", "name", [{ glosses: ["a village"] }]);
	const dativePlural = entry("Häusern", "noun", [formOf("Haus", ["dative", "plural"])]);
	assert.deepEqual(trim(HAUS, village, dativePlural).rows.get("häusern")?.slice(2, 5), ["", "", "0:haus/1:sc"]);
});

test("leaves out phrases, word parts, other languages and broken lines", () => {
	const { rows, trimmer } = trim(
		HAUS,
		entry("z. B.", "adv", [{ glosses: ["e.g."] }]),
		entry("-heit", "suffix", [{ glosses: ["-hood"] }]),
		entry("Ge-", "prefix", [{ glosses: ["a prefix"] }]),
		JSON.stringify({ word: "house", pos: "noun", lang_code: "en", senses: [{ glosses: ["Haus"] }] }),
		"{ not json",
	);
	assert.deepEqual([...rows.keys()], ["haus"]);
	const { report } = trimmer.finish();
	assert.equal(report.phrases, 1);
	assert.equal(report.wordParts, 2);
	assert.equal(report.otherLanguage, 1);
	assert.equal(report.broken, 1);
});

test("keeps short forms with dots and apostrophes as Word keys", () => {
	const { rows } = trim(entry("usw.", "adv", [{ glosses: ["abbreviation of und so weiter"] }]), entry("geht's", "contraction", [{ glosses: ["contraction of geht es"] }]));
	assert.equal(rows.get("usw.")?.[2], "adv. | abbreviation of und so weiter");
	assert.equal(rows.get("geht's")?.[2], "contr. | contraction of geht es");
});

test("the last gloss of a nested meaning is kept; the same meaning comes once", () => {
	const { rows } = trim(entry("laufen", "verb", [{ glosses: ["to move", "to run"] }, { glosses: ["to run"] }, { glosses: ["to walk"] }]));
	assert.equal(rows.get("laufen")?.[2], "v. | to run | to walk");
});

test("at most 8 meanings a line, and long meanings are shortened", () => {
	const many = Array.from({ length: MAX_MEANINGS + 2 }, (_, index) => ({ glosses: [`meaning ${index + 1}`] }));
	const line = trim(entry("viel", "adj", many)).rows.get("viel")?.[2] ?? "";
	assert.equal(line.split(" | ").length, 1 + MAX_MEANINGS);
	assert.ok(!line.includes("meaning 9"));

	const brackets = "street; road (a way wide enough to be passable for vehicles, generally paved, in or outside a settlement)";
	assert.equal(trim(entry("Straße", "noun", [{ glosses: [brackets], tags: ["feminine"] }])).rows.get("straße")?.[2], "n. die | street; road");
	const long = "to be going; to be all right with dative for someone and predicate adjective in a particular way, idiomatically";
	const cut = trim(entry("gehen", "verb", [{ glosses: [long] }])).rows.get("gehen")?.[2] ?? "";
	assert.ok(cut.endsWith("…"));
	assert.ok(cut.length <= "v. | ".length + 80);
});

test("tabs, line breaks and | inside a meaning don't break the file", () => {
	const line = trim(entry("Tab", "noun", [{ glosses: ["one\ttwo\nthree | four"], tags: ["masculine"] }])).rows.get("tab")?.[2];
	assert.equal(line, "n. der | one two three four");
});

test("the rows are sorted by Word key", () => {
	const { rows } = trim(GEHEN, HAUS, entry("Apfel", "noun", [{ glosses: ["apple"], tags: ["masculine"] }]));
	assert.deepEqual([...rows.keys()], ["apfel", "gehen", "haus"]);
});
