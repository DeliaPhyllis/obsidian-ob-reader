// Plain view's Reading log counting (stage 2a spec §12.4): what you MOVED PAST, after each move.
//
// - A book (EPUB, .txt): "Words read" by paragraph (段落). A paragraph counts once you've moved past
//   its end: turning pages, the paragraphs that ended on the page (book) you turned forward from;
//   scrolling, a paragraph that has gone off the top. A paragraph longer than the screen counts
//   piece by piece, so a .txt that is one giant paragraph still counts. "Pages read": one screen
//   of text moved past = one page (book); with Two pages side by side a turn counts 2.
// - A comic (CBZ): "Pages read" = the pages (comic) you turned forward from. Its words (stage 11.5
//   step 3) come from its Comic text file when the row is made (estimate-words.ts), not from here.
// - Both: the book's last page counts as soon as it shows. Turning back and jumps (☰, the bar,
//   a link, the page box) count nothing. Stage 11.5 step 3: turning pages, a page counts only if
//   you stopped on it for MIN_PAGE_MS (2 seconds) at least once: no click, key or wheel roll for
//   that long while it was on screen (PagePause). Flipping or rolling through pages to find a place,
//   however slowly, isn't reading. Scrolling is left as it was (a gentle scroll moves a few lines
//   at a time). Each page and paragraph once per session: every one gets
//   a key (a name), and the tracker (reading-session.ts) keeps each key once.
//
// Words are counted with the browser's word cutter (分词器, Intl.Segmenter) for every language,
// English too: 我喜欢读书 = 我 / 喜欢 / 读书 = 3 words (spec §12.4). Not v1's Word rules: those exist
// because a Word in the Reader is colored and clicked; Plain view only counts.
//
// This file knows nothing about Obsidian or foliate-js: foliate.ts reads the page on screen and
// hands over plain text and numbers, so tests/plain-reading.test.ts can check every rule.

// A place in a section's text: which paragraph (counted from 0 in the section), and how many
// characters (字符) into that paragraph's text.
export interface TextPoint {
	block: number;
	offset: number;
}

// What a book shows on screen after a move.
export interface ShownBook {
	kind: "book";
	section: number; // which section (one HTML file of an EPUB, one part of a .txt)
	blocks: readonly string[]; // the text of every paragraph in that section
	start: TextPoint; // the first text on screen
	end: TextPoint; // the last text on screen
	columns: number; // turning pages: how many pages (book) side by side (1 or 2)
	scroll: ScrollPlace | null; // scrolling: where the screen is, in pixels. null: turning pages
}

// Scrolling (pixels, 像素): how far down the section the screen's top is, the screen's height, and
// the whole section's height.
export interface ScrollPlace {
	top: number;
	screen: number;
	height: number;
}

// What a comic shows: the page (comic) or the pair on screen, counted from 0.
export interface ShownComic {
	kind: "comic";
	first: number;
	last: number;
}

export type Shown = ShownBook | ShownComic;

// A move: "turn" (a page turn or a scroll by you), "jump" (☰, the bar, a link, the page box), or
// null (foliate moving by itself: opening, a new layout).
export type ReadingMove = "turn" | "jump" | null;

// What one move made you move past. Each page or paragraph has a key, so it counts once a session.
export interface MovedPast {
	pages: { key: string; count: number }[];
	paragraphs: { key: string; words: number }[];
}

// One paragraph (or the piece of one) moved past: its number, and how many of its characters count.
export interface PassedBlock {
	block: number;
	chars: number;
}

// Stage 11.5 step 3: the shortest stop on a page (book, comic or PDF) that makes it count when you
// turn away from it: a moment with no click, key or wheel roll. (Shelf PDFs use it too.)
// 2 seconds (the human's choice: 3 missed fast reading in Chinese, scrolling on quickly).
export const MIN_PAGE_MS = 2000;

// Did you stop on the page on screen, or only pass through it? (Stage 11.5 step 3; the human's idea:
// not how long a page stays, but the gaps between your actions.) It keeps the longest quiet moment
// (no click, key or wheel roll) since the page came on screen. Reading has such stops, even when
// the wheel is rolled a few notches at a time; flipping or rolling on without stopping has none,
// however long the page stays. Every time is given ("now", milliseconds), so tests use a fake clock.
export class PagePause {
	private lastMs: number;
	private longestMs = 0;

