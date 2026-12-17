// Reading a page (识别一页, stage 4 spec §5.2, §5.3, §6): the request and the answer check.
// No Obsidian here, so it can be tested (tests/page-reading.test.ts). page-request.ts sends it.
//
// The page goes to the engine as a picture inside a JSON request. A picture is bytes, and JSON is
// text, so the bytes are written as letters first: base64 (a way to write any bytes with 64 safe
// characters, A–Z a–z 0–9 + /). "data:image/jpeg;base64,/9j/4AAQ…" is a whole picture in one text.
//
// The answer must have a fixed shape, so the request carries a JSON schema (JSON 结构定义): "give
// an object with a list called bubbles; each one has a text and a box_2d of numbers". A service
// with no JSON schema (Other engine, Answer shape "JSON object", stage 4.1) is asked for any JSON
// object instead, and the prompt shows the shape.

import { type AskProblem, type AskRequest, chatAddress, replyProblem } from "../tools/ask-ai.ts";
import { type BoxOrder, type ComicReaderSettings, engineFacts } from "./engines.ts";

// Step 1's prompt-2 (stage-4/ocr-test/prompt-2.txt in the planning folder), letter for letter for an
// English comic. Stage 11 step 6 (spec §8.4): the comic's language is put in ("a German comic"), the
// name Ask AI is told (the Language record's askAiName). The hyphen examples stay English's.
export function pagePrompt(languageName: string): string {
	const article = /^[AEIOU]/.test(languageName) ? "an" : "a";
	return [
	`This is one page of ${article} ${languageName} comic. Copy the text of every speech bubble, thought bubble and caption box on it.`,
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
}

// Stage 4.1 (spec §5): the line added for Answer shape "JSON object", as research 10 Part 3 used
// it with DeepSeek. Its box order is the prompt's own: the Box order setting says how the model
// really writes boxes (Qwen writes [xmin, …] even when asked for [ymin, …]), not what is asked.
export const SHAPE_LINE = 'Answer in JSON only, in this shape: {"bubbles": [{"text": "...", "box_2d": [ymin, xmin, ymax, xmax]}]}';

// The answer's shape (spec §5.2).
const BUBBLES_SCHEMA = {
	type: "json_schema",
	json_schema: {
		name: "bubbles",
		schema: {
			type: "object",
			properties: {
				bubbles: {
					type: "array",
					items: {
						type: "object",
						properties: { text: { type: "string" }, box_2d: { type: "array", items: { type: "integer" } } },
						required: ["text"],
					},
				},
			},
			required: ["bubbles"],
		},
	},
};

// One Bubble as Ob Reader keeps it. box: x, y, width, height, each 0–1 from the page's top-left
// corner (spec §7). No box: the engine gave none, or a broken one.
export interface Bubble {
	text: string;
	box?: [number, number, number, number];
}

// Why a page couldn't be read: Ask AI's problem kinds, plus three of a local engine (spec §4,
// step 2.5). The words come from Ollama itself (checked 2026-12-08 on the human's PC, Ollama 0.40.21).
export type ComicProblem =
	| AskProblem
	| { kind: "local-not-running"; host: string } // nothing answers at the engine's address on this computer
	| { kind: "context-too-small" } // 400 "request (4338 tokens) exceeds the available context size (4096 tokens)"
	| { kind: "model-missing"; model: string }; // 404 "model 'x' not found": "ollama pull x"

export type PageReply = { ok: true; bubbles: Bubble[] } | { ok: false; problem: AskProblem };

// The request for one page. "picture": the page as a data: address. "key": null = no key line
// (an engine that needs none, with the Key left empty). "languageName": the comic's language for
// the prompt ("English").
export function buildPageRequest(settings: ComicReaderSettings, key: string | null, picture: string, languageName: string): AskRequest {
	return buildPictureRequest(settings, key, picture, { prompt: pagePrompt(languageName), shapeLine: SHAPE_LINE, schema: BUBBLES_SCHEMA });
}

// What a picture request asks (stage 4.7: comics ask for Bubbles, Page text for paragraphs). "shapeLine"
// is added under the prompt for an engine set to Answer shape "JSON object"; else "schema" is sent.
export interface PictureAsk {
	prompt: string;
	shapeLine: string;
	schema: unknown;
}

// One picture and one question, for the engine in Settings → Comics in the Reader (stage 4.7: shared
// by comics and Page text, so both send the same way).
export function buildPictureRequest(settings: ComicReaderSettings, key: string | null, picture: string, ask: PictureAsk): AskRequest {
	const facts = engineFacts(settings);
	const object = facts.answerShape === "object";
	return {
		url: chatAddress(settings.apiAddress),
		method: "POST",
		contentType: "application/json",
		headers: key === null ? {} : { Authorization: `Bearer ${key}` },
		body: JSON.stringify({
			model: settings.model,
			...facts.extra,
			messages: [
				{
					role: "user",
					content: [
						{ type: "text", text: object ? `${ask.prompt}\n${ask.shapeLine}` : ask.prompt },
						{ type: "image_url", image_url: { url: picture } },
					],
				},
			],
			response_format: object ? { type: "json_object" } : ask.schema,
			stream: false,
		}),
	};
}

// Read the reply (spec §5.3). Not the JSON shape → a strange reply (a failure, nothing saved).
// An empty text is dropped; a box that isn't 4 numbers inside 0–1000 is dropped (its Bubble stays).
export function readPageReply(status: number, body: string, boxOrder: BoxOrder): PageReply {
	const answer = replyObject(status, body);
	if (!answer.ok) return answer;
	const list = field(answer.value, "bubbles");
	if (!Array.isArray(list)) return { ok: false, problem: { kind: "strange-reply" } };

	const bubbles: Bubble[] = [];
	for (const item of list as unknown[]) {
		const raw = field(item, "text");
		const text = typeof raw === "string" ? cleanBubbleText(raw) : "";
		if (text === "") continue;
		const box = boxFrom(field(item, "box_2d"), boxOrder);
		bubbles.push(box ? { text, box } : { text });
	}
	return { ok: true, bubbles };
}

// The JSON object the model wrote in its answer (stage 4.7: shared by comics and Page text). A status
// that isn't 2xx → its problem; no text or no JSON in it → a strange reply.
export function replyObject(status: number, body: string): { ok: true; value: unknown } | { ok: false; problem: AskProblem } {
	if (status < 200 || status >= 300) return { ok: false, problem: replyProblem(status, body) };
	const content = field(field(firstOf(field(parseJson(body), "choices")), "message"), "content");
	if (typeof content !== "string") return { ok: false, problem: { kind: "strange-reply" } };
	const value = parseJson(jsonPart(content));
	if (typeof value !== "object" || value === null) return { ok: false, problem: { kind: "strange-reply" } };
	return { ok: true, value };
}

// Ask AI's problem → what it means for this engine (spec §4). "context too small" is checked for
// every engine (one general rule: only Ollama says it today); the other two only for an engine that
// runs on this computer, where "can't reach" means the program isn't running.
export function engineProblem(problem: AskProblem, settings: ComicReaderSettings): ComicProblem {
	const runsHere = engineFacts(settings).runsHere;
	if (problem.kind === "no-connection" && runsHere) return { kind: "local-not-running", host: problem.host };
	if ((problem.kind === "refused" || problem.kind === "not-found") && /exceeds the available context size/i.test(problem.detail)) {
		return { kind: "context-too-small" };
	}
	if (problem.kind === "not-found" && runsHere && /\bmodel\b.*\bnot found\b/i.test(problem.detail)) {
		return { kind: "model-missing", model: settings.model };
	}
	return problem;
}

// A Bubble's text, the same way for every engine (spec §5.3):
// - line breaks and runs of spaces become one space (Qwen3.5 keeps a bubble's line breaks);
// - the hyphen fix (step 1): "ARCH- ENEMY" → "ARCH-ENEMY" (a line-end hyphen the engine didn't join);
// - a stutter's doubled hyphen becomes one: "W--WELL" → "W-WELL", "B--BUT" → "B-BUT". Only when
//   the letters before "--" start the word after it, so a real dash stays: "WELL--I THINK",
//   "NO -- WAIT". (Claude's detail: research 10's rule said "between two letters", which would
//   also change "WELL--I".)
export function cleanBubbleText(text: string): string {
	return text
		.replace(/\s+/g, " ")
		.trim()
		.replace(/(\p{L})- (?=\p{L})/gu, "$1-")
		.replace(/(?<!\p{L})(\p{L}{1,3})--(?=(\p{L}+))/gu, (whole: string, before: string, after: string) =>
			after.toLowerCase().startsWith(before.toLowerCase()) ? `${before}-` : whole,
		);
}

// A box from the engine → [x, y, width, height] on 0–1, or null when it isn't usable.
export function boxFrom(value: unknown, order: BoxOrder): [number, number, number, number] | null {
	if (!Array.isArray(value) || value.length !== 4) return null;
	const numbers = value as unknown[];
	if (!numbers.every((one) => typeof one === "number" && Number.isFinite(one) && one >= 0 && one <= 1000)) return null;
	const [a, b, c, d] = numbers as [number, number, number, number];
	const [yMin, xMin, yMax, xMax] = order === "y-x" ? [a, b, c, d] : [b, a, d, c];
	if (xMax <= xMin || yMax <= yMin) return null;
	const share = (n: number) => Math.round(n * 10) / 10000; // 0–1000 → 0–1, 4 decimals
	return [share(xMin), share(yMin), share(xMax - xMin), share(yMax - yMin)];
}

// --- Helpers ---

// The JSON inside the model's text: models sometimes wrap it in ```json … ```.
function jsonPart(content: string): string {
	const start = content.indexOf("{");
	const end = content.lastIndexOf("}");
	return start >= 0 && end > start ? content.slice(start, end + 1) : content;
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
