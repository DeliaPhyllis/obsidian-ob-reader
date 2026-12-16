// The Comic text file (漫画文字文件, stage 4 spec §7): one JSON file per comic in
// _Ob Reader/Comic text/, with every read page's Bubbles. This file holds its rules, with no
// Obsidian, so they can be tested (tests/comic-text.test.ts). comic-text-file.ts reads and writes it.
//
//   { "version": 1, "comic": "Comics/Spider-Man 001.cbz",
//     "pages": {
//       "page07.jpg": { "readBy": "gemini-3.5-flash-lite", "at": "2026-12-10T20:14", "width": 1988, "height": 3056,
//         "bubbles": [ { "text": "I'M GONNA FIND HIM, MJ.", "box": [0.12, 0.05, 0.30, 0.11] } ] },
//       "page08.jpg": { "readBy": "gemini-3.5-flash-lite", "at": "2026-12-10T20:15", "empty": true } } }
//
// Pages are kept by their picture's name inside the CBZ, so a page added to or removed from the
// comic doesn't move text to the wrong page.

import type { Bubble } from "./page-reading.ts";
import type { TextBlock } from "../books/text-blocks.ts";

export interface SavedBubble extends Bubble {
	edited?: true; // you fixed or added it (spec §10, step 6)
}

export interface SavedPage {
	readBy: string; // the model that read it
	at: string; // when, "2026-12-10T20:14" (your computer's time)
	width?: number; // the picture's size in pixels, as it is in the CBZ
	height?: number;
	bubbles?: SavedBubble[]; // in reading order
	empty?: true; // no Bubbles on this page: never read (or paid for) again
}

export interface ComicText {
	version: 1;
	comic: string; // the comic's path in the vault
	pages: Record<string, SavedPage>;
}

export function newComicText(comicPath: string): ComicText {
	return { version: 1, comic: comicPath, pages: {} };
}

// The file's name for a comic: its name without ".cbz", "Spider-Man 001.json". Number 2 and on
// are for a second comic with the same name in another folder: "Spider-Man 001 (2).json".
export function comicTextName(comicBaseName: string, number = 1): string {
	return number <= 1 ? `${comicBaseName}.json` : `${comicBaseName} (${number}).json`;
}

// --- Stage 4, step 7: which file belongs to which comic (spec §7) ---
// A file is found by the "comic" path inside it, not by its name: a renamed comic keeps its file
// (only the path inside changes), and two comics with the same name each have their own file.

// The name for a comic's new file: the first of "X.json", "X (2).json", "X (3).json"… not taken.
export function freeComicTextName(comicBaseName: string, taken: (name: string) => boolean): string {
	for (let number = 1; ; number++) {
		const name = comicTextName(comicBaseName, number);
		if (!taken(name)) return name;
	}
}

// Is this a file name to look at? Only ".json", and not a file set aside ("… (unreadable).json").
export function isComicTextFileName(name: string): boolean {
	return name.endsWith(".json") && !/ \(unreadable(?: \d+)?\)\.json$/.test(name);
}

// Two files that say they hold the same comic (for example a copy you made by hand): the one
// with the shortest name is used ("X.json" before "X (copy).json"), then the first by A–Z.
export function preferredComicTextName(a: string, b: string): string {
	if (a.length !== b.length) return a.length < b.length ? a : b;
	return a < b ? a : b;
}

// Could this file be the comic's by its name ("X.json", "X (2).json"…)? Used only for a file Ob
// Reader can't read, whose "comic" path is unknown: it's set aside when that comic is opened.
export function isComicTextNameOf(name: string, comicBaseName: string): boolean {
	if (name === comicTextName(comicBaseName)) return true;
	const prefix = `${comicBaseName} (`;
	if (!name.startsWith(prefix) || !name.endsWith(").json")) return false;
	return /^[1-9]\d*$/.test(name.slice(prefix.length, -").json".length));
}

