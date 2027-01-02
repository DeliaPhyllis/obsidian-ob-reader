// What a click on a book's link does (stage 4.9 step 4, spec §16; the human's rule, 2027-01-01). No
// Obsidian here, so it can be tested (tests/book-link-rule.test.ts). book-links.ts asks these
// questions and does what they answer.

import { readBookPlaceSubpath, readPdfPlaceSubpath } from "../notes/exact-place.ts";

// How the book is open now: in Plain view, in the Reader, in Obsidian's PDF view, or not at all.
export type BookOpenIn = "plain" | "reader" | "pdf" | null;

// - "front": its tab comes to the front and doesn't move.
// - "jump": its tab comes to the front and goes to the words.
// - "plain": the Reader's tab changes to Plain view, at the words.
// - "beside": it opens in a new split beside the note.
export type BookLinkAction = "front" | "jump" | "plain" | "beside";

export function bookLinkAction(openIn: BookOpenIn, subpath: string): BookLinkAction {
	if (openIn === null) return "beside";
	if (openIn === "pdf") return readPdfPlaceSubpath(subpath) ? "jump" : "front";
	if (!readBookPlaceSubpath(subpath)) return "front";
	return openIn === "reader" ? "plain" : "jump";
}

// Is this a plain click on a link in a note? Not when another place was asked for (Ctrl + click, a
// middle click, "Open in new tab": "pane" is set), not when the click came from no note at all (the
// graph: "from" is empty), and not for a link inside a book to itself (a PDF's own contents).
export function isPlainLinkClick(pane: unknown, from: string, to: string): boolean {
	return !pane && from !== "" && from !== to;
}
