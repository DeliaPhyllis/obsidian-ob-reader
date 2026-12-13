// The Page text files on disk: _Ob Reader/Page text/<PDF's name>.json (stage 4.7 spec §7.3).
// page-text.ts has the rules; the finding, reading and safe writing is records/book-json-files.ts,
// the same as the Comic text files: a .tmp copy first, an unreadable file set aside (never written
// over), found by the "book" path inside, so it follows renames inside Obsidian and stage 4.6's
// coming back (main.ts followRename). The file stays when the PDF is removed from the Shelf.

import { VOCABULARY_FOLDER } from "../words/vocabulary-file";
import { type PageText, newPageText, pageTextJson, readPageText, withBookPath } from "./page-text";
import { BookJsonFiles } from "../records/book-json-files";
import { TEXTS } from "../texts";
import type ObReaderPlugin from "../main";

export const PAGE_TEXT_FOLDER = `${VOCABULARY_FOLDER}/Page text`;

// load(pdfPath, pdfBaseName), save(pdfBaseName, text), renamed(oldPath, newPath).
export class PageTextFiles extends BookJsonFiles<PageText> {
	constructor(plugin: ObReaderPlugin) {
		super(plugin, {
			folder: PAGE_TEXT_FOLDER,
			what: "Page text",
			read: readPageText,
			json: pageTextJson,
			bookOf: (text) => text.book,
			withBook: withBookPath,
			fresh: newPageText,
			unreadable: (name, aside) => TEXTS.pageTextUnreadable(name, aside),
		});
	}
}
