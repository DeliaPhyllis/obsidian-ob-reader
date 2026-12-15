// The Shelf (书架, stage 2b): the rules that say which books are on it, with no Obsidian, so the
// tests can check them (tests/shelf.test.ts).
//
// A book is on the Shelf when its File record (Files.json) has a "shelf" group and no "deletedOn"
// (spec §15). Stage 4.6: a "shelf" group WITH a "deletedOn" is a book Not in this vault (isAwayBook):
// its file is missing, the Shelf shows a grey card, and the record is kept for good. Everything the Shelf knows about one book lives in that one group:
//
//   "shelf": { "added": "2026-12-04T10:31", "finished": "2026-12-20T21:05" }
//
// - added: the Date added, with the time ("2026-12-04T10:31"); the Shelf page shows only the day.
// - finished / abandoned: when you set Finished or Abandoned by hand (at most one of them).
// - size (stage 4.6, spec §2.1): the book file's size in bytes, from Obsidian's own file list, so a
//   book Not in this vault can be matched by name and size when its file comes back (away.ts).
// - away (stage 4.6, spec §6): the Where-is-it note of a book Not in this vault ("SSD, Comics 2026"),
//   one line of at most 200 characters; taken off when the book comes back.
// - tags (stage 4.8, spec §7.1): Ob Reader's own words for the book, ["History", "2026-learning"]
//   (tags.ts: Obsidian's tag rules). No tags: no key.
// - shownName (stage 4.8, spec §8.2): the Shown name you typed in the Book details window. No key:
//   the default, what the card always showed (an EPUB's own title, else the file name).
// - group (stage 4.8 step 6, the human's change): the Group (分组) the book is in, one name
//   ("Writing"), like a folder in WeChat Read: a book is in one group or none. Not copied into notes
//   (tags are). No key: in no group. A group is only its books: it goes when its last book leaves.
// Removing a book from the Shelf drops the whole group, so its tags, Shown name and Group go too.

import type { FileRecord, FileRecords } from "../records/file-records";
import { tagsFrom } from "./tags.ts";

export interface ShelfGroup {
	added?: string;
	finished?: string;
	abandoned?: string;
	size?: number;
	away?: string;
	tags?: string[];
	shownName?: string;
	group?: string;
	// Values this version of Ob Reader doesn't know yet are kept as they are.
	[other: string]: unknown;
}

// The four Reading states (阅读状态, spec §10.1).
export type ReadingState = "not-started" | "reading" | "finished" | "abandoned";

// --- "Is this a Shelf book?" (the one test, used everywhere) ---

export function isShelfBook(record: FileRecord | undefined): boolean {
	return record?.shelf !== undefined && record.deletedOn === undefined;
}

// Stage 4.6 (spec §2): is this book Not in this vault (不在仓库中)? A "shelf" group AND a
// "deletedOn" day: its file went missing (moved off the laptop, renamed outside Obsidian, deleted).
// The Shelf shows it as a grey card; it isn't a Shelf book for anything else (isShelfBook says no).
export function isAwayBook(record: FileRecord | undefined): boolean {
	return record?.shelf !== undefined && record.deletedOn !== undefined;
}

// A Shelf book's Reading state (spec §10.1): Finished or Abandoned only when you set it; else
// Reading when it has a Bookmark (Plain view's or the Reader's), else Not started.
export function readingState(record: FileRecord): ReadingState {
	if (record.shelf?.finished !== undefined) return "finished";
	if (record.shelf?.abandoned !== undefined) return "abandoned";
	return stateFromBookmarks(record);
}

// The state the Bookmarks alone give, without a hand-set Finished or Abandoned: Reading when it has
// a Bookmark (Plain view's or the Reader's), else Not started. The card's menu shows this one as the
// first line of its READING STATE group (spec §10.2).
export function stateFromBookmarks(record: FileRecord): "not-started" | "reading" {
	return record.plainView !== undefined || record.reader !== undefined ? "reading" : "not-started";
}

