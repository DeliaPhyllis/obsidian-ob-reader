// Finding the headings (标题) of a .txt book (stage 2a, spec §7.3).
//
// A .txt has no chapters of its own: it's only lines of text. But most books have heading lines
// like "Chapter I." or "第三章 风雪山神庙". This file finds them, so Plain view can cut the book
// into chapters (txt-book.ts). Which lines count as headings depends on the book's language: each
// language has its own heading list (below).
//
// The lists are written as patterns (正则表达式, regular expressions): a short way to describe
// "the word Chapter, then a space, then a number" so the code can test a line against it. For
// example /^chapter\s+\d+$/i means: the line starts (^) with "chapter", then one or more spaces
// (\s+), then one or more digits (\d+), and then the line ends ($); "i" means big or small letters
// don't matter.
//
// A line is a heading when (spec §7.3):
//   1. it is short: HEADING_MAX characters or less;
//   2. it is alone on its line and matches a pattern of the book's language;
//   3. it has a blank line before it (or it's the first line, or it's right under another
//      heading). (Claude's detail: not for Chinese, Japanese and Korean, whose .txt files often
//      have no blank lines at all.)
//   4. (Claude's detail) it isn't in a contents list: 3 or more heading lines one under the other,
//      with no blank line between them, are the book's own contents list, not its chapters.
// A short title on the next line joins the heading: "Chapter I." + "Down the Rabbit-Hole".
//
// This file only works with text, so the tests can check it (tests/txt-headings.test.ts).

// A heading line has at most this many characters. (The spec says "about 40"; one-line headings
// with their title are longer, "Chapter IV. The Rabbit Sends in a Little Bill" is 45.)
export const HEADING_MAX = 60;

// This many heading lines one under the other are a contents list (目录), not headings.
const CONTENTS_LIST = 3;

// The Chinese full-width space (U+3000). A line that starts with it starts a paragraph.
const FULL_WIDTH_SPACE = String.fromCharCode(0x3000);

// One language's heading list.
interface HeadingList {
	// Its version, for the rule stamp ("en-1", spec §7.4). When a list changes in a later version
	// of Ob Reader, its number goes up, so old Bookmarks open at their fraction, not their CFI.
	version: number;
	// Must a heading have a blank line before it? (Rule 3 above.)
	blankLineBefore: boolean;
	patterns: RegExp[];
}

// A heading found in the text.
export interface TxtHeading {
	line: number; // the number of the heading's line (0 = the first line)
	end: number; // the number of the first line after the heading (and its title)
	lines: string[]; // the heading's line, and its title line if it has one: ["Chapter I.", "Down the Rabbit-Hole"]
}

// --- The numbers inside headings ---

// Digits: 3, 12.
const DIGITS = String.raw`\d+`;
// Roman numerals (罗马数字): I, IV, XII, MCMXC. The pattern only takes real ones, so a word made
// of the same letters ("Did", "Dim") isn't a number. "(?=[ivxlcdm])": at least one letter.
const ROMAN = String.raw`(?=[ivxlcdm])m{0,4}(?:cm|cd|d?c{0,3})(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})`;
// English number words: One … Nineteen, Twenty … Ninety, Twenty-One … Ninety-Nine.
const UNITS = "one|two|three|four|five|six|seven|eight|nine";
const TEENS = "ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen";
const TENS = "twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety";
const WORDS = `(?:${TENS})(?:[- ](?:${UNITS}))?|${TEENS}|${UNITS}`;
// Chinese numerals and digits (also the full-width digits ０–９): 三, 十二, 一百零八, 3.
const CHINESE_NUMBER = "[零〇一二三四五六七八九十百千万两0-9０-９]+";

// --- The heading lists ---

// What may come between a heading and its title on the same line: ". : - – —"
// ("Chapter I. Down the Rabbit-Hole", "Kapitel 3: Der Anfang").
const SEPARATORS = ".:–—-";
// In Chinese, Japanese and Korean a space is enough too ("第一章 风雪山神庙"), and their own
// punctuation: "：" "、" "．" "·".
const CJK_SEPARATORS = String.raw`\s.:：、．·–—-`;

// A pattern for a whole heading line: the heading ("head"), then either the line's end, or a
// separator and maybe a title. The title is kept (in "( )") to know if the line has one.
function heading(head: string, separators: string = SEPARATORS): RegExp {
	return new RegExp(`^(?:${head})(?:\\s*[${separators}]\\s*(.*))?$`, "iu");
}

// "Kapitel 3", "Kapitel III": a word, then digits or Roman numerals (spec §7.3: the other languages
// get 1–2 simple headings each).
function simple(words: string): RegExp {
	return heading(`(?:${words})\\s+(?:${DIGITS}|${ROMAN})`);
}

