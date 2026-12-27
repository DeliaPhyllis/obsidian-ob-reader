// The Vocabulary page's Book and Chapter filters (stage 5 step 5, spec §4.3), with no Obsidian in it, so
// the tests can check them (tests/book-words.test.ts):
// - the Book menu's lines for one language: your Shelf books the Reader can open, then the other Texts
//   your saved Sentences come from;
// - the Chapter menu's lines: the Reader's ☰ lines, a Chapter's Parts together;
// - the lines of both menus as their box shows them, and which of them fit what you typed (release 1.14.1,
//   menu-box.ts);
// - which Words a Book or a Chapter gives.
// The rule (as in LingQ): a choice shows EVERY saved Word that appears in that text, wherever you saved
// it. Nothing new is recorded: book-words-file.ts reads the book.
// Which saved Sentence a row shows is wordRow's work (word-list.ts).

import { READER_ENDINGS } from "../books/book-types.ts";
import type { ContentsItem } from "../books/foliate.ts";
import type { ContentsShape } from "../reader/chapters-done.ts";
import { type ListBook, compareTitles, fileType, matchesSearch, searchWords } from "../shelf/shelf-list.ts";
import { textName } from "../words/sentence-list.ts";
import type { VocabularyEntry } from "../words/vocabulary.ts";

// --- The Book menu ---

export type BookLine = Pick<ListBook, "path" | "title">; // "title": its Shown name

export interface BookMenu {
	shelf: BookLine[];
	others: BookLine[]; // Texts not on the Shelf (or on it in another language): a note, a book
}

// One book with a Book card, white or grey.
export interface CardBook extends BookLine {
	language: string | undefined; // its language's code; undefined: not chosen yet, or not one the Reader reads
	away: boolean; // Not in this vault (a grey card)
}

export interface BookMenuFacts {
	language: string; // the chosen language's code
	entries: readonly VocabularyEntry[]; // its saved Words
	cards: readonly CardBook[];
	comicTexts: ReadonlySet<string>; // the comics that have a Comic text file, by path
	chosen: string; // the book chosen now ("" = All books): it stays in the menu, whatever happens to it
}

// A–Z by the Shown name, each part on its own. No PDFs: the Reader can't open them. A grey card is there
// only when it can give Words: from saved Sentences, or from a comic's Comic text file.
export function bookMenu({ language, entries, cards, comicTexts, chosen }: BookMenuFacts): BookMenu {
	const savedFrom = new Set(entries.flatMap((entry) => entry.sentences.map((saved) => saved.text)));
	const shelf = cards.filter(
		(card) =>
			card.language === language && canBeText(card.path) && (!card.away || savedFrom.has(card.path) || comicTexts.has(card.path)),
	);
	const inShelf = new Set(shelf.map((card) => card.path));
	const titles = new Map(cards.map((card) => [card.path, card.title]));
	if (chosen !== "") savedFrom.add(chosen);
	const others = [...savedFrom]
		.filter((path) => !inShelf.has(path) && canBeText(path))
		.map((path) => ({ path, title: titles.get(path) ?? textName(path) }));
	return { shelf: shelf.map(({ path, title }) => ({ path, title })).sort(compareTitles), others: others.sort(compareTitles) };
}

// Something the Reader can open: a note, or a book file it can show.
function canBeText(path: string): boolean {
	const type = fileType(path);
	return type === "md" || READER_ENDINGS.includes(type);
}

// --- The Chapter menu ---

export interface ChapterLine {
	label: string; // as in ☰
	depth: number; // 0 = a line of its own; 1 = pushed in under it…
	texts: number[]; // the Reader's Texts it stands for; []: a heading with nothing under it
}

// ☰'s lines, with the same names (spec §4.3). A line stands for the Chapter a click on it in ☰ opens, with
// all its Parts, so ☰'s "part 1, part 2" lines aren't here. A heading that opens nothing in ☰ stands for
// everything under it. A book with no Contents: its Parts, as ☰ lists them.
export function chapterLines(shown: ContentsShape): ChapterLine[] {
	const { book, contents, partItems, opens } = shown;
	const parts = new Set(book.hasContents ? partItems.values() : []);
	const lines: ChapterLine[] = [];
	const add = (item: ContentsItem, depth: number): number[] => {
		const line: ChapterLine = { label: item.label, depth, texts: [] };
		lines.push(line);
		const under = item.children.filter((child) => !parts.has(child)).flatMap((child) => add(child, depth + 1));
		const opened = opens.get(item);
		if (item.href === null || opened === undefined) line.texts = [...new Set(under)];
		else line.texts = book.hasContents ? (book.chapters.find((chapter) => chapter.texts.includes(opened))?.texts ?? [opened]) : [opened];
		return [...line.texts, ...under];
	};
	contents.forEach((item) => add(item, 0));
	return lines;
}

// Is there something to choose? Not when every line stands for the whole book (one Chapter, one Part).
export function hasChapterMenu(lines: readonly ChapterLine[], textCount: number): boolean {
	return lines.some((line) => line.texts.length > 0 && line.texts.length < textCount);
}

// --- The lines in the box (release 1.14.1, spec §2) ---

// One line of the Book or the Chapter menu.
export interface MenuLine {
	key: string; // a book's path, or a Chapter's number (two Chapters can have the same name); "" = All
	name: string;
	depth: number; // how far it's pushed in
	note: string; // small and grey at its right: "Other Texts"
	isHeading: boolean; // a heading with nothing under it: grey, and it can't be picked
}

const line = (key: string, name: string, more: Partial<MenuLine> = {}): MenuLine => ({ key, name, depth: 0, note: "", isHeading: false, ...more });

// "all": the words "All books". "otherTexts": the note of a Text that isn't on the Shelf.
export function bookMenuLines({ shelf, others }: BookMenu, all: string, otherTexts: string): MenuLine[] {
	return [
		line("", all),
		...shelf.map(({ path, title }) => line(path, title)),
		...others.map(({ path, title }) => line(path, title, { note: otherTexts })),
	];
}

export function chapterMenuLines(chapters: readonly ChapterLine[], all: string): MenuLine[] {
	return [
		line("", all),
		...chapters.map(({ label, depth, texts }, index) => line(String(index), label, { depth, isHeading: texts.length === 0 })),
	];
}

// Nothing typed: every line. Else those with every word you typed in their name, in any order (the Shelf's
// search), without "All books" and the headings.
export function linesThatFit(lines: readonly MenuLine[], typed: string): MenuLine[] {
	const words = searchWords(typed);
	if (words.length === 0) return [...lines];
	return lines.filter(({ key, name, isHeading }) => key !== "" && !isHeading && matchesSearch(words, [name]));
}

// --- The Words ---

// The different Words of some of a book's Texts ("texts": each Text's Words; "which": the chosen
// Chapter's Texts, null = the whole book).
export function wordsOfTexts(texts: readonly (readonly string[])[], which: readonly number[] | null): Set<string> {
	const chosen = which === null ? texts : which.map((index) => texts[index] ?? []);
	return new Set(chosen.flat());
}

// A book whose file isn't here: only the Words with a saved Sentence from it are known.
export function wordsSavedFrom(entries: readonly VocabularyEntry[], path: string): Set<string> {
	return new Set(entries.filter((entry) => entry.sentences.some((saved) => saved.text === path)).map((entry) => entry.word));
}

// The saved Words that appear in the chosen text ("words"; null = All books, every Word).
export function entriesIn(entries: readonly VocabularyEntry[], words: ReadonlySet<string> | null): VocabularyEntry[] {
	return words === null ? [...entries] : entries.filter((entry) => words.has(entry.word));
}
