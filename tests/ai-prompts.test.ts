// Automatic tests for ai-prompts.ts: the two editable prompts and their placeholders (stage 7, spec §5).
// Run them with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	WORD_JSON_LINE,
	DEFAULT_SENTENCE_PROMPT,
	DEFAULT_WORD_PROMPT,
	NO_CONTEXT,
	NO_SENTENCE,
	fillPrompt,
	promptOrDefault,
	promptToSave,
} from "../src/tools/ai-prompts.ts";
import { buildTranslatePrompt } from "../src/tools/translate.ts";
import { buildPrompt } from "../src/tools/ask-ai.ts";
import { CHINESE_MEANINGS, DANISH, ENGLISH, ENGLISH_MEANINGS, GERMAN, meaningLanguageOf } from "../src/language-records.ts";

const FACTS = { word: "Peter", sentence: "Peter ran home.", context: "It was late. Peter ran home.", bookName: "Peter Pan" };

// --- fillPrompt (spec §5.2) ---

test("every placeholder is filled in, wherever it is and as often as it's there", () => {
	assert.equal(
		fillPrompt("{word}|{sentence}|{context}|{book}|{language}|{word}", FACTS, ENGLISH, CHINESE_MEANINGS),
		"Peter|Peter ran home.|It was late. Peter ran home.|Peter Pan|Simplified Chinese|Peter",
	);
});

test("anything else in {…} stays as typed", () => {
	assert.equal(fillPrompt("{Word} {words} {} {note} {word}", FACTS, ENGLISH, CHINESE_MEANINGS), "{Word} {words} {} {note} Peter");
});

test("the text put in isn't filled in again", () => {
	const facts = { ...FACTS, sentence: "Type {word} here." };
	assert.equal(fillPrompt("{sentence}", facts, ENGLISH, CHINESE_MEANINGS), "Type {word} here.");
	// And $ signs, which have a meaning in JavaScript's replace, are kept as they are.
	assert.equal(fillPrompt("{sentence}", { ...FACTS, sentence: "It cost $& $1." }, ENGLISH, CHINESE_MEANINGS), "It cost $& $1.");
});

test("without a book name, a line with {book} is left out", () => {
	const template = "A\nBook: {book}\nB";
	assert.equal(fillPrompt(template, { ...FACTS, bookName: null }, ENGLISH, CHINESE_MEANINGS), "A\nB");
	assert.equal(fillPrompt(template, { ...FACTS, bookName: "   " }, ENGLISH, CHINESE_MEANINGS), "A\nB", "an empty name is no name");
	assert.equal(fillPrompt(template, { ...FACTS, bookName: " Peter Pan " }, ENGLISH, CHINESE_MEANINGS), "A\nBook: Peter Pan\nB");
});

test("a left-out {book} line between two blank lines takes one of them along", () => {
	const facts = { ...FACTS, bookName: null };
	assert.equal(fillPrompt("A\n\nBook: {book}\n\nB", facts, ENGLISH, CHINESE_MEANINGS), "A\n\nB");
	// Under a text line, the blank line after it stays (✨'s default: "Sentence: …" then the gap).
	assert.equal(fillPrompt("A\nBook: {book}\n\nB", facts, ENGLISH, CHINESE_MEANINGS), "A\n\nB");
	// At the very start.
	assert.equal(fillPrompt("Book: {book}\n\nB", facts, ENGLISH, CHINESE_MEANINGS), "B");
});

test("Windows line ends and spaces around the whole prompt don't matter", () => {
	assert.equal(fillPrompt("\r\n  A {word}\r\nB\r\n\r\n", FACTS, ENGLISH, CHINESE_MEANINGS), "A Peter\nB");
});

test("stage 5: a Word without a Sentence is asked about alone", () => {
	const facts = { word: "Haus", sentence: "", context: "", bookName: null };
	assert.equal(fillPrompt("{word}|{sentence}|{context}", facts, GERMAN, CHINESE_MEANINGS), `Haus|${NO_SENTENCE}|${NO_CONTEXT}`);
	const lines = buildPrompt(facts, GERMAN, CHINESE_MEANINGS).split("\n");
	assert.ok(lines.includes("Word: Haus"));
	assert.ok(lines.includes("Sentence: (none: give the word's most usual meaning)"));
	assert.ok(!lines.some((line) => line.startsWith("Book:")));
});

