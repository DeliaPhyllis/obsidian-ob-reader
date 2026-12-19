// Words read for pages that are pictures or may be pictures (stage 11.5 spec §4): Shelf PDFs and
// comics in Plain view. Their rows get Words read where the words are really there (counted), and
// Words estimated where Ob Reader has to guess (估算词数, the GLOSSARY's "Estimated words").
//
// For each page passed in a session, the first that works:
//   1. its words are known (a PDF page's text layer or Page text; a comic page in its Comic text
//      file) → counted → Words read;
//   2. otherwise → the book's average words per counted page → Words estimated.
// A PDF with no counted page at all uses 250 words per page (PDF_WORDS_PER_PAGE); a comic with no
// read page guesses nothing (spec §4.3: a comic page holds 0 to 150+ words).
//
// Guesses are never added to Words read. Every count uses Plain view's countWords (Intl.Segmenter),
// so the numbers match the other Plain view rows (spec §4.1).
//
// No Obsidian here: pdf/pdf-reading.ts and views/plain-view.ts hand over plain numbers and texts,
// so tests/estimate-words.test.ts can check every rule.

import { countWords } from "./plain-reading.ts";

// The guess for a PDF page when nothing of this PDF has been counted yet (spec §4.2).
export const PDF_WORDS_PER_PAGE = 250;

// A session's words: counted (Words read) and guessed (Words estimated). null = an empty cell.
export interface WordsCount {
	words: number | null;
	estimated: number | null;
}

// Gives the words of the pages a session passed (their keys in the session, see ReadingTracker).
export type PageWordsOf = (pageKeys: readonly string[]) => WordsCount;

// The session's words from its pages: each page's counted words, or null when it has none.
// "average": the words to guess for each page with none (null: guess nothing).
// Words read is empty when no page was counted; Words estimated is empty when nothing was guessed.
export function wordsForPages(pages: readonly (number | null)[], average: number | null): WordsCount {
	let words = 0;
	let counted = 0;
	let guessed = 0;
	for (const page of pages) {
		if (page === null) {
			guessed++;
		} else {
			words += page;
			counted++;
		}
	}
	return {
		words: counted > 0 ? words : null,
		estimated: guessed > 0 && average !== null ? Math.round(guessed * average) : null,
	};
}

// The average words per page of these counted pages, or null when there are none.
export function averageWords(counts: Iterable<number>): number | null {
	let total = 0;
	let pages = 0;
	for (const count of counts) {
		total += count;
		pages++;
	}
	return pages > 0 ? total / pages : null;
}

// --- PDFs ---

// A PDF page's text layer, as pdf.js gives it (getTextContent's items) → one text. Pieces are put
// together as they are (a Chinese line is often cut into many pieces with no space between them);
// "hasEOL" (a line end) becomes a line break, so the last word of a line isn't glued to the next.
export function textLayerText(items: readonly unknown[]): string {
	let text = "";
	for (const item of items) {
		const piece = item as { str?: unknown; hasEOL?: unknown } | null;
		if (typeof piece?.str === "string") text += piece.str;
		if (piece?.hasEOL === true) text += "\n";
	}
	return text;
}

// The pages of a PDF's Page text file → their words (page number → words). A page the engine
// found empty counts 0 (it was read; there is nothing on it).
export function pageTextWords(pages: Record<string, { paragraphs?: readonly string[] }>, language: string): Map<number, number> {
	const words = new Map<number, number>();
	for (const [key, page] of Object.entries(pages)) {
		const number = Number(key);
		if (Number.isInteger(number) && number >= 1) words.set(number, countWords((page.paragraphs ?? []).join("\n"), language));
	}
	return words;
}

// A Shelf PDF session's words (spec §4.2). "passed": the pages passed (numbers). "fromTab": the
// pages this tab has counted from the text layer (page → words), or null for a page with no text
// layer (a scanned page; or its text couldn't be read in time). A page not there isn't ready yet.
// "fromPageText": the pages in the PDF's Page text file (pageTextWords).
// A page with no text layer uses its Page text; else it's guessed from the average of every
// counted page (the tab's and the Page text file's), else 250.
export function pdfSessionWords(
	passed: readonly number[],
	fromTab: ReadonlyMap<number, number | null>,
	fromPageText: ReadonlyMap<number, number>,
): WordsCount {
	const known = new Map<number, number>(fromPageText);
	fromTab.forEach((words, page) => {
		if (words !== null) known.set(page, words);
	});
	const pages = passed.map((page) => {
		const layer = fromTab.get(page);
		if (layer !== undefined && layer !== null) return layer;
		if (layer === null) return fromPageText.get(page) ?? null;
		return null; // not ready yet: guessed
	});
	return wordsForPages(pages, averageWords(known.values()) ?? PDF_WORDS_PER_PAGE);
}

// --- Comics in Plain view ---

// A comic's Comic text pages → their words (picture name → words). An empty page counts 0.
export function comicTextWords(pages: Record<string, { bubbles?: readonly { text: string }[] }>, language: string): Map<string, number> {
	const words = new Map<string, number>();
	for (const [image, page] of Object.entries(pages)) {
		words.set(image, countWords((page.bubbles ?? []).map((bubble) => bubble.text).join("\n"), language));
	}
	return words;
}

// A comic session's words (spec §4.3). "passed": the pages passed, by their picture's name
// (null: a page number past the comic's end). "fromComicText": comicTextWords.
// A read page → counted; another page → the average of the read pages; none read → nothing.
export function comicSessionWords(passed: readonly (string | null)[], fromComicText: ReadonlyMap<string, number>): WordsCount {
	const pages = passed.map((image) => (image === null ? null : (fromComicText.get(image) ?? null)));
	return wordsForPages(pages, averageWords(fromComicText.values()));
}
