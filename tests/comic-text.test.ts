// Automatic tests for comics/comic-text.ts: the Comic text file's rules (stage 4 spec §7).
// Run them with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	bubbleBlocks,
	bubbleChange,
	undoneBubbleChange,
	comicTextJson,
	comicTextName,
	fixedBubbleCount,
	freeComicTextName,
	isComicTextFileName,
	isComicTextNameOf,
	preferredComicTextName,
	renamedComicPath,
	minuteStamp,
	newComicText,
	pageOf,
	readComicText,
	savedPage,
	withBubbleAdded,
	withBubbleMoved,
	withBubbleMovedTo,
	withBubbleText,
	withPage,
} from "../src/comics/comic-text.ts";

const COMIC = "Comics/Spider-Man 001.cbz";

test("the file's name is the comic's name with .json", () => {
	assert.equal(comicTextName("Spider-Man 001"), "Spider-Man 001.json");
});

// --- Step 7: which file belongs to which comic (spec §7) ---

test("a second comic with the same name gets \" (2)\", a third \" (3)\"", () => {
	assert.equal(comicTextName("Spider-Man 001", 2), "Spider-Man 001 (2).json");
	const taken = new Set(["Spider-Man 001.json"]);
	assert.equal(freeComicTextName("Spider-Man 001", (name) => taken.has(name)), "Spider-Man 001 (2).json");
	taken.add("Spider-Man 001 (2).json");
	assert.equal(freeComicTextName("Spider-Man 001", (name) => taken.has(name)), "Spider-Man 001 (3).json");
	assert.equal(freeComicTextName("Batman", (name) => taken.has(name)), "Batman.json");
});

test("files set aside and half-written files aren't looked at", () => {
	assert.equal(isComicTextFileName("Spider-Man 001.json"), true);
	assert.equal(isComicTextFileName("Spider-Man 001 (2).json"), true);
	assert.equal(isComicTextFileName("Spider-Man 001 (unreadable).json"), false);
	assert.equal(isComicTextFileName("Spider-Man 001 (unreadable 2).json"), false);
	assert.equal(isComicTextFileName("Spider-Man 001.json.tmp"), false);
	assert.equal(isComicTextFileName("notes.md"), false);
});

test("two files for the same comic: the shortest name is used, then A–Z", () => {
	assert.equal(preferredComicTextName("Batman (gemini).json", "Batman.json"), "Batman.json");
	assert.equal(preferredComicTextName("Batman.json", "Batman (gemini).json"), "Batman.json");
	assert.equal(preferredComicTextName("B (3).json", "B (2).json"), "B (2).json");
});

test("an unreadable file is the comic's by its name: \"X.json\" or \"X (n).json\" only", () => {
	assert.equal(isComicTextNameOf("Spider-Man 001.json", "Spider-Man 001"), true);
	assert.equal(isComicTextNameOf("Spider-Man 001 (2).json", "Spider-Man 001"), true);
	assert.equal(isComicTextNameOf("Spider-Man 001 (gemini).json", "Spider-Man 001"), false);
	assert.equal(isComicTextNameOf("Spider-Man 0012.json", "Spider-Man 001"), false);
	assert.equal(isComicTextNameOf("Spider-Man 001 (0).json", "Spider-Man 001"), false);
});

