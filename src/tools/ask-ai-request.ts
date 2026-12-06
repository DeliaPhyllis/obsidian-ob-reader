// ✨ Ask AI (step 16, spec §6): the part that talks to Obsidian and the internet.
//
// ask-ai.ts builds the request and reads the reply (pure, tested). This file:
//   - asks Obsidian's secret storage (密钥存储) for the key, only at the moment you click,
//   - sends the request with Obsidian's requestUrl (it goes from Obsidian itself, so the AI company's
//     website doesn't need to allow browser pages to ask it, the way fetch() would),
//   - waits at most 30 seconds.
// The key is handed straight to the request. It's never kept, logged (写进日志) or shown.
//
// This is Ob Reader's only use of the internet (spec §15). It runs when you click ✨ Ask AI, ↻ or
// the Test button in Settings, and (stage 3, spec §13.3) by itself when you click a New Word, if
// you chose "Ask by itself for New Words".

import { type App, type RequestUrlResponse, requestUrl } from "obsidian";
import {
	type AskAiSettings,
	type AskResult,
	buildPrompt,
	buildRequest,
	isSetUp,
	readReply,
	wordAsWritten,
} from "./ask-ai";
import { MEANING_LANGUAGE } from "../settings";

// How long to wait for a reply before giving up, in milliseconds.
const TIME_LIMIT_MS = 30 * 1000;

// Is Ask AI set up? Obsidian gives only the NAMES of the secrets here, never a key.
export function askAiReady(app: App, settings: AskAiSettings): boolean {
	return isSetUp(settings, app.secretStorage.listSecrets());
}

// Ask about one Word in one sentence. Never throws: every failure comes back as a problem,
// so the card can show a short message, and the Dictionary buttons keep working.
// "bookName": the book's name for the prompt (stage 3 spec §13.1), or null = none (the switch is
// off, or the Test button).
export async function askAi(
	app: App,
	settings: AskAiSettings,
	word: string,
	sentence: string,
	bookName: string | null = null,
): Promise<AskResult> {
	if (!askAiReady(app, settings)) return { ok: false, problem: { kind: "not-set-up" } };
	const key = app.secretStorage.getSecret(settings.secretName);
	if (key === null || key.trim() === "") return { ok: false, problem: { kind: "not-set-up" } };

	const prompt = buildPrompt(wordAsWritten(word, sentence), sentence, MEANING_LANGUAGE, bookName);
	const request = buildRequest(settings, key.trim(), prompt);

	let response: RequestUrlResponse | "too-slow";
	try {
		// throw: false → a reply like 401 comes back as a reply, so readReply can say what it means.
		// Only a request that can't get through at all (no internet, a wrong address) throws.
		response = await withTimeLimit(requestUrl({ ...request, throw: false }), TIME_LIMIT_MS);
	} catch {
		return { ok: false, problem: { kind: "no-connection", host: hostOf(request.url) } };
	}
	if (response === "too-slow") return { ok: false, problem: { kind: "too-slow" } };

	let body = "";
	try {
		body = response.text;
	} catch {
		// A body that isn't text: readReply calls it a strange reply.
	}
	return readReply(response.status, body);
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
