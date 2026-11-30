// The facade (门面) for foliate-js: the ONLY file in Ob Reader that talks to foliate-js
// (spec §14.1). foliate-js is someone else's code, copied into src/vendor/foliate-js/
// (vendoring, 拷贝进插件). The rest of Ob Reader only uses what this file offers, so a later
// update of foliate-js touches this one file.

import { type FoliateBook, type FoliateDataDetail, type FoliateLoadDetail, type FoliateView, makeBook } from "./vendor/foliate-js/view.js";

// If opening a book takes longer than this, something is stuck (research 05 §8: foliate waits
// forever for a page that never loads), and Plain view says so instead of a white page.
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

// Open a book file (its bytes, read by Obsidian) inside "parent", on its first page.
// "css" is our look for the book (book-css.ts), put in before the first page shows, so the
// page never flashes white in a dark theme.
export async function openBook(parent: HTMLElement, data: ArrayBuffer, fileName: string, css: string): Promise<OpenBook> {
	if (data.byteLength === 0) throw new BookOpenError({ kind: "empty" });
	const book = new OpenBook(parent);
	try {
		await withTimeLimit(book.start(data, fileName, css));
	} catch (error) {
		book.close(); // also stops the opening if it's still going on (time limit)
		throw error;
	}
	return book;
}

// One open book, in one tab.
export class OpenBook {
	// The <foliate-view> element: foliate's whole book, pages and all.
	private readonly view: FoliateView;
	private book: FoliateBook | null = null;
	private closed = false;

	constructor(parent: HTMLElement) {
		// A "custom element" (自定义元素): an HTML tag that foliate-js made itself, in
		// Obsidian's main window (that's where view.js taught the browser the tag).
		this.view = document.createElement("foliate-view") as FoliateView;
		parent.append(this.view);
	}

	// The steps of opening (openBook waits for them, with the time limit).
	// After each wait, it checks whether the book was closed meanwhile (the tab was closed, or
	// the time limit ran out), and then stops.
	async start(data: ArrayBuffer, fileName: string, css: string): Promise<void> {
		// foliate's checks care about capitals (".CBZ" isn't ".cbz"), so it gets a lower-case name.
		const lowerName = fileName.toLowerCase();
		let book: FoliateBook;
		try {
			book = await makeBook(new File([data], lowerName));
		} catch (error) {
			const extension = lowerName.includes(".") ? (lowerName.split(".").pop() ?? "") : "";
			throw new BookOpenError({ kind: "broken", extension }, error);
		}
		this.book = book;
		if (this.closed) return this.stop();
		blockBookScripts(book);
		await this.view.open(book);
		if (this.closed) return this.stop();
		this.setStyles(css);
		// No place given: foliate starts at the very first page (the cover, if there is one).
		await this.view.init({});
		if (this.closed) return this.stop();
	}

	// Put our CSS into every page of the book (again after Obsidian's theme changed).
	setStyles(css: string): void {
		this.view.renderer?.setStyles?.(css);
	}

	// Close the book (spec §14.4). Safe to call more than once.
	close(): void {
		this.closed = true;
		this.stop();
	}

	// The cleaning up itself.
	// 1. foliate's close(), inside a "try", because it can fail half-way. It stops foliate's
	//    watchers: the ResizeObserver (尺寸监视器) on each page, and the light/dark watcher.
	//    One ResizeObserver can't be stopped from outside (foliate stops the wrong one), but
	//    after close() it has no page left to lay out, so it does nothing.
	// 2. book.destroy(): gives back the memory of the book's pictures and pages
	//    (close() alone keeps them).
	// 3. The <foliate-view> element leaves the page.
	private stop(): void {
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
	if (!target) return; // a comic: its pages are made by foliate itself, with only a picture
	target.addEventListener("load", (event) => {
		const detail = (event as CustomEvent<FoliateLoadDetail>).detail;
		if (detail.isScript) detail.allow = false;
	});
	target.addEventListener("data", (event) => {
		const detail = (event as CustomEvent<FoliateDataDetail>).detail;
		const type = typeof detail.type === "string" ? detail.type : "";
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
	addPagePolicy(doc);
	const cleanText =
		type === "text/html" ? "<!DOCTYPE html>\n" + doc.documentElement.outerHTML : new XMLSerializer().serializeToString(doc);
	return { text: cleanText, type };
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