	constructor(now = 0) {
		this.lastMs = now;
	}

	// A page came on screen by itself (opening, a new layout): the clock starts again.
	restart(now: number): void {
		this.lastMs = now;
		this.longestMs = 0;
	}

	// You clicked, pressed a key or rolled the wheel.
	action(now: number): void {
		this.longestMs = Math.max(this.longestMs, now - this.lastMs);
		this.lastMs = now;
	}

	// The page changed (you turned away from it). True when it was only passed through: no stop of
	// MIN_PAGE_MS while it was on screen. The clock starts again for the new page.
	turnedAway(now: number): boolean {
		this.action(now);
		const quick = this.longestMs < MIN_PAGE_MS;
		this.longestMs = 0;
		return quick;
	}
}

// What did this move make you move past?
// "before": what was on screen before the move (null: nothing yet). "now": what's on screen now.
// "atEnd": the book's (or comic's) very last page is on screen now. "language": the book's code,
// for the word cutter. "quick": you didn't stop on "before" (PagePause), so a page turn passes
// nothing (scrolling and the last page count as always).
export function movedPast(
	before: Shown | null,
	now: Shown,
	move: ReadingMove,
	atEnd: boolean,
	language: string,
	quick = false,
): MovedPast {
	const result: MovedPast = { pages: [], paragraphs: [] };
	// foliate's own moves count nothing (spec §12.3).
	if (move === null) return result;
	if (now.kind === "comic") {
		// A turn toward the end: the pages you turned forward from (each page number once).
		if (move === "turn" && !quick && before?.kind === "comic" && now.first > before.first) comicPages(result, before);
		if (atEnd) comicPages(result, now);
		return result;
	}
	if (move === "turn" && before?.kind === "book") {
		if (now.section > before.section) {
			// On to a later section: the rest of the section you left counts. Turning pages, that's
			// the page you left (the section's last); scrolling, everything below the old screen top.
			if (before.scroll) {
				passText(result, before, before.start, sectionEnd(before), before, language);
				scrollPages(result, before, before.scroll.top, before.scroll.height, true);
			} else if (!quick) {
				passPage(result, before, language);
			}
		} else if (now.section === before.section && comparePoints(now.start, before.start) > 0) {
			if (before.scroll && now.scroll) {
				// Scrolled down: the text that went off the top of the screen.
				passText(result, now, before.start, now.start, now, language);
				scrollPages(result, now, before.scroll.top, now.scroll.top, false);
			} else if (!quick) {
				passPage(result, before, language);
			}
		}
	}
	// The last page counts as soon as it shows: there's no Finish page in Plain view (spec §12.4).
	if (atEnd) {
		passText(result, now, now.start, sectionEnd(now), now, language);
		if (now.scroll) scrollPages(result, now, now.scroll.top, now.scroll.height, true);
		else pageKey(result, now);
	}
	return result;
}

// Which paragraphs of a section count when you move past the text from "from" to "to" (not
// counting what's before "from": you skipped it, or it counted already).
// - A paragraph that ENDS between them counts whole.
// - The paragraph "to" is in the middle of counts up to "to", but only when it's longer than the
//   screen: it fills the whole screen "screen" (it starts at or before the screen's start and goes
//   on past its end). A normal paragraph waits until you've moved past its end.
// Spaces at a paragraph's end don't count as its text (the page may end before them).
export function passedBlocks(
	blocks: readonly string[],
	from: TextPoint,
	to: TextPoint,
	screen: { start: TextPoint; end: TextPoint },
): PassedBlock[] {
	const passed: PassedBlock[] = [];
	const last = Math.min(to.block, blocks.length - 1);
	for (let block = Math.max(0, from.block); block <= last; block++) {
		const length = (blocks[block] ?? "").trimEnd().length;
		if (length === 0) continue; // nothing but spaces
		if (block === from.block && length <= from.offset) continue; // it ended before "from"
		if (block < to.block || length <= to.offset) {
			passed.push({ block, chars: length });
		} else {
			const longerThanScreen = screen.start.block === block && screen.end.block === block && screen.end.offset < length;
			if (longerThanScreen && to.offset > 0) passed.push({ block, chars: to.offset });
		}
	}
	return passed;
}

