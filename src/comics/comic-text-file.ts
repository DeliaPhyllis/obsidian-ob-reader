// The Comic text files on disk: _Ob Reader/Comic text/<comic's name>.json (stage 4 spec §7).
// comic-text.ts has the rules; the finding, reading and safe writing is records/book-json-files.ts
// (stage 4.7: shared with the Page text files):
//
// - Written whole after each page is read, the safe way (a .tmp copy first).
// - A file Ob Reader can't read is never written over: it's renamed "… (unreadable).json", a
//   message says so, and a new file is started (spec §7).
// - Stage 4, step 7: a comic's file is found by the "comic" path inside it, not by its name. So a
//   renamed or moved comic keeps its file (renamed() changes the path inside), and a second comic
//   with the same name in another folder gets its own file, "… (2).json".

import { VOCABULARY_FOLDER } from "../words/vocabulary-file";
import { type ComicText, comicTextJson, newComicText, readComicText } from "./comic-text";
import { BookJsonFiles } from "../records/book-json-files";
import { TEXTS } from "../texts";
import type ObReaderPlugin from "../main";

export const COMIC_TEXT_FOLDER = `${VOCABULARY_FOLDER}/Comic text`;

// load(comicPath, comicBaseName), save(comicBaseName, text), renamed(oldPath, newPath).
export class ComicTextFiles extends BookJsonFiles<ComicText> {
	constructor(plugin: ObReaderPlugin) {
		super(plugin, {
			folder: COMIC_TEXT_FOLDER,
			what: "Comic text",
			read: readComicText,
			json: comicTextJson,
			bookOf: (text) => text.comic,
			withBook: (text, comic) => ({ ...text, comic }),
			fresh: newComicText,
			unreadable: (name, aside) => TEXTS.comicTextUnreadable(name, aside),
		});
	}
}
