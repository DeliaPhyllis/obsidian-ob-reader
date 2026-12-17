// ✨ Ask AI (step 16, spec §6): the part that can be tested without the internet.
//
// When you click ✨ Ask AI, Ob Reader asks an AI company (DeepSeek first) for the one meaning of a
// Word that fits your sentence. Asking a service on the internet goes like this:
//   1. Build a request (请求): the address (网址) to send it to, your key (密钥) to show who you
//      are, and the question itself (the prompt, 提示词), packed as JSON.
//   2. Send it, and wait for the reply (回复). (ask-ai-request.ts does that, with Obsidian's requestUrl.)
//   3. Read the reply: a status number (200 = OK, 401 = wrong key …) and a body, also JSON.
//
// JSON is a way to write data as text: {"pos": "vt.", "meaning": "经营"} is an object (对象)
// with two fields (字段), "pos" and "meaning". Both the request and the reply are written this way.
//
// Steps 1 and 3 are here. They know nothing about Obsidian or the internet, so tests can give
// them fake replies (tests/ask-ai.test.ts, "npm test"). The key only passes through buildRequest:
// it's never kept, written to a file, or shown.
//
// The request is the "chat completions" kind (OpenAI's style), which most AI companies accept.
// So another company works by changing the three settings: address, key and model name (spec §6).

import { meaningText } from "../words/meanings.ts";
import { DEFAULT_MEANING_LANGUAGE, type LanguageRecord, type MeaningLanguageRecord } from "../language-records.ts";
import { LANGUAGE_CODES } from "../languages.ts";
import { DEFAULT_WORD_PROMPT, type PromptFacts, WORD_JSON_LINE, fillPrompt, promptOrDefault } from "./ai-prompts.ts";

// The "✨ Ask AI button" drop-down (stage 3, spec §13.2), saved as a short code:
//   "hide"     → Hide: no ✨ button on any card
//   "click"    → Ask when I click (the default, as in v1)
//   "newWords" → Ask by itself for New Words (and ✨ still works on any Word)
export type AskAiButton = "hide" | "click" | "newWords";
export const ASK_AI_BUTTONS: readonly AskAiButton[] = ["hide", "click", "newWords"];

// The Ask AI settings (spec §12; stage 3 §13), as kept in data.json. Only the secret's NAME is
// kept here ("deepseek"); the key itself is in Obsidian's secret storage, outside the vault.
export interface AskAiSettings {
	button: AskAiButton; // "✨ Ask AI button" (stage 3: replaces v1's "Show Ask AI" switch)
	sendBookName: boolean; // "Send the book name to Ask AI" (stage 3, off at first)
	apiAddress: string; // "https://api.deepseek.com"
	secretName: string; // the name of the secret in Obsidian's secret storage, "deepseek"
	model: string; // "deepseek-chat"
	wordPrompt: string; // stage 7 (spec §5.4): the Word-meaning prompt you edited; "" = the default
	sentencePrompt: string; // stage 7: the Sentence-translation prompt you edited; "" = the default
	// Stage 11 step 6: the Meaning language ✨ and 🌐 answer in, for every book: a two-letter code
	// ("zh", "en"). Missing (before 1.10.0) or not a known code → "zh", as before.
	meaningLanguage: string;
}

export const DEFAULT_ASK_AI: AskAiSettings = {
	button: "click",
	sendBookName: false,
	apiAddress: "",
	secretName: "",
	model: "",
	wordPrompt: "",
	sentencePrompt: "",
	meaningLanguage: DEFAULT_MEANING_LANGUAGE,
};

// The Word and sentence the Test button in Settings asks about (spec §12).
export const TEST_WORD = "run";
export const TEST_SENTENCE = "They run a small shop.";

