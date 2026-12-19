// A Shelf PDF's page rules (stage 4.7, spec §6): which pages a page change made you read, the
// PDF's Bookmark (your page), and the page the Shelf opens it at. No Obsidian here, so the tests
// can check them (tests/pdf-progress.test.ts). pdf-reading.ts uses them.
//
// Pages read (spec §6.1), like a comic in Plain view:
// - Moving FORWARD by 1 or 2 pages counts the pages you moved from (17 → 18 counts 17; in a
//   two-page layout, 17 → 19 counts 17 and 18).
// - A bigger move (the page box, the outline, a link, dragging the scroll bar) and any move back
//   count nothing. In a two-page layout the page number jumps back and forth while you scroll
//   (18 → 16 → 19 → 18 → 19, build step 1): each page has a key, and the Reading tracker counts
//   every key once per session, so that never counts a page twice.
// - The last page counts as soon as it shows.
// - Stage 11.5 step 3: "quick" (you never stopped on the page for 2 seconds: PagePause in
//   records/plain-reading.ts): a turn forward counts nothing. Flipping or rolling the wheel through
//   pages to find a place isn't reading, however slowly. The last page still counts.

// The biggest forward move that is still "turning pages".
export const MOST_PAGES_TURNED = 2;

// One page read: its key in the session (its number), and how many pages it is (always 1).
export interface PdfPageRead {
	key: string;
	count: number;
}

// Is the PDF's last page on screen? In a two-page layout the page number may be the left page of
// the last pair.
export function lastPageShown(page: number, pages: number, twoPages: boolean): boolean {
	return page >= pages - (twoPages ? 1 : 0);
}

// The pages a change from page "before" to page "now" made you read.
export function pdfPagesPassed(before: number | null, now: number, pages: number, twoPages: boolean, quick = false): PdfPageRead[] {
	const read: number[] = [];
	if (!quick && before !== null && now > before && now - before <= MOST_PAGES_TURNED) {
		for (let page = before; page < now; page++) read.push(page);
	}
	if (lastPageShown(now, pages, twoPages)) {
		for (let page = now; page <= pages; page++) if (!read.includes(page)) read.push(page);
	}
	return read.map((page) => ({ key: pdfPageKey(page), count: 1 }));
}

// A page's key in the session: "page 17". pdfPageOfKey gives the number back (stage 11.5 step 3:
// the words of the pages passed), or null for a key that isn't a PDF page's.
export function pdfPageKey(page: number): string {
	return `page ${page}`;
}

export function pdfPageOfKey(key: string): number | null {
	const match = /^page ([1-9]\d*)$/.exec(key);
	return match ? Number(match[1]) : null;
}

// The PDF's Bookmark (spec §6.3), in the comic shape Plain view's Bookmark already has: the page
// (from 1), the page count, fraction = page ÷ pages (page 120 of 480 = 25%), and atEnd on the last page.
export interface PdfPlace {
	page: number;
	pages: number;
	fraction: number;
	atEnd: boolean;
}

export function pdfPlace(page: number, pages: number, twoPages: boolean): PdfPlace {
	return { page, pages, fraction: pages > 0 ? Math.min(1, page / pages) : 0, atEnd: lastPageShown(page, pages, twoPages) };
}

// The page the Shelf opens the PDF at, from its Bookmark: its saved page, never past its last page
// (a link past it gives an error in Obsidian's PDF view, build step 1). null: page 1, no link needed.
export function pdfPageToOpen(bookmark: { page?: unknown; pages?: unknown; [other: string]: unknown } | undefined): number | null {
	const page = bookmark?.page;
	if (typeof page !== "number" || !Number.isInteger(page)) return null;
	const pages = bookmark?.pages;
	const last = typeof pages === "number" && Number.isInteger(pages) && pages >= 1 ? pages : page;
	const open = Math.min(page, last);
	return open > 1 ? open : null;
}

// Obsidian's own link part for a page: "#page=57" (as in [[Book.pdf#page=57]]).
export function pdfPageSubpath(page: number): string {
	return `#page=${page}`;
}
