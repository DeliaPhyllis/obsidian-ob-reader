// Automatic tests for shelf/tags.ts: Obsidian's tag rules for a Shelf book's tags (stage 4.8
// spec §7.1, §12 answer 1), the capitals rule, and the suggestions while you type (§7.2).

import { test } from "node:test";
import assert from "node:assert/strict";
import { addTag, allTags, knownSpelling, removeTag, suggestTags, tagFrom, tagToFront, tagsFrom, withBookTags } from "../src/shelf/tags.ts";

test("a space becomes -, a # at the start is dropped", () => {
	assert.deepEqual(tagFrom("2026 learning"), { tag: "2026-learning" });
	assert.deepEqual(tagFrom("  science   fiction "), { tag: "science-fiction" });
	assert.deepEqual(tagFrom("#History"), { tag: "History" });
	assert.deepEqual(tagFrom("##History"), { tag: "History" });
});

test("letters of any language, digits, _ - and / (a nested tag)", () => {
	assert.deepEqual(tagFrom("History/Europe"), { tag: "History/Europe" });
	assert.deepEqual(tagFrom("历史"), { tag: "历史" });
	assert.deepEqual(tagFrom("café_au-lait"), { tag: "café_au-lait" });
	assert.deepEqual(tagFrom("y1984"), { tag: "y1984" });
	assert.deepEqual(tagFrom("/History//Europe/"), { tag: "History/Europe" });
});

test("not only digits; other letters say which", () => {
	assert.deepEqual(tagFrom("2026"), { problem: { kind: "digits" } });
	assert.deepEqual(tagFrom("#2026"), { problem: { kind: "digits" } });
	assert.deepEqual(tagFrom("2026/12"), { problem: { kind: "digits" } });
	assert.deepEqual(tagFrom("Pride & Prejudice!"), { problem: { kind: "bad", letters: "& !" } });
	assert.deepEqual(tagFrom("   "), { problem: { kind: "empty" } });
	assert.deepEqual(tagFrom("#"), { problem: { kind: "empty" } });
});

test("capitals don't matter: the known spelling wins", () => {
	assert.equal(knownSpelling("history", ["History", "Fiction"]), "History");
	assert.equal(knownSpelling("Poetry", ["History"]), "Poetry");
	assert.deepEqual(addTag(["Fiction"], "history", ["History"]), { tags: ["Fiction", "History"] });
	// The book has it already (in other capitals): nothing added.
	assert.deepEqual(addTag(["History"], "#HISTORY", []), { tags: ["History"] });
	assert.deepEqual(addTag([], "2026", []), { problem: { kind: "digits" } });
});

test("removing a tag, capitals don't matter", () => {
	assert.deepEqual(removeTag(["Fiction", "History"], "history"), ["Fiction"]);
});

test("tags read from Files.json: only real tags, each once", () => {
	assert.deepEqual(tagsFrom(["History", "history", 3, "2026", "a b", "#X"]), ["History", "a-b", "X"]);
	assert.deepEqual(tagsFrom("History"), []);
	assert.deepEqual(tagsFrom(undefined), []);
});

test("all tags: each once, the first spelling, A–Z", () => {
	assert.deepEqual(allTags([["history", "Fiction"], ["History", "art", "Vol 10", "Vol 2"]]), ["art", "Fiction", "history", "Vol 2", "Vol 10"]);
});

test("suggestions: the typed letters anywhere, starts first, not the book's own, at most 8", () => {
	const known = ["Art-history", "History", "History/Europe", "Fiction"];
	assert.deepEqual(suggestTags("His", known, []), ["History", "History/Europe", "Art-history"]);
	assert.deepEqual(suggestTags("#his", known, ["history"]), ["History/Europe", "Art-history"]);
	assert.deepEqual(suggestTags("  ", known, []), []);
	assert.deepEqual(suggestTags("art hi", known, []), ["Art-history"]);
	const many = Array.from({ length: 12 }, (_, i) => `t${i}`);
	assert.equal(suggestTags("t", many, []).length, 8);
});

test("a click moves a tag to the front; the others keep their order", () => {
	const tags = ["Fiction", "History", "Classic", "2026-learning"];
	assert.deepEqual(tagToFront(tags, "2026-learning"), ["2026-learning", "Fiction", "History", "Classic"]);
	assert.deepEqual(tagToFront(tags, "History"), ["History", "Fiction", "Classic", "2026-learning"]);
	assert.deepEqual(tagToFront(tags, "Fiction"), tags); // first already
	assert.deepEqual(tagToFront(tags, "history"), ["History", "Fiction", "Classic", "2026-learning"]); // its own spelling stays
	assert.deepEqual(tagToFront(tags, "Poetry"), tags); // not the book's
	assert.deepEqual(tagToFront([], "Fiction"), []);
	assert.deepEqual(tags, ["Fiction", "History", "Classic", "2026-learning"]); // the list given isn't changed
});

test("↻: a note's tags with the book's added; nothing taken away; null when it has them all", () => {
	assert.deepEqual(withBookTags(["Mine"], ["Fiction", "History"]), ["Mine", "Fiction", "History"]);
	assert.deepEqual(withBookTags(null, ["Fiction"]), ["Fiction"]);
	assert.deepEqual(withBookTags(undefined, ["Fiction"]), ["Fiction"]);
	assert.deepEqual(withBookTags("Mine, #fiction", ["Fiction", "History"]), ["Mine", "#fiction", "History"]);
	assert.equal(withBookTags(["fiction", "History"], ["Fiction", "History"]), null);
	assert.equal(withBookTags(["Mine"], []), null);
	assert.deepEqual(withBookTags(["Mine", 3], ["X"]), ["Mine", "X"]);
});