// Turn whatever is in data.json into good Ask AI settings. Missing or broken → the default.
//
// The settings upgrade (设置升级, stage 3 spec §13.2): before stage 3, data.json had
// "show": true / false (the "Show Ask AI" switch). When there's no "button" yet, the old switch
// decides it, once: true → "click" (Ask when I click), false → "hide". The result has no "show"
// any more, so after the next save the old field is gone and this never happens again.
export function askAiSettingsFrom(saved: unknown): AskAiSettings {
	const data = (typeof saved === "object" && saved !== null ? saved : {}) as Partial<
		Record<keyof AskAiSettings | "show", unknown>
	>;
	const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
	// A prompt keeps its own spaces and lines; only one with nothing in it is "" (the default).
	const prompt = (value: unknown) => (typeof value === "string" && value.trim() !== "" ? value : "");
	return {
		button: buttonFrom(data.button, data.show),
		sendBookName: data.sendBookName === true,
		apiAddress: text(data.apiAddress),
		secretName: text(data.secretName),
		model: text(data.model),
		wordPrompt: prompt(data.wordPrompt),
		sentencePrompt: prompt(data.sentencePrompt),
		meaningLanguage: meaningLanguageFrom(data.meaningLanguage),
	};
}

// The saved Meaning language, or "zh" when it's missing or not one of the two-letter codes.
function meaningLanguageFrom(saved: unknown): string {
	return typeof saved === "string" && LANGUAGE_CODES.includes(saved) ? saved : DEFAULT_MEANING_LANGUAGE;
}

// Does data.json still have v1's "show"? Then the plugin saves once at start, so the upgrade is
// written down (and "show" leaves data.json) even if you never change a setting.
export function needsAskAiUpgrade(saved: unknown): boolean {
	return typeof saved === "object" && saved !== null && "show" in saved;
}

function buttonFrom(button: unknown, show: unknown): AskAiButton {
	if (ASK_AI_BUTTONS.includes(button as AskAiButton)) return button as AskAiButton;
	if (show === false) return "hide";
	return "click"; // show: true, or nothing saved at all
}

// Is Ask AI set up? All three settings must be filled in, and the secret must exist in
// Obsidian's secret storage. (The plugin asks Obsidian for the list of secret NAMES only.)
// Not set up → the ✨ button is grey (spec §6).
export function isSetUp(settings: AskAiSettings, secretNames: readonly string[]): boolean {
	return (
		settings.apiAddress !== "" &&
		settings.model !== "" &&
		settings.secretName !== "" &&
		secretNames.includes(settings.secretName)
	);
}

// The full address of the request. You type the company's API address; the "chat completions"
// part is added here:
//   https://api.deepseek.com            → https://api.deepseek.com/chat/completions
//   https://api.openai.com/v1/          → https://api.openai.com/v1/chat/completions
//   …/chat/completions (typed in full)  → kept as it is
export function chatAddress(apiAddress: string): string {
	const address = apiAddress.trim().replace(/\/+$/, "");
	return /\/chat\/completions$/i.test(address) ? address : `${address}/chat/completions`;
}

// The ✨ prompt (spec §6; stage 7 spec §5): your Word-meaning prompt from Settings, or the default
// made from the Meaning language record (tools/ai-prompts.ts), with its placeholders filled in, then
// a blank line and the fixed JSON line. A golden test checks the default letter for letter
// (tests/ask-ai-prompt.test.ts).
//
// Stage 3 (spec §13.1): with "Send the book name to Ask AI" on, "bookName" is the name the Reader
// shows (the book's title, or the file's or note's name). null → the Book line is left out (the
// switch is off, and always for the Test button).
// "template": the saved Word-meaning prompt; "" = the default.
// Stage 11 step 6: "text" is the book's Language record (its name and tips go into the prompt);
// "meaning" is the Meaning language of the setting, the language of the answer.
export function buildPrompt(
	facts: PromptFacts,
	text: LanguageRecord,
	meaning: MeaningLanguageRecord,
	template: string = "",
): string {
	const prompt = promptOrDefault(template, DEFAULT_WORD_PROMPT);
	return `${fillPrompt(prompt, facts, text, meaning)}\n\n${WORD_JSON_LINE}`;
}

// The Word as it's written in the sentence. The card's Word is saved in small letters ("peter",
// "us"), but the AI needs to see "Peter" (a name) or "US" (the country), so Ob Reader sends the
// spelling from the sentence. Not found (it shouldn't happen) → the saved Word.
//   ("peter", "Peter went home.") → "Peter"     ("john", "John's dog") → "John"
export function wordAsWritten(word: string, sentence: string): string {
	// ’ and ' count as the same (spec §8). Both are one character, so the places stay the same.
	const plain = sentence.replace(/’/g, "'");
	const escaped = word.replace(/’/g, "'").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const found = new RegExp(`(?<![\\p{L}\\p{N}'-])${escaped}(?![\\p{L}\\p{N}-])`, "iu").exec(plain);
	return found ? sentence.slice(found.index, found.index + found[0].length) : word;
}