test("a renamed or moved comic, or its folder: the new path; anything else: null", () => {
	assert.equal(renamedComicPath("Comics/A.cbz", "Comics/A.cbz", "Comics/B.cbz"), "Comics/B.cbz");
	assert.equal(renamedComicPath("Comics/A.cbz", "Comics", "Old comics"), "Old comics/A.cbz");
	assert.equal(renamedComicPath("Comics/Marvel/A.cbz", "Comics", "C"), "C/Marvel/A.cbz");
	assert.equal(renamedComicPath("Comics2/A.cbz", "Comics", "C"), null);
	assert.equal(renamedComicPath("Comics/A.cbz", "Comics/B.cbz", "Comics/C.cbz"), null);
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

// --- Stage 4, step 6: fixing a Bubble (spec §10) ---

const BOX: [number, number, number, number] = [0.1, 0.2, 0.3, 0.4];
const PAGE = {
	readBy: "gemini-3.5-flash-lite",
	at: "2026-12-10T20:14",
	width: 1988,
	height: 3056,
	bubbles: [{ text: "I'M GONNA FIND HIM.", box: BOX }, { text: "NOT ALONE!" }],
};

test("a fixed Bubble: the new text, edited, its box kept; the old page unchanged", () => {
	const fixed = withBubbleText(PAGE, 0, "  I'M GONNA FIND HIM, MJ.  ");
	assert.deepEqual(fixed.bubbles, [{ text: "I'M GONNA FIND HIM, MJ.", box: BOX, edited: true }, { text: "NOT ALONE!" }]);
	assert.equal(fixed.readBy, PAGE.readBy);
	assert.equal(fixed.width, 1988);
	assert.equal(PAGE.bubbles[0]?.text, "I'M GONNA FIND HIM.");
});

test("the same text changes nothing (not marked edited); a Bubble that isn't there neither", () => {
	assert.equal(withBubbleText(PAGE, 1, "NOT ALONE! "), PAGE);
	assert.equal(withBubbleText(PAGE, 5, "HI"), PAGE);
});

test("an empty box deletes the Bubble; the last one gone → the page is empty", () => {
	const one = withBubbleText(PAGE, 0, "   ");
	assert.deepEqual(one.bubbles, [{ text: "NOT ALONE!" }]);
	const none = withBubbleText(one, 0, "");
	assert.equal(none.bubbles, undefined);
	assert.equal(none.empty, true);
	assert.equal(none.at, PAGE.at);
});

test("an added Bubble goes last, edited, with no box; empty adds nothing; an empty page gets Bubbles", () => {
	assert.deepEqual(withBubbleAdded(PAGE, " HELP! ").bubbles?.[2], { text: "HELP!", edited: true });
	assert.equal(withBubbleAdded(PAGE, "  "), PAGE);
	const empty = { readBy: "m", at: "t", empty: true as const };
	assert.deepEqual(withBubbleAdded(empty, "HI."), { readBy: "m", at: "t", bubbles: [{ text: "HI.", edited: true }] });
});

test("↑ ↓ move a Bubble one place; only the moved one is edited; at the ends nothing changes", () => {
	assert.deepEqual(withBubbleMoved(PAGE, 1, -1).bubbles, [{ text: "NOT ALONE!", edited: true }, { text: "I'M GONNA FIND HIM.", box: BOX }]);
	assert.deepEqual(withBubbleMoved(PAGE, 0, 1).bubbles, [{ text: "NOT ALONE!" }, { text: "I'M GONNA FIND HIM.", box: BOX, edited: true }]);
	assert.equal(withBubbleMoved(PAGE, 0, -1), PAGE);
	assert.equal(withBubbleMoved(PAGE, 1, 1), PAGE);
});

// --- Release 1.8.1 (spec §3): a Bubble added where it belongs, moved to the top or bottom ---

const THREE = { readBy: "m", at: "t", bubbles: [{ text: "A." }, { text: "B." }, { text: "C." }] };
const texts = (page: { bubbles?: { text: string }[] }) => (page.bubbles ?? []).map((bubble) => bubble.text);

test("a Bubble added at a place: first, middle, last; past the ends stays inside; empty adds nothing", () => {
	assert.deepEqual(texts(withBubbleAdded(THREE, "NEW.", 0)), ["NEW.", "A.", "B.", "C."]);
	assert.deepEqual(texts(withBubbleAdded(THREE, "NEW.", 1)), ["A.", "NEW.", "B.", "C."]);
	assert.deepEqual(texts(withBubbleAdded(THREE, "NEW.", 3)), ["A.", "B.", "C.", "NEW."]);
	assert.deepEqual(texts(withBubbleAdded(THREE, "NEW.", 9)), ["A.", "B.", "C.", "NEW."]);
	assert.deepEqual(texts(withBubbleAdded(THREE, "NEW.", -2)), ["NEW.", "A.", "B.", "C."]);
	assert.deepEqual(withBubbleAdded(THREE, " NEW. ", 1).bubbles?.[1], { text: "NEW.", edited: true });
	assert.equal(withBubbleAdded(THREE, " ", 1), THREE);
	const empty = { readBy: "m", at: "t", empty: true as const };
	assert.deepEqual(texts(withBubbleAdded(empty, "HI.", 0)), ["HI."]);
});

test("a Bubble moved to the top or the bottom; only it is edited; already there: no change", () => {
	const top = withBubbleMovedTo(THREE, 2, 0);
	assert.deepEqual(top.bubbles, [{ text: "C.", edited: true }, { text: "A." }, { text: "B." }]);
	assert.deepEqual(texts(withBubbleMovedTo(THREE, 0, 2)), ["B.", "C.", "A."]);
	assert.deepEqual(texts(withBubbleMovedTo(THREE, 0, 99)), ["B.", "C.", "A."]);
	assert.equal(withBubbleMovedTo(THREE, 0, 0), THREE);
	assert.equal(withBubbleMovedTo(THREE, 2, 2), THREE);
	assert.equal(withBubbleMovedTo(THREE, 5, 0), THREE);
});

test("the fixed Bubbles are counted for the Read again box", () => {
	assert.equal(fixedBubbleCount(PAGE), 0);
	assert.equal(fixedBubbleCount(withBubbleAdded(withBubbleText(PAGE, 0, "HI."), "BYE.")), 2);
	assert.equal(fixedBubbleCount({ readBy: "m", at: "t", empty: true }), 0);
});

// --- Release 1.8.1 (spec §5): Undo after a Bubble change ---

test("a Bubble change: none when the page is the same; Undo gives the page before", () => {
	const fixed = withBubbleText(THREE, 1, "BEE.");
	assert.equal(bubbleChange(THREE, { ...THREE, bubbles: [...(THREE.bubbles ?? [])] }), null);
	const change = bubbleChange(THREE, fixed);
	assert.ok(change);
	assert.deepEqual(undoneBubbleChange(fixed, change), THREE);
	// Several moves in one edit are one change: Undo goes back to before all of them.
	const moved = withBubbleMovedTo(withBubbleMovedTo(THREE, 2, 1), 1, 0);
	assert.deepEqual(undoneBubbleChange(moved, bubbleChange(THREE, moved) ?? change), THREE);
});

test("Undo does nothing when the page changed since (read again, already undone)", () => {
	const fixed = withBubbleText(THREE, 0, "AY.");
	const change = bubbleChange(THREE, fixed);
	assert.ok(change);
	const readAgain = { readBy: "m2", at: "t2", bubbles: [{ text: "OTHER." }] };
	assert.equal(undoneBubbleChange(readAgain, change), null);
	assert.equal(undoneBubbleChange(THREE, change), null);
});
