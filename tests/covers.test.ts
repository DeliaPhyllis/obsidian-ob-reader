// Automatic tests for shelf/covers.ts: the cover list in _Ob Reader/.covers/covers.json (stage 2b spec
// §5.3, §5.4): reading it, renames, tidying, picture names and an EPUB's own title.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	type CoverLine,
	type CoverList,
	coverListText,
	endingOf,
	failedForTime,
	isFresh,
	looksLikeFileName,
	ownTitle,
	pictureName,
	pictureTypeOf,
	readCoverList,
	renameCovers,
	tidyCovers,
} from "../src/shelf/covers.ts";

const ALICE: CoverLine = { size: 1000, modified: 5, title: "Alice's Adventures", picture: "abcd1234.webp" };

test("covers.json is read back as it was written", () => {
	const list: CoverList = new Map<string, CoverLine>([
		["b/Alice.epub", ALICE],
		["a/Comic.cbz", { size: 9, modified: 7, picture: "zz99zz99.webp" }],
		["a/Broken.epub", { size: 3, modified: 1, failed: "broken" }],
	]);
	const text = coverListText(list);
	assert.deepEqual(readCoverList(text), list);
	// A–Z, so the file is easy to read
	assert.ok(text.indexOf("a/Broken.epub") < text.indexOf("b/Alice.epub"));
});

test("a missing or broken covers.json is an empty list; bad lines are left out", () => {
	assert.equal(readCoverList(null).size, 0);
	assert.equal(readCoverList("{ not json").size, 0);
	assert.equal(readCoverList("[]").size, 0);
	const list = readCoverList(
		JSON.stringify({
			covers: {
				"ok.epub": { size: 1, modified: 2, picture: "abc.webp" },
				"no size.epub": { modified: 2 },
				"bad picture.epub": { size: 1, modified: 2, picture: "../../Files.json" },
				"not an object.epub": 5,
			},
		}),
	);
	assert.deepEqual([...list.keys()], ["ok.epub", "bad picture.epub"]);
	assert.equal(list.get("bad picture.epub")?.picture, undefined); // never a path out of the folder
});

test("a cover is fresh only with the same size and modified time", () => {
	assert.equal(isFresh(ALICE, { size: 1000, modified: 5 }), true);
	assert.equal(isFresh(ALICE, { size: 1001, modified: 5 }), false);
	assert.equal(isFresh(ALICE, { size: 1000, modified: 6 }), false);
	assert.equal(isFresh(undefined, { size: 1000, modified: 5 }), false);
});

test("only a cover that was too slow is tried again; a broken book isn't", () => {
	assert.equal(failedForTime("Page 1 of the PDF wasn't drawn in time"), true);
	assert.equal(failedForTime("The PDF didn't open in time"), true);
	assert.equal(failedForTime("time-limit"), true);
	assert.equal(failedForTime("broken"), false);
	assert.equal(failedForTime("Invalid PDF structure."), false);
	assert.equal(failedForTime(undefined), false);
});

test("a renamed book's line follows; a renamed folder's books all follow", () => {
	const list: CoverList = new Map<string, CoverLine>([
		["Books/Alice.epub", ALICE],
		["Books/Old/One.cbz", { size: 1, modified: 1 }],
		["Books/Older/Two.cbz", { size: 2, modified: 2 }],
	]);
	assert.equal(renameCovers(list, "Books/Alice.epub", "Books/Alice 2.epub"), true);
	assert.deepEqual(list.get("Books/Alice 2.epub"), ALICE);
	assert.equal(list.has("Books/Alice.epub"), false);
	assert.equal(renameCovers(list, "Books/Old", "Comics"), true);
	assert.equal(list.has("Comics/One.cbz"), true);
	assert.equal(list.has("Books/Older/Two.cbz"), true); // "Older" isn't inside "Old"
	assert.equal(renameCovers(list, "Nothing.epub", "Else.epub"), false);
});

test("tidying: books not on the Shelf go, with their pictures and pictures no line names", () => {
	const list: CoverList = new Map<string, CoverLine>([
		["Alice.epub", ALICE],
		["Removed.cbz", { size: 1, modified: 1, picture: "removed1.webp" }],
	]);
	const toDelete = tidyCovers(list, new Set(["Alice.epub", "New.epub"]), [
		"covers.json",
		"abcd1234.webp",
		"removed1.webp",
		"leftover.webp",
	]);
	assert.deepEqual([...list.keys()], ["Alice.epub"]);
	assert.deepEqual(toDelete, ["removed1.webp", "leftover.webp"]);
});

test("a picture's made-up name: 8 letters or digits, never one that's taken", () => {
	const name = pictureName("webp", new Set());
	assert.match(name, /^[a-z0-9]{8}\.webp$/);
	let calls = 0;
	const random = () => (calls++ < 8 ? 0 : 0.5); // first "aaaaaaaa", then another
	const second = pictureName("webp", new Set(["aaaaaaaa.webp"]), random);
	assert.notEqual(second, "aaaaaaaa.webp");
});

test("picture types and endings", () => {
	assert.equal(pictureTypeOf("x.webp"), "image/webp");
	assert.equal(pictureTypeOf("x.svg"), "image/svg+xml");
	assert.equal(pictureTypeOf("x.jpg"), "image/jpeg");
	assert.equal(endingOf("image/webp"), "webp");
	assert.equal(endingOf("image/png"), "png");
	assert.equal(endingOf("image/svg+xml"), "svg");
	assert.equal(endingOf("image/jpeg"), "jpg");
	assert.equal(endingOf("text/html"), "png");
});

test("an EPUB's own title: a string, or the first of a list by language", () => {
	assert.equal(ownTitle("  Alice's   Adventures\n in Wonderland "), "Alice's Adventures in Wonderland");
	assert.equal(ownTitle({ en: "Alice", zh: "爱丽丝" }), "Alice");
	assert.equal(ownTitle(""), null);
	assert.equal(ownTitle(undefined), null);
	assert.equal(ownTitle({ en: 5 }), null);
});

test("a title that looks like a file name: the file name is shown instead", () => {
	assert.equal(looksLikeFileName("Alices-Adventures-in-Wonderland"), true);
	assert.equal(looksLikeFileName("my_book_v2"), true);
	assert.equal(looksLikeFileName("Alice's Adventures in Wonderland"), false); // spaces
	assert.equal(looksLikeFileName("Dune"), false); // no - or _
	assert.equal(looksLikeFileName("三体-第一部"), false); // not only Latin letters
	assert.equal(looksLikeFileName("Test book: moving"), false);
});
