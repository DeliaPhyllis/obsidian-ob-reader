// A PDF's pages, read with Obsidian's own copy of pdf.js (stage 4.7, spec §3, §5, §7).
//
// `loadPdfJs()` is official (官方接口): Obsidian hands plugins the pdf.js it uses itself
// (pdf.js 5.3 in Obsidian 1.15.1). Here a PDF is opened from its bytes, on its own, apart from
// any PDF tab: its page count, a page drawn as a picture (for the Cover and Page text), its
// language label (/Lang), and whether a page has text inside (a text layer).
//
// Each one has a time limit, so a huge or broken PDF never keeps the Shelf waiting.

import { type App, type TFile, loadPdfJs } from "obsidian";
import { textLayerText } from "../records/estimate-words";

// How long each part may take, in milliseconds (spec §3: a Cover gives up after 10 s).
export const PDF_TIME_LIMIT_MS = 10_000;

// Where Obsidian keeps pdf.js's helper files (Obsidian 1.15.1's own PDF view passes the same ones;
// read from its code, 2026-12-13, stage 4.7 step 2). Without them pdf.js can't draw JPEG 2000 and
// JBIG2 pictures (wasm, the usual pictures of scanned books: the 480-page test PDF's page 1 came out
// white) or some Chinese, Japanese and Korean text (cMaps). If a later Obsidian moves them, pages
// still open; only those pictures or letters are missing.
const OBSIDIAN_PDFJS_FILES = {
	cMapUrl: "/lib/pdfjs/cmaps/",
	cMapPacked: true,
	standardFontDataUrl: "/lib/pdfjs/standard_fonts/",
	wasmUrl: "/lib/pdfjs/wasm/",
	iccUrl: "/lib/pdfjs/iccs/",
	isEvalSupported: false,
};

// A page with more than this many letters (not spaces) has a text layer (spec §7.1).
const TEXT_LAYER_LETTERS = 20;

// The parts of pdf.js we use, as far as we know them.
interface PdfJsLib {
	getDocument: (source: { data: Uint8Array } & typeof OBSIDIAN_PDFJS_FILES) => { promise: Promise<PdfDocument>; destroy?: () => Promise<void> };
}
interface PdfDocument {
	numPages: number;
	getPage: (page: number) => Promise<PdfPage>;
	getMetadata: () => Promise<{ info?: unknown; metadata?: { get?: (name: string) => unknown } | null }>;
	destroy: () => Promise<void>;
}
interface PdfPage {
	getViewport: (options: { scale: number }) => { width: number; height: number };
	render: (options: {
		canvasContext: CanvasRenderingContext2D;
		canvas: HTMLCanvasElement;
		viewport: { width: number; height: number };
	}) => { promise: Promise<void> };
	getTextContent: () => Promise<{ items: unknown[] }>;
	cleanup?: () => void;
}

// An opened PDF. Close it when done (pdf.js keeps the file in its worker until then).
export class PdfPages {
	private constructor(private readonly pdf: PdfDocument) {}

	// Opens a PDF file of the vault. Throws when it's broken or takes longer than the limit.
	static async open(app: App, file: TFile): Promise<PdfPages> {
		const data = await app.vault.readBinary(file);
		return PdfPages.fromBytes(new Uint8Array(data));
	}

	static async fromBytes(data: Uint8Array): Promise<PdfPages> {
		const pdfjs = (await withLimit(loadPdfJs() as Promise<PdfJsLib>)) ?? null;
		if (!pdfjs) throw new Error("pdf.js didn't load in time");
		const task = pdfjs.getDocument({ data, ...OBSIDIAN_PDFJS_FILES });
		const pdf = await withLimit(task.promise);
		if (!pdf) {
			void task.destroy?.();
			throw new Error("The PDF didn't open in time");
		}
		return new PdfPages(pdf);
	}

	// How many pages it has.
	get pageCount(): number {
		return this.pdf.numPages;
	}

	// Page `page` (from 1) drawn as a picture whose long side is `longSide` pixels.
	// Null when it took longer than the limit.
	async drawPage(page: number, longSide: number): Promise<HTMLCanvasElement | null> {
		const drawn = await withLimit(
			(async () => {
				const pdfPage = await this.pdf.getPage(page);
				const size = pdfPage.getViewport({ scale: 1 });
				const scale = longSide / Math.max(size.width, size.height);
				const viewport = pdfPage.getViewport({ scale });
				const canvas = document.createElement("canvas");
				canvas.width = Math.round(viewport.width);
				canvas.height = Math.round(viewport.height);
				const context = canvas.getContext("2d");
				if (context === null) throw new Error("No canvas to draw the page on");
				await pdfPage.render({ canvasContext: context, canvas, viewport }).promise;
				pdfPage.cleanup?.();
				return canvas;
			})(),
		);
		return drawn;
	}

	// The PDF's own language label (/Lang, for example "en-US"), or null when it has none.
	async language(): Promise<string | null> {
		const metadata = await withLimit(this.pdf.getMetadata());
		if (!metadata) return null;
		const info = metadata.info as { Language?: unknown } | undefined;
		if (typeof info?.Language === "string" && info.Language.trim() !== "") return info.Language.trim();
		const fromXmp = metadata.metadata?.get?.("dc:language");
		if (typeof fromXmp === "string" && fromXmp.trim() !== "") return fromXmp.trim();
		return null;
	}

	// True when page `page` has text inside (a text layer), false when it has none (a scanned
	// page), null when it took longer than the limit.
	async hasText(page: number): Promise<boolean | null> {
		const content = await withLimit(this.pdf.getPage(page).then((pdfPage) => pdfPage.getTextContent()));
		if (!content) return null;
		let letters = 0;
		for (const item of content.items) {
			const text = (item as { str?: unknown }).str;
			if (typeof text === "string") letters += text.replace(/\s/g, "").length;
			if (letters > TEXT_LAYER_LETTERS) return true;
		}
		return false;
	}

	// Stage 11.5 step 3: the text of page `page`'s text layer (textLayerText), "" when it has none
	// (a scanned page: the same rule as hasText, more than 20 letters), null when it took longer than
	// the limit.
	async pageText(page: number): Promise<string | null> {
		const content = await withLimit(
			this.pdf.getPage(page).then(async (pdfPage) => {
				const text = await pdfPage.getTextContent();
				pdfPage.cleanup?.();
				return text;
			}),
		);
		if (!content) return null;
		const text = textLayerText(content.items);
		return text.replace(/\s/g, "").length > TEXT_LAYER_LETTERS ? text : "";
	}

	async close(): Promise<void> {
		try {
			await this.pdf.destroy();
		} catch {
			// Already closed.
		}
	}
}

// Waits for a promise, but gives up after PDF_TIME_LIMIT_MS: then null.
async function withLimit<T>(promise: Promise<T>): Promise<T | null> {
	let timer = 0;
	const limit = new Promise<null>((resolve) => {
		timer = window.setTimeout(() => resolve(null), PDF_TIME_LIMIT_MS);
	});
	try {
		return await Promise.race([promise, limit]);
	} finally {
		window.clearTimeout(timer);
	}
}
