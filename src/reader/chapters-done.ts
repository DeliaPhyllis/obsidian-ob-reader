// ✓ in the Reader's ☰ (stage 3.5, spec §11): which Contents lines get a ✓.
//
// The human's rule: a Chapter gets ✓ when it has 0 New Words AND it's before the Reader Bookmark.
// The last Chapter can't be "before" anything, so it gets ✓ when it has 0 New Words and the
// Bookmark's atEnd is set (you're on the book's very last Page).
//
// Nothing is saved: the ✓ is worked out (派生值) each time ☰ opens, from the Vocabulary and the
// Bookmark. Going back to an earlier Chapter moves the Bookmark back, so later ✓ hide again.
//
// The speed (measured on Narnia, 322,578 Words, step 5): cutting the whole book into Words again
// takes 0.2–0.5 s, too slow for each ☰; asking the Statuses of Words already kept takes 10–20 ms.
// So each Text's different Words are kept once, when the book opens (textWordLists), and only the
// Statuses are asked each time ☰ opens (hasNewWord). A Status change needs nothing more.
//
// No Obsidian here (pure functions): tests/chapters-done.test.ts checks them in plain Node.

import type { ContentsItem } from "../books/foliate.ts";
import type { BookChapter } from "./book-chapters.ts";
import type { Status } from "../words/statuses.ts";

// Each Text's different Words, once each. "wordsOf": a block's Words (kept when the book opened).
export function textWordLists(texts: { blocks: { text: string }[] }[], wordsOf: (blockText: string) => readonly string[]): string[][] {
	return texts.map((text) => {
		const words = new Set<string>();
		for (const block of text.blocks) for (const word of wordsOf(block.text)) words.add(word);
		return [...words];
	});
}

// Does this Text still have a New Word? The Count bar's rule: a Word not in your Vocabulary is New;
// every other Status (Ignored too) is not.
export function hasNewWord(words: readonly string[], statusOf: (word: string) => Status): boolean {
	return words.some((word) => statusOf(word) === "new");
}

// Which Texts are done: no New Word, and before the Bookmark's Text ("bookmarkText"), or every Text
// when the Bookmark is on the book's last Page ("atEnd").
export function doneTexts(hasNew: readonly boolean[], bookmarkText: number, atEnd: boolean): boolean[] {
	return hasNew.map((isNew, text) => !isNew && (atEnd || text < bookmarkText));
}

// Stage 4 (spec §9): which comic pages get ✓ in ☰. The same rule as for Chapters: 0 New Words and
// before the Bookmark's page (or every page when the Bookmark is on the last page). "pageWords" is
// each page's different Words, or null for a page not read yet: it never gets ✓ (☰ never reads).
export function donePages(
	pageWords: readonly (readonly string[] | null)[],
	statusOf: (word: string) => Status,
	bookmarkPage: number,
	atEnd: boolean,
): boolean[] {
	const hasNew = pageWords.map((words) => words === null || hasNewWord(words, statusOf));
	return doneTexts(hasNew, bookmarkPage, atEnd);
}

// What the ☰ panel is made of (ReaderBookShown in reader-book.ts has these).
export interface ContentsShape {
	book: { chapters: BookChapter[]; hasContents: boolean };
	contents: ContentsItem[];
	lineItems: ContentsItem[]; // each Contents line's ☰ entry
	partItems: Map<number, ContentsItem>; // a Part's Text → its "part 2" entry
	opens: Map<ContentsItem, number>; // a ☰ line → the Text a click opens
}

// The ☰ lines that get ✓, from the done Texts:
// - a Chapter's line (each line of a joined Chapter): when all its Texts (Parts) are done;
// - a pushed-in "part n" line: when its own Part is done;
// - a book with no Contents ("Part 1, Part 2"): each Part's line, when it's done;
// - a line with no Chapter of its own (a heading, href null): when every line under it that has a
//   Chapter or a Part gets ✓ (and there is at least one).
export function doneItems(shown: ContentsShape, done: readonly boolean[]): Set<ContentsItem> {
	const verdict = new Map<ContentsItem, boolean>();
	const isDone = (text: number) => done[text] === true;
	if (!shown.book.hasContents) {
		for (const [item, text] of shown.opens) verdict.set(item, isDone(text));
	} else {
		for (const chapter of shown.book.chapters) {
			const chapterDone = chapter.texts.length > 0 && chapter.texts.every(isDone);
			for (const line of chapter.lines) {
				const item = shown.lineItems[line];
				if (item) verdict.set(item, chapterDone);
			}
		}
		for (const [text, item] of shown.partItems) verdict.set(item, isDone(text));
	}

	const result = new Set<ContentsItem>();
	// An item's ✓ (true / false), or null for a heading with nothing under it to go by.
	const walk = (item: ContentsItem): boolean | null => {
		const under = item.children.map(walk).filter((value): value is boolean => value !== null);
		const own = verdict.get(item) ?? (under.length > 0 ? under.every(Boolean) : null);
		if (own === true) result.add(item);
		return own;
	};
	shown.contents.forEach(walk);
	return result;
}