// What's sent: the same shape as Obsidian's RequestUrlParam (but this file doesn't need Obsidian).
export interface AskRequest {
	url: string;
	method: "POST";
	contentType: "application/json";
	headers: Record<string, string>;
	body: string;
}

// Build the request. The key goes into the "Authorization" header, the way these companies ask:
// "Bearer <key>". The body holds only the model name and the prompt (the Word, its sentence, the
// paragraph if the prompt uses {context}, and the book's name only when you turned that on: stage 3
// spec §13.1).
// Nothing else is sent: no folder paths, no Vocabulary (spec §6).
// (No "temperature" or "max_tokens": some companies' models refuse them, and the reply is short anyway.)
export function buildRequest(settings: AskAiSettings, key: string, prompt: string): AskRequest {
	return {
		url: chatAddress(settings.apiAddress),
		method: "POST",
		contentType: "application/json",
		headers: { Authorization: `Bearer ${key}` },
		body: JSON.stringify({
			model: settings.model,
			messages: [{ role: "user", content: prompt }],
			stream: false,
		}),
	};
}

// The answer: one Meaning with its part of speech. "pos" is "" when the AI gave none we know.
export interface AskAnswer {
	pos: string; // "vt."
	meaning: string; // "经营"
	// Stage 11 step 6: the word's language as the AI saw it ("en"); missing when the reply had none
	// or not a two-letter code.
	language?: string;
}

// Stage 11 step 6 (the human's wish): a word in another language than the book's ("the" in a German
// book) gets that language's name after its meaning, in the Meaning language: "这（英语）",
// "this (English)". Chinese and Japanese write full-width brackets, as the language box does.
// Same language, or no language in the reply → the answer as it is.
export function withWordLanguage(answer: AskAnswer, bookLanguage: string, meaningLanguage: string): AskAnswer {
	const language = answer.language;
	if (language === undefined || language === bookLanguage) return answer;
	let name: string | undefined;
	try {
		name = new Intl.DisplayNames([meaningLanguage], { type: "language", fallback: "none" }).of(language);
	} catch {
		name = undefined;
	}
	if (name === undefined || name === "") return answer;
	const fullWidth = /^(zh|ja)\b/i.test(meaningLanguage);
	const meaning = fullWidth ? `${answer.meaning}（${name}）` : `${answer.meaning} (${name})`;
	return { ...answer, meaning };
}

// Why asking didn't work. The card and the Test button turn each kind into a short message.
export type AskProblem =
	| { kind: "not-set-up" } // the three settings aren't filled in, or the secret is gone
	| { kind: "no-connection"; host: string } // no internet, or the address can't be reached
	| { kind: "too-slow" } // no reply in 30 seconds (60 for a comic page)
	| { kind: "wrong-key"; status: number } // 401, 403
	| { kind: "no-balance" } // 402: DeepSeek's "Insufficient Balance"
	| { kind: "not-found"; detail: string } // 404: a wrong address, or a model that doesn't exist
	| { kind: "refused"; status: number; detail: string } // 400, 422 …: often a wrong model name
	| { kind: "too-many" } // 429: too many requests just now
	| { kind: "server"; status: number } // 500 and up: the company's own trouble
	| { kind: "strange-reply" }; // a reply Ob Reader can't read

export type AskResult = { ok: true; answer: AskAnswer } | { ok: false; problem: AskProblem };

// The parts of speech the prompt allows, and ECDICT's short ones (a. → adj., ad. → adv.), the
// same as the Dictionary buttons (spec §5.1), so a ✨ Meaning looks like a Dictionary one.
const PARTS_OF_SPEECH = new Set(["n.", "vi.", "vt.", "v.", "adj.", "adv.", "prep.", "conj.", "pron.", "num.", "int.", "art."]);
const POS_NAMES: Record<string, string> = { "a.": "adj.", "ad.": "adv." };

// Read the reply: its status number and its body as text.
export function readReply(status: number, body: string): AskResult {
	if (status >= 200 && status < 300) {
		const answer = answerFrom(body);
		return answer ? { ok: true, answer } : { ok: false, problem: { kind: "strange-reply" } };
	}
	return { ok: false, problem: replyProblem(status, body) };
}

