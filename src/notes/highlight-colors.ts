// Painted highlights (高亮上色, stage 4.9 spec §2, §5, §6): the four colors, and what a note says
// about its highlight. No Obsidian here, so it can be tested (tests/highlight-colors.test.ts).
// book-notes.ts finds the notes; books/highlight-paint.ts draws the colors on the page.

import { type PdfSelectionNumbers, readBookPlaceSubpath, readPdfPlaceSubpath } from "./exact-place.ts";

// The one list of colors, in the order of the dots (color-dots.ts). "name" is the word in the note's
// HighlightColor. The values are Ob Reader's own copy of PDF++'s.
export const HIGHLIGHT_COLORS = [
	{ name: "yellow", color: "#ffd000" },
	{ name: "red", color: "#ea5252" },
	{ name: "blue", color: "#086ddd" },
	{ name: "purple", color: "#bb61e5" },
] as const;

export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number]["name"];

// A note's HighlightColor → one of the four. Capitals and spaces around the word don't matter; no
// line, an empty one, or anything else ("green", a list, a number) is yellow (spec §6).
export function readHighlightColor(value: unknown): HighlightColor {
	const word = typeof value === "string" ? value.trim().toLowerCase() : "";
	return HIGHLIGHT_COLORS.find(({ name }) => name === word)?.name ?? "yellow";
}

// data.json's "Show highlights" (spec §10): on, unless it was turned off.
export function showHighlightsFrom(value: unknown): boolean {
	return value !== false;
}

// The color's value for drawing ("#ffd000").
export function colorValue(name: HighlightColor): string {
	return HIGHLIGHT_COLORS.find((entry) => entry.name === name)?.color ?? HIGHLIGHT_COLORS[0].color;
}

// Your thought in an Excerpt note (spec §8.1): the note without its properties and without the quote with
// its link (the first block of ">" lines that holds a link to an exact place). Plain text, as typed.
export function thoughtOf(note: string): string {
	const text = note.replace(/\r\n/g, "\n").replace(/^\uFEFF?---[ \t]*\n(?:[\s\S]*?\n)?---[ \t]*(?:\n|$)/, "");
	const lines = text.split("\n");
	for (let start = 0; start < lines.length; start++) {
		if (!lines[start]?.startsWith(">")) continue;
		let end = start;
		while (lines[end]?.startsWith(">")) end++;
		if (/#(obr|page)=/.test(lines.slice(start, end).join("\n"))) {
			lines.splice(start, end - start);
			break;
		}
		start = end;
	}
	// Empty lines at both ends go; spaces before the first words stay (a list may start with them).
	return lines.join("\n").replace(/^(?:[ \t]*\n)+/, "").trimEnd();
}

// A thought's first line with words in it, for a list of notes.
export function firstLine(thought: string): string {
	return thought.split("\n").find((line) => line.trim() !== "")?.trim() ?? "";
}

// Where a highlight's words are. "words": their fingerprint (exact-place.ts); null: the place is trusted.
export interface BookWords {
	cfi: string; // EPUB and .txt
	words: string | null;
}
export interface PdfWords {
	page: number;
	selection: PdfSelectionNumbers;
	words: string | null;
}

// One note's highlight in a book or a PDF.
export type Highlight<Place = BookWords> = Place & {
	note: string; // the note's path: which note this is
	color: HighlightColor;
};

// What Obsidian knows about a note, for one book.
export interface NoteFacts {
	path: string;
	properties: Record<string, unknown> | undefined;
	isOfBook: boolean; // its ResourceLink leads to the book
	subpaths: readonly string[]; // the `#…` parts of its links to the book, in the note's order
}

// Is this note painted, and where (spec §2)? All three: its ResourceLink leads to the book, it has
// the property ResourcePlace (maybe empty; a Book note has none), and a link to an exact place in
// the book, the first one ("placeIn": bookWordsIn or pdfWordsIn). null: not painted.
export function highlightOf<Place>(note: NoteFacts, placeIn: (subpaths: readonly string[]) => Place | null): Highlight<Place> | null {
	if (!note.isOfBook || !note.properties || !("ResourcePlace" in note.properties)) return null;
	const place = placeIn(note.subpaths);
	return place && { ...place, note: note.path, color: readHighlightColor(note.properties.HighlightColor) };
}

// The first exact place in an EPUB or a .txt among a note's links.
export function bookWordsIn(subpaths: readonly string[]): BookWords | null {
	for (const subpath of subpaths) {
		const place = readBookPlaceSubpath(subpath);
		if (place) return { cfi: place.cfi, words: place.words };
	}
	return null;
}

// The same for a PDF. The first link with a page is the note's place: when that has no words (a note
// from the Page text tab), a later link you wrote yourself isn't painted in its stead.
export function pdfWordsIn(subpaths: readonly string[]): PdfWords | null {
	for (const subpath of subpaths) {
		const place = readPdfPlaceSubpath(subpath);
		if (place) return place.selection && { page: place.page, selection: place.selection, words: place.words };
	}
	return null;
}
