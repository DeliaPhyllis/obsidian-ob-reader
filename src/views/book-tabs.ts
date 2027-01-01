// The tab where a book is open already (the human's rule, 2027-01-01: what is open isn't opened twice,
// its tab comes to the front). Used by a click on a book on the Shelf.

import type { App, WorkspaceLeaf } from "obsidian";
import { PDF_VIEW_TYPE } from "../pdf/pdf-tab";
import { VIEW_TYPE_PLAIN } from "./plain-view";
import { VIEW_TYPE_READER } from "./reader-view";

// Plain view, the Reader, and Obsidian's own PDF view.
const BOOK_VIEWS = [VIEW_TYPE_PLAIN, VIEW_TYPE_READER, PDF_VIEW_TYPE];

// null: this book isn't open in any tab. (getViewState also knows the file of a tab Obsidian hasn't
// loaded yet, after a start.)
export function tabOfBook(app: App, path: string): WorkspaceLeaf | null {
	const tabs = BOOK_VIEWS.flatMap((type) => app.workspace.getLeavesOfType(type));
	return tabs.find((leaf) => leaf.getViewState().state?.file === path) ?? null;
}
