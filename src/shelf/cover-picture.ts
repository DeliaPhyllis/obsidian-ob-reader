// Making a cover for the Shelf (stage 2b, spec §5.1, §5.3): the picture out of a book file, shrunk
// to a small WebP picture, and an EPUB's own title.
//
// - EPUB: foliate's getCover(), through foliate.ts (the facade). Only a picture counts.
// - CBZ: page 0 (the first picture), through our own cbz-loader.ts, which unpacks only that one
//   (release 1.8.1: and reads only its bytes from the disk, not the whole file).
// - .txt: no cover (the Title card shows); this file is never asked.
// - PDF (stage 4.7): page 1, drawn with Obsidian's own pdf.js (pdf/pdf-pages.ts).
//
// Shrinking happens in the browser itself: the picture is decoded (解码) once, made about 300 px
// wide (2× the card, sharp on high-density screens), drawn on a canvas (画布) and saved as WebP.
// A picture that's already small isn't made bigger. An SVG picture (矢量图) the browser can't
// decode this way is kept as it is (it's small, and an <img> shows it sharp at any size).

import type { App, TFile } from "obsidian";
import { bookCover, withTimeLimit } from "../books/foliate";
import { openCbz } from "../books/cbz-loader";
import { ownTitle } from "./covers";
import { PdfPages } from "../pdf/pdf-pages";

// About 2× the card's width on screen (spec §5.3).
const COVER_WIDTH = 300;
// A PDF's page 1 is drawn this big on its long side, then shrunk like any cover (2× COVER_WIDTH:
// sharp after shrinking).
const PDF_COVER_LONG_SIDE = 2 * COVER_WIDTH;
// WebP quality, 0–1: small files that still look clean.
const WEBP_QUALITY = 0.8;

// What one book gave: its small picture (null: no cover, the Title card shows) and its own title.
export interface MadeCover {
	picture: Blob | null;
	title: string | null;
}

// Make the cover of one book file. An EPUB or PDF is read whole; a CBZ by pieces (release 1.8.1).
// Throws when the book or its picture can't be read (a broken book, a broken picture, the 10-second
// time limit): the Shelf notes the failure.
export async function makeCover(app: App, file: TFile): Promise<MadeCover> {
	const extension = file.extension;
	if (extension === "epub") {
		const { picture, title } = await bookCover(await app.vault.readBinary(file), file.name);
		return { picture: picture === null ? null : await shrink(picture), title: ownTitle(title) };
	}
	if (extension === "cbz") {
		const opening = openCbz(app, file);
		const comic = await withTimeLimit(opening).catch((error: unknown) => {
			// Too slow: the comic may still open later; then its file is closed at once.
			void opening.then(
				(late) => late.close(),
				() => {},
			);
			throw error;
		});
		try {
			const page = await withTimeLimit(comic.loadPage(0));
			return { picture: await shrink(page), title: null };
		} finally {
			comic.close();
		}
	}
	if (extension === "pdf") return { picture: await pdfCover(await app.vault.readBinary(file)), title: null };
	return { picture: null, title: null };
}

// Stage 4.7 (spec §3): a PDF's Cover is page 1, drawn with Obsidian's own pdf.js (loadPdfJs). Its
// title stays null: the card shows the file name (a PDF's own "Title" label is often junk, like
// "Microsoft Word - draft3.doc"). Each part has the 10-second limit; too slow → throws (Title card).
async function pdfCover(data: ArrayBuffer): Promise<Blob> {
	const pdf = await PdfPages.fromBytes(new Uint8Array(data));
	try {
		const page = await pdf.drawPage(1, PDF_COVER_LONG_SIDE);
		if (page === null) throw new Error("Page 1 of the PDF wasn't drawn in time");
		const picture = await new Promise<Blob | null>((done) => page.toBlob(done, "image/png"));
		if (picture === null) throw new Error("Page 1 of the PDF couldn't be saved as a picture");
		return await shrink(picture);
	} finally {
		await pdf.close();
	}
}

// A picture → a small WebP (or PNG, if this computer can't write WebP: the browser then gives PNG).
async function shrink(picture: Blob): Promise<Blob> {
	let full: ImageBitmap;
	try {
		full = await createImageBitmap(picture);
	} catch (error) {
		// An SVG cover the browser can't decode here: kept as it is (spec §5.3).
		if (picture.type === "image/svg+xml") return picture;
		throw error;
	}
	let small: ImageBitmap = full;
	try {
		if (full.width > COVER_WIDTH) {
			small = await createImageBitmap(full, {
				resizeWidth: COVER_WIDTH,
				resizeHeight: Math.max(1, Math.round((full.height * COVER_WIDTH) / full.width)),
				resizeQuality: "high",
			});
		}
		const canvas = document.createElement("canvas");
		canvas.width = small.width;
		canvas.height = small.height;
		const context = canvas.getContext("2d");
		if (context === null) throw new Error("No canvas to shrink the cover on");
		context.drawImage(small, 0, 0);
		const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", WEBP_QUALITY));
		if (blob === null) throw new Error("The cover couldn't be saved as a picture");
		return blob;
	} finally {
		// Free the decoded pictures at once (a big cover is many MB in memory).
		full.close();
		if (small !== full) small.close();
	}
}
