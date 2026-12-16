// Automatic tests for ai-prompts.ts: the two editable prompts and their placeholders (stage 7, spec §5).
// Run them with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	WORD_JSON_LINE,
	defaultSentencePrompt,
	defaultWordPrompt,
	fillPrompt,
	promptOrDefault,
	promptToSave,
} from "../src/tools/ai-prompts.ts";
import { buildTranslatePrompt } from "../src/tools/translate.ts";
import { CHINESE_MEANINGS } from "../src/language-records.ts";

const FACTS = { word: "Peter", sentence: "Peter ran home.", context: "It was late. Peter ran home.", bookName: "Peter Pan" };

// --- fillPrompt (spec §5.2) ---

test("every placeholder is filled in, wherever it is and as often as it's there", () => {
	assert.equal(
		fillPrompt("{word}|{sentence}|{context}|{book}|{language}|{word}", FACTS, CHINESE_MEANINGS),
		"Peter|Peter ran home.|It was late. Peter ran home.|Peter Pan|Simplified Chinese|Peter",
	);
});

test("anything else in {…} stays as typed", () => {
	assert.equal(fillPrompt("{Word} {words} {} {note} {word}", FACTS, CHINESE_MEANINGS), "{Word} {words} {} {note} Peter");
});

test("the text put in isn't filled in again", () => {
	const facts = { ...FACTS, sentence: "Type {word} here." };
	assert.equal(fillPrompt("{sentence}", facts, CHINESE_MEANINGS), "Type {word} here.");
	// And $ signs, which have a meaning in JavaScript's replace, are kept as they are.
	assert.equal(fillPrompt("{sentence}", { ...FACTS, sentence: "It cost $& $1." }, CHINESE_MEANINGS), "It cost $& $1.");
});

test("without a book name, a line with {book} is left out", () => {
	const template = "A\nBook: {book}\nB";
	assert.equal(fillPrompt(template, { ...FACTS, bookName: null }, CHINESE_MEANINGS), "A\nB");
	assert.equal(fillPrompt(template, { ...FACTS, bookName: "   " }, CHINESE_MEANINGS), "A\nB", "an empty name is no name");
	assert.equal(fillPrompt(template, { ...FACTS, bookName: " Peter Pan " }, CHINESE_MEANINGS), "A\nBook: Peter Pan\nB");
});

test("a left-out {book} line between two blank lines takes one of them along", () => {
	const facts = { ...FACTS, bookName: null };
	assert.equal(fillPrompt("A\n\nBook: {book}\n\nB", facts, CHINESE_MEANINGS), "A\n\nB");
	// Under a text line, the blank line after it stays (✨'s default: "Sentence: …" then the gap).
	assert.equal(fillPrompt("A\nBook: {book}\n\nB", facts, CHINESE_MEANINGS), "A\n\nB");
	// At the very start.
	assert.equal(fillPrompt("Book: {book}\n\nB", facts, CHINESE_MEANINGS), "B");
});

test("Windows line ends and spaces around the whole prompt don't matter", () => {
	assert.equal(fillPrompt("\r\n  A {word}\r\nB\r\n\r\n", FACTS, CHINESE_MEANINGS), "A Peter\nB");
});

// --- The defaults (spec §5.3) ---

test("the Word-meaning default has the placeholders, the record's lines and no JSON line", () => {
	const text = defaultWordPrompt(CHINESE_MEANINGS);
	for (const placeholder of ["{word}", "{sentence}", "{book}", "{language}"]) assert.ok(text.includes(placeholder), placeholder);
	assert.ok(text.includes(CHINESE_MEANINGS.askAi.nameLine));
	assert.ok(text.includes(CHINESE_MEANINGS.askAi.meaningSize));
	assert.ok(!text.includes("JSON"));
	assert.ok(WORD_JSON_LINE.startsWith("Reply with JSON only"));
});

test("the Sentence-translation default, filled in, is step 1's prompt", () => {
	const facts = { word: "run", sentence: "They run a small shop.", context: "In the town. They run a small shop.", bookName: null };
	assert.equal(
		fillPrompt(defaultSentencePrompt(CHINESE_MEANINGS), facts, CHINESE_MEANINGS),
		[
			"You help a Chinese speaker read English.",
			"",
			"Context:",
			"In the town. They run a small shop.",
			"",
			"Translate only this sentence into Simplified Chinese, so that it fits the context:",
			"They run a small shop.",
			"",
			"- Translate the meaning naturally, not word by word.",
			"- Give names their usual Chinese names.",
			"- Reply with the translation only: no quote marks, no notes, no English.",
		].join("\n"),
	);
});

test("🌐 uses your Sentence-translation prompt when you saved one", () => {
	const facts = { word: "run", sentence: "They run.", context: "They run.", bookName: null };
	assert.equal(buildTranslatePrompt(facts, CHINESE_MEANINGS, "Into {language}, simply: {sentence}"), "Into Simplified Chinese, simply: They run.");
	assert.equal(buildTranslatePrompt(facts, CHINESE_MEANINGS, ""), buildTranslatePrompt(facts, CHINESE_MEANINGS));
});

// --- What's saved (spec §5.4: empty = default) ---

test("the default text, or an empty box, is saved as \"\"; your own text as typed", () => {
	const standard = defaultSentencePrompt(CHINESE_MEANINGS);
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
