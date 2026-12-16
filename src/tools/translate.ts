// 🌐 Sentence translation (stage 7, spec §3, §4): the part that can be tested without the internet.
//
// On the Word card, 🌐 Translate asks the same AI as ✨ Ask AI to translate the sentence you clicked
// in (in a comic: the whole Bubble). With it goes the context (上下文): the paragraph around the
// sentence, or the comic page's Bubbles. The context is only there to help the AI understand
// (who "he" is, what "it" means); only the sentence is translated.
//
// This file: how much context is sent (contextAround), the question (the prompt, buildTranslatePrompt),
// reading the reply (readTranslation), and the key the kept translations are found by (translateKey).
// The request itself is sent by ask-ai-request.ts (translateSentence). Tests: tests/translate.test.ts.

import { type AskProblem, replyProblem, replyText } from "./ask-ai.ts";
import type { MeaningLanguageRecord } from "../language-records.ts";

// About how many characters of context are sent at most (spec §4.2). Some .txt books have a whole
// chapter as one paragraph; the AI doesn't need all of it to understand one sentence.
export const CONTEXT_LIMIT = 2000;

// The context around a sentence: the whole text when it's short; otherwise about "limit" characters
// with the sentence in the middle, cut at a space, with "…" where it was cut.
// A sentence that isn't found in the text (it shouldn't happen) gets the text's start.
export function contextAround(text: string, sentence: string, limit: number = CONTEXT_LIMIT): string {
	const whole = text.trim();
	if (whole.length <= limit) return whole;
	if (sentence.length >= limit) return sentence;

	const found = whole.indexOf(sentence);
	const at = found < 0 ? 0 : found;
	const sentenceEnd = found < 0 ? 0 : at + sentence.length;

	// The window: the same room before and after the sentence, moved back inside the text.
	const room = limit - (sentenceEnd - at);
	let start = Math.max(0, at - Math.floor(room / 2));
	let end = Math.min(whole.length, start + limit);
	start = Math.max(0, end - limit);

	// Cut at a space (or a line break), never inside a word or inside the sentence.
	if (start > 0) {
		const space = whole.slice(start, at).search(/\s/);
		start = space < 0 ? at : start + space + 1;
	}
	if (end < whole.length) {
		const before = whole.slice(sentenceEnd, end);
		const space = Math.max(before.lastIndexOf(" "), before.lastIndexOf("\n"));
		end = space < 0 ? sentenceEnd : sentenceEnd + space;
	}
	const middle = whole.slice(start, end).trim();
	return `${start > 0 ? "… " : ""}${middle}${end < whole.length ? " …" : ""}`;
}

// What the prompt is made from. "word" isn't used by the fixed prompt yet; step 2's editable prompt
// can put it in with {word}.
export interface TranslateFacts {
	sentence: string; // the sentence, or the whole Bubble
	context: string; // the paragraph, or the page's Bubbles, one per line
	word: string; // the Word as written in the sentence ("Peter")
	bookName: string | null; // null: the book name isn't sent (the switch is off)
}

// The question sent to the AI (spec §5.3, the first draft; step 2 makes it editable). Its first line,
// the language's name and the name line come from the Meaning language record, so a later Meaning
// language gets its own prompt. No book name → no Book line.
export function buildTranslatePrompt(facts: TranslateFacts, meaning: MeaningLanguageRecord): string {
	const book = facts.bookName?.trim() ?? "";
	const bookLines = book === "" ? [] : [`Book: ${book} (it may be the real title; ignore it if it looks random or wrong)`, ""];
	return [
		`You help ${meaning.askAi.reader} read English.`,
		"",
		"Context:",
		facts.context,
		"",
		...bookLines,
		`Translate only this sentence into ${meaning.askAiName}, so that it fits the context:`,
		facts.sentence,
		"",
		"- Translate the meaning naturally, not word by word.",
		meaning.askAi.translateNameLine,
		"- Reply with the translation only: no quote marks, no notes, no English.",
	].join("\n");
}

// The translation, or why there's none. Problems are ✨'s kinds, with ✨'s messages.
export type TranslateResult = { ok: true; text: string } | { ok: false; problem: AskProblem };

// What happened for one sentence + context: asking now, its translation, or why it didn't work.
// The plugin keeps these until Obsidian closes (plugin.translations, a KeptAnswers<TranslateState>).
export type TranslateState = { kind: "asking" } | { kind: "answer"; text: string } | { kind: "problem"; problem: AskProblem };

// Read the reply: plain text, not JSON (spec §4.3). A reply wrapped in ``` … ``` or in quote marks
// has them taken off. An empty reply can't be used: "strange-reply", as ✨ has it.
export function readTranslation(status: number, body: string): TranslateResult {
	if (status < 200 || status >= 300) return { ok: false, problem: replyProblem(status, body) };
	const text = cleanTranslation(replyText(body) ?? "");
	return text === "" ? { ok: false, problem: { kind: "strange-reply" } } : { ok: true, text };
}

// The kept translations' key (spec §3.3): the sentence AND its context, because the same sentence in
// another paragraph may need another translation. Another Word in the same sentence finds the same one.
export function translateKey(sentence: string, context: string): string {
	return `${sentence}\n---\n${context}`;
}

// --- Helpers ---

// Quote marks a reply may be wrapped in: “…”, "…", 「…」, '…'.
const QUOTE_PAIRS: readonly [string, string][] = [
	["“", "”"],
	['"', '"'],
	["「", "」"],
	["'", "'"],
];

function cleanTranslation(reply: string): string {
	let text = reply.trim();
	// ```text … ``` (with or without a language name after the first ```).
	const fenced = /^```[^\n]*\n([\s\S]*?)\n?```$/.exec(text);
	if (fenced) text = (fenced[1] ?? "").trim();
	for (const [open, close] of QUOTE_PAIRS) {
		// Only when the marks wrap the whole reply, and there are none inside it.
		const inside = text.slice(open.length, text.length - close.length);
		if (text.length >= open.length + close.length && text.startsWith(open) && text.endsWith(close) && !inside.includes(close)) {
			text = inside.trim();
			break;
		}
	}
	return text;
}
