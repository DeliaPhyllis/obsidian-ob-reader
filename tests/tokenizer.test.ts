// Automatic tests (自动测试) for the tokenizer. Run them with: npm test
//
// Each test() is one small check. It gives the tokenizer a sentence and
// says what must come out. Green ✔ = the rule works; red ✖ = something broke.

import { test } from "node:test";
import assert from "node:assert/strict";
import { tokenize, noDictionary, type HasWord, type WordRules } from "../src/words/tokenizer.ts";
import { DANISH, ENGLISH, GERMAN } from "../src/language-records.ts";

// A tiny pretend Dictionary for the rules that ask it (the real one comes in step 9).
const smallDictionary: HasWord = (word) => ["it's", "let's", "well-known", "twenty-one"].includes(word);

// Helper: only the Words, as Word keys. Plain text is left out.
function words(text: string, hasWord?: HasWord): string[] {
	return tokenize(text, hasWord)
		.filter((token) => token.word !== null)
		.map((token) => token.word ?? "");
}

// Helper: the pieces, as "written=word" (or just "written" for plain text).
function pieces(text: string): string[] {
	return tokenize(text).map((token) => (token.word === null ? token.text : `${token.text}=${token.word}`));
}

test("nothing is lost: the pieces put together give back the same text", () => {
	const text = "Don't worry! The U.S. teacher's COVID-19 notes (see https://obsidian.md) cost $3.50 — 中文 too.";
	assert.equal(tokenize(text).map((token) => token.text).join(""), text);
});

test("capitals don't matter (§8.1)", () => {
	assert.deepEqual(words("The THE the"), ["the", "the", "the"]);
});

test("the curly ’ becomes the straight ' (§8.2)", () => {
	assert.deepEqual(words("can’t can't"), ["can't", "can't"]);
});

test("short forms are one Word (§8.3)", () => {
	assert.deepEqual(words("Don't I'm won't"), ["don't", "i'm", "won't"]);
});

test("the owning 's is cut off, unless the Dictionary has the whole word (§8.4)", () => {
	assert.deepEqual(words("teacher's John's students'"), ["teacher", "john", "students"]);
	assert.deepEqual(pieces("teacher's"), ["teacher's=teacher"]); // shown whole, colored by "teacher"
	assert.deepEqual(words("it's let's", smallDictionary), ["it's", "let's"]);
});

test("hyphen words: one Word only if the Dictionary has it (§8.5)", () => {
	assert.deepEqual(words("cat-loving"), ["cat", "loving"]);
	assert.deepEqual(words("well-known twenty-one", smallDictionary), ["well-known", "twenty-one"]);
	assert.deepEqual(words("well-known"), ["well", "known"]); // no Dictionary yet
});

test("a long dash or a double hyphen always splits (§8.5)", () => {
	assert.deepEqual(words("door—he door -- he word--word"), ["door", "he", "door", "he", "word", "word"]);
});

test("anything with a digit is plain text (§8.6)", () => {
	assert.deepEqual(words("In 1990 the 3rd MP3 cost 50%"), ["in", "the", "cost"]);
	assert.deepEqual(pieces("COVID-19"), ["COVID=covid", "-19"]);
});

test("links, email addresses and Chinese are plain text (§8.6)", () => {
	assert.deepEqual(words("Go to https://www.wikipedia.org/wiki/Cat now"), ["go", "to", "now"]);
	assert.deepEqual(words("Visit www.example.com today"), ["visit", "today"]);
	assert.deepEqual(words("Write to peter.smith@example.com please"), ["write", "to", "please"]);
	assert.deepEqual(words("I love 中文 and 学习"), ["i", "love", "and"]);
});

test("a link's last dot belongs to the sentence", () => {
	assert.deepEqual(pieces("See https://obsidian.md."), ["See=see", " https://obsidian.md."]);
});

