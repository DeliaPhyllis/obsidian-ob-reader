// Page text (页面文字, stage 4.7 spec §7.2): the prompt for one page of a scanned PDF, and reading
// the answer. No Obsidian here, so it can be tested (tests/page-text-prompt.test.ts, a golden test
// like Ask AI's). It goes to the same engine as comics, through the same request code
// (comics/page-reading.ts buildPictureRequest, comics/page-request.ts sendPicture); only the
// question and the answer's shape are its own: a list of paragraphs, not Bubbles with boxes.

import type { AskProblem, AskRequest } from "../tools/ask-ai.ts";
import type { ComicReaderSettings } from "../comics/engines.ts";
import { buildPictureRequest, replyObject } from "../comics/page-reading.ts";

// The page prompt (spec §7.2), with the book's language in English ("Chinese"), or null when the
// book's language is Not set: then it says "a book", and the engine guesses.
// (Claude's detail: footnotes come last, as their own paragraphs; a page with no text gets an
// empty list, so it's saved as "empty" and never sent again.)
export function pageTextPrompt(languageName: string | null): string {
	const book = languageName === null ? "a book" : `a book in ${languageName}`;
	return [
		`This is one page of ${book}. Copy all its text in reading order (columns one after the other), one paragraph per item.`,
		"",
		"Rules:",
		"- Join a paragraph's lines. Join a word broken by a hyphen at a line end.",
		"- Keep the text exactly as written: never translate or correct it.",
		"- Leave out page numbers and running headers (the book or chapter title repeated at the top or bottom of every page).",
		"- Headings are paragraphs of their own. Footnotes come last, each as its own paragraph.",
		"- If the page has no text, give an empty list.",
	].join("\n");
}

// The line added for an engine set to Answer shape "JSON object" (as comics' SHAPE_LINE).
export const PAGE_TEXT_SHAPE_LINE = 'Answer in JSON only, in this shape: {"paragraphs": ["...", "..."]}';

// The answer's shape: an object with a list of texts called "paragraphs".
const PARAGRAPHS_SCHEMA = {
	type: "json_schema",
	json_schema: {
		name: "paragraphs",
		schema: {
			type: "object",
			properties: { paragraphs: { type: "array", items: { type: "string" } } },
			required: ["paragraphs"],
		},
	},
};

// The request for one page: "picture" is the page as a data: address; "key" null = no key line.
export function buildPageTextRequest(
	settings: ComicReaderSettings,
	key: string | null,
	picture: string,
	languageName: string | null,
): AskRequest {
	return buildPictureRequest(settings, key, picture, {
		prompt: pageTextPrompt(languageName),
		shapeLine: PAGE_TEXT_SHAPE_LINE,
		schema: PARAGRAPHS_SCHEMA,
	});
}

export type PageTextReply = { ok: true; paragraphs: string[] } | { ok: false; problem: AskProblem };

// Read the answer. Not the shape → a strange reply (nothing saved). Each paragraph is cleaned
// (cleanParagraph); empty ones are dropped, so an empty list means the page has no text.
export function readPageTextReply(status: number, body: string): PageTextReply {
	const answer = replyObject(status, body);
	if (!answer.ok) return answer;
	const list = (answer.value as { paragraphs?: unknown }).paragraphs;
	if (!Array.isArray(list)) return { ok: false, problem: { kind: "strange-reply" } };
	const paragraphs = (list as unknown[])
		.map((item) => (typeof item === "string" ? cleanParagraph(item) : ""))
		.filter((text) => text !== "");
	return { ok: true, paragraphs };
}

// One paragraph's text: line breaks and runs of spaces → one space. Chinese and Japanese lines are
// joined with no space between two of their letters ("第一\n行" → "第一行"), as a book prints them.
// (The prompt asks the engine to join broken words; a hyphen it left is kept: "well- known" can't
// be told from "Ober- und Unterseite", so the text stays as the engine gave it, spaces made one.)
export function cleanParagraph(text: string): string {
	return text
		.replace(/(\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}|[，。、；：？！」』）])\s*\n\s*(?=\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}|[「『（])/gu, "$1")
		.replace(/\s+/g, " ")
		.trim();
}

// A language's English name for the prompt: the saved language (a code like "zh", or a name typed
// in the box) → "Chinese". "nameOf" is the browser's (languages.ts browserName). Not set → null.
export function promptLanguageName(saved: string | undefined, nameOf: (code: string, inLanguage: string) => string | undefined): string | null {
	if (saved === undefined || saved.trim() === "") return null;
	return nameOf(saved, "en") ?? saved.trim();
}
