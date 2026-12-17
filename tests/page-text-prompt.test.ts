// Automatic tests for pdf/page-text-prompt.ts (stage 4.7 spec §7.2): the Page text prompt (a golden
// test, 金标准测试, like Ask AI's: the prompt is what the AI company reads, so any change to it must
// be on purpose), the request, and reading the answer. No test goes on the internet.
// Run them with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	PAGE_TEXT_SHAPE_LINE,
	buildPageTextRequest,
	cleanParagraph,
	pageTextPrompt,
	promptLanguageName,
	readPageTextReply,
} from "../src/pdf/page-text-prompt.ts";
import { buildPageRequest, pagePrompt } from "../src/comics/page-reading.ts";
import { type ComicReaderSettings, defaultComicReader } from "../src/comics/engines.ts";

const PICTURE = "data:image/jpeg;base64,AAAA";

function reply(content: unknown): string {
	return JSON.stringify({ choices: [{ message: { role: "assistant", content: typeof content === "string" ? content : JSON.stringify(content) } }] });
}

const RULES = [
	"",
	"Rules:",
	"- Join a paragraph's lines. Join a word broken by a hyphen at a line end.",
	"- Keep the text exactly as written: never translate or correct it.",
	"- Leave out page numbers and running headers (the book or chapter title repeated at the top or bottom of every page).",
	"- Headings are paragraphs of their own. Footnotes come last, each as its own paragraph.",
	"- If the page has no text, give an empty list.",
];

test("golden: the Page text prompt with the book's language", () => {
	assert.equal(
		pageTextPrompt("Chinese"),
		[
			"This is one page of a book in Chinese. Copy all its text in reading order (columns one after the other), one paragraph per item.",
			...RULES,
		].join("\n"),
	);
});

test("golden: the Page text prompt when the language is Not set (\"a book\", the engine guesses)", () => {
	assert.equal(
		pageTextPrompt(null),
		["This is one page of a book. Copy all its text in reading order (columns one after the other), one paragraph per item.", ...RULES].join("\n"),
	);
});

test("the prompt's language: a saved code → its English name; a typed name stays; Not set → none", () => {
	const nameOf = (code: string, inLanguage: string) => (inLanguage === "en" ? { zh: "Chinese", de: "German" }[code] : undefined);
	assert.equal(promptLanguageName("zh", nameOf), "Chinese");
	assert.equal(promptLanguageName("de", nameOf), "German");
	assert.equal(promptLanguageName("Klingon", nameOf), "Klingon");
	assert.equal(promptLanguageName(undefined, nameOf), null);
	assert.equal(promptLanguageName("  ", nameOf), null);
});

