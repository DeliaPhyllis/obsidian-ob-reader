// The facade (门面) for foliate-js: the ONLY file in Ob Reader that talks to foliate-js
// (spec §14.1). foliate-js is someone else's code, copied into src/vendor/foliate-js/
// (vendoring, 拷贝进插件). The rest of Ob Reader only uses what this file offers, so a later
// update of foliate-js touches this one file.

import {
	type FoliateBook,
	type FoliateDataDetail,
	type FoliateExternalLinkDetail,
	type FoliateLinkDetail,
	type FoliateLoadDetail,
	type FoliatePageDetail,
	type FoliateRendererRelocateDetail,
	type FoliateSection,
	type FoliateTocItem,
	type FoliateView,
	makeBook,
} from "../vendor/foliate-js/view.js";
import * as CFI from "../vendor/foliate-js/epubcfi.js";
import { scaleFontSizes } from "./book-css";
import { chapterName } from "./plain-moving";
import { type TxtBook, sectionHtml } from "./txt-book";
import type { BookPiece } from "../reader/book-blocks";
import type { CbzComic } from "./cbz-loader";
import type { Shown, ShownBook, TextPoint } from "../records/plain-reading";
import {
	type ShownPages,
	atComicEnd,
	atComicStart,
	comicBarFraction,
	comicPageAt,
	pagesToLoadEarly,
	pagesToUnload,
	shownPages,
} from "./comic-pages";
import { drawHighlight, pieceRects, textPieces, wordsAsShown, wordsOnly } from "./highlight-paint";
import { wordsCheck } from "../notes/exact-place";
import { type ComicZoom, type Rect, FIT, keepInside, moveZoom, wheelZoomFactor, zoomAround } from "./comic-zoom";

// If opening a book (or a jump) takes longer than this, something is stuck (research 05 §8:
// foliate waits forever for a page that never loads), and Plain view says so.
const TIME_LIMIT_SECONDS = 10;

// The mouse moved farther than this between press and release: a drag, not a click (pixels).
const DRAG_PX = 4;

// Why a book couldn't be opened. texts.ts turns it into words.
export type BookProblem =
	| { kind: "empty" } // the file has nothing in it
	| { kind: "broken"; extension: string } // not a zip, or a broken book inside
	| { kind: "time-limit"; seconds: number } // still not open after 10 seconds
	| { kind: "no-pictures" } // a comic (a zip) with no pictures in it
	| { kind: "other"; message: string }; // anything else: foliate's own words

export class BookOpenError extends Error {
	constructor(
		readonly problem: BookProblem,
		readonly cause?: unknown,
	) {
		super(problem.kind);
	}
}

// Any error → the problem to show.
export function problemOf(error: unknown): BookProblem {
	if (error instanceof BookOpenError) return error.problem;
	return { kind: "other", message: error instanceof Error ? error.message : String(error) };
}

// A real move (spec §1 "Words"): something YOU did. "turn": a page turn or a scroll (button, key,
// wheel, scroll bar). "jump": a move that skips text (the Progress line's bar, a link).
// foliate moving by itself (the first place on opening, a new layout after a resize) is none.
// Steps 3 and 12 (the Bookmark, the Reading log) use this.
export type BookMove = "turn" | "jump";

// Where the book is now, sent after every move (foliate's "relocate").
export interface BookPlace {
	fraction: number; // how far into the whole book (0–1), weighted by each section's size
	cfi: string | null; // the exact place (a CFI, EPUB 定位符), for the Bookmark (spec §11)
	chapter: unknown; // the name of the chapter you're in (the contents list), if any
	atStart: boolean; // on the very first page (the top of the first section, while scrolling)
	atEnd: boolean; // on the very last page (the bottom of the last section)
	move: BookMove | null; // the real move that brought it here, or null
	comic: ComicPlace | null; // a comic: which pages (comic) show. null: a book
	// What's on screen, for the Reading log (plain-reading.ts, spec §12.4). null: not known (a
	// book whose text on screen couldn't be read).
	shown: Shown | null;
}

// Where a comic is now (spec §8.4, §8.6). Page numbers start at 0 here (the cover is 0).
export interface ComicPlace {
	shown: ShownPages; // the page or the pair on screen
	total: number; // how many pages the comic has
	image: string; // the first shown page's picture name, for the Bookmark
	rightToLeft: boolean; // the comic's direction: ← goes to the next page
}

// One entry of the book's own contents list (目录, spec §5), for the ☰ panel.
export interface ContentsItem {
	label: string; // "Chapter III. A Caucus-Race"
	href: string | null; // where it jumps to; null: a heading with no place of its own
	children: ContentsItem[]; // its sub-chapters
}

// The contents list, and the chapter you're in now (null: before the first one, or none).
export interface BookContents {
	items: ContentsItem[];
	current: ContentsItem | null;
	// Stage 3 (the Reader's ☰, spec §7): more lines marked as "you're here" (a joined Chapter's lines).
	marked?: ContentsItem[];
	// Stage 3.5 (the Reader's ☰, spec §11): the lines that get ✓ (read, with 0 New Words).
	done?: ReadonlySet<ContentsItem>;
}

// Stage 4.8 (spec §2.2, §3.1): words selected in a book's page.
export interface BookSelection {
	text: string; // the words, as the browser gives them (line breaks kept)
	cfi: string; // their exact place (a CFI, foliate's own)
	chapter: string | null; // the deepest contents entry holding them (☰), if any
	fraction: number; // how far into the whole book the page on screen is (0–1): "near the words"
	// Where they are on screen, in the Obsidian window's own numbers (for step 2's 📝). null: unknown.
	rect: ScreenRect | null;
	// Step 2: are some of the words on the page on screen now? (A page you turned past keeps its
	// selection, just beside the tab: hidden, but inside the tab's width.)
	onScreen: boolean;
}
// Stage 4.8 step 4 (spec §6.1): the page of a book on screen, for page bookmarks (not a comic).
export interface BookPageOnScreen {
	start: string; // the CFI where the text on screen starts
	end: string; // … and where it ends
	chapter: string | null; // the deepest contents entry you're in (☰), if any
	text: string; // the text on screen, its start (for a page bookmark's first words)
	fraction: number; // how far into the whole book (0–1)
}

// Stage 4.9 (spec §5): one note's words, to paint in the book.
export interface BookHighlight {
	key: string; // which note it is (its path); two notes on the same words are two highlights
	cfi: string; // the exact place of the words
	words: string | null; // their fingerprint (notes/exact-place.ts); null: the place is trusted
	color: string; // "#ffd000"
}

