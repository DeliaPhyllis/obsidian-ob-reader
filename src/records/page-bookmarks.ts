// Page bookmarks (页面书签, stage 4.8 spec §6): 🔖 marks the page you're on, in every book kind
// (EPUB, .txt, comic, PDF). One list per book, kept in its File record in Files.json:
//
//   "pageBookmarks": [
//     { "cfi": "epubcfi(/6/14!/4/2/1:0)", "fraction": 0.231, "label": "Chapter 3 · 'What IS a…'", "added": "2026-12-14T20:14" },
//     { "page": 12, "fraction": 0.025, "label": "Page 12", "added": "2026-12-14T20:20" }
//   ]
//
// - An EPUB or .txt page bookmark: the CFI (EPUB 定位符) where the page on screen starts, and how far
//   into the whole book (0–1). A .txt also keeps its two stamps (rule, size, changed), like Plain
//   view's Bookmark: when they no longer match the text, its CFI may point at other words, so only
//   the fraction is used.
// - A comic or PDF page bookmark: the page number (from 1), and a fraction.
// - The label is made when it's added (the Chapter and the page's first words; "Page 12"), and you
//   can rename it: the new label is just saved.
//
// The list's rules, with no Obsidian, so the tests can check them (tests/page-bookmarks.test.ts).
// Comparing two CFIs is foliate's own code: books/foliate.ts gives it (compareCfi) as "compare".

import type { TxtStamps } from "./file-records.ts";

export interface PageBookmark {
	cfi?: string; // an EPUB or .txt: where the page starts
	page?: number; // a comic or PDF: the page, from 1
	fraction?: number; // how far into the whole book (0–1): the .txt fallback, and the order
	label: string;
	added: string; // when it was added, "2026-12-14T20:14"
	rule?: string; // a .txt's stamps (spec §7.4 of 2a), as the text was when it was added
	size?: number;
	changed?: number;
	// Values this version of Ob Reader doesn't know yet are kept as they are.
	[other: string]: unknown;
}

// What's on screen now, to ask "does this page have a page bookmark?" (spec §6.1):
// - "book": an EPUB or .txt: the CFIs where the text on screen starts and ends (a .txt: with its stamps);
// - "pages": a comic or PDF: the first and last page on screen (from 1; a two-page spread: two).
export type PageOnScreen = { kind: "book"; start: string; end: string; stamps?: TxtStamps } | { kind: "pages"; first: number; last: number };

// Compares two CFIs: below 0, a is before b; 0, the same place; above 0, after. NaN: can't tell.
export type CompareCfi = (a: string, b: string) => number;

// --- Reading the list from Files.json ---

// The list as Files.json has it → the page bookmarks Ob Reader can use (an entry with no label, or
// no place at all, is left out). undefined: not a list.
export function pageBookmarksFrom(raw: unknown): PageBookmark[] | undefined {
	if (!Array.isArray(raw)) return undefined;
	const list: PageBookmark[] = [];
	for (const entry of raw) {
		if (typeof entry !== "object" || entry === null || Array.isArray(entry)) continue;
		const bookmark = { ...(entry as Record<string, unknown>) } as PageBookmark;
		if (typeof bookmark.label !== "string") continue;
		if (typeof bookmark.added !== "string") bookmark.added = "";
		if (bookmark.cfi !== undefined && !(typeof bookmark.cfi === "string" && bookmark.cfi.startsWith("epubcfi("))) delete bookmark.cfi;
		if (bookmark.page !== undefined && !isPageNumber(bookmark.page)) delete bookmark.page;
		if (bookmark.fraction !== undefined && !isFraction(bookmark.fraction)) delete bookmark.fraction;
		if (bookmark.cfi === undefined && bookmark.page === undefined && bookmark.fraction === undefined) continue;
		list.push(bookmark);
	}
	return list;
}

// --- The rules ---

// Which page bookmarks are on the page on screen (spec §6.1, "this page has one": it falls between the
// start and the end of what's on screen). An EPUB's or .txt's: its CFI from the start (included) to
// the end (not included); a .txt's only when its stamps still match. A comic's or PDF's: its page.
export function bookmarksOnPage(list: readonly PageBookmark[], screen: PageOnScreen, compare: CompareCfi): PageBookmark[] {
	return list.filter((bookmark) => isOnPage(bookmark, screen, compare));
}

function isOnPage(bookmark: PageBookmark, screen: PageOnScreen, compare: CompareCfi): boolean {
	if (screen.kind === "pages") return bookmark.page !== undefined && bookmark.page >= screen.first && bookmark.page <= screen.last;
	if (bookmark.cfi === undefined || !stampsMatch(bookmark, screen.stamps)) return false;
	return compare(bookmark.cfi, screen.start) >= 0 && compare(bookmark.cfi, screen.end) < 0;
}

