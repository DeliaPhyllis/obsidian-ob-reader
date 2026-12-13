# Folder map (文件夹地图) of `src/`

Where each kind of file lives. When you add a new `.ts` file, put it in the folder
that fits it best, and add it to this map.

**The rule:** a file that belongs to **one feature** goes in that feature's folder
(`shelf/`, `reader/`, `comics/`, `audio/`), even when it is something you see (a view,
a panel, a box). Only files that **several parts share** go in the folders by kind
(`views/`, `modals/`, `records/`, `books/`, `words/`). A new feature with several files
gets its own folder. If no folder fits, a file can stay in `src/`.

## Feature folders

| Folder | What's in it | Files |
|---|---|---|
| `shelf/` | The Shelf (stage 2b): the page, its cards, importing and removing books, covers, its numbers; books Not in this vault (stage 4.6) | `shelf.ts` (which books are on the Shelf), `shelf-numbers.ts` (a Book card's numbers), `shelf-list.ts` (the Shelf's search, filters, sort, card size; stage 4.6: the Place filter, and the saved filters and sort read back), `shelf-view.ts` (the Shelf page), `book-card.ts`, `card-menu.ts` (a card's right-click menu), `import-modal.ts` (the Import box; stage 4.6: its one-pick mode for "Find the file…"), `import-names.ts` (the name a copied-in book gets), `remove-modal.ts` (the Remove box), `away.ts` (stage 4.6: which book Not in this vault a file that appears is, by name and size; the "Find the file…" rules), `away-modal.ts` (stage 4.6: the box a grey card opens, a book Not in this vault; "Find the file…" and its size question; the Where-is-it note box), `cover-picture.ts` (making a cover: the picture out of a book file, shrunk), `covers.ts` (the cover list's rules, `covers.json`), `covers-file.ts` (the hidden `.covers/` folder) |
| `reader/` | Books in the Reader (stage 3): a book cut into Chapters and Parts, moving, its Bookmark, Sync | `reader-book.ts` (a book made ready for the Reader), `book-blocks.ts` (a book page's pieces → the Reader's text blocks), `book-chapters.ts` (a book's Chapters and Parts in the Reader), `chapters-done.ts` (which lines get ✓ in the Reader's ☰), `reader-moving.ts` (where ← → and the keys go in the Reader), `reader-bookmark.ts` (the Reader's Bookmark in a book), `sync-place.ts` (where "Sync reading progress" puts Plain view), `sync-modal.ts` (the Sync box) |
| `comics/` | Comics in the Reader (stage 4): reading a page's Bubbles with an engine, the Comic text files, and the comic page's picture side | `engines.ts` (the engines, Gemini, Ollama and Other (stage 4.1), one row each, and `engineFacts`; the Comics in the Reader settings), `page-reading.ts` (the prompt, the request for one page, the answer check), `page-request.ts` (sends a page's picture; the Test button's picture), `comic-text.ts` (the Comic text file's rules), `comic-text-file.ts` (reads and writes `_Ob Reader/Comic text/`; finds a comic's file by the path inside it), `comic-reading.ts` (read one page and save it; the Reader reads from the comic it has open), `read-all-pages.ts` ("Read all pages of this comic": one page after another, with Stop; from the page on screen, or quietly when a comic opens), `read-when.ts` (stage 4.1: the "When a page is read" setting and what it does with an unread page), `comic-side.ts` (a comic page's picture side: the drag line, zoom, the Bubble outline), `comic-layout.ts` (its sums: the side's width, where the picture and an outline show), `bubble-editor.ts` (fixing a comic's Bubble in place: its text box and ↑ ↓), `read-again-modal.ts` (the "Read this page again" box for a comic page with fixed Bubbles) |
| `audio/` | A book's Audio (stage 4.5): the list, the Audio place, the player, its bar and Playlist, Listening time | `audio-list.ts` (the Audio list in a File record: sound file types, sorting by name, ↑ ↓, renames following), `audio-moving.ts` (the player's sums: where it starts, next file, back 5 s across a file, the end of the tape; data.json's `audio` group), `book-player.ts` (the one player, owned by the plugin, so 🎓 / ✕ don't stop it), `listening-session.ts` (Listening time: playing minutes for the Reading log's Audio rows; a 10-minute pause ends a session), `player-bar.ts` (🎧 and the Player bar of a tab, drawn from the one player), `playlist-panel.ts` (the Playlist that ♫ on the Player bar opens), `audio-modal.ts` (the Audio… box: a book's sound files, from the vault or your computer) |
| `pdf/` | PDFs on the Shelf (stage 4.7): Obsidian's own PDF tab, a PDF's pages through `loadPdfJs()` | `pdf-tab.ts` (the ONLY file that reads Obsidian's hidden PDF internals: the page number, the page count, page changes; clicks, wheel and keys in the tab), `pdf-pages.ts` (a PDF opened with `loadPdfJs()`: page count, a page drawn as a picture, `/Lang`, does a page have text), `pdf-open.ts` (a Shelf PDF opening: the language box over it the first time; `isShelfPdf`, the PDF's `/Lang`), `pdf-check.ts` (TEMPORARY, the developer command "PDF check"; removed in step 5) |

## Shared folders

| Folder | What's in it | Files |
|---|---|---|
| `src/` (top) | The start of the plugin, and small things every part uses | `main.ts` (Obsidian starts here), `settings.ts`, `texts.ts` (the one door to every button and message text: `TEXTS` points at the chosen text set; the Interface language rule), `icons.ts`, `languages.ts`, `language-records.ts` (the Language records: what belongs to English, the language you learn; and the Meaning language record: what belongs to Chinese, the language Meanings are in), `csv.ts`, `dates.ts` |
| `texts/` | The text sets: every text Ob Reader shows, one file per interface language (stage 3.5) | `en.ts` (English; its type `Texts` is the shape every set must have), `zh.ts` (简体中文). The code imports `TEXTS` from `src/texts.ts`, never these files |
| `views/` | The main views, and the small parts more than one of them draws | `reader-view.ts` (the Reader, for Texts, books and comic pages), `plain-view.ts` (Plain view), `word-card-view.ts` (the Word card), `plain-panels.ts`, `progress-line.ts`, `count-bar.ts`, `status-bar-room.ts` (room on a bottom row's right where Obsidian's floating status bar covers it), `tooltips.ts`, `last-view-patch.ts` (the patch that opens a book in the view used last) |
| `modals/` | General boxes that pop up in the middle of the screen and ask something | `language-modal.ts`, `reader-language-modal.ts`, `safety-stop-modal.ts` |
| `books/` | Opening book files (.epub, .cbz, .txt) and cutting them into pages and pieces, for Plain view and the Reader | `book-types.ts` (the one list of book file types: EPUB, CBZ, .txt, and PDF (stage 4.7, opened by Obsidian's own view)), `foliate.ts` (the only file that talks to foliate-js), `cbz-loader.ts`, `comic-pages.ts`, `txt-book.ts`, `txt-headings.ts`, `text-decode.ts`, `book-css.ts`, `text-blocks.ts`, `pages.ts`, `plain-moving.ts` |
| `words/` | Words: the Vocabulary, Statuses, the Dictionary, and what the Word card shows | `vocabulary.ts`, `vocabulary-file.ts`, `statuses.ts`, `tokenizer.ts`, `sentences.ts`, `sentence-list.ts`, `word-forms.ts`, `meanings.ts`, `dictionary.ts`, `dictionary-file.ts` (reads, renames and downloads the Dictionary file), `dictionary-download.ts` (the Download button's rules: address, old name, state line), `finish-page.ts`, `undo.ts` |
| `records/` | What Ob Reader saves about your reading: the Reading log, File records, backups | `reading-log.ts`, `reading-log-file.ts`, `reading-session.ts`, `plain-reading.ts`, `file-records.ts`, `file-records-file.ts`, `last-view.ts` (which view a book opens in), `backups.ts`, `merge.ts`, `safety-stop.ts` |
| `tools/` | Extra tools that send your words somewhere else | `anki-export.ts`, `anki-export-file.ts`, `ask-ai.ts`, `ask-ai-request.ts`, `ask-ai-memory.ts` (kept ✨ answers, asking by itself, the 0.5 s wait) |
| `vendor/` | Other people's code, copied in. We don't change its style | `foliate-js/` (see its `FOLIATE-CHANGES.md`) |

## Two patterns in the names

- **`xxx.ts` and `xxx-file.ts`**: `xxx.ts` holds the rules, with no Obsidian, so it can be
  tested (`tests/xxx.test.ts`). `xxx-file.ts` reads and writes the real file in the vault.
  Both go in the same folder.
- **`xxx-view.ts`** and **`xxx-modal.ts`**: something you see. A general one goes in
  `views/` or `modals/`; one that belongs to a single feature goes in that feature's folder.
