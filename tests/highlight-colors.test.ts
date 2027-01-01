// Automatic tests for highlight-colors.ts (stage 4.9 spec §2, §6): the colors, and which notes are painted.

import { test } from "node:test";
import assert from "node:assert/strict";
import { type NoteFacts, HIGHLIGHT_COLORS, colorValue, highlightOf, readHighlightColor, showHighlightsFrom } from "../src/notes/highlight-colors.ts";

const PLACE = "#obr=epubcfi(/6/14!/4/2/10,/1:0,/3:57)&at=0.3412&w=0a1b2c3d";
const note = (changes: Partial<NoteFacts> = {}): NoteFacts => ({
	path: "Note/A.md",
	properties: { ResourceLink: "[[Alice.epub]]", ResourcePlace: "Chapter III" },
	isOfBook: true,
	subpaths: [PLACE],
	...changes,
});

test("the four colors, in the order of the dots", () => {
	assert.deepEqual(HIGHLIGHT_COLORS.map(({ name }) => name), ["yellow", "red", "blue", "purple"]);
	assert.equal(colorValue("purple"), "#bb61e5");
});

test("capitals and spaces around a color don't matter", () => {
	assert.equal(readHighlightColor("Purple"), "purple");
	assert.equal(readHighlightColor("  RED "), "red");
});

test("no color, or one Ob Reader doesn't know, is yellow", () => {
	for (const value of [undefined, null, "", "green", "#ff0000", 3, true, ["red"], {}]) assert.equal(readHighlightColor(value), "yellow");
});

test("data.json: highlights are shown unless they were turned off", () => {
	assert.equal(showHighlightsFrom(false), false);
	for (const value of [undefined, null, true, "no", 0]) assert.equal(showHighlightsFrom(value), true);
});

test("an Excerpt note is painted, an old one in yellow", () => {
	assert.deepEqual(highlightOf(note()), { note: "Note/A.md", cfi: "epubcfi(/6/14!/4/2/10,/1:0,/3:57)", words: "0a1b2c3d", color: "yellow" });
	assert.equal(highlightOf(note({ properties: { ResourcePlace: "x", HighlightColor: "Blue" } }))?.color, "blue");
});

test("an empty ResourcePlace counts; none (a Book note) doesn't", () => {
	assert.notEqual(highlightOf(note({ properties: { ResourcePlace: null } })), null);
	assert.equal(highlightOf(note({ properties: { ResourceLink: "[[Alice.epub]]" } })), null);
	assert.equal(highlightOf(note({ properties: undefined })), null);
});

test("a note whose ResourceLink doesn't lead to the book isn't painted", () => {
	assert.equal(highlightOf(note({ isOfBook: false })), null);
});

test("the first exact place counts; other links are passed over", () => {
	const second = PLACE.replace("/10", "/12");
	assert.equal(highlightOf(note({ subpaths: ["", "#Heading", PLACE, second] }))?.cfi, "epubcfi(/6/14!/4/2/10,/1:0,/3:57)");
	assert.equal(highlightOf(note({ subpaths: ["", "#page=3"] })), null);
	assert.equal(highlightOf(note({ subpaths: [] })), null);
});

test("a link without the words' fingerprint: the place is trusted", () => {
	assert.equal(highlightOf(note({ subpaths: ["#obr=epubcfi(/6/2!/4/2)&at=0.1"] }))?.words, null);
});
