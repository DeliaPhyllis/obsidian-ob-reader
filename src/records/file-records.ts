// File records (文件记录) and Bookmarks (书签): what Ob Reader remembers about each file you read
// (stage 2a, spec §11). They live in one JSON file in your vault, _Ob Reader/Files.json:
//
//   { "files": {
//       "Books/Alice.epub": { "plainView": { "cfi": "epubcfi(/6/8!/4/2/10)", "fraction": 0.31 } },
//       "How To Design a Town.md": { "reader": 11 },
//       "Old/Gone.txt": { "reader": 3, "deletedOn": "2026-11-29" } } }
//
// JSON (a format for data) is plain text: { } holds named values, [ ] a list, "…" a piece of text.
// You can open the file in a text editor and read it.
//
// Stage 2b adds a "shelf" group (the book is on the Shelf, shelf.ts) and three Bookmark values:
// "atEnd" (on the very last page) and a comic's "fraction" and "pages" (spec §11.1, §15).
//
// Stage 3 adds "lastView": "reader" on a book file whose view used last is the Reader (last-view.ts),
// and in a book the Reader's Bookmark becomes a group (Chapter, Part, block, fraction, stamps;
// reader-bookmark.ts). A note keeps its number.
//
// Stage 4.5 adds "audio": a book's Audio list, its Audio place and its files' lengths (audio/audio-list.ts).
//
// Stage 4.8 adds "pageBookmarks": a book's page bookmarks, 🔖 (records/page-bookmarks.ts). They
// belong to the file, like the Bookmark: renames follow, and removing the book from the Shelf keeps them.
//
// This file only works with the records in memory, never with the real file, so the tests can
// check it (tests/file-records.test.ts). file-records-file.ts reads and writes the file.

import { type ShelfGroup, shelfGroupFrom } from "../shelf/shelf.ts";
import { type AnyReaderBookmark, type ComicReaderBookmark, type ReaderBookmark, isComicBookmark, isReaderBookmark } from "../reader/reader-bookmark.ts";
import { type AudioGroup, audioGroupFrom } from "../audio/audio-list.ts";
import { type PageBookmark, pageBookmarksFrom } from "./page-bookmarks.ts";

// --- What a File record holds (spec §11.1) ---

// Plain view's Bookmark. An EPUB: its exact place (a CFI, EPUB 定位符) and how far into the
// whole book (0–1), in case the CFI breaks. A .txt: the same, plus its two stamps (spec §7.4).
// A comic: its page number (from 1) and that page's picture name (spec §8.6).
// Stage 2b (spec §11.1): "atEnd" on the very last page, and a comic's fraction and page count, so
// the Shelf reads every book's Reading progress with one rule.
export interface PlainViewBookmark {
	cfi?: string;
	// Stage 3 (spec §10): "Sync reading progress" puts the start of the Reader's Chapter here, as the
	// address ☰ jumps to ("ch05.xhtml#chap05", a .txt's "part-3"). Plain view's next real move
	// replaces it with a CFI.
	href?: string;
	fraction?: number; // a comic too, since 2b: the bar's fraction, (last page on screen + 1) / pages
	atEnd?: true; // on the very last page (missing otherwise)
	pages?: number; // a comic's page count (2b)
	page?: number; // a comic's page (comic), from 1: the first page of the pair on screen
	image?: string; // … and its picture's name inside the CBZ, "page07.PNG"
	rule?: string; // a .txt's rule stamp (规则标记): its language and how it's cut, "en-0"
	size?: number; // a .txt's file stamp (文件标记): the file's size in bytes …
	changed?: number; // … and its last change time (milliseconds since 1970)
	// Values this version of Ob Reader doesn't know yet are kept as they are.
	[other: string]: unknown;
}

// A .txt's stamps, as the text on screen was read (spec §7.4).
export interface TxtStamps {
	rule: string;
	size: number;
	changed: number;
}

