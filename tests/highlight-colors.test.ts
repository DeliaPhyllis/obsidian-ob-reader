// Automatic tests for highlight-colors.ts (stage 4.9 spec §2, §6): the colors, and which notes are painted.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	type NoteFacts,
	HIGHLIGHT_COLORS,
	bookWordsIn,
	colorValue,
	firstLine,
	highlightOf as highlightIn,
	pdfWordsIn,
	readHighlightColor,
	showHighlightsFrom,
	thoughtOf,
} from "../src/notes/highlight-colors.ts";

const highlightOf = (facts: NoteFacts) => highlightIn(facts, bookWordsIn);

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

test("a PDF's note: the page, the numbers and the fingerprint", () => {
	const pdf = (...subpaths: string[]) => highlightIn(note({ subpaths }), pdfWordsIn);
	const selection = { start: 4, startLetter: 0, end: 5, endLetter: 20 };
	assert.deepEqual(pdf("", "#page=12&selection=4,0,5,20&w=0a1b2c3d"), { page: 12, selection, words: "0a1b2c3d", note: "Note/A.md", color: "yellow" });
	assert.equal(pdf("#page=12&selection=4,0,5,20")?.words, null); // a note made before 1.16.0
	assert.equal(pdf("#page=12"), null); // the Page text tab
	assert.equal(pdf("#page=12", "#page=3&selection=1,2,3,4"), null); // and a link of your own after it
	assert.equal(pdf(PLACE), null);
	assert.equal(highlightOf(note({ subpaths: ["#page=12&selection=4,0,5,20"] })), null);
});

// --- The small box (step 3, spec §8.1) ---

const PROPERTIES = "---\nResourceName: Alice\ntags:\n  - a\n---\n";
const QUOTE = "> the quote\n> its second line\n>\n> [[Alice.epub#obr=epubcfi(/6/14!/4/2,/1:0,/1:9)&w=41e0bf84|Alice]]\n";

test("a thought is the note without its properties and its quote", () => {
	assert.equal(thoughtOf(`${PROPERTIES}${QUOTE}\nFirst.\n\n**Second.**`), "First.\n\n**Second.**");
	assert.equal(thoughtOf(`${PROPERTIES}${QUOTE}\n`), "");
	assert.equal(thoughtOf(`${PROPERTIES}${QUOTE}\nFirst.`.replace(/\n/g, "\r\n")), "First.");
	assert.equal(thoughtOf(`${PROPERTIES}> x\n>\n> [[a.pdf#page=2&selection=1,2,3,4|a]]\n\nMine`), "Mine");
});

test("quotes and lines you wrote yourself stay", () => {
	assert.equal(thoughtOf(`${PROPERTIES}${QUOTE}\n> my own quote\n\n---\nafter`), "> my own quote\n\n---\nafter");
	assert.equal(thoughtOf(`${PROPERTIES}Before.\n\n> mine\n\n${QUOTE}After.`), "Before.\n\n> mine\n\nAfter.");
	assert.equal(thoughtOf("No properties"), "No properties");
});

test("the first line of a thought", () => {
	assert.equal(firstLine("\n  \n  One. \nTwo."), "One.");
	assert.equal(firstLine(""), "");
});