test("dotted short forms keep their dots (§8.7)", () => {
	assert.deepEqual(words("The U.S. and the U.K."), ["the", "u.s.", "and", "the", "u.k."]);
	assert.deepEqual(words("e.g. at 9 a.m."), ["e.g.", "at", "a.m."]);
	assert.deepEqual(words("Mr. Smith met Dr. Brown"), ["mr.", "smith", "met", "dr.", "brown"]);
});

test("a dot at the end of a sentence is not part of the Word", () => {
	assert.deepEqual(pieces("I like cats."), ["I=i", " ", "like=like", " ", "cats=cats", "."]);
});

test("words with accents are normal Words (§8.7)", () => {
	assert.deepEqual(words("a naïve café"), ["a", "naïve", "café"]);
});

test("old short forms keep their apostrophe", () => {
	assert.deepEqual(words("Tell 'em 'cause"), ["tell", "'em", "'cause"]);
});

test("Markdown leftovers like #tag give a plain # and a Word", () => {
	assert.deepEqual(pieces("a #tag"), ["a=a", " #", "tag=tag"]);
});

test("a line break (from a .md paragraph, step 9) is plain text between Words", () => {
	assert.deepEqual(pieces("vault\nwell-known\nteachers'"), ["vault=vault", "\n", "well=well", "-", "known=known", "\n", "teachers=teachers", "'"]);
});

// --- Stage 11 step 2 (spec §5): the Word rules come from the Language record ---
// (Every test above uses no rules, which means English's: ENGLISH_WORD_RULES in language-records.ts.)

// A made-up language's rules, only to see that the tokenizer follows what it's given.
const madeUpRules: WordRules = {
	shortForms: new Set(["usw", "nr"]),
	oldShortForms: new Set(["'s"]),
	owningS: false,
	apostropheShortForms: false,
};

function wordsWith(text: string, rules: WordRules, hasWord: HasWord = noDictionary): string[] {
	return tokenize(text, hasWord, rules)
		.filter((token) => token.word !== null)
		.map((token) => token.word ?? "");
}

test("English's rules, given by hand, cut exactly as no rules do", () => {
	const text = "Mr. Smith's dog, etc. Tell 'em it's well-known. Usw. Nr.";
	assert.deepEqual(wordsWith(text, ENGLISH.wordRules, smallDictionary), words(text, smallDictionary));
	assert.deepEqual(wordsWith(text, ENGLISH.wordRules), words(text));
});

test("short forms with a dot come from the rules", () => {
	assert.deepEqual(wordsWith("Usw. und Nr. 5, Mr. X", madeUpRules), ["usw.", "und", "nr.", "mr", "x"]);
});

test("old short forms with an apostrophe come from the rules", () => {
	assert.deepEqual(wordsWith("Tell 's Haus 'em", madeUpRules), ["tell", "'s", "haus", "em"]);
});

test("without the owning 's rule, the 's stays on the Word", () => {
	assert.deepEqual(wordsWith("the teacher's book", madeUpRules), ["the", "teacher's", "book"]);
});

// --- Stage 11 step 4 (spec §5): German ---

// A pretend German Dictionary: the short forms it has, written as the real one writes its keys.
const germanDictionary: HasWord = (word) => ["geht's", "gibt's", "hab'", "'s", "usw.", "z.b.", "straße"].includes(word);

// Helper: the pieces of a German text, as "written=word" (or just "written" for plain text).
function germanPieces(text: string, hasWord: HasWord = germanDictionary): string[] {
	return tokenize(text, hasWord, GERMAN.wordRules).map((token) => (token.word === null ? token.text : `${token.text}=${token.word}`));
}

test("German: one lowercase key, ä ö ü ß kept; „…“ and numbers are plain", () => {
	assert.deepEqual(germanPieces("„Das Haus“, sagte er. Die Straße 3."), [
		"„", "Das=das", " ", "Haus=haus", "“, ", "sagte=sagte", " ", "er=er", ". ", "Die=die", " ", "Straße=straße", " 3.",
	]);
	assert.deepEqual(wordsWith("Häuser ÄRGER", GERMAN.wordRules), ["häuser", "ärger"]);
});