export interface FileRecord {
	language?: string; // the book's language: its code ("de"), or a name not found, as typed (spec §9.3)
	direction?: "ltr" | "rtl"; // a comic's direction, only after you changed it (spec §8.3, step 10)
	plainView?: PlainViewBookmark;
	// The Reader's Bookmark. A note: the first paragraph (block) on your page (Reader). A book (stage 3):
	// its Chapter, Part, block, fraction and stamps (reader-bookmark.ts). A comic (stage 4): its page,
	// picture name and fraction. One of the three kinds: readerBookmarkKind says which.
	reader?: AnyReaderBookmark;
	deletedOn?: string; // the day the file was deleted or went missing, "2026-11-29" (stage 4.6: with a shelf group, kept for good)
	shelf?: ShelfGroup; // stage 2b: the book is on the Shelf (with no deletedOn, shelf.ts)
	lastView?: "reader"; // stage 3: a book file whose view used last is the Reader; missing = Plain view (last-view.ts)
	audio?: AudioGroup; // stage 4.5: the book's Audio (its sound files, the Audio place; audio/audio-list.ts)
	pageBookmarks?: PageBookmark[]; // stage 4.8: 🔖 page bookmarks, in book order (records/page-bookmarks.ts)
	[other: string]: unknown;
}

// Every File record, by the file's path in the vault ("Books/Alice.epub").
export type FileRecords = Record<string, FileRecord>;

// A deleted file's record is kept this many days, then removed (spec §11.4). Stage 4.6: not a
// record with a "shelf" group (a book Not in this vault), which is kept for good.
export const DAYS_KEPT_AFTER_DELETE = 30;

// --- Reading and writing the file's text ---

// The text of Files.json → the records. A value Ob Reader can't use (a page number written as
// text, say) is left out; anything it doesn't know is kept. Text that isn't JSON, or JSON without
// a "files" part, is a broken file: { problem } says what's wrong (for the console).
export function readFilesJson(text: string): { records: FileRecords } | { problem: string } {
	let data: unknown;
	try {
		data = JSON.parse(text.replace(/^\uFEFF/, "")); // a text editor may put a BOM at the start
	} catch (error) {
		return { problem: error instanceof Error ? error.message : String(error) };
	}
	if (!isObject(data) || !isObject(data.files)) return { problem: 'no "files" part' };
	const records: FileRecords = {};
	for (const [path, raw] of Object.entries(data.files)) {
		const record = recordFrom(raw);
		if (record) records[path] = record;
	}
	return { records };
}

// The records → the text of Files.json. Sorted by path, so the file is easy to read, and two
// spaces in front of each level (缩进, indentation).
export function filesJsonText(records: FileRecords): string {
	const files: FileRecords = {};
	for (const path of Object.keys(records).sort()) files[path] = records[path] as FileRecord;
	return JSON.stringify({ files }, null, 2) + "\n";
}

