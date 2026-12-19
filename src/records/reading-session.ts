// Reading sessions (阅读时段) for the Reading log (step 14, spec §11).
//
// Each open Reader has one ReadingTracker. It watches what you do and works out:
// - when a reading session starts and ends,
// - how many minutes you were really reading,
// - which Pages and Words you read.
// When a session ends, it gives back one row for _Ob Reader/Reading log.csv (reading-log.ts).
//
// The rules (spec §11, and Claude's choices written in spec §11 "Details"):
// - Time counts only while the Reader is the tab in front AND Obsidian is the window in front,
//   and only up to 2 minutes after your last click, scroll or Page turn ("still reading").
// - Time is counted when Ob Reader sees you again: your next click or scroll, or leaving the
//   Reader (another tab, another window, closing the Text, quitting Obsidian). Then it knows you
//   were there. If you just walk away, the minutes after your last click never count, because
//   nothing shows you were reading them.
// - 10 minutes with no click, scroll or Page turn = a break: the session ends, and the row is
//   written. Coming back starts a new session (a new row).
//
// This file knows nothing about Obsidian and never looks at the clock itself: every method is
// told the time ("now", in milliseconds 毫秒). So the tests can use a fake clock (假时钟) and
// check 10 minutes in a moment (tests/reading-session.test.ts).

import { todayString } from "../words/vocabulary.ts";
import type { ReadingKind } from "./reading-log";
import type { PageWordsOf } from "./estimate-words.ts";

// After a click, scroll or Page turn, you count as reading for 2 minutes.
export const STILL_READING_MS = 2 * 60 * 1000;
// 10 minutes with no click, scroll or Page turn: the session ends.
export const BREAK_MS = 10 * 60 * 1000;
// Stage 11.5 step 3: a session with nothing read is written only from 30 seconds on (worthKeeping).
export const SHORTEST_EMPTY_SECONDS = 30;

// One row of the Reading log (spec §11).
export interface LogRow {
	date: string; // "2026-11-26": the day the session started
	start: string; // "20:15": when it started
	minutes: number; // only the time you were really reading, rounded to whole minutes
	seconds: number; // the same time in whole seconds (stage 11.5: a 20-second session isn't 0)
	file: string; // "Reading/BBC shops.md": the file's path in the vault (the File column, stage 2a)
	view: string; // "Reader" (Learning time) or "Plain view" (Reading time, stage 2a). Step 15.
	language: string; // "English", "Deutsch": the language's own name. Step 15; stage 2a for other languages.
	languageCode: string; // "en", "de": its code (stage 2a)
	pages: number; // Pages you moved past with → or Finish page (Plain view: pages (book) or pages (comic))
	// the Words on those Pages, repeats too (with "No pages": the Words you scrolled past).
	// null = not counted (a comic in Plain view): the cell stays empty (stage 2a spec §12.1).
	words: number | null;
	// Words guessed, not counted (stage 11.5 spec §4: a scanned PDF page, a comic page no Engine
	// has read). Kept apart from words, never added to it. null = nothing guessed: the cell is empty.
	// Only Shelf PDFs and comics in Plain view fill it (step 3: records/estimate-words.ts).
	wordsEstimated: number | null;
}

// A session that's still going, as it's kept in data.json (every 15 seconds or so).
// If Obsidian crashes or quits before the session ends, the next start turns it into a row,
// so a long session isn't lost.
export interface SessionSnapshot {
	file: string;
	view: string;
	language: string;
	languageCode: string;
	startMs: number;
	activeMs: number;
	pages: number;
	words: number | null;
	// Stage 11.5 step 3: the session's guessed words so far. Missing (saved before 11.5) = none.
	wordsEstimated?: number | null;
}

// A block (paragraph, heading, list item) you read, and how many Words it has.
export interface ReadBlock {
	index: number; // its number in the Text
	words: number;
}

// The session going on now.
interface OpenSession {
	startMs: number;
	activeMs: number; // the reading time already counted
	lastMs: number; // your last click, scroll or Page turn (or coming back to the Reader)
	counting: boolean; // has the Reader been in front since lastMs, with that time not counted yet?
	// Each Page you read (each counts once) → how many pages it is. The Reader: the Page's first
	// block → 1. Plain view (stage 2a): a key from plain-reading.ts → 1, or 2 with Two pages.
	pages: Map<number | string, number>;
	// Each block you read (each counts once) → its Words. Plain view: a paragraph's key; a piece of a
	// long paragraph counts again with more words, so the biggest count is kept.
	blocks: Map<number | string, number>;
}

