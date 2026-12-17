// Automatic tests for the Wiktionary trimming rules (scripts/wiktionary-trim.ts, stage 11 step 1).
// The entries are made up, written in kaikki.org's shape (one JSON object per line), so the tests
// don't need the real 1 GB file. Run them with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_MEANINGS, WIKTIONARY_LANGUAGES, WiktionaryTrim, kindsOf } from "../scripts/wiktionary-trim.ts";
import { readExchange } from "../src/words/word-forms.ts";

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

test("a form of two Base forms: both, the second in a '+:' part; German keeps the file's order", () => {
	const liebe = [
		entry("liebe", "adj", [formOf("lieb", ["feminine", "nominative", "strong"])]),
		entry("liebe", "verb", [formOf("lieben", ["first-person", "present"])]),
		entry("lieb", "adj", [{ glosses: ["dear"] }]),
		// More meanings than lieb, but German doesn't sort by meanings: lieb stays first, as in 1.10.0.
		entry("lieben", "verb", [{ glosses: ["to love"] }, { glosses: ["to like"] }, { glosses: ["to make love"] }]),
	];
	const { rows, trimmer } = trim(...liebe);
	assert.equal(rows.get("liebe")?.[4], "0:lieb/1:f/+:lieben:n");
	assert.equal(trimmer.finish().report.rowsWithMoreBaseForms, 1);
});

test("every Base form gets its own w: (the second at the end of its '+:' part)", () => {
	const hausen = entry("hausen", "verb", [{ glosses: ["to dwell"] }]);
	const hauen = entry("hauen", "verb", [{ glosses: ["to hit"] }, { glosses: ["to chop"] }]);
	const haus = [entry("haus", "verb", [formOf("hausen", ["imperative", "singular"])]), entry("haus", "verb", [formOf("hauen", ["dialectal"])])];
	assert.equal(trim(HAUS, hausen, hauen, ...haus).rows.get("haus")?.[4], "0:hausen/1:m/w:haus/+:hauen::haus");
	// No kinds but a w: → the empty kinds place stays: "+:hausen::haus".
	const plain = [entry("haus", "verb", [formOf("hauen", ["dialectal"])]), entry("haus", "verb", [formOf("hausen", ["dialectal"])])];
	assert.equal(trim(HAUS, hausen, hauen, ...plain).rows.get("haus")?.[4], "0:hauen/w:haus/+:hausen::haus");
});

test("a Base form with / or : in it is never written (it would break the exchange column)", () => {
	const odd = entry("a/b", "noun", [{ glosses: ["odd"] }]);
	const form = entry("abs", "noun", [formOf("a/b", ["plural"])]);
	assert.equal(trim(odd, form).rows.has("abs"), false);
});

test("readExchange reads the first Base form of a new row and skips the rest, as 1.10.0's did", () => {
	// 1.10.0's reader (src/words/word-forms.ts before stage 11.1 step 3) read the "0:" "1:" "w:"
	// parts the same way: a German file made with every Base form still works in 1.10.0.
	// (Since step 3 the "+:" parts are readMoreBaseForms's: tests/word-forms.test.ts.)
	assert.deepEqual(readExchange("0:lieben/1:n/+:lieb:f"), { base: "lieben", kinds: ["present-tense"], written: null });
	assert.deepEqual(readExchange("0:hauen/w:haus/+:hausen:m:haus"), { base: "hauen", kinds: [], written: "haus" });
	// Danish's new letters (b, v): 1.10.0 skipped them (never a wrong kind); since step 3 they're read.
	assert.deepEqual(readExchange("0:spise/1:vc"), { base: "spise", kinds: ["passive", "case-form"], written: null });
});

// --- Danish (stage 11.1) ---

const DANISH = WIKTIONARY_LANGUAGES.da!;

function danishEntry(word: string, pos: string, senses: Sense[], extra: Record<string, unknown> = {}): string {
	return JSON.stringify({ word, pos, lang_code: "da", lang: "Danish", senses, ...extra });
}
function trimDanish(...lines: string[]): Map<string, string[]> {
	const trimmer = new WiktionaryTrim(DANISH);
	for (const line of lines) trimmer.addLine(line);
	const rows = new Map<string, string[]>();
	for (const line of trimmer.finish().text.split("\n").slice(1)) {
		if (line === "") continue;
		const columns = line.split("\t");
		rows.set(columns[0] ?? "", columns);
	}
	return rows;
}

const HUS = danishEntry("hus", "noun", [{ glosses: ["house"], tags: ["neuter"] }, { glosses: ["building"], tags: ["neuter"] }]);
const SPISE = [danishEntry("spise", "noun", [{ glosses: ["food"], tags: ["common-gender"] }]), danishEntry("spise", "verb", [{ glosses: ["to eat"] }])];

test("Danish: en / et for common gender / neuter, en/et for both; other languages' lines left out", () => {
	const rows = trimDanish(
		HUS,
		danishEntry("bil", "noun", [{ glosses: ["car, automobile"], tags: ["common-gender"] }]),
		danishEntry("lav", "noun", [{ glosses: ["lichen"], tags: ["common-gender", "neuter"] }]),
		entry("Haus", "noun", [{ glosses: ["house"], tags: ["neuter"] }]),
	);
	assert.equal(rows.get("hus")?.[2], "n. et | house | building");
	assert.equal(rows.get("bil")?.[2], "n. en | car, automobile");
	assert.equal(rows.get("lav")?.[2], "n. en/et | lichen");
	assert.equal(rows.has("haus"), false);
});