// Choose a Reading state by hand (the card's menu, spec §10.2; "✓ Mark as finished", §10.3).
// One hand-set state at a time (spec §10.1): Finished deletes "abandoned", Abandoned deletes
// "finished", and "Not started"/"Reading" delete both. Bookmarks always stay. "now" is the time to
// save (shelfTime). A book already in the chosen state keeps its first date. Only books with a
// shelf group: Shelf books, and (stage 4.6) books Not in this vault, so a book can still be marked
// Finished after its file was moved away. Returns true when something changed.
export function setReadingState(records: FileRecords, path: string, state: ReadingState, now: string): boolean {
	const group = records[path]?.shelf;
	if (group === undefined) return false;
	const before = JSON.stringify(group);
	if (state === "finished") {
		group.finished ??= now;
		delete group.abandoned;
	} else if (state === "abandoned") {
		group.abandoned ??= now;
		delete group.finished;
	} else {
		delete group.finished;
		delete group.abandoned;
	}
	return JSON.stringify(group) !== before;
}

// --- Times in the shelf group ---

// A time as the shelf group saves it: "2026-12-04T10:31" (your computer's own clock).
export function shelfTime(now: Date): string {
	const two = (value: number) => String(value).padStart(2, "0");
	const day = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
	return `${day}T${two(now.getHours())}:${two(now.getMinutes())}`;
}

export function isShelfTime(value: unknown): value is string {
	return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value);
}

// The shelf group as it's read from Files.json. Not a group ({ }) → null: not on the Shelf.
// A bad time is left out, but the group stays: the book is still on the Shelf (spec §15).
export function shelfGroupFrom(raw: unknown): ShelfGroup | null {
	if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
	const group: ShelfGroup = { ...(raw as Record<string, unknown>) };
	for (const key of ["added", "finished", "abandoned"] as const) {
		if (group[key] !== undefined && !isShelfTime(group[key])) delete group[key];
	}
	// Stage 4.6: a size that isn't a whole number of bytes is left out (it's written again at start).
	if (group.size !== undefined && !isFileSize(group.size)) delete group.size;
	// Stage 4.6 (spec §6): a note that isn't text is left out; a long one is cut to 200 characters.
	if (group.away !== undefined) {
		const note = typeof group.away === "string" ? awayNoteFrom(group.away) : "";
		if (note === "") delete group.away;
		else group.away = note;
	}
	// Stage 4.8: only real tags, each once; none → no key. A Shown name that isn't text → the default.
	if (group.tags !== undefined) {
		const tags = tagsFrom(group.tags);
		if (tags.length === 0) delete group.tags;
		else group.tags = tags;
	}
	if (group.shownName !== undefined) {
		const name = typeof group.shownName === "string" ? shownNameFrom(group.shownName) : "";
		if (name === "") delete group.shownName;
		else group.shownName = name;
	}
	// Stage 4.8 step 6: a Group name that isn't text, or is empty → in no group.
	if (group.group !== undefined) {
		const name = typeof group.group === "string" ? groupNameFrom(group.group) : "";
		if (name === "") delete group.group;
		else group.group = name;
	}
	return group;
}

// --- The Shown name and tags (stage 4.8, spec §7.1, §8.2) ---

export const SHOWN_NAME_MAX = 200;

// A Shown name as it's saved: one line, no spaces at the ends, at most 200 characters. "" = the default.
export function shownNameFrom(typed: string): string {
	return Array.from(typed.replace(/\s+/g, " ").trim()).slice(0, SHOWN_NAME_MAX).join("").trim();
}

// The name a book shows: the Shown name you typed, else "byDefault" (an EPUB's own title, else the
// file name). For Shelf books and books Not in this vault (their grey card keeps it).
export function shownName(record: Readonly<FileRecord> | undefined, byDefault: string): string {
	return record?.shelf?.shownName ?? byDefault;
}

