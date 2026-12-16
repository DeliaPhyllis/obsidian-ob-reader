// Automatic tests for count-bar.ts: counting the different Words of a Text by Status (spec §4).

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	NEW_ONLY,
	UNFAMILIAR,
	barShare,
	countStatuses,
	differentWords,
	newWordShare,
	wordCount,
	wordsWithStatus,
} from "../src/views/count-bar.ts";
import { tokenize } from "../src/words/tokenizer.ts";
import type { Status } from "../src/words/statuses.ts";
import { TEXTS } from "../src/texts.ts";
import { ZH } from "../src/texts/zh.ts";

// Helper: a Text with these paragraphs, cut into Words the way the Reader does it.
function text(...paragraphs: string[]) {
	return paragraphs.map((paragraph) => tokenize(paragraph));
}

// Helper: a pretend Vocabulary. Words not in the list are New.
function vocabulary(saved: Record<string, Status>) {
	return (word: string): Status => saved[word] ?? "new";
}

test("each different Word is counted once, in every paragraph", () => {
	const words = differentWords(text("The cat saw the cat.", "The dog saw it."));
	assert.deepEqual([...words].sort(), ["cat", "dog", "it", "saw", "the"]);
});

test("the word count counts every Word, repeats too, but not plain text", () => {
	const blocks = text("The cat saw the cat.", "In 1990 the dog saw it.");
	// the cat saw the cat (5) + in the dog saw it (5); "1990" isn't a Word.
	assert.equal(wordCount(blocks), 10);
	assert.equal(differentWords(blocks).size, 6);
});

test("New words you'll read are counted with repeats", () => {
	// Only "the" is Known: cat, saw, cat, dog, saw, it are New (6 of 9).
	const blocks = text("The cat saw the cat.", "The dog saw it.");
	assert.equal(wordsWithStatus(blocks, vocabulary({ the: "known" }), NEW_ONLY), 6);
	// A Word with any other Status isn't New.
	assert.equal(wordsWithStatus(blocks, vocabulary({ the: "known", cat: "learning-1", saw: "ignored" }), NEW_ONLY), 2);
});

// Release 1.9.1 (spec §2.2): the "With Learning:" line.
test("New and Learning words you'll read are counted together, with repeats; Known and Ignored aren't", () => {
	// The cat saw the cat. / The dog saw it.  (9 words)
	const blocks = text("The cat saw the cat.", "The dog saw it.");
	const statusOf = vocabulary({ the: "known", cat: "learning-1", saw: "learning-3", it: "ignored" });
	// New: dog (1). With Learning: cat, saw, cat, dog, saw (5).
	assert.equal(wordsWithStatus(blocks, statusOf, NEW_ONLY), 1);
	assert.equal(wordsWithStatus(blocks, statusOf, UNFAMILIAR), 5);
	// Learning 2 counts too.
	assert.equal(wordsWithStatus(blocks, vocabulary({ the: "learning-2", cat: "known", saw: "known", dog: "known", it: "known" }), UNFAMILIAR), 3);
	// No Learning Words: the same number as New only (so the Reader leaves the line out).
	const noLearning = vocabulary({ the: "known", it: "ignored" });
	assert.equal(wordsWithStatus(blocks, noLearning, UNFAMILIAR), wordsWithStatus(blocks, noLearning, NEW_ONLY));
});

test("the New share: 21 New words out of 100 is 21%, 1 in every 5", () => {
	assert.deepEqual(newWordShare(21, 100), { percent: 21, lessThanOnePercent: false, oneInEvery: 5 });
});

test("no New words: 0%, and no '1 in every' part", () => {
	assert.deepEqual(newWordShare(0, 412), { percent: 0, lessThanOnePercent: false, oneInEvery: null });
	assert.deepEqual(newWordShare(0, 0), { percent: 0, lessThanOnePercent: false, oneInEvery: null });
});

test("a few New words in a long Text are '<1%', not 0%", () => {
	assert.deepEqual(newWordShare(3, 1000), { percent: 0, lessThanOnePercent: true, oneInEvery: 333 });
});

test("almost every word New: no '1 in every 1' part", () => {
	assert.deepEqual(newWordShare(37, 38), { percent: 97, lessThanOnePercent: false, oneInEvery: null });
	assert.deepEqual(newWordShare(38, 38), { percent: 100, lessThanOnePercent: false, oneInEvery: null });
	// 1 New in every 2 is still shown.
	assert.equal(newWordShare(20, 38).oneInEvery, 2);
});

test("a part's share of the bar is rounded to the nearest number", () => {
	assert.equal(barShare(28, 30), "93%"); // 93.3
	assert.equal(barShare(1, 8), "13%"); // 12.5 rounds up
	assert.equal(barShare(30, 30), "100%");
});

