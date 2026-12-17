// Automatic tests for comics/page-reading.ts and comics/engines.ts (stage 4 spec §4, §5.2, §5.3,
// §13): the request for one page, the answer check, the engines and their settings.
// No test goes on the internet: every reply here is made up. Run them with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	SHAPE_LINE,
	boxFrom,
	buildPageRequest,
	cleanBubbleText,
	pagePrompt,
	engineProblem,
	readPageReply,
} from "../src/comics/page-reading.ts";
import {
	type ComicReaderSettings,
	comicReaderFrom,
	defaultComicReader,
	engineFacts,
	isComicReaderSetUp,
	withEngine,
} from "../src/comics/engines.ts";

const PICTURE = "data:image/jpeg;base64,AAAA";

// Step 1's prompt-2 (stage-4/ocr-test/prompt-2.txt), as PAGE_PROMPT held it before stage 11 step 6:
// an English comic's prompt must stay this, letter for letter.
const PAGE_PROMPT = [
	"This is one page of an English comic. Copy the text of every speech bubble, thought bubble and caption box on it.",
	"",
	"Rules:",
	"- Give them in reading order: panel by panel, left to right and top to bottom, and inside a panel in the order a reader reads them.",
	'- Copy each one exactly as written: keep capital letters, spelling, slang, "--" and "...". Never correct, change, complete or translate a word.',
	"- Join the lines of one bubble with single spaces.",
	'- When a line ends with a hyphen, join it to the next line with no space. Drop the hyphen if it only cuts a word ("UNBELIEV-" + "ABLE" = "UNBELIEVABLE"); keep it if the word really has one ("ARCH-" + "ENEMY" = "ARCH-ENEMY", "SPIDER-MAN").',
	'- Words inside a speech bubble are speech, even short noises like "BANG!" or "HA HA": keep them.',
	'- Leave out sound effects drawn in the picture outside bubbles (like "KRAKOOM!"), signs, newspapers and other text drawn in the picture, titles, date headings, credits and page numbers.',
	"- For each bubble give its box_2d: [ymin, xmin, ymax, xmax] on a 0-1000 scale of the page.",
	"- If the page has no bubbles or captions, give an empty list.",
].join("\n");

test("an English comic's prompt is still prompt-2, letter for letter", () => {
	assert.equal(pagePrompt("English"), PAGE_PROMPT);
});

// A reply the way the OpenAI-style address answers: the model's text is a JSON string.
function reply(content: unknown): string {
	return JSON.stringify({ choices: [{ message: { role: "assistant", content: typeof content === "string" ? content : JSON.stringify(content) } }] });
}