// One record from the file, with the values Ob Reader can't use left out. null: not a record.
function recordFrom(raw: unknown): FileRecord | null {
	if (!isObject(raw)) return null;
	const record: FileRecord = { ...raw };
	if (record.language !== undefined && typeof record.language !== "string") delete record.language;
	if (record.reader !== undefined && !isPlace(record.reader) && !isReaderBookmark(record.reader) && !isComicBookmark(record.reader))
		delete record.reader;
	if (record.deletedOn !== undefined && !isDay(record.deletedOn)) delete record.deletedOn;
	if (record.direction !== undefined && record.direction !== "ltr" && record.direction !== "rtl") delete record.direction;
	if (record.lastView !== undefined && record.lastView !== "reader") delete record.lastView;
	if (record.plainView !== undefined) {
		if (!isObject(record.plainView)) delete record.plainView;
		else {
			const bookmark: PlainViewBookmark = { ...record.plainView };
			if (bookmark.cfi !== undefined && typeof bookmark.cfi !== "string") delete bookmark.cfi;
			if (bookmark.href !== undefined && typeof bookmark.href !== "string") delete bookmark.href;
			if (bookmark.fraction !== undefined && !isFraction(bookmark.fraction)) delete bookmark.fraction;
			if (bookmark.rule !== undefined && typeof bookmark.rule !== "string") delete bookmark.rule;
			if (bookmark.size !== undefined && !isStampNumber(bookmark.size)) delete bookmark.size;
			if (bookmark.changed !== undefined && !isStampNumber(bookmark.changed)) delete bookmark.changed;
			if (bookmark.page !== undefined && !(isPlace(bookmark.page) && bookmark.page >= 1)) delete bookmark.page;
			if (bookmark.image !== undefined && typeof bookmark.image !== "string") delete bookmark.image;
			if (bookmark.atEnd !== undefined && bookmark.atEnd !== true) delete bookmark.atEnd;
			if (bookmark.pages !== undefined && !(isPlace(bookmark.pages) && bookmark.pages >= 1)) delete bookmark.pages;
			record.plainView = bookmark;
		}
	}
	if (record.shelf !== undefined) {
		const shelf = shelfGroupFrom(record.shelf);
		if (shelf) record.shelf = shelf;
		else delete record.shelf;
	}
	if (record.audio !== undefined) {
		const audio = audioGroupFrom(record.audio);
		if (audio) record.audio = audio;
		else delete record.audio;
	}
	if (record.pageBookmarks !== undefined) {
		const list = pageBookmarksFrom(record.pageBookmarks);
		if (list && list.length > 0) record.pageBookmarks = list;
		else delete record.pageBookmarks;
	}
	return record;
}

// A copy that shares nothing with the original (so changing one never changes the other).
export function copyRecords(records: FileRecords): FileRecords {
	return JSON.parse(JSON.stringify(records)) as FileRecords;
}

// --- Bookmarks ---

// The Reader's Bookmark in a note: the first block on your page (Reader). 0 = the start (also when a
// book's Bookmark is there: a block number alone means nothing in a book).
export function readerPlace(records: FileRecords, path: string): number {
	const reader = records[path]?.reader;
	return typeof reader === "number" ? reader : 0;
}

// Stage 3 (spec §8): save the Reader's Bookmark in a book (stage 4: or a comic). Returns true when
// something changed.
export function setReaderBookmark(records: FileRecords, path: string, bookmark: ReaderBookmark | ComicReaderBookmark): boolean {
	const record = liveRecord(records, path);
	if (JSON.stringify(record.reader) === JSON.stringify(bookmark)) return false;
	record.reader = { ...bookmark };
	return true;
}

// Save the Reader's Bookmark. Returns true when something changed.
export function setReaderPlace(records: FileRecords, path: string, block: number): boolean {
	const record = liveRecord(records, path);
	if (record.reader === block) return false;
	record.reader = block;
	return true;
}

// Save Plain view's Bookmark (after a real move, spec §11.3). A .txt gives its stamps too.
// "atEnd": the very last page is on screen (2b, spec §11.1); moving back takes it away.
// Returns true when something changed. Other values in the Bookmark (from later steps) are kept.
export function setPlainViewPlace(
	records: FileRecords,
	path: string,
	place: { cfi?: string; fraction: number; atEnd: boolean; stamps?: TxtStamps },
): boolean {
	const record = liveRecord(records, path);
	const bookmark: PlainViewBookmark = { ...record.plainView, fraction: place.fraction };
	if (place.cfi) bookmark.cfi = place.cfi;
	else delete bookmark.cfi;
	delete bookmark.href; // a Sync's place (stage 3) is gone after a real move
	setAtEnd(bookmark, place.atEnd);
	if (place.stamps) Object.assign(bookmark, place.stamps);
	if (JSON.stringify(bookmark) === JSON.stringify(record.plainView)) return false;
	record.plainView = bookmark;
	return true;
}

