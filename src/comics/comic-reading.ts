// Reading pages of a comic and saving them (stage 4 spec §5.1, §7): the Comic text file first
// (a page in it is never read again), then the picture out of the CBZ, the engine, and the file.
// The Reader (build step 3) reads one page at a time from the comic it has open (readOpenPage);
// "Read all pages" (step 7) will use readComicPages.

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

// Read some pages of a comic, one after another. "choose" gets the pictures' names in reading
// order and gives the numbers of the pages to read (from 0). The comic is opened once. A failure
// stops the rest (nothing runs up a bill by surprise).
export async function readComicPages(
	plugin: ObReaderPlugin,
	comic: TFile,
	choose: (names: readonly string[]) => number[],
): Promise<PageReading[]> {
	const cbz = await openCbz(await plugin.app.vault.readBinary(comic));
	const results: PageReading[] = [];
	try {
		for (const index of choose(cbz.pages)) {
			const name = cbz.pages[index];
			if (name === undefined) continue;
			const result = await readOnePage(plugin, comic, name, index + 1, () => cbz.loadPage(index));
			results.push(result);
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

async function readOnePage(
	plugin: ObReaderPlugin,
	comic: TFile,
	name: string,
	number: number,
	picture: () => Promise<Blob>,
	again = false,
): Promise<PageReading> {
	const saved = again ? null : pageOf(plugin.comicTexts.load(comic.path, comic.basename), name);
	if (saved) return { number, kind: "already", page: saved };

	const settings = plugin.settings.comics.reader;
	const result = await readPicture(plugin.app, settings, await picture());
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
}
