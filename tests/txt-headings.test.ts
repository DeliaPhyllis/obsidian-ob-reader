// Automatic tests for txt-headings.ts: finding the headings of a .txt book (spec §7.3).

import { test } from "node:test";
import assert from "node:assert/strict";
import { HEADING_MAX, findHeadings, headingLabel, headingListVersion, tidyLine } from "../src/books/txt-headings.ts";

const FULL_WIDTH_SPACE = String.fromCharCode(0x3000);

// Is this one line a heading, in a book of this language? (It's the first line, so it has
// "a blank line before".)
function isHeading(line: string, language: string): boolean {
	return findHeadings([line, "", "Some text."], language).length === 1;
}

// Lines that must be headings, and lines that must not, for each language.
const MUST: Record<string, string[]> = {
	en: [
		"Chapter 3",
		"CHAPTER III",
		"Chapter Three",
		"CHAPTER THIRTEEN",
		"Chapter Twenty-One",
		"Chapter forty two",
		"chapter iv.",
		"Chapter I. Down the Rabbit-Hole",
		"Chapter IV. The Rabbit Sends in a Little Bill",
		"CHAPTER 12: The Return",
		"Chapter 1 - The Boy",
		"Chapter 1 — The Boy",
		"Part 2",
		"PART ONE",
		"Book III",
		"Book 1",
		"Prologue",
		"EPILOGUE",
		"Preface.",
		"Introduction: Why Read",
		"   Chapter 7   ",
	],
	zh: [
		"第三章",
		"第十二章 风雪山神庙",
		"第一百零八回　大结局",
		"第3节",
		"第三節：舊事",
		"第一卷 起点",
		"卷一",
		"卷3 远方",
		"序章",
		"楔子",
		"后记",
		"後記",
		`${FULL_WIDTH_SPACE}${FULL_WIDTH_SPACE}第五章 回家`,
		"第１２章",
	],
	de: ["Kapitel 3", "KAPITEL III", "Kapitel 12: Der Anfang", "Teil 2"],
	da: ["Kapitel 3", "KAPITEL IV", "Del 2", "Afsnit 12: Om aftenen"],
	fr: ["Chapitre 3", "CHAPITRE IV. La fin", "Partie 2"],
	es: ["Capítulo 3", "CAPÍTULO V", "Parte 1"],
	it: ["Capitolo 3", "Parte II"],
	pt: ["Capítulo 3", "Parte 2"],
	ru: ["Глава 3", "ГЛАВА IV", "Часть 1"],
	ja: ["第3章", "第一章 始まり", "第2部"],
	ko: ["제3장", "제 3 장", "제2부 시작"],
};

const MUST_NOT: Record<string, string[]> = {
	en: [
		"Chapter 3 was the hardest part of the book.", // a sentence that starts with "Chapter"
		"Chapter Three, she said, and closed it.",
		"Chapter",
		"Chapter .", // no number
		"Chapter Did", // letters of Roman numerals, but not a number ("Mix" is one: 1009)
		"Part of the way down she stopped.",
		"Book",
		"The Prologue",
		"Introduction to the method of the work",
		"Chapter 1 " + "x".repeat(HEADING_MAX), // too long
		"Kapitel 3", // German, not English
		"第三章",
		"",
	],
	zh: [
		"第三章说的是他如何上山的事情。", // no space or punctuation after 第三章: a sentence
		"他读到第三章", // not at the start of the line
		"第三课",
		"卷起袖子",
		"后记得了吗",
		"Chapter 3",
	],
	de: ["Kapitel drei", "Kapitel 3 war lang.", "Chapter 3"],
	da: ["Kapitel tre", "Del 2 af bogen handler om ham.", "Teil 2", "II"], // "II" alone: no list has bare numbers
	fr: ["Chapitre trois"],
	es: ["Capitulo tres"],
	it: ["Capitolo tre"],
	pt: ["Capítulo três"],
	ru: ["Глава третья"],
	ja: ["第三課"],
	ko: ["3장"],
	sw: ["Sura 3", "Chapter 3"], // no list for this language: no headings
};

test("lines that must be headings", () => {
	for (const [language, lines] of Object.entries(MUST)) {
		for (const line of lines) assert.ok(isHeading(line, language), `${language}: "${line}" should be a heading`);
	}
});

test("lines that must not be headings", () => {
	for (const [language, lines] of Object.entries(MUST_NOT)) {
		for (const line of lines) assert.ok(!isHeading(line, language), `${language}: "${line}" should not be a heading`);
	}
});