// --- The defaults (spec §5.3) ---

test("the Word-meaning default has the placeholders, no language written by hand, and no JSON line", () => {
	const text = DEFAULT_WORD_PROMPT;
	for (const placeholder of ["{word}", "{sentence}", "{book}", "{language}", "{text language}", "{text language tips}", "{name kinds}"]) {
		assert.ok(text.includes(placeholder), placeholder);
	}
	assert.ok(!/Chinese|English|German|[\u4e00-\u9fff]/.test(text), "no language by hand");
	assert.ok(!text.includes("JSON"));
	assert.ok(WORD_JSON_LINE.startsWith("Reply with JSON only"));
	assert.ok(!/[\u4e00-\u9fff]/.test(WORD_JSON_LINE), "the JSON example is in no language");
});

test("the Sentence-translation default, filled in for an English book with Chinese Meanings", () => {
	const facts = { word: "run", sentence: "They run a small shop.", context: "In the town. They run a small shop.", bookName: null };
	assert.ok(!/Chinese|English|German|[\u4e00-\u9fff]/.test(DEFAULT_SENTENCE_PROMPT), "no language by hand");
	assert.equal(
		fillPrompt(DEFAULT_SENTENCE_PROMPT, facts, ENGLISH, CHINESE_MEANINGS),
		[
			"You help someone who speaks Simplified Chinese read English.",
			"",
			"Context:",
			"In the town. They run a small shop.",
			"",
			"Translate only this sentence into Simplified Chinese, so that it fits the context:",
			"They run a small shop.",
			"",
			"- Translate the meaning naturally, not word by word.",
			"- Give names their usual Simplified Chinese names.",
			"- Reply with the translation only: no quote marks, no notes, no English.",
		].join("\n"),
	);
});

test("🌐 uses your Sentence-translation prompt when you saved one", () => {
	const facts = { word: "run", sentence: "They run.", context: "They run.", bookName: null };
	assert.equal(buildTranslatePrompt(facts, ENGLISH, CHINESE_MEANINGS, "Into {language}, simply: {sentence}"), "Into Simplified Chinese, simply: They run.");
	assert.equal(buildTranslatePrompt(facts, ENGLISH, CHINESE_MEANINGS, ""), buildTranslatePrompt(facts, ENGLISH, CHINESE_MEANINGS));
});

// --- Stage 11 step 6 (spec §8): {text language} and {text language tips} ---

test("{text language} is the book's language; {text language tips} its lines, one per line", () => {
	assert.equal(fillPrompt("{text language}|{language}", FACTS, ENGLISH, CHINESE_MEANINGS), "English|Simplified Chinese");
	assert.equal(fillPrompt("{text language}|{language}", FACTS, GERMAN, CHINESE_MEANINGS), "German|Simplified Chinese");
	assert.equal(fillPrompt("A\n{text language tips}\nB", FACTS, GERMAN, CHINESE_MEANINGS), `A\n${GERMAN.askAiTips.join("\n")}\nB`);
	assert.equal(GERMAN.askAiTips.length, 3);
	// Like {book}: other spellings stay as typed.
	assert.equal(fillPrompt("{Text language} {text_language} {text language tip}", FACTS, GERMAN, CHINESE_MEANINGS), "{Text language} {text_language} {text language tip}");
});

test("without tips (English), a line with {text language tips} is left out, and a gap with it", () => {
	assert.deepEqual(ENGLISH.askAiTips, []);
	assert.equal(fillPrompt("A\n{text language tips}\nB", FACTS, ENGLISH, CHINESE_MEANINGS), "A\nB");
	assert.equal(fillPrompt("A\n\nTips: {text language tips}\n\nB", FACTS, ENGLISH, CHINESE_MEANINGS), "A\n\nB");
	assert.equal(fillPrompt("A\n{text language tips}", FACTS, ENGLISH, CHINESE_MEANINGS), "A");
});

test("{name kinds} and {language} come from the Meaning language", () => {
	assert.equal(fillPrompt("{language}: {name kinds}", FACTS, ENGLISH, CHINESE_MEANINGS), `Simplified Chinese: ${CHINESE_MEANINGS.nameKinds}`);
	assert.equal(fillPrompt("{language}: {name kinds}", FACTS, GERMAN, ENGLISH_MEANINGS), `English: ${ENGLISH_MEANINGS.nameKinds}`);
});

