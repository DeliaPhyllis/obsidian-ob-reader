// The rules of ☰'s foldable Contents (可折叠的目录; stage 5 step 5a). No Obsidian here, so it's tested.
//
// Which lines show, and which are folded:
// - at first only the branch you're reading is open (the line you're in, and the lines above it);
// - a click on a line's arrow is yours: it stays as you left it while the book is open in this tab;
// - "Fold all" / "Unfold all" sets every line, and forgets your clicks.
// A line's key is its place in the list, "1.0.2" (the 3rd line in the 1st line of the 2nd one): names
// repeat in a book, and a .txt read again gets new line objects.

import type { ContentsItem } from "../books/foliate.ts";

// What you folded and unfolded, and where the list is scrolled. Kept while the same book is in the tab.
export interface ContentsFolds {
	all: boolean | null; // Unfold all (true), Fold all (false), or neither yet
	yours: Map<string, boolean>; // the arrows you clicked: open (true) or folded
	scrollTop: number; // how far the list is scrolled, for drawing it again
	shownAt: string | null; // the marked lines the list was last scrolled to
}

export function newFolds(): ContentsFolds {
	return { all: null, yours: new Map(), scrollTop: 0, shownAt: null };
}

// One line of ☰ as it's drawn.
export interface ContentsRow {
	item: ContentsItem;
	key: string;
	depth: number;
	foldable: boolean; // it has lines under it: it gets an arrow
	open: boolean;
	marked: boolean; // you're here, or in a line folded under it
}

// The lines that show now, from top to bottom. "isHere": is this line the one you're in?
export function contentsRows(items: readonly ContentsItem[], isHere: (item: ContentsItem) => boolean, folds: ContentsFolds): ContentsRow[] {
	const branch = new Set<ContentsItem>(); // the lines you're in, and the lines above them
	const findBranch = (item: ContentsItem): boolean => {
		// Every line under it is looked at, so no "||" that stops early.
		const under = item.children.map(findBranch).includes(true);
		if (!under && !isHere(item)) return false;
		branch.add(item);
		return true;
	};
	items.forEach(findBranch);

	const rows: ContentsRow[] = [];
	const add = (list: readonly ContentsItem[], depth: number, before: string) => {
		list.forEach((item, index) => {
			const key = `${before}${index}`;
			const foldable = item.children.length > 0;
			const open = foldable && (folds.yours.get(key) ?? folds.all ?? branch.has(item));
			rows.push({ item, key, depth, foldable, open, marked: isHere(item) || (foldable && !open && branch.has(item)) });
			if (open) add(item.children, depth + 1, `${key}.`);
		});
	};
	add(items, 0, "");
	return rows;
}

// A click on a line's arrow.
export function foldClicked(folds: ContentsFolds, row: ContentsRow): void {
	folds.yours.set(row.key, !row.open);
}

// The button above the list: folds everything if something is open, else unfolds everything.
export function foldAllClicked(folds: ContentsFolds, rows: readonly ContentsRow[]): void {
	folds.all = !anyOpen(rows);
	folds.yours.clear();
}

export function anyOpen(rows: readonly ContentsRow[]): boolean {
	return rows.some((row) => row.open);
}

// ☰ on the left: its width while you drag its line, in a tab this wide (all in pixels). Not under 180,
// and the page keeps at least 400 (styles.css has the same two limits).
export const CONTENTS_MIN = 180;
export const PAGE_MIN = 400;

export function contentsWidth(wanted: number, tabWidth: number): number {
	return Math.round(Math.max(CONTENTS_MIN, Math.min(wanted, tabWidth - PAGE_MIN)));
}

// The saved width from data.json; anything that isn't a usable number: null (the width at first).
export function contentsWidthFrom(saved: unknown): number | null {
	return typeof saved === "number" && Number.isFinite(saved) && saved >= CONTENTS_MIN ? Math.round(saved) : null;
}

// Where the list should be scrolled, so the marked line shows: in the middle the first time and when
// you moved to another line; else where you left it. "line" and "list": in the list's own pixels.
export function listScroll(
	folds: ContentsFolds,
	markedKeys: string,
	line: { top: number; height: number } | null,
	listHeight: number,
): number {
	if (!line || folds.shownAt === markedKeys) return folds.scrollTop;
	const first = folds.shownAt === null;
	folds.shownAt = markedKeys;
	const showsAlready = line.top >= folds.scrollTop && line.top + line.height <= folds.scrollTop + listHeight;
	if (!first && showsAlready) return folds.scrollTop;
	return Math.max(0, line.top - (listHeight - line.height) / 2);
}
