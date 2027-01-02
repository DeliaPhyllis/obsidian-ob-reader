// Page bookmarks in Shelf PDFs (stage 4.8 step 4, spec §6.2): 🔖 and ☰ in the PDF tab's top bar, next
// to the Page text button, only on a Shelf PDF (as stage 4.7's button): "🔖 ☰ Aa [Page text] ⋮".
//
// - Aa (stage 4.9 step 5) has the one switch "Show highlights", as in a book's Aa panel.
// - 🔖 is filled when the page on screen has a page bookmark. A click adds one ("Page 40"), or
//   removes the page's own. Also the command "Add or remove a page bookmark" (main.ts).
// - ☰ opens a small panel under it with the PDF's page bookmarks, the same rows as Plain view's ☰
//   Bookmarks part (✎ rename, ✕ remove; a click goes there with Obsidian's own "#page=N" link part,
//   as the Shelf opens a PDF at your page, stage 4.7). Also the command "Show page bookmarks".
//   (Changed while checking step 4, the human's choice: the plan's right-click menu and "Edit page
//   bookmarks…" box were hard to find. This ☰ is Ob Reader's, not the PDF view's own sidebar button.)
// - The page on screen comes from pdf-tab.ts (the only file that reads Obsidian's PDF internals):
//   whenPdfPageKnown first (a PDF opened by a link loads after it's "ready", step 3), then its page
//   changes. Unknown (a later Obsidian changed its insides): 🔖 stays empty, and a click says so.
//
// The list itself (Files.json, records/page-bookmarks.ts) is the same for all four book kinds.

import { ItemView, Notice, type TFile, type View, type WorkspaceLeaf } from "obsidian";
import type ObReaderPlugin from "../main";
import type { BookSettings } from "../settings";
import { compareCfi } from "../books/foliate";
import { type PageBookmark, bookmarkKey, bookmarksOnPage, removePageBookmark, renamePageBookmark, togglePageBookmark } from "../records/page-bookmarks";
import { type BookmarkRow, HeaderPanel, drawBookmarkRows, drawPdfLook } from "../views/plain-panels";
import { shelfTime } from "../shelf/shelf";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";
import { PDF_VIEW_TYPE, onPdfPageChange, pdfViewIn, readPdfPage, whenPdfPageKnown } from "./pdf-tab";
import { isShelfPdf } from "./pdf-open";
import { pdfPageSubpath, pdfPlace } from "./pdf-progress";

// A PDF tab's own 🔖, ☰ and Aa, and their panels (made once per view; shown only while it shows a Shelf PDF).
interface TabParts {
	bookmarkIcon: HTMLElement;
	listIcon: HTMLElement;
	panel: HeaderPanel; // ☰'s
	lookIcon: HTMLElement;
	lookPanel: HeaderPanel;
}

export class PdfBookmarks {
	private parts = new Map<View, TabParts>();
	// The Shelf PDF tabs followed now (their page on screen).
	private tabs = new Map<WorkspaceLeaf, PdfTabBookmarks>();

	constructor(private readonly plugin: ObReaderPlugin) {
		const { workspace } = plugin.app;
		workspace.onLayoutReady(() => this.look());
		plugin.registerEvent(workspace.on("file-open", () => this.look()));
		plugin.registerEvent(workspace.on("layout-change", () => this.look()));
		// Ob Reader stops (Hot-Reload): 🔖, ☰ and Aa leave Obsidian's PDF tabs, and the listeners go.
		plugin.register(() => {
			this.parts.forEach((parts) => {
				parts.panel.close();
				parts.bookmarkIcon.remove();
				parts.listIcon.remove();
				parts.lookPanel.close();
				parts.lookIcon.remove();
			});
			this.parts.clear();
			this.tabs.forEach((tab) => tab.stop());
			this.tabs.clear();
		});
	}

