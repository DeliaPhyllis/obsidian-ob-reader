// Automatic tests for book-link-rule.ts (stage 4.9 spec §16): what a click on a book's link does.

import { test } from "node:test";
import assert from "node:assert/strict";
import { bookLinkAction, isPlainLinkClick } from "../src/views/book-link-rule.ts";

const words = "#obr=epubcfi(/6/8!/4/42,/1:0,/1:322)&at=0.1959&w=b126c079";

test("a link to exact words: the open tab jumps; the Reader changes to Plain view", () => {
	assert.equal(bookLinkAction("plain", words), "jump");
	assert.equal(bookLinkAction("reader", words), "plain");
	assert.equal(bookLinkAction("pdf", "#page=3"), "jump");
	assert.equal(bookLinkAction("pdf", "#page=29&selection=10,0,108,1"), "jump");
	assert.equal(bookLinkAction("pdf", "#page=29&selection=10,0,108,1&color=red"), "jump"); // made by PDF++
});

test("a link to the whole book: its tab comes to the front and doesn't move", () => {
	assert.equal(bookLinkAction("plain", ""), "front");
	assert.equal(bookLinkAction("reader", ""), "front");
	assert.equal(bookLinkAction("pdf", ""), "front");
});

test("a # part that isn't a place in the book counts as the whole book", () => {
	assert.equal(bookLinkAction("plain", "#Chapter 3"), "front");
	assert.equal(bookLinkAction("reader", "#obr=broken"), "front");
	assert.equal(bookLinkAction("reader", "#page=3"), "front");
});

test("a book that isn't open: beside the note, with or without a place", () => {
	assert.equal(bookLinkAction(null, words), "beside");
	assert.equal(bookLinkAction(null, ""), "beside");
});

test("only a plain click in a note", () => {
	assert.equal(isPlainLinkClick(false, "Note/A.md", "Books/B.epub"), true);
	assert.equal(isPlainLinkClick(undefined, "Note/A.md", "Books/B.epub"), true);
	for (const pane of ["tab", "split", "window", true]) assert.equal(isPlainLinkClick(pane, "Note/A.md", "Books/B.epub"), false);
	assert.equal(isPlainLinkClick(false, "", "Books/B.epub"), false); // the graph
	assert.equal(isPlainLinkClick(false, "Books/B.pdf", "Books/B.pdf"), false); // a PDF's own contents
});