export interface ScreenRect {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

// Pages (spec §6): 1 = One page, 2 = Two pages side by side (only when the tab is wider than tall).
export type BookPages = 1 | 2;

// How a comic shows (spec §8.3): its direction (that comic's own), and Pages and Fit (one setting
// for all comics, settings.ts). Pages and the direction are set when the comic opens: foliate makes
// its page pairs only then, so changing them opens the comic again (plain-view.ts). Fit changes at once.
export interface ComicLook {
	rightToLeft: boolean;
	twoPages: boolean;
	fit: "page" | "width"; // Whole page / Page width
}

// A place to open a book at: its exact place (CFI), or how far into the whole book (0–1).
// A comic: a page (comic), counted from 0. Stage 3 (spec §10): an address in the book ("href"), as
// ☰ jumps to it: where "Sync reading progress" puts Plain view.
export type StartPlace = { cfi: string } | { href: string } | { fraction: number } | { page: number };

// What Plain view gives a book when it opens it.
export interface BookOptions {
	css: string; // our look for the book (book-css.ts)
	scrolled: boolean; // Move: Scroll (true) or Turn pages (false)
	pages: BookPages; // Pages: One page or Two pages
	// The Bookmark's places, tried in order; when none works, the very first page (spec §11.3).
	startAt: StartPlace[];
	highlights: BookHighlight[]; // stage 4.9: painted from the first page on (setHighlights)
	onPlace(place: BookPlace): void; // after every move
	onMoveFailed(error: unknown): void; // a link that couldn't be followed (the time limit)
	// What happens inside a page of the book. Each page is its own document, in an iframe,
	// so these never reach Obsidian by themselves.
	onPageKey(event: KeyboardEvent): void;
	onPageWheel(event: WheelEvent): void;
	onPagePointerDown(event: PointerEvent): void;
	// Stage 4.9: a plain click (left button, no key held): not on a link, not the end of a drag, and only
	// the first click of a double-click.
	onPageClick(event: MouseEvent): void;
	// Stage 4.8 (spec §3.1): the words selected in a page changed (for 📝).
	onPageSelectionChange(): void;
}

// Open a book file (its bytes, read by Obsidian) inside "parent", at its Bookmark (options.startAt).
// options.css is put in before the first page shows, so the page never flashes white in a dark theme.
// Time limits: one for reading the book, then one for each place tried.
export async function openBook(parent: HTMLElement, data: ArrayBuffer, fileName: string, options: BookOptions): Promise<OpenBook> {
	if (data.byteLength === 0) throw new BookOpenError({ kind: "empty" });
	return openWith(parent, options, async () => {
		// foliate's checks care about capitals (".CBZ" isn't ".cbz"), so it gets a lower-case name.
		const lowerName = fileName.toLowerCase();
		try {
			return await makeBook(new File([data], lowerName));
		} catch (error) {
			const extension = lowerName.includes(".") ? (lowerName.split(".").pop() ?? "") : "";
			throw new BookOpenError({ kind: "broken", extension }, error);
		}
	});
}

// Open a .txt file, already made into a book (txt-book.ts), the same way (spec §7).
export async function openTxtBook(parent: HTMLElement, txt: TxtBook, options: BookOptions): Promise<OpenBook> {
	if (txt.sections.length === 0) throw new BookOpenError({ kind: "empty" });
	return openWith(parent, options, () => Promise.resolve(fakeBook(txt)));
}

// Open a comic, its zip already opened by cbz-loader.ts, the same way (spec §8). "look": its
// direction, Pages and Fit (spec §8.3). The comic's zip is closed when the book closes.
export async function openComic(parent: HTMLElement, comic: CbzComic, look: ComicLook, options: BookOptions): Promise<OpenBook> {
	return openWith(parent, options, () => Promise.resolve(fakeComic(comic, look)), { cbz: comic, look: { ...look } });
}

// A comic's zip and its look, while it's open.
interface OpenComic {
	cbz: CbzComic;
	look: ComicLook;
}

async function openWith(
	parent: HTMLElement,
	options: BookOptions,
	make: () => Promise<FoliateBook>,
	comic: OpenComic | null = null,
): Promise<OpenBook> {
	const book = new OpenBook(parent, options, comic);
	try {
		await withTimeLimit(book.start(make));
		await book.showFirstPlace(options.startAt);
	} catch (error) {
		book.close(); // also stops the opening if it's still going on (time limit)
		throw error;
	}
	return book;
}

// A .txt as a fake book (假书对象, spec §7): what foliate's own EPUB and comic books look like
// from outside, made by Ob Reader. Each section's page is built only when foliate needs it
// (load), as a blob: address (an address for something in memory), and freed again (unload)
// when foliate moves on to another section, or the book closes (spec §7.4, §14.4).
function fakeBook(txt: TxtBook): FoliateBook {
	const ids = txt.sections.map((section) => section.id);
	const addresses = new Map<number, string>();
	const unload = (index: number) => {
		const address = addresses.get(index);
		if (address) URL.revokeObjectURL(address);
		addresses.delete(index);
	};
	const load = (index: number): string => {
		let address = addresses.get(index);
		const section = txt.sections[index];
		if (!address && section) {
			const page = new Blob([sectionHtml(txt, section, PAGE_POLICY)], { type: "text/html" });
			address = URL.createObjectURL(page);
			addresses.set(index, address);
		}
		return address ?? "";
	};
	// "part-2#x" → "part-2": the section's name, without a place inside it.
	const sectionOf = (href: unknown) => (typeof href === "string" ? (href.split("#")[0] ?? "") : "");
	return {
		// foliate gets the language code for hyphenation (断字) and fonts; none for a name it
		// doesn't know (spec §7.3).
		metadata: { title: txt.title, ...(txt.language ? { language: txt.language } : {}) },
		sections: txt.sections.map((section, index) => ({
			id: section.id,
			linear: "yes",
			size: section.size,
			load: () => load(index),
			unload: () => unload(index),
		})),
		toc: txt.sections.map((section) => ({ label: section.label, href: section.id })),
		resolveHref: (href) => ({ index: ids.indexOf(sectionOf(href)) }),
		// Each contents entry is a whole section: a heading starts its own section (spec §7.3).
		splitTOCHref: (href) => [sectionOf(href), null],
		getTOCFragment: (doc) => doc.documentElement,
		isExternal: () => false, // a .txt has no links
		destroy: () => {
			for (const index of Array.from(addresses.keys())) unload(index);
		},
	};
}

// A comic as a book for foliate (spec §8.1), like foliate's own comic-book.js, but with
// Ob Reader's CBZ loader (page names whatever their capitals) and its direction. Each page
// (comic) is a tiny web page with only its picture, made when foliate needs it (load).
// foliate itself never lets a page go, so a comic would keep filling memory: when a page is
// loaded, the pages more than 5 away are let go of (unloaded, 释放内存): their addresses are
// freed, so the browser can give back their pictures' memory. A page still on screen keeps
// showing (its picture is already drawn).
// One page: every page is its own "spread" (foliate's rendition.spread "none"), shown alone.
function fakeComic(comic: CbzComic, look: ComicLook): FoliateBook {
	// Each loaded page: a promise of its two addresses (the picture, the page around it). A promise,
	// so a page asked for twice at once is still made once.
	const loaded = new Map<number, Promise<{ picture: string; page: string }>>();
	const unload = (index: number) => {
		const addresses = loaded.get(index);
		loaded.delete(index);
		addresses
			?.then(({ picture, page }) => {
				URL.revokeObjectURL(picture);
				URL.revokeObjectURL(page);
			})
			.catch(() => {}); // a page that never loaded has nothing to free
	};
	let destroyed = false;
	const take = (index: number): Promise<{ picture: string; page: string }> => {
		let addresses = loaded.get(index);
		if (!addresses) {
			addresses = comic.loadPage(index).then((blob) => {
				const picture = URL.createObjectURL(blob);
				const page = new Blob([comicPageHtml(picture)], { type: "text/html" });
				return { picture, page: URL.createObjectURL(page) };
			});
			loaded.set(index, addresses);
			addresses.catch(() => loaded.delete(index)); // a broken picture is tried again next time
		}
		return addresses;
	};
	// Release 1.8.1 (spec §6): a page made ready early: out of the zip, and its picture decoded by
	// the browser, so turning to it doesn't wait. Nothing happens if it's ready already.
	const loadEarly = async (index: number): Promise<void> => {
		if (loaded.has(index)) return;
		try {
			const { picture } = await take(index);
			if (destroyed) return unload(index);
			const image = new Image();
			image.src = picture;
			await image.decode();
		} catch {
			// tried again when foliate asks for the page
		}
	};
	const load = async (index: number): Promise<string> => {
		const addresses = take(index);
		for (const other of pagesToUnload(Array.from(loaded.keys()), index)) unload(other);
		const { page } = await addresses;
		// Release 1.8.1 (spec §6): the page on screen is loaded; the next page (pair) is made ready.
		if (!destroyed) for (const next of pagesToLoadEarly(index, comic.pages.length, look.twoPages)) void loadEarly(next);
		return page;
	};
	return {
		metadata: { title: "" },
		dir: look.rightToLeft ? "rtl" : "ltr",
		// foliate's fixed-layout.js shows it, page by page; with One page never two side by side.
		rendition: look.twoPages ? { layout: "pre-paginated" } : { layout: "pre-paginated", spread: "none" },
		sections: comic.pages.map((name, index) => ({
			id: name,
			linear: "yes",
			size: 1, // every page counts the same
			load: () => load(index),
			unload: () => unload(index),
		})),
		toc: [], // a comic has no contents list (no ☰, spec §8)
		resolveHref: (href) => ({ index: comic.pages.indexOf(href) }),
		splitTOCHref: (href) => [href, null],
		getTOCFragment: (doc) => doc.documentElement,
		isExternal: () => false,
		destroy: () => {
			destroyed = true;
			for (const index of Array.from(loaded.keys())) unload(index);
			comic.close();
		},
	};
}

// One page (comic): its picture alone, with the same safety line as every book page (spec §14.3).
function comicPageHtml(picture: string): string {
	return (
		'<!DOCTYPE html><html><head><meta charset="utf-8">' +
		`<meta http-equiv="Content-Security-Policy" content="${PAGE_POLICY}">` +
		`</head><body style="margin: 0"><img src="${picture}" alt=""></body></html>`
	);
}

// The book's own language label (an EPUB's dc:language: "en", "fr-CA"), read without showing the
// book, for the language box (spec §9.1). The first one if it has several. null: none, or the file
// can't be read (then opening it says why). A book's pages are never loaded here, so its scripts
// can't run either.
export async function bookLanguageLabel(data: ArrayBuffer, fileName: string): Promise<string | null> {
	if (data.byteLength === 0) return null;
	let book: FoliateBook | null = null;
	try {
		book = await withTimeLimit(makeBook(new File([data], fileName.toLowerCase())));
		const language = book.metadata?.language;
		const first = Array.isArray(language) ? language[0] : language;
		return typeof first === "string" && first.trim() !== "" ? first.trim() : null;
	} catch (error) {
		console.warn("Ob Reader couldn't read the book's language label", error);
		return null;
	} finally {
		try {
			book?.destroy?.();
		} catch {
			// nothing was loaded
		}
	}
}

// Stage 2b (spec §5.1, §4): an EPUB's cover picture and its own title, read without showing the
// book (like the language label above). Only a picture counts as a cover (a type starting with
// "image/"): an old EPUB 2 book can point to a cover *page* (cover.xhtml) instead, and that's no
// cover. Throws when the book can't be opened (the Shelf then notes the failure).
export async function bookCover(data: ArrayBuffer, fileName: string): Promise<{ picture: Blob | null; title: unknown }> {
	let book: (FoliateBook & { getCover?(): Promise<Blob | null> }) | null = null;
	try {
		book = await withTimeLimit(makeBook(new File([data], fileName.toLowerCase())));
		const found = (await withTimeLimit(book.getCover?.() ?? Promise.resolve(null))) ?? null;
		const picture = found !== null && found.type.startsWith("image/") ? found : null;
		return { picture, title: book.metadata?.title };
	} finally {
		try {
			book?.destroy?.();
		} catch {
			// nothing was loaded
		}
	}
}

// One of our listeners on a page of the book, kept so it can be removed again.
interface PageListener {
	doc: Document;
	type: string;
	listener: EventListener;
}

// One open book, in one tab.
export class OpenBook {
	// The <foliate-view> element: foliate's whole book, pages and all.
	private readonly view: FoliateView;
	private readonly options: BookOptions;
	private book: FoliateBook | null = null;
	private closed = false;
	// Our listeners on the pages foliate has loaded (spec §14.4: removed when the book closes).
	private pageListeners: PageListener[] = [];
	// How many turns and jumps of ours are going on now: a "relocate" meanwhile is a real move.
	private turns = 0;
	private jumps = 0;
	// How many places foliate has shown (each "relocate"): did a try at opening show a page?
	private placesShown = 0;
	// Stage 4.8 step 2: the text on screen, as foliate said with its last "relocate".
	private textOnScreen: Range | null = null;
	// Stage 4.9: what to paint, in the order it's painted (the last one lies on top), and what is
	// painted now: the text pieces of each highlight in the section on screen, by its key.
	private highlights: BookHighlight[];
	private painted = new Map<string, Range[]>();
	// The book's contents list (☰), made once. "contentsOf" finds our entry for foliate's own entry
	// (foliate says which of its entries you're in: view.lastLocation.tocItem).
	private contentsItems: ContentsItem[] = [];
	private readonly contentsOf = new Map<FoliateTocItem, ContentsItem>();
	// A comic (spec §8): its zip and look, and the page (comic) foliate showed last. null: a book.
	private readonly comic: OpenComic | null;
	private comicPage = 0;
	// A comic with Page width (spec §8.3): the next page shown starts at its bottom, not its top
	// (you rolled the wheel up at the top of a page).
	private showPageEnd = false;
	// Release 1.8.1 (spec §7): a comic's Ctrl + wheel zoom, just for now (comic-zoom.ts).
	private zoom: ComicZoom = FIT;

