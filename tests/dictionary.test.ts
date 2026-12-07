// Automatic tests for the Dictionary (src/words/dictionary.ts) and the Word rules that ask it (spec §8).
// Run them with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { Dictionary, phoneticShown } from "../src/words/dictionary.ts";
import { tokenize } from "../src/words/tokenizer.ts";
import { cardMeanings } from "../src/words/meanings.ts";

// A small Dictionary file, written like the real dictionary-en-zh.tsv.
const TSV = [
	"word\tphonetic\ttranslation\ttag\texchange\tbnc\tfrq",
	"run\trʌn\tn. 跑, 赛跑\\nvi. 跑, 奔跑\tgk zk\tp:ran/0:run\t208\t202",
	"ran\træn\trun的过去式\t\t0:run/1:p\t\t",
	"don't\tdәunt\t(= do not)不要\\nn. 禁忌\t\t\t\t",
	"it's\tits\tit is的缩写, it has的缩写\t\t\t\t",
	"teacher\t'ti:tʃә\tn. 教师, 老师\tzk gk ielts\ts:teachers\t\t",
	"men's\tmenz\tn. 男式\t\t\t\t",
	"well-known\t\ta. 众所周知的, 有名的\tcet4 cet6\t\t\t",
	"mother-in-law\t\tn. 婆母, 岳母\t\t\t\t",
	"cat\tkæt\tn. 猫\t\t\t\t",
	"loving\t'lʌviŋ\ta. 爱的\t\t\t\t",
].join("\n");
const dictionary = new Dictionary(TSV);

// Helper: only the Words, as Word keys.
function words(text: string, hasWord = (word: string) => dictionary.has(word)): string[] {
	return tokenize(text, hasWord)
		.filter((token) => token.word !== null)
		.map((token) => token.word ?? "");
}

test("phonetics are shown between slashes; none = nothing, never //", () => {
	assert.equal(phoneticShown("rʌn"), "/rʌn/");
	assert.equal(phoneticShown("ә'geinst"), "/ә'geinst/");
	assert.equal(phoneticShown(""), "");
	assert.equal(phoneticShown("  "), "");
	// ECDICT rows that already have slashes or brackets at the edge
	assert.equal(phoneticShown("/'klæsis/"), "/'klæsis/");
	assert.equal(phoneticShown("/ 'krɔ:s'pɔləneit"), "/'krɔ:s'pɔləneit/");
	assert.equal(phoneticShown("[ˈɔ:ltmən"), "/ˈɔ:ltmən/");
	assert.equal(phoneticShown("[ ˈdʒeɪwɔːkə(r) ]"), "/ˈdʒeɪwɔːkə(r)/");
	// A slash inside stays (it's "or" between two ways to say it)
	assert.equal(phoneticShown("dai'estrəs/-truəl"), "/dai'estrəs/-truəl/");
});

test("the Dictionary knows its Words, and nothing else", () => {
	assert.equal(dictionary.size, 10);
	assert.ok(dictionary.has("run"));
	assert.ok(dictionary.has("well-known"));
	assert.ok(!dictionary.has("cryptocurrency"));
	assert.ok(!dictionary.has("word")); // the header line isn't a Word
	assert.ok(!dictionary.has("Run")); // the tokenizer always asks with a Word key (small letters)
});

test("a lookup gives the phonetics, the meaning lines and the exam tags in card order", () => {
	assert.deepEqual(dictionary.lookup("run"), {
		word: "run",
		phonetic: "rʌn",
		meaningLines: ["n. 跑, 赛跑", "vi. 跑, 奔跑"],
		examTags: ["zk", "gk"], // 中考 before 高考, whatever order ECDICT wrote them in
		exchange: "p:ran/0:run",
	});
	assert.deepEqual(dictionary.lookup("well-known")?.phonetic, "");
	assert.deepEqual(dictionary.lookup("ran")?.meaningLines, ["run的过去式"]);
});

test("a Word that isn't in the Dictionary: null", () => {
	assert.equal(dictionary.lookup("cryptocurrency"), null);
});

test("an empty Dictionary (no file) knows no Words", () => {
	const empty = new Dictionary();
	assert.equal(empty.size, 0);
	assert.equal(empty.lookup("run"), null);
});

test("short forms in the Dictionary stay whole: don't, it's (§8.3)", () => {
	assert.deepEqual(words("Don't worry, it's fine"), ["don't", "worry", "it's", "fine"]);
	assert.deepEqual(words("It’s"), ["it's"]); // the curly ’ too
});

test("the owning 's is cut off, unless the Dictionary has the whole word (§8.4)", () => {
	assert.deepEqual(words("The teacher's book"), ["the", "teacher", "book"]);
	assert.deepEqual(words("men's shoes"), ["men's", "shoes"]); // ECDICT has "men's" (男式)
});

test("a hyphen word is one Word only if the Dictionary has it (§8.5)", () => {
	assert.deepEqual(words("a well-known cat-loving man"), ["a", "well-known", "cat", "loving", "man"]);
	assert.deepEqual(words("Well-Known"), ["well-known"]); // capitals don't matter
	assert.deepEqual(words("my mother-in-law's car"), ["my", "mother-in-law", "car"]);
});

// The real dictionary-en-zh.tsv, if it has been made ("npm run dictionary"). Git doesn't keep it,
// so this test is skipped where the file isn't there.
const REAL_FILE = new URL("../dictionaries/dictionary-en-zh.tsv", import.meta.url);
test("the real Dictionary: the step 9 check words", { skip: !existsSync(REAL_FILE) }, () => {
	const real = new Dictionary(readFileSync(REAL_FILE, "utf8"));
	assert.ok(real.size > 390000);
	assert.equal(real.lookup("run")?.phonetic, "rʌn");
	assert.ok(real.lookup("ran")?.meaningLines.some((line) => line.includes("run的过去式")));
	const hasWord = (word: string) => real.has(word);
	assert.deepEqual(
		words("Don't run, it's the teacher's well-known cat-loving cryptocurrency", hasWord),
		["don't", "run", "it's", "the", "teacher", "well-known", "cat", "loving", "cryptocurrency"],
	);
	assert.equal(real.lookup("cryptocurrency"), null);
});

test("a meaning line ending in the characters \\r\\n (ECDICT's row for \"a\") loses the \\r", () => {
	const odd = new Dictionary(["word\tphonetic\ttranslation", "a\tei\t一个; 第一的\\r\\nart. [计] 累加器"].join("\n"));
	assert.deepEqual(odd.lookup("a")?.meaningLines, ["一个; 第一的", "art. [计] 累加器"]);
});

test("the real Dictionary: run's buttons (step 10)", { skip: !existsSync(REAL_FILE) }, () => {
	const real = new Dictionary(readFileSync(REAL_FILE, "utf8"));
	const run = cardMeanings(real.lookup("run")?.meaningLines ?? []);
	assert.equal(
		run.lines.reduce((sum, line) => sum + line.pieces.length, 0),
		29,
	);
	const vt = run.lines.find((line) => line.label === "vt.");
	assert.equal(vt?.pieces.indexOf("经营"), 6); // 7th: one click on "+6" shows it
});