// Plain view's pages and paragraphs moved past by one move (plain-reading.ts, MovedPast).
export interface PassedParts {
	pages: { key: string; count: number }[];
	paragraphs: { key: string; words: number }[];
}

export class ReadingTracker {
	private file: string;
	private kind: ReadingKind;
	private inFront: boolean;
	private open: OpenSession | null = null;
	private readonly countsWords: boolean | PageWordsOf;

	// "file" is the file's path in the vault. "kind": the View and the file's language, for the
	// row's View, Language and Language code columns (step 15, stage 2a). "inFront": is the Reader
	// in front right now? "countsWords": true = the Words of the blocks read; false = no words
	// (Words read stays empty); a function (stage 11.5 step 3, a Shelf PDF or a comic in Plain view)
	// = it gives Words read and Words estimated from the keys of the pages passed (estimate-words.ts).
	constructor(file: string, kind: ReadingKind, inFront = false, countsWords: boolean | PageWordsOf = true) {
		this.file = file;
		this.kind = { ...kind };
		this.inFront = inFront;
		this.countsWords = countsWords;
	}

	// You clicked, scrolled or turned a Page. Starts a session if none is going on.
	// Returns the row of a session that a break ended (0 or 1 rows).
	activity(now: number): LogRow[] {
		const ended = this.endIfBreak(now);
		const open = this.open;
		if (open === null) {
			this.open = {
				startMs: now,
				activeMs: 0,
				lastMs: now,
				counting: this.inFront,
				pages: new Map(),
				blocks: new Map(),
			};
		} else {
			this.count(now); // you're here again: the time since your last click counts
			open.lastMs = now;
			open.counting = this.inFront;
		}
		return ended;
	}

	// The Reader came to the front (front = true) or went behind (false): another tab, another
	// window. Coming back to a session counts as a click (you came back to read). But it doesn't
	// start a new session (Obsidian starting with the Reader open isn't reading): only a click,
	// scroll or Page turn does. Going away ends the counting: the time before it counts (up to
	// 2 minutes after your last click), nothing after it.
	setInFront(now: number, front: boolean): LogRow[] {
		if (front === this.inFront) return [];
		if (front) {
			this.inFront = true;
			const ended = this.endIfBreak(now);
			return this.open === null ? ended : this.activity(now);
		}
		const ended = this.endIfBreak(now);
		this.count(now);
		this.inFront = false;
		return ended;
	}

	// You moved past a Page (→ or Finish page). "pageStart" is its first block; "blocks" are its
	// blocks with their Words. A Page you read twice in one session counts once.
	// Stage 3 (spec §12.3): in a book one session goes on across Chapters, so "text" names the
	// Chapter and Part ("3:1"): block 42 of Chapter 3 isn't block 42 of Chapter 4. A note gives none.
	pagePassed(now: number, pageStart: number, blocks: ReadBlock[], text?: string): LogRow[] {
		const ended = this.activity(now);
		this.open?.pages.set(blockKey(pageStart, text), 1);
		this.blocksRead(blocks.map((block) => ({ key: blockKey(block.index, text), words: block.words })));
		return ended;
	}

	// Plain view (stage 2a): a move by you, and the pages (book or comic) and paragraphs it made you
	// move past (plain-reading.ts). Each key counts once; a jump or a turn back passes nothing,
	// but it's still you doing something (spec §12.3).
	movedPast(now: number, passed: PassedParts): LogRow[] {
		const ended = this.activity(now);
		const open = this.open;
		if (open) for (const page of passed.pages) open.pages.set(page.key, page.count);
		this.blocksRead(passed.paragraphs);
		return ended;
	}

	// "No pages": you scrolled past these blocks. Each block counts once. "text": as in pagePassed.
	scrolledPast(now: number, blocks: ReadBlock[], text?: string): LogRow[] {
		const ended = this.activity(now);
		this.blocksRead(blocks.map((block) => ({ key: blockKey(block.index, text), words: block.words })));
		return ended;
	}

	// The timer (计时器) asks every few seconds: has a break ended the session?
	tick(now: number): LogRow[] {
		return this.endIfBreak(now);
	}

	// The session ends now: you closed the Text, opened another file in its tab, or quit Obsidian.
	// That's you doing something, so the time since your last click counts (up to 2 minutes).
	end(now: number): LogRow[] {
		const ended = this.endIfBreak(now);
		if (this.open === null) return ended;
		this.count(now);
		return this.finish();
	}