// The Book details window's Shown name field. Empty, or the same as the default → back to the default
// (no key). Only Shelf books. Returns true when it changed.
export function setShownName(records: FileRecords, path: string, typed: string, byDefault: string): boolean {
	const record = records[path];
	if (!isShelfBook(record) || record?.shelf === undefined) return false;
	const name = shownNameFrom(typed);
	const before = record.shelf.shownName;
	if (name === "" || name === byDefault) delete record.shelf.shownName;
	else record.shelf.shownName = name;
	return record.shelf.shownName !== before;
}

// A book's tags ([] = none). Only books with a shelf group have tags.
export function tagsOf(record: Readonly<FileRecord> | undefined): string[] {
	return [...(record?.shelf?.tags ?? [])];
}

// The Book details window's tags: the new list (already by tags.ts's rules). None → no key. Only
// Shelf books. Returns true when it changed.
export function setTags(records: FileRecords, path: string, tags: readonly string[]): boolean {
	const record = records[path];
	if (!isShelfBook(record) || record?.shelf === undefined) return false;
	const before = JSON.stringify(record.shelf.tags ?? []);
	const clean = tagsFrom(tags);
	if (clean.length === 0) delete record.shelf.tags;
	else record.shelf.tags = clean;
	return JSON.stringify(clean) !== before;
}

// --- Groups (stage 4.8 step 6, the human's change: WeChat Read's folders) ---

export const GROUP_NAME_MAX = 60;

// A Group name as it's saved: one line, no spaces at the ends, at most 60 characters. "" = no group.
export function groupNameFrom(typed: string): string {
	return Array.from(typed.replace(/\s+/g, " ").trim()).slice(0, GROUP_NAME_MAX).join("").trim();
}

// Two spellings of one group? (Capitals don't matter, as for tags.)
export function sameGroup(a: string, b: string): boolean {
	return a.toLowerCase() === b.toLowerCase();
}

// The group a book is in, or null.
export function groupOf(record: Readonly<FileRecord> | undefined): string | null {
	return record?.shelf?.group ?? null;
}

// Put a book in a group ("known": the groups there are now; their spelling wins), or in none
// (null or an empty name). Shelf books and books Not in this vault. Returns true when it changed.
export function setGroup(records: FileRecords, path: string, typed: string | null, known: readonly string[] = []): boolean {
	const shelf = records[path]?.shelf;
	if (shelf === undefined) return false;
	const name = groupNameFrom(typed ?? "");
	const before = shelf.group;
	if (name === "") delete shelf.group;
	else shelf.group = known.find((one) => sameGroup(one, name)) ?? name;
	return shelf.group !== before;
}

// Rename a group: every book in "from" goes to "to" (a group that's there already: they join it;
// empty: they leave their group, as Ungroup). Returns how many books changed.
export function renameGroup(records: FileRecords, from: string, to: string, known: readonly string[] = []): number {
	let changed = 0;
	for (const path of Object.keys(records)) {
		const group = groupOf(records[path]);
		if (group === null || !sameGroup(group, from)) continue;
		if (setGroup(records, path, to, known.filter((one) => !sameGroup(one, from)))) changed++;
	}
	return changed;
}

// --- The Where-is-it note (stage 4.6, spec §6) ---

export const AWAY_NOTE_MAX = 200;

// A note as it's saved: one line, no spaces at the ends, at most 200 characters. "" = no note.
export function awayNoteFrom(typed: string): string {
	return Array.from(typed.replace(/\s+/g, " ").trim()).slice(0, AWAY_NOTE_MAX).join("").trim();
}

// Write (or, with an empty text, clear) the Where-is-it note of a book Not in this vault. Only grey
// books have one. Returns true when it changed.
export function setAwayNote(records: FileRecords, path: string, typed: string): boolean {
	const record = records[path];
	if (!isAwayBook(record) || record?.shelf === undefined) return false;
	const note = awayNoteFrom(typed);
	const before = record.shelf.away;
	if (note === "") delete record.shelf.away;
	else record.shelf.away = note;
	return record.shelf.away !== before;
}