test("a heading needs a blank line before it (not in Chinese, Japanese and Korean)", () => {
	// "Chapter 3." at the start of a line, in the middle of a paragraph: not a heading.
	const english = ["She turned the pages and read", "Chapter 3.", "Then she closed the book.", "", "Chapter 4", "", "Text."];
	assert.deepEqual(
		findHeadings(english, "en").map((found) => found.line),
		[4],
	);
	// A Chinese book with no blank lines: the heading comes right after a paragraph.
	const chinese = [`${FULL_WIDTH_SPACE}${FULL_WIDTH_SPACE}他走了。`, "第二章 回家", `${FULL_WIDTH_SPACE}${FULL_WIDTH_SPACE}到家了。`];
	assert.deepEqual(
		findHeadings(chinese, "zh").map((found) => found.line),
		[1],
	);
});

test("a short title on the next line joins the heading", () => {
	const lines = ["CHAPTER I.", "Down the Rabbit-Hole", "", "", "Alice was beginning to get very tired of sitting by her sister on the"];
	const [found] = findHeadings(lines, "en");
	assert.ok(found);
	assert.deepEqual(found, { line: 0, end: 2, lines: ["CHAPTER I.", "Down the Rabbit-Hole"] });
	assert.equal(headingLabel(found), "CHAPTER I. Down the Rabbit-Hole");
	// Chinese: the title is followed by a paragraph starting with full-width spaces.
	const chinese = findHeadings(["第一章", "风雪山神庙", `${FULL_WIDTH_SPACE}${FULL_WIDTH_SPACE}话说。`], "zh");
	assert.deepEqual(chinese.map(headingLabel), ["第一章 风雪山神庙"]);
});

test("the next line isn't a title when …", () => {
	const labels = (lines: string[], language = "en") => findHeadings(lines, language).map(headingLabel);
	// … the heading has a title of its own.
	assert.deepEqual(labels(["Chapter I. Down the Rabbit-Hole", "The Pool of Tears", "", "Text."]), ["Chapter I. Down the Rabbit-Hole"]);
	// … it is the first line of a paragraph that goes on.
	assert.deepEqual(labels(["Chapter 1", "It was a cold day,", "and the wind blew.", "", "More."]), ["Chapter 1"]);
	// … it is long.
	assert.deepEqual(labels(["Chapter 1", "It was a cold day and the wind blew all the way from the sea.", ""]), ["Chapter 1"]);
	// … it is a heading itself.
	assert.deepEqual(labels(["Part One", "Chapter 1", "", "Text."]), ["Part One", "Chapter 1"]);
	// … it starts a Chinese paragraph.
	assert.deepEqual(
		labels(["第一章", `${FULL_WIDTH_SPACE}${FULL_WIDTH_SPACE}很短。`, `${FULL_WIDTH_SPACE}${FULL_WIDTH_SPACE}也很短。`], "zh"),
		["第一章"],
	);
});

test("a contents list (3 or more heading lines one under the other) isn't headings", () => {
	const lines = [
		"Contents",
		"",
		" CHAPTER I.     Down the Rabbit-Hole",
		" CHAPTER II.    The Pool of Tears",
		" CHAPTER III.   A Caucus-Race and a Long Tale",
		"",
		"CHAPTER I.",
		"Down the Rabbit-Hole",
		"",
		"Text.",
	];
	assert.deepEqual(
		findHeadings(lines, "en").map((found) => [found.line, headingLabel(found)]),
		[[6, "CHAPTER I. Down the Rabbit-Hole"]],
	);
	// Two heading lines one under the other are still headings (a part, then its first chapter).
	assert.equal(findHeadings(["第一卷 起点", "第一章 出发", `${FULL_WIDTH_SPACE}${FULL_WIDTH_SPACE}正文。`], "zh").length, 2);
});

test("the heading lists' versions, for the rule stamp", () => {
	assert.equal(headingListVersion("en"), 1);
	assert.equal(headingListVersion("zh"), 1);
	assert.equal(headingListVersion("de"), 1);
	assert.equal(headingListVersion("da"), 1); // stage 11.1
	assert.equal(headingListVersion("sw"), 0);
	assert.equal(headingListVersion(""), 0);
});

test("a line is tidied: one space for many, none at the ends", () => {
	assert.equal(tidyLine(`  CHAPTER I.  \t Down ${FULL_WIDTH_SPACE}`), "CHAPTER I. Down");
});