	constructor(parent: HTMLElement, options: BookOptions, comic: OpenComic | null = null) {
		this.options = options;
		this.comic = comic;
		this.highlights = options.highlights;
		// A "custom element" (自定义元素): an HTML tag that foliate-js made itself, in
		// Obsidian's main window (that's where view.js taught the browser the tag).
		this.view = document.createElement("foliate-view") as FoliateView;
		// A section (a page of the book) loaded into its iframe: listen to it.
		this.view.addEventListener("load", (event) =>
			this.listenToPage((event as CustomEvent<FoliatePageDetail>).detail.doc),
		);
		// Stage 4.9: foliate made the layer over a new section's page. It puts it in place right after
		// this message, so Ob Reader paints a moment later (still before the page is drawn).
		this.view.addEventListener("create-overlay", () => queueMicrotask(() => this.paintHighlights(true)));
		// A link to another place in the book: our own jump, with the time limit (spec §4.4, §17).
		this.view.addEventListener("link", (event) => {
			event.preventDefault();
			const { href } = (event as CustomEvent<FoliateLinkDetail>).detail;
			this.jump(() => this.view.goTo(href)).catch((error) => this.options.onMoveFailed(error));
		});
		// A web link: it opens in your web browser, never inside the book (spec §4.4).
		this.view.addEventListener("external-link", (event) => {
			event.preventDefault();
			openWebLink((event as CustomEvent<FoliateExternalLinkDetail>).detail.href_);
		});
		parent.append(this.view);
	}

	// The steps of opening (openBook waits for them, with the time limit).
	// After each wait, it checks whether the book was closed meanwhile (the tab was closed, or
	// the time limit ran out), and then stops.
	// "make" makes the book: foliate's from a file, or our fake one from a .txt.
	async start(make: () => Promise<FoliateBook>): Promise<void> {
		const book = await make();
		this.book = book;
		if (this.closed) return this.stop();
		this.contentsItems = this.contentsFrom(book.toc ?? []);
		blockBookScripts(book);
		readFromTheCover(book);
		await this.view.open(book);
		if (this.closed) return this.stop();
		// The renderer exists now. Its "relocate" says why the place changed. foliate's own
		// listener (in view.js) was added first, so view.lastLocation is already the new place.
		this.view.renderer?.addEventListener("relocate", (event) => {
			this.placesShown++;
			const detail = (event as CustomEvent<FoliateRendererRelocateDetail>).detail;
			if (typeof detail.index === "number") this.comicPage = detail.index;
			this.textOnScreen = detail.range ?? null; // stage 4.8: is a selection on screen?
			// A new page (comic) on screen starts at its top (Page width; with Whole page it fits anyway).
			if (this.comic) this.scrollPageTo(this.showPageEnd ? "bottom" : "top");
			this.options.onPlace(this.place(detail.reason, detail));
		});
		this.setScrolled(this.options.scrolled);
		this.setPages(this.options.pages);
		this.setStyles(this.options.css);
		if (this.comic) {
			this.setFit(this.comic.look.fit);
			// With Page width the page is taller than the tab and scrolls. Its scroll bar is hidden: it
			// would take a little of the tab's width, and then the page wouldn't quite fit across.
			this.view.renderer?.setCssStyles({ scrollbarWidth: "none", overflowX: "hidden" });
		}
	}

	// The first page on screen: the first of these places that works, else the very first page
	// (the cover, if there is one). A Bookmark can break (the book changed, or how Ob Reader cleans
	// its pages), so a bad place never stops a book from opening (spec §11.3, the prototype's lesson).
	// None of this is a real move: opening never saves a Bookmark.
	async showFirstPlace(places: StartPlace[]): Promise<void> {
		for (const place of places) {
			if (this.closed) return;
			try {
				if (await withTimeLimit(this.tryPlace(place))) return;
			} catch (error) {
				console.warn("Ob Reader: the book's Bookmark didn't work, trying the next place", place, error);
			}
		}
		if (this.closed) return;
		await withTimeLimit(this.view.init({}));
	}

	// Open at one place. true: a page is shown there. foliate itself goes to the first page when it
	// can't find a CFI's section, so Ob Reader looks for the section first. A section that's there
	// with the place inside it gone makes init() throw.
	private async tryPlace(place: StartPlace): Promise<boolean> {
		// A page (comic) is foliate's section number.
		const target =
			"cfi" in place
				? place.cfi
				: "href" in place
					? place.href
					: "page" in place
						? place.page
						: { fraction: Math.min(1, Math.max(0, place.fraction)) };
		const index = this.view.resolveNavigation(target)?.index;
		const sections = this.view.book?.sections.length ?? 0;
		if (typeof index !== "number" || index < 0 || index >= sections) return false;
		const shownBefore = this.placesShown;
		await this.view.init({ lastLocation: target });
		return !this.closed && this.placesShown > shownBefore;
	}

	// Put our CSS into every page of the book (again after Obsidian's theme changed).
	setStyles(css: string): void {
		this.view.renderer?.setStyles?.(css);
	}

	// Move: Scroll (true) or Turn pages (false). foliate keeps the place (spec §6).
	// A comic only turns pages (spec §8.2).
	setScrolled(scrolled: boolean): void {
		if (this.comic) return;
		this.setRendererAttribute("flow", scrolled ? "scrolled" : "paginated");
	}

	// Pages: One page or Two pages (foliate's max-column-count). foliate keeps the place.
	// While scrolling it changes nothing you can see; it's kept for turning pages again.
	// A comic's Pages is set when it opens (ComicLook).
	setPages(pages: BookPages): void {
		if (this.comic) return;
		this.setRendererAttribute("max-column-count", String(pages));
	}

	// Is this a comic, and does it read right to left (spec §8.3)?
	get isComic(): boolean {
		return this.comic !== null;
	}

	get rightToLeft(): boolean {
		return this.view.book?.dir === "rtl";
	}

	// A comic: was it opened with Two pages? (Changing Pages opens it again.)
	get comicTwoPages(): boolean {
		return this.comic?.look.twoPages ?? false;
	}

	// A comic's Fit (spec §8.3): Whole page or Page width (fixed-layout.js's "zoom"). Shows at once,
	// at the top of the page. The same Fit again changes nothing (the page stays where it is).
	setFit(fit: ComicLook["fit"]): void {
		const renderer = this.view.renderer;
		const zoom = fit === "width" ? "fit-width" : "fit-page";
		if (!this.comic || !renderer || renderer.getAttribute("zoom") === zoom) return;
		this.comic.look.fit = fit;
		renderer.setAttribute("zoom", zoom);
		this.scrollPageTo("top");
	}