	// Every PDF tab gets 🔖, ☰ and Aa once, shown only on a Shelf PDF; Shelf PDF tabs are followed (also
	// called when the Shelf or a book's page bookmarks change: then 🔖 and the panel are drawn again).
	look(): void {
		this.parts.forEach((parts, view) => {
			if (!parts.bookmarkIcon.isConnected) this.parts.delete(view);
		});
		const seen = new Set<WorkspaceLeaf>();
		for (const leaf of this.plugin.app.workspace.getLeavesOfType(PDF_VIEW_TYPE)) {
			const view = pdfViewIn(leaf);
			if (!(view instanceof ItemView)) continue; // Obsidian's PDF view is a file view (an ItemView)
			const parts = this.partsOf(view);
			const file = fileOf(view);
			const shelf = file !== null && isShelfPdf(this.plugin, file);
			parts.bookmarkIcon.toggle(shelf);
			parts.listIcon.toggle(shelf);
			parts.lookIcon.toggle(shelf);
			if (!file || !shelf) {
				parts.panel.close();
				parts.lookPanel.close();
				continue;
			}
			seen.add(leaf);
			let tab = this.tabs.get(leaf);
			if (!tab || tab.view !== view || tab.file !== file) {
				tab?.stop();
				tab = new PdfTabBookmarks(this.plugin, view, file, parts);
				this.tabs.set(leaf, tab);
			}
			tab.show();
		}
		this.tabs.forEach((tab, leaf) => {
			if (seen.has(leaf)) return;
			tab.stop();
			this.tabs.delete(leaf);
		});
	}

	// addAction puts each new icon to the LEFT of the ones before it: Aa first, then ☰, then 🔖.
	private partsOf(view: ItemView): TabParts {
		const made = this.parts.get(view);
		if (made) return made;
		const lookIcon = view.addAction(ICONS.look, TEXTS.settingsHighlights, () => parts.lookPanel.toggle());
		const listIcon = view.addAction(ICONS.contents, TEXTS.bookmarksPanel, () => parts.panel.toggle());
		const bookmarkIcon = view.addAction(ICONS.pageBookmark, TEXTS.pageBookmarkAdd, () => this.tabs.get(view.leaf)?.toggle());
		bookmarkIcon.addClass("ob-reader-bookmark-icon");
		const panel = new HeaderPanel(view.containerEl, listIcon, (panelEl) => this.tabs.get(view.leaf)?.drawPanel(panelEl));
		const { settings } = this.plugin;
		const lookPanel = new HeaderPanel(view.containerEl, lookIcon, (panelEl) => drawPdfLook(panelEl, settings.books, (changed) => void this.changeLook(changed)));
		const parts: TabParts = { bookmarkIcon, listIcon, panel, lookIcon, lookPanel };
		this.parts.set(view, parts);
		return parts;
	}

	// Aa: as in Plain view (every open book and PDF follows at once).
	private async changeLook(changed: Partial<BookSettings>): Promise<void> {
		Object.assign(this.plugin.settings.books, changed);
		await this.plugin.saveSettings();
		this.plugin.applyBookSettings();
	}

	// The switch was clicked somewhere: an open Aa panel shows it.
	applySettings(): void {
		this.parts.forEach((parts) => parts.lookPanel.redraw());
	}

	// The commands: does this tab (the one used last) show a Shelf PDF?
	hasPdf(leaf: WorkspaceLeaf): boolean {
		return this.tabs.has(leaf);
	}

	// "Add or remove a page bookmark" in a Shelf PDF tab.
	toggle(leaf: WorkspaceLeaf): void {
		this.tabs.get(leaf)?.toggle();
	}

	// "Show page bookmarks" in a Shelf PDF tab: ☰'s panel.
	showList(leaf: WorkspaceLeaf): void {
		this.tabs.get(leaf)?.openPanel();
	}
}

// One PDF tab showing a Shelf PDF: its page on screen, and what 🔖 and ☰ do there.
class PdfTabBookmarks {
	private page: number | null = null;
	private pages = 0;
	private stopListening: (() => void) | null = null;
	private stopped = false;
	// The panel's rows as drawn (drawn again only when they change, so a name being typed stays).
	private drawn = "";

	constructor(
		private readonly plugin: ObReaderPlugin,
		readonly view: ItemView,
		readonly file: TFile,
		private readonly parts: TabParts,
	) {
		void this.listen();
	}

