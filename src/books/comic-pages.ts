// Comics in Plain view (spec §8): the parts that are only counting and reading text, with no
// Obsidian and no foliate in them, so the tests can check them (tests/comic-pages.test.ts).
// "Page" here always means page (comic): one picture in the CBZ file.
// Page numbers in the code start at 0 (the cover is page 0); on screen they start at 1.

// --- Which files in the CBZ are pages (spec §8.1) ---

// Picture endings foliate can show. Capitals don't matter ("page07.PNG" is a page).
const PICTURE_ENDINGS = [".jpg", ".jpeg", ".png", ".gif", ".bmp", ".webp", ".svg", ".jxl", ".avif"];

// The pictures' types (MIME types), so the browser knows what each one is.
const PICTURE_TYPES: Record<string, string> = {
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".png": "image/png",
	".gif": "image/gif",
	".bmp": "image/bmp",
	".webp": "image/webp",
	".svg": "image/svg+xml",
	".jxl": "image/jxl",
	".avif": "image/avif",
};

// The names of every file in the zip → the pages, in reading order.
// - A picture ending, whatever its capitals.
// - Not a folder, and not the hidden copies a Mac puts in a zip ("__MACOSX/…", "._page01.jpg"):
//   they end in ".jpg" too, but they aren't pictures.
// - Natural order (自然排序): "page2" before "page10", as foliate does.
export function comicPages(names: string[]): string[] {
	const collator = new Intl.Collator([], { numeric: true });
	return names
		.filter((name) => {
			if (name.endsWith("/")) return false;
			const parts = name.split("/");
			const fileName = parts[parts.length - 1] ?? "";
			if (parts.includes("__MACOSX") || fileName.startsWith("._")) return false;
			return pictureEnding(name) !== null;
		})
		.sort((a, b) => collator.compare(a, b));
}

// "Comic/page07.PNG" → "image/png". "" for an ending that isn't a picture.
export function pictureType(name: string): string {
	const ending = pictureEnding(name);
	return ending ? (PICTURE_TYPES[ending] ?? "") : "";
}

function pictureEnding(name: string): string | null {
	const lower = name.toLowerCase();
	return PICTURE_ENDINGS.find((ending) => lower.endsWith(ending)) ?? null;
}

// --- ComicInfo.xml, the comic's label file (spec §8.1, §8.3, §9.1) ---

export interface ComicInfo {
	rightToLeft: boolean; // <Manga>YesAndRightToLeft</Manga>; plain "Yes" only means "manga"
	language: string | null; // <LanguageISO>ja</LanguageISO>, for the language box
}

// Is this the label file? "ComicInfo.xml", whatever its capitals, in the zip's top folder.
export function isComicInfo(name: string): boolean {
	return name.toLowerCase() === "comicinfo.xml";
}

// The label file's text → what Ob Reader uses from it. Read with two patterns (正则表达式), not a
// full XML reader, so the tests can check it; capitals in the tag names don't matter.
export function readComicInfo(xml: string): ComicInfo {
	const value = (tag: string) => new RegExp(`<${tag}>\\s*([^<]*?)\\s*</${tag}>`, "i").exec(xml)?.[1] ?? "";
	const language = value("LanguageISO");
	return {
		rightToLeft: value("Manga").toLowerCase() === "yesandrighttoleft",
		language: language === "" ? null : language,
	};
}

// --- Which pages show (spec §8.2) ---

// The pages on screen: from "first" to "last" (the same page when one shows).
export interface ShownPages {
	first: number;
	last: number;
}

// With Two pages the cover shows alone, then 2+3, 4+5 … (counted from 1), as foliate does it.
// In code numbers: [0], [1, 2], [3, 4] … The last pair can be one page alone.
// "page" is any page of the pair. With one page on screen (a tab taller than wide), only "page".
export function shownPages(page: number, total: number, twoPages: boolean): ShownPages {
	if (!twoPages || page <= 0) return { first: page, last: page };
	const first = page % 2 === 1 ? page : page - 1;
	return { first, last: Math.min(first + 1, total - 1) };
}

// Grey ends (spec §8.2): "before" can't go on the cover, "next" can't on the last page (or pair).
export function atComicStart(shown: ShownPages): boolean {
	return shown.first <= 0;
}

export function atComicEnd(shown: ShownPages, total: number): boolean {
	return shown.last >= total - 1;
}

// --- The Progress line (spec §8.4) ---

// How much of the bar is filled: every page counts the same (not foliate's fraction, which is
// weighted by each picture's file size). The last page fills it.
export function comicBarFraction(shown: ShownPages, total: number): number {
	return total > 0 ? Math.min(1, (shown.last + 1) / total) : 0;
}

// A click or a drag on the bar (0–1, already turned around in right to left) → the page there.
export function comicPageAt(fraction: number, total: number): number {
	if (total <= 0) return 0;
	return Math.min(total - 1, Math.max(0, Math.floor(fraction * total)));
}

// --- A comic's Bookmark (spec §8.6) ---

// The Bookmark's two values: the page number (from 1, the first page of the pair on screen) and
// that page's picture name.
export interface ComicBookmark {
	page?: number;
	image?: string;
}

// Where to open the comic: the picture by its name, then by its number, then (null) the start.
// So a CBZ with pages added or removed still opens on the same picture.
export function comicStartPage(pages: string[], bookmark: ComicBookmark | undefined): number | null {
	if (!bookmark) return null;
	if (typeof bookmark.image === "string") {
		const byName = pages.indexOf(bookmark.image);
		if (byName >= 0) return byName;
	}
	const page = bookmark.page;
	if (typeof page === "number" && Number.isInteger(page) && page >= 1 && page <= pages.length) return page - 1;
	return null;
}

// --- Memory (spec §8.1) ---

// Pages more than this far from the page being loaded are let go of (unloaded, 释放内存).
export const PAGES_KEPT_AROUND = 5;

// Of the pages loaded now, the ones to let go of when "page" is loaded.
export function pagesToUnload(loaded: number[], page: number, keep = PAGES_KEPT_AROUND): number[] {
	return loaded.filter((other) => Math.abs(other - page) > keep);
}

// --- Release 1.8.1 (spec §6): the next page loaded early ---

// After page "page" was loaded: the page(s) to make ready, so → swaps almost at once. One page: the
// next page; Two pages: the next pair. Page numbers go the reading way, so a comic read right to left
// gets the same numbers (only the side the next page shows on changes). None after the last page.
export function pagesToLoadEarly(page: number, total: number, twoPages: boolean): number[] {
	const next = shownPages(page, total, twoPages).last + 1;
	if (next >= total) return [];
	const pair = shownPages(next, total, twoPages);
	const pages: number[] = [];
	for (let other = pair.first; other <= pair.last; other++) pages.push(other);
	return pages;
}

// --- Go to page (spec §8.5) ---

// What the page box keeps of what you typed or pasted: only the digits 0–9 ("p. 12" → "12").
// Full-width digits (１２, from a Chinese input method) become normal ones first.
export function pageBoxDigits(text: string): string {
	return text
		.replace(/[０-９]/g, (digit) => String(digit.charCodeAt(0) - 0xff10))
		.replace(/[^0-9]/g, "");
}

// The page box's text when you press Enter → the page to go to (from 0), or null: the box is
// empty, so Enter does nothing. A number below 1 goes to the first page, one above the last page
// to the last page.
export function pageFromBox(text: string, total: number): number | null {
	const digits = pageBoxDigits(text);
	if (digits === "" || total <= 0) return null;
	const typed = Number(digits.replace(/^0+(?=\d)/, ""));
	return Math.min(total, Math.max(1, typed)) - 1;
}
