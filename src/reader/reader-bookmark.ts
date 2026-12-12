// The Reader's Bookmark (书签) in a book (stage 3, spec §8).
//
// In a note, the Reader's Bookmark is one number: the first block on your Page. In a book (EPUB or
// .txt) a block number alone means nothing (every Chapter has a block 0), so it's a small group:
//
//   "reader": { "chapter": 6, "part": 2, "block": 42, "fraction": 0.31,
//               "rule": "r1", "size": 412345, "changed": 1764400000000 }
//
// - chapter, part, block: the Text (Chapter, and Part of a long one) and the block at the top of
//   your Page. Counted from 0.
// - fraction (0–1): how far into the whole book, counted in the Reader's own Words (spec §4.4).
// - the stamps (标记): "rule" changes when Ob Reader's Chapter rules change (or, for a .txt, its
//   heading list), "size" and "changed" when the book file changes.
// - "atEnd": true only on the book's very last Page (for LWT progress, spec §11.1).
//
// Opening uses a fallback chain (后备顺序), the same as Plain view's (2a spec §7.4, §11.3):
//   stamps match → the exact place; else → the place at the fraction; else → the start.
//
// This file knows nothing about Obsidian, so the tests can check it (tests/reader-bookmark.test.ts).

// The Reader's rule stamp. Change it (to "r2"…) whenever the Chapter rules (book-chapters.ts: joining
// under 50, cutting at 6,500) or the book-HTML rules (book-blocks.ts) change, so old Bookmarks open by
// their fraction, not at a wrong paragraph (spec §4.4).
export const READER_RULE = "r1";

export interface ReaderBookmark {
	chapter: number;
	part: number;
	block: number;
	fraction: number;
	rule: string;
	size: number;
	changed: number;
	atEnd?: true;
	// Values this version of Ob Reader doesn't know yet are kept as they are.
	[other: string]: unknown;
}

// The stamps of the book as it is now.
export interface BookStamps {
	rule: string;
	size: number;
	changed: number;
}

// What the rule needs to know about each Text of the book (book-chapters.ts BookText has these).
export interface TextSize {
	chapter: number;
	part: number;
	blockWords: number[]; // each block's Words
}

// A place in the book: a Text (its number in the book's list) and a block in it.
export interface BookPlace {
	text: number;
	block: number;
}

// The rule stamp for a book: "r1" for an EPUB; a .txt adds its heading rule stamp, "r1 en-1".
export function readerRule(txtRule?: string): string {
	return txtRule ? `${READER_RULE} ${txtRule}` : READER_RULE;
}

// How far into the whole book this place is (0–1): the Words before it ÷ all the Words.
export function bookFraction(texts: TextSize[], place: BookPlace): number {
	let before = 0;
	let total = 0;
	texts.forEach((text, index) => {
		text.blockWords.forEach((words, block) => {
			total += words;
			if (index < place.text || (index === place.text && block < place.block)) before += words;
		});
	});
	return total === 0 ? 0 : before / total;
}

// The place at this fraction: the block where that many Words into the book are.
export function placeAtFraction(texts: TextSize[], fraction: number): BookPlace {
	let total = 0;
	for (const text of texts) for (const words of text.blockWords) total += words;
	const target = Math.min(1, Math.max(0, fraction)) * total;
	let before = 0;
	let last: BookPlace = { text: 0, block: 0 };
	for (let text = 0; text < texts.length; text++) {
		const blockWords = texts[text]?.blockWords ?? [];
		for (let block = 0; block < blockWords.length; block++) {
			const words = blockWords[block] ?? 0;
			if (words === 0) continue; // a block with no Words (a picture's place) is never a target
			if (before + words > target) return { text, block };
			before += words;
			last = { text, block };
		}
	}
	return last; // the fraction is at (or past) the very end: the last block with Words
}

// Where the book opens: the Bookmark's exact place when its stamps match the book as it is now and
// that place is still there; else the place at its fraction; else the start. "saved" is whatever
// Files.json has: an old number (a .txt read before stage 3) or nothing gives the start.
export function placeToOpen(saved: unknown, texts: TextSize[], stamps: BookStamps): BookPlace {
	const start: BookPlace = { text: 0, block: 0 };
	if (!isReaderBookmark(saved)) return start;
	const stampsMatch = saved.rule === stamps.rule && saved.size === stamps.size && saved.changed === stamps.changed;
	if (stampsMatch) {
		const text = texts.findIndex((size) => size.chapter === saved.chapter && size.part === saved.part);
		const blocks = texts[text]?.blockWords.length ?? 0;
		if (text >= 0 && (saved.block < blocks || (saved.block === 0 && blocks === 0))) return { text, block: saved.block };
	}
	if (saved.fraction > 0) return placeAtFraction(texts, saved.fraction);
	return start;
}

