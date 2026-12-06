// A book (EPUB or .txt) made ready for the Reader (stage 3, spec §2, §3, §7): its Texts, its title,
// and its ☰ Contents panel. It joins three parts:
// - foliate.ts reads an EPUB's sections as strings (txt-book.ts already has a .txt's sections);
// - book-blocks.ts turns an EPUB section's pieces into text blocks;
// - book-chapters.ts makes the Chapters and Parts (the pure rules).

import { type ContentsItem, readEpubForReader } from "./foliate";
import { blocksFromPieces } from "./book-blocks";
import { type BookLine, type ReaderBook, makeReaderBook } from "./book-chapters";
import { type TxtBook, firstWords, txtBookSource } from "./txt-book";
import { looksLikeFileName, ownTitle } from "../records/covers";
import { TEXTS } from "../texts";

export interface ReaderBookShown {
	title: string; // the book's title: the grey line over the big name (spec §5)
	book: ReaderBook;
	contents: ContentsItem[]; // ☰: the book's Contents lines, and "part 1, part 2" under a cut Chapter
	opens: Map<ContentsItem, number>; // a ☰ line → the Text a click opens
	lineItems: ContentsItem[]; // each Contents line's ☰ entry (marked while its Chapter is open)
	partItems: Map<number, ContentsItem>; // a Part's Text → its "part 2" entry
}

const PART_NAMES = { part: TEXTS.chapterPart, bookPart: TEXTS.bookPart };

// An EPUB → the book for the Reader. "fileTitle": the file name without ".epub" (the title when the
// book has no good title of its own: the Shelf's rule, 2b spec §4).
export async function readEpubBook(data: ArrayBuffer, fileName: string, fileTitle: string, countWords: (text: string) => number): Promise<ReaderBookShown> {
	const epub = await readEpubForReader(data, fileName);
	const own = ownTitle(epub.title);
	const title = own === null || looksLikeFileName(own) ? fileTitle : own;
	const lines: BookLine[] = epub.lines.map((line) => ({ name: line.item.label, section: line.section, fragment: line.fragment }));
	const sections = epub.sections.map(blocksFromPieces);
	const book = makeReaderBook({ title, sections, lines }, countWords, PART_NAMES);
	return withContents(title, book, epub.contents, epub.lines.map((line) => line.item));
}

// A .txt (its fake book, txt-book.ts) → the book for the Reader (spec §3.5).
export function txtReaderBook(txt: TxtBook, countWords: (text: string) => number): ReaderBookShown {
	const { source, labels } = txtBookSource(txt, TEXTS.bookPart);
	const book = makeReaderBook(source, countWords, PART_NAMES);
	const items: ContentsItem[] = labels.map((label, index) => ({ label, href: `line-${index}`, children: [] }));
	return withContents(txt.title, book, items, items);
}

// The ☰ panel (spec §7): every Contents line as the book has it, sub-lines pushed in; a cut Chapter
// gets its Parts as pushed-in lines under it ("part 1", "part 2"); a book with no Contents lists
// its Parts ("Part 1: " + its first words, as a .txt does in Plain view).
function withContents(title: string, book: ReaderBook, contents: ContentsItem[], lineItems: ContentsItem[]): ReaderBookShown {
	const opens = new Map<ContentsItem, number>();
	const partItems = new Map<number, ContentsItem>();
	if (!book.hasContents) {
		const parts = book.texts.map((text, index): ContentsItem => {
			const item: ContentsItem = { label: TEXTS.txtPart(index + 1, firstWords(text.blocks[0]?.text ?? "")), href: `part-${index}`, children: [] };
			opens.set(item, index);
			if (book.texts.length > 1) partItems.set(index, item);
			return item;
		});
		return { title, book, contents: parts, opens, lineItems: [], partItems };
	}
	lineItems.forEach((item, line) => {
		const chapter = book.chapters[book.lineChapter[line] ?? 0];
		opens.set(item, chapter?.texts[0] ?? 0);
	});
	for (const chapter of book.chapters) {
		const lastLine = chapter.lines[chapter.lines.length - 1];
		const under = lastLine === undefined ? undefined : lineItems[lastLine];
		if (chapter.texts.length < 2 || !under) continue;
		chapter.texts.forEach((text, part) => {
			const item: ContentsItem = { label: TEXTS.contentsPart(part + 1), href: `part-${text}`, children: [] };
			under.children.push(item);
			opens.set(item, text);
			partItems.set(text, item);
		});
	}
	return { title, book, contents, opens, lineItems, partItems };
}
