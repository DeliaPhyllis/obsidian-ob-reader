# Folder map (文件夹地图) of `src/`

Where each kind of file lives. When you add a new `.ts` file, put it in the folder
that fits it best. If none fits, it can stay in `src/` or get a new folder.

| Folder | What's in it | Files |
|---|---|---|
| `src/` (top) | The start of the plugin, and small things every part uses | `main.ts` (Obsidian starts here), `settings.ts`, `texts.ts` (the one door to every button and message text: `TEXTS` points at the chosen text set; the Interface language rule), `icons.ts`, `languages.ts`, `language-records.ts` (the Language records: what belongs to English, the language you learn; and the Meaning language record: what belongs to Chinese, the language Meanings are in), `csv.ts`, `dates.ts` |
| `texts/` | The text sets: every text Ob Reader shows, one file per interface language (stage 3.5) | `en.ts` (English; its type `Texts` is the shape every set must have), `zh.ts` (简体中文). The code imports `TEXTS` from `src/texts.ts`, never these files |
| `views/` | What you see: the pages and tabs, and the small parts drawn on them | `reader-view.ts` (the Reader; a comic page since stage 4), `comic-side.ts` (a comic page's picture side: the drag line, zoom, the Bubble outline), `comic-layout.ts` (its sums: the side's width, where the picture and an outline show), `plain-view.ts` (Plain view), `word-card-view.ts` (the Word card), `plain-panels.ts`, `progress-line.ts`, `count-bar.ts`, `shelf-view.ts` (the Shelf page), `book-card.ts`, `card-menu.ts` (a card's right-click menu), `tooltips.ts`, `last-view-patch.ts` (the patch that opens a book in the view used last) |
| `modals/` | Boxes that pop up in the middle of the screen and ask something | `language-modal.ts`, `reader-language-modal.ts`, `safety-stop-modal.ts`, `import-modal.ts` (the Import box), `remove-modal.ts` (the Remove box) |
| `books/` | Opening book files (.epub, .cbz, .txt) and cutting them into pages and pieces | `foliate.ts` (the only file that talks to foliate-js), `cbz-loader.ts`, `comic-pages.ts`, `covers.ts` (making a Shelf cover), `txt-book.ts`, `txt-headings.ts`, `text-decode.ts`, `book-css.ts`, `text-blocks.ts`, `pages.ts`, `plain-moving.ts`, `book-blocks.ts` (a book page's pieces → the Reader's text blocks), `book-chapters.ts` (a book's Chapters and Parts in the Reader), `reader-book.ts` (a book made ready for the Reader), `chapters-done.ts` (which lines get ✓ in the Reader's ☰), `reader-moving.ts` (where ← → and the keys go in the Reader) |
| `words/` | Words: the Vocabulary, Statuses, the Dictionary, and what the Word card shows | `vocabulary.ts`, `vocabulary-file.ts`, `statuses.ts`, `tokenizer.ts`, `sentences.ts`, `sentence-list.ts`, `word-forms.ts`, `meanings.ts`, `dictionary.ts`, `dictionary-file.ts` (reads, renames and downloads the Dictionary file), `dictionary-download.ts` (the Download button's rules: address, old name, state line), `finish-page.ts`, `undo.ts` |
| `records/` | What Ob Reader saves about your reading: the Reading log, File records, backups | `reading-log.ts`, `reading-log-file.ts`, `reading-session.ts`, `plain-reading.ts`, `file-records.ts`, `file-records-file.ts`, `shelf.ts`, `shelf-numbers.ts`, `shelf-list.ts` (the Shelf's search, filters, sort, card size), `covers.ts`, `covers-file.ts` (the hidden `.covers/` folder), `import-names.ts` (the name a copied-in book gets), `last-view.ts` (which view a book opens in), `reader-bookmark.ts` (the Reader's Bookmark in a book), `book-types.ts` (the one list of book file types: EPUB, CBZ, .txt), `backups.ts`, `merge.ts`, `safety-stop.ts` |
| `comics/` | Comic text (stage 4): reading a comic page's Bubbles with an engine, and the Comic text files that keep them | `engines.ts` (the engines, Gemini and Ollama, one row each; the Comics in the Reader settings), `page-reading.ts` (the prompt, the request for one page, the answer check), `page-request.ts` (sends a page's picture; the Test button's picture), `comic-text.ts` (the Comic text file's rules), `comic-text-file.ts` (reads and writes `_Ob Reader/Comic text/`), `comic-reading.ts` (read one page and save it; the Reader reads from the comic it has open) |
| `tools/` | Extra tools that send your words somewhere else | `anki-export.ts`, `anki-export-file.ts`, `ask-ai.ts`, `ask-ai-request.ts`, `ask-ai-memory.ts` (kept ✨ answers, asking by itself, the 0.5 s wait) |
| `vendor/` | Other people's code, copied in. We don't change its style | `foliate-js/` (see its `FOLIATE-CHANGES.md`) |

## Two patterns in the names

- **`xxx.ts` and `xxx-file.ts`**: `xxx.ts` holds the rules, with no Obsidian, so it can be
  tested (`tests/xxx.test.ts`). `xxx-file.ts` reads and writes the real file in the vault.
  Both go in the same folder.
- **`xxx-view.ts`** and **`xxx-modal.ts`**: something you see. They go in `views/` and
  `modals/`.
