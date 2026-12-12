// Listening sessions (听力时段, stage 4.5, spec §8) for the Reading log: Listening time.
//
// The plugin has one ListeningTracker, next to the one player (book-player.ts). The player tells
// it "this book started playing" and "it stopped" (pause, the end of the tape, another book). It
// works out when a listening session starts and ends, and how many minutes really played. When a
// session ends, it gives back one row for _Ob Reader/Reading log.csv, with the View "Audio".
//
// The rules (spec §8):
// - Only playing time counts, in your own time: 30 minutes at 1.5× is 30 minutes (the clock is
//   read, not the place in the sound file). Paused time doesn't count.
// - It counts with Obsidian in the back or another tab in front: only the player decides.
// - A pause of 10 minutes (BREAK_MS, the same as reading) ends the session. Playing again after
//   that starts a new session (a new row). Another book playing ends it too.
// - Closing the book's last tab and quitting Obsidian end it (the plugin calls end()).
// - The row: Pages read 0, Words read empty (not counted).
//
// Like reading-session.ts, this file never looks at the clock itself: every method is told the
// time ("now", in milliseconds), so the tests use a fake clock (tests/listening-session.test.ts).

import { VIEWS } from "../records/reading-log.ts";
import { renamedPath } from "../words/sentence-list.ts";
import { BREAK_MS, type LogRow, type SessionSnapshot, rowFrom, worthKeeping } from "../records/reading-session.ts";

// The book's language for the row: its own name ("English") and its code ("en").
export interface BookLanguage {
	language: string;
	languageCode: string;
}

// The session going on now.
interface OpenListening {
	book: string; // the book's path in the vault
	language: BookLanguage;
	startMs: number; // when it first played
	activeMs: number; // playing time already counted
	playingSince: number | null; // playing since then (null: paused)
	pausedSince: number; // when it last stopped (used only while paused)
}

export class ListeningTracker {
	private open: OpenListening | null = null;

	// The player started playing this book. Returns the row of a session that ended first: a
	// 10-minute pause, or another book (0 or 1 rows).
	started(now: number, book: string, language: BookLanguage): LogRow[] {
		const open = this.open;
		if (open !== null && open.book === book && open.playingSince !== null) return []; // already playing
		const ended = open !== null && open.book !== book ? this.end(now) : this.endIfBreak(now);
		if (this.open === null) {
			this.open = { book, language: { ...language }, startMs: now, activeMs: 0, playingSince: now, pausedSince: now };
		} else this.open.playingSince = now;
		return ended;
	}

	// The player stopped (paused, or the tape ended). The time since it started playing counts.
	stopped(now: number): void {
		const open = this.open;
		if (open === null || open.playingSince === null) return;
		this.count(now);
		open.playingSince = null;
		open.pausedSince = now;
	}

	// The timer asks every 15 seconds: has a 10-minute pause ended the session?
	tick(now: number): LogRow[] {
		return this.endIfBreak(now);
	}

	// The session ends now: the book's last tab closed, or Obsidian quits. Playing time up to now counts.
	end(now: number): LogRow[] {
		const open = this.open;
		if (open === null) return [];
		this.count(now);
		return this.finish();
	}

	// A file or folder was renamed or moved: the row will have the book's new path.
	rename(oldPath: string, newPath: string): void {
		if (this.open !== null) this.open.book = renamedPath(this.open.book, oldPath, newPath);
	}

	// The book of the session going on now, or null.
	get bookPath(): string | null {
		return this.open?.book ?? null;
	}

	// The session going on now, for data.json (a crash turns it into a row at the next start), with
	// the playing time up to now. null = no session now.
	snapshot(now: number): SessionSnapshot | null {
		const open = this.open;
		if (open === null) return null;
		const playing = open.playingSince === null ? 0 : Math.max(0, now - open.playingSince);
		return {
			file: open.book,
			view: VIEWS.audio,
			language: open.language.language,
			languageCode: open.language.languageCode,
			startMs: open.startMs,
			activeMs: open.activeMs + playing,
			pages: 0,
			words: null,
		};
	}

	// --- Helpers ---

	// Add the playing time since it started playing (while playing; never less than 0).
	private count(now: number): void {
		const open = this.open;
		if (open === null || open.playingSince === null) return;
		open.activeMs += Math.max(0, now - open.playingSince);
		open.playingSince = now;
	}

	// Paused for 10 minutes: the session ended back then.
	private endIfBreak(now: number): LogRow[] {
		const open = this.open;
		if (open === null || open.playingSince !== null || now - open.pausedSince < BREAK_MS) return [];
		return this.finish();
	}

	private finish(): LogRow[] {
		const open = this.open;
		if (open === null) return [];
		const snapshot = this.snapshot(open.playingSince ?? open.pausedSince);
		this.open = null;
		if (snapshot === null) return [];
		const row = rowFrom(snapshot);
		return worthKeeping(row) ? [row] : [];
	}
}
