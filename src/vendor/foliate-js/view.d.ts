// Ob Reader's own TypeScript types (类型) for foliate-js's view.js. Not part of foliate-js.
// foliate-js is plain JavaScript with no types, so this file tells TypeScript what the parts
// Ob Reader uses look like. Only src/foliate.ts (the facade) imports view.js.
// TypeScript reads this file instead of view.js; esbuild still builds view.js itself.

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

// A book, as makeBook gives it.
export interface FoliateBook {
	sections: unknown[];
	metadata?: { title?: unknown; language?: string | string[] };
	rendition?: { layout?: string; spread?: string };
	// EPUB only: where the "load" and "data" messages come from.
	transformTarget?: EventTarget;
	destroy?(): void;
}

// The part that draws the pages: <foliate-paginator> for books, <foliate-fxl> for comics.
export interface FoliateRenderer extends HTMLElement {
	// Books only: CSS put into every page (section) of the book.
	setStyles?(styles: string | [string, string]): void;
}

// The <foliate-view> element.
export interface FoliateView extends HTMLElement {
	book?: FoliateBook;
	renderer?: FoliateRenderer;
	open(book: FoliateBook): Promise<void>;
	init(options: { lastLocation?: unknown; showTextStart?: boolean }): Promise<void>;
	close(): void;
}

// Opens a book file. Throws when the file is empty, isn't a zip, or is a broken book.
export function makeBook(file: File): Promise<FoliateBook>;