test("Danish nouns: definite form, plural, case form, and together", () => {
	const rows = trimDanish(
		HUS,
		danishEntry("huset", "noun", [formOf("hus", ["definite", "neuter", "singular"])]),
		danishEntry("huse", "noun", [formOf("hus", ["indefinite", "neuter", "plural"])]),
		danishEntry("husene", "noun", [formOf("hus", ["definite", "plural"])]),
		danishEntry("husets", "noun", [formOf("hus", ["definite", "genitive", "neuter", "singular"])]),
	);
	assert.equal(rows.get("huset")?.[4], "0:hus/1:b");
	assert.equal(rows.get("huse")?.[4], "0:hus/1:s");
	assert.equal(rows.get("husene")?.[4], "0:hus/1:sb");
	assert.equal(rows.get("husets")?.[4], "0:hus/1:bc");
});

test("Danish verbs: passive; a form of the same Base form as a noun and a verb is one Base form", () => {
	assert.deepEqual(kindsOf("verb", ["passive"]), ["passive"]);
	assert.deepEqual(kindsOf("verb", ["passive", "present"]), ["present-tense", "passive"]);
	assert.deepEqual(kindsOf("verb", ["passive", "past"]), ["past-tense", "passive"]);
	assert.deepEqual(kindsOf("verb", ["infinitive", "passive"]), ["passive"]);
	assert.deepEqual(kindsOf("verb", ["definite", "participle", "past", "singular"]), ["past-participle"]);
	const rows = trimDanish(
		...SPISE,
		danishEntry("spises", "noun", [formOf("spise", ["common-gender", "genitive", "indefinite", "singular"])]),
		danishEntry("spises", "verb", [formOf("spise", ["passive"])]),
		danishEntry("spiser", "noun", [formOf("spise", ["common-gender", "indefinite", "plural"])]),
		danishEntry("spiser", "verb", [formOf("spise", ["present"])]),
	);
	assert.equal(rows.get("spises")?.[4], "0:spise/1:vc");
	assert.equal(rows.get("spiser")?.[4], "0:spise/1:ns");
});

test("a noun's definite tag is a definite form only in a language that shows 'the' by an ending", () => {
	assert.deepEqual(kindsOf("noun", ["definite", "neuter", "singular"], DANISH), ["definite-form"]); // huset
	// German "der Geimpfte" (a noun made from an adjective): no new kind, as in 1.10.0.
	assert.deepEqual(kindsOf("noun", ["definite", "masculine", "nominative", "singular"], GERMAN), []);
	assert.deepEqual(kindsOf("noun", ["definite", "plural"], GERMAN), ["plural"]);
});

test("Danish adjectives: neuter, definite, plural, attributive → inflected form", () => {
	assert.deepEqual(kindsOf("adj", ["neuter", "singular"]), ["inflected-form"]); // stort
	assert.deepEqual(kindsOf("adj", ["attributive", "definite", "plural", "singular"]), ["inflected-form"]); // smukke
	assert.deepEqual(kindsOf("adj", ["plural"]), ["inflected-form"]);
	assert.deepEqual(kindsOf("adj", ["definite", "singular", "superlative"]), ["superlative", "inflected-form"]); // største
	assert.deepEqual(kindsOf("adj", ["comparative"]), ["comparative"]); // større
});

test("Danish læste: læse (2 meanings) before læst (1), though the file lists læst first", () => {
	const rows = trimDanish(
		danishEntry("læste", "noun", [formOf("læst", ["common-gender", "indefinite", "plural"])]),
		danishEntry("læste", "verb", [formOf("læse", ["past"]), formOf("læse", ["definite", "participle", "past", "singular"])]),
		danishEntry("læst", "noun", [{ glosses: ["last (piece of wood used for shaping shoes)"], tags: ["common-gender"] }]),
		danishEntry("læse", "verb", [{ glosses: ["to read"] }, { glosses: ["to study formally"] }]),
	);
	assert.equal(rows.get("læste")?.[4], "0:læse/1:pd/+:læst:s");
});

test("Danish: only the meanings for the form's part of speech count; as many: the file's order", () => {
	const laver = [
		danishEntry("laver", "noun", [formOf("lav", ["common-gender", "indefinite", "plural"])]),
		danishEntry("laver", "verb", [formOf("lave", ["present"])]),
		// lav has 3 meanings in all, but only 1 as a noun; lave has 2 as a verb: lave first.
		danishEntry("lav", "noun", [{ glosses: ["lichen"], tags: ["common-gender"] }]),
		danishEntry("lav", "adj", [{ glosses: ["low"] }, { glosses: ["base"] }]),
		danishEntry("lave", "verb", [{ glosses: ["to make"] }, { glosses: ["to do"] }]),
	];
	assert.equal(trimDanish(...laver).get("laver")?.[4], "0:lave/1:n/+:lav:s");
	const tie = [...laver.slice(0, 2), danishEntry("lav", "noun", [{ glosses: ["lichen"] }, { glosses: ["guild"] }]), laver[4]!];
	assert.equal(trimDanish(...tie).get("laver")?.[4], "0:lav/1:s/+:lave:n");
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