	// A comic with Page width: move down (pixels > 0) or up the page on screen. Ob Reader scrolls it
	// itself (plain-view.ts asks), on the page and on the strip beside it alike.
	scrollPageBy(pixels: number): void {
		this.view.renderer?.scrollBy({ top: pixels });
	}

	// --- Release 1.8.1 (spec §7): Ctrl + wheel zoom on a comic ---
	// The zoom is a CSS transform on foliate's element itself (Ob Reader's, in Obsidian's page), so
	// foliate's own code doesn't change: its pages are drawn as always, then shown bigger.

	// Is the comic zoomed in now?
	get comicZoomed(): boolean {
		return this.zoom.scale > 1;
	}

	// Ctrl + wheel: zoom in or out around the mouse. The wheel event can come from inside a comic
	// page (its own document, in a frame) or from Obsidian's page (the strip beside it, the cover
	// Plain view lays over a zoomed page).
	zoomComic(event: WheelEvent): void {
		const box = this.zoomBox();
		if (!this.comic || !box) return;
		const point = pointInWindow(event);
		const factor = wheelZoomFactor(event.deltaMode === 0 ? event.deltaY : event.deltaY * 100);
		const at = { x: point.x - box.left, y: point.y - box.top };
		this.setZoom(zoomAround(this.zoom, factor, at, box, this.pictureRect(box)));
	}

	// Move the zoomed comic page by dx, dy pixels (a drag, the wheel). With Page width, what's left
	// over at the page's top or bottom scrolls the page itself.
	moveZoomedComic(dx: number, dy: number): void {
		const box = this.zoomBox();
		if (!box || !this.comicZoomed) return;
		const { zoom, leftY } = moveZoom(this.zoom, dx, dy, box, this.pictureRect(box));
		this.setZoom(zoom);
		if (Math.abs(leftY) >= 1) {
			this.view.renderer?.scrollBy({ top: -leftY / zoom.scale });
			this.setZoom(keepInside(this.zoom, box, this.pictureRect(box)));
		}
	}

	// Back to the fit (a page turn, Esc, a double-click, a new size).
	// foliate sizes a new page by the room it sees, and while zoomed it sees the zoomed room (too
	// big). So after a page turn it's asked to size the page again ("zoom" set again, even to the
	// same value, makes it lay the pages out again), in the same moment, before anything is drawn.
	resetComicZoom(): void {
		if (this.zoom === FIT) return;
		this.setZoom(FIT);
		const renderer = this.view.renderer;
		const fit = renderer?.getAttribute("zoom");
		if (renderer && fit) renderer.setAttribute("zoom", fit);
	}