test("✨'s default prompt for a German Word with English Meanings: the three lines after the name line", () => {
	const facts = { word: "fängt", sentence: "Er fängt morgen an.", context: "Er fängt morgen an.", bookName: null };
	assert.equal(
		buildPrompt(facts, GERMAN, ENGLISH_MEANINGS),
		[
			"You help someone who speaks English read German.",
			"",
			"Word: fängt",
			"Sentence: Er fängt morgen an.",
			"",
			"Give the one meaning of the word that fits this sentence, in English.",
			"- Keep it short, like a dictionary entry: usually 1 to 4 English words.",
			"- Add its part of speech. Use one of: n. vi. vt. adj. adv. prep. conj. pron. num. int.",
			"- If the word is a name, give its usual English name, then its kind in brackets: person, place or organization. Like this: Martha (person), Copenhagen (place)",
			"- The book is in German, but it may have words or sentences in other languages. A word in another language still gets its meaning in English, and no German word.",
			'- If the word is part of a German separable verb (its other part is elsewhere in the sentence, like "fängt … an"), give the meaning of the whole verb, then the whole verb in brackets, like this: … (anfangen)',
			"- If the word is a German compound word, give its parts in brackets after the meaning, like this: … (Donau + Dampf + Schiff)",
			"- If the word is a German noun, start the meaning with its article and the noun, like this: das Haus: …",
			"",
			'Reply with JSON only, like this: {"pos": "vt.", "meaning": "…", "language": "en"}',
			'"language" is the two-letter code (ISO 639-1) of the language the word is in, in this sentence.',
		].join("\n"),
	);
	// With a book name: the Book line, as in English.
	assert.ok(buildPrompt({ ...facts, bookName: "Die Verwandlung" }, GERMAN, ENGLISH_MEANINGS).includes("\nBook: Die Verwandlung (it may"));
	// The German lines name no Meaning language: with Chinese Meanings they're the same.
	assert.ok(buildPrompt(facts, GERMAN, CHINESE_MEANINGS).includes(GERMAN.askAiTips.join("\n")));
	assert.ok(GERMAN.askAiTips.every((line) => !/Chinese|English|[\u4e00-\u9fff]/.test(line)));
});

test("🌐's default prompt for a German sentence with English Meanings", () => {
	const facts = { word: "Haus", sentence: "Das Haus ist alt.", context: "Wir wohnen hier. Das Haus ist alt.", bookName: null };
	assert.equal(
		buildTranslatePrompt(facts, GERMAN, ENGLISH_MEANINGS),
		[
			"You help someone who speaks English read German.",
			"",
			"Context:",
			"Wir wohnen hier. Das Haus ist alt.",
			"",
			"Translate only this sentence into English, so that it fits the context:",
			"Das Haus ist alt.",
			"",
			"- Translate the meaning naturally, not word by word.",
			"- Give names their usual English names.",
			"- Reply with the translation only: no quote marks, no notes, no German.",
		].join("\n"),
	);
});

// Stage 11.1 step 2 (spec §7): Danish's whole prompts, beside German's.
test("✨'s default prompt for a Danish Word with English Meanings: the three Danish lines", () => {
	const facts = { word: "står", sentence: "Han står tidligt op.", context: "Han står tidligt op.", bookName: null };
	assert.equal(
		buildPrompt(facts, DANISH, ENGLISH_MEANINGS),
		[
			"You help someone who speaks English read Danish.",
			"",
			"Word: står",
			"Sentence: Han står tidligt op.",
			"",
			"Give the one meaning of the word that fits this sentence, in English.",
			"- Keep it short, like a dictionary entry: usually 1 to 4 English words.",
			"- Add its part of speech. Use one of: n. vi. vt. adj. adv. prep. conj. pron. num. int.",
			"- If the word is a name, give its usual English name, then its kind in brackets: person, place or organization. Like this: Martha (person), Copenhagen (place)",
			"- The book is in Danish, but it may have words or sentences in other languages. A word in another language still gets its meaning in English, and no Danish word.",
			'- If the word is part of a Danish particle verb (a verb with a small word such as op, ud, med, af, which may stand apart in the sentence, like "står … op"), give the meaning of the whole verb, then the whole verb in brackets, like this: … (stå op)',
			"- If the word is a Danish compound word, give its parts in brackets after the meaning, like this: … (sommer + hus)",
			"- If the word is a Danish noun, start the meaning with its indefinite article and the noun's base form, like this: et hus: …",
			"",
			'Reply with JSON only, like this: {"pos": "vt.", "meaning": "…", "language": "en"}',
			'"language" is the two-letter code (ISO 639-1) of the language the word is in, in this sentence.',
		].join("\n"),
	);
	// The Danish lines name no Meaning language: with Chinese Meanings they're the same.
	assert.ok(buildPrompt(facts, DANISH, CHINESE_MEANINGS).includes(DANISH.askAiTips.join("\n")));
	assert.ok(DANISH.askAiTips.every((line) => !/Chinese|English|German|[\u4e00-\u9fff]/.test(line)));
	// German's prompt has German's lines only.
	assert.ok(!buildPrompt(facts, GERMAN, ENGLISH_MEANINGS).includes("Danish"));
});

