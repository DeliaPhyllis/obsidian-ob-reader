// A click on a book's link in a note (stage 4.9 step 4, spec §16): the book's own tab comes to the
// front, at the words; a book that isn't open opens in a new split beside the note. The note stays.
//
// Every click on a link in Obsidian (Reading view, Live Preview, Source mode, the properties, the
// command "Follow link under cursor") ends in Workspace.openLinkText. The patch (补丁, as in
// last-view-patch.ts) looks there first: a link to a book is handled here; everything else goes on
// to Obsidian unchanged. Checked with real clicks in Obsidian 1.16.2 (2027-01-01).
//
// PDF++ wraps the same function for its PDFs. The one that was loaded last is asked first, and
// whichever handles the click doesn't pass it on, so a click never opens a book twice.

import { type OpenViewState, type PaneType, type TFile, Workspace, type WorkspaceLeaf, parseLinktext } from "obsidian";
import { around } from "monkey-around";
import type ObReaderPlugin from "../main";
import { isShelfPdf, shelfOpenState } from "../pdf/pdf-open";
import { PDF_VIEW_TYPE } from "../pdf/pdf-tab";
import { isBookPath } from "../records/last-view";
import { type BookOpenIn, bookLinkAction, isPlainLinkClick } from "./book-link-rule";
import { tabOfBook } from "./book-tabs";
import { VIEW_TYPE_READER } from "./reader-view";

// Put the patch on. Returns the function that takes it off (for this.register).
export function patchBookLinks(plugin: ObReaderPlugin): () => void {
	return around(Workspace.prototype, {
		openLinkText(next) {
			return async function (
				this: Workspace,
				linktext: string,
				sourcePath: string,
				newLeaf?: PaneType | boolean,
				openViewState?: OpenViewState,
			) {
				try {
					const { path, subpath } = parseLinktext(linktext);
					const book = bookOfLink(plugin, path, sourcePath, newLeaf);
					if (book) {
						await openBookLink(plugin, book, subpath, openViewState);
						return;
					}
				} catch (error) {
					// Any surprise: Obsidian's own way.
					console.error("Ob Reader couldn't open the link to a book", error);
				}
				return next.call(this, linktext, sourcePath, newLeaf, openViewState);
			};
		},
	});
}

// The book this click is about, or null: Obsidian opens it. A PDF only when it's on the Shelf.
function bookOfLink(plugin: ObReaderPlugin, path: string, from: string, pane: unknown): TFile | null {
	const file = plugin.app.metadataCache.getFirstLinkpathDest(path, from);
	if (!file || !isPlainLinkClick(pane, from, file.path)) return null;
	return isBookPath(file.path) || isShelfPdf(plugin, file) ? file : null;
}

async function openBookLink(plugin: ObReaderPlugin, file: TFile, subpath: string, asked?: OpenViewState): Promise<void> {
	const { workspace } = plugin.app;
	const tab = tabOfBook(plugin.app, file.path);
	const atWords: OpenViewState = { ...asked, active: true, eState: { ...asked?.eState, subpath } };
	const action = bookLinkAction(tab && openIn(tab), subpath);
	if (!tab || action === "beside") {
		// Beside the tab used last in the main area or a window of its own: the note's tab. (A note in
		// the sidebar: beside what you read in the main area.)
		const how = subpath === "" ? { ...asked, ...shelfOpenState(plugin, file) } : atWords;
		await workspace.getLeaf("split", "vertical").openFile(file, how);
		return;
	}
	// Plain view: last-view-patch.ts sees the exact place and changes the Reader into Plain view.
	if (action === "plain") await tab.openFile(file, atWords);
	await workspace.revealLeaf(tab); // also loads a tab Obsidian hasn't loaded since its start
	workspace.setActiveLeaf(tab, { focus: true });
	if (action === "jump") tab.setEphemeralState({ subpath });
}

function openIn(tab: WorkspaceLeaf): BookOpenIn {
	const { type } = tab.getViewState();
	if (type === PDF_VIEW_TYPE) return "pdf";
	return type === VIEW_TYPE_READER ? "reader" : "plain";
}
