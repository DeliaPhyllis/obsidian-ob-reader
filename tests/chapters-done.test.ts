// Automatic tests for chapters-done.ts: ✓ in the Reader's ☰ (stage 3.5, spec §11), on made-up books.

import { test } from "node:test";
import assert from "node:assert/strict";
import { type ContentsShape, doneItems, donePages, doneTexts, hasNewWord, textWordLists } from "../src/reader/chapters-done.ts";
import type { BookChapter } from "../src/reader/book-chapters.ts";
import type { ContentsItem } from "../src/books/foliate.ts";
import type { Status } from "../src/words/statuses.ts";

const item = (label: string, children: ContentsItem[] = [], href: string | null = label): ContentsItem => ({ label, href, children });

// A book with Contents, made the way reader-book.ts makes ☰: "lines" are the Contents lines in
// order (the tree's items), "chapters" say which lines and Texts each Chapter has; a cut Chapter gets
// "part n" lines under its last line.
function shape(contents: ContentsItem[], lines: ContentsItem[], chapters: BookChapter[]): ContentsShape {
	const partItems = new Map<number, ContentsItem>();
	const opens = new Map<ContentsItem, number>();
	for (const chapter of chapters) {
		const last = lines[chapter.lines[chapter.lines.length - 1] ?? -1];
		if (chapter.texts.length < 2 || !last) continue;
		chapter.texts.forEach((text, part) => {
			const partItem = item(`part ${part + 1}`);
			last.children.push(partItem);
			partItems.set(text, partItem);
			opens.set(partItem, text);
		});
	}
	return { book: { chapters, hasContents: true }, contents, lineItems: lines, partItems, opens };
}
const chapter = (lines: number[], texts: number[]): BookChapter => ({ name: "", lines, texts });
// The ✓ lines' names, in A–Z order.
const labels = (items: Set<ContentsItem>) => [...items].map((each) => each.label).sort();

test("a Text is done when it has no New Word and is before the Bookmark", () => {
	// Texts 0–3; the Bookmark is in Text 2; Text 1 still has a New Word.
	assert.deepEqual(doneTexts([false, true, false, false], 2, false), [true, false, false, false]);
});

test("the Text you're in, and the ones after it, are not done, even with 0 New", () => {
	assert.deepEqual(doneTexts([false, false, false], 0, false), [false, false, false]);
	assert.deepEqual(doneTexts([false, false, false], 1, false), [true, false, false]);
});

test("on the book's last Page (atEnd) the last Text is done too, when it has 0 New", () => {
	assert.deepEqual(doneTexts([false, false, false], 2, true), [true, true, true]);
	assert.deepEqual(doneTexts([false, false, true], 2, true), [true, true, false]);
});

test("New Words follow the Count bar's rule: only a Word not in the Vocabulary is New", () => {
	const vocabulary: Record<string, Status> = { the: "known", cat: "ignored", sat: "learning-1" };
	const statusOf = (word: string): Status => vocabulary[word] ?? "new";
	assert.equal(hasNewWord(["the", "cat", "sat"], statusOf), false);
	assert.equal(hasNewWord(["the", "mat"], statusOf), true);
	assert.equal(hasNewWord([], statusOf), false);
});

test("each Text's different Words, once each, from its blocks' kept Words", () => {
	const kept = new Map([
		["The cat sat.", ["the", "cat", "sat"]],
		["The mat.", ["the", "mat"]],
	]);
	const texts = [{ blocks: [{ text: "The cat sat." }, { text: "The mat." }] }, { blocks: [] }];
	assert.deepEqual(textWordLists(texts, (text) => kept.get(text) ?? []), [["the", "cat", "sat", "mat"], []]);
});

test("a Chapter's line gets ✓ when its Text is done", () => {
	const lines = [item("I"), item("II"), item("III")];
	const book = shape(lines, lines, [chapter([0], [0]), chapter([1], [1]), chapter([2], [2])]);
	assert.deepEqual(labels(doneItems(book, [true, false, false])), ["I"]);
});

test("a cut Chapter: its line gets ✓ only when every Part is done; each part line follows its own Part", () => {
	const lines = [item("I"), item("II")];
	// Chapter I is cut into Texts 0, 1, 2.
	const some = shape(lines, lines, [chapter([0], [0, 1, 2]), chapter([1], [3])]);
	assert.deepEqual(labels(doneItems(some, [true, true, false, false])), ["part 1", "part 2"]);
	const lines2 = [item("I"), item("II")];
	const all = shape(lines2, lines2, [chapter([0], [0, 1, 2]), chapter([1], [3])]);
	assert.deepEqual(labels(doneItems(all, [true, true, true, false])), ["I", "part 1", "part 2", "part 3"]);
});

test("a Chapter of joined lines: each of its lines gets the ✓", () => {
	const lines = [item("CHAPTER I"), item("The Wrong Door"), item("CHAPTER II")];
	const book = shape(lines, lines, [chapter([0, 1], [0]), chapter([2], [1])]);
	assert.deepEqual(labels(doneItems(book, [true, false])), ["CHAPTER I", "The Wrong Door"]);
});

test("a heading-only line gets ✓ when every Chapter under it has one", () => {
	const one = item("Chapter 1");
	const two = item("Chapter 2");
	const three = item("Chapter 3");
	const bookOne = item("Book One", [one, two], null);
	const bookTwo = item("Book Two", [three], null);
	const lines = [bookOne, one, two, bookTwo, three];
	const chapters = [chapter([1], [0]), chapter([2], [1]), chapter([4], [2])];
	assert.deepEqual(labels(doneItems(shape([bookOne, bookTwo], lines, chapters), [true, false, false])), ["Chapter 1"]);
	assert.deepEqual(labels(doneItems(shape([bookOne, bookTwo], lines, chapters), [true, true, false])), ["Book One", "Chapter 1", "Chapter 2"]);
});

test("a heading with nothing under it never gets ✓", () => {
	const lonely = item("Contents", [], null);
	const one = item("I");
	const book = shape([lonely, one], [lonely, one], [chapter([1], [0])]);
	assert.deepEqual(labels(doneItems(book, [true])), ["I"]);
});

test("a book with no Contents: each Part's line, by its own Part", () => {
	const parts = [item("Part 1"), item("Part 2"), item("Part 3")];
	const book: ContentsShape = {
		book: { chapters: [chapter([], [0, 1, 2])], hasContents: false },
		contents: parts,
		lineItems: [],
		partItems: new Map(parts.map((part, text) => [text, part])),
		opens: new Map(parts.map((part, text) => [part, text])),
	};
	assert.deepEqual(labels(doneItems(book, [true, true, false])), ["Part 1", "Part 2"]);
});

// --- Stage 4 (spec §9): ✓ on comic pages ---

test("a comic page gets ✓: read, 0 New Words, before the page on screen", () => {
	const status = (word: string) => (word === "new" ? "new" : "known");
	// Page 0 read and known; page 1 has a New Word; page 2 not read yet; page 3 read with no Bubbles.
	const pageWords = [["cat"], ["cat", "new"], null, []];
	assert.deepEqual(donePages(pageWords, status, 3, false), [true, false, false, false]);
	// On the last page (atEnd) the last page counts too; a page not read yet never does.
	assert.deepEqual(donePages(pageWords, status, 3, true), [true, false, false, true]);
	assert.deepEqual(donePages(pageWords, status, 0, false), [false, false, false, false]);
});