test("🌐's default prompt for a Danish sentence with English Meanings", () => {
	const facts = { word: "huset", sentence: "Huset er gammelt.", context: "Vi bor her. Huset er gammelt.", bookName: null };
	assert.equal(
		buildTranslatePrompt(facts, DANISH, ENGLISH_MEANINGS),
		[
			"You help someone who speaks English read Danish.",
			"",
			"Context:",
			"Vi bor her. Huset er gammelt.",
			"",
			"Translate only this sentence into English, so that it fits the context:",
			"Huset er gammelt.",
			"",
			"- Translate the meaning naturally, not word by word.",
			"- Give names their usual English names.",
			"- Reply with the translation only: no quote marks, no notes, no Danish.",
		].join("\n"),
	);
});

test("any language can be the Meaning language: its English name, general name kinds, no form names", () => {
	assert.equal(meaningLanguageOf("zh"), CHINESE_MEANINGS);
	assert.equal(meaningLanguageOf("en"), ENGLISH_MEANINGS);
	const japanese = meaningLanguageOf("ja");
	assert.deepEqual(japanese, {
		code: "ja",
		askAiName: "Japanese",
		nameKinds: "person, place or organization, in Japanese",
		formKindNames: null,
	});
	const facts = { word: "Haus", sentence: "Das Haus ist alt.", context: "Das Haus ist alt.", bookName: null };
	const prompt = buildPrompt(facts, GERMAN, japanese);
	assert.ok(prompt.includes("in Japanese.\n- Keep it short, like a dictionary entry: usually 1 to 4 Japanese words."));
	assert.ok(prompt.includes("give its usual Japanese name, then its kind in brackets: person, place or organization, in Japanese\n"));
});

test("a prompt you typed is kept as typed: \"read English\" stays for a German Word (spec §8.1)", () => {
	const facts = { word: "Haus", sentence: "Das Haus ist alt.", context: "Das Haus ist alt.", bookName: null };
	const mine = "You help me read English.\nWord: {word}";
	assert.equal(buildPrompt(facts, GERMAN, CHINESE_MEANINGS, mine), 'You help me read English.\nWord: Haus\n\nReply with JSON only, like this: {"pos": "vt.", "meaning": "…", "language": "en"}\n"language" is the two-letter code (ISO 639-1) of the language the word is in, in this sentence.');
	assert.equal(buildTranslatePrompt(facts, GERMAN, CHINESE_MEANINGS, "Read {text language}: {sentence}"), "Read German: Das Haus ist alt.");
});

// --- What's saved (spec §5.4: empty = default) ---

test("the default text, or an empty box, is saved as \"\"; your own text as typed", () => {
	const standard = DEFAULT_SENTENCE_PROMPT;
	assert.equal(promptToSave(standard, standard), "");
	assert.equal(promptToSave(`\n${standard.replace(/\n/g, "\r\n")}  \n`, standard), "", "line ends and outer spaces don't count");
	assert.equal(promptToSave("   ", standard), "");
	const mine = `${standard}\n- Use very simple words.`;
	assert.equal(promptToSave(mine, standard), mine);
});

test("a saved prompt is used; \"\" (or only spaces) means the default", () => {
	assert.equal(promptOrDefault("", "DEFAULT"), "DEFAULT");
	assert.equal(promptOrDefault(" \n ", "DEFAULT"), "DEFAULT");
	assert.equal(promptOrDefault("Mine", "DEFAULT"), "Mine");
});