test("German short forms with a dot are one Word: usw., Nr., z.B.", () => {
	assert.deepEqual(wordsWith("Äpfel, Birnen usw. Nr. 5, z.B. so, bzw. Dr. Ca. 3", GERMAN.wordRules), [
		"äpfel", "birnen", "usw.", "nr.", "z.b.", "so", "bzw.", "dr.", "ca.",
	]);
	// English's short forms aren't German's: "Mr." keeps its dot out; "etc." is in both.
	assert.deepEqual(wordsWith("Mr. X etc.", GERMAN.wordRules), ["mr", "x", "etc."]);
});

test("German: geht's is one Word when the Dictionary has it, else geht + plain 's", () => {
	assert.deepEqual(germanPieces("Wie geht's? Gibt’s das?"), ["Wie=wie", " ", "geht's=geht's", "? ", "Gibt’s=gibt's", " ", "das=das", "?"]);
	assert.deepEqual(germanPieces("So steht's."), ["So=so", " ", "steht=steht", "'s."]);
	// No Dictionary yet (it's still being read): the same cut, nothing lost.
	assert.deepEqual(germanPieces("Wie geht's?", noDictionary), ["Wie=wie", " ", "geht=geht", "'s?"]);
});

test("German: hab' takes its apostrophe in when the Dictionary has it", () => {
	assert.deepEqual(germanPieces("Ich hab' Zeit."), ["Ich=ich", " ", "hab'=hab'", " ", "Zeit=zeit", "."]);
	assert.deepEqual(germanPieces("Ich hab' Zeit.", noDictionary), ["Ich=ich", " ", "hab=hab", "' ", "Zeit=zeit", "."]);
	assert.deepEqual(germanPieces("Ich sag' nichts."), ["Ich=ich", " ", "sag=sag", "' ", "nichts=nichts", "."]);
});

test("German: 's alone is a short form of es; no owning 's", () => {
	assert.deepEqual(germanPieces("Wie geht 's?"), ["Wie=wie", " ", "geht=geht", " ", "'s='s", "?"]);
	assert.deepEqual(wordsWith("Peters Buch", GERMAN.wordRules), ["peters", "buch"]);
});

test("German: nothing is lost", () => {
	const text = "„Wie geht's?“, fragte er – usw. Ich hab' z.B. 3 Häuser gesehen. So steht's.";
	assert.equal(tokenize(text, germanDictionary, GERMAN.wordRules).map((token) => token.text).join(""), text);
	assert.equal(tokenize(text, noDictionary, GERMAN.wordRules).map((token) => token.text).join(""), text);
});

test("English is unchanged by German's apostrophe rule: don't, teacher's stay as before", () => {
	assert.deepEqual(pieces("Don't take the teacher's hat'"), [
		"Don't=don't", " ", "take=take", " ", "the=the", " ", "teacher's=teacher", " ", "hat=hat", "'",
	]);
});

// --- Stage 11.1 step 2 (spec §5): letters with dots inside, and Danish ---

// A pretend Dictionary with short forms that have dots inside, written as the real ones write their keys.
const dottedDictionary: HasWord = (word) => ["f.eks.", "bl.a.", "el.lign.", "osv.", "ph.d."].includes(word);

// Helper: the pieces of a Danish text, as "written=word" (or just "written" for plain text).
function danishPieces(text: string, hasWord: HasWord = dottedDictionary): string[] {
	return tokenize(text, hasWord, DANISH.wordRules).map((token) => (token.word === null ? token.text : `${token.text}=${token.word}`));
}