	private setZoom(zoom: ComicZoom): void {
		this.zoom = zoom;
		this.view.setCssStyles(
			zoom.scale > 1
				? { transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})`, transformOrigin: "0 0" }
				: { transform: "", transformOrigin: "" },
		);
	}

	// The box the comic is shown in (foliate's element fills it), in the window's pixels.
	private zoomBox(): DOMRect | null {
		const box = this.view.parentElement?.getBoundingClientRect();
		return box && box.width > 0 && box.height > 0 ? box : null;
	}

	// Where the comic's picture(s) on screen are, in the box's pixels as if not zoomed. Each page is
	// a frame; a page still loading, or the other page of a pair in a tall tab, is hidden (no size).
	private pictureRect(box: DOMRect): Rect {
		const rect = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
		for (const { doc } of this.view.renderer?.getContents?.() ?? []) {
			const frame = doc?.defaultView?.frameElement;
			const shown = frame?.getBoundingClientRect();
			if (!shown || shown.width === 0 || shown.height === 0) continue;
			const { scale, x, y } = this.zoom;
			rect.left = Math.min(rect.left, (shown.left - box.left - x) / scale);
			rect.top = Math.min(rect.top, (shown.top - box.top - y) / scale);
			rect.right = Math.max(rect.right, (shown.right - box.left - x) / scale);
			rect.bottom = Math.max(rect.bottom, (shown.bottom - box.top - y) / scale);
		}
		return rect;
	}

	private scrollPageTo(where: "top" | "bottom"): void {
		const renderer = this.view.renderer;
		if (renderer) renderer.scrollTop = where === "top" ? 0 : renderer.scrollHeight;
	}

	// The place now, sent again: a comic's tab was resized, and with it maybe the number of pages
	// (comic) on screen (a tab taller than wide shows one). Never a real move.
	showPlaceAgain(): void {
		if (this.comic && this.placesShown > 0 && !this.closed) this.options.onPlace(this.place(null));
	}

	// foliate lays the book out again every time one of these is set, even to the same value,
	// so it's set only when it changes (a click on A+ doesn't touch Move or Pages).
	private setRendererAttribute(name: string, value: string): void {
		const renderer = this.view.renderer;
		if (renderer && renderer.getAttribute(name) !== value) renderer.setAttribute(name, value);
	}

	// The contents list (☰), and the chapter you're in now (the same one the Progress line names).
	contents(): BookContents {
		const tocItem = this.view.lastLocation?.tocItem;
		return { items: this.contentsItems, current: (tocItem && this.contentsOf.get(tocItem)) ?? null };
	}

	// Stage 4.8 (spec §2.2, §3.1): the words you selected in the book's page, or null (nothing
	// selected, or a comic). The page is inside foliate's iframe, its own document, so the selection
	// is looked for in each loaded section.
	selection(): BookSelection | null {
		if (this.comic || this.closed) return null;
		try {
			for (const { doc, index } of this.view.renderer?.getContents?.() ?? []) {
				const selected = doc.getSelection();
				if (!selected || selected.rangeCount === 0 || selected.isCollapsed) continue;
				const text = selected.toString().trim();
				if (text === "") continue;
				const range = selected.getRangeAt(0);
				const tocItem = this.view.getProgressOf(index, range)?.tocItem;
				const fraction = this.view.lastLocation?.fraction;
				return {
					text,
					cfi: this.view.getCFI(index, wordsOnly(range)),
					chapter: chapterName(tocItem?.label),
					fraction: typeof fraction === "number" ? fraction : 0,
					rect: rectOnScreen(doc, range),
					onScreen: rangesMeet(range, this.textOnScreen),
				};
			}
		} catch (error) {
			console.warn("Ob Reader couldn't read the selection in the book", error);
		}
		return null;
	}

	// --- Stage 4.9: Painted highlights (spec §4, §5) ---

	// Paint these, and nothing else. Nothing happens when they are the same as before.
	setHighlights(highlights: BookHighlight[]): void {
		if (JSON.stringify(highlights) === JSON.stringify(this.highlights)) return;
		this.highlights = highlights;
		this.paintHighlights(false);
	}

	// Paint the highlights of the section on screen into foliate's layer over it. foliate draws them
	// again by itself after a new layout. "newPage": the layer is new, so nothing is in it yet.
	private paintHighlights(newPage: boolean): void {
		if (this.comic || this.closed) return;
		const page = this.view.renderer?.getContents?.()[0];
		const overlayer = page?.overlayer;
		if (!page || !overlayer) return;
		// The layer must move with the page when it turns or scrolls, so the page's own element has to be
		// its reference (position: relative, foliate's). Ob Reader's edit 4 in paginator.js takes that away
		// from the first section shown. Put back here, not there: after an update of Ob Reader the old
		// foliate code stays in use until Obsidian restarts (FOLIATE-CHANGES.md, edit 2).
		overlayer.element.parentElement?.setCssStyles({ position: "relative" });
		if (!newPage) for (const key of this.painted.keys()) overlayer.remove(key);
		this.painted.clear();
		for (const { key, cfi, words, color } of this.highlights) {
			const pieces = this.highlightPieces(page.doc, page.index, cfi, words);
			if (pieces.length === 0) continue;
			this.painted.set(key, pieces);
			overlayer.add(key, { getClientRects: () => pieceRects(pieces) }, (rects) =>
				drawHighlight(overlayer.element.ownerDocument, rects, color),
			);
		}
	}

	// The words of a highlight in this section, as text pieces. None: it's in another section, the
	// place can't be found, or other words are there now (better no color than a wrong one).
	private highlightPieces(doc: Document, section: number, cfi: string, words: string | null): Range[] {
		try {
			const place = this.view.resolveNavigation(cfi);
			if (place?.index !== section) return [];
			const range = place.anchor?.(doc) as Range | null | undefined;
			if (!range) return [];
			const pieces = textPieces(range);
			const same = words === null || wordsCheck(wordsAsShown(pieces)) === words || wordsCheck(range.toString()) === words;
			return same ? pieces : [];
		} catch {
			return []; // a place from an older version of the book
		}
	}

	// The highlights under a click in the book's page, for the small box: their keys, the one on top
	// first; the line of text you clicked and the mouse, in the Obsidian window's numbers. null: none.
	highlightsAt(event: MouseEvent): { keys: string[]; line: ScreenRect; x: number } | null {
		const { clientX: x, clientY: y } = event;
		const frame = (event.target as Node | null)?.ownerDocument?.defaultView?.frameElement?.getBoundingClientRect();
		if (!frame) return null;
		const keys: string[] = [];
		let line: DOMRect | null = null;
		for (const [key, pieces] of this.painted) {
			const hit = pieceRects(pieces).find((rect) => x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom);
			if (!hit) continue;
			keys.unshift(key);
			line = hit;
		}
		if (!line) return null;
		return {
			keys,
			line: { left: frame.left + line.left, top: frame.top + line.top, right: frame.left + line.right, bottom: frame.top + line.bottom },
			x: frame.left + x,
		};
	}

	// Stage 4.8 step 4 (spec §6.1): the page on screen, for page bookmarks: where its text starts and
	// ends (foliate's visible range as a CFI, cut in two), its Chapter and first words. null: a comic,
	// or no place shown yet.
	pageOnScreen(): BookPageOnScreen | null {
		if (this.comic || this.closed) return null;
		const location = this.view.lastLocation;
		const cfi = location?.cfi;
		if (typeof cfi !== "string") return null;
		try {
			return {
				start: CFI.collapse(cfi),
				end: CFI.collapse(cfi, true),
				chapter: chapterName(location?.tocItem?.label),
				text: this.textOnScreen?.toString().slice(0, 400) ?? "",
				fraction: typeof location?.fraction === "number" ? location.fraction : 0,
			};
		} catch (error) {
			console.warn("Ob Reader couldn't read the page on screen", error);
			return null;
		}
	}

	// Stage 4.8 step 4: a page bookmark clicked: a jump to its CFI, with the time limit.
	goToCfi(cfi: string): Promise<void> {
		if (this.comic) return Promise.resolve();
		return this.jump(() => this.view.goTo(cfi));
	}

	// Stage 4.8 (spec §2.2): go to a CFI and select the words there (an ordinary selection, not
	// paint). A jump, with the time limit. Gives back what is selected after it, or null when the
	// place couldn't be found (a CFI from another book, or from a .txt that changed): then the book
	// may have moved to the start of the CFI's section, or not at all.
	async selectPlace(cfi: string): Promise<BookSelection | null> {
		if (this.comic || this.closed) return null;
		let index: number | undefined;
		try {
			index = this.view.resolveNavigation(cfi)?.index;
		} catch {
			index = undefined;
		}
		const sections = this.view.book?.sections.length ?? 0;
		if (typeof index !== "number" || index < 0 || index >= sections) return null;
		this.deselect();
		await this.jump(() => this.view.select(cfi));
		// foliate selects the words when it says where it is now ("relocate"); give it a frame.
		await new Promise((resolve) => window.requestAnimationFrame(resolve));
		return this.selection();
	}

	// No words selected in the book any more.
	deselect(): void {
		try {
			this.view.deselect();
		} catch {
			// no section loaded yet
		}
	}

	// A chapter picked in ☰: a jump there (spec §5), with the time limit.
	goToChapter(item: ContentsItem): Promise<void> {
		const href = item.href;
		if (href === null) return Promise.resolve();
		return this.jump(() => this.view.goTo(href));
	}

	// Is a turn or jump of ours going on now? (Going to another section, foliate first sends the new
	// section's top as a new layout, "anchor", before the real place: that's part of the move.)
	get moving(): boolean {
		return this.turns > 0 || this.jumps > 0;
	}

	// Does the wheel scroll first? A book: Move: Scroll. A comic: Fit: Page width (spec §8.3).
	get scrolled(): boolean {
		if (this.comic) return this.comic.look.fit === "width";
		return this.view.renderer?.scrolled === true;
	}

	// The next page (turning pages), one screen down (scrolling), or the next section at the end
	// of one. At the very end it does nothing (foliate's own).
	// At the very end it does nothing (the same check that turns → grey): foliate's own next() at the
	// bottom of the last section, while scrolling, looks for a section after it and throws ("reading
	// 'load'"), and then the book doesn't move any more.
	next(): Promise<void> {
		if (this.placesShown > 0 && this.place(null).atEnd) return Promise.resolve();
		return this.turn(() => this.view.next());
	}

	// "atPageEnd": a comic with Page width shows the page before at its bottom (the wheel rolled up
	// at the top of a page, spec §8.3). Any other turn shows a page at its top.
	// At the very start it does nothing (← is grey there), for the same reason as next().
	prev(atPageEnd = false): Promise<void> {
		if (this.placesShown > 0 && this.place(null).atStart) return Promise.resolve();
		return this.turn(() => this.view.prev(), atPageEnd);
	}

	// "Go to page" (spec §8.5): a jump to this page (comic), counted from 0.
	goToPage(page: number): Promise<void> {
		if (!this.comic) return Promise.resolve();
		return this.jump(() => this.view.goTo(page));
	}

	// A jump to a place in the whole book (0–1): the Progress line's bar.
	// A comic: the page there, every page counting the same (spec §8.4).
	goToFraction(fraction: number): Promise<void> {
		if (this.comic) {
			const page = comicPageAt(fraction, this.comic.cbz.pages.length);
			return this.jump(() => this.view.goTo(page));
		}
		return this.jump(() => this.view.goToFraction(fraction));
	}

	// While scrolling: is the screen at the top / the bottom of the section?
	// (The same checks as foliate's own next() and prev() in paginator.js.)
	// A comic: at the top / the bottom of the page (comic) on screen (Page width).
	sectionEdges(): { top: boolean; bottom: boolean } {
		const renderer = this.view.renderer;
		if (this.comic) {
			if (!renderer) return { top: false, bottom: false };
			const below = renderer.scrollHeight - renderer.clientHeight - renderer.scrollTop;
			return { top: renderer.scrollTop < 1, bottom: below <= 2 };
		}
		try {
			const start = renderer?.start ?? 0;
			const end = renderer?.end ?? 0;
			const viewSize = renderer?.viewSize ?? 0;
			return { top: start < 1, bottom: viewSize - end <= 2 };
		} catch {
			return { top: false, bottom: false }; // no section shown yet
		}
	}

	private async turn(go: () => Promise<void>, atPageEnd = false): Promise<void> {
		this.turns++;
		this.showPageEnd = atPageEnd;
		try {
			await go();
		} finally {
			this.turns--;
			this.showPageEnd = false;
		}
	}

	private async jump(go: () => Promise<unknown>): Promise<void> {
		this.jumps++;
		try {
			await withTimeLimit(go());
		} finally {
			this.jumps--;
		}
	}

	// foliate's contents list → ours: a clean name, the place, the sub-chapters (spec §5).
	private contentsFrom(tocItems: FoliateTocItem[]): ContentsItem[] {
		return tocItems.map((tocItem) => {
			const item: ContentsItem = {
				label: chapterName(tocItem.label) ?? "",
				href: typeof tocItem.href === "string" && tocItem.href !== "" ? tocItem.href : null,
				children: this.contentsFrom(tocItem.subitems ?? []),
			};
			this.contentsOf.set(tocItem, item);
			return item;
		});
	}

	// The place now, after a "relocate" with this reason. "detail": the relocate itself (a book's
	// section and the text on screen); none when the place is only sent again (a comic's resize).
	private place(reason: string | null | undefined, detail?: FoliateRendererRelocateDetail): BookPlace {
		const location = this.view.lastLocation;
		const renderer = this.view.renderer;
		let atStart = false;
		let atEnd = false;
		try {
			const scrolled = this.scrolled;
			const edges = this.sectionEdges();
			atStart = (renderer?.atStart ?? false) && (!scrolled || edges.top);
			atEnd = (renderer?.atEnd ?? false) && (!scrolled || edges.bottom);
		} catch {
			// no section shown yet
		}
		// Which real move? A new layout ("anchor") never is. Our own turns and jumps are.
		// "page", "scroll" and "snap" come from you too: the scroll bar, a touch swipe,
		// foliate turning while you select text.
		let move: BookMove | null = null;
		if (reason !== "anchor") {
			if (this.jumps > 0) move = "jump";
			else if (this.turns > 0 || reason === "page" || reason === "scroll" || reason === "snap") move = "turn";
		}
		const comic = this.comicPlace();
		if (comic) {
			return {
				fraction: comicBarFraction(comic.shown, comic.total),
				cfi: null,
				chapter: null,
				atStart: atComicStart(comic.shown),
				atEnd: atComicEnd(comic.shown, comic.total),
				move,
				comic,
				shown: { kind: "comic", first: comic.shown.first, last: comic.shown.last },
			};
		}
		return {
			fraction: typeof location?.fraction === "number" ? location.fraction : 0,
			cfi: typeof location?.cfi === "string" ? location.cfi : null,
			chapter: location?.tocItem?.label,
			atStart,
			atEnd,
			move,
			comic: null,
			shown: this.shownBook(detail),
		};
	}

	// A book's text on screen, for the Reading log (spec §12.4): foliate's visible range (可见范围),
	// turned into paragraphs and places in them (sectionText). null when it can't be read.
	private shownBook(detail: FoliateRendererRelocateDetail | undefined): ShownBook | null {
		const range = detail?.range;
		const renderer = this.view.renderer;
		if (!range || typeof detail?.index !== "number" || !renderer) return null;
		try {
			const doc = range.startContainer.ownerDocument;
			if (!doc) return null;
			const text = sectionText(doc);
			const scrolled = renderer.scrolled === true;
			return {
				kind: "book",
				section: detail.index,
				blocks: text.blocks,
				start: pointIn(text, doc, range.startContainer, range.startOffset),
				end: pointIn(text, doc, range.endContainer, range.endOffset),
				// Turning pages: one header per page side by side (foliate makes them: 1 in a narrow tab).
				columns: scrolled ? 1 : Math.max(1, renderer.heads?.length ?? 1),
				scroll: scrolled
					? { top: renderer.start ?? 0, screen: renderer.size ?? 0, height: renderer.viewSize ?? 0 }
					: null,
			};
		} catch (error) {
			console.warn("Ob Reader couldn't read the text on screen", error);
			return null;
		}
	}

	// A comic's place: the page foliate shows, and the page next to it with Two pages.
	// foliate shows one page (comic) at a time in a tab taller than wide (fixed-layout.js, the
	// same check), so then only that one is on screen.
	private comicPlace(): ComicPlace | null {
		if (!this.comic) return null;
		const total = this.comic.cbz.pages.length;
		const rect = this.view.renderer?.getBoundingClientRect();
		const oneOnScreen = !this.comic.look.twoPages || (rect !== undefined && rect.height > rect.width);
		const shown = shownPages(this.comicPage, total, !oneOnScreen);
		return { shown, total, image: this.comic.cbz.pages[shown.first] ?? "", rightToLeft: this.rightToLeft };
	}

	// Our listeners on one page of the book (one section, in its own iframe and document).
	// foliate can have more than one page loaded, so every page gets them (the prototype's lesson).
	private listenToPage(doc: Document): void {
		if (this.closed) return;
		// Forget pages foliate has already let go of (their iframe is gone, and their listeners with it).
		this.pageListeners = this.pageListeners.filter((entry) => entry.doc.defaultView !== null);
		const add = (type: string, listener: EventListener, options?: AddEventListenerOptions) => {
			doc.addEventListener(type, listener, options);
			this.pageListeners.push({ doc, type, listener });
		};
		add("keydown", (event) => this.options.onPageKey(event as KeyboardEvent));
		// "passive: false": the wheel listener may stop the browser's own scrolling.
		add("wheel", (event) => this.options.onPageWheel(event as WheelEvent), { passive: false });
		// A drag is told from a click by how far the mouse moved (the selection isn't a sign: the first
		// click after a drag still finds the old one). In the screen's numbers: the page may move meanwhile.
		let press: PointerEvent | null = null;
		add("pointerdown", (event) => {
			press = event as PointerEvent;
			this.options.onPagePointerDown(press);
		});
		add("click", (event) => {
			const click = event as MouseEvent;
			const moved = press ? Math.hypot(click.screenX - press.screenX, click.screenY - press.screenY) : 0;
			const keys = click.ctrlKey || click.altKey || click.metaKey || click.shiftKey;
			if (click.button !== 0 || click.detail > 1 || keys || moved > DRAG_PX) return;
			if ((click.target as Element | null)?.closest?.("a[href]")) return; // foliate follows the link
			this.options.onPageClick(click);
		});
		add("selectionchange", () => this.options.onPageSelectionChange());
	}

	// Close the book (spec §14.4). Safe to call more than once.
	close(): void {
		this.closed = true;
		this.stop();
	}

	// The cleaning up itself.
	// 1. Our listeners on the book's pages are removed (spec §14.4).
	// 2. foliate's close(), inside a "try", because it can fail half-way. It stops foliate's
	//    watchers: the ResizeObserver (尺寸监视器) on each page, and the light/dark watcher.
	//    One ResizeObserver can't be stopped from outside (foliate stops the wrong one), but
	//    after close() it has no page left to lay out, so it does nothing.
	// 3. book.destroy(): gives back the memory of the book's pictures and pages
	//    (close() alone keeps them).
	// 4. The <foliate-view> element leaves the page.
	private stop(): void {
		for (const { doc, type, listener } of this.pageListeners) doc.removeEventListener(type, listener);
		this.pageListeners = [];
		try {
			this.view.close();
		} catch (error) {
			console.warn("Ob Reader: foliate's close() failed", error);
		}
		try {
			this.book?.destroy?.();
		} catch (error) {
			console.warn("Ob Reader: book.destroy() failed", error);
		}
		this.book = null;
		this.view.remove();
	}
}

// A book opens on its very first page, the cover (spec §2), and ← reaches it.
// Many EPUBs mark the cover "not in the reading order" (linear="no"), and foliate skips such
// pages when it opens a book and turns pages. So the pages BEFORE the first page in the reading
// order (the cover, a title page) count as normal pages. Such pages later in the book (a
// contents page, notes at the end) stay as the book marks them.
function readFromTheCover(book: FoliateBook): void {
	for (const section of book.sections) {
		if (section.linear !== "no") return;
		section.linear = "yes";
	}
}

// A web link in a book opens in your web browser (Obsidian sends window.open there), but only
// for web pages and e-mail addresses. Other kinds of addresses (file:, obsidian:, …) do nothing:
// a book shouldn't open your files or run Obsidian commands.
function openWebLink(href: string): void {
	const address = href.trim();
	if (/^(https?|mailto):/i.test(address)) window.open(address, "_blank");
}

// Release 1.8.1: where a mouse event happened, in Obsidian's window. An event inside a book's page
// says it in the page's own pixels; the page's frame is drawn smaller or bigger (foliate's scale,
// and the zoom), so its place and size on screen turn it into the window's pixels.
function pointInWindow(event: MouseEvent): { x: number; y: number } {
	const frame = event.view?.frameElement;
	if (!frame || !(frame instanceof HTMLElement) || frame.offsetWidth === 0) return { x: event.clientX, y: event.clientY };
	const shown = frame.getBoundingClientRect();
	const scale = shown.width / frame.offsetWidth;
	return { x: shown.left + event.clientX * scale, y: shown.top + event.clientY * scale };
}

// Wait for a promise, but give up after TIME_LIMIT_SECONDS.
// (A race, Promise.race: whichever ends first, the opening or the time limit, wins.)
// Also used for reading a comic's cover (shelf/cover-picture.ts), with the same limit.
export async function withTimeLimit<T>(promise: Promise<T>): Promise<T> {
	let timer = 0;
	const timeLimit = new Promise<never>((_, reject) => {
		timer = window.setTimeout(
			() => reject(new BookOpenError({ kind: "time-limit", seconds: TIME_LIMIT_SECONDS })),
			TIME_LIMIT_SECONDS * 1000,
		);
	});
	try {
		return await Promise.race([promise, timeLimit]);
	} finally {
		window.clearTimeout(timer);
	}
}

// --- The text of a section, by paragraph, for the Reading log (spec §12.4) ---
// A paragraph (段落) is every block of text in a section: a paragraph, a heading, a list item, a
// quote. In the page's code: a run of text inside one "block" element (<p>, <h2>, <li> …). Text
// that's directly inside a <div> or <body> is a paragraph of its own too. Ruby notes (the small
// reading over Japanese or Chinese characters, <rt>) aren't counted: they're the same word again.

const BLOCK_ELEMENTS =
	"p, h1, h2, h3, h4, h5, h6, li, dt, dd, blockquote, pre, figcaption, caption, td, th, div, section, " +
	"article, aside, header, footer, nav, main, address, figure, table, ul, ol, dl, body";
const NOT_COUNTED_LIST = ["script", "style", "rt", "rp"];
const NOT_COUNTED = NOT_COUNTED_LIST.join(", ");

// A section's text: the paragraphs' texts, and where each text node (文本节点, a piece of text in the
// page's code) is: in which paragraph, how many characters in.
interface SectionText {
	blocks: string[];
	nodes: Text[];
	places: TextPoint[];
	nodeIndex: Map<Node, number>;
}

// Read once for each section's page (the page stays the same while it's loaded, also when the
// look changes: only its layout changes).
const sectionTexts = new WeakMap<Document, SectionText>();

function sectionText(doc: Document): SectionText {
	const known = sectionTexts.get(doc);
	if (known) return known;
	const text: SectionText = { blocks: [], nodes: [], places: [], nodeIndex: new Map() };
	const root = doc.body ?? doc.documentElement;
	const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	let blockEl: Element | null = null;
	for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
		const parent = node.parentElement;
		if (!parent || parent.closest(NOT_COUNTED)) continue;
		const nodeBlock = parent.closest(BLOCK_ELEMENTS);
		if (nodeBlock !== blockEl || text.blocks.length === 0) {
			// Only spaces between two paragraphs (the page's line breaks) start nothing.
			if (node.data.trim() === "") continue;
			text.blocks.push("");
			blockEl = nodeBlock;
		}
		const block = text.blocks.length - 1;
		text.nodeIndex.set(node, text.nodes.length);
		text.nodes.push(node);
		text.places.push({ block, offset: (text.blocks[block] ?? "").length });
		text.blocks[block] += node.data;
	}
	sectionTexts.set(doc, text);
	return text;
}

// A place in the page's code (a node and an offset, as a Range has them) → a place in the
// section's paragraphs. A place that isn't inside a counted text node (between elements, or in a
// picture) is where the next counted text starts; after the last one, at the section's end.
function pointIn(text: SectionText, doc: Document, container: Node, offset: number): TextPoint {
	const index = text.nodeIndex.get(container);
	if (index !== undefined) {
		const place = text.places[index] ?? { block: 0, offset: 0 };
		return { block: place.block, offset: place.offset + offset };
	}
	const here = doc.createRange();
	here.setStart(container, offset);
	// The first text node at or after "here" (a binary search, 二分查找: the nodes are in page order).
	let low = 0;
	let high = text.nodes.length;
	while (low < high) {
		const middle = Math.floor((low + high) / 2);
		const node = text.nodes[middle];
		if (node && here.comparePoint(node, 0) >= 0) high = middle;
		else low = middle + 1;
	}
	const place = text.places[low];
	return place ? { ...place } : { block: text.blocks.length, offset: 0 };
}

// --- Stage 3 (spec §2, §3, §4): a whole EPUB read for the Reader, as strings only ---

// One line of the book's Contents, for the Reader: its ☰ entry (with its sub-lines) and where it
// points (the section's number and the id inside it, as Plain view's ☰ and Progress line find it).
export interface ReaderContentsLine {
	item: ContentsItem; // its entry in the ☰ tree (the same object as in "contents")
	section: number | null; // null: it points at no section of the book
	fragment: string | null; // "chap03" of "ch3.xhtml#chap03"; null: the section's start
}

// An EPUB, read for the Reader. Nothing in it is a piece of the book's page: only strings.
export interface ReaderEpub {
	title: unknown; // the book's own title (a string, or a language map: shelf/covers.ts ownTitle)
	contents: ContentsItem[]; // the ☰ tree
	lines: ReaderContentsLine[]; // every line of it, every level, in Contents order
	sections: BookPiece[][]; // each section's pieces (book-blocks.ts), in reading order
	// Stage 3 (spec §10): each section's size as Plain view weighs it for its % (foliate's own rule,
	// progress.js: 0 for a section not in the reading order).
	sizes: number[];
}

// Read every section of an EPUB without showing it (spec §2: the whole book is read once when it
// opens). Each section's page comes from the zip through DOMParser (createDocument): a page that is
// never shown, where nothing runs. The walk below takes only strings out of it (spec §19).
// Throws a BookOpenError when the book can't be read.
export async function readEpubForReader(data: ArrayBuffer, fileName: string): Promise<ReaderEpub> {
	if (data.byteLength === 0) throw new BookOpenError({ kind: "empty" });
	let book: FoliateBook | null = null;
	try {
		try {
			book = await withTimeLimit(makeBook(new File([data], fileName.toLowerCase())));
		} catch (error) {
			throw error instanceof BookOpenError ? error : new BookOpenError({ kind: "broken", extension: "epub" }, error);
		}
		const opened = book;
		// The sections' names (paths in the zip): a Contents line points at one of them (foliate's
		// own matching, progress.js, so both views name a place the same way).
		const ids = opened.sections.map((section) => (typeof section.id === "string" ? section.id : ""));
		const lines: ReaderContentsLine[] = [];
		const fragments = ids.map(() => new Set<string>());
		const toLine = (tocItem: FoliateTocItem): ContentsItem => {
			const href = typeof tocItem.href === "string" && tocItem.href !== "" ? tocItem.href : null;
			const item: ContentsItem = { label: chapterName(tocItem.label) ?? "", href, children: [] };
			const [path, fragment] = href === null ? [null, null] : (opened.splitTOCHref?.(href) ?? [href, null]);
			const index = typeof path === "string" ? ids.indexOf(path) : -1;
			const id = typeof fragment === "string" && fragment !== "" ? fragment : null;
			if (index >= 0 && id !== null) fragments[index]?.add(id);
			lines.push({ item, section: index >= 0 ? index : null, fragment: index >= 0 ? id : null });
			item.children = (tocItem.subitems ?? []).map(toLine);
			return item;
		};
		const contents = (opened.toc ?? []).map(toLine);
		const sections: BookPiece[][] = [];
		for (const [index, section] of opened.sections.entries()) {
			sections.push(await withTimeLimit(sectionPieces(opened, section, fragments[index] ?? new Set())));
		}
		const sizes = opened.sections.map((section) =>
			section.linear !== "no" && typeof section.size === "number" && section.size > 0 ? section.size : 0,
		);
		return { title: opened.metadata?.title, contents, lines, sections, sizes };
	} finally {
		try {
			book?.destroy?.();
		} catch {
			// nothing was loaded
		}
	}
}

// One section's page → its pieces. A page that isn't good XHTML is read again as HTML (as foliate
// does when it shows a page, and as cleanPage does). A section that can't be read gives nothing
// (the rest of the book still opens).
async function sectionPieces(book: FoliateBook, section: FoliateSection, fragments: Set<string>): Promise<BookPiece[]> {
	try {
		let doc = (await section.createDocument?.()) ?? null;
		if (doc?.querySelector("parsererror") && typeof section.id === "string") {
			const text = await book.loadText?.(section.id);
			doc = text ? new DOMParser().parseFromString(text, "text/html") : null;
		}
		return doc ? piecesOf(doc, fragments) : [];
	} catch (error) {
		console.warn("Ob Reader couldn't read a section of the book for the Reader", section.id, error);
		return [];
	}
}

// Elements whose insides are never read (spec §4.1): Plain view's NOT_COUNTED, and pictures (an SVG
// picture can hold text of its own).
const NOT_READ = [...NOT_COUNTED_LIST, "svg", "img"];

// The walk (遍历) over one section's page: every element and text node, in page order. Only strings
// leave it: tag names, ids, and text. A new block starts where the nearest block element around
// the text changes (Plain view's rule in sectionText, the same BLOCK_ELEMENTS: one rule, two outputs).
function piecesOf(doc: Document, fragments: Set<string>): BookPiece[] {
	const pieces: BookPiece[] = [];
	const root = doc.body ?? doc.documentElement;
	const walker = doc.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
		acceptNode: (node) =>
			node.nodeType === Node.ELEMENT_NODE && NOT_READ.includes((node as Element).localName.toLowerCase())
				? NodeFilter.FILTER_REJECT // skip it and everything inside it
				: NodeFilter.FILTER_ACCEPT,
	});
	// The Contents id this element carries (its id, or an old-style name="…"), or null.
	const targetId = (el: Element): string | null => {
		if (fragments.size === 0) return null;
		if (el.id !== "" && fragments.has(el.id)) return el.id;
		const name = el.getAttribute("name");
		return name !== null && fragments.has(name) ? name : null;
	};
	let blockEl: Element | null = null;
	// Text (or a <br>) inside "parent": start its block, if it's a new one.
	const inBlock = (parent: Element) => {
		const nodeBlock = parent.closest(BLOCK_ELEMENTS);
		if (nodeBlock === blockEl) return;
		blockEl = nodeBlock;
		pieces.push({ kind: "block", tag: nodeBlock?.localName ?? "p", target: nodeBlock !== null && targetId(nodeBlock) !== null });
	};
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		if (node.nodeType === Node.ELEMENT_NODE) {
			const el = node as Element;
			const id = targetId(el);
			if (id !== null) pieces.push({ kind: "mark", id });
			if (el.localName.toLowerCase() === "br") {
				inBlock(el);
				pieces.push({ kind: "break" });
			}
			continue;
		}
		const text = (node as Text).data;
		const parent = node.parentElement;
		if (!parent) continue;
		// Only spaces between two blocks (the page's own line breaks) start nothing.
		if (text.trim() === "" && parent.closest(BLOCK_ELEMENTS) !== blockEl) continue;
		inBlock(parent);
		const wrapperEl = parent.closest("a, sup");
		pieces.push({ kind: "text", text, wrapper: wrapperEl ? (wrapperEl.textContent ?? "") : null });
	}
	return pieces;
}

// --- Book scripts are always blocked (spec §14.3) ---
// Each page of a book is shown in an iframe (内嵌框架): a page inside Obsidian's page. A script
// (脚本) in a book page could reach Obsidian and Node.js, so your files too (the prototype
// proved it). foliate's EPUB loader sends two messages we can answer:
// - "load", before it loads a file: we say "no" to every script file;
// - "data", with each file's text: we clean every page (HTML or SVG) before it's shown.
// (The "data" message is also where the book's CSS files get their fixed font sizes made to
// follow the Font size, step 5, spec §6.)

// The safety line (a Content Security Policy, 内容安全策略) put into every book page: no
// scripts; pictures, fonts, sounds and styles only from the book itself (blob: and data:),
// never from the internet, so a book page also works offline (spec §1).
const PAGE_POLICY = [
	"default-src 'none'",
	"script-src 'none'",
	"style-src 'unsafe-inline'",
	"img-src blob: data:",
	"font-src blob: data:",
	"media-src blob: data:",
	"base-uri 'none'",
	"form-action 'none'",
].join("; ");

const PAGE_TYPES = ["application/xhtml+xml", "text/html", "image/svg+xml"];
const XHTML = "http://www.w3.org/1999/xhtml";
// Attributes that hold an address, where "javascript:…" would be a script.
const ADDRESS_ATTRIBUTE = /(^|:)(href|src|action|formaction|data)$/i;

function blockBookScripts(book: FoliateBook): void {
	const target = book.transformTarget;
	// A comic and a .txt: their pages are made by Ob Reader (fakeComic, txt-book.ts), with only a
	// picture or with the text escaped, and the safety line already in.
	if (!target) return;
	target.addEventListener("load", (event) => {
		const detail = (event as CustomEvent<FoliateLoadDetail>).detail;
		if (detail.isScript) detail.allow = false;
	});
	target.addEventListener("data", (event) => {
		const detail = (event as CustomEvent<FoliateDataDetail>).detail;
		const type = typeof detail.type === "string" ? detail.type : "";
		if (type === "text/css") {
			detail.data = Promise.resolve(detail.data).then((data) => (typeof data === "string" ? scaleFontSizes(data) : data));
			return;
		}
		if (!PAGE_TYPES.includes(type)) return;
		const cleaned = Promise.resolve(detail.data).then((data) =>
			typeof data === "string" ? cleanPage(data, type) : { text: data, type },
		);
		detail.data = cleaned.then((page) => page.text);
		detail.type = cleaned.then((page) => page.type);
	});
}

// Clean one book page: no scripts, our safety line in, and the book's own CSS put into the page.
async function cleanPage(text: string, type: string): Promise<{ text: string; type: string }> {
	let doc = new DOMParser().parseFromString(text, type as DOMParserSupportedType);
	if (doc.querySelector("parsererror")) {
		// Not good XHTML: read it as HTML instead (foliate does the same).
		type = "text/html";
		doc = new DOMParser().parseFromString(text, "text/html");
	}
	// Scripts, and a "go to another address" line (it could leave the book for the internet).
	doc.querySelectorAll('script, meta[http-equiv="refresh" i]').forEach((el) => el.remove());
	// Script in attributes: onclick="…", onload="…", href="javascript:…".
	for (const el of Array.from(doc.querySelectorAll("*"))) {
		for (const attribute of Array.from(el.attributes)) {
			const isHandler = attribute.name.toLowerCase().startsWith("on");
			const isScriptAddress = ADDRESS_ATTRIBUTE.test(attribute.name) && /^\s*javascript:/i.test(attribute.value);
			if (isHandler || isScriptAddress) el.removeAttribute(attribute.name);
		}
	}
	await putStylesInPage(doc);
	scalePageFontSizes(doc);
	addPagePolicy(doc);
	const cleanText =
		type === "text/html" ? "<!DOCTYPE html>\n" + doc.documentElement.outerHTML : new XMLSerializer().serializeToString(doc);
	return { text: cleanText, type };
}

// The fixed font sizes written in the page itself (<style> and style="…") follow the Font size too
// (book-css.ts). The CSS files are already done by then (the "data" message for text/css).
function scalePageFontSizes(doc: Document): void {
	for (const style of Array.from(doc.querySelectorAll("style"))) {
		if (style.textContent) style.textContent = scaleFontSizes(style.textContent);
	}
	for (const el of Array.from(doc.querySelectorAll("[style]"))) {
		const css = el.getAttribute("style") ?? "";
		const scaled = scaleFontSizes(css);
		if (scaled !== css) el.setAttribute("style", scaled);
	}
}

// Add the safety line as the first thing in the page's <head>.
// (An SVG page has no <head>; its scripts are already gone.)
function addPagePolicy(doc: Document): void {
	const root = doc.documentElement;
	if (root.localName !== "html") return;
	const ns = root.namespaceURI ?? XHTML;
	let head = doc.head;
	if (!head) {
		head = doc.createElementNS(ns, "head") as HTMLHeadElement;
		root.prepend(head);
	}
	const meta = doc.createElementNS(ns, "meta");
	meta.setAttribute("http-equiv", "Content-Security-Policy");
	meta.setAttribute("content", PAGE_POLICY);
	head.prepend(meta);
}

// The book's own CSS (centered titles, small capitals, indents…) comes as files that foliate
// turns into blob: links. Obsidian's own safety line blocks a blob: stylesheet in a book page
// ("Refused to load the stylesheet", seen in the prototype), but it allows CSS written in the
// page itself. So every <link> becomes a <style> with the file's text (spec §3, §14.3).
// The rule: a book page keeps no <link> at all (one to the internet wouldn't load anyway).
async function putStylesInPage(doc: Document): Promise<void> {
	for (const link of Array.from(doc.querySelectorAll("link"))) {
		const rel = (link.getAttribute("rel") ?? "").toLowerCase().split(/\s+/);
		const href = link.getAttribute("href") ?? "";
		const css = rel.includes("stylesheet") && !rel.includes("alternate") ? await readBookCss(href, 0) : null;
		if (css !== null) {
			const style = doc.createElementNS(link.namespaceURI ?? XHTML, "style");
			const media = link.getAttribute("media");
			if (media) style.setAttribute("media", media);
			// The comment marks make this work in XHTML and in HTML pages alike.
			style.textContent = "/*<![CDATA[*/\n" + css + "\n/*]]>*/";
			link.replaceWith(style);
		} else {
			link.remove();
		}
	}
	// CSS written in the page can also pull in a file with @import.
	for (const style of Array.from(doc.querySelectorAll("style"))) {
		if (style.textContent?.includes("@import")) style.textContent = await putImportsInCss(style.textContent, 0);
	}
}

// Stage 4.8 step 4: compares two CFIs with foliate's own code (for page bookmarks): below 0, a is
// before b; 0, the same place; above 0, after. NaN: a CFI it can't read.
export function compareCfi(a: string, b: string): number {
	try {
		return CFI.compare(a, b);
	} catch {
		return Number.NaN;
	}
}

// Stage 4.8 step 2: do two ranges share some text? (Ranges in two pages of the book, two documents,
// never do.) "A starts before B ends, and ends after B starts."
function rangesMeet(a: Range, b: Range | null): boolean {
	if (!b || a.startContainer.ownerDocument !== b.startContainer.ownerDocument) return false;
	try {
		// (DOM rule: END_TO_START compares a's start with b's end; START_TO_END a's end with b's start.)
		return a.compareBoundaryPoints(Range.END_TO_START, b) < 0 && a.compareBoundaryPoints(Range.START_TO_END, b) > 0;
	} catch {
		return false;
	}
}

// Stage 4.8: where a range in a book's page is on screen, in the Obsidian window's numbers. The
// page is an iframe: the range's place inside it, plus where the iframe itself is. A range on a
// part of the page that's scrolled away still gets numbers (outside the tab).
function rectOnScreen(doc: Document, range: Range): ScreenRect | null {
	const frame = doc.defaultView?.frameElement;
	if (!frame) return null;
	const inside = range.getBoundingClientRect();
	const outside = frame.getBoundingClientRect();
	if (inside.width === 0 && inside.height === 0) return null;
	return {
		left: outside.left + inside.left,
		top: outside.top + inside.top,
		right: outside.left + inside.right,
		bottom: outside.top + inside.bottom,
	};
}

// The text of one of the book's own CSS files (a blob: address inside Ob Reader).
// null: not the book's own file, or it can't be read.
async function readBookCss(href: string, depth: number): Promise<string | null> {
	if (!href.startsWith("blob:") || depth > 4) return null;
	try {
		// fetch (获取) reads the file the blob: address points to. (Obsidian's requestUrl can't
		// read blob: addresses, because it asks from outside the page.)
		// eslint-disable-next-line no-restricted-globals -- a blob: address inside Ob Reader, never the internet
		const response = await fetch(href);
		return await putImportsInCss(await response.text(), depth + 1);
	} catch (error) {
		console.warn("Ob Reader: couldn't read a CSS file of the book", error);
		return null;
	}
}

// @import "blob:…" inside CSS: put that file's text in its place, too.
// (A pattern, 正则表达式: "@import", maybe "url(", the blob: address, maybe a media list, ";".)
async function putImportsInCss(css: string, depth: number): Promise<string> {
	const IMPORT = /@import\s+(?:url\(\s*)?["']?(blob:[^"'\s)]+)["']?\s*\)?\s*([^;]*);/gi;
	let result = "";
	let last = 0;
	let match: RegExpExecArray | null;
	while ((match = IMPORT.exec(css)) !== null) {
		const [whole, href = "", media = ""] = match;
		const imported = (await readBookCss(href, depth)) ?? "";
		result += css.slice(last, match.index) + (media.trim() ? `@media ${media.trim()} {\n${imported}\n}` : imported);
		last = match.index + whole.length;
	}
	return result + css.slice(last);
}
