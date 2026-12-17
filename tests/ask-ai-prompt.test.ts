// The "golden" test (金标准测试) for the Ask AI prompt (stage 3.5, spec §7).
//
// These two prompts were copied from Ob Reader 1.3.0's output BEFORE the Chinese Meaning language
// record was made. The prompt is what the AI company reads, so moving its lines into the record
// must not change a single letter. If this test fails, the prompt changed.
//
// Stage 7 (spec §5.3, §9): the prompt became an editable template with a default. WITHOUT a book
// name, the default filled in is still 1.3.0's prompt letter for letter. WITH a book name, the two
// book lines became one on purpose ("Book: … (it may be the real title; …)"), because only a line
// with {book} can be left out when the name isn't sent.
//
// Stage 11 step 6 (the human's decision): no language is written by hand in the default any more.
// Every language word is a placeholder ({language}, {text language}, {name kinds}), and the Meaning
// language is one setting. So the English prompt changed ON PURPOSE, in these lines only:
//   "You help a Chinese speaker read English."   → "You help someone who speaks Simplified Chinese read English."
//   "usually 1 to 4 Chinese words."              → "usually 1 to 4 Simplified Chinese words."
//   "give its usual Chinese name"                → "give its usual Simplified Chinese name"
//   the JSON example "经营"                       → "…"
// and one line was added after the name line (a word in another language still gets its meaning),
// and the fixed JSON lines ask for the word's "language", so Ob Reader can label a word from another
// language itself ("the" in a German book → "这（英语）"; the human's wish).
// buildPrompt takes the book's Language record (ENGLISH) and the Meaning language (CHINESE_MEANINGS).

import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPrompt } from "../src/tools/ask-ai.ts";
import { CHINESE_MEANINGS, ENGLISH } from "../src/language-records.ts";

const WITHOUT_BOOK = [
	"You help someone who speaks Simplified Chinese read English.",
	"",
	"Word: Toad",
	"Sentence: Toad was rich.",
	"",
	"Give the one meaning of the word that fits this sentence, in Simplified Chinese.",
	"- Keep it short, like a dictionary entry: usually 1 to 4 Simplified Chinese words.",
	"- Add its part of speech. Use one of: n. vi. vt. adj. adv. prep. conj. pron. num. int.",
	"- If the word is a name, give its usual Simplified Chinese name, then its kind in brackets: 人名, 地名 or 机构名. Like this: 玛莎（人名）, 哥本哈根（地名）",
	"- The book is in English, but it may have words or sentences in other languages. A word in another language still gets its meaning in Simplified Chinese, and no English word.",
	"",
	'Reply with JSON only, like this: {"pos": "vt.", "meaning": "…", "language": "en"}',
	'"language" is the two-letter code (ISO 639-1) of the language the word is in, in this sentence.',
].join("\n");

const WITH_BOOK = [
	"You help someone who speaks Simplified Chinese read English.",
	"",
	"Word: Toad",
	"Sentence: Toad was rich.",
	"Book: The Wind in the Willows (it may be the real title; ignore it if it looks random or wrong)",
	"",
	"Give the one meaning of the word that fits this sentence, in Simplified Chinese.",
	"- Keep it short, like a dictionary entry: usually 1 to 4 Simplified Chinese words.",
	"- Add its part of speech. Use one of: n. vi. vt. adj. adv. prep. conj. pron. num. int.",
	"- If the word is a name, give its usual Simplified Chinese name, then its kind in brackets: 人名, 地名 or 机构名. Like this: 玛莎（人名）, 哥本哈根（地名）",
	"- The book is in English, but it may have words or sentences in other languages. A word in another language still gets its meaning in Simplified Chinese, and no English word.",
	"",
	'Reply with JSON only, like this: {"pos": "vt.", "meaning": "…", "language": "en"}',
	'"language" is the two-letter code (ISO 639-1) of the language the word is in, in this sentence.',
].join("\n");

const FACTS = { word: "Toad", sentence: "Toad was rich.", context: "Toad was rich.", bookName: null };

test("golden: the Ask AI prompt for one Word, without the book name", () => {
	assert.equal(buildPrompt(FACTS, ENGLISH, CHINESE_MEANINGS), WITHOUT_BOOK);
	assert.equal(buildPrompt(FACTS, ENGLISH, CHINESE_MEANINGS, ""), WITHOUT_BOOK, "an empty saved prompt = the default");
});

test("golden: the Ask AI prompt for one Word, with the book name (one line since stage 7)", () => {
	assert.equal(buildPrompt({ ...FACTS, bookName: "The Wind in the Willows" }, ENGLISH, CHINESE_MEANINGS), WITH_BOOK);
});