// The Bookmark for this place. "atEnd": the book's very last Page is on screen.
export function makeBookmark(texts: TextSize[], place: BookPlace, stamps: BookStamps, atEnd: boolean): ReaderBookmark {
	const text = texts[place.text];
	const bookmark: ReaderBookmark = {
		chapter: text?.chapter ?? 0,
		part: text?.part ?? 0,
		block: place.block,
		fraction: roundFraction(bookFraction(texts, place)),
		rule: stamps.rule,
		size: stamps.size,
		changed: stamps.changed,
	};
	if (atEnd) bookmark.atEnd = true;
	return bookmark;
}

// Is this a Reader Bookmark of a book (and not a note's number)? Used when Files.json is read too.
export function isReaderBookmark(value: unknown): value is ReaderBookmark {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
	const bookmark = value as Record<string, unknown>;
	return (
		isCount(bookmark.chapter) &&
		isCount(bookmark.part) &&
		isCount(bookmark.block) &&
		typeof bookmark.fraction === "number" &&
		bookmark.fraction >= 0 &&
		bookmark.fraction <= 1 &&
		typeof bookmark.rule === "string" &&
		isStamp(bookmark.size) &&
		isStamp(bookmark.changed) &&
		(bookmark.atEnd === undefined || bookmark.atEnd === true)
	);
}

// 6 digits: close enough to land on the same block even in a very long book (320,000 Words).
function roundFraction(fraction: number): number {
	return Math.round(fraction * 1e6) / 1e6;
}

function isCount(value: unknown): value is number {
	return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isStamp(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

// --- Stage 4 (spec §11.1): the Reader's Bookmark in a comic ---
//
//   "reader": { "page": 9, "image": "0009.jpg", "fraction": 0.375 }
//
// - page: the page on screen, from 1 (as Plain view and the title count).
// - image: that page's picture name inside the CBZ, so a CBZ with pages added or taken out still
//   opens on the same picture.
// - fraction: page / pages (the last page = 1), for "Show Reader progress" on the Shelf.
// The same names as Plain view's comic Bookmark; the two views keep their own.
//
// A File record's "reader" is now one of three kinds: a note's number, a book's group or a comic's
// group. This is a tagged union (标签联合): one value that can be any of the three, and the code
// checks which before it uses it. Here the "tag" is the shape itself: a number is a note's, a group
// with "chapter" a book's, a group with "page" and "image" a comic's (isReaderBookmark,
// isComicBookmark).
export interface ComicReaderBookmark {
	page: number;
	image: string;
	fraction: number;
	// Values this version of Ob Reader doesn't know yet are kept as they are.
	[other: string]: unknown;
}

// Every kind of Reader Bookmark a File record can hold.
export type AnyReaderBookmark = number | ReaderBookmark | ComicReaderBookmark;

// Which kind is this? null: none Ob Reader can use (missing, or broken).
export function readerBookmarkKind(value: unknown): "note" | "book" | "comic" | null {
	if (typeof value === "number") return isCount(value) ? "note" : null;
	if (isReaderBookmark(value)) return "book";
	if (isComicBookmark(value)) return "comic";
	return null;
}

// Is this a comic's Reader Bookmark? Used when Files.json is read too.
export function isComicBookmark(value: unknown): value is ComicReaderBookmark {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
	const bookmark = value as Record<string, unknown>;
	return (
		isCount(bookmark.page) &&
		bookmark.page >= 1 &&
		typeof bookmark.image === "string" &&
		typeof bookmark.fraction === "number" &&
		bookmark.fraction >= 0 &&
		bookmark.fraction <= 1
	);
}

// The Bookmark for page "index" (from 0) of a comic with these pictures.
export function makeComicBookmark(pages: readonly string[], index: number): ComicReaderBookmark {
	const fraction = pages.length > 0 ? Math.min(1, (index + 1) / pages.length) : 0;
	return { page: index + 1, image: pages[index] ?? "", fraction: roundFraction(fraction) };
}

// Where a comic opens in the Reader (from 0): the picture found by its name; else the page number,
// if the comic still has it; else page 1. "saved" is whatever Files.json has.
export function comicPageToOpen(saved: unknown, pages: readonly string[]): number {
	if (!isComicBookmark(saved)) return 0;
	const byName = pages.indexOf(saved.image);
	if (byName >= 0) return byName;
	return saved.page <= pages.length ? saved.page - 1 : 0;
}
