// Automatic tests for translate.ts (stage 7, spec §3, §4): the context, the prompt, reading the
// reply, the key. No test goes on the internet: every reply here is made up.
// Run them with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTranslatePrompt, contextAround, readTranslation, translateKey } from "../src/tools/translate.ts";
import { KeptAnswers } from "../src/tools/ask-ai-memory.ts";
import type { TranslateState } from "../src/tools/translate.ts";
import { CHINESE_MEANINGS, ENGLISH, meaningLanguageOf } from "../src/language-records.ts";

// A reply the way DeepSeek writes it, with this text as the AI's own words.
function reply(content: string): string {
	return JSON.stringify({ choices: [{ message: { role: "assistant", content } }] });
}

// --- The context (spec §4.2) ---

test("a short paragraph is the whole context", () => {
	const paragraph = "They run a small shop. It sells bread.";
	assert.equal(contextAround(paragraph, "It sells bread."), paragraph);
	assert.equal(contextAround(`  ${paragraph}  `, "It sells bread."), paragraph);
});

test("a long paragraph is cut around the sentence, at spaces, with …", () => {
	const before = "word ".repeat(400).trim(); // 1,999 characters
	const after = "more ".repeat(400).trim();
	const sentence = "He opened the door.";
	const paragraph = `${before} ${sentence} ${after}`;
	const context = contextAround(paragraph, sentence, 200);
	assert.ok(context.includes(sentence));
	assert.ok(context.startsWith("… word"), context);
	assert.ok(context.endsWith("more …"), context);
	assert.ok(context.length <= 200 + 4, `${context.length}`); // the "… " and " …" come on top
	// No half words at the cuts.
	const whole = new Set(["…", "word", "more", "He", "opened", "the", "door."]);
	assert.ok(context.split(" ").every((piece) => whole.has(piece)), context);
	// The sentence is about in the middle.
	const at = context.indexOf(sentence);
	assert.ok(at > 60 && at < 120, `${at}`);
});

test("a sentence at the start or the end of a long paragraph: cut on one side only", () => {
	const rest = "word ".repeat(100).trim();
	const sentence = "First things first.";
	const atStart = contextAround(`${sentence} ${rest}`, sentence, 100);
	assert.ok(atStart.startsWith(sentence), atStart);
	assert.ok(atStart.endsWith(" …"), atStart);
	const atEnd = contextAround(`${rest} ${sentence}`, sentence, 100);
	assert.ok(atEnd.startsWith("… "), atEnd);
	assert.ok(atEnd.endsWith(sentence), atEnd);
});

test("the default limit is about 2,000 characters", () => {
	const paragraph = `${"a ".repeat(3000)}The end.`;
	const context = contextAround(paragraph, "The end.");
	assert.ok(context.length <= 2004 && context.length > 1900, `${context.length}`);
	assert.ok(context.endsWith("The end."));
});

test("a comic page: the Bubbles one per line, cut the same way when very long", () => {
	const page = ["Where is he?", "He went to the mine. Both of them did.", "Then we follow."].join("\n");
	assert.equal(contextAround(page, "He went to the mine. Both of them did."), page);
	const longPage = [...Array.from({ length: 60 }, (_, i) => `Bubble number ${i} says hello.`), "The last one."].join("\n");
	const context = contextAround(longPage, "The last one.", 300);
	assert.ok(context.startsWith("… "), context);
	assert.ok(context.endsWith("The last one."), context);
	assert.ok(context.includes("\n"), "the lines stay lines");
});

test("a sentence longer than the limit is its own context; one not found gets the start", () => {
	const sentence = "x".repeat(50);
	assert.equal(contextAround(`${"y ".repeat(100)}${sentence}`, sentence, 40), sentence);
	const context = contextAround("one two three four five six seven", "nowhere", 15);
	assert.ok(context.startsWith("one"), context);
	assert.ok(context.endsWith(" …"), context);
});

// --- The prompt (spec §5.3, the first draft) ---