// The lists, by the book's language code (spec §7.3). A language not in here has no headings:
// its .txt is cut by size only.
const HEADING_LISTS: Record<string, HeadingList> = {
	en: {
		version: 1,
		blankLineBefore: true,
		patterns: [
			// "Chapter 3", "CHAPTER III", "Chapter Three", "Part 2", "Book One"
			heading(`(?:chapter|part|book)\\s+(?:${DIGITS}|${ROMAN}|${WORDS})`),
			heading("prologue|epilogue|preface|introduction"),
		],
	},
	zh: {
		version: 1,
		blankLineBefore: false,
		patterns: [
			// 第三章, 第十二回, 第3节, 第一卷 (Claude's detail: 第X卷 too, and the old way of
			// writing 节: 節)
			heading(`第${CHINESE_NUMBER}[章回节節卷]`, CJK_SEPARATORS),
			// 卷一, 卷3
			heading(`卷${CHINESE_NUMBER}`, CJK_SEPARATORS),
			// 序章, 楔子, 后记 (and its old way of writing, 後記)
			heading("序章|楔子|后记|後記", CJK_SEPARATORS),
		],
	},
	de: { version: 1, blankLineBefore: true, patterns: [simple("kapitel|teil")] },
	// Stage 11.1 (spec §8): Danish "Kapitel 3", "Del II", "Afsnit 4" (chapter, part, section).
	da: { version: 1, blankLineBefore: true, patterns: [simple("kapitel|del|afsnit")] },
	fr: { version: 1, blankLineBefore: true, patterns: [simple("chapitre|partie")] },
	es: { version: 1, blankLineBefore: true, patterns: [simple("capítulo|parte")] },
	it: { version: 1, blankLineBefore: true, patterns: [simple("capitolo|parte")] },
	pt: { version: 1, blankLineBefore: true, patterns: [simple("capítulo|parte")] },
	ru: { version: 1, blankLineBefore: true, patterns: [simple("глава|часть")] },
	ja: {
		version: 1,
		blankLineBefore: false,
		// 第3章, 第一章, 第2部 (Claude's detail: Chinese numerals too, the usual way in Japanese)
		patterns: [heading(`第${CHINESE_NUMBER}[章部]`, CJK_SEPARATORS)],
	},
	ko: {
		version: 1,
		blankLineBefore: false,
		// 제3장, 제 3 장, 제2부
		patterns: [heading(`제\\s*${DIGITS}\\s*[장부]`, CJK_SEPARATORS)],
	},
};

// The version of a language's heading list, for the rule stamp: 0 means "no list: cut by size".
export function headingListVersion(language: string): number {
	return HEADING_LISTS[language]?.version ?? 0;
}

// One line, tidied: many spaces (also tabs and full-width spaces) become one, and the spaces at
// both ends go. txt-book.ts tidies its lines the same way.
export function tidyLine(line: string): string {
	return line.replace(/\s+/g, " ").trim();
}

// The headings in the lines of a .txt, for the book's language code. None: no list for that
// language, or no line is a heading.
export function findHeadings(lines: string[], language: string): TxtHeading[] {
	const list = HEADING_LISTS[language];
	if (!list) return [];
	const tidy = lines.map(tidyLine);
	// For each line: does it look like a heading (rules 1 and 2)? And does it have its own title?
	const looks = tidy.map((line) => looksLikeHeading(line, list));
	const headings: TxtHeading[] = [];
	for (let index = 0; index < tidy.length; index++) {
		const look = looks[index];
		if (!look) continue;
		// Rule 3: a blank line before it. A heading right under another heading counts too
		// ("Part One", then "Chapter 1"): a heading isn't text.
		const underHeading = headings[headings.length - 1]?.end === index;
		if (list.blankLineBefore && index > 0 && tidy[index - 1] !== "" && !underHeading) continue;
		// Rule 4: not in a contents list.
		if (headingLinesAround(looks, index) >= CONTENTS_LIST) continue;
		const own = tidy[index] ?? "";
		// A heading without a title of its own takes a short title from the next line.
		if (!look.hasTitle && isTitleLine(lines, tidy, looks, index + 1)) {
			headings.push({ line: index, end: index + 2, lines: [own, tidy[index + 1] ?? ""] });
		} else {
			headings.push({ line: index, end: index + 1, lines: [own] });
		}
	}
	return headings;
}

// The heading's name in ☰ and on the Progress line: its line and its title, with a space between.
// "Chapter I." + "Down the Rabbit-Hole" → "Chapter I. Down the Rabbit-Hole".
export function headingLabel(found: TxtHeading): string {
	return found.lines.join(" ");
}

// Is this (tidied) line short, and does it match a pattern of the list? null: it isn't a heading.
function looksLikeHeading(line: string, list: HeadingList): { hasTitle: boolean } | null {
	if (line === "" || characterCount(line) > HEADING_MAX) return null;
	for (const pattern of list.patterns) {
		const match = pattern.exec(line);
		if (match) return { hasTitle: (match[1] ?? "") !== "" };
	}
	return null;
}

// How many lines that look like headings are one under the other here, with no blank line between.
function headingLinesAround(looks: ({ hasTitle: boolean } | null)[], index: number): number {
	let first = index;
	while (first > 0 && looks[first - 1]) first--;
	let last = index;
	while (last < looks.length - 1 && looks[last + 1]) last++;
	return last - first + 1;
}

// Is this line a heading's title? It's short, not a heading itself, it doesn't start a Chinese
// paragraph (full-width spaces), and it ends its paragraph: after it comes a blank line, a line
// starting with a full-width space, or the end of the text. So a long first paragraph of the
// chapter is never taken as its title.
function isTitleLine(lines: string[], tidy: string[], looks: ({ hasTitle: boolean } | null)[], index: number): boolean {
	const line = tidy[index];
	if (line === undefined || line === "" || looks[index] || characterCount(line) > HEADING_MAX) return false;
	if (lines[index]?.startsWith(FULL_WIDTH_SPACE)) return false;
	const after = lines[index + 1];
	return after === undefined || tidy[index + 1] === "" || after.startsWith(FULL_WIDTH_SPACE);
}

// Characters, not code units: a rare Chinese character counts as one.
function characterCount(text: string): number {
	return Array.from(text).length;
}
