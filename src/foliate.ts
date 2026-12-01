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
	type FoliateTocItem,
	type FoliateView,
	makeBook,
} from "./vendor/foliate-js/view.js";
import { scaleFontSizes } from "./book-css";
import { chapterName } from "./plain-moving";
import { type TxtBook, sectionHtml } from "./txt-book";

// If opening a book (or a jump) takes longer than this, something is stuck (research 05 §8:
// foliate waits forever for a page that never loads), and Plain view says so.
const TIME_LIMIT_SECONDS = 10;

// Why a book couldn't be opened. texts.ts turns it into words.
export type BookProblem =
	| { kind: "empty" } // the file has nothing in it
	| { kind: "broken"; extension: string } // not a zip, or a broken book inside
	| { kind: "time-limit"; seconds: number } // still not open after 10 seconds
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
}

// Pages (spec §6): 1 = One page, 2 = Two pages side by side (only when the tab is wider than tall).
export type BookPages = 1 | 2;

// A place to open a book at: its exact place (CFI), or how far into the whole book (0–1).
export type StartPlace = { cfi: string } | { fraction: number };

// What Plain view gives a book when it opens it.
export interface BookOptions {
	css: string; // our look for the book (book-css.ts)
	scrolled: boolean; // Move: Scroll (true) or Turn pages (false)
	pages: BookPages; // Pages: One page or Two pages
	// The Bookmark's places, tried in order; when none works, the very first page (spec §11.3).
	startAt: StartPlace[];
	onPlace(place: BookPlace): void; // after every move
	onMoveFailed(error: unknown): void; // a link that couldn't be followed (the time limit)
	// What happens inside a page of the book. Each page is its own document, in an iframe,
	// so these never reach Obsidian by themselves.
	onPageKey(event: KeyboardEvent): void;
	onPageWheel(event: WheelEvent): void;
	onPagePointerDown(event: PointerEvent): void;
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

async function openWith(parent: HTMLElement, options: BookOptions, make: () => Promise<FoliateBook>): Promise<OpenBook> {
	const book = new OpenBook(parent, options);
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
		// Each contents entry is a whole section (headings inside a section come in build step 7).
		splitTOCHref: (href) => [sectionOf(href), null],
		getTOCFragment: (doc) => doc.documentElement,
		isExternal: () => false, // a .txt has no links
		destroy: () => {
			for (const index of Array.from(addresses.keys())) unload(index);
		},
	};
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
	// The book's contents list (☰), made once. "contentsOf" finds our entry for foliate's own entry
	// (foliate says which of its entries you're in: view.lastLocation.tocItem).
	private contentsItems: ContentsItem[] = [];
	private readonly contentsOf = new Map<FoliateTocItem, ContentsItem>();

	constructor(parent: HTMLElement, options: BookOptions) {
		this.options = options;
		// A "custom element" (自定义元素): an HTML tag that foliate-js made itself, in
		// Obsidian's main window (that's where view.js taught the browser the tag).
		this.view = document.createElement("foliate-view") as FoliateView;
		// A section (a page of the book) loaded into its iframe: listen to it.
		this.view.addEventListener("load", (event) =>
			this.listenToPage((event as CustomEvent<FoliatePageDetail>).detail.doc),
		);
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
			this.options.onPlace(this.place((event as CustomEvent<FoliateRendererRelocateDetail>).detail.reason));
		});
		this.setScrolled(this.options.scrolled);
		this.setPages(this.options.pages);
		this.setStyles(this.options.css);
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
		const target = "cfi" in place ? place.cfi : { fraction: Math.min(1, Math.max(0, place.fraction)) };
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
	setScrolled(scrolled: boolean): void {
		this.setRendererAttribute("flow", scrolled ? "scrolled" : "paginated");
	}

	// Pages: One page or Two pages (foliate's max-column-count). foliate keeps the place.
	// While scrolling it changes nothing you can see; it's kept for turning pages again.
	setPages(pages: BookPages): void {
		this.setRendererAttribute("max-column-count", String(pages));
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

	// A chapter picked in ☰: a jump there (spec §5), with the time limit.
	goToChapter(item: ContentsItem): Promise<void> {
		const href = item.href;
		if (href === null) return Promise.resolve();
		return this.jump(() => this.view.goTo(href));
	}

	get scrolled(): boolean {
		return this.view.renderer?.scrolled === true;
	}

	// The next page (turning pages), one screen down (scrolling), or the next section at the end
	// of one. At the very end it does nothing (foliate's own).
	next(): Promise<void> {
		return this.turn(() => this.view.next());
	}

	prev(): Promise<void> {
		return this.turn(() => this.view.prev());
	}

	// A jump to a place in the whole book (0–1): the Progress line's bar.
	goToFraction(fraction: number): Promise<void> {
		return this.jump(() => this.view.goToFraction(fraction));
	}

	// While scrolling: is the screen at the top / the bottom of the section?
	// (The same checks as foliate's own next() and prev() in paginator.js.)
	sectionEdges(): { top: boolean; bottom: boolean } {
		const renderer = this.view.renderer;
		try {
			const start = renderer?.start ?? 0;
			const end = renderer?.end ?? 0;
			const viewSize = renderer?.viewSize ?? 0;
			return { top: start < 1, bottom: viewSize - end <= 2 };
		} catch {
			return { top: false, bottom: false }; // no section shown yet
		}
	}

	private async turn(go: () => Promise<void>): Promise<void> {
		this.turns++;
		try {
			await go();
		} finally {
			this.turns--;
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

	// The place now, after a "relocate" with this reason.
	private place(reason: string | null | undefined): BookPlace {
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
		return {
			fraction: typeof location?.fraction === "number" ? location.fraction : 0,
			cfi: typeof location?.cfi === "string" ? location.cfi : null,
			chapter: location?.tocItem?.label,
			atStart,
			atEnd,
			move,
		};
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
		add("pointerdown", (event) => this.options.onPagePointerDown(event as PointerEvent));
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

// Wait for a promise, but give up after TIME_LIMIT_SECONDS.
// (A race, Promise.race: whichever ends first, the opening or the time limit, wins.)
async function withTimeLimit<T>(promise: Promise<T>): Promise<T> {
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
	// A comic: its pages are made by foliate itself, with only a picture. A .txt: its pages are made
	// by Ob Reader (txt-book.ts), with the text escaped and the safety line already in.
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
