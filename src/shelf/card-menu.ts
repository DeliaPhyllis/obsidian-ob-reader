// The card's menu (右键菜单, stage 2b, spec §8): right-click a Book card on the Shelf.
//
//   ┌────────────────────────────┐
//   │ Book details…              │  ← stage 4.8: the Book details window (book-details-modal.ts)
//   │ Open in new tab            │
//   │ Open in Plain view       ✓ │  ← stage 3: both views, ✓ on the view used last;
//   │ Open in the Reader 🎓      │    EPUB, .txt and (stage 4) CBZ
//   │ Change language…           │
//   │ New book note…             │  ← stage 4.8: the floating box for a Book note, over the Shelf
//   │ Audio…                     │  ← stage 4.5: the book's sound files (the Audio… box); not PDF
//   │ Move to group…             │  ← stage 4.8 step 6: every card, grey ones too (group-modal.ts)
//   ├────────────────────────────┤
//   │ READING STATE              │  ← grey label
//   │ ✓ Reading                  │
//   │   Finished                 │
//   │   Abandoned                │
//   ├────────────────────────────┤
//   │ Remove from Shelf          │  ← red
//   └────────────────────────────┘
//
// Ob Reader's own Menu, with only its own lines (it isn't Obsidian's file menu). It's built in
// sections (分组): Obsidian draws a line between two sections. The section names are ones Obsidian's
// own file menu uses, so they come in this order: "open", then "action", then "danger" last.
//
// Stage 4.6 (spec §3.2): a grey card (a book Not in this vault) has "Where is it?…" (step 3),
// "Find the file…" (step 2), the READING STATE group and Remove: the other lines need the file.
//
// Stage 4.7 (spec §3): a PDF has Open in new tab (Obsidian's own PDF view), Change language…,
// READING STATE and Remove: no view lines (it isn't in the Reader) and no Audio…. Stage 4.8: and
// New book note….
//
// The READING STATE lines show the ✓ on the current state; choosing one saves it (spec §10.2), and
// the Shelf is drawn again at once ("redraw"), so the card shows its flag or pale cover.

import { type App, Menu, Notice, TFile } from "obsidian";
import type ObReaderPlugin from "../main";
import type { ShelfBook } from "./book-card";
import { readingState, shelfTime, stateFromBookmarks } from "./shelf";
import { SHELF_BOOKS_FOLDER } from "../records/file-records-file";
import { askRemove } from "./remove-modal";
import { findTheFile, openWhereIsIt } from "./away-modal";
import { openAudioModal } from "../audio/audio-modal";
import { shelfOpenState } from "../pdf/pdf-open";
import { OBSIDIAN_ENDINGS, READER_ENDINGS } from "../books/book-types";
import { startBookNote } from "../notes/note-file";
import { openBookDetails } from "./book-details-modal";
import { openMoveToGroup } from "./group-modal";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";

// "shelfEl": the Shelf tab, where a Book note's box floats (stage 4.8 spec §4.4).
export function showCardMenu(plugin: ObReaderPlugin, book: ShelfBook, event: MouseEvent, shelfEl: HTMLElement, redraw: () => void): void {
	const menu = new Menu();
	// Obsidian's own menu, not the computer's: only it can draw the grey label and the red line.
	menu.setUseNativeMenu(false);
	if (book.file !== null) addOpenLines(plugin, menu, book.file, shelfEl);
	else addFindLine(plugin, menu, book);
	// Stage 4.8 step 6: Groups (WeChat Read's folders), on every card.
	menu.addItem((item) =>
		item
			.setSection("open")
			.setTitle(TEXTS.moveToGroup)
			.setIcon(ICONS.moveToGroup)
			.onClick(() => openMoveToGroup(plugin, book.path)),
	);
	addStateAndRemove(plugin, menu, book, redraw);
	menu.showAtMouseEvent(event);
}

