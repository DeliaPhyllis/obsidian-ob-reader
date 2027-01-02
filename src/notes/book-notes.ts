// Which notes belong to a book, asked from Obsidian's own list of links and properties (official:
// metadataCache). No note is read for it. Used by the Book details window and, since stage 4.9, by
// Plain view and the PDF tabs for the Painted highlights.

import { type App, type TFile, getLinkpath, parseLinktext } from "obsidian";
import { type Highlight, type HighlightColor, highlightOf, readHighlightColor } from "./highlight-colors";

// Every note (a file other than the book) with a link to "path", newest first.
export function notesLinkingTo(app: App, path: string): TFile[] {
	const notes: TFile[] = [];
	for (const [source, targets] of Object.entries(app.metadataCache.resolvedLinks)) {
		if (source === path || targets[path] === undefined) continue;
		const note = app.vault.getFileByPath(source);
		if (note !== null) notes.push(note);
	}
	return notes.sort((a, b) => b.stat.ctime - a.stat.ctime || a.path.localeCompare(b.path));
}

// Ob Reader's own notes for this book (Excerpt notes and Book notes): their ResourceLink property
// leads to it. Notes you linked by hand aren't among them.
export function ownNotes(app: App, path: string): TFile[] {
	return notesLinkingTo(app, path).filter((note) => {
		const links = app.metadataCache.getFileCache(note)?.frontmatterLinks ?? [];
		return links.some((link) => link.key === "ResourceLink" && leadsTo(app, link.link, note, path));
	});
}

// Stage 4.9 (spec §2): the highlights of this book, one for each note that is painted. Oldest first,
// so that the newest one is painted last, on top. "placeIn": bookWordsIn, or pdfWordsIn for a PDF.
export function bookHighlights<Place>(app: App, path: string, placeIn: (subpaths: readonly string[]) => Place | null): Highlight<Place>[] {
	const highlights: Highlight<Place>[] = [];
	for (const note of ownNotes(app, path)) {
		const cache = app.metadataCache.getFileCache(note);
		const links = (cache?.links ?? []).filter((link) => leadsTo(app, link.link, note, path));
		const facts = {
			path: note.path,
			properties: cache?.frontmatter,
			isOfBook: true,
			subpaths: links.map((link) => parseLinktext(link.link).subpath),
		};
		const highlight = highlightOf(facts, placeIn);
		if (highlight) highlights.push({ ...highlight, color: colorOfNote(app, note) });
	}
	return highlights.reverse();
}

// Colors picked in the small box that Obsidian's list doesn't know yet, by the note's path: every open
// book shows them already (spec §9: paint first, then write).
const comingColors = new Map<string, { color: HighlightColor }>();

// This note's color is being written. Gives back what to call when that's over: Obsidian's list counts
// again. (That gives false when a newer color is on its way for the note: then nothing changes.)
export function colorOnItsWay(path: string, color: HighlightColor): () => boolean {
	const coming = { color };
	comingColors.set(path, coming);
	return () => comingColors.get(path) === coming && comingColors.delete(path);
}

// The note's color now: the one just picked, else its HighlightColor.
export function colorOfNote(app: App, note: TFile): HighlightColor {
	return comingColors.get(note.path)?.color ?? readHighlightColor(app.metadataCache.getFileCache(note)?.frontmatter?.HighlightColor);
}

// Does this link, written in "note", lead to the file "path"?
function leadsTo(app: App, link: string, note: TFile, path: string): boolean {
	return app.metadataCache.getFirstLinkpathDest(getLinkpath(link), note.path)?.path === path;
}
