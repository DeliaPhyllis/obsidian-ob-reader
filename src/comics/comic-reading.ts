// Reading pages of a comic and saving them (stage 4 spec §5.1, §7): the Comic text file first
// (a page in it is never read again), then the picture out of the CBZ, the engine, and the file.
// The Reader (build step 3) reads one page at a time from the comic it has open (readOpenPage);
// "Read all pages of this comic" (step 7, read-all-pages.ts) uses readComicPages.

import type { TFile } from "obsidian";
import { type CbzComic, openCbz } from "../books/cbz-loader";
import type { ComicProblem } from "./page-reading";
import { type SavedPage, minuteStamp, pageOf, savedPage, withPage } from "./comic-text";
import { readPicture } from "./page-request";
import type ObReaderPlugin from "../main";

// What happened to one page. "number": the page's number in the comic, from 1, as Plain view counts.
export type PageReading = { number: number } & (
	| { kind: "already"; page: SavedPage } // in the file: nothing sent
	| { kind: "read"; page: SavedPage } // read now and saved
	| { kind: "failed"; problem: ComicProblem } // nothing saved
	| { kind: "not-saved" } // read, but the file couldn't be written
);

// Step 7: how "Read all pages" follows and stops the reading. "beforePage" is told each page's
// number (from 1) and the number of pages, before it's looked at; "stopped" is asked before each
// page (a page being read isn't cut off: it's finished and saved first). Stage 4.1: "afterPage" is
// told each page's result, so the Reader can show the page on screen when it's read.
export interface ReadingWatch {
	beforePage?: (number: number, pages: number) => void;
	stopped?: () => boolean;
	afterPage?: (reading: PageReading) => void; // stage 4.1: each page's result, as it comes
}

// Pages being read right now, by comic path and picture name. The Reader and "Read all pages"
// may ask for the same page at the same moment: it's sent once, and both get the answer.
const pagesBeingRead = new Map<string, Promise<PageReading>>();

// Stage 4.1: is this page (by its picture's name) being read right now, by the Reader or Read all pages?
export function isPageBeingRead(comic: TFile, name: string): boolean {
	return pagesBeingRead.has(`${comic.path}\n${name}`);
}

// Read some pages of a comic, one after another. "choose" gets the pictures' names in reading
// order and gives the numbers of the pages to read (from 0). The comic is opened once (read by pieces
// from the disk, release 1.8.1), and closed when this ends, is stopped or fails. A failure stops the
// rest (nothing runs up a bill by surprise).
export async function readComicPages(
	plugin: ObReaderPlugin,
	comic: TFile,
	choose: (names: readonly string[]) => number[],
	watch: ReadingWatch = {},
): Promise<PageReading[]> {
	const cbz = await openCbz(plugin.app, comic);
	const results: PageReading[] = [];
	try {
		for (const index of choose(cbz.pages)) {
			if (watch.stopped?.()) break;
			const name = cbz.pages[index];
			if (name === undefined) continue;
			watch.beforePage?.(index + 1, cbz.pages.length);
			const result = await readOnePage(plugin, comic, name, index + 1, () => cbz.loadPage(index));
			results.push(result);
			watch.afterPage?.(result);
			if (result.kind === "failed" || result.kind === "not-saved") break;
		}
	} finally {
		cbz.close();
	}
	return results;
}

// Read one page (from 0) of a comic that's already open (the Reader keeps its CBZ open). A page in
// the Comic text file comes back as "already", with nothing sent. Never throws.
// Stage 4, step 6 (spec §10.2): "again" = Read this page again: it's sent even when it's in the
// file, and its new Bubbles replace all the old ones. A failure keeps the old text.
export async function readOpenPage(
	plugin: ObReaderPlugin,
	comic: TFile,
	cbz: CbzComic,
	index: number,
	again = false,
): Promise<PageReading> {
	const name = cbz.pages[index];
	if (name === undefined) return { number: index + 1, kind: "failed", problem: { kind: "strange-reply" } };
	try {
		return await readOnePage(plugin, comic, name, index + 1, () => cbz.loadPage(index), again);
	} catch (error) {
		console.error("Ob Reader couldn't read the comic page", error);
		return { number: index + 1, kind: "failed", problem: { kind: "strange-reply" } };
	}
}

// One page: from the file if it's there, else shared with a reading of it already going on, else
// sent. (Throws only if the Comic text folder can't be looked at.)
async function readOnePage(
	plugin: ObReaderPlugin,
	comic: TFile,
	name: string,
	number: number,
	picture: () => Promise<Blob>,
	again = false,
): Promise<PageReading> {
	if (again) return sendPage(plugin, comic, name, number, picture);
	const saved = pageOf(plugin.comicTexts.load(comic.path, comic.basename), name);
	if (saved) return { number, kind: "already", page: saved };
	const key = `${comic.path}\n${name}`;
	let reading = pagesBeingRead.get(key);
	if (!reading) {
		reading = sendPage(plugin, comic, name, number, picture).finally(() => pagesBeingRead.delete(key));
		pagesBeingRead.set(key, reading);
	}
	return reading;
}

// Send the page's picture to the engine and save what comes back. Never throws.
async function sendPage(
	plugin: ObReaderPlugin,
	comic: TFile,
	name: string,
	number: number,
	picture: () => Promise<Blob>,
): Promise<PageReading> {
	try {
		const settings = plugin.settings.comics.reader;
		const languageName = plugin.languageRecordOf(comic.path).askAiName; // stage 11 step 6: "German"
		const result = await readPicture(plugin.app, settings, await picture(), languageName);
		if (!result.ok) return { number, kind: "failed", problem: result.problem };
		const page = savedPage(settings.model, minuteStamp(new Date()), result.size, result.bubbles);
		try {
			// Loaded again just before writing: another page may have been saved meanwhile.
			const latest = plugin.comicTexts.load(comic.path, comic.basename);
			plugin.comicTexts.save(comic.basename, withPage(latest, name, page));
		} catch (error) {
			console.error("Ob Reader couldn't save the Comic text file", error);
			return { number, kind: "not-saved" };
		}
		return { number, kind: "read", page };
	} catch (error) {
		console.error("Ob Reader couldn't read the comic page", error);
		return { number, kind: "failed", problem: { kind: "strange-reply" } };
	}
}