test("Gemini's request: the engine's own values, the page prompt, the picture and the paragraphs schema", () => {
	const settings: ComicReaderSettings = { ...defaultComicReader("gemini"), secretName: "gemini" };
	const request = buildPageTextRequest(settings, "made-up-key", PICTURE, "English");
	assert.equal(request.url, "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
	assert.deepEqual(request.headers, { Authorization: "Bearer made-up-key" });
	const body = JSON.parse(request.body) as Record<string, unknown>;
	assert.equal(body.model, "gemini-3.5-flash-lite");
	assert.equal(body.reasoning_effort, "low");
	assert.deepEqual(body.messages, [
		{ role: "user", content: [{ type: "text", text: pageTextPrompt("English") }, { type: "image_url", image_url: { url: PICTURE } }] },
	]);
	const format = body.response_format as { type: string; json_schema: { name: string; schema: unknown } };
	assert.equal(format.type, "json_schema");
	assert.equal(format.json_schema.name, "paragraphs");
	assert.deepEqual(format.json_schema.schema, {
		type: "object",
		properties: { paragraphs: { type: "array", items: { type: "string" } } },
		required: ["paragraphs"],
	});
});

test("Ollama's request: no key line, its own extra values", () => {
	const body = JSON.parse(buildPageTextRequest(defaultComicReader("ollama"), null, PICTURE, null).body) as Record<string, unknown>;
	assert.equal(body.model, "qwen3-vl:4b-instruct");
	assert.equal(body.think, false);
	assert.equal(body.temperature, 0);
});

test("an engine set to Answer shape \"JSON object\": json_object, and the shape line under the prompt", () => {
	const other: ComicReaderSettings = { ...defaultComicReader("other"), apiAddress: "https://api.example.com/v1/", model: "some-model", answerShape: "object" };
	const body = JSON.parse(buildPageTextRequest(other, null, PICTURE, "English").body) as Record<string, unknown>;
	assert.deepEqual(body.response_format, { type: "json_object" });
	const content = (body.messages as { content: { text?: string }[] }[])[0]?.content[0];
	assert.equal(content?.text, `${pageTextPrompt("English")}\n${PAGE_TEXT_SHAPE_LINE}`);
	assert.ok(PAGE_TEXT_SHAPE_LINE.includes("JSON")); // DeepSeek's json_object needs the word "JSON"
});

test("comics still send exactly their own prompt (the shared request code changed nothing)", () => {
	const body = JSON.parse(buildPageRequest(defaultComicReader("gemini"), null, PICTURE, "English").body) as {
		messages: { content: { text?: string }[] }[];
		response_format: { json_schema: { name: string } };
	};
	assert.equal(body.messages[0]?.content[0]?.text, pagePrompt("English"));
	assert.equal(body.response_format.json_schema.name, "bubbles");
});

test("reading the answer: the paragraphs, cleaned, empty ones dropped", () => {
	const result = readPageTextReply(200, reply({ paragraphs: ["The first  line\nand the second.", "  ", "Second paragraph."] }));
	assert.deepEqual(result, { ok: true, paragraphs: ["The first line and the second.", "Second paragraph."] });
});

test("reading the answer: a page with no text → an empty list (saved as empty)", () => {
	assert.deepEqual(readPageTextReply(200, reply({ paragraphs: [] })), { ok: true, paragraphs: [] });
});

test("reading the answer: JSON wrapped in ```json … ``` (as a JSON-object engine may write it)", () => {
	const content = '```json\n{"paragraphs": ["One."]}\n```';
	assert.deepEqual(readPageTextReply(200, reply(content)), { ok: true, paragraphs: ["One."] });
});

test("reading the answer: broken ones are strange replies", () => {
	const strange = { ok: false, problem: { kind: "strange-reply" } };
	assert.deepEqual(readPageTextReply(200, "not json"), strange);
	assert.deepEqual(readPageTextReply(200, reply("no json here")), strange);
	assert.deepEqual(readPageTextReply(200, reply({ bubbles: [] })), strange);
	assert.deepEqual(readPageTextReply(200, reply({ paragraphs: "one" })), strange);
	assert.deepEqual(readPageTextReply(200, JSON.stringify({ choices: [] })), strange);
});

test("reading the answer: a paragraph that isn't text is dropped", () => {
	assert.deepEqual(readPageTextReply(200, reply({ paragraphs: ["A.", 3, null, "B."] })), { ok: true, paragraphs: ["A.", "B."] });
});

test("reading the answer: an error status is the engine's problem, as for comics", () => {
	const result = readPageTextReply(401, '{"error":{"message":"bad key"}}');
	assert.equal(result.ok, false);
	assert.equal(result.ok === false && result.problem.kind, "wrong-key");
});

test("a paragraph's lines: one space between English lines, none between Chinese lines", () => {
	assert.equal(cleanParagraph("  It was a\n dark night.  "), "It was a dark night.");
	assert.equal(cleanParagraph("中世纪的欧洲\n是一个"), "中世纪的欧洲是一个");
	assert.equal(cleanParagraph("他说，\n“好。”"), "他说， “好。”");
	assert.equal(cleanParagraph("欧洲\nEurope"), "欧洲 Europe");
});
