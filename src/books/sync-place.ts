// Where "Sync reading progress" puts Plain view (stage 3, spec §10).
//
// Sync moves Plain view's Bookmark to the START of the Chapter you're reading in the Reader, at its
// Contents line, also from Part 2 or 3 of a cut Chapter; a joined Chapter ("CHAPTER I · The Wrong
// Door"): its first line. Plain view isn't open then, so the place is written as:
// - an address ("href") in the book, the one ☰ jumps to: "ch05.xhtml#chap05", a .txt's "part-3".
//   foliate opens it the same way as a click in ☰, so Plain view lands exactly there;
// - its fraction (how far into the whole book, 0–1), by Plain view's own measure: each section's
//   size (foliate's progress.js), plus how far into its section the line points. Used for the box's %
//   and the Shelf card, until Plain view's next real move saves its own.
// A book with no Contents ("Part 3"): that Part's start, by the Reader's fraction (close enough).
// Stage 4: a comic is simpler: the Reader's page itself (comicSyncPlace, at the end).
//
// No Obsidian here (a pure function, 纯函数): tests/sync-place.test.ts checks it in plain Node.

import type { BookSource, ReaderBook } from "./book-chapters.ts";
import { bookFraction, makeComicBookmark } from "../records/reader-bookmark.ts";

// A place for Plain view's Bookmark. href null: the book's very start (or only the fraction).
export interface PlainStart {
	href: string | null;
	fraction: number;
}

// What Sync does for the Text on screen: the name in the box and the message, and the place.
export interface SyncTarget {
	name: string; // "V. DULCE DOMUM", or "Part 3" in a book with no Contents
	start: PlainStart;
}

// Each Chapter's start for Plain view (null: none found; Sync then uses the Reader's fraction).
// "sizes": each section's size, as Plain view weighs it (0: not counted). "hrefOf": a Contents line's
// address (an EPUB: the line's own href; a .txt: its section's id).
export function chapterStarts(
	source: BookSource,
	book: ReaderBook,
	sizes: number[],
	hrefOf: (line: number) => string | null,
): (PlainStart | null)[] {
	return book.chapters.map((chapter, index) => {
		const line = chapter.lines.find((at) => source.lines[at]?.section !== null && source.lines[at] !== undefined);
		// The text before the first Contents line (named after the book): the book's start.
		if (line === undefined) return index === 0 ? { href: null, fraction: 0 } : null;
		const href = hrefOf(line);
		return href === null ? null : { href, fraction: lineFraction(source, sizes, line) };
	});
}

// How far into the whole book a Contents line points, by Plain view's measure: the sizes of the
// sections before it, plus the share of its own section before the block its id marks (counted in
// characters). 0–1.
export function lineFraction(source: BookSource, sizes: number[], line: number): number {
	const { section, fragment } = source.lines[line] ?? { section: null, fragment: null };
	const total = sizes.reduce((sum, size) => sum + size, 0);
	if (section === null || total <= 0) return 0;
	const before = sizes.slice(0, section).reduce((sum, size) => sum + size, 0);
	const blocks = source.sections[section] ?? [];
	const marked = fragment === null ? 0 : Math.max(0, blocks.findIndex((block) => block.marks.includes(fragment)));
	const chars = blocks.map((block) => block.text.length);
	const all = chars.reduce((sum, count) => sum + count, 0);
	const inside = all > 0 ? chars.slice(0, marked).reduce((sum, count) => sum + count, 0) / all : 0;
	return round((before + inside * (sizes[section] ?? 0)) / total);
}

// Sync for the Text on screen. null: no such Text.
export function syncTarget(book: ReaderBook, starts: (PlainStart | null)[], textIndex: number): SyncTarget | null {
	const text = book.texts[textIndex];
	if (!text) return null;
	const chapter = book.chapters[text.chapter];
	const start = book.hasContents ? starts[text.chapter] : null;
	if (chapter && start) return { name: chapter.name, start };
	// No Contents: the Part's start, by the Reader's own fraction (Part 1: the book's start).
	const fraction = bookFraction(book.texts, { text: textIndex, block: 0 });
	return { name: book.hasContents && chapter ? chapter.name : text.name, start: { href: null, fraction } };
}

// --- Stage 4 (spec §11.2): Sync in a comic ---
//
// Both views count a comic's pages the same way, so Plain view lands on exactly the Reader's page.
// Its comic Bookmark gets the page (from 1), its picture name, the fraction page / pages (the same
// as the Reader's), the page count, and "atEnd" on the last page (2b spec §11.1).
export interface ComicSyncPlace {
	page: number;
	image: string;
	fraction: number;
	pages: number;
	atEnd: boolean;
}

// Sync for page "index" (from 0) of a comic with these pictures. null: no such page.
export function comicSyncPlace(pages: readonly string[], index: number): ComicSyncPlace | null {
	if (!Number.isInteger(index) || index < 0 || index >= pages.length) return null;
	const { page, image, fraction } = makeComicBookmark(pages, index);
	return { page, image, fraction, pages: pages.length, atEnd: index === pages.length - 1 };
}

// 6 digits, like the Reader's Bookmark.
function round(fraction: number): number {
	return Math.round(Math.min(1, Math.max(0, fraction)) * 1e6) / 1e6;
}