test("a tiny part says '<1%', not 0%; an almost-full part says '>99%', not 100%", () => {
	assert.equal(barShare(1, 300), "<1%"); // 0.3
	assert.equal(barShare(299, 300), ">99%"); // 99.7
});

test("capitals and apostrophe styles are one Word, like everywhere else", () => {
	const words = differentWords(text("Don't, don’t, DON'T. Shop shop SHOP."));
	assert.deepEqual([...words].sort(), ["don't", "shop"]);
});

test("the owning 's is counted as the Word it belongs to", () => {
	const words = differentWords(text("The teacher's book. The teacher."));
	assert.deepEqual([...words].sort(), ["book", "teacher", "the"]);
});

test("plain text (numbers, links, Chinese) isn't counted", () => {
	const words = differentWords(text("In 1990 we read www.example.com and 你好 together."));
	assert.deepEqual([...words].sort(), ["and", "in", "read", "together", "we"]);
});

test("Word forms are counted as their own Words", () => {
	const words = differentWords(text("I run, I ran, I am running."));
	assert.deepEqual([...words].sort(), ["am", "i", "ran", "run", "running"]);
});

test("the Words are counted by their Status, and every Status starts at 0", () => {
	const result = countStatuses(
		["shop", "bread", "town", "the", "tom"],
		vocabulary({ shop: "learning-1", bread: "learning-1", the: "known", tom: "ignored" }),
	);
	assert.deepEqual(result.counts, {
		new: 1,
		"learning-1": 2,
		"learning-2": 0,
		"learning-3": 0,
		known: 1,
		ignored: 1,
	});
	assert.equal(result.total, 5);
});

test("the spec's example: 140 Known out of 175 is 80% Known, Ignored in the total", () => {
	const statuses: Status[] = [
		...Array<Status>(27).fill("new"),
		...Array<Status>(3).fill("learning-1"),
		...Array<Status>(1).fill("learning-2"),
		...Array<Status>(140).fill("known"),
		...Array<Status>(4).fill("ignored"),
	];
	const words = statuses.map((_, index) => `word${index}`);
	const result = countStatuses(words, (word) => statuses[Number(word.slice(4))] ?? "new");
	assert.equal(result.total, 175);
	assert.equal(result.counts.known, 140);
	assert.equal(result.knownPercent, 80);
});

test("the percent rounds down, so 100% means every Word is Known", () => {
	const words = Array.from({ length: 300 }, (_, index) => `word${index}`);
	// 299 of 300 are Known: 99.7%, shown as 99%.
	const result = countStatuses(words, (word) => (word === "word0" ? "new" : "known"));
	assert.equal(result.knownPercent, 99);
});

test("a Text with no Words: 0 different Words, 0% Known", () => {
	const result = countStatuses(differentWords(text("1990 — 2026", "你好")), vocabulary({}));
	assert.equal(result.total, 0);
	assert.equal(result.knownPercent, 0);
});

// The words of the "Reading:" line (texts.ts), for every case.
test("the Reading line: '1 New word in every N', with the % in brackets", () => {
	assert.equal(TEXTS.newShare(newWordShare(21, 100)), "Reading: 1 New word in every 5 (21%)");
	assert.equal(TEXTS.newShare(newWordShare(5, 1000)), "Reading: 1 New word in every 200 (<1%)");
	assert.equal(TEXTS.newShare(newWordShare(0, 412)), "Reading: no New words (0%)");
	assert.equal(TEXTS.newShare(newWordShare(37, 38)), "Reading: almost every word is New (97%)");
	assert.equal(TEXTS.newShare(newWordShare(38, 38)), "Reading: every word is New (100%)");
});

// The words of the "With Learning:" line (release 1.9.1, spec §2.2): the same sums as "Reading:".
test("the With Learning line: '1 in every N', '<1%', almost every word, every word", () => {
	assert.equal(TEXTS.learningShare(newWordShare(25, 100)), "With Learning: 1 in every 4 (25%)");
	assert.equal(TEXTS.learningShare(newWordShare(5, 1000)), "With Learning: 1 in every 200 (<1%)");
	assert.equal(TEXTS.learningShare(newWordShare(37, 38)), "With Learning: almost every word (97%)");
	assert.equal(TEXTS.learningShare(newWordShare(38, 38)), "With Learning: every word (100%)");
	assert.equal(ZH.learningShare(newWordShare(25, 100)), "计入“学习中”词汇：每 4 个词有 1 个（25%）");
	assert.equal(ZH.learningShare(newWordShare(5, 1000)), "计入“学习中”词汇：每 200 个词有 1 个（<1%）");
	assert.equal(ZH.learningShare(newWordShare(37, 38)), "计入“学习中”词汇：几乎每个词都是（97%）");
	assert.equal(ZH.learningShare(newWordShare(38, 38)), "计入“学习中”词汇：每个词都是（100%）");
});