test("the translation prompt, without a book name", () => {
	const prompt = buildTranslatePrompt(
		{ sentence: "They run a small shop.", context: "In the town. They run a small shop.", word: "run", bookName: null },
		ENGLISH,
		CHINESE_MEANINGS,
	);
	assert.equal(
		prompt,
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

test("the translation prompt, with a book name: one Book line", () => {
	const prompt = buildTranslatePrompt(
		{ sentence: "Hello.", context: "Hello.", word: "hello", bookName: " The Wind in the Willows " },
		ENGLISH,
		CHINESE_MEANINGS,
	);
	assert.ok(
		prompt.includes(
			"Hello.\n\nBook: The Wind in the Willows (it may be the real title; ignore it if it looks random or wrong)\n\nTranslate only",
		),
		prompt,
	);
	// An empty name is no name.
	const none = buildTranslatePrompt({ sentence: "Hello.", context: "Hello.", word: "hello", bookName: "  " }, ENGLISH, CHINESE_MEANINGS);
	assert.ok(!none.includes("Book:"));
});

test("the prompt follows the Meaning language setting (stage 11 step 6)", () => {
	const facts = { sentence: "Hi.", context: "Hi.", word: "hi", bookName: null };
	const prompt = buildTranslatePrompt(facts, ENGLISH, meaningLanguageOf("fr"));
	assert.ok(prompt.startsWith("You help someone who speaks French read English."));
	assert.ok(prompt.includes("into French, so that"));
	assert.ok(prompt.includes("- Give names their usual French names."));
});

// --- Reading the reply (spec §4.3) ---

test("a plain translation is read as it is, trimmed", () => {
	assert.deepEqual(readTranslation(200, reply("  他们在镇上经营着一家小店。\n")), { ok: true, text: "他们在镇上经营着一家小店。" });
});

test("``` … ``` and quote marks around the whole reply are taken off", () => {
	assert.deepEqual(readTranslation(200, reply("```\n你好。\n```")), { ok: true, text: "你好。" });
	assert.deepEqual(readTranslation(200, reply("```text\n你好。\n```")), { ok: true, text: "你好。" });
	assert.deepEqual(readTranslation(200, reply("“你好。”")), { ok: true, text: "你好。" });
	assert.deepEqual(readTranslation(200, reply('"你好。"')), { ok: true, text: "你好。" });
	assert.deepEqual(readTranslation(200, reply("「你好。」")), { ok: true, text: "你好。" });
});

test("quote marks inside a translation stay", () => {
	const text = "他说：“走吧。”然后离开了。";
	assert.deepEqual(readTranslation(200, reply(text)), { ok: true, text });
	const two = "“走吧，”他说，“现在。”";
	assert.deepEqual(readTranslation(200, reply(two)), { ok: true, text: two });
});

test("an empty or unreadable reply is a strange reply", () => {
	const strange = { ok: false, problem: { kind: "strange-reply" } };
	assert.deepEqual(readTranslation(200, reply("   ")), strange);
	assert.deepEqual(readTranslation(200, reply("“”")), strange);
	assert.deepEqual(readTranslation(200, "not JSON"), strange);
	assert.deepEqual(readTranslation(200, JSON.stringify({ choices: [] })), strange);
});

test("errors are ✨'s problems", () => {
	assert.deepEqual(readTranslation(401, "{}"), { ok: false, problem: { kind: "wrong-key", status: 401 } });
	assert.deepEqual(readTranslation(402, "{}"), { ok: false, problem: { kind: "no-balance" } });
	assert.deepEqual(readTranslation(429, ""), { ok: false, problem: { kind: "too-many" } });
	assert.deepEqual(readTranslation(503, ""), { ok: false, problem: { kind: "server", status: 503 } });
});

// --- The key and the kept translations (spec §3.3) ---

test("the key: the same sentence in another context is another translation", () => {
	assert.equal(translateKey("He ran.", "A. He ran."), translateKey("He ran.", "A. He ran."));
	assert.notEqual(translateKey("He ran.", "A. He ran."), translateKey("He ran.", "B. He ran."));
	assert.notEqual(translateKey("He ran.", "x"), translateKey("He ran. x", ""));
});

test("translations are kept in a KeptAnswers store of their own kind", () => {
	const kept = new KeptAnswers<TranslateState>(2);
	kept.set(translateKey("a", "a"), { kind: "answer", text: "甲" });
	kept.set(translateKey("b", "b"), { kind: "asking" });
	kept.set(translateKey("c", "c"), { kind: "answer", text: "丙" });
	assert.equal(kept.size, 2);
	assert.equal(kept.has(translateKey("a", "a")), false); // the oldest is forgotten
	assert.deepEqual(kept.get(translateKey("c", "c")), { kind: "answer", text: "丙" });
});
