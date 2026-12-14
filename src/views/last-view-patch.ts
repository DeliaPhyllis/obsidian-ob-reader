// The patch (补丁, monkey patch) that makes a book file open in the view used last (stage 3, spec §9;
// research 06 way 5).
//
// Every way of opening a file in Obsidian ends in one of its own methods: a tab's setViewState
// (设置视图状态), "this tab now shows view type X with file Y". Clicks in the file list, links,
// Ctrl-click, the Quick switcher, a Shelf card, Back/Forward and the tabs Obsidian brings back when
// it starts all reach it. The patch wraps that method: before it runs, if the tab is about to show a
// book file in one of our two views (the Reader or Plain view), it puts in the view used last
// (records/last-view.ts). Then Obsidian goes on as always. So Obsidian only ever builds the right
// view, and the other one never shows for a moment (no flash, 闪一下).
//
// Kanban and Excalidraw do the same for their own views. "around" comes from the small library
// monkey-around (ISC license): it wraps the method, and gives back a function that takes the wrapper
// off again. main.ts hands that function to this.register(...), so the patch is gone when Ob Reader
// stops or Hot-Reload loads it again (never wrapped twice).
//
// Notes (.md) and every other view type pass through unchanged: the Reader also shows notes, and
// they don't follow the view used last (spec §17).
//
// Stage 4.8 (spec §2.2): a link to an exact place in a book (`[[Book.epub#obr=…]]`) always opens
// Plain view, whatever the view used last: Obsidian hands the `#obr=…` part along as "subpath".

import { type ViewState, WorkspaceLeaf } from "obsidian";
import { around } from "monkey-around";
import { type BookView, isBookPath } from "../records/last-view";
import { isBookPlaceSubpath } from "../notes/exact-place";

// Our two view types for book files, by view.
export interface BookViewTypes {
	reader: string;
	plain: string;
}

// Put the patch on. "viewFor" says which view a book file opens in now. Returns the function that
// takes the patch off (for this.register).
export function patchOpening(types: BookViewTypes, viewFor: (path: string) => BookView): () => void {
	return around(WorkspaceLeaf.prototype, {
		setViewState(next) {
			return function (this: WorkspaceLeaf, viewState: ViewState, eState?: unknown) {
				return next.call(this, withViewUsedLast(viewState, types, viewFor, eState), eState);
			};
		},
	});
}

// The view state Obsidian asked for, with the type changed if it's a book file in one of our views.
// An `#obr=` link (eState's subpath): Plain view.
function withViewUsedLast(
	viewState: ViewState,
	types: BookViewTypes,
	viewFor: (path: string) => BookView,
	eState: unknown,
): ViewState {
	const path = viewState.state?.file;
	const ours = viewState.type === types.reader || viewState.type === types.plain;
	if (!ours || typeof path !== "string" || !isBookPath(path)) return viewState;
	const exactPlace = isBookPlaceSubpath((eState as { subpath?: unknown } | null | undefined)?.subpath);
	const type = exactPlace ? types.plain : types[viewFor(path)];
	return type === viewState.type ? viewState : { ...viewState, type };
}
