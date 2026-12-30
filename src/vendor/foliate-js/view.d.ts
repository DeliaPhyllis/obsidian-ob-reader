// Ob Reader's own TypeScript types (类型) for foliate-js's view.js. Not part of foliate-js.
// foliate-js is plain JavaScript with no types, so this file tells TypeScript what the parts
// Ob Reader uses look like. Only src/books/foliate.ts (the facade) imports view.js.
// TypeScript reads this file instead of view.js; esbuild still builds view.js itself.

import type { Overlayer } from "./overlayer.js";

// What a "load" or "data" message from a book's loader carries (epub.js, class Loader).
// Ob Reader uses these two to block book scripts (spec §14.3).
export interface FoliateLoadDetail {
	type: string; // the file's type, such as "application/javascript"
	isScript: boolean;
	allow: boolean | Promise<boolean>; // set to false: the file isn't loaded
}
export interface FoliateDataDetail {
	readonly name: string; // the file's path inside the EPUB
	type: string | Promise<string>; // such as "application/xhtml+xml"
	data: unknown; // the file's text (a string) or its bytes, maybe still on its way (a Promise)
}

// One entry of a book's contents list (目录). foliate gives each entry a number ("id") too.
export interface FoliateTocItem {
	label?: unknown; // the chapter's name, usually a string
	href?: unknown; // where it points to, usually a string
	subitems?: FoliateTocItem[] | null; // its sub-chapters
}

// One section of a book: a piece foliate loads into its own iframe (a page of the book).
export interface FoliateSection {
	// linear: "no" = not in the reading order (the EPUB's spine), which next/prev skip.
	linear?: string;
	id?: unknown; // its name inside the book (the contents list points to it)
	size?: number; // how big it is: the % is weighted by each section's size
	load?(): string | Promise<string>; // its page's address (a blob: URL), made when it's needed
	unload?(): void; // the page is no longer shown: its address can be freed
	// EPUB only (stage 3): the section's page, read from the zip with DOMParser, never shown. Its
	// scripts can't run, as long as nothing from it is put into Obsidian's page (research 09 §2).
	createDocument?(): Promise<Document>;
}

// A book, as makeBook gives it, or as Ob Reader makes one itself from a .txt (a fake book).
export interface FoliateBook {
	sections: FoliateSection[];
	metadata?: { title?: unknown; language?: string | string[] };
	toc?: FoliateTocItem[] | null; // the contents list (the EPUB's nav or NCX)
	rendition?: { layout?: string; spread?: string };
	// A comic's direction: "rtl" (right to left, a manga) or "ltr" (fixed-layout.js reads it).
	dir?: string;
	// EPUB only: where the "load" and "data" messages come from.
	transformTarget?: EventTarget;
	// A link or a contents entry ("part-2#x") → its section's number.
	resolveHref?(href: string): { index: number; anchor?: unknown };
	// The two helpers foliate needs for the % and the chapter you're in: an address → [the
	// section's name, the place inside it], and that place's element in the section's page.
	splitTOCHref?(href: unknown): [unknown, unknown];
	getTOCFragment?(doc: Document, fragment: unknown): Node | null;
	isExternal?(href: string): boolean;
	// EPUB only (stage 3): a file inside the book, as text ("OEBPS/ch3.xhtml").
	loadText?(path: string): Promise<string | null>;
	destroy?(): void;
}

// The part that draws the pages: <foliate-paginator> for books, <foliate-fxl> for comics.
// Its attribute "flow" is "paginated" (turning pages) or "scrolled" (paginator.js).
// It sends "relocate" with FoliateRendererRelocateDetail (the reason for the move).
export interface FoliateRenderer extends HTMLElement {
	// Books only: CSS put into every page (section) of the book.
	setStyles?(styles: string | [string, string]): void;
	next(): Promise<void>;
	prev(): Promise<void>;
	// On the first page of the first section / the last page of the last one (paginator.js).
	// While scrolling, these are only "near" the top or bottom; foliate.ts adds the exact check.
	readonly atStart: boolean;
	readonly atEnd: boolean;
	// Books only (paginator.js): scrolling? And where the section is, in pixels.
	readonly scrolled?: boolean;
	readonly start?: number; // how far down the section the screen starts
	readonly end?: number; // … and ends
	readonly viewSize?: number; // the height (scrolling) of the whole section
	readonly size?: number; // the screen's height (scrolling) or width (turning pages)
	// Books, turning pages: one header per page (book) side by side (1 or 2). null while scrolling.
	readonly heads?: unknown[] | null;
	// Stage 4.8: the sections loaded now, each its own document (paginator.js: one).
	// Stage 4.9: and the layer over its page (overlayer.js); none in a comic.
	getContents?(): { doc: Document; index: number; overlayer?: Overlayer }[];
}

// The renderer's "relocate": why the place changed. "page" (next/prev, turning pages),
// "scroll" (you scrolled), null (next/prev while scrolling), "snap" (a touch swipe),
// "navigation" (a jump, or the opening), "anchor" (a new layout), "selection".
export interface FoliateRendererRelocateDetail {
	reason?: string | null;
	index?: number; // the section (a comic: the page) now on screen
	// Books: the text on screen (paginator.js's visible range, 可见范围), from the first visible
	// character to the last, in the section's own document. With Two pages, both pages.
	range?: Range | null;
}

// The view's "relocate" (also kept in view.lastLocation).
export interface FoliateLocation {
	fraction?: number; // how far into the whole book (0–1)
	tocItem?: FoliateTocItem | null; // the contents list entry you're in (the same object as in book.toc)
	cfi?: string;
}

// The view's "load": one section (a page of the book) loaded into its iframe.
export interface FoliatePageDetail {
	doc: Document;
	index: number;
}
// The view's "link" (a place in the book) and "external-link" (a web address). Both can be
// cancelled with preventDefault(); then foliate doesn't follow the link.
export interface FoliateLinkDetail {
	href: string;
}
export interface FoliateExternalLinkDetail {
	href_: string; // the address as the book wrote it
}

// The <foliate-view> element.
export interface FoliateView extends HTMLElement {
	book?: FoliateBook;
	renderer?: FoliateRenderer;
	lastLocation?: FoliateLocation | null;
	open(book: FoliateBook): Promise<void>;
	init(options: { lastLocation?: unknown; showTextStart?: boolean }): Promise<void>;
	close(): void;
	next(): Promise<void>;
	prev(): Promise<void>;
	goTo(target: unknown): Promise<unknown>;
	// A place (a CFI, a section number, { fraction }, a link) → its section's number. Returns
	// nothing (and writes the error in the console) when the place can't be found.
	// Stage 4.9: for a CFI also "anchor", which finds the place in that section's page.
	resolveNavigation(target: unknown): { index?: number; anchor?: (doc: Document) => unknown } | null | undefined;
	goToFraction(fraction: number): Promise<void>;
	// Stage 4.8 (the exact place): the CFI of a range in a section; the contents list entry a range
	// is in; going to a place and selecting it there (errors are caught and written in the console);
	// removing the selection from every loaded section.
	getCFI(index: number, range?: Range): string;
	getProgressOf(index: number, range?: Range): { tocItem?: FoliateTocItem | null };
	select(target: unknown): Promise<void>;
	deselect(): void;
}

// Opens a book file. Throws when the file is empty, isn't a zip, or is a broken book.
export function makeBook(file: File): Promise<FoliateBook>;
