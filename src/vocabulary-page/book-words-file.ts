// Reading a Text's Words for the Vocabulary page's Book and Chapter filters (stage 5 step 5, spec §4.3).
// The rules are in book-words.ts; this file reads the real files:
//
//   EPUB, .txt        the book, read as the Reader does (reader/read-book.ts), Chapter by Chapter
//   a note            the note's blocks, as in the Reader
//   a comic (CBZ)     its Comic text file: only the pages already read. The CBZ says how many there are
//   no file here      a comic: its Comic text file; else only the Words with a saved Sentence from it
//                     (a book Not in this vault, or a note you deleted)
//
// Reading a long book takes a moment, so what was read is KEPT while the page's tab is open, and read
// again only if the file changed (its size or its change time). now() gives the Words at once, or null:
// then read() first. A comic's Comic text file is small, and it grows while you read, so it's read each time.

import type { TFile } from "obsidian";
import type ObReaderPlugin from "../main";
import type { LanguageRecord } from "../language-records";
import { openCbz } from "../books/cbz-loader";
import { problemOf } from "../books/foliate";
import { readTextBlocks } from "../books/text-blocks";
import { type SavedPage, bubbleBlocks, pageOf } from "../comics/comic-text";
import { READER_BOOK_EXTENSIONS } from "../records/last-view";
import { readBook, wordsOf } from "../reader/read-book";
import { fileType } from "../shelf/shelf-list";
import { textName } from "../words/sentence-list";
import type { VocabularyEntry } from "../words/vocabulary";
import { type ChapterLine, chapterLines, hasChapterMenu, wordsOfTexts, wordsSavedFrom } from "./book-words";
import { TEXTS } from "../texts";

// What the page needs to know about the chosen Text.
export interface TextWords {
	chapters: ChapterLine[]; // the Chapter menu's lines; []: no Chapter menu
	words: (chapter: ChapterLine | null) => Set<string>; // a Chapter's Words, or (null) the whole Text's
	note: string; // for the grey line: "12 of 68 pages read"; "" = nothing to say
	problem: string | null; // it couldn't be read
}

// What is kept of a file: a book's or a note's Words, or a comic's page names.
type Kept = { kind: "text"; texts: string[][]; chapters: ChapterLine[]; problem: string | null } | { kind: "comic"; pages: string[] };

export class BookWordsFiles {
	private readonly kept = new Map<string, { stamp: string; kept: Kept }>();

	constructor(private readonly plugin: ObReaderPlugin) {}

	// The Text's Words now, or null: its file must be read first (read()).
	now(path: string, language: LanguageRecord, entries: readonly VocabularyEntry[]): TextWords | null {
		const file = this.plugin.app.vault.getFileByPath(path);
		if (file === null) return this.withoutFile(path, language, entries);
		const known = this.kept.get(path);
		if (known === undefined || known.stamp !== stampOf(file, language)) return null;
		const { kept } = known;
		if (kept.kind === "text") {
			const { texts, chapters, problem } = kept;
			return { chapters, words: (chapter) => wordsOfTexts(texts, chapter?.texts ?? null), note: "", problem };
		}
		const saved = this.plugin.comicTexts.load(file.path, file.basename);
		const read = kept.pages.map((name) => pageOf(saved, name)).filter((page) => page !== null);
		return this.comicWords(read, language, TEXTS.vocabularyPagesRead(read.length, kept.pages.length));
	}

	// Read the file and keep its Words. Never throws: a problem is kept too.
	async read(path: string, language: LanguageRecord): Promise<void> {
		const file = this.plugin.app.vault.getFileByPath(path);
		if (file === null) return;
		const stamp = stampOf(file, language); // before reading: a change meanwhile means reading it again
		let kept: Kept;
		try {
			await this.plugin.dictionaryReady(language); // for multi-word Words
			kept = await this.readFile(file, language);
		} catch (error) {
			console.warn("Ob Reader couldn't read a Text for the Vocabulary page", error);
			kept = { kind: "text", texts: [], chapters: [], problem: TEXTS.bookOpenFailed(problemOf(error)) };
		}
		this.kept.set(path, { stamp, kept });
	}

	private async readFile(file: TFile, language: LanguageRecord): Promise<Kept> {
		if (file.extension === "cbz") {
			const comic = await openCbz(this.plugin.app, file);
			comic.close(); // only its pages' names are needed
			return { kind: "comic", pages: comic.pages };
		}
		if (READER_BOOK_EXTENSIONS.includes(file.extension)) {
			const { book, words, problem, notText } = await readBook(this.plugin, file, language);
			const lines = book ? chapterLines(book) : [];
			return {
				kind: "text",
				texts: words,
				chapters: hasChapterMenu(lines, words.length) ? lines : [],
				problem: notText ? TEXTS.txtNotUtf8 : problem,
			};
		}
		// A note: the Reader reads it the same way (views/reader-view.ts loadText).
		const blocks = readTextBlocks(await this.plugin.app.vault.cachedRead(file), file.extension);
		return { kind: "text", texts: [blocks.flatMap((block) => wordsOf(this.plugin, language, block.text))], chapters: [], problem: null };
	}

	private withoutFile(path: string, language: LanguageRecord, entries: readonly VocabularyEntry[]): TextWords {
		if (fileType(path) === "cbz" && this.plugin.comicTexts.books().has(path)) {
			const pages = Object.values(this.plugin.comicTexts.load(path, textName(path)).pages);
			if (pages.length > 0) return this.comicWords(pages, language, TEXTS.vocabularyPagesRead(pages.length, null));
		}
		return { chapters: [], words: () => wordsSavedFrom(entries, path), note: TEXTS.vocabularyOnlySaved, problem: null };
	}

	private comicWords(pages: readonly SavedPage[], language: LanguageRecord, note: string): TextWords {
		const words = new Set(pages.flatMap((page) => bubbleBlocks(page).flatMap((block) => wordsOf(this.plugin, language, block.text))));
		return { chapters: [], words: () => words, note, problem: null };
	}
}

function stampOf(file: TFile, language: LanguageRecord): string {
	return [file.stat.size, file.stat.mtime, language.code].join(" ");
}
