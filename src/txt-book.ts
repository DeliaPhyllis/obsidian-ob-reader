// A .txt file as a book for Plain view (stage 2a, spec §7).
//
// foliate-js shows e-books, and a .txt isn't one. So Plain view makes a fake book (假书对象) from it:
// something that looks to foliate like an e-book, with sections (章节, the pieces it loads one at a
// time), a contents list (目录) and a page of HTML for each section. Then every book file reads
// with one engine (一套引擎). This file makes the parts of that book from the text:
//   1. the paragraphs (spec §7.2): lines joined, a blank line or full-width spaces start a new one;
//   2. the sections (spec §7.3): cut by size only, about every 12,000 characters, always at the end
//      of a paragraph ("Part 1: …" in ☰). Headings come in build step 7;
//   3. each section's page: HTML, built only when foliate needs it (spec §7.4).
// foliate.ts (the facade) turns this into what foliate itself needs.
//
// This file only works with text, so the tests can check it (tests/txt-book.test.ts).

// A section is cut after the paragraph that brings it to about this many characters (spec §7.3).
export const PART_SIZE = 12000;

// "Part 1: " + about this many characters of the part's first words (spec §5).
export const FIRST_WORDS = 40;

// The version of how a .txt is cut into sections, for the rule stamp (spec §7.4).
// 0: by size only (build step 6). Build step 7 gives each language with headings its own version.
const CUT_VERSION = 0;

// The Chinese full-width space (U+3000). Two of them start a paragraph in a Chinese book.
const FULL_WIDTH_SPACE = String.fromCharCode(0x3000);

// One section of the book.
export interface TxtSection {
	id: string; // "part-1": its name inside the book (its address for ☰)
	label: string; // its line in ☰: "Part 1: Alice was beginning to get very tired of…"
	paragraphs: string[];
	size: number; // how many characters: foliate weighs the % by each section's size
}

export interface TxtBook {
	title: string; // the file name without ".txt"
	language: string | null; // the language's code ("en"), or null: a name Ob Reader doesn't know
	sections: TxtSection[]; // none: the file has nothing to read
}

export interface TxtBookOptions {
	title: string;
	language: string | null;
	// The words of a part's line in ☰ (texts.ts): "Part 1: " + its first words.
	partLabel: (number: number, firstWords: string) => string;
}

// The text of a .txt file → the book.
export function makeTxtBook(text: string, options: TxtBookOptions): TxtBook {
	const sections = cutBySize(txtParagraphs(text)).map((paragraphs, index): TxtSection => ({
		id: `part-${index + 1}`,
		label: options.partLabel(index + 1, firstWords(paragraphs[0] ?? "")),
		paragraphs,
		size: paragraphs.reduce((sum, paragraph) => sum + paragraph.length, 0),
	}));
	return { title: options.title, language: options.language, sections };
}

// The rule stamp (规则标记, spec §7.4): the book's language and the version of how it's cut.
// When it changes, the Bookmark's exact place (CFI) may point into another part, so it isn't used.
export function txtRule(language: string): string {
	return `${language}-${CUT_VERSION}`;
}

// --- 1. Paragraphs (spec §7.2) ---

// The text → its paragraphs, each on one line.
// - A blank line starts a new paragraph.
// - A line that starts with a full-width space (two of them is the Chinese way) starts one too.
// - The single line breaks (换行) inside a paragraph are joined: with a space, like v1's Reader,
//   but with nothing when a Chinese or Japanese character is on either side (see joinsWithoutSpace).
// - Many spaces become one, and spaces at the ends go.
export function txtParagraphs(text: string): string[] {
	const paragraphs: string[] = [];
	let current = "";
	const finish = () => {
		if (current !== "") paragraphs.push(current);
		current = "";
	};
	for (const rawLine of text.split(/\r\n|\r|\n/)) {
		// (JavaScript counts the full-width space as a space, so trim() takes it away too.)
		const line = rawLine.replace(/\s+/g, " ").trim();
		if (line === "") {
			finish();
			continue;
		}
		if (rawLine.startsWith(FULL_WIDTH_SPACE)) finish();
		current = current === "" ? line : current + (joinsWithoutSpace(current, line) ? "" : " ") + line;
	}
	finish();
	return paragraphs;
}

