// Our own small CBZ loader (spec §8.1). A CBZ file is a zip file (压缩包) full of pictures, one
// per page (comic), maybe with a label file, ComicInfo.xml. This file opens the zip once, with the
// zip.js that comes with foliate-js, and hands out each page's picture when it's needed.
// foliate.ts (the facade) turns it into a book for foliate (openComic).
//
// Why not foliate's own loader: it skips "page07.PNG" (it only knows small-letter endings), and it
// never reads ComicInfo.xml. The pure parts (which files are pages, the label file) are in
// comic-pages.ts, with tests.

import { BlobReader, BlobWriter, TextWriter, ZipReader, type ZipEntry, configure } from "../vendor/foliate-js/vendor/zip.js";
import { type ComicInfo, comicPages, isComicInfo, pictureType, readComicInfo } from "./comic-pages";
import { BookOpenError } from "./foliate";

// One open CBZ file.
export interface CbzComic {
	pages: string[]; // the pictures' names inside the zip, in reading order
	info: ComicInfo; // from ComicInfo.xml (none: left to right, no language)
	loadPage(page: number): Promise<Blob>; // one page's picture (page 0 = the cover)
	close(): void;
}

// Open a CBZ file from its bytes (Obsidian hands a plugin the whole file).
// Throws a BookOpenError: an empty file, not a zip, or no pictures in it (spec §2).
export async function openCbz(data: ArrayBuffer): Promise<CbzComic> {
	if (data.byteLength === 0) throw new BookOpenError({ kind: "empty" });
	const { reader, entries } = await readZip(data);
	const byName = new Map(entries.map((entry) => [entry.filename, entry]));
	const pages = comicPages(entries.map((entry) => entry.filename));
	if (pages.length === 0) {
		void reader.close();
		throw new BookOpenError({ kind: "no-pictures" });
	}
	return {
		pages,
		info: await readInfo(entries),
		loadPage: async (page) => {
			const name = pages[page] ?? "";
			const entry = byName.get(name);
			if (!entry) throw new Error(`No page ${page} in the comic`);
			// The picture's type (image/png …) from its ending, so an SVG page shows too.
			return entry.getData(new BlobWriter(pictureType(name)));
		},
		close: () => void reader.close(),
	};
}

// The comic's language label (ComicInfo.xml's <LanguageISO>), for the language box (spec §9.1).
// null: none, or the file can't be read (then opening it says why).
export async function comicLanguageLabel(data: ArrayBuffer): Promise<string | null> {
	if (data.byteLength === 0) return null;
	try {
		const { reader, entries } = await readZip(data);
		const info = await readInfo(entries);
		void reader.close();
		return info.language;
	} catch (error) {
		console.warn("Ob Reader couldn't read the comic's language label", error);
		return null;
	}
}

// The zip's list of files. Not a zip at all: a "broken" problem.
async function readZip(data: ArrayBuffer): Promise<{ reader: ZipReader; entries: ZipEntry[] }> {
	// No extra workers (helpers in the background): one comic at a time is small work.
	configure({ useWebWorkers: false });
	const reader = new ZipReader(new BlobReader(new Blob([data])));
	try {
		return { reader, entries: await reader.getEntries() };
	} catch (error) {
		void reader.close();
		throw new BookOpenError({ kind: "broken", extension: "cbz" }, error);
	}
}

// ComicInfo.xml, if the comic has one. A label file that can't be read counts as none.
async function readInfo(entries: ZipEntry[]): Promise<ComicInfo> {
	const entry = entries.find((one) => !one.directory && isComicInfo(one.filename));
	if (!entry) return { rightToLeft: false, language: null };
	try {
		return readComicInfo(await entry.getData(new TextWriter()));
	} catch (error) {
		console.warn("Ob Reader couldn't read the comic's ComicInfo.xml", error);
		return { rightToLeft: false, language: null };
	}
}
