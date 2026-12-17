// ✨ Ask AI (step 16, spec §6): the part that talks to Obsidian and the internet.
//
// ask-ai.ts builds the request and reads the reply (pure, tested). This file:
//   - asks Obsidian's secret storage (密钥存储) for the key, only at the moment you click,
//   - sends the request with Obsidian's requestUrl (it goes from Obsidian itself, so the AI company's
//     website doesn't need to allow browser pages to ask it, the way fetch() would),
//   - waits at most 30 seconds.
// The key is handed straight to the request. It's never kept, logged (写进日志) or shown.
//
// Ob Reader's use of the internet (spec §15): it runs when you click ✨ Ask AI, ↻ or the Test
// button in Settings, and (stage 3, spec §13.3) by itself when you click a New Word, if you chose
// "Ask by itself for New Words". Stage 4: Comics in the Reader sends its page pictures with the
// same two parts here, readKey and sendRequest (comics/page-request.ts).

import { type App, type RequestUrlResponse, requestUrl } from "obsidian";
import {
	type AskAiSettings,
	type AskProblem,
	type AskRequest,
	type AskResult,
	buildPrompt,
	buildRequest,
	isSetUp,
	readReply,
	withWordLanguage,
	wordAsWritten,
} from "./ask-ai";
import { type TranslateResult, buildTranslatePrompt, readTranslation } from "./translate";
import { type LanguageRecord, meaningLanguageOf } from "../language-records";

// How long to wait for a reply before giving up, in milliseconds.
const TIME_LIMIT_MS = 30 * 1000;

// Is Ask AI set up? Obsidian gives only the NAMES of the secrets here, never a key.
export function askAiReady(app: App, settings: AskAiSettings): boolean {
	return isSetUp(settings, app.secretStorage.listSecrets());
}

// Ask about one Word in one sentence. Never throws: every failure comes back as a problem,
// so the card can show a short message, and the Dictionary buttons keep working.
// "bookName": the book's name for the prompt (stage 3 spec §13.1), or null = none (the switch is
// off, or the Test button). "context" (stage 7): the paragraph or the page's Bubbles, for {context}
// in your Word-meaning prompt; none → the sentence. The prompt is yours from Settings, or the default.
// "language" (stage 11 step 2): the Text's Language record; since step 6 its name and ✨ tips go
// into the prompt, and the answer is in the Meaning language of the setting (settings.meaningLanguage).
export async function askAi(
	app: App,
	settings: AskAiSettings,
	language: LanguageRecord,
	word: string,
	sentence: string,
	bookName: string | null = null,
	context: string = sentence,
): Promise<AskResult> {
	if (!askAiReady(app, settings)) return { ok: false, problem: { kind: "not-set-up" } };
	const key = readKey(app, settings.secretName);
	if (key === null) return { ok: false, problem: { kind: "not-set-up" } };

	const facts = { word: wordAsWritten(word, sentence), sentence, context, bookName };
	const meaning = meaningLanguageOf(settings.meaningLanguage);
	const prompt = buildPrompt(facts, language, meaning, settings.wordPrompt);
	const sent = await sendRequest(buildRequest(settings, key, prompt), TIME_LIMIT_MS);
	if ("problem" in sent) return { ok: false, problem: sent.problem };
	const result = readReply(sent.status, sent.body);
	// Stage 11 step 6: a word in another language gets its language's name ("这（英语）").
	return result.ok ? { ok: true, answer: withWordLanguage(result.answer, language.code, meaning.code) } : result;
}

// Stage 7 (spec §4.1): 🌐 Translate. The same service, key, model and 30 s as ✨; the question is the
// Sentence-translation prompt (yours from Settings, or the default: tools/translate.ts), and the
// reply is plain text. Never throws.
// "sentence": the sentence or the whole Bubble; "context": its paragraph, or the page's Bubbles.
export async function translateSentence(
	app: App,
	settings: AskAiSettings,
	language: LanguageRecord,
	word: string,
	sentence: string,
	context: string,
	bookName: string | null = null,
): Promise<TranslateResult> {
	if (!askAiReady(app, settings)) return { ok: false, problem: { kind: "not-set-up" } };
	const key = readKey(app, settings.secretName);
	if (key === null) return { ok: false, problem: { kind: "not-set-up" } };

	const facts = { sentence, context, word: wordAsWritten(word, sentence), bookName };
	const prompt = buildTranslatePrompt(facts, language, meaningLanguageOf(settings.meaningLanguage), settings.sentencePrompt);
	const sent = await sendRequest(buildRequest(settings, key, prompt), TIME_LIMIT_MS);
	if ("problem" in sent) return { ok: false, problem: sent.problem };
	return readTranslation(sent.status, sent.body);
}

// The key in the secret with this name, read at the moment of sending. null: no name, no such
// secret, or an empty one.
export function readKey(app: App, secretName: string): string | null {
	if (secretName === "") return null;
	const key = app.secretStorage.getSecret(secretName);
	return key === null || key.trim() === "" ? null : key.trim();
}

// Send a request and wait for its reply, at most "timeLimit" milliseconds. Never throws: a request
// that can't get through at all (no internet, a wrong address) or takes too long is a problem.
export async function sendRequest(
	request: AskRequest,
	timeLimit: number,
): Promise<{ status: number; body: string } | { problem: AskProblem }> {
	let response: RequestUrlResponse | "too-slow";
	try {
		// throw: false → a reply like 401 comes back as a reply, so the caller can say what it means.
		// Only a request that can't get through at all (no internet, a wrong address) throws.
		response = await withTimeLimit(requestUrl({ ...request, throw: false }), timeLimit);
	} catch {
		return { problem: { kind: "no-connection", host: hostOf(request.url) } };
	}
	if (response === "too-slow") return { problem: { kind: "too-slow" } };

	let body = "";
	try {
		body = response.text;
	} catch {
		// A body that isn't text: the caller calls it a strange reply.
	}
	return { status: response.status, body };
}

// The request, or "too-slow" when it takes longer than the time limit.
function withTimeLimit<T>(promise: Promise<T>, milliseconds: number): Promise<T | "too-slow"> {
	return new Promise((resolve, reject) => {
		const timer = window.setTimeout(() => resolve("too-slow"), milliseconds);
		promise.then(
			(value) => {
				window.clearTimeout(timer);
				resolve(value);
			},
			(error: unknown) => {
				window.clearTimeout(timer);
				reject(error instanceof Error ? error : new Error(String(error)));
			},
		);
	});
}

// "https://api.deepseek.com/chat/completions" → "api.deepseek.com", for the "Couldn't reach …" message.
function hostOf(url: string): string {
	try {
		return new URL(url).host;
	} catch {
		return url;
	}
}
