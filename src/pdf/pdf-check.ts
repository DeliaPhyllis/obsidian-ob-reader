// TEMPORARY (stage 4.7, build step 1; removed in step 5): the developer command "PDF check".
// It shows what Ob Reader can read from the PDF tab in front (spec §11, risky checks 1–3):
// - check 1: the page number and page count from the tab, and whether page changes, clicks,
//   wheel and keys in the tab reach Ob Reader (counted from the first run on that tab);
// - check 2: buttons that open the same PDF at page 57 with a "#page=57" link;
// - check 3: the PDF opened on its own with loadPdfJs(): page count, /Lang, the text layer on the
//   page on screen, pages drawn as pictures, each with how long it took.
// Its texts are English only, on purpose: it's for building, never for users.

import { Notice, type Plugin, TFile, type View, type WorkspaceLeaf } from "obsidian";
import { onPdfActivity, onPdfPageChange, pdfViewIn, readPdfPage, whenPdfReady } from "./pdf-tab";
import { PdfPages } from "./pdf-pages";

const LINK_PAGE = 57;

// What was heard on one PDF tab since the first check on it.
interface Heard {
	pageChanges: number;
	lastPage: number | null;
	clicks: number;
	wheels: number;
	keys: number;
	pageEventsWork: boolean;
}

export class PdfCheck {
	private heard = new WeakMap<View, Heard>();
	private stops: (() => void)[] = [];

	constructor(private readonly plugin: Plugin) {
		plugin.register(() => {
			for (const stop of this.stops) stop();
			this.stops = [];
		});
		plugin.addCommand({
			id: "pdf-check",
			name: "PDF check (developer)",
			checkCallback: (checking) => {
				const leaf = plugin.app.workspace.getMostRecentLeaf();
				const view = pdfViewIn(leaf);
				if (!leaf || !view) return false;
				if (!checking) void this.run(leaf, view);
				return true;
			},
		});
	}

	private listen(view: View): Heard {
		const known = this.heard.get(view);
		if (known) return known;
		const heard: Heard = { pageChanges: 0, lastPage: null, clicks: 0, wheels: 0, keys: 0, pageEventsWork: false };
		const stopPages = onPdfPageChange(view, (page) => {
			heard.pageChanges += 1;
			heard.lastPage = page;
			// eslint-disable-next-line no-console -- a developer check
			console.log(`[Ob Reader PDF check] pagechanging → ${page}`, readPdfPage(view));
		});
		heard.pageEventsWork = stopPages !== null;
		if (stopPages) this.stops.push(stopPages);
		this.stops.push(
			onPdfActivity(view, (kind) => {
				if (kind === "click") heard.clicks += 1;
				else if (kind === "wheel") heard.wheels += 1;
				else heard.keys += 1;
			}),
		);
		this.heard.set(view, heard);
		return heard;
	}

	private async run(leaf: WorkspaceLeaf, view: View): Promise<void> {
		const file = (view as unknown as { file?: unknown }).file;
		if (!(file instanceof TFile)) {
			new Notice("PDF check: no file in this tab.");
			return;
		}
		const lines: string[] = [`PDF check: ${file.name}`];

		// Check 1: the tab.
		const readyStart = performance.now();
		const ready = await whenPdfReady(view);
		lines.push(`Tab ready: ${ready ? "yes" : "NO"} (${ms(readyStart)})`);
		const tab = readPdfPage(view);
		lines.push(tab ? `Page ${tab.page} of ${tab.pages}${tab.twoPages ? " (two-page layout)" : ""}` : "Page number: CAN'T READ");
		const heard = this.listen(view);
		lines.push(
			`Page changes heard: ${heard.pageEventsWork ? heard.pageChanges : "CAN'T LISTEN"}` +
				(heard.lastPage !== null ? ` (last: ${heard.lastPage})` : ""),
		);
		lines.push(`Heard in the tab: ${heard.clicks} clicks, ${heard.wheels} wheel, ${heard.keys} keys`);

		// Check 3: the PDF on its own, with loadPdfJs().
		let pages: PdfPages | null = null;
		try {
			const openStart = performance.now();
			pages = await PdfPages.open(this.plugin.app, file);
			lines.push(`loadPdfJs: opened in ${ms(openStart)}, ${pages.pageCount} pages`);
			const langStart = performance.now();
			const language = await pages.language();
			lines.push(`Language label: ${language ?? "none"} (${ms(langStart)})`);
			const onScreen = tab?.page ?? 1;
			const textStart = performance.now();
			const hasText = await pages.hasText(onScreen);
			lines.push(`Page ${onScreen} has text: ${hasText === null ? "too slow" : hasText ? "yes" : "no"} (${ms(textStart)})`);
			for (const page of unique([1, 200, onScreen].filter((page) => page <= (pages?.pageCount ?? 0)))) {
				const drawStart = performance.now();
				const longSide = page === 1 ? 600 : 2000;
				const canvas = await pages.drawPage(page, longSide);
				lines.push(
					canvas
						? `Page ${page} drawn ${canvas.width}×${canvas.height} in ${ms(drawStart)}`
						: `Page ${page}: too slow to draw`,
				);
			}
		} catch (error) {
			lines.push(`loadPdfJs: FAILED (${error instanceof Error ? error.message : String(error)})`);
		} finally {
			await pages?.close();
		}

		// eslint-disable-next-line no-console -- a developer check
		console.log(`[Ob Reader] ${lines.join("\n")}`);
		this.show(lines, leaf, file);
	}

	// The Notice stays until clicked; check 2's two buttons are in it.
	private show(lines: string[], leaf: WorkspaceLeaf, file: TFile): void {
		const fragment = document.createDocumentFragment();
		const root = fragment.createDiv();
		for (const line of lines) root.createDiv({ text: line });
		const buttons = root.createDiv();
		buttons.createEl("button", { text: `Page ${LINK_PAGE}, new tab` }).addEventListener("click", () => {
			void this.plugin.app.workspace.openLinkText(`${file.path}#page=${LINK_PAGE}`, "", true);
		});
		buttons.createEl("button", { text: `Page ${LINK_PAGE}, this tab` }).addEventListener("click", () => {
			this.plugin.app.workspace.setActiveLeaf(leaf, { focus: true });
			void this.plugin.app.workspace.openLinkText(`${file.path}#page=${LINK_PAGE}`, "", false);
		});
		new Notice(fragment, 0);
	}
}

function ms(start: number): string {
	return `${Math.round(performance.now() - start)} ms`;
}

function unique(numbers: number[]): number[] {
	return [...new Set(numbers)];
}
