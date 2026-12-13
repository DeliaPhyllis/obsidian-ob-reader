// Books Not in this vault coming back (stage 4.6, spec §4, §5): the matching rules, with no
// Obsidian, so the tests can check them (tests/away.test.ts).
//
// A book file appears in the vault (at start, Obsidian's "create", or "modify" while a big copy
// grows). Which grey book is it, if any?
// - the same file name, with its type ("Batman - Year One.cbz"); capitals don't count, and the
//   folder doesn't matter;
// - the same size, to the byte (the grey book's "shelf.size"); a grey book with no size saved
//   (missing before 4.6 saved sizes) matches by name alone;
// - a file that's a Shelf book already, or has a grey record itself, is never matched;
// - two grey books match: the one that went missing last (the newest "deletedOn") comes back.

import type { FileRecords } from "../records/file-records";
import { isAwayBook } from "./shelf.ts";

// The file name at the end of a path, with its type ("Comics/Batman.cbz" → "Batman.cbz").
export function nameOf(path: string): string {
	return path.slice(path.lastIndexOf("/") + 1);
}

// The file's type, without capitals ("Batman.CBZ" → "cbz"); "" when it has none.
function typeOf(name: string): string {
	const dot = name.lastIndexOf(".");
	return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

// Which grey book is the file at "path" with "size" bytes? Its old path, or null.
// "bookTypes": the book file types ("epub", "cbz", "txt"); any other file never matches.
export function awayMatch(records: FileRecords, path: string, size: number, bookTypes: readonly string[]): string | null {
	const name = nameOf(path).toLowerCase();
	if (!bookTypes.includes(typeOf(name))) return null;
	// Already a Shelf book (or a grey one, waiting for its own file at this path): not a candidate.
	if (records[path]?.shelf !== undefined) return null;
	let best: string | null = null;
	let bestDay = "";
	for (const [oldPath, record] of Object.entries(records)) {
		if (!isAwayBook(record) || nameOf(oldPath).toLowerCase() !== name) continue;
		const saved = record.shelf?.size;
		if (saved !== undefined && saved !== size) continue;
		const day = record.deletedOn ?? "";
		// The newest day wins; on the same day, the first path A → Z (so it's always the same one).
		if (best === null || day > bestDay || (day === bestDay && oldPath < best)) {
			best = oldPath;
			bestDay = day;
		}
	}
	return best;
}

// "Find the file…" (spec §5): ask "Use it anyway?" when the picked file's size isn't the one saved.
// A grey book with no size saved never asks.
export function sizeDiffers(records: FileRecords, oldPath: string, size: number): boolean {
	const saved = records[oldPath]?.shelf?.size;
	return saved !== undefined && saved !== size;
}

// "Find the file…" (spec §5): may this file be picked for the grey book at "oldPath"? The same
// type, and not a Shelf book or another grey book's path.
export function canPick(records: FileRecords, oldPath: string, path: string): boolean {
	return typeOf(nameOf(path)) === typeOf(nameOf(oldPath)) && records[path]?.shelf === undefined;
}
