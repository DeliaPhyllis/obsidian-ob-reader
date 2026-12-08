// Automatic tests for comics/comic-text.ts: the Comic text file's rules (stage 4 spec §7).
// Run them with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	bubbleBlocks,
	comicTextJson,
	comicTextName,
	minuteStamp,
	newComicText,
	pageOf,
	readComicText,
	savedPage,
	withPage,
} from "../src/comics/comic-text.ts";

const COMIC = "Comics/Spider-Man 001.cbz";

test("the file's name is the comic's name with .json", () => {
	assert.equal(comicTextName("Spider-Man 001"), "Spider-Man 001.json");
});

test("a page read now: its model, time, size and Bubbles; no Bubbles → empty", () => {
	const bubbles = [{ text: "HI.", box: [0.1, 0.2, 0.3, 0.4] as [number, number, number, number] }];
	assert.deepEqual(savedPage("gemini-3.5-flash-lite", "2026-12-10T20:14", { width: 1988, height: 3056 }, bubbles), {
		readBy: "gemini-3.5-flash-lite",
		at: "2026-12-10T20:14",
		width: 1988,
		height: 3056,
		bubbles,
	});
	assert.deepEqual(savedPage("m", "t", null, []), { readBy: "m", at: "t", empty: true });
});

test("adding pages keeps the others, and the old file isn't changed", () => {
	const empty = newComicText(COMIC);
	const one = withPage(empty, "page07.jpg", savedPage("m", "t", null, [{ text: "A" }]));
	const two = withPage(one, "page08.jpg", savedPage("m", "t", null, []));
	assert.deepEqual(Object.keys(two.pages), ["page07.jpg", "page08.jpg"]);
	assert.deepEqual(empty.pages, {});
	assert.equal(pageOf(two, "page08.jpg")?.empty, true);
	assert.equal(pageOf(two, "page09.jpg"), null);
	assert.equal(pageOf(two, "toString"), null);
});

test("written and read back: the same file", () => {
	const text = withPage(
		newComicText(COMIC),
		"page07.jpg",
		savedPage("m", "2026-12-10T20:14", { width: 10, height: 20 }, [{ text: "A", box: [0, 0, 0.5, 0.5] }, { text: "B" }]),
	);
	const edited = withPage(text, "page08.jpg", { readBy: "m", at: "t", bubbles: [{ text: "FIXED", edited: true }] });
	assert.deepEqual(readComicText(comicTextJson(edited)), edited);
});

test("an unreadable file: not JSON, another version, no comic or pages", () => {
	assert.equal(readComicText("{ broken"), null);
	assert.equal(readComicText(JSON.stringify({ version: 2, comic: COMIC, pages: {} })), null);
	assert.equal(readComicText(JSON.stringify({ version: 1, pages: {} })), null);
	assert.equal(readComicText(JSON.stringify({ version: 1, comic: COMIC, pages: [] })), null);
});

test("a broken page or Bubble inside a good file is left out (it's read again)", () => {
	const text = readComicText(
		JSON.stringify({
			version: 1,
			comic: COMIC,
			pages: {
				"a.jpg": { readBy: "m", at: "t", bubbles: [{ text: "OK", box: [0, 0, 2, 1] }, { text: "" }, { nope: 1 }] },
				"b.jpg": { readBy: "m", at: "t" },
				"c.jpg": { at: "t", empty: true },
				"d.jpg": { readBy: "m", at: "t", empty: true, width: -3 },
			},
		}),
	);
	assert.deepEqual(text?.pages, {
		"a.jpg": { readBy: "m", at: "t", bubbles: [{ text: "OK" }] },
		"d.jpg": { readBy: "m", at: "t", empty: true },
	});
});

test("the time is your computer's, to the minute", () => {
	assert.equal(minuteStamp(new Date(2026, 11, 10, 20, 4, 59)), "2026-12-10T20:04");
});

test("a page's Bubbles become the Reader's paragraphs, in reading order (step 3)", () => {
	const page = savedPage("m", "2026-12-08T10:00", null, [
		{ text: "I'M GONNA FIND HIM, MJ.", box: [0.1, 0.1, 0.2, 0.1] },
		{ text: "NOT ALONE, YOU AREN'T!" },
	]);
	assert.deepEqual(bubbleBlocks(page), [
		{ kind: "paragraph", level: 0, text: "I'M GONNA FIND HIM, MJ.", line: 0 },
		{ kind: "paragraph", level: 0, text: "NOT ALONE, YOU AREN'T!", line: 1 },
	]);
	// an empty page: no blocks ("No text on this page.")
	assert.deepEqual(bubbleBlocks(savedPage("m", "2026-12-08T10:00", null, [])), []);
});