// Stage 3 (spec §10): "Sync reading progress" moves Plain view's Bookmark to the start of the
// Reader's Chapter: its address ("href"; null: the book's very start) and its fraction. A .txt gives
// its stamps as it is now. The exact place (CFI) and atEnd go. Returns true when something changed.
export function setPlainViewStart(
	records: FileRecords,
	path: string,
	start: { href: string | null; fraction: number; stamps?: TxtStamps },
): boolean {
	const record = liveRecord(records, path);
	const bookmark: PlainViewBookmark = { ...record.plainView, fraction: start.fraction };
	delete bookmark.cfi;
	delete bookmark.atEnd;
	if (start.href) bookmark.href = start.href;
	else delete bookmark.href;
	if (start.stamps) Object.assign(bookmark, start.stamps);
	if (JSON.stringify(bookmark) === JSON.stringify(record.plainView)) return false;
	record.plainView = bookmark;
	return true;
}

// Save a comic's Bookmark in Plain view (after a real move, spec §8.6): the page number (from 1)
// and its picture's name. Since 2b also the bar's fraction, the page count and "atEnd" (spec §11.1).
// Returns true when something changed. Other values are kept.
export function setComicPlace(
	records: FileRecords,
	path: string,
	place: { page: number; image: string; fraction: number; pages: number; atEnd: boolean },
): boolean {
	const record = liveRecord(records, path);
	const bookmark: PlainViewBookmark = {
		...record.plainView,
		page: place.page,
		image: place.image,
		fraction: place.fraction,
		pages: place.pages,
	};
	setAtEnd(bookmark, place.atEnd);
	if (JSON.stringify(bookmark) === JSON.stringify(record.plainView)) return false;
	record.plainView = bookmark;
	return true;
}

// Stage 4.7 (spec §6.3): a Shelf PDF's Bookmark, your page in Obsidian's PDF view, in the comic
// shape: its page (from 1), page count, fraction and "atEnd". No picture name. Returns true when
// something changed. Other values are kept.
export function setPdfPlace(
	records: FileRecords,
	path: string,
	place: { page: number; pages: number; fraction: number; atEnd: boolean },
): boolean {
	const record = liveRecord(records, path);
	const bookmark: PlainViewBookmark = { ...record.plainView, page: place.page, fraction: place.fraction, pages: place.pages };
	setAtEnd(bookmark, place.atEnd);
	if (JSON.stringify(bookmark) === JSON.stringify(record.plainView)) return false;
	record.plainView = bookmark;
	return true;
}

// "atEnd": true only on the very last page; otherwise the key isn't there at all (spec §15).
function setAtEnd(bookmark: PlainViewBookmark, atEnd: boolean): void {
	if (atEnd) bookmark.atEnd = true;
	else delete bookmark.atEnd;
}

// Stage 4.8 (spec §6.3): a book's page bookmarks, in book order ([] = none). Not a copy: don't change it.
export function pageBookmarksOf(records: FileRecords, path: string): readonly PageBookmark[] {
	return records[path]?.pageBookmarks ?? [];
}

// Save a book's page bookmarks (an empty list: the key goes). Returns true when something changed.
export function setPageBookmarks(records: FileRecords, path: string, list: readonly PageBookmark[]): boolean {
	const before = JSON.stringify(records[path]?.pageBookmarks ?? []);
	if (JSON.stringify(list) === before) return false;
	const record = liveRecord(records, path);
	if (list.length === 0) delete record.pageBookmarks;
	else record.pageBookmarks = list.map((bookmark) => ({ ...bookmark }));
	return true;
}

// A comic's direction saved in its record (only after you changed it, spec §8.3), or undefined:
// then its ComicInfo.xml decides.
export function directionOf(records: FileRecords, path: string): "ltr" | "rtl" | undefined {
	return records[path]?.direction;
}

// You changed a comic's direction in its Aa panel (spec §8.3): saved in its record from now on,
// even when it's the same as its ComicInfo.xml says. Returns true when something changed.
export function setDirection(records: FileRecords, path: string, direction: "ltr" | "rtl"): boolean {
	const record = liveRecord(records, path);
	if (record.direction === direction) return false;
	record.direction = direction;
	return true;
}

