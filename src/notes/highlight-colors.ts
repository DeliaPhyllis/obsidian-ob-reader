// Painted highlights (高亮上色, stage 4.9 spec §2, §5, §6): the four colors, and what a note says
// about its highlight. No Obsidian here, so it can be tested (tests/highlight-colors.test.ts).
// book-notes.ts finds the notes; books/highlight-paint.ts draws the colors on the page.

import { readBookPlaceSubpath } from "./exact-place.ts";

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

// One note's highlight in a book.
export interface Highlight {
	note: string; // the note's path: which note this is
	cfi: string; // the exact place of its words
	words: string | null; // the words' fingerprint (exact-place.ts); null: the place is trusted
	color: HighlightColor;
}

// What Obsidian knows about a note, for one book.
export interface NoteFacts {
	path: string;
	properties: Record<string, unknown> | undefined;
	isOfBook: boolean; // its ResourceLink leads to the book
	subpaths: readonly string[]; // the `#…` parts of its links to the book, in the note's order
}

// Is this note painted, and where (spec §2)? All three: its ResourceLink leads to the book, it has
// the property ResourcePlace (maybe empty; a Book note has none), and a link to an exact place in
// the book, the first one. null: not painted.
export function highlightOf(note: NoteFacts): Highlight | null {
	if (!note.isOfBook || !note.properties || !("ResourcePlace" in note.properties)) return null;
	for (const subpath of note.subpaths) {
		const place = readBookPlaceSubpath(subpath);
		if (place) {
			return { note: note.path, cfi: place.cfi, words: place.words, color: readHighlightColor(note.properties.HighlightColor) };
		}
	}
	return null;
}
