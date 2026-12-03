// Automatic tests for txt-book.ts: a .txt file as a fake book for Plain view (spec §7.2, §7.3).

import { test } from "node:test";
import assert from "node:assert/strict";
import { cutBySize, escapeHtml, firstWords, makeTxtBook, sectionHtml, txtParagraphs, txtRule } from "../src/books/txt-book.ts";

const FULL_WIDTH_SPACE = String.fromCharCode(0x3000);

test("a blank line starts a new paragraph, and single line breaks are joined with a space", () => {
	const text = "Alice was beginning to get very\ntired of sitting by her sister\r\non the bank.\r\n\r\n  So she was considering  \n\n\n";
	assert.deepEqual(txtParagraphs(text), [
		"Alice was beginning to get very tired of sitting by her sister on the bank.",
		"So she was considering",
	]);
});

test("Chinese and Japanese lines join with nothing between them", () => {
	assert.deepEqual(txtParagraphs("话说天下大势，分久必\n合，合久必分。"), ["话说天下大势，分久必合，合久必分。"]);
	// A Chinese character on either side is enough.
	assert.deepEqual(txtParagraphs("他说\nOK\n了。"), ["他说OK了。"]);
	assert.deepEqual(txtParagraphs("吾輩は猫で\nある。"), ["吾輩は猫である。"]);
	// A rare character (outside the first 65,536) at the end of a line.
	assert.deepEqual(txtParagraphs("𠀀\nabc"), ["𠀀abc"]);
	// Korean has spaces between words, so its lines join with a space.
	assert.deepEqual(txtParagraphs("나는 학교에\n갑니다."), ["나는 학교에 갑니다."]);
});

test("a line that starts with full-width spaces starts a new paragraph", () => {
	const text = `${FULL_WIDTH_SPACE}${FULL_WIDTH_SPACE}第一段第一行\n第一段第二行\n${FULL_WIDTH_SPACE}${FULL_WIDTH_SPACE}第二段`;
	assert.deepEqual(txtParagraphs(text), ["第一段第一行第一段第二行", "第二段"]);
	// A line of only full-width spaces is a blank line.
	assert.deepEqual(txtParagraphs(`一\n${FULL_WIDTH_SPACE}${FULL_WIDTH_SPACE}\n二`), ["一", "二"]);
});

test("nothing to read: no paragraphs", () => {
	assert.deepEqual(txtParagraphs(""), []);
	assert.deepEqual(txtParagraphs(" \n\t\r\n "), []);
});

test("sections are cut by size, always at the end of a paragraph", () => {
	const paragraphs = ["a".repeat(6), "b".repeat(3), "c".repeat(4), "d".repeat(20), "e"];
	assert.deepEqual(cutBySize(paragraphs, 10), [
		["aaaaaa", "bbb", "cccc"], // 13 characters: ended after the paragraph that reached 10
		["d".repeat(20)], // one long paragraph is never cut
		["e"],
	]);
	assert.deepEqual(cutBySize([], 10), []);
});

test("a part's first words: about 40 characters, not cut inside a word", () => {
	const alice = "Alice was beginning to get very tired of sitting by her sister on the bank";
	assert.equal(firstWords(alice), "Alice was beginning to get very tired of…");
	// The 40th character is inside "tiresomely": the part line ends before that word.
	assert.equal(firstWords("Alice was beginning to get very tiresomely indeed"), "Alice was beginning to get very…");
	assert.equal(firstWords("Short."), "Short.");
	assert.equal(firstWords("话".repeat(45)), "话".repeat(40) + "…");
});

test("the book: its parts, their names in ☰, their sizes", () => {
	const text = ["one ".repeat(4000), "two ".repeat(10), "three"].join("\n\n");
	const book = makeTxtBook(text, { title: "Test", language: "en", partLabel: (n, words) => `Part ${n}: ${words}` });
	assert.equal(book.title, "Test");
	assert.equal(book.language, "en");
	assert.deepEqual(
		book.sections.map((section) => [section.id, section.label, section.paragraphs.length, section.size]),
		[
			["part-1", "Part 1: one one one one one one one one one one…", 1, 15999],
			["part-2", "Part 2: two two two two two two two two two two", 2, 44],
		],
	);
	assert.deepEqual(makeTxtBook("", { title: "Empty", language: null, partLabel: () => "" }).sections, []);
});

