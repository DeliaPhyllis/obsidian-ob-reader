// Making an Excerpt note or a Book note in the vault (stage 4.8 spec §4, §5): the floating box
// (note-box.ts) opens, and its ✈ / ⤢ make the .md file here.
//
// - The folder: Obsidian's own "Default location for new notes" (Settings → Files and links), asked
//   with fileManager.getNewFileParent (official). "Same folder as current file": beside the book.
// - The name: "<Shown name> – <date and time>" (note-text.ts); a taken name gets " (2)". A note is never overwritten.
// - The links: fileManager.generateMarkdownLink (official), the shortest form Obsidian would write
//   from the note's own place.
// - ✈: a Notice "Excerpt note made: …" (click it to open the note); you stay in the book.
//   ⤢: the note opens in the right split, with the cursor at the end.

import { MarkdownView, Notice, type TFile, normalizePath } from "obsidian";
import type ObReaderPlugin from "../main";
import { shelfTime } from "../shelf/shelf";
import { openNoteBox } from "./note-box";
import { cutQuote, freeName, linkAlias, noteName, noteText } from "./note-text";
import { TEXTS } from "../texts";

const NOTICE_MS = 8000;

// An Excerpt note's words and their place (from Plain view now; from PDFs in step 3).
export interface Excerpt {
	text: string; // the selected words
	place: string; // ResourcePlace: the Chapter, "Page 40", or ""
	subpath: string; // the exact place's `#…` part (notes/exact-place.ts)
}

// The book's Shown name (spec §8.2): the one you typed in Book details, else what the card always
// showed (an EPUB's own title, else the file name).
export function shownNameOf(plugin: ObReaderPlugin, book: TFile): string {
	return plugin.shownNameOf(book.path);
}

// 📝: the box for an Excerpt note, over "host" (the tab). Gives back false when you chose "Keep
// writing" in a box already open there.
export function startExcerptNote(plugin: ObReaderPlugin, host: HTMLElement, book: TFile, excerpt: Excerpt): Promise<boolean> {
	const { quote, cut } = cutQuote(excerpt.text);
	return openNoteBox(host, {
		app: plugin.app,
		key: `excerpt:${book.path}:${excerpt.subpath}`,
		topLine: quote,
		needsText: false,
		color: plugin.settings.highlightColor, // the last note's color (stage 4.9 spec §7)
		make: async (thought, open, chosen) => {
			const color = chosen ?? plugin.settings.highlightColor;
			const shownName = shownNameOf(plugin, book);
			const date = shelfTime(new Date());
			const made = await makeNote(plugin, book, noteName(shownName, date, TEXTS.noteNameNoBook), (notePath) =>
				noteText({
					shownName,
					bookLink: plugin.app.fileManager.generateMarkdownLink(book, notePath),
					date,
					tags: plugin.fileRecords.tags(book.path), // the book's tags, copied now (spec §5.2)
					thought,
					excerpt: {
						quote,
						place: excerpt.place,
						placeLink: plugin.app.fileManager.generateMarkdownLink(book, notePath, excerpt.subpath, linkAlias(shownName, excerpt.place)),
						color,
					},
				}),
			);
			if (!made) return false;
			// The next box starts on this color (remembered only now: the note is made).
			if (color !== plugin.settings.highlightColor) {
				plugin.settings.highlightColor = color;
				await plugin.saveSettings();
			}
			if (cut) new Notice(TEXTS.noteQuoteCut);
			await afterMade(plugin, made, open, TEXTS.excerptNoteMade(made.basename));
			return true;
		},
	});
}

// "New book note…": the box with no quote, over "host" (spec §4.4).
export function startBookNote(plugin: ObReaderPlugin, host: HTMLElement, book: TFile): Promise<boolean> {
	return openNoteBox(host, {
		app: plugin.app,
		key: `book:${book.path}`,
		topLine: shownNameOf(plugin, book),
		needsText: true,
		color: null,
		make: async (thought, open) => {
			const shownName = shownNameOf(plugin, book);
			const date = shelfTime(new Date());
			const made = await makeNote(plugin, book, noteName(shownName, date, TEXTS.noteNameNoBook), (notePath) =>
				noteText({
					shownName,
					bookLink: plugin.app.fileManager.generateMarkdownLink(book, notePath),
					date,
					tags: plugin.fileRecords.tags(book.path),
					thought,
					excerpt: null,
				}),
			);
			if (!made) return false;
			await afterMade(plugin, made, open, TEXTS.bookNoteMade(made.basename));
			return true;
		},
	});
}

// Make the .md file: in Obsidian's folder for new notes, with a free name. "text" gets the note's
// path (for the shortest links). null: it couldn't be made (a Notice says why).
async function makeNote(plugin: ObReaderPlugin, book: TFile, name: string, text: (notePath: string) => string): Promise<TFile | null> {
	const { app } = plugin;
	try {
		const folder = app.fileManager.getNewFileParent(book.path, `${name}.md`);
		const taken = new Set(folder.children.map((child) => child.name.toLowerCase()));
		const free = freeName(name, taken);
		const path = normalizePath(folder.isRoot() ? `${free}.md` : `${folder.path}/${free}.md`);
		return await app.vault.create(path, text(path));
	} catch (error) {
		console.error("Ob Reader couldn't make the note", error);
		new Notice(TEXTS.noteMakeFailed(error instanceof Error ? error.message : String(error)));
		return null;
	}
}

// ✈: a Notice you can click to open the note. ⤢: the note opens in the right split, cursor at the end.
async function afterMade(plugin: ObReaderPlugin, note: TFile, open: boolean, message: string): Promise<void> {
	const { workspace } = plugin.app;
	if (!open) {
		const notice = new Notice(message, NOTICE_MS);
		notice.messageEl.addClass("ob-reader-note-notice");
		notice.messageEl.addEventListener("click", () => void workspace.getLeaf("tab").openFile(note));
		return;
	}
	const leaf = workspace.getLeaf("split", "vertical");
	await leaf.openFile(note, { active: true, state: { mode: "source" } });
	const view = leaf.view;
	if (view instanceof MarkdownView) {
		const editor = view.editor;
		const last = editor.lastLine();
		editor.setCursor({ line: last, ch: editor.getLine(last).length });
		editor.focus();
	}
}