// The "open" section: lines that need the book's file.
function addOpenLines(plugin: ObReaderPlugin, menu: Menu, file: TFile, shelfEl: HTMLElement): void {
	const { app } = plugin;
	// Stage 4.8 (spec §8.1): Book details… at the top. Not on a grey card (it needs the file).
	menu.addItem((item) =>
		item
			.setSection("open")
			.setTitle(TEXTS.bookDetails)
			.setIcon(ICONS.bookDetails)
			.onClick(() => openBookDetails(plugin, file, shelfEl)),
	);
	menu.addItem((item) =>
		item
			.setSection("open")
			.setTitle(TEXTS.openInNewTab)
			.setIcon(ICONS.newTab)
			.onClick(() => void app.workspace.getLeaf("tab").openFile(file, shelfOpenState(plugin, file))), // a PDF: at your page
	);
	// Stage 3 (spec §11.2, the human's change in build step 1): both views, each opening the book in a
	// new tab, with ✓ on the view used last (the one a click on the card opens). The one you pick
	// becomes the view used last. Only for the kinds the Reader can show (stage 3.5: from the one list
	// of book file types: comics too since stage 4).
	if (READER_ENDINGS.includes(file.extension)) {
		const last = plugin.fileRecords.viewToOpen(file.path);
		menu.addItem((item) =>
			item
				.setSection("open")
				.setTitle(TEXTS.openInPlainView)
				.setIcon(ICONS.plainView)
				.setChecked(last === "plain")
				.onClick(() => void plugin.openInPlainView(file, null)),
		);
		// What 🎓 does (2a spec §10): the language first if never asked; English → the Reader in a
		// new tab; another language → the "not supported" box.
		menu.addItem((item) =>
			item
				.setSection("open")
				.setTitle(TEXTS.openInTheReader)
				.setIcon(ICONS.reader)
				.setChecked(last === "reader")
				.onClick(() => void plugin.openTextInReader(file, null)),
		);
	}
	menu.addItem((item) =>
		item
			.setSection("open")
			.setTitle(TEXTS.changeLanguage)
			.setIcon(ICONS.language)
			.onClick(() => void plugin.changeLanguage(file)),
	);
	// Stage 4.8 (spec §4.4): a Book note, every Shelf book with its file (PDF too). The box floats
	// over the Shelf: there's no book tab.
	menu.addItem((item) =>
		item
			.setSection("open")
			.setTitle(TEXTS.newBookNote)
			.setIcon(ICONS.bookNote)
			.onClick(() => void startBookNote(plugin, shelfEl, file)),
	);
	// Stage 4.5 (spec §3): the book's Audio, its sound files in order (the Audio… box). Stage 4.7
	// (spec §3): not on a PDF: the Player bar lives in Plain view and the Reader, never in Obsidian's
	// own PDF view, so its Audio would have nowhere to play.
	if (OBSIDIAN_ENDINGS.includes(file.extension)) return;
	menu.addItem((item) =>
		item
			.setSection("open")
			.setTitle(TEXTS.audio)
			.setIcon(ICONS.audio)
			.onClick(() => openAudioModal(plugin, file)),
	);
}

// Stage 4.6 (spec §3.2, §5, §6): a grey card's "open" section: "Where is it?…" (step 3) and
// "Find the file…" (step 2).
function addFindLine(plugin: ObReaderPlugin, menu: Menu, book: ShelfBook): void {
	menu.addItem((item) =>
		item
			.setSection("open")
			.setTitle(TEXTS.whereIsIt)
			.setIcon(ICONS.whereIsIt)
			.onClick(() => openWhereIsIt(plugin, book.title, book.path)),
	);
	menu.addItem((item) =>
		item
			.setSection("open")
			.setTitle(TEXTS.findTheFile)
			.setIcon(ICONS.findFile)
			.onClick(() => findTheFile(plugin, book.title, book.path)),
	);
}

// The READING STATE group and Remove: on every card, grey ones too.
function addStateAndRemove(plugin: ObReaderPlugin, menu: Menu, book: ShelfBook, redraw: () => void): void {

	// The READING STATE group (spec §10.2): "Not started" or "Reading" (whichever the Bookmarks give),
	// Finished, Abandoned, with ✓ on the current one.
	menu.addItem((item) => item.setSection("action").setTitle(TEXTS.readingStateLabel).setIsLabel(true));
	const current = readingState(book.record);
	for (const state of [stateFromBookmarks(book.record), "finished", "abandoned"] as const) {
		menu.addItem((item) =>
			item
				.setSection("action")
				.setTitle(TEXTS.readingStates[state])
				.setChecked(state === current)
				.onClick(() => {
					plugin.fileRecords.setReadingState(book.path, state, shelfTime(new Date()));
					redraw();
				}),
		);
	}

	menu.addItem((item) =>
		item
			.setSection("danger")
			.setTitle(TEXTS.removeFromShelf)
			.setIcon(ICONS.removeFromShelf)
			.setWarning(true)
			.onClick(() => void removeBook(plugin, book)),
	);
}

// "Remove from Shelf" (spec §9): ask first; then only the shelf group goes, and the file goes to
// the trash only if you ticked it (a copied-in book). The card goes by itself (shelfChanged).
// Stage 4.6: a grey card has no file: no trash line, and its record counts 30 days from today.
async function removeBook(plugin: ObReaderPlugin, book: ShelfBook): Promise<void> {
	const { app } = plugin;
	const { file, record } = book;
	const state = readingState(record);
	const markTime = state === "finished" ? record.shelf?.finished : state === "abandoned" ? record.shelf?.abandoned : undefined;
	const answer = await askRemove(app, {
		title: book.title,
		fileName: file?.name ?? "",
		mark: markTime === undefined ? null : { state: TEXTS.readingStates[state], day: TEXTS.fullDay(markTime.slice(0, 10)) },
		copiedIn: file !== null && file.path.startsWith(SHELF_BOOKS_FOLDER + "/"),
		away: file === null,
	});
	if (answer === null) return;
	plugin.fileRecords.removeFromShelf(book.path);
	new Notice(TEXTS.removed(book.title));
	if (answer.trash && file !== null) await moveToTrash(app, file);
}

// Your trash setting in Obsidian decides where it goes (the computer's trash or the vault's .trash).
// The original outside the vault is never touched: this is only the copy in _Ob Reader/Books/.
async function moveToTrash(app: App, file: TFile): Promise<void> {
	try {
		await app.fileManager.trashFile(file);
	} catch (error) {
		new Notice(TEXTS.couldntTrash(file.name, error instanceof Error ? error.message : String(error)));
		console.error(error);
	}
}