// Two lines of one paragraph are joined with nothing when the first ends or the second starts
// with a Chinese or Japanese character: those languages have no spaces between words, so a space
// there would be a stray one.
// (Claude's detail: Korean is written with spaces between words, so its lines join with a space.)
function joinsWithoutSpace(before: string, after: string): boolean {
	return isCjk(lastCodePoint(before)) || isCjk(after.codePointAt(0) ?? 0);
}

// Is this character Chinese or Japanese (or their punctuation, such as "，" and "。")?
// The numbers are Unicode's blocks (区段) for them. Korean's Hangul is left out (see above).
function isCjk(code: number): boolean {
	return (
		(code >= 0x2e80 && code <= 0x2fdf) || // radicals (部首)
		(code >= 0x3000 && code <= 0x312f) || // CJK punctuation, Hiragana, Katakana, Bopomofo
		(code >= 0x3190 && code <= 0x9fff) || // Kanbun, CJK strokes, … the main Chinese characters
		(code >= 0xf900 && code <= 0xfaff) || // compatibility characters
		(code >= 0xfe30 && code <= 0xfe4f) || // vertical punctuation forms
		(code >= 0xff00 && code <= 0xffef) || // full-width letters and punctuation: ，。！？
		(code >= 0x20000 && code <= 0x3ffff) // rare Chinese characters (outside the first 65,536)
	);
}

// The last character's number. A rare character is stored as two halves (a surrogate pair,
// 代理对), so the number is read from both.
function lastCodePoint(text: string): number {
	const last = text.charCodeAt(text.length - 1);
	if (last >= 0xdc00 && last <= 0xdfff && text.length >= 2) return text.codePointAt(text.length - 2) ?? last;
	return last;
}

// --- 2. Sections, cut by size (spec §7.3) ---

// The paragraphs → the sections' paragraphs. A section ends after the paragraph that brings it to
// "size" characters or more. So a section is about that long, and never ends inside a paragraph.
export function cutBySize(paragraphs: string[], size: number = PART_SIZE): string[][] {
	const sections: string[][] = [];
	let current: string[] = [];
	let length = 0;
	for (const paragraph of paragraphs) {
		current.push(paragraph);
		length += paragraph.length;
		if (length >= size) {
			sections.push(current);
			current = [];
			length = 0;
		}
	}
	if (current.length > 0) sections.push(current);
	return sections;
}

// The first words of a part, for its line in ☰ (spec §5): about 40 characters, not cut in the
// middle of a word (when the text has spaces), then "…".
export function firstWords(text: string, max: number = FIRST_WORDS): string {
	// Characters, not code units, so a rare character is never cut in half.
	const characters = Array.from(text.slice(0, max * 2 + 2));
	if (characters.length <= max) return text;
	let words = characters.slice(0, max).join("");
	if (characters[max] !== " ") {
		const lastSpace = words.lastIndexOf(" ");
		if (lastSpace > max / 2) words = words.slice(0, lastSpace);
	}
	return words.trimEnd() + "…";
}

// --- 3. A section's page ---

// The page (HTML) of one section. "policy": the safety line every book page gets (foliate.ts).
// The text is HTML-escaped (转义): a "<" in it is shown as "<", it can't break the page.
export function sectionHtml(book: TxtBook, section: TxtSection, policy: string): string {
	const lang = book.language ? ` lang="${escapeHtml(book.language)}"` : "";
	const paragraphs = section.paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join("\n");
	return [
		"<!DOCTYPE html>",
		`<html${lang}>`,
		"<head>",
		'<meta charset="utf-8">',
		`<meta http-equiv="Content-Security-Policy" content="${escapeHtml(policy)}">`,
		`<title>${escapeHtml(book.title)}</title>`,
		"</head>",
		"<body>",
		paragraphs,
		"</body>",
		"</html>",
	].join("\n");
}

// Text → text that is safe inside HTML: & < > " ' become their HTML names.
export function escapeHtml(text: string): string {
	return text
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}