// 🔖 (or its command): the page on screen has page bookmarks → they go; none → "added" joins the
// list, in book order. Gives the new list, and whether one was added.
export function togglePageBookmark(
	list: readonly PageBookmark[],
	screen: PageOnScreen,
	added: PageBookmark,
	compare: CompareCfi,
): { list: PageBookmark[]; added: boolean } {
	const onPage = bookmarksOnPage(list, screen, compare);
	if (onPage.length > 0) return { list: list.filter((bookmark) => !onPage.includes(bookmark)), added: false };
	return { list: sortPageBookmarks([...list, added]), added: true };
}

// In book order: by page (a comic, a PDF), else by how far into the book; the same place: the older first.
export function sortPageBookmarks(list: readonly PageBookmark[]): PageBookmark[] {
	return [...list].sort((a, b) => placeNumber(a) - placeNumber(b) || a.added.localeCompare(b.added));
}

function placeNumber(bookmark: PageBookmark): number {
	return bookmark.page ?? bookmark.fraction ?? 0;
}

// A page bookmark's own key in its list: its place (two can't be at the same place: 🔖 removes the
// one there). For the list's ✎ ✕ and its rows.
export function bookmarkKey(bookmark: PageBookmark): string {
	if (bookmark.cfi !== undefined) return `cfi:${bookmark.cfi}`;
	if (bookmark.page !== undefined) return `page:${bookmark.page}`;
	return `at:${bookmark.fraction ?? 0}`;
}

// ✕: the list without this page bookmark.
export function removePageBookmark(list: readonly PageBookmark[], key: string): PageBookmark[] {
	return list.filter((bookmark) => bookmarkKey(bookmark) !== key);
}

// ✎: the list with this page bookmark's new label. An empty label (only spaces) keeps the old one.
export function renamePageBookmark(list: readonly PageBookmark[], key: string, label: string): PageBookmark[] {
	const name = label.replace(/\s+/g, " ").trim();
	if (name === "") return [...list];
	return list.map((bookmark) => (bookmarkKey(bookmark) === key ? { ...bookmark, label: name } : bookmark));
}

// Where a click on a page bookmark goes (a jump): an EPUB's or .txt's CFI (a .txt's only when its
// stamps match), else its fraction; a comic's or PDF's page. null: nowhere it can go.
export type BookmarkTarget = { cfi: string } | { fraction: number } | { page: number };

export function bookmarkTarget(bookmark: PageBookmark, stamps?: TxtStamps): BookmarkTarget | null {
	if (bookmark.page !== undefined) return { page: bookmark.page };
	if (bookmark.cfi !== undefined && stampsMatch(bookmark, stamps)) return { cfi: bookmark.cfi };
	if (bookmark.fraction !== undefined) return { fraction: bookmark.fraction };
	return null;
}

// A .txt page bookmark's stamps are the text's now (no stamps on either side: an EPUB, they match).
function stampsMatch(bookmark: PageBookmark, stamps: TxtStamps | undefined): boolean {
	if (!stamps) return true;
	return bookmark.rule === stamps.rule && bookmark.size === stamps.size && bookmark.changed === stamps.changed;
}

// --- The label ---

// The page's first words for an EPUB's or .txt's label (spec §6.1): spaces and line breaks made one
// space, cut at about 40 letters (a Chinese, Japanese or Korean letter counts as 2, so about 20 of
// them), at a space if there's one in the second half; "…" when it was cut (a comma or full stop
// just before it goes).
export const FIRST_WORDS_WIDTH = 40;

export function firstWords(text: string): string {
	const words = text.replace(/\s+/g, " ").trim();
	let width = 0;
	let end = 0;
	for (const letter of words) {
		width += CJK.test(letter) ? 2 : 1;
		if (width > FIRST_WORDS_WIDTH) break;
		end += letter.length;
	}
	if (end >= words.length) return words;
	const space = words.lastIndexOf(" ", end);
	const cut = space > end / 2 ? space : end;
	return `${words.slice(0, cut).replace(/[\s,.;:\u3001\u3002\uFF0C\uFF1B\uFF1A]+$/u, "")}…`; // no comma or space before …
}

// --- Small helpers ---

// Chinese, Japanese and Korean letters and punctuation (the same list as pdf/pdf-quote.ts).
const CJK = /[\u3000-\u303F\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/u;

function isPageNumber(value: unknown): value is number {
	return typeof value === "number" && Number.isInteger(value) && value >= 1;
}

function isFraction(value: unknown): value is number {
	return typeof value === "number" && value >= 0 && value <= 1;
}
