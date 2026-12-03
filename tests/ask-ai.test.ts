// Automatic tests for ask-ai.ts: building the Ask AI request and reading fake replies (spec §6).
// No test goes on the internet: every reply here is made up, written the way DeepSeek answers.
// Run them with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	type AskAiSettings,
	answerMeaning,
	askAiSettingsFrom,
	buildPrompt,
	buildRequest,
	chatAddress,
	isSetUp,
	readReply,
	wordAsWritten,
} from "../src/tools/ask-ai.ts";

const SETTINGS: AskAiSettings = {
	show: true,
	apiAddress: "https://api.deepseek.com",
	secretName: "deepseek",
	model: "deepseek-chat",
};

// A fake reply in the "chat completions" shape, with this text as the AI's answer.
function reply(content: string): string {
	return JSON.stringify({
		id: "fake",
		object: "chat.completion",
		model: "deepseek-chat",
		choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
		usage: { prompt_tokens: 90, completion_tokens: 12, total_tokens: 102 },
	});
}

// --- Settings ---

test("settings: missing or broken values get the default, Show Ask AI on", () => {
	assert.deepEqual(askAiSettingsFrom(undefined), { show: true, apiAddress: "", secretName: "", model: "" });
	assert.deepEqual(askAiSettingsFrom({ show: "yes", apiAddress: 5, model: null }), {
		show: true,
		apiAddress: "",
		secretName: "",
		model: "",
	});
	assert.deepEqual(askAiSettingsFrom({ show: false, apiAddress: " https://api.deepseek.com ", secretName: "deepseek", model: "deepseek-chat" }), {
		show: false,
		apiAddress: "https://api.deepseek.com",
		secretName: "deepseek",
		model: "deepseek-chat",
	});
});

test("settings: only the secret's name is kept, never a key", () => {
	// Whatever else is in data.json, only these four fields come out.
	const settings = askAiSettingsFrom({ ...SETTINGS, key: "sk-should-not-be-here" });
	assert.deepEqual(Object.keys(settings).sort(), ["apiAddress", "model", "secretName", "show"]);
});

test("set up: all three settings and an existing secret are needed", () => {
	assert.equal(isSetUp(SETTINGS, ["deepseek"]), true);
	assert.equal(isSetUp(SETTINGS, []), false, "the secret was deleted from secret storage");
	assert.equal(isSetUp({ ...SETTINGS, apiAddress: "" }, ["deepseek"]), false);
	assert.equal(isSetUp({ ...SETTINGS, model: "" }, ["deepseek"]), false);
	assert.equal(isSetUp({ ...SETTINGS, secretName: "" }, [""]), false);
});

// --- The request ---

test("address: chat/completions is added once", () => {
	assert.equal(chatAddress("https://api.deepseek.com"), "https://api.deepseek.com/chat/completions");
	assert.equal(chatAddress("https://api.deepseek.com/"), "https://api.deepseek.com/chat/completions");
	assert.equal(chatAddress(" https://api.openai.com/v1// "), "https://api.openai.com/v1/chat/completions");
	assert.equal(chatAddress("https://api.deepseek.com/v1/chat/completions"), "https://api.deepseek.com/v1/chat/completions");
});

test("prompt: the approved draft, with the Word, the sentence and the Meaning language", () => {
	const prompt = buildPrompt("run", "They run a small shop.", "Simplified Chinese");
	assert.equal(
		prompt,
		[
			"You help a Chinese speaker read English.",
			"",
			"Word: run",
			"Sentence: They run a small shop.",
			"",
			"Give the one meaning of the word that fits this sentence, in Simplified Chinese.",
			"- Keep it short, like a dictionary entry: usually 1 to 4 Chinese words.",
			"- Add its part of speech. Use one of: n. vi. vt. adj. adv. prep. conj. pron. num. int.",
			"- If the word is a name, give its usual Chinese name, then its kind in brackets: 人名, 地名 or 机构名. Like this: 玛莎（人名）, 哥本哈根（地名）",
			"",
			'Reply with JSON only, like this: {"pos": "vt.", "meaning": "经营"}',
		].join("\n"),
	);
	// The language isn't fixed in the code.
	assert.match(buildPrompt("run", "They run.", "English"), /fits this sentence, in English\./);
});

test("the Word is sent as written in the sentence", () => {
	assert.equal(wordAsWritten("peter", "Peter went home."), "Peter");
	assert.equal(wordAsWritten("us", "She moved to the US last year."), "US");
	assert.equal(wordAsWritten("john", "John’s dog barked."), "John");
	assert.equal(wordAsWritten("don't", "I don’t know."), "don’t");
	assert.equal(wordAsWritten("run", "They run a small shop."), "run");
	// "run" inside "running" or "rerun" isn't it.
	assert.equal(wordAsWritten("run", "Running is fun, so they run."), "run");
	assert.equal(wordAsWritten("well-known", "A Well-Known man."), "Well-Known");
	assert.equal(wordAsWritten("cat", "No such word here."), "cat");
	assert.equal(wordAsWritten("u.s.", "He left the U.S. in May."), "U.S.");
});

test("request: POST to chat/completions, the key in the header, only model and prompt in the body", () => {
	const request = buildRequest(SETTINGS, "test-key", "the prompt");
	assert.equal(request.url, "https://api.deepseek.com/chat/completions");
	assert.equal(request.method, "POST");
	assert.equal(request.contentType, "application/json");
	assert.deepEqual(request.headers, { Authorization: "Bearer test-key" });
	assert.deepEqual(JSON.parse(request.body), {
		model: "deepseek-chat",
		messages: [{ role: "user", content: "the prompt" }],
		stream: false,
	});
	assert.equal(request.body.includes("test-key"), false, "the key is never in the body");
});

