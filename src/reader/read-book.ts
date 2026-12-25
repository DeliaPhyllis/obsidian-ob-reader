// Reading a whole book (EPUB or .txt) and cutting it into Words, as the Reader needs it (stage 3, spec
// §2). Until stage 5 step 5 this was inside views/reader-view.ts (loadBook). Now two places use it, so
// both have the same Chapters and the same Words:
// - the Reader, when it opens a book;
// - the Vocabulary page's Book and Chapter menus (vocabulary-page/book-words-file.ts).
// It only reads: no book file is ever changed, and nothing is drawn here.

import type { TFile } from "obsidian";
import type ObReaderPlugin from "../main";
import type { LanguageRecord } from "../language-records";
import { problemOf } from "../books/foliate";
import { makeTxtBook } from "../books/txt-book";
import { type Token, tokenize } from "../words/tokenizer";
import { textWordLists } from "./chapters-done";
import { type ReaderBookShown, readEpubBook, txtReaderBook } from "./reader-book";
import { TEXTS } from "../texts";

export interface ReadBook {
	book: ReaderBookShown | null; // null: it couldn't be read ("problem" or "notText" says why)
	words: string[][]; // each Text's different Words (stage 3.5, spec §11)
	problem: string | null; // "Ob Reader couldn't open this book: …"
	notText: boolean; // a .txt that isn't saved in an encoding Ob Reader can read (2a spec §7.1)
}

// One text cut into Words, with this language's Dictionary and Word rules (stage 11 step 2, spec §5).
export function tokensOf(plugin: ObReaderPlugin, language: LanguageRecord, text: string): Token[] {
	return tokenize(text, plugin.hasWordIn(language), language.wordRules);
}

// A text's Words only, repeats too, in their order.
export function wordsOf(plugin: ObReaderPlugin, language: LanguageRecord, text: string): string[] {
	return tokensOf(plugin, language, text).flatMap((token) => token.word ?? []);
}

// Never throws: a book that can't be read comes back with its "problem".
export async function readBook(plugin: ObReaderPlugin, file: TFile, language: LanguageRecord): Promise<ReadBook> {
	// Each block's Words are kept while they're counted, for ✓ in ☰ (stage 3.5, spec §11: cutting
	// the whole book into Words again each time ☰ opens is too slow on a long book).
	const blockWords = new Map<string, string[]>();
	const countWords = (text: string) => {
		const words = wordsOf(plugin, language, text);
		blockWords.set(text, words);
		return words.length;
	};
	const done = (book: ReaderBookShown): ReadBook => {
		const words = textWordLists(book.book.texts, (text) => blockWords.get(text) ?? []);
		return { book, words, problem: null, notText: false };
	};
	try {
		// The Words are counted with the Dictionary (multi-word Words): wait until it's read.
		await plugin.dictionaryReady(language);
		if (file.extension !== "txt") {
			return done(await readEpubBook(await plugin.app.vault.readBinary(file), file.name, file.basename, countWords));
		}
		const read = await plugin.readTxt(file);
		if (!("text" in read)) return { book: null, words: [], problem: null, notText: true };
		// The .txt's headings are found by its language's list (stage 11 step 2; before, English's).
		const txt = makeTxtBook(read.text, { title: file.basename, language: language.code, partLabel: TEXTS.txtPart });
		return done(txtReaderBook(txt, countWords));
	} catch (error) {
		console.warn("Ob Reader couldn't read the book for the Reader", error);
		return { book: null, words: [], problem: TEXTS.bookOpenFailed(problemOf(error)), notText: false };
	}
}
