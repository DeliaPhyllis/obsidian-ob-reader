// Automatic tests for text-blocks.ts: what the Reader shows from a file (spec §2).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readTextBlocks } from "../src/text-blocks.ts";

// Helper: each block as "kind: text".
function shown(content: string, extension = "md"): string[] {
	return readTextBlocks(content, extension).map((block) => `${block.kind}${block.level || ""}: ${block.text}`);
}

test("paragraphs: a blank line starts a new one; lines next to each other join", () => {
	assert.deepEqual(shown("One line\nand more.\n\nTwo."), ["paragraph: One line and more.", "paragraph: Two."]);
});

test("headings and list items", () => {
	assert.deepEqual(shown("# Title\n## Part\n- one\n1. two\n- [ ] a task"), [
		"heading1: Title",
		"heading2: Part",
		"list-item: one",
		"list-item: two",
		"list-item: a task",
	]);
});

test("#tag is not a heading", () => {
	assert.deepEqual(shown("#tag here"), ["paragraph: #tag here"]);
});

test("Markdown marks are hidden, the words stay", () => {
	assert.deepEqual(shown("**very** *good* `code` ==mark== [a link](https://x.org) [[Note name]] [[Note|alias]]"), [
		"paragraph: very good code mark a link Note name alias",
	]);
});

test("skipped: properties, images, code, tables, HTML, comments", () => {
	const content = [
		"---",
		"source: test",
		"---",
		"Kept.",
		"",
		"![[cat.png]]",
		"![a picture](https://x.org/a.png)",
		"```",
		"code line",
		"```",
		"| a | b |",
		"<div>html</div>",
		"%% a comment %%",
		"Also kept.",
	].join("\n");
	assert.deepEqual(shown(content), ["paragraph: Kept.", "paragraph: Also kept."]);
});

test("quotes and callouts lose their marks", () => {
	assert.deepEqual(shown("> [!note] Title\n> Quoted text."), ["paragraph: Title Quoted text."]);
});

test("a .txt file is all paragraphs, marks and all", () => {
	assert.deepEqual(shown("# Not a heading\n\n**Not bold**", "txt"), ["paragraph: # Not a heading", "paragraph: **Not bold**"]);
});

test("each block remembers its line in the file", () => {
	assert.deepEqual(
		readTextBlocks("# A\n\nB\nC\n\nD", "md").map((block) => block.line),
		[0, 2, 5],
	);
});