// A file or a folder was renamed or moved from oldPath to newPath: the comic's new path, or null
// when this comic isn't affected. (A folder: every comic inside it moves with it.)
export function renamedComicPath(comicPath: string, oldPath: string, newPath: string): string | null {
	if (comicPath === oldPath) return newPath;
	if (comicPath.startsWith(oldPath + "/")) return newPath + comicPath.slice(oldPath.length);
	return null;
}

// A page just read → what's saved. No Bubbles → "empty".
export function savedPage(readBy: string, at: string, size: { width: number; height: number } | null, bubbles: Bubble[]): SavedPage {
	const page: SavedPage = { readBy, at };
	if (size) {
		page.width = size.width;
		page.height = size.height;
	}
	if (bubbles.length === 0) page.empty = true;
	else page.bubbles = bubbles.map((bubble) => ({ ...bubble }));
	return page;
}

// "at": your computer's time to the minute, "2026-12-10T20:14".
export function minuteStamp(date: Date): string {
	const two = (n: number) => String(n).padStart(2, "0");
	return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}T${two(date.getHours())}:${two(date.getMinutes())}`;
}

// The file with one page added or replaced (a new object: the old one isn't changed).
export function withPage(text: ComicText, image: string, page: SavedPage): ComicText {
	return { ...text, pages: { ...text.pages, [image]: page } };
}

// Has this page been read? (A page in the file is never read again, spec §5.1.)
export function pageOf(text: ComicText, image: string): SavedPage | null {
	return Object.prototype.hasOwnProperty.call(text.pages, image) ? (text.pages[image] ?? null) : null;
}

// A saved page's Bubbles → the Reader's text blocks (spec §6, §18): one paragraph each, in reading
// order, so Words, colors, the Word card and the Count bar work as in a note or a book. "line" is
// the Bubble's number on the page (0 = the first), its "where". An empty page → no blocks.
export function bubbleBlocks(page: SavedPage): TextBlock[] {
	return (page.bubbles ?? []).map((bubble, index) => ({ kind: "paragraph", level: 0, text: bubble.text, line: index }));
}

// The file's text: JSON with two-space steps, so you can read it in a text editor.
export function comicTextJson(text: ComicText): string {
	return `${JSON.stringify(text, null, 2)}\n`;
}

// Read the file's text. null: it isn't a Comic text file Ob Reader can read (not JSON, another
// version, no "comic" or "pages"). Then it's set aside and a new one started (spec §7).
// One broken page inside a good file is left out (it'll be read again); one broken Bubble too.
export function readComicText(json: string): ComicText | null {
	let data: unknown;
	try {
		data = JSON.parse(json);
	} catch {
		return null;
	}
	if (!isObject(data) || data.version !== 1 || typeof data.comic !== "string" || !isObject(data.pages)) return null;
	const pages: Record<string, SavedPage> = {};
	for (const [image, value] of Object.entries(data.pages)) {
		const page = pageFrom(value);
		if (page) pages[image] = page;
	}
	return { version: 1, comic: data.comic, pages };
}

function pageFrom(value: unknown): SavedPage | null {
	if (!isObject(value) || typeof value.readBy !== "string" || typeof value.at !== "string") return null;
	const page: SavedPage = { readBy: value.readBy, at: value.at };
	if (isSize(value.width) && isSize(value.height)) {
		page.width = value.width;
		page.height = value.height;
	}
	const bubbles = Array.isArray(value.bubbles) ? (value.bubbles as unknown[]).map(bubbleFrom).filter((one) => one !== null) : [];
	if (bubbles.length > 0) page.bubbles = bubbles;
	else if (value.empty === true) page.empty = true;
	else return null; // neither Bubbles nor "empty": read it again
	return page;
}

function bubbleFrom(value: unknown): SavedBubble | null {
	if (!isObject(value) || typeof value.text !== "string" || value.text.trim() === "") return null;
	const bubble: SavedBubble = { text: value.text };
	const box = value.box;
	if (Array.isArray(box) && box.length === 4 && box.every((n) => typeof n === "number" && n >= 0 && n <= 1)) {
		bubble.box = box as [number, number, number, number];
	}
	if (value.edited === true) bubble.edited = true;
	return bubble;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSize(value: unknown): value is number {
	return typeof value === "number" && Number.isInteger(value) && value > 0;
}

// --- Stage 4, step 6: fixing a Bubble by hand (spec §10.1) ---
// Each gives a new page (the old one isn't changed). A fixed, moved or added Bubble gets
// "edited: true"; its box stays. A page with no Bubbles left is "empty" (never read again).

// The Bubble "index" with the text you typed. Empty (or only spaces) deletes it; the same text
// changes nothing (so it isn't marked "edited").
export function withBubbleText(page: SavedPage, index: number, typed: string): SavedPage {
	const bubbles = [...(page.bubbles ?? [])];
	const old = bubbles[index];
	if (!old) return page;
	const text = typed.trim();
	if (text === old.text) return page;
	if (text === "") bubbles.splice(index, 1);
	else bubbles[index] = { ...old, text, edited: true };
	return withBubbles(page, bubbles);
}

// A Bubble you add, with no box (so no outline), at the place "at" (release 1.8.1 spec §3:
// 0 = first; no place, or past the end = last). Empty: nothing is added.
export function withBubbleAdded(page: SavedPage, typed: string, at?: number): SavedPage {
	const text = typed.trim();
	if (text === "") return page;
	const bubbles = [...(page.bubbles ?? [])];
	const place = at === undefined ? bubbles.length : Math.max(0, Math.min(at, bubbles.length));
	bubbles.splice(place, 0, { text, edited: true });
	return withBubbles(page, bubbles);
}

// Move the Bubble "index" one place up (-1) or down (+1) in the reading order. At the top or the
// bottom: nothing changes. Only the Bubble you moved is marked "edited".
export function withBubbleMoved(page: SavedPage, index: number, step: -1 | 1): SavedPage {
	return withBubbleMovedTo(page, index, index + step);
}

// Release 1.8.1 (spec §3, Shift + click ↑ ↓): move the Bubble "index" to the place "to" (0 = the
// top, the last place = the bottom; further is kept inside the page). Already there: nothing changes.
export function withBubbleMovedTo(page: SavedPage, index: number, to: number): SavedPage {
	const bubbles = [...(page.bubbles ?? [])];
	const moved = bubbles[index];
	const place = Math.max(0, Math.min(to, bubbles.length - 1));
	if (!moved || place === index) return page;
	bubbles.splice(index, 1);
	bubbles.splice(place, 0, { ...moved, edited: true });
	return withBubbles(page, bubbles);
}

// How many Bubbles on the page you fixed, moved or added: the Read again box warns about them (§10.2).
export function fixedBubbleCount(page: SavedPage): number {
	return (page.bubbles ?? []).filter((bubble) => bubble.edited === true).length;
}

function withBubbles(page: SavedPage, bubbles: SavedBubble[]): SavedPage {
	const next: SavedPage = { readBy: page.readBy, at: page.at };
	if (page.width !== undefined && page.height !== undefined) {
		next.width = page.width;
		next.height = page.height;
	}
	if (bubbles.length === 0) next.empty = true;
	else next.bubbles = bubbles;
	return next;
}

// --- Release 1.8.1 (spec §5): Undo after a Bubble change ---
// One change = one edit: from opening a box (✎, +↑, +↓, + Add a Bubble) until it closes. The page
// as it was when the box opened ("before") and as it is when it closes ("after").

export interface BubbleChange {
	before: SavedPage;
	after: SavedPage;
}

// The edit's change, or null: the page is the same as before (nothing to undo, no message).
export function bubbleChange(before: SavedPage, after: SavedPage): BubbleChange | null {
	return samePage(before, after) ? null : { before, after };
}

// Undo: the page as it was before, or null when the page in the file isn't the one that change
// saved any more (read again, changed in another Reader, or already undone): nothing to undo.
export function undoneBubbleChange(now: SavedPage, change: BubbleChange): SavedPage | null {
	return samePage(now, change.after) ? change.before : null;
}

function samePage(a: SavedPage, b: SavedPage): boolean {
	return JSON.stringify(a) === JSON.stringify(b);
}
