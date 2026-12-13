// A Shelf PDF opening (stage 4.7, spec §5): its language is asked the first time, like every book
// file's, with the same language box (firstLanguageBox in main.ts).
//
// Obsidian shows the PDF at once in its own view, so the box opens OVER the PDF: Ob Reader can't
// hold the page back as Plain view does. Only Shelf PDFs are asked (a PDF that isn't on the Shelf,
// a ticket in an attachments folder, never gets the box), so the box has no "Add to the Shelf" line.
// Closed without an answer: the language stays "Not set", and the box comes again next time.
//
// "file-open" is Obsidian's official event: a tab now shows another file.

import type { TFile } from "obsidian";
import type ObReaderPlugin from "../main";
import { OBSIDIAN_ENDINGS } from "../books/book-types";
import { PdfPages } from "./pdf-pages";

export class PdfOpen {
	// The PDFs whose box is open now: opening the same PDF again (another tab) doesn't ask twice.
	private asking = new Set<string>();

	constructor(private readonly plugin: ObReaderPlugin) {
		plugin.registerEvent(
			plugin.app.workspace.on("file-open", (file) => {
				if (file !== null) void this.opened(file);
			}),
		);
	}

	private async opened(file: TFile): Promise<void> {
		const { plugin } = this;
		if (!isShelfPdf(plugin, file) || plugin.fileRecords.languageOf(file.path) !== undefined) return;
		if (this.asking.has(file.path)) return;
		this.asking.add(file.path);
		try {
			const filled = await plugin.languageToFill(file);
			const answer = await plugin.firstLanguageBox(file, filled).answer;
			if (answer !== null) plugin.setLanguage(file.path, answer);
		} finally {
			this.asking.delete(file.path);
		}
	}
}

// Is this a book file Obsidian's own view opens (a PDF) that's on the Shelf?
export function isShelfPdf(plugin: ObReaderPlugin, file: TFile): boolean {
	return OBSIDIAN_ENDINGS.includes(file.extension.toLowerCase()) && plugin.fileRecords.isShelfBook(file.path);
}

// The PDF's own language label (/Lang, like "en-US"), or "" when it has none or can't be read.
export async function pdfLanguageLabel(plugin: Pick<ObReaderPlugin, "app">, file: TFile): Promise<string> {
	let pages: PdfPages | null = null;
	try {
		pages = await PdfPages.open(plugin.app, file);
		return (await pages.language()) ?? "";
	} catch (error) {
		console.warn("Ob Reader couldn't read the PDF's language label", error);
		return "";
	} finally {
		await pages?.close();
	}
}
