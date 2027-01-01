// Automatic tests for note-text.ts: an Excerpt note's and a Book note's name and text (stage 4.8
// spec §5). The "golden" tests compare a whole note with the text it must be, letter for letter.

import { test } from "node:test";
import assert from "node:assert/strict";
import { QUOTE_MAX, cutQuote, freeName, linkAlias, noteName, noteText, quoteEnds } from "../src/notes/note-text.ts";

const ALICE = "Alice's Adventures in Wonderland";

test("golden: an Excerpt note from an EPUB, with line breaks in the quote", () => {
	const text = noteText({
		shownName: ALICE,
		bookLink: "[[Alice.epub]]",
		date: "2026-12-14T20:14",
		tags: [],
		thought: "The Dodo wants to talk.\n\nSecond line.  \n",
		excerpt: {
			quote: '"What IS a Caucus-race?" said Alice;\nbut the Dodo had paused\n\nas if',
			place: "Chapter III. A Caucus-Race and a Long Tale",
			placeLink: "[[Alice.epub#obr=epubcfi(/6/14!/4/2/10,/1:0,/3:57)&at=0.2&w=0a1b2c3d|Alice's Adventures in Wonderland, Chapter III]]",
			color: "yellow",
		},
	});
	assert.equal(
		text,
		[
			"---",
			"ResourceName: Alice's Adventures in Wonderland",
			'ResourceLink: "[[Alice.epub]]"',
			'ResourcePlace: "Chapter III. A Caucus-Race and a Long Tale"',
			"HighlightColor: yellow",
			"tags:",
			"DateCreated: 2026-12-14T20:14",
			"---",
			'> "What IS a Caucus-race?" said Alice;',
			"> but the Dodo had paused",
			">",
			"> as if",
			">",
			"> [[Alice.epub#obr=epubcfi(/6/14!/4/2/10,/1:0,/3:57)&at=0.2&w=0a1b2c3d|Alice's Adventures in Wonderland, Chapter III]]",
			"",
			"The Dodo wants to talk.",
			"",
			"Second line.",
		].join("\n"),
	);
});

test("golden: an Excerpt note with no thought, tags and an empty place", () => {
	const text = noteText({
		shownName: "Notes: a book",
		bookLink: "[[Notes.txt]]",
		date: "2026-12-14T08:05",
		tags: ["Fiction", "2026-learning"],
		thought: "   ",
		excerpt: { quote: "One line.", place: "", placeLink: "[[Notes.txt#obr=x|Notes a book]]", color: "purple" },
	});
	assert.equal(
		text,
		[
			"---",
			'ResourceName: "Notes: a book"',
			'ResourceLink: "[[Notes.txt]]"',
			'ResourcePlace: ""',
			"HighlightColor: purple",
			"tags:",
			"  - Fiction",
			"  - 2026-learning",
			"DateCreated: 2026-12-14T08:05",
			"---",
			"> One line.",
			">",
			"> [[Notes.txt#obr=x|Notes a book]]",
			"",
			"",
		].join("\n"),
	);
});

test("golden: a Book note has no ResourcePlace and no quote", () => {
	const text = noteText({
		shownName: "欧洲中世纪史",
		bookLink: "[[欧洲中世纪史.pdf]]",
		date: "2026-12-14T20:14",
		tags: [],
		thought: "整本书的想法",
		excerpt: null,
	});
	assert.equal(
		text,
		["---", "ResourceName: 欧洲中世纪史", 'ResourceLink: "[[欧洲中世纪史.pdf]]"', "tags:", "DateCreated: 2026-12-14T20:14", "---", "整本书的想法"].join(
			"\n",
		),
	);
});

test("a Book note with nothing typed ends with an empty line to type in", () => {
	const text = noteText({ shownName: "Book", bookLink: "[[Book.epub]]", date: "d", tags: [], thought: "", excerpt: null });
	assert.ok(text.endsWith("---\n"));
});

test("a name YAML would read as something else is quoted", () => {
	const name = (shownName: string) =>
		noteText({ shownName, bookLink: "[[a]]", date: "d", tags: [], thought: "", excerpt: null }).split("\n")[1];
	assert.equal(name("2026"), 'ResourceName: "2026"');
	assert.equal(name("true"), 'ResourceName: "true"');
	assert.equal(name("#tag"), 'ResourceName: "#tag"');
	assert.equal(name("'quoted'"), "ResourceName: \"'quoted'\"");
	assert.equal(name("A [b]"), 'ResourceName: "A [b]"');
	assert.equal(name("The Wind in the Willows"), "ResourceName: The Wind in the Willows");
});

test("the note's name: Shown name – date and time (the human's change in step 2)", () => {
	assert.equal(noteName(ALICE, "2026-12-14T23:09", "Book"), "Alice's Adventures in Wonderland – 2026-12-14 23.09");
	assert.equal(noteName("欧洲中世纪史", "2026-12-14T08:05", "Book"), "欧洲中世纪史 – 2026-12-14 08.05");
});

test("the note's name drops characters a file name can't have from the Shown name", () => {
	assert.equal(noteName("A/B: C?", "2026-12-14T23:09", "Book"), "AB C – 2026-12-14 23.09");
	assert.equal(noteName(".hidden.", "2026-12-14T23:09", "Book"), "hidden – 2026-12-14 23.09");
	assert.equal(noteName("???", "2026-12-14T23:09", "Book"), "Book – 2026-12-14 23.09");
});

test("a very long Shown name is cut at a space", () => {
	const name = noteName("word ".repeat(40), "2026-12-14T23:09", "Book");
	assert.ok(name.length <= 100 + " – 2026-12-14 23.09".length);
	assert.ok(name.endsWith("word – 2026-12-14 23.09"));
});

test("a taken name gets (2), (3), with capital letters not counting", () => {
	const taken = new Set(["book – words.md", "book – words (2).md"]);
	assert.equal(freeName("Book – Words", taken), "Book – Words (3)");
	assert.equal(freeName("Book – Other", taken), "Book – Other");
});

test("a long quote is cut to 2,000 characters", () => {
	assert.deepEqual(cutQuote("  short  "), { quote: "short", cut: false });
	const long = cutQuote("字".repeat(QUOTE_MAX + 5));
	assert.equal(long.cut, true);
	assert.equal(Array.from(long.quote).length, QUOTE_MAX + 1); // with the "…"
});

test("a link's alias has no characters that break a [[link|alias]]", () => {
	assert.equal(linkAlias("A [b] | c", "Chapter\n3"), "A b c, Chapter 3");
	assert.equal(linkAlias(ALICE, ""), ALICE);
});

test("the box's one line: the quote's last words apart, a short quote as it is", () => {
	assert.deepEqual(quoteEnds("  a short\nquote "), { start: "a short quote", end: "" });
	assert.deepEqual(quoteEnds("the birds with draggled feathers,\nthe animals with their fur clinging close to them"), {
		start: "the birds with draggled feathers, the animals with their fur clinging ",
		end: "close to them",
	});
});

test("the box's one line: no spaces, or very long last words: the last 8 letters", () => {
	const chinese = "中世纪的城市".repeat(10);
	assert.deepEqual(quoteEnds(chinese), { start: chinese.slice(0, -8), end: chinese.slice(-8) });
	const long = "x ".repeat(30) + "Donaudampfschifffahrtsgesellschaft";
	assert.equal(quoteEnds(long).end, "llschaft");
});