	// The file was renamed or moved: the row will have its new path.
	rename(file: string): void {
		this.file = file;
	}

	get filePath(): string {
		return this.file;
	}

	// The session going on now, for data.json. null = no session now.
	snapshot(): SessionSnapshot | null {
		const open = this.open;
		if (open === null) return null;
		let words = 0;
		open.blocks.forEach((count) => (words += count));
		let pages = 0;
		open.pages.forEach((count) => (pages += count));
		const fromPages = typeof this.countsWords === "function" ? this.countsWords(pageKeys(open)) : null;
		return {
			file: this.file,
			view: this.kind.view,
			language: this.kind.language,
			languageCode: this.kind.languageCode,
			startMs: open.startMs,
			activeMs: open.activeMs,
			pages,
			words: fromPages ? fromPages.words : this.countsWords ? words : null,
			wordsEstimated: fromPages ? fromPages.estimated : null,
		};
	}

	// --- Helpers ---

	// Count the time since your last click, while the Reader was in front: up to now, but never
	// more than 2 minutes (after that, you count as not reading any more).
	private count(now: number): void {
		const open = this.open;
		if (open === null || !open.counting) return;
		const end = Math.min(now, open.lastMs + STILL_READING_MS);
		open.activeMs += Math.max(0, end - open.lastMs);
		open.counting = false;
	}

	// 10 minutes since your last click: the session ended back then. The time after your last
	// click isn't counted (nothing showed you were reading).
	private endIfBreak(now: number): LogRow[] {
		const open = this.open;
		if (open === null || now - open.lastMs < BREAK_MS) return [];
		return this.finish();
	}

	private finish(): LogRow[] {
		const snapshot = this.snapshot();
		this.open = null;
		if (snapshot === null) return [];
		const row = rowFrom(snapshot);
		return worthKeeping(row) ? [row] : [];
	}

	private blocksRead(blocks: { key: number | string; words: number }[]): void {
		const open = this.open;
		if (open === null) return;
		for (const { key, words } of blocks) open.blocks.set(key, Math.max(words, open.blocks.get(key) ?? 0));
	}
}

// The keys of the pages passed in a session (Plain view's and PDFs' keys are names: "c3", "page 17").
function pageKeys(open: OpenSession): string[] {
	const keys: string[] = [];
	open.pages.forEach((_count, key) => {
		if (typeof key === "string") keys.push(key);
	});
	return keys;
}

// A block's key in a session: its number in a note (42), the Chapter, Part and number in a book ("3:1:42").
function blockKey(index: number, text?: string): number | string {
	return text === undefined ? index : `${text}:${index}`;
}

// A session (ended, or found in data.json after a crash) → its row in the Reading log.
// Minutes are rounded (四舍五入): 1 minute 29 seconds → 1, 1 minute 30 seconds → 2.
// Seconds are rounded the same way (stage 11.5): 40.4 seconds → 40, 40.5 → 41.
// Every row is made here (the Reader, Plain view, PDFs, Audio), so every View gets Seconds.
export function rowFrom(snapshot: SessionSnapshot): LogRow {
	const start = new Date(snapshot.startMs);
	return {
		date: todayString(start),
		start: timeString(start),
		minutes: Math.round(snapshot.activeMs / 60000),
		seconds: Math.round(snapshot.activeMs / 1000),
		file: snapshot.file,
		view: snapshot.view,
		language: snapshot.language,
		languageCode: snapshot.languageCode,
		pages: snapshot.pages,
		words: snapshot.words,
		wordsEstimated: snapshot.wordsEstimated ?? null,
	};
}

// Is this row worth writing? Always with a Page or a Word read (counted or estimated). With
// nothing read, only from SHORTEST_EMPTY_SECONDS on: a few seconds with nothing read (a Text
// opened and closed, pages flipped through) is no reading and only looks strange in the file;
// a longer one is real time (studying one Page in the Reader, Audio, a long page in Plain view).
// Stage 11.5 step 1 wrote every session with seconds > 0; step 3 (the human's choice) left out
// the short empty ones.
export function worthKeeping(row: LogRow): boolean {
	return row.pages > 0 || (row.words ?? 0) > 0 || (row.wordsEstimated ?? 0) > 0 || row.seconds >= SHORTEST_EMPTY_SECONDS;
}

// 20:15 (the 24-hour clock, like the dates: the same on every computer).
export function timeString(time: Date): string {
	const hours = String(time.getHours()).padStart(2, "0");
	const minutes = String(time.getMinutes()).padStart(2, "0");
	return `${hours}:${minutes}`;
}