function isFileSize(value: unknown): value is number {
	return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

// Stage 4.6 (spec §2.1): write a Shelf book's size (bytes). Only Shelf books (a grey book has no
// file to measure). Returns true when the number changed (saved only then).
export function setShelfSize(records: FileRecords, path: string, size: number): boolean {
	const record = records[path];
	if (!isShelfBook(record) || record?.shelf === undefined || !isFileSize(size)) return false;
	if (record.shelf.size === size) return false;
	record.shelf.size = size;
	return true;
}

// Stage 4.6 (spec §4): a book Not in this vault is back at a new path (its file was found). The
// record has already moved there (renameRecords); its "deletedOn" day and Where-is-it note
// ("away", step 3) go, so it's a Shelf book again. Returns true when something changed.
export function markCameBack(records: FileRecords, path: string): boolean {
	const record = records[path];
	if (!isAwayBook(record) || record?.shelf === undefined) return false;
	delete record.deletedOn;
	delete record.shelf.away;
	return true;
}

// --- Joining the Shelf ---

// Put a book on the Shelf, with its Date added. A book already on it keeps its group.
// Returns true when something changed.
export function addToShelf(records: FileRecords, path: string, added: string): boolean {
	const record = (records[path] ??= {});
	if (isShelfBook(record)) return false;
	delete record.deletedOn;
	record.shelf = { added };
	return true;
}

// --- Leaving the Shelf (spec §9) ---

// Take a book off the Shelf: only its "shelf" group goes (Date added, Finished, Abandoned).
// Its Bookmarks, language and a comic's direction stay. A record left with nothing in it (a book
// imported and never opened) goes too. Stage 4.6 (spec §8): a book Not in this vault gets "today"
// as its "deletedOn", so the normal 30 days count from the day you removed it.
// Returns true when something changed.
export function removeFromShelf(records: FileRecords, path: string, today: string): boolean {
	const record = records[path];
	if (record?.shelf === undefined) return false;
	delete record.shelf;
	if (record.deletedOn !== undefined) record.deletedOn = today;
	if (Object.keys(record).length === 0) delete records[path];
	return true;
}

// --- The upgrade, once (spec §13) ---

// One row of the Reading log, as far as the upgrade needs it.
export interface LoggedRow {
	date: string; // "2026-12-01"
	start: string; // "20:06"
	file: string;
	view: string; // "Plain view" or "Reader"
}

// The time of each file's first Plain view row: "2026-12-01T20:06" (when you really started it).
// "plainView" is the word in the View column (VIEWS.plainView). Rows with a bad date or time
// are skipped.
export function firstPlainViewTimes(rows: LoggedRow[], plainView: string): Map<string, string> {
	const first = new Map<string, string>();
	for (const row of rows) {
		if (row.view !== plainView) continue;
		const time = `${row.date}T${row.start}`;
		if (!isShelfTime(time)) continue;
		const known = first.get(row.file);
		if (known === undefined || time < known) first.set(row.file, time);
	}
	return first;
}

// The upgrade: every book file with a Plain view Bookmark joins the Shelf, except records with a
// "deletedOn" day and .md notes (books opened only in the Reader have no Plain view Bookmark).
// Date added: its first Plain view row, else "now". Returns the paths that joined.
export function upgradeToShelf(records: FileRecords, firstTimes: Map<string, string>, now: string): string[] {
	const joined: string[] = [];
	for (const [path, record] of Object.entries(records)) {
		if (record.plainView === undefined || record.deletedOn !== undefined) continue;
		if (path.toLowerCase().endsWith(".md") || isShelfBook(record)) continue;
		record.shelf = { added: firstTimes.get(path) ?? now };
		joined.push(path);
	}
	return joined.sort();
}
