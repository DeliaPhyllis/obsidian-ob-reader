// The Page text file (页面文字文件, stage 4.7 spec §7.3): one JSON file per Shelf PDF in
// _Ob Reader/Page text/, with every page read by the engine. This file holds its rules, with no
// Obsidian, so they can be tested (tests/page-text.test.ts). page-text-file.ts reads and writes it.
//
//   { "version": 1, "book": "14-BookFiles/Some book.pdf",
//     "pages": {
//       "57": { "readBy": "gemini-3.5-flash-lite", "at": "2026-12-14T20:14", "paragraphs": ["…", "…"] },
//       "58": { "readBy": "gemini-3.5-flash-lite", "at": "2026-12-14T20:15", "empty": true } } }
//
// Made for stage 10 (PDF in the Reader): a page's paragraphs become the Reader's text blocks, as a
// comic page's Bubbles do (pageTextBlocks). Pages are kept by their number, from 1: a PDF's pages
// have no names. The file is found by the "book" path inside it, like the Comic text files (the
// same name rules: comics/comic-text.ts), so it follows renames and stage 4.6's coming back.

import type { TextBlock } from "../books/text-blocks.ts";

export interface SavedPageText {
	readBy: string; // the model that read it
	at: string; // when, "2026-12-14T20:14" (your computer's time)
	paragraphs?: string[]; // in reading order
	empty?: true; // no text on this page: never read (or paid for) again
}

export interface PageText {
	version: 1;
	book: string; // the PDF's path in the vault
	pages: Record<string, SavedPageText>; // by page number, "57"
}

export function newPageText(bookPath: string): PageText {
	return { version: 1, book: bookPath, pages: {} };
}

// A page just read → what's saved. No paragraphs → "empty".
export function savedPageText(readBy: string, at: string, paragraphs: readonly string[]): SavedPageText {
	return paragraphs.length === 0 ? { readBy, at, empty: true } : { readBy, at, paragraphs: [...paragraphs] };
}

// The file with one page added or replaced (a new object: the old one isn't changed).
export function withPageText(text: PageText, page: number, saved: SavedPageText): PageText {
	return { ...text, pages: { ...text.pages, [String(page)]: saved } };
}

// The saved page, or null when it hasn't been read.
export function pageTextOf(text: PageText, page: number): SavedPageText | null {
	const key = String(page);
	return Object.prototype.hasOwnProperty.call(text.pages, key) ? (text.pages[key] ?? null) : null;
}

// What [Copy] puts on the clipboard: the paragraphs with an empty line between them.
export function pageTextForCopy(saved: SavedPageText): string {
	return (saved.paragraphs ?? []).join("\n\n");
}

// For stage 10: a saved page's paragraphs → the Reader's text blocks, one paragraph each, in
// reading order; "line" is the paragraph's number on the page (0 = the first). Empty → none.
export function pageTextBlocks(saved: SavedPageText): TextBlock[] {
	return (saved.paragraphs ?? []).map((text, index) => ({ kind: "paragraph", level: 0, text, line: index }));
}

// The file's text: JSON with two-space steps, so you can read it in a text editor.
export function pageTextJson(text: PageText): string {
	return `${JSON.stringify(text, null, 2)}\n`;
}

// The same file with its book at a new path (a rename, or stage 4.6's coming back).
export function withBookPath(text: PageText, bookPath: string): PageText {
	return { ...text, book: bookPath };
}

// Read the file's text. null: it isn't a Page text file Ob Reader can read (not JSON, another
// version, no "book" or "pages"). Then it's set aside and a new one started (spec §7.3).
// One broken page inside a good file is left out (it'll be read again); so is a page whose key
// isn't a page number.
export function readPageText(json: string): PageText | null {
	let data: unknown;
	try {
		data = JSON.parse(json);
	} catch {
		return null;
	}
	if (!isObject(data) || data.version !== 1 || typeof data.book !== "string" || !isObject(data.pages)) return null;
	const pages: Record<string, SavedPageText> = {};
	for (const [key, value] of Object.entries(data.pages)) {
		if (!/^[1-9]\d*$/.test(key)) continue;
		const page = pageFrom(value);
		if (page) pages[key] = page;
	}
	return { version: 1, book: data.book, pages };
}

function pageFrom(value: unknown): SavedPageText | null {
	if (!isObject(value) || typeof value.readBy !== "string" || typeof value.at !== "string") return null;
	const paragraphs = Array.isArray(value.paragraphs)
		? (value.paragraphs as unknown[]).filter((one): one is string => typeof one === "string" && one.trim() !== "")
		: [];
	if (paragraphs.length > 0) return { readBy: value.readBy, at: value.at, paragraphs };
	if (value.empty === true) return { readBy: value.readBy, at: value.at, empty: true };
	return null; // neither paragraphs nor "empty": read it again
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