test("Gemini's request: the address, the key, low thinking, the prompt, the picture and the schema", () => {
	const settings: ComicReaderSettings = { ...defaultComicReader("gemini"), secretName: "gemini" };
	const request = buildPageRequest(settings, "made-up-key", PICTURE, "English");
	assert.equal(request.url, "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
	assert.deepEqual(request.headers, { Authorization: "Bearer made-up-key" });
	const body = JSON.parse(request.body) as Record<string, unknown>;
	assert.equal(body.model, "gemini-3.5-flash-lite");
	assert.equal(body.reasoning_effort, "low");
	assert.equal(body.think, undefined);
	assert.deepEqual(body.messages, [
		{ role: "user", content: [{ type: "text", text: PAGE_PROMPT }, { type: "image_url", image_url: { url: PICTURE } }] },
	]);
	const format = body.response_format as { type: string; json_schema: { name: string } };
	assert.equal(format.type, "json_schema");
	assert.equal(format.json_schema.name, "bubbles");
});

test("Ollama's request: no key line, thinking off (reasoning_effort none, think false), temperature 0", () => {
	const request = buildPageRequest(defaultComicReader("ollama"), null, PICTURE, "English");
	assert.equal(request.url, "http://localhost:11434/v1/chat/completions");
	assert.deepEqual(request.headers, {});
	const body = JSON.parse(request.body) as Record<string, unknown>;
	assert.equal(body.model, "qwen3-vl:4b-instruct");
	assert.equal(body.think, false);
	assert.equal(body.temperature, 0);
	assert.equal(body.reasoning_effort, "none"); // the switch Ollama's OpenAI-style address obeys
});

test("the prompt names the comic's language; nothing else changes (stage 11 step 6, spec §8.4)", () => {
	assert.ok(pagePrompt("German").startsWith("This is one page of a German comic. Copy the text"));
	assert.equal(pagePrompt("German"), PAGE_PROMPT.replace("an English comic", "a German comic"));
	assert.ok(pagePrompt("Italian").startsWith("This is one page of an Italian comic."));
	const body = JSON.parse(buildPageRequest(defaultComicReader("gemini"), null, PICTURE, "German").body) as {
		messages: { content: { text?: string }[] }[];
	};
	assert.equal(body.messages[0]?.content[0]?.text, pagePrompt("German"));
});

test("the prompt is step 1's prompt-2", () => {
	assert.ok(PAGE_PROMPT.startsWith("This is one page of an English comic."));
	assert.ok(PAGE_PROMPT.includes("[ymin, xmin, ymax, xmax] on a 0-1000 scale"));
	assert.ok(PAGE_PROMPT.endsWith("give an empty list."));
});

test("a good answer: Bubbles in order, boxes changed to x, y, width, height on 0–1", () => {
	const answer = readPageReply(
		200,
		reply({ bubbles: [{ text: "I'M GONNA FIND HIM, MJ.", box_2d: [120, 50, 420, 160] }, { text: "NOT ALONE!" }] }),
		"y-x",
	);
	assert.deepEqual(answer, {
		ok: true,
		bubbles: [{ text: "I'M GONNA FIND HIM, MJ.", box: [0.05, 0.12, 0.11, 0.3] }, { text: "NOT ALONE!" }],
	});
});

test("an answer wrapped in ```json … ``` is read too; an empty list is a page with no Bubbles", () => {
	assert.deepEqual(readPageReply(200, reply('```json\n{"bubbles": []}\n```'), "y-x"), { ok: true, bubbles: [] });
});

test("bad answers are failures: not JSON, no bubbles list, no content", () => {
	const strange = { ok: false, problem: { kind: "strange-reply" } };
	assert.deepEqual(readPageReply(200, "not json", "y-x"), strange);
	assert.deepEqual(readPageReply(200, reply("Sorry, I can't read this."), "y-x"), strange);
	assert.deepEqual(readPageReply(200, reply({ text: "HI" }), "y-x"), strange);
	assert.deepEqual(readPageReply(200, JSON.stringify({ choices: [] }), "y-x"), strange);
});

test("an empty text is dropped; a bad box is dropped but its Bubble stays", () => {
	const answer = readPageReply(
		200,
		reply({
			bubbles: [
				{ text: "  ", box_2d: [1, 2, 3, 4] },
				{ text: "ONE", box_2d: [1, 2, 3] },
				{ text: "TWO", box_2d: [100, 100, 50, 200] },
				{ text: "THREE", box_2d: [0, 0, 1200, 10] },
				{ text: "FOUR", box_2d: ["1", 2, 3, 4] },
			],
		}),
		"y-x",
	);
	assert.deepEqual(answer, { ok: true, bubbles: [{ text: "ONE" }, { text: "TWO" }, { text: "THREE" }, { text: "FOUR" }] });
});

test("Ollama's boxes [xmin, ymin, xmax, ymax] are swapped: the same bubble gives the same box", () => {
	assert.deepEqual(boxFrom([120, 50, 420, 160], "y-x"), boxFrom([50, 120, 160, 420], "x-y"));
	assert.deepEqual(boxFrom([50, 120, 160, 420], "x-y"), [0.05, 0.12, 0.11, 0.3]);
});

test("error replies use Ask AI's problem kinds", () => {
	assert.deepEqual(readPageReply(401, "", "y-x"), { ok: false, problem: { kind: "wrong-key", status: 401 } });
	assert.deepEqual(readPageReply(400, JSON.stringify([{ error: { message: "x" } }]), "y-x"), {
		ok: false,
		problem: { kind: "refused", status: 400, detail: "" },
	});
	assert.deepEqual(readPageReply(503, "", "y-x"), { ok: false, problem: { kind: "server", status: 503 } });
});

// Step 2.5: Ollama's own error replies, as it really sent them on the human's PC (Ollama 0.40.21).
function failed(status: number, body: string) {
	const answer = readPageReply(status, body, "x-y");
	assert.equal(answer.ok, false);
	return answer.ok ? null : answer.problem;
}
const OLLAMA = defaultComicReader("ollama");
const GEMINI = { ...defaultComicReader("gemini"), secretName: "gemini" };

test("Ollama closed: nothing answers at localhost → Ollama isn't running (Gemini: still 'couldn't reach')", () => {
	const problem = { kind: "no-connection", host: "localhost:11434" } as const;
	assert.deepEqual(engineProblem(problem, OLLAMA), { kind: "local-not-running", host: "localhost:11434" });
	assert.deepEqual(engineProblem({ kind: "no-connection", host: "generativelanguage.googleapis.com" }, GEMINI), {
		kind: "no-connection",
		host: "generativelanguage.googleapis.com",
	});
});

test("Ollama's 4k context → context too small", () => {
	const body = JSON.stringify({
		error: {
			message: "request (4338 tokens) exceeds the available context size (4096 tokens), try increasing it",
			type: "invalid_request_error",
			param: null,
			code: null,
		},
	});
	const problem = failed(400, body);
	assert.ok(problem && problem.kind === "refused");
	assert.deepEqual(engineProblem(problem, OLLAMA), { kind: "context-too-small" });
});

test("a model Ollama doesn't have → model not found, with the model's name for 'ollama pull'", () => {
	const body = JSON.stringify({ error: { message: "model 'qwen9:1b' not found", type: "not_found_error", param: null, code: null } });
	const problem = failed(404, body);
	assert.ok(problem && problem.kind === "not-found");
	assert.deepEqual(engineProblem(problem, { ...OLLAMA, model: "qwen9:1b" }), { kind: "model-missing", model: "qwen9:1b" });
	// Gemini's 404 stays Ask AI's "not found" (no "ollama pull" for Google's models).
	assert.equal(engineProblem(problem, GEMINI).kind, "not-found");
});

test("other problems are left as they are", () => {
	assert.deepEqual(engineProblem({ kind: "too-slow" }, OLLAMA), { kind: "too-slow" });
	assert.deepEqual(engineProblem({ kind: "refused", status: 400, detail: "bad schema" }, OLLAMA), {
		kind: "refused",
		status: 400,
		detail: "bad schema",
	});
});

test("a Bubble's text: line breaks become spaces", () => {
	assert.equal(cleanBubbleText("WHERE ARE YOU\nGOING,  PAL? "), "WHERE ARE YOU GOING, PAL?");
});

test("the hyphen fix: a line-end hyphen left with a space is joined; real hyphens and dashes stay", () => {
	assert.equal(cleanBubbleText("MY ARCH- ENEMY"), "MY ARCH-ENEMY");
	assert.equal(cleanBubbleText("SPIDER-MAN"), "SPIDER-MAN");
	assert.equal(cleanBubbleText("NO -- WAIT"), "NO -- WAIT");
	assert.equal(cleanBubbleText("WAIT- -AND"), "WAIT- -AND");
});

test("a stutter's doubled hyphen becomes one; a dash between two words stays", () => {
	assert.equal(cleanBubbleText("W--WELL, I"), "W-WELL, I");
	assert.equal(cleanBubbleText("b--but"), "b-but");
	assert.equal(cleanBubbleText("WELL--I THINK"), "WELL--I THINK");
	assert.equal(cleanBubbleText("SO--WHAT NOW?"), "SO--WHAT NOW?");
	assert.equal(cleanBubbleText("AND THEN--"), "AND THEN--");
});

test("settings from data.json: nothing saved → Gemini filled in, no key", () => {
	assert.deepEqual(comicReaderFrom(undefined), {
		engine: "gemini",
		apiAddress: "https://generativelanguage.googleapis.com/v1beta/openai/",
		model: "gemini-3.5-flash-lite",
		secretName: "",
		readWhen: "click",
		boxOrder: "y-x",
		answerShape: "schema",
	});
	assert.deepEqual(comicReaderFrom({ engine: "nonsense" }), defaultComicReader("gemini"));
	assert.deepEqual(comicReaderFrom({ engine: "ollama", model: " qwen3.5:4b ", secretName: "" }), {
		engine: "ollama",
		apiAddress: "http://localhost:11434/v1/",
		model: "qwen3.5:4b",
		secretName: "",
		readWhen: "click",
		boxOrder: "y-x",
		answerShape: "schema",
	});
	assert.equal(comicReaderFrom({ apiAddress: "" }).apiAddress, ""); // you emptied the box
});

test("picking another engine fills in its address and model, and keeps the key", () => {
	const gemini = { ...defaultComicReader("gemini"), model: "my-model", secretName: "gemini" };
	const ollama = withEngine(gemini, "ollama");
	assert.deepEqual(ollama, {
		engine: "ollama",
		apiAddress: "http://localhost:11434/v1/",
		model: "qwen3-vl:4b-instruct",
		secretName: "gemini",
		readWhen: "click",
		boxOrder: "y-x",
		answerShape: "schema",
	});
	assert.equal(withEngine(ollama, "gemini").model, "gemini-3.5-flash-lite");
});

test("set up: Gemini needs a key that exists; Ollama needs none", () => {
	const gemini = defaultComicReader("gemini");
	assert.equal(isComicReaderSetUp(gemini, ["gemini"]), false);
	assert.equal(isComicReaderSetUp({ ...gemini, secretName: "gemini" }, ["deepseek"]), false);
	assert.equal(isComicReaderSetUp({ ...gemini, secretName: "gemini" }, ["gemini"]), true);
	assert.equal(isComicReaderSetUp(defaultComicReader("ollama"), []), true);
	assert.equal(isComicReaderSetUp({ ...defaultComicReader("ollama"), model: "" }, []), false);
});

// --- Stage 4.1, step 2: the Other engine (stage 4.1 spec §5, §6) ---

const OTHER: ComicReaderSettings = {
	...defaultComicReader("other"),
	apiAddress: "https://api.example.com/",
	model: "some-model",
};

test("the engine's facts: Gemini and Ollama from their rows with a JSON schema; Other's box order and answer shape from Settings", () => {
	const gemini = engineFacts({ ...defaultComicReader("gemini"), boxOrder: "x-y", answerShape: "object" });
	assert.equal(gemini.boxOrder, "y-x"); // Other's choices never change Gemini
	assert.equal(gemini.answerShape, "schema");
	assert.equal(gemini.needsKey, true);
	const ollama = engineFacts(defaultComicReader("ollama"));
	assert.equal(ollama.boxOrder, "x-y");
	assert.equal(ollama.answerShape, "schema");
	assert.equal(ollama.runsHere, true);
	const other = engineFacts({ ...OTHER, boxOrder: "x-y", answerShape: "object" });
	assert.equal(other.boxOrder, "x-y");
	assert.equal(other.answerShape, "object");
	assert.equal(other.needsKey, false);
	assert.equal(other.runsHere, false);
	assert.deepEqual(other.extra, {});
});

test("Other's request, JSON schema: the typed address and model, no extras, the plain prompt, no key line when the Key is empty", () => {
	const request = buildPageRequest(OTHER, null, PICTURE, "English");
	assert.equal(request.url, "https://api.example.com/chat/completions");
	assert.deepEqual(request.headers, {});
	const body = JSON.parse(request.body) as Record<string, unknown>;
	assert.deepEqual(Object.keys(body).sort(), ["messages", "model", "response_format", "stream"]); // no reasoning_effort, think, temperature
	assert.equal(body.model, "some-model");
	assert.deepEqual(body.messages, [
		{ role: "user", content: [{ type: "text", text: PAGE_PROMPT }, { type: "image_url", image_url: { url: PICTURE } }] },
	]);
	assert.equal((body.response_format as { type: string }).type, "json_schema");
	// With a key: the usual line.
	assert.deepEqual(buildPageRequest(OTHER, "made-up-key", PICTURE, "English").headers, { Authorization: "Bearer made-up-key" });
});

test("Other's request, JSON object: response_format json_object and the shape line after the prompt", () => {
	const body = JSON.parse(buildPageRequest({ ...OTHER, answerShape: "object" }, null, PICTURE, "English").body) as Record<string, unknown>;
	assert.deepEqual(body.response_format, { type: "json_object" });
	const content = (body.messages as { content: { type: string; text?: string }[] }[])[0]?.content[0];
	assert.equal(content?.text, `${PAGE_PROMPT}\n${SHAPE_LINE}`);
	assert.ok(SHAPE_LINE.includes("JSON")); // DeepSeek's json_object needs the word "JSON" in the prompt
	assert.ok(SHAPE_LINE.includes('"box_2d": [ymin, xmin, ymax, xmax]'));
	assert.equal(body.reasoning_effort, undefined);
});

test("Other's answer is checked the same way, with its own box order", () => {
	// A JSON object wrapped in ```json … ```, a line break inside the Bubble, an [xmin, …] box.
	const bubbles = { bubbles: [{ text: "HOME. IT'S\nLATE!", box_2d: [50, 120, 160, 420] }] };
	const content = "```json\n" + JSON.stringify(bubbles) + "\n```";
	assert.deepEqual(readPageReply(200, reply(content), engineFacts({ ...OTHER, boxOrder: "x-y" }).boxOrder), {
		ok: true,
		bubbles: [{ text: "HOME. IT'S LATE!", box: [0.05, 0.12, 0.11, 0.3] }],
	});
});

test("Other's problems: 'couldn't reach' stays (no 'Ollama isn't running'), and no 'ollama pull'", () => {
	assert.deepEqual(engineProblem({ kind: "no-connection", host: "localhost:1234" }, OTHER), { kind: "no-connection", host: "localhost:1234" });
	const missing = { kind: "not-found", status: 404, detail: "model 'x' not found" } as const;
	assert.equal(engineProblem(missing, OTHER).kind, "not-found");
});

test("Other in data.json: picking it empties Address, Model and Key; Box order and Answer shape are kept, also across engines", () => {
	const gemini = { ...defaultComicReader("gemini"), secretName: "gemini", boxOrder: "x-y" as const, answerShape: "object" as const };
	const other = withEngine(gemini, "other");
	assert.equal(other.apiAddress, "");
	assert.equal(other.model, "");
	assert.equal(other.secretName, ""); // emptied: a Gemini key is never sent to a typed-in service
	assert.equal(other.boxOrder, "x-y");
	assert.equal(other.answerShape, "object");
	assert.equal(withEngine(other, "gemini").apiAddress, "https://generativelanguage.googleapis.com/v1beta/openai/");
	const saved = comicReaderFrom({ engine: "other", apiAddress: " https://api.example.com/ ", model: "m", boxOrder: "x-y", answerShape: "object" });
	assert.equal(saved.engine, "other");
	assert.equal(saved.apiAddress, "https://api.example.com/");
	assert.equal(saved.boxOrder, "x-y");
	assert.equal(saved.answerShape, "object");
	assert.equal(comicReaderFrom({ engine: "other" }).apiAddress, ""); // nothing saved → empty, for you to type
	assert.equal(comicReaderFrom({ boxOrder: "z", answerShape: 3 }).boxOrder, "y-x");
	assert.equal(comicReaderFrom({ boxOrder: "z", answerShape: 3 }).answerShape, "schema");
});

test("set up: Other needs its address and model; the Key is optional, but a picked Key must exist", () => {
	assert.equal(isComicReaderSetUp(defaultComicReader("other"), []), false); // empty boxes
	assert.equal(isComicReaderSetUp({ ...OTHER, model: "" }, []), false);
	assert.equal(isComicReaderSetUp(OTHER, []), true);
	assert.equal(isComicReaderSetUp({ ...OTHER, secretName: "deepseek" }, ["deepseek"]), true);
	assert.equal(isComicReaderSetUp({ ...OTHER, secretName: "deepseek" }, []), false);
});