test("letters with dots inside are one Word when the Dictionary has them: f.eks., bl.a.", () => {
	assert.deepEqual(danishPieces("Frugt, f.eks. æbler, bl.a. røde."), [
		"Frugt=frugt", ", ", "f.eks.=f.eks.", " ", "æbler=æbler", ", ", "bl.a.=bl.a.", " ", "røde=røde", ".",
	]);
	// The longest the Dictionary has: "el.lign." is two pieces with dots.
	assert.deepEqual(wordsWith("Æbler el.lign. er godt.", DANISH.wordRules, dottedDictionary), ["æbler", "el.lign.", "er", "godt"]);
	// Capitals don't matter: "F.eks." at a sentence start is the same Word.
	assert.deepEqual(wordsWith("F.eks. her.", DANISH.wordRules, dottedDictionary), ["f.eks.", "her"]);
});

test("letters with dots inside: not in the Dictionary (or no Dictionary yet) → cut as before", () => {
	assert.deepEqual(danishPieces("Han kom.Hun gik."), ["Han=han", " ", "kom=kom", ".", "Hun=hun", " ", "gik=gik", "."]);
	assert.deepEqual(danishPieces("f.eks. her", noDictionary), ["f=f", ".", "eks=eks", ". ", "her=her"]);
	// A sentence end followed by a short form: "kom." isn't joined to "f.eks.".
	assert.deepEqual(wordsWith("Han kom.f.eks. her", DANISH.wordRules, dottedDictionary), ["han", "kom", "f.eks.", "her"]);
});

test("the dots rule is for every language: English Ph.D. is one Word when the Dictionary has it", () => {
	assert.deepEqual(words("She has a Ph.D. now.", dottedDictionary), ["she", "has", "a", "ph.d.", "now"]);
	// Without the Dictionary: as before 1.11.0.
	assert.deepEqual(words("She has a Ph.D. now."), ["she", "has", "a", "ph", "d", "now"]);
	assert.deepEqual(wordsWith("Ein Ph.D. usw.", GERMAN.wordRules, dottedDictionary), ["ein", "ph.d.", "usw."]);
});

test("Danish: æ ø å inside Words, »…« „…“ and numbers plain, short forms with a dot", () => {
	assert.deepEqual(danishPieces("»Øl!« sagde hun. Kl. 8"), ["»", "Øl=øl", "!« ", "sagde=sagde", " ", "hun=hun", ". ", "Kl.=kl.", " 8"]);
	assert.deepEqual(wordsWith("»Øl!« sagde hun. Kl. 8 i nr. 3, osv. dvs. ca. 5 kr.", DANISH.wordRules), [
		"øl", "sagde", "hun", "kl.", "i", "nr.", "osv.", "dvs.", "ca.", "kr.",
	]);
	assert.deepEqual(wordsWith("Blåbær på Ærø", DANISH.wordRules), ["blåbær", "på", "ærø"]);
	// "Mia." is a name: its dot stays out (it may end a sentence). "d.v.s." is single letters with dots.
	assert.deepEqual(wordsWith("Han så Mia. Det var d.v.s. godt.", DANISH.wordRules), ["han", "så", "mia", "det", "var", "d.v.s.", "godt"]);
});

test("Danish: no owning 's, and ta'r stays one Word", () => {
	assert.deepEqual(wordsWith("Peters bog og Jens' hus", DANISH.wordRules), ["peters", "bog", "og", "jens", "hus"]);
	assert.deepEqual(danishPieces("Han ta'r den."), ["Han=han", " ", "ta'r=ta'r", " ", "den=den", "."]);
});

test("Danish: nothing is lost", () => {
	const text = "„Hej!“ sagde han, f.eks. kl. 8 – bl.a. i Ærø's by. Han står tidligt op.";
	assert.equal(tokenize(text, dottedDictionary, DANISH.wordRules).map((token) => token.text).join(""), text);
	assert.equal(tokenize(text, noDictionary, DANISH.wordRules).map((token) => token.text).join(""), text);
});