// What a reply that isn't OK (its status isn't 200–299) means. Stage 4: Comics in the Reader reads
// its replies with the same rule (comics/page-reading.ts).
export function replyProblem(status: number, body: string): AskProblem {
	if (status === 401 || status === 403) return { kind: "wrong-key", status };
	if (status === 402) return { kind: "no-balance" };
	if (status === 404) return { kind: "not-found", detail: errorDetail(body) };
	if (status === 429) return { kind: "too-many" };
	if (status >= 500) return { kind: "server", status };
	return { kind: "refused", status, detail: errorDetail(body) };
}

// The Meaning to save, the same way as a Dictionary button: "vt. 经营" (spec §5.3).
export function answerMeaning(answer: AskAnswer): string {
	return meaningText(answer.pos, answer.meaning);
}

// --- Helpers ---

// The AI's own text in a good reply ("content", see below), or null when there's none.
// Stage 7: 🌐 Translate reads its plain-text replies with this too (tools/translate.ts).
export function replyText(body: string): string | null {
	const content = field(field(firstOf(field(parseJson(body), "choices")), "message"), "content");
	return typeof content === "string" ? content : null;
}

// A good reply looks like this (only the parts we use):
//   {"choices": [{"message": {"role": "assistant", "content": "{\"pos\": \"vt.\", \"meaning\": \"经营\"}"}}]}
// The AI's own text is in "content". It should be only the JSON we asked for, but models
// sometimes wrap it in ```json … ``` or write a sentence around it, so we look for the first
// {…} in it that has a "meaning".
function answerFrom(body: string): AskAnswer | null {
	const content = replyText(body);
	if (content === null) return null;

	for (const piece of content.match(/\{[^{}]*\}/g) ?? []) {
		const found = parseJson(piece);
		const meaning = cleanMeaning(field(found, "meaning"));
		if (meaning === "") continue;
		const language = cleanLanguage(field(found, "language"));
		return language === null ? { pos: cleanPos(field(found, "pos")), meaning } : { pos: cleanPos(field(found, "pos")), meaning, language };
	}
	return null;
}

// "vt" → "vt.", "Adj." → "adj.", "a." → "adj.". Anything else ("phrase", "verb") → "",
// so the Meaning is saved without a label rather than with a strange one.
function cleanPos(value: unknown): string {
	if (typeof value !== "string") return "";
	let pos = value.trim().toLowerCase();
	if (pos !== "" && !pos.endsWith(".")) pos += ".";
	pos = POS_NAMES[pos] ?? pos;
	return PARTS_OF_SPEECH.has(pos) ? pos : "";
}

// "EN" → "en"; anything but a two-letter code → null (stage 11 step 6).
function cleanLanguage(value: unknown): string | null {
	if (typeof value !== "string") return null;
	const code = value.trim().toLowerCase();
	return /^[a-z]{2}$/.test(code) ? code : null;
}

// The Meaning without spaces around it and without an end mark ("经营。" → "经营").
// Very long text isn't a dictionary-style meaning: it counts as a strange reply.
const LONGEST_MEANING = 40;
function cleanMeaning(value: unknown): string {
	if (typeof value !== "string") return "";
	const meaning = value.trim().replace(/[。.;；,，]+$/u, "").trim();
	return meaning.length > LONGEST_MEANING ? "" : meaning;
}

// The company's own short explanation of an error, such as "Model Not Exist", so the message can
// say what's wrong. Cut short, and anything that looks like a key ("sk-…") is taken out.
function errorDetail(body: string): string {
	const reply = parseJson(body);
	const error = field(reply, "error");
	const message = typeof error === "string" ? error : field(error, "message");
	if (typeof message !== "string") return "";
	const safe = message.replace(/\bsk-[\w-]+/g, "sk-…").replace(/\s+/g, " ").trim();
	return safe.length > 120 ? `${safe.slice(0, 120)}…` : safe;
}

function parseJson(text: string): unknown {
	try {
		return JSON.parse(text) as unknown;
	} catch {
		return null;
	}
}

function field(value: unknown, name: string): unknown {
	return typeof value === "object" && value !== null ? (value as Record<string, unknown>)[name] : undefined;
}

function firstOf(value: unknown): unknown {
	return Array.isArray(value) ? (value as unknown[])[0] : undefined;
}