test("a section's page: HTML-escaped text, the language, the safety line", () => {
	const book = makeTxtBook("1 < 2 & <script>alert('hi')</script>\n\nSecond", {
		title: "A & B",
		language: "en",
		partLabel: (n) => `Part ${n}`,
	});
	const section = book.sections[0];
	assert.ok(section);
	const html = sectionHtml(book, section, "script-src 'none'");
	assert.match(html, /^<!DOCTYPE html>\n<html lang="en">/);
	assert.ok(html.includes(`<meta http-equiv="Content-Security-Policy" content="script-src &#39;none&#39;">`));
	assert.ok(html.includes("<title>A &amp; B</title>"));
	assert.ok(html.includes("<p>1 &lt; 2 &amp; &lt;script&gt;alert(&#39;hi&#39;)&lt;/script&gt;</p>\n<p>Second</p>"));
	assert.ok(!html.includes("<script>"));
	// No language code: no lang.
	const noLanguage = { ...book, language: null };
	assert.match(sectionHtml(noLanguage, section, ""), /^<!DOCTYPE html>\n<html>/);
	assert.equal(escapeHtml(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
});

test("the rule stamp: the language and the version of its heading list", () => {
	assert.equal(txtRule("en"), "en-1");
	assert.equal(txtRule("zh"), "zh-1");
	// No heading list: 0, cut by size only.
	assert.equal(txtRule("sw"), "sw-0");
	assert.equal(txtRule("Swahilii"), "Swahilii-0");
});

test("a book with headings: one section per chapter, the text before them named after the book", () => {
	const text = [
		"The Project Gutenberg eBook of Alice",
		"",
		"CHAPTER I.",
		"Down the Rabbit-Hole",
		"",
		"Alice was beginning to get very",
		"tired.",
		"",
		"Chapter II. The Pool of Tears",
		"",
		"Curiouser and curiouser!",
		"",
		"Part Two",
		"",
		"Chapter 3",
	].join("\n");
	const book = makeTxtBook(text, { title: "Alice", language: "en", partLabel: (n) => `Part ${n}` });
	assert.deepEqual(
		book.sections.map((section) => [section.id, section.label, section.heading, section.paragraphs, section.size]),
		[
			["part-1", "Alice", [], ["The Project Gutenberg eBook of Alice"], 36],
			[
				"part-2",
				"CHAPTER I. Down the Rabbit-Hole",
				["CHAPTER I.", "Down the Rabbit-Hole"],
				["Alice was beginning to get very tired."],
				10 + 20 + 38,
			],
			["part-3", "Chapter II. The Pool of Tears", ["Chapter II. The Pool of Tears"], ["Curiouser and curiouser!"], 29 + 24],
			// A heading with nothing after it still has a size (its own).
			["part-4", "Part Two", ["Part Two"], [], 8],
			["part-5", "Chapter 3", ["Chapter 3"], [], 9],
		],
	);
	// The heading is at the top of its page, HTML-escaped, its lines one under the other.
	const chapter = book.sections[1];
	assert.ok(chapter);
	assert.ok(sectionHtml(book, chapter, "").includes("<body>\n<h2>CHAPTER I.<br>Down the Rabbit-Hole</h2>\n<p>Alice was"));
	// A section with no heading has no <h2>.
	const first = book.sections[0];
	assert.ok(first);
	assert.ok(!sectionHtml(book, first, "").includes("<h2>"));
});

test("no text before the first heading: the book starts with the first chapter", () => {
	const book = makeTxtBook("Chapter 1\n\nText.\n\nChapter 2\n\nMore.", { title: "B", language: "en", partLabel: () => "" });
	assert.deepEqual(
		book.sections.map((section) => section.label),
		["Chapter 1", "Chapter 2"],
	);
});

test("the same text in a language with no headings (or none known) is cut by size", () => {
	const text = "Chapter 1\n\nText.\n\nChapter 2\n\nMore.";
	for (const language of ["sw", null]) {
		const book = makeTxtBook(text, { title: "B", language, partLabel: (n, words) => `Part ${n}: ${words}` });
		assert.deepEqual(
			book.sections.map((section) => [section.label, section.heading, section.paragraphs.length]),
			[["Part 1: Chapter 1", [], 4]],
		);
	}
});

test("Chinese chapters without blank lines: the paragraphs end at the heading", () => {
	const indent = FULL_WIDTH_SPACE + FULL_WIDTH_SPACE;
	const text = ["楔子", `${indent}很久以前，`, "有一座山。", "第一章　上山", `${indent}他走了`, "很远。"].join("\n");
	const book = makeTxtBook(text, { title: "山", language: "zh", partLabel: () => "" });
	assert.deepEqual(
		book.sections.map((section) => [section.label, section.paragraphs]),
		[
			["楔子", ["很久以前，有一座山。"]],
			["第一章 上山", ["他走了很远。"]],
		],
	);
});