// Where Plain view tries to open a book, in order (spec §11.3): the exact place (CFI), then the
// fraction, then (not in the list) the start. Stage 3: a Sync's place (href) comes after the CFI. A Bookmark at the very start gives an empty list.
// A .txt gives its stamps as the text is now: its CFI is used only when both stamps match the
// Bookmark's (spec §7.4). Otherwise the CFI could point into another part without any error.
export type PlaceToTry = { cfi: string } | { href: string } | { fraction: number };

export function placesToTry(bookmark: PlainViewBookmark | undefined, stamps?: TxtStamps): PlaceToTry[] {
	const places: PlaceToTry[] = [];
	if (!bookmark) return places;
	const { cfi, href, fraction } = bookmark;
	const stampsMatch =
		!stamps || (bookmark.rule === stamps.rule && bookmark.size === stamps.size && bookmark.changed === stamps.changed);
	if (typeof cfi === "string" && cfi.startsWith("epubcfi(") && stampsMatch) places.push({ cfi });
	if (typeof href === "string" && href !== "" && stampsMatch) places.push({ href });
	if (isFraction(fraction) && fraction > 0) places.push({ fraction });
	return places;
}

// --- The book's language (spec §9) ---

// The language saved for this file, or undefined: never asked yet. (An empty text counts as none.)
export function languageOf(records: FileRecords, path: string): string | undefined {
	const language = records[path]?.language?.trim();
	return language ? language : undefined;
}

// Stage 2b (spec §14): does this file have a File record (opened in the Reader before, or given a
// language)? A record kept only because its file was deleted doesn't count. Notes show 🎓 only then.
export function hasRecord(records: FileRecords, path: string): boolean {
	const record = records[path];
	return record !== undefined && record.deletedOn === undefined;
}

// Save the file's language. On a file never opened, this makes its record, with just the language
// (spec §9.4). Returns true when something changed.
export function setLanguage(records: FileRecords, path: string, language: string): boolean {
	const record = liveRecord(records, path);
	if (record.language === language) return false;
	record.language = language;
	return true;
}

// The record of a file you're reading now: made if there's none, and no longer "deleted".
function liveRecord(records: FileRecords, path: string): FileRecord {
	const record = (records[path] ??= {});
	delete record.deletedOn;
	return record;
}

// --- Renames, moves and deletes (spec §11.4) ---

// A file or a folder was renamed or moved inside Obsidian: its records follow.
// (A folder: every record inside it.) Returns true when a record moved.
export function renameRecords(records: FileRecords, oldPath: string, newPath: string): boolean {
	if (oldPath === "" || oldPath === newPath) return false;
	let moved = false;
	for (const path of Object.keys(records)) {
		const renamed = renamedPath(path, oldPath, newPath);
		if (renamed === path) continue;
		records[renamed] = records[path] as FileRecord;
		delete records[path];
		moved = true;
	}
	return moved;
}

// A file or a folder was deleted: its records get today's date as "deletedOn", and are kept
// 30 days. Returns true when a record changed.
export function markDeleted(records: FileRecords, deletedPath: string, today: string): boolean {
	let changed = false;
	for (const [path, record] of Object.entries(records)) {
		if (!isInside(path, deletedPath) || record.deletedOn !== undefined) continue;
		record.deletedOn = today;
		changed = true;
	}
	return changed;
}

// A file came back at the same path (put back from the trash): its record is back too.
// Stage 4.6 (spec §6): a book Not in this vault put back where it was loses its Where-is-it note.
export function markBack(records: FileRecords, path: string): boolean {
	const record = records[path];
	if (record?.deletedOn === undefined) return false;
	comeBack(record);
	return true;
}

// A "deleted" record is back: no "deletedOn", and (stage 4.6) no Where-is-it note.
function comeBack(record: FileRecord): void {
	delete record.deletedOn;
	delete record.shelf?.away;
}

