// The view used last (上次用的视图, stage 3, spec §9): which view a book file opens in.
//
// A book file (EPUB, CBZ, .txt) can be shown in two views: Plain view and the Reader. It reopens in
// the one you switched to last, from every way of opening (the file list, a link, the Quick
// switcher, a Shelf card, the tabs Obsidian brings back when it starts). Only three things change
// it: 🎓 (→ the Reader), ✕ (→ Plain view), and the card menu's "Open in …" line (§11.2).
//
// It's saved in the book's File record as "lastView": "reader". Nothing saved = Plain view, so a
// book you never switched has nothing new in Files.json (§15).
//
// This file holds only the rule, with no Obsidian, so the tests can check it
// (tests/last-view.test.ts). views/last-view-patch.ts uses it when a tab opens.

import type { FileRecord } from "./file-records.ts";
import { BOOK_ENDINGS, PLAIN_ENDINGS, READER_ENDINGS } from "../books/book-types.ts";
import { READER_LANGUAGE_RECORD } from "../language-records.ts";

export type BookView = "reader" | "plain";

// The one language the Reader supports for now (2a spec §10): its code, from its Language record.
export const READER_LANGUAGE = READER_LANGUAGE_RECORD.code;

// Book files: the files that can be on the Shelf (2a spec §1). Made from the one list of book file
// types (books/book-types.ts). Stage 4.7: PDF too, which Obsidian's own view opens.
export const BOOK_FILE_EXTENSIONS = BOOK_ENDINGS;

// The book files the Reader can show: .txt, EPUB since stage 3 build step 2, CBZ since stage 4
// build step 3. Made from the book types whose Reader flag is on.
export const READER_BOOK_EXTENSIONS = READER_ENDINGS;

// "Books/Alice.epub" → "epub". A dot in a folder's name doesn't count; no dot → "".
export function extensionOf(path: string): string {
	const name = path.slice(path.lastIndexOf("/") + 1);
	const dot = name.lastIndexOf(".");
	return dot <= 0 ? "" : name.slice(dot + 1).toLowerCase();
}

// Is this path a book file Plain view opens (EPUB, CBZ, .txt)? Notes and PDFs aren't: they open as
// before (stage 4.7: a Shelf PDF too, in Obsidian's own view).
export function isBookPath(path: string): boolean {
	return PLAIN_ENDINGS.includes(extensionOf(path));
}

// Which view this book file opens in (§9): the Reader only when you switched to it last AND the
// Reader can show it: an English book (a language never asked opens in Plain view, which asks it
// first), of a kind the Reader shows. A book whose language was changed later opens in Plain view.
export function viewToOpen(record: Readonly<FileRecord> | undefined, path: string): BookView {
	if (record?.lastView !== "reader") return "plain";
	if (!READER_BOOK_EXTENSIONS.includes(extensionOf(path))) return "plain";
	return record.language?.trim() === READER_LANGUAGE ? "reader" : "plain";
}

// Save the switch you made. The Reader → "lastView": "reader"; Plain view → the value goes, because
// nothing saved means Plain view. Returns true when something changed. (A book with no File record
// gets one, as the language box does.)
export function setLastView(records: Record<string, FileRecord>, path: string, view: BookView): boolean {
	const record = records[path];
	if (view === "plain") {
		if (record?.lastView === undefined) return false;
		delete record.lastView;
		return true;
	}
	if (record?.lastView === "reader" && record.deletedOn === undefined) return false;
	const live = (records[path] ??= {});
	delete live.deletedOn;
	live.lastView = "reader";
	return true;
}
