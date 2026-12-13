// The book file types (书籍文件类型, stage 3.5, spec §5): the ONE list of the kinds of book file
// Ob Reader opens, and what each can do. Every other list of endings is made from this one, so a
// new kind of book file starts here (the guide: guides/adding-a-book-file-type.md).
//
// This file holds only facts and rules, with no Obsidian, so the tests can check it
// (tests/book-types.test.ts).

export interface BookType {
	ending: string; // "epub": the file's ending, in small letters, without the dot
	name: string; // "EPUB": its name on screen (the Shelf's type filter, messages)
	hasCover: boolean; // the Shelf makes a Cover from the book's own picture
	inReader: boolean; // the Reader can show it (comics since stage 4: their text read by an AI, OCR)
	// Stage 4.7 (spec §2): who opens it. "plain": Ob Reader's Plain view (its ending is registered
	// with Obsidian). "obsidian": Obsidian's own view (PDF): Ob Reader never registers that ending
	// (the PDF warning in guides/adding-a-book-file-type.md), it only puts the book on the Shelf.
	opensIn: "plain" | "obsidian";
}

// In this order on screen (the Shelf's type filter, "EPUB, CBZ, .txt and PDF").
export const BOOK_TYPES: readonly BookType[] = [
	{ ending: "epub", name: "EPUB", hasCover: true, inReader: true, opensIn: "plain" },
	{ ending: "cbz", name: "CBZ", hasCover: true, inReader: true, opensIn: "plain" },
	{ ending: "txt", name: ".txt", hasCover: false, inReader: true, opensIn: "plain" },
	{ ending: "pdf", name: "PDF", hasCover: true, inReader: false, opensIn: "obsidian" }, // stage 4.7
];

// Every book file ending: the files that can be on the Shelf (Import, the type filter, Reading log
// renames, coming back from Not in this vault).
export const BOOK_ENDINGS: readonly string[] = BOOK_TYPES.map((type) => type.ending);
// The endings Plain view opens (registerExtensions, the view used last): never "pdf".
export const PLAIN_ENDINGS: readonly string[] = BOOK_TYPES.filter((type) => type.opensIn === "plain").map((type) => type.ending);
// The endings Obsidian's own view opens (stage 4.7: PDF).
export const OBSIDIAN_ENDINGS: readonly string[] = BOOK_TYPES.filter((type) => type.opensIn === "obsidian").map((type) => type.ending);
// The endings that have a Cover to make.
export const COVER_ENDINGS: readonly string[] = BOOK_TYPES.filter((type) => type.hasCover).map((type) => type.ending);
// The endings the Reader can show.
export const READER_ENDINGS: readonly string[] = BOOK_TYPES.filter((type) => type.inReader).map((type) => type.ending);
// Their names on screen, in order: ["EPUB", "CBZ", ".txt", "PDF"].
export const BOOK_TYPE_NAMES: readonly string[] = BOOK_TYPES.map((type) => type.name);

// "epub" → "EPUB". An ending that isn't a book type → itself.
export function bookTypeName(ending: string): string {
	return BOOK_TYPES.find((type) => type.ending === ending)?.name ?? ending;
}