// How many words a text has, with the browser's word cutter for this language. A word is what the
// cutter calls "word-like": not spaces, not punctuation (标点). A language code the browser doesn't
// know (a name saved as typed) uses its general rules.
export function countWords(text: string, language: string): number {
	let count = 0;
	for (const piece of segmenterFor(language).segment(text)) if (piece.isWordLike) count++;
	return count;
}

// Which comes first in a section's text: -1, 0 (the same place) or 1.
export function comparePoints(a: TextPoint, b: TextPoint): number {
	if (a.block !== b.block) return a.block < b.block ? -1 : 1;
	if (a.offset !== b.offset) return a.offset < b.offset ? -1 : 1;
	return 0;
}

// --- Helpers ---

// The page (book) on screen counts: its paragraphs that ended there, and its pages.
function passPage(result: MovedPast, page: ShownBook, language: string): void {
	passText(result, page, page.start, page.end, page, language);
	pageKey(result, page);
}

// A page (book) while turning pages: named after the section and where its text starts. With Two
// pages side by side it counts 2.
function pageKey(result: MovedPast, page: ShownBook): void {
	result.pages.push({ key: `${page.section}:${page.start.block}:${page.start.offset}`, count: page.columns });
}

// The paragraphs moved past from "from" to "to" (passedBlocks), with their words.
function passText(
	result: MovedPast,
	shown: ShownBook,
	from: TextPoint,
	to: TextPoint,
	screen: { start: TextPoint; end: TextPoint },
	language: string,
): void {
	for (const { block, chars } of passedBlocks(shown.blocks, from, to, screen)) {
		const text = (shown.blocks[block] ?? "").slice(0, chars);
		result.paragraphs.push({ key: `${shown.section}:${block}`, words: countWords(text, language) });
	}
}

// Scrolling: the screen heights of text that went past the top, from "from" down to "to" (pixels).
// The section is cut into screen-high slices (0, 1, 2 …); a slice counts once you've scrolled past
// its end. "toEnd": you left the section at its bottom (or it's the book's last), so the leftover
// slice at the end counts too (spec §12.4: "a leftover part at a section's end counts 1").
function scrollPages(result: MovedPast, shown: ShownBook, from: number, to: number, toEnd: boolean): void {
	const screen = shown.scroll?.screen ?? 0;
	if (screen <= 0) return;
	for (let slice = Math.max(0, Math.floor(from / screen)); slice * screen < to; slice++) {
		const sliceEnd = (slice + 1) * screen;
		if (sliceEnd <= from) continue;
		if (sliceEnd <= to || toEnd) result.pages.push({ key: `${shown.section}:s${slice}`, count: 1 });
	}
}

function comicPages(result: MovedPast, shown: ShownComic): void {
	for (let page = shown.first; page <= shown.last; page++) result.pages.push({ key: `c${page}`, count: 1 });
}

// A comic page's number (from 0) from its key in the session ("c3" → 3), or null for a key that
// isn't a comic page's (stage 11.5 step 3: the words of the pages passed).
export function comicPageOfKey(key: string): number | null {
	const match = /^c(0|[1-9]\d*)$/.exec(key);
	return match ? Number(match[1]) : null;
}

// The end of a section's text: after its last paragraph.
function sectionEnd(shown: ShownBook): TextPoint {
	return { block: shown.blocks.length, offset: 0 };
}

// One word cutter per language, made once (making one takes a moment).
const segmenters = new Map<string, Intl.Segmenter>();
function segmenterFor(language: string): Intl.Segmenter {
	let segmenter = segmenters.get(language);
	if (!segmenter) {
		try {
			segmenter = new Intl.Segmenter(language || undefined, { granularity: "word" });
		} catch {
			segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
		}
		segmenters.set(language, segmenter);
	}
	return segmenter;
}