// When Ob Reader starts (spec §11.4): a record whose file is missing (moved or deleted outside
// Obsidian) gets today's date; a "deleted" file that is there again loses its date; a record
// deleted more than 30 days ago is removed. Stage 4.6 (spec §2): except a record with a "shelf"
// group: a Shelf book whose file is missing is Not in this vault (a grey card) and is kept for
// good, with its "deletedOn" day. Returns true when anything changed.
export function tidyRecords(records: FileRecords, exists: (path: string) => boolean, today: string): boolean {
	let changed = false;
	for (const [path, record] of Object.entries(records)) {
		const there = exists(path);
		if (record.deletedOn === undefined) {
			if (there) continue;
			record.deletedOn = today;
			changed = true;
		} else if (there) {
			comeBack(record);
			changed = true;
		} else if (record.shelf === undefined && daysBetween(record.deletedOn, today) > DAYS_KEPT_AFTER_DELETE) {
			delete records[path];
			changed = true;
		}
	}
	return changed;
}

// --- v1's Reader places move in (spec §11.2) ---

// Copy v1's places (data.json's "readingPlaces": path → block) into the records, as Reader
// Bookmarks. A record that already has a Reader Bookmark keeps it: Files.json is newer.
// Returns true when something changed.
export function moveReadingPlaces(records: FileRecords, places: Record<string, unknown>): boolean {
	let changed = false;
	for (const [path, block] of Object.entries(places)) {
		if (!isPlace(block) || records[path]?.reader !== undefined) continue;
		(records[path] ??= {}).reader = block;
		changed = true;
	}
	return changed;
}

// The check before v1's places are deleted from data.json: does Files.json, as read back from
// the disk, have a Reader Bookmark for every one of them? Returns the paths that are missing.
export function placesMissing(records: FileRecords, places: Record<string, unknown>): string[] {
	return Object.entries(places)
		.filter(([path, block]) => isPlace(block) && records[path]?.reader === undefined)
		.map(([path]) => path);
}

// --- A hand edit while Obsidian is open (spec §11.3) ---

// Files.json changed on disk (you edited it by hand). "saved" is the file as Ob Reader last read
// or wrote it, "memory" is Ob Reader's records now (with changes it hasn't saved yet), "disk" is
// the file now. The result is the disk's records with Ob Reader's unsaved changes added back.
// Where the same record changed in both places, the hand edit wins ("handEditWon").
export function mergeRecords(
	saved: FileRecords,
	memory: FileRecords,
	disk: FileRecords,
): { records: FileRecords; handEditWon: string[] } {
	const records = copyRecords(disk);
	const handEditWon: string[] = [];
	const paths = new Set([...Object.keys(saved), ...Object.keys(memory)]);
	for (const path of paths) {
		const before = recordText(saved[path]);
		const mine = recordText(memory[path]);
		if (mine === before) continue; // Ob Reader didn't change this record
		if (recordText(disk[path]) !== before) {
			// changed by hand too
			if (recordText(disk[path]) !== mine) handEditWon.push(path);
			continue;
		}
		const record = memory[path];
		if (record === undefined) delete records[path];
		else records[path] = JSON.parse(JSON.stringify(record)) as FileRecord;
	}
	return { records, handEditWon };
}

function recordText(record: FileRecord | undefined): string {
	return record === undefined ? "" : JSON.stringify(record);
}

// --- Small helpers ---

// A path after a rename of oldPath (a file or a folder) to newPath.
function renamedPath(path: string, oldPath: string, newPath: string): string {
	if (path === oldPath) return newPath;
	if (path.startsWith(oldPath + "/")) return newPath + path.slice(oldPath.length);
	return path;
}

// Is "path" this file, or inside this folder?
function isInside(path: string, fileOrFolder: string): boolean {
	return path === fileOrFolder || path.startsWith(fileOrFolder + "/");
}

// Days from one day ("2026-11-01") to another ("2026-11-30"): 29.
export function daysBetween(from: string, to: string): number {
	return Math.round((dayNumber(to) - dayNumber(from)) / (24 * 60 * 60 * 1000));
}

function dayNumber(day: string): number {
	const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
	return Date.UTC(year, month - 1, date);
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPlace(value: unknown): value is number {
	return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isFraction(value: unknown): value is number {
	return typeof value === "number" && value >= 0 && value <= 1;
}

function isStampNumber(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isDay(value: unknown): value is string {
	return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}
