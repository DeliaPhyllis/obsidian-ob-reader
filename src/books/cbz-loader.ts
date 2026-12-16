// Our own small CBZ loader (spec §8.1). A CBZ file is a zip file (压缩包) full of pictures, one
// per page (comic), maybe with a label file, ComicInfo.xml. This file opens the zip once, with the
// zip.js that comes with foliate-js, and hands out each page's picture when it's needed.
// foliate.ts (the facade) turns it into a book for foliate (openComic).
//
// Why not foliate's own loader: it skips "page07.PNG" (it only knows small-letter endings), and it
// never reads ComicInfo.xml. The pure parts (which files are pages, the label file) are in
// comic-pages.ts, with tests.
//
// Release 1.8.1 (spec §2.2): the file is read by pieces from the disk (cbz-file-reader.ts), not
// whole into memory. The comic keeps the file open until close().

import { type App, FileSystemAdapter, type TFile } from "obsidian";
import {
	BlobReader,
	BlobWriter,
	TextWriter,
	ZipReader,
	type ZipEntry,
	type ZipSource,
	configure,
} from "../vendor/foliate-js/vendor/zip.js";
import { CbzFileReader } from "./cbz-file-reader";
import { type ComicInfo, comicPages, isComicInfo, pictureType, readComicInfo } from "./comic-pages";
import { BookOpenError } from "./foliate";

// One open CBZ file.
export interface CbzComic {
	pages: string[]; // the pictures' names inside the zip, in reading order
	info: ComicInfo; // from ComicInfo.xml (none: left to right, no language)
	loadPage(page: number): Promise<Blob>; // one page's picture (page 0 = the cover)
	close(): void;
}

// Open a CBZ file of the vault. It stays open on the disk until close().
// Throws a BookOpenError: an empty file, not a zip, or no pictures in it (spec §2).
export async function openCbz(app: App, file: TFile): Promise<CbzComic> {
	const { reader, entries } = await readZip(await openSource(app, file));
	try {
		const byName = new Map(entries.map((entry) => [entry.filename, entry]));
		const pages = comicPages(entries.map((entry) => entry.filename));
		if (pages.length === 0) throw new BookOpenError({ kind: "no-pictures" });
		const info = await readInfo(entries);
		return {
			pages,
			info,
			loadPage: async (page) => {
				const name = pages[page] ?? "";
				const entry = byName.get(name);
				if (!entry) throw new Error(`No page ${page} in the comic`);
				// The picture's type (image/png …) from its ending, so an SVG page shows too.
				return entry.getData(new BlobWriter(pictureType(name)));
			},
			close: () => void reader.close(),
		};
	} catch (error) {
		void reader.close();
		throw error;
	}
}

// The comic's language label (ComicInfo.xml's <LanguageISO>), for the language box (spec §9.1).
// null: none, or the file can't be read (then opening it says why).
export async function comicLanguageLabel(app: App, file: TFile): Promise<string | null> {
	try {
		const { reader, entries } = await readZip(await openSource(app, file));
		try {
			return (await readInfo(entries)).language;
		} finally {
			void reader.close();
		}
	} catch (error) {
		console.warn("Ob Reader couldn't read the comic's language label", error);
		return null;
	}
}

// What zip.js reads the comic from, and how to let it go.
interface Source {
	zip: ZipSource;
	close(): void;
}

// The file on the disk, read by pieces (release 1.8.1). A vault not on the disk (no FileSystemAdapter,
// which a desktop-only plugin shouldn't meet): the old way, the whole file read into memory.
// An empty file: a BookOpenError.
async function openSource(app: App, file: TFile): Promise<Source> {
	const adapter = app.vault.adapter;
	if (adapter instanceof FileSystemAdapter) {
		const reader = await CbzFileReader.open(adapter.getFullPath(file.path));
		if (reader.size === 0) {
			void reader.close();
			throw new BookOpenError({ kind: "empty" });
		}
		return { zip: reader, close: () => void reader.close() };
	}
	const data = await app.vault.readBinary(file);
	if (data.byteLength === 0) throw new BookOpenError({ kind: "empty" });
	return { zip: new BlobReader(new Blob([data])), close: () => {} };
}

// The zip's list of files, and a ZipReader whose close() also lets the file go.
// Not a zip at all: a "broken" problem.
async function readZip(source: Source): Promise<{ reader: { close(): Promise<void> }; entries: ZipEntry[] }> {
	// No extra workers (helpers in the background): one comic at a time is small work.
	configure({ useWebWorkers: false });
	const zip = new ZipReader(source.zip);
	const reader = {
		close: async () => {
			try {
				await zip.close();
			} finally {
				source.close();
			}
		},
	};
	try {
		return { reader, entries: await zip.getEntries() };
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
