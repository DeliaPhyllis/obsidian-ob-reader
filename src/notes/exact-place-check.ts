// TEMPORARY (stage 4.8, build step 1; removed in step 7): the developer command "Exact place check".
// With words selected in Plain view (EPUB, .txt) or in a PDF tab, it shows in a Notice what Ob Reader
// read (the words, the CFI or the page and `selection=` numbers, the Chapter) and puts the link on
// the clipboard, to paste into a test note and click (spec §13, risky checks (a) and (b)).
// For 4 seconds a small 📝 shows where the words are on screen: the place step 2's button goes.
// Its texts are English only, on purpose: it's for building, never for users.

import { Notice, type TFile } from "obsidian";
import type ObReaderPlugin from "../main";
import { PlainView } from "../views/plain-view";
import { pdfViewIn, readPdfSelection } from "../pdf/pdf-tab";
import { bookPlaceSubpath, pdfPlaceSubpath, wordsCheck } from "./exact-place";
import type { ScreenRect } from "../books/foliate";

const NOTICE_SECONDS = 20;

export class ExactPlaceCheck {
	constructor(private readonly plugin: ObReaderPlugin) {
		plugin.addCommand({
			id: "exact-place-check",
			name: "Exact place check (developer)",
			checkCallback: (checking) => {
				const leaf = plugin.app.workspace.getMostRecentLeaf();
				const view = leaf?.view;
				const plain = view instanceof PlainView ? view : null;
				const pdf = pdfViewIn(leaf);
				if (!plain && !pdf) return false;
				if (!checking) {
					if (plain) this.checkPlain(plain);
					else if (pdf) this.checkPdf(pdf);
				}
				return true;
			},
		});
	}

	private checkPlain(view: PlainView): void {
		const file = view.file;
		const selected = view.bookSelection();
		if (!file || !selected) {
			new Notice("Exact place check: select some words in the book first.");
			return;
		}
		const subpath = bookPlaceSubpath({ cfi: selected.cfi, at: selected.fraction, words: wordsCheck(selected.text) });
		const alias = `${file.basename}, ${selected.chapter ?? "no chapter"}`;
		this.report(file, subpath, alias, [
			`Words: "${short(selected.text)}"`,
			`CFI: ${selected.cfi}`,
			`Chapter: ${selected.chapter ?? "(none found)"}`,
			`Near (at): ${selected.fraction.toFixed(4)}`,
		]);
		this.showMarker(view.containerEl.ownerDocument, selected.rect);
	}

	private checkPdf(view: NonNullable<ReturnType<typeof pdfViewIn>>): void {
		const file = (view as { file?: TFile | null }).file ?? null;
		const selected = readPdfSelection(view);
		if (!file || !selected) {
			new Notice("Exact place check: select some words on a PDF page first.");
			return;
		}
		const numbers = selected.numbers;
		const subpath = pdfPlaceSubpath(selected.page, numbers);
		this.report(file, subpath, `${file.basename}, page ${selected.page}`, [
			`Words: "${short(selected.text)}"`,
			`Page: ${selected.page}`,
			numbers
				? `selection=${numbers.start},${numbers.startLetter},${numbers.end},${numbers.endLetter}`
				: "selection numbers: NOT FOUND (the link is #page=N only)",
		]);
		this.showMarker(view.containerEl.ownerDocument, selected.rect);
	}

	// The Notice, the console line, and the link on the clipboard.
	private report(file: TFile, subpath: string, alias: string, lines: string[]): void {
		const link = this.plugin.app.fileManager.generateMarkdownLink(file, "", subpath, alias);
		void navigator.clipboard.writeText(link);
		const text = ["Exact place check", ...lines, "", "Link (on the clipboard):", link].join("\n");
		new Notice(text, NOTICE_SECONDS * 1000);
		// eslint-disable-next-line no-console -- a developer check
		console.log(`[Ob Reader exact place check]\n${text}`);
	}

	// A small 📝 just above the words for 4 seconds (in the window the tab is in: a popout too).
	private showMarker(doc: Document, rect: ScreenRect | null): void {
		if (!rect) {
			new Notice("Exact place check: where the words are on screen is unknown (no 📝 marker).");
			return;
		}
		const marker = doc.body.createDiv({ cls: "ob-reader-exact-place-marker", text: "📝" });
		marker.setCssStyles({
			position: "fixed",
			left: `${Math.round(rect.right)}px`,
			top: `${Math.round(Math.max(0, rect.top - 28))}px`,
			zIndex: "1000",
			fontSize: "20px",
			pointerEvents: "none",
		});
		window.setTimeout(() => marker.remove(), 4000);
	}
}

// The first 120 characters, on one line.
function short(text: string): string {
	const line = text.replace(/\s+/g, " ");
	return line.length > 120 ? `${line.slice(0, 120)}…` : line;
}