	// The page is known once the PDF has loaded (whenPdfPageKnown), then each page change.
	private async listen(): Promise<void> {
		const known = await whenPdfPageKnown(this.view);
		if (this.stopped || !known) return;
		this.page = known.page;
		this.pages = known.pages;
		this.show();
		this.stopListening = onPdfPageChange(this.view, (page) => {
			this.page = page;
			this.show();
		});
	}

	stop(): void {
		this.stopped = true;
		this.stopListening?.();
		this.stopListening = null;
		this.parts.panel.close();
		this.parts.bookmarkIcon.removeClass("is-filled");
		this.parts.bookmarkIcon.setAttr("aria-label", TEXTS.pageBookmarkAdd);
	}

	private list(): PageBookmark[] {
		return this.plugin.fileRecords.pageBookmarks(this.file.path);
	}

	private save(list: PageBookmark[]): void {
		this.plugin.fileRecords.setPageBookmarks(this.file.path, list); // shelfChanged → look() → show()
	}

	// The page on screen now (asked again: a page change may not have been heard yet).
	private pageNow(): number | null {
		const read = readPdfPage(this.view);
		if (read) {
			this.page = read.page;
			this.pages = read.pages;
		}
		return read?.page ?? this.page;
	}

	private rows(): BookmarkRow[] {
		const list = this.list();
		const page = this.page;
		const onPage = page === null ? [] : bookmarksOnPage(list, { kind: "pages", first: page, last: page }, compareCfi);
		return list.map((bookmark) => ({ key: bookmarkKey(bookmark), label: bookmark.label, current: onPage.includes(bookmark) }));
	}

	// 🔖 filled or not; the open panel drawn again if its rows changed.
	show(): void {
		if (this.stopped) return;
		const rows = this.rows();
		const filled = rows.some((row) => row.current);
		this.parts.bookmarkIcon.toggleClass("is-filled", filled);
		this.parts.bookmarkIcon.setAttr("aria-label", filled ? TEXTS.pageBookmarkRemove : TEXTS.pageBookmarkAdd);
		if (this.parts.panel.isOpen && JSON.stringify(rows) !== this.drawn) this.parts.panel.redraw();
	}

	// A click on 🔖: this page gets one, or loses its own.
	toggle(): void {
		const page = this.pageNow();
		if (page === null) {
			new Notice(TEXTS.pageBookmarkNoPage);
			return;
		}
		const bookmark: PageBookmark = {
			page,
			fraction: Math.round(pdfPlace(page, this.pages, false).fraction * 10000) / 10000,
			label: TEXTS.pageTextPageName(page),
			added: shelfTime(new Date()),
		};
		this.save(togglePageBookmark(this.list(), { kind: "pages", first: page, last: page }, bookmark, compareCfi).list);
	}

	// ☰'s panel: the rows, as in Plain view's Bookmarks part.
	drawPanel(panelEl: HTMLElement): void {
		this.pageNow();
		const rows = this.rows();
		this.drawn = JSON.stringify(rows);
		panelEl.addClass("ob-reader-contents-panel");
		drawBookmarkRows(panelEl, rows, {
			go: (key) => {
				this.parts.panel.close();
				this.goTo(key);
			},
			rename: (key, label) => this.save(renamePageBookmark(this.list(), key, label)),
			remove: (key) => this.save(removePageBookmark(this.list(), key)),
		});
	}

	openPanel(): void {
		this.parts.panel.open();
	}

	// The PDF goes to the page bookmark's page: Obsidian's own "#page=N" link part, handed to the
	// tab (setEphemeralState, official), as a link to the same PDF does. Never past the last page.
	private goTo(key: string): void {
		const page = this.list().find((bookmark) => bookmarkKey(bookmark) === key)?.page;
		if (page === undefined) return;
		const last = this.pages > 0 ? this.pages : page;
		this.view.setEphemeralState({ subpath: pdfPageSubpath(Math.min(page, last)) });
	}
}

function fileOf(view: View): TFile | null {
	return (view as View & { file?: TFile | null }).file ?? null;
}