// --- Reading the reply ---

test("reply: the JSON answer becomes one Meaning, saved like a Dictionary one", () => {
	const result = readReply(200, reply('{"pos": "vt.", "meaning": "经营"}'));
	assert.deepEqual(result, { ok: true, answer: { pos: "vt.", meaning: "经营" } });
	if (result.ok) assert.equal(answerMeaning(result.answer), "vt. 经营");
});

test("reply: JSON in a ```json block, or with words around it, still works", () => {
	assert.deepEqual(readReply(200, reply('```json\n{"pos": "vi.", "meaning": "跑"}\n```')), {
		ok: true,
		answer: { pos: "vi.", meaning: "跑" },
	});
	assert.deepEqual(readReply(200, reply('Here it is: {"pos":"n.","meaning":"彼得"} Hope it helps.')), {
		ok: true,
		answer: { pos: "n.", meaning: "彼得" },
	});
	// A "thinking" model may write its thoughts first.
	assert.deepEqual(readReply(200, reply('<think>The word is a verb {maybe}</think>{"pos": "vt.", "meaning": "管理"}')), {
		ok: true,
		answer: { pos: "vt.", meaning: "管理" },
	});
});

test("reply: the part of speech is made to look like the Dictionary's", () => {
	const pos = (value: unknown) => {
		const result = readReply(200, reply(JSON.stringify({ pos: value, meaning: "经营" })));
		return result.ok ? result.answer.pos : "failed";
	};
	assert.equal(pos("vt."), "vt.");
	assert.equal(pos("vt"), "vt.");
	assert.equal(pos(" Adj. "), "adj.");
	assert.equal(pos("a."), "adj.");
	assert.equal(pos("ad."), "adv.");
	// Unknown → no label: the Meaning is saved as just "经营".
	assert.equal(pos("verb"), "");
	assert.equal(pos(""), "");
	assert.equal(pos(undefined), "");
	assert.equal(answerMeaning({ pos: "", meaning: "经营" }), "经营");
});

test("reply: a name keeps its kind in brackets", () => {
	assert.deepEqual(readReply(200, reply('{"pos": "n.", "meaning": "玛莎（人名）"}')), {
		ok: true,
		answer: { pos: "n.", meaning: "玛莎（人名）" },
	});
	assert.deepEqual(readReply(200, reply('{"pos": "n.", "meaning": "谷歌（机构名）"}')), {
		ok: true,
		answer: { pos: "n.", meaning: "谷歌（机构名）" },
	});
	const result = readReply(200, reply('{"pos": "n.", "meaning": "哥本哈根（地名）"}'));
	if (result.ok) assert.equal(answerMeaning(result.answer), "n. 哥本哈根（地名）");
	else assert.fail("the name wasn't read");
});

test("reply: spaces and an end mark are taken off the Meaning", () => {
	assert.deepEqual(readReply(200, reply('{"pos": "vt.", "meaning": " 经营。 "}')), {
		ok: true,
		answer: { pos: "vt.", meaning: "经营" },
	});
});

test("reply: strange replies are a problem, not a crash", () => {
	const strange = { ok: false, problem: { kind: "strange-reply" } };
	assert.deepEqual(readReply(200, "not JSON at all"), strange);
	assert.deepEqual(readReply(200, JSON.stringify({ choices: [] })), strange);
	assert.deepEqual(readReply(200, reply("经营")), strange, "no JSON in the answer");
	assert.deepEqual(readReply(200, reply('{"pos": "vt."}')), strange, "no meaning");
	assert.deepEqual(readReply(200, reply('{"pos": "vt.", "meaning": ""}')), strange);
	assert.deepEqual(readReply(200, reply('{"pos": "vt.", "meaning": 5}')), strange);
	assert.deepEqual(
		readReply(200, reply(JSON.stringify({ pos: "vt.", meaning: "这是一个非常非常长的解释，不像词典里的释义，而像一整段话，讲了很多很多别的东西，比如这个词的来历和用法" }))),
		strange,
		"a long explanation isn't a dictionary-style meaning",
	);
	assert.deepEqual(readReply(200, ""), strange);
});

test("reply: error status numbers become short problems", () => {
	assert.deepEqual(readReply(401, JSON.stringify({ error: { message: "Authentication Fails, Your api key: ****abcd is invalid" } })), {
		ok: false,
		problem: { kind: "wrong-key", status: 401 },
	});
	assert.deepEqual(readReply(403, ""), { ok: false, problem: { kind: "wrong-key", status: 403 } });
	assert.deepEqual(readReply(402, JSON.stringify({ error: { message: "Insufficient Balance" } })), {
		ok: false,
		problem: { kind: "no-balance" },
	});
	assert.deepEqual(readReply(429, ""), { ok: false, problem: { kind: "too-many" } });
	assert.deepEqual(readReply(503, "<html>busy</html>"), { ok: false, problem: { kind: "server", status: 503 } });
	assert.deepEqual(readReply(404, "Not Found"), { ok: false, problem: { kind: "not-found", detail: "" } });
});

test("reply: a refused request keeps the company's short reason, without anything like a key", () => {
	assert.deepEqual(readReply(400, JSON.stringify({ error: { message: "Model Not Exist", type: "invalid_request_error" } })), {
		ok: false,
		problem: { kind: "refused", status: 400, detail: "Model Not Exist" },
	});
	assert.deepEqual(readReply(422, JSON.stringify({ error: "bad key sk-abc123XYZ here" })), {
		ok: false,
		problem: { kind: "refused", status: 422, detail: "bad key sk-… here" },
	});
	const long = readReply(400, JSON.stringify({ error: { message: "x".repeat(300) } }));
	assert.ok(!long.ok && long.problem.kind === "refused" && long.problem.detail.length === 121);
});
