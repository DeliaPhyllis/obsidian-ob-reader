// Reading one page of a Shelf PDF and saving its Page text (stage 4.7 spec §7.1–§7.3): the Page
// text file first (a page in it is never sent again), then, for a page not read yet, whether it
// already has text inside (a text layer), then the page drawn as a picture (pdf-pages.ts), the
// engine chosen in Settings → Comics in the Reader (comics/page-request.ts sendPicture, the prompt
// in page-text-prompt.ts), and the file.
//
// Nothing here runs by itself: only the button, the command and the Page text tab's buttons call it.

import type { TFile } from "obsidian";
import type ObReaderPlugin from "../main";
import type { ComicProblem } from "../comics/page-reading";
import { minuteStamp } from "../comics/comic-text";
import { sendPicture } from "../comics/page-request";
import { browserName } from "../languages";
import { PdfPages } from "./pdf-pages";
import { type SavedPageText, pageTextOf, savedPageText, withPageText } from "./page-text";
import { buildPageTextRequest, promptLanguageName, readPageTextReply } from "./page-text-prompt";

// The page's long side when it's drawn for the engine (spec §7.2: big enough to read; the comic
// engine's 4,000 px limit stays).
const PAGE_LONG_SIDE = 2000;

// What happened to one page.
export type PageTextReading =
	| { kind: "already"; page: SavedPageText } // in the file: nothing sent
	| { kind: "has-text" } // the page has text inside: nothing sent (spec §7.1)
	| { kind: "read"; page: SavedPageText } // read now and saved
	| { kind: "failed"; problem: ComicProblem } // nothing saved
	| { kind: "not-drawn" } // the page couldn't be drawn (a broken PDF, or over the time limit)
	| { kind: "not-saved" }; // read, but the file couldn't be written

// How to read: "again" = Read this page again (sent even when it's in the file; the new text
// replaces the old, a failure keeps it); "anyway" = Read it with AI anyway (a page with text inside).
export interface PageTextAsk {
	again?: boolean;
	anyway?: boolean;
}

// Pages being read right now, by PDF path and page number: a second click while one is going on
// waits for the same answer (it's sent once).
const pagesBeingRead = new Map<string, Promise<PageTextReading>>();

export function isPageTextBeingRead(pdf: TFile, page: number): boolean {
	return pagesBeingRead.has(`${pdf.path}\n${page}`);
}

// The saved Page text of a page, or null.
export function savedPageTextOf(plugin: ObReaderPlugin, pdf: TFile, page: number): SavedPageText | null {
	return pageTextOf(plugin.pageTexts.load(pdf.path, pdf.basename), page);
}

// Read page `page` (from 1) of a Shelf PDF. Never throws.
export async function readPdfPageText(plugin: ObReaderPlugin, pdf: TFile, page: number, ask: PageTextAsk = {}): Promise<PageTextReading> {
	const key = `${pdf.path}\n${page}`;
	const going = pagesBeingRead.get(key);
	if (going) return going;
	const reading = readPage(plugin, pdf, page, ask).finally(() => pagesBeingRead.delete(key));
	pagesBeingRead.set(key, reading);
	return reading;
}

async function readPage(plugin: ObReaderPlugin, pdf: TFile, page: number, ask: PageTextAsk): Promise<PageTextReading> {
	try {
		if (!ask.again) {
			const saved = savedPageTextOf(plugin, pdf, page);
			if (saved) return { kind: "already", page: saved };
		}
		let pages: PdfPages | null = null;
		let picture: Blob | null = null;
		try {
			pages = await PdfPages.open(plugin.app, pdf);
			if (page > pages.pageCount) return { kind: "not-drawn" };
			// A page with text inside is only read when you ask for it (again, or anyway).
			if (!ask.again && !ask.anyway && (await pages.hasText(page)) === true) return { kind: "has-text" };
			const canvas = await pages.drawPage(page, PAGE_LONG_SIDE);
			if (canvas) picture = await canvasPicture(canvas);
		} catch (error) {
			console.warn("Ob Reader couldn't draw the PDF page", error);
		} finally {
			await pages?.close();
		}
		if (!picture) return { kind: "not-drawn" };

		const settings = plugin.settings.comics.reader;
		const language = promptLanguageName(plugin.fileRecords.languageOf(pdf.path), browserName);
		const result = await sendPicture(
			plugin.app,
			settings,
			picture,
			(key, address) => buildPageTextRequest(settings, key, address, language),
			readPageTextReply,
		);
		if (!result.ok) return { kind: "failed", problem: result.problem };
		const saved = savedPageText(settings.model, minuteStamp(new Date()), result.value.paragraphs);
		try {
			// Loaded again just before writing: another page may have been saved meanwhile.
			const latest = plugin.pageTexts.load(pdf.path, pdf.basename);
			plugin.pageTexts.save(pdf.basename, withPageText(latest, page, saved));
		} catch (error) {
			console.error("Ob Reader couldn't save the Page text file", error);
			return { kind: "not-saved" };
		}
		return { kind: "read", page: saved };
	} catch (error) {
		console.error("Ob Reader couldn't read the PDF page", error);
		return { kind: "failed", problem: { kind: "strange-reply" } };
	}
}

// The drawn page as a JPEG (a 2,000 px page is about 0.3–1 MB; a PNG would be several).
function canvasPicture(canvas: HTMLCanvasElement): Promise<Blob | null> {
	return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.92));
}
