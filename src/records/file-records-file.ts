// The File records file: _Ob Reader/Files.json in your vault (stage 2a, spec §11).
// One File record per file you read, with its Bookmarks (Plain view's and the Reader's).
// file-records.ts has the records themselves; this file reads and writes the real file.
//
// How it works:
// - When Obsidian starts, the file is read once into memory (内存). Bookmarks change in memory,
//   and the file is saved at most once every 5 seconds, plus at once when a book closes and when
//   Obsidian quits or Ob Reader stops.
// - The safe save, like v1's files: a new copy first ("Files.json.tmp"), then swapped in.
//   The first save of each day copies the file to _Ob Reader/Backups/Files 2026-11-30.json
//   (the newest 7 are kept, backups.ts).
// - A hand edit while Obsidian is open is read again, not written over: Bookmarks Ob Reader
//   hadn't saved yet are added back; where the same record changed in both, the hand edit wins.
// - A broken file (not JSON any more) restores itself: it's kept as "Files (broken 2026-11-30).json",
//   and Ob Reader loads the newest backup (when Obsidian starts) or writes the records it has in
//   memory (while Obsidian is open: those are newer than any backup).
// - v1's Reader places move in from data.json once (moveReadingPlaces), the safe way:
//   copy them into the file, read the file back to check, and only then delete them from data.json.
//
// Reading and writing here is "synchronous" (同步): Ob Reader waits for the disk. The file is small
// (100 books ≈ 25 KB), so that takes a few milliseconds, and the last Bookmark is really in the file
// before Obsidian quits or the plugin reloads.

import { FileSystemAdapter, Notice, TAbstractFile, debounce } from "obsidian";
import * as fs from "fs";
import * as path from "path";
import { VOCABULARY_FOLDER } from "../words/vocabulary-file";
import { BACKUPS_KEPT, BACKUP_FOLDER_NAME, FILES_BACKUP, backupDate, backupName, backupsToDelete, needsBackup } from "./backups";
import {
	type FileRecord,
	type FileRecords,
	type PlaceToTry,
	type PlainViewBookmark,
	type TxtStamps,
	copyRecords,
	directionOf,
	filesJsonText,
	hasRecord,
	languageOf,
	markBack,
	markDeleted,
	mergeRecords,
	moveReadingPlaces,
	pageBookmarksOf,
	placesMissing,
	placesToTry,
	readFilesJson,
	readerPlace,
	renameRecords,
	setComicPlace,
	setDirection,
	setLanguage,
	setPageBookmarks,
	setPlainViewPlace,
	setPdfPlace,
	setPlainViewStart,
	setReaderBookmark,
	setReaderPlace,
	tidyRecords,
} from "./file-records";
import {
	type ReadingState,
	addToShelf,
	groupOf,
	isAwayBook,
	isShelfBook,
	markCameBack,
	removeFromShelf,
	renameGroup,
	setAwayNote,
	setGroup,
	setReadingState,
	setShelfSize,
	setShownName,
	setTags,
	shownName,
	tagsOf,
	upgradeToShelf,
} from "../shelf/shelf";
import { allTags } from "../shelf/tags";
import { awayMatch, sizeDiffers } from "../shelf/away";
import { BOOK_ENDINGS } from "../books/book-types";
import { type BookView, setLastView, viewToOpen } from "./last-view";
import type { ComicReaderBookmark, ReaderBookmark } from "../reader/reader-bookmark";
import { type AudioGroup, renameAudio, setLength, withFiles } from "../audio/audio-list";
import { todayString } from "../words/vocabulary";
import type { PageBookmark } from "./page-bookmarks";
import type ObReaderPlugin from "../main";
import { TEXTS } from "../texts";

export const FILES_PATH = `${VOCABULARY_FOLDER}/Files.json`;
// Stage 2b: books copied in from your computer go here (spec §7.3). Unlike Ob Reader's other files,
// they're followed when renamed or deleted, like any book (spec §9.1).
export const SHELF_BOOKS_FOLDER = `${VOCABULARY_FOLDER}/Books`;
// Stage 4.5: sound files copied in from your computer go into a folder per book here (spec §3), and
// are followed when renamed, like the books in Books/.
export const AUDIO_FOLDER = `${VOCABULARY_FOLDER}/Audio`;
const JSON_ENDING = ".json";

// Save at most once every 5 seconds while you read (spec §11.3).
const SAVE_EVERY_MS = 5000;
// After the file changes on disk, wait a moment before reading it (an editor may still be writing).
const CHECK_DELAY_MS = 300;

// What the file looks like from outside: its size and the time it was last written.
// Another size or time than Ob Reader's own last read or write = someone else wrote it.
interface Stat {
	size: number;
	mtimeMs: number;
}

type DiskRead = { kind: "missing" } | { kind: "read"; text: string; stat: Stat } | { kind: "error"; error: unknown };

export class FileRecordsFile {
	private readonly plugin: ObReaderPlugin;
	// The records in memory: the file plus the changes not saved yet.
	private records: FileRecords = {};
	// The records as Ob Reader last read or wrote them (to see what a hand edit changed).
	private saved: FileRecords = {};
	// The file's stat when Ob Reader last read or wrote it. null = there was no file.
	private known: Stat | null = null;
	// false: the file is there, but couldn't be read. Then it's never written (it would lose your
	// Bookmarks); Ob Reader tries to read it again before each save.
	private readable = true;
	private saveTimer: number | null = null;
	// The message after a save failed (shown once, until a save works again).
	private failedNotice: Notice | null = null;
	private unreadableNotice: Notice | null = null;
	private checkSoon = debounce(() => this.checkDisk(), CHECK_DELAY_MS, true);

	constructor(plugin: ObReaderPlugin) {
		this.plugin = plugin;
	}

	// --- Starting and stopping ---

	// When Obsidian starts: read the file (a broken one restores itself from its newest backup).
	load(): void {
		const fullPath = this.fullPath();
		if (fullPath === null) return; // only on the desktop app
		const disk = readDisk(fullPath);
		if (disk.kind === "missing") return; // no file yet: it's made at the first save
		if (disk.kind === "error") return this.cantRead(disk.error);
		const parsed = readFilesJson(disk.text);
		if ("records" in parsed) {
			this.take(parsed.records, disk.stat);
			return;
		}
		// Broken (spec §11.5): keep it under another name, and load the newest good backup.
		console.error(`Ob Reader: ${FILES_PATH} is broken (${parsed.problem})`);
		const brokenName = keepBroken(fullPath);
		if (brokenName === null) return this.cantRead(new Error("the broken file couldn't be renamed"));
		const backup = newestGoodBackup(fullPath);
		this.records = backup?.records ?? {};
		this.saved = {};
		this.known = null;
		this.writeNow();
		const message = backup ? TEXTS.filesRestored(backup.day, brokenName) : TEXTS.filesRestoredNoBackup(brokenName);
		new Notice(message, 0); // stays until you click it
	}

	// v1's Reader places (data.json's "readingPlaces") move into Files.json, once (spec §11.2):
	// 1. copy them into the records, 2. save the file, 3. read it back and check that every place
	// is in it, 4. only then delete them from data.json. If any step fails, they stay in data.json,
	// and the next start tries again. (Called after load().)
	async moveReadingPlaces(): Promise<void> {
		const settings = this.plugin.settings;
		const places = settings.readingPlaces;
		if (places === undefined) return;
		moveReadingPlaces(this.records, places); // 1. (memory has them now, whatever happens next)
		if (!this.writeNow()) return; // 2.
		const fullPath = this.fullPath();
		const disk = fullPath === null ? null : readDisk(fullPath); // 3.
		const back = disk?.kind === "read" ? readFilesJson(disk.text) : null;
		const missing = back && "records" in back ? placesMissing(back.records, places) : Object.keys(places);
		if (missing.length > 0) {
			console.error("Ob Reader: these Reader places aren't in Files.json yet, so they stay in data.json", missing);
			return;
		}
		delete settings.readingPlaces; // 4.
		await this.plugin.saveSettings();
	}

	// Once Obsidian has finished starting (it knows every file now):
	// - records of files that are missing get a "deletedOn" date; old ones (30 days) are removed;
	// - Ob Reader starts noticing hand edits to Files.json.
	watch(): void {
		const plugin = this.plugin;
		const vault = plugin.app.vault;
		if (tidyRecords(this.records, (path) => vault.getAbstractFileByPath(path) !== null, todayString())) this.saveSoon();
		const onEvent = (file: TAbstractFile, oldPath?: string) => {
			if (file.path === FILES_PATH || oldPath === FILES_PATH) this.checkSoon();
		};
		plugin.registerEvent(vault.on("modify", (file) => onEvent(file)));
		plugin.registerEvent(vault.on("create", (file) => onEvent(file)));
		plugin.registerEvent(vault.on("delete", (file) => onEvent(file)));
		plugin.registerEvent(vault.on("rename", (file, oldPath) => onEvent(file, oldPath)));
		// Coming back to Obsidian (from a text editor) also looks.
		plugin.registerDomEvent(window, "focus", () => this.checkSoon());
	}

	// Save now if a save is waiting: when a book closes, Obsidian quits, or Ob Reader stops.
	flush(): void {
		if (this.saveTimer !== null) this.writeNow();
	}

	// Ob Reader stops: save what's waiting, and take the messages away.
	close(): void {
		this.flush();
		this.stopTimer();
		this.checkSoon.cancel();
		this.failedNotice?.hide();
		this.unreadableNotice?.hide();
	}

	// --- Bookmarks ---

	readerPlace(path: string): number {
		return readerPlace(this.records, path);
	}

	setReaderPlace(path: string, block: number): void {
		if (setReaderPlace(this.records, path, block)) this.saveSoon();
	}

	// Stage 3 (spec §8): the Reader's Bookmark in a book (stage 4: or a comic), as Files.json has it (an old number, a
	// Bookmark, or nothing). reader-bookmark.ts decides what it's worth.
	readerBookmark(path: string): unknown {
		return this.records[path]?.reader;
	}

	setReaderBookmark(path: string, bookmark: ReaderBookmark | ComicReaderBookmark): void {
		if (setReaderBookmark(this.records, path, bookmark)) this.saveSoon();
	}

	// Where Plain view tries to open this book, in order (then the start). A .txt gives its stamps.
	plainViewPlaces(path: string, stamps?: TxtStamps): PlaceToTry[] {
		return placesToTry(this.records[path]?.plainView, stamps);
	}

	// After a real move in Plain view (spec §11.3). A .txt gives its stamps too (spec §7.4).
	setPlainViewPlace(path: string, place: { cfi?: string; fraction: number; atEnd: boolean; stamps?: TxtStamps }): void {
		if (setPlainViewPlace(this.records, path, place)) this.saveSoon();
	}

	// Stage 3 (spec §10): Sync moves Plain view's Bookmark to the Reader's Chapter start. Saved at
	// once: it's something you asked for (and Plain view may open it right away).
	setPlainViewStart(path: string, start: { href: string | null; fraction: number; stamps?: TxtStamps }): void {
		if (!setPlainViewStart(this.records, path, start)) return;
		this.saveSoon();
		this.flush();
	}

	// Plain view's Bookmark as it is (a comic's: its page number and picture name; stage 3: the
	// Sync box's "its place now").
	plainViewBookmark(path: string): PlainViewBookmark | undefined {
		return this.records[path]?.plainView;
	}

	// A comic's Bookmark (spec §8.6): its page number and picture name, if it has one.
	comicBookmark(path: string): PlainViewBookmark | undefined {
		return this.records[path]?.plainView;
	}

	// Stage 4 (spec §11.2): "Sync reading progress" in a comic puts the Reader's page here, saved at
	// once (like setPlainViewStart), so a Plain view opened right after finds it.
	syncComicPlace(path: string, place: { page: number; image: string; fraction: number; pages: number; atEnd: boolean }): void {
		if (!setComicPlace(this.records, path, place)) return;
		this.saveSoon();
		this.flush();
	}

	// After a real move in a comic (spec §8.6; 2b: also its fraction, page count and atEnd).
	setComicPlace(path: string, place: { page: number; image: string; fraction: number; pages: number; atEnd: boolean }): void {
		if (setComicPlace(this.records, path, place)) this.saveSoon();
	}

	// Stage 4.7 (spec §6.3): a Shelf PDF's page changed in Obsidian's PDF view. Written at most every
	// few seconds, like every Bookmark (SAVE_EVERY_MS).
	setPdfPlace(path: string, place: { page: number; pages: number; fraction: number; atEnd: boolean }): void {
		if (setPdfPlace(this.records, path, place)) this.saveSoon();
	}

	// A comic's own direction, only once you changed it (spec §8.3); else undefined.
	directionOf(path: string): "ltr" | "rtl" | undefined {
		return directionOf(this.records, path);
	}

	// You changed a comic's direction (spec §8.3): saved at once, like the language (an answer you gave).
	setDirection(path: string, direction: "ltr" | "rtl"): void {
		if (!setDirection(this.records, path, direction)) return;
		this.saveSoon();
		this.flush();
	}

	// --- The book's language (spec §9) ---

	languageOf(path: string): string | undefined {
		return languageOf(this.records, path);
	}

	// Stage 2b (spec §14): does this file have a File record? (Notes show 🎓 only then.)
	hasRecord(path: string): boolean {
		return hasRecord(this.records, path);
	}

	// You chose it in the language box: saved at once (not 5 seconds later), because it's an
	// answer you gave, not a page you turned.
	setLanguage(path: string, language: string): void {
		if (!setLanguage(this.records, path, language)) return;
		this.saveSoon();
		this.flush();
	}

	// --- Page bookmarks (stage 4.8, spec §6; records/page-bookmarks.ts) ---

	// A book's page bookmarks, in book order ([] = none). A copy: changing it changes nothing here.
	pageBookmarks(path: string): PageBookmark[] {
		return pageBookmarksOf(this.records, path).map((bookmark) => ({ ...bookmark }));
	}

	// 🔖, ✎ or ✕: the new list. Saved at once, like the language (something you did, not a page you
	// turned); every Plain view and PDF tab shows it (shelfChanged).
	setPageBookmarks(path: string, list: readonly PageBookmark[]): void {
		if (!setPageBookmarks(this.records, path, list)) return;
		this.saveSoon();
		this.flush();
	}

	// --- The view used last (stage 3, spec §9, last-view.ts) ---

	// Which view this book file opens in: "reader" or "plain".
	viewToOpen(path: string): BookView {
		return viewToOpen(this.records[path], path);
	}

	// 🎓, ✕ or the card menu's "Open in …" line: saved at once, like the language (a choice you made).
	setLastView(path: string, view: BookView): void {
		if (!setLastView(this.records, path, view)) return;
		this.saveSoon();
		this.flush();
	}

	// --- The Shelf (stage 2b, shelf.ts) ---

	// Is this book on the Shelf? (A "shelf" group and no "deletedOn": the one test, spec §1.)
	isShelfBook(path: string): boolean {
		return isShelfBook(this.records[path]);
	}

	// Every Shelf book's path and File record, for the Shelf page (read only: don't change them).
	shelfBooks(): [string, Readonly<FileRecord>][] {
		return Object.entries(this.records).filter(([, record]) => isShelfBook(record));
	}

	// Stage 4.6 (spec §3): every book Not in this vault (a grey card), read only, like shelfBooks.
	awayBooks(): [string, Readonly<FileRecord>][] {
		return Object.entries(this.records).filter(([, record]) => isAwayBook(record));
	}

	// Put books on the Shelf (Import, spec §7; the "Add to the Shelf" line, §7.6), with the Date
	// added. Saved at once: it's something you asked for. Returns how many joined (books already on
	// the Shelf keep their group and aren't counted).
	addToShelf(paths: string[], added: string): number {
		const joined = paths.filter((path) => addToShelf(this.records, path, added)).length;
		for (const path of paths) this.noteSize(path, false);
		if (joined > 0) {
			this.saveSoon();
			this.flush();
		}
		return joined;
	}

	// --- Books Not in this vault coming back (stage 4.6, spec §2.1, §4, §5) ---

	// Write a Shelf book's size from Obsidian's own file list (no file is read). Saved a moment later,
	// only when the number changed. At start (noteAllSizes), on joining, on "modify", on coming back.
	noteSize(path: string, save = true): boolean {
		const file = this.plugin.app.vault.getFileByPath(path);
		if (file === null || !setShelfSize(this.records, path, file.stat.size)) return false;
		if (save) this.saveSoon(false);
		return true;
	}

	// At start: every Shelf book's size (spec §2.1).
	noteAllSizes(): void {
		let changed = false;
		for (const [path] of this.shelfBooks()) if (this.noteSize(path, false)) changed = true;
		if (changed) this.saveSoon(false);
	}

	// Which book Not in this vault is the file at "path" with "size" bytes (away.ts)? Its old path, or null.
	awayMatch(path: string, size: number): string | null {
		return awayMatch(this.records, path, size, BOOK_ENDINGS);
	}

	// "Find the file…": is the picked file another size than the one saved? (No size saved: no.)
	awaySizeDiffers(oldPath: string, size: number): boolean {
		return sizeDiffers(this.records, oldPath, size);
	}

	// Read only, for "Find the file…" (away.ts's canPick).
	allRecords(): Readonly<FileRecords> {
		return this.records;
	}

	// The grey book is back at "path" (its record has moved there with the rename chain): it loses
	// its "deletedOn" and Where-is-it note, gets its size, and is saved at once.
	cameBack(path: string): void {
		if (!markCameBack(this.records, path)) return;
		this.noteSize(path, false);
		this.saveSoon();
		this.flush();
	}

	// Stage 4.6 (spec §6): a grey book's Where-is-it note, or null (none).
	awayNote(path: string): string | null {
		const record = this.records[path];
		return isAwayBook(record) ? (record?.shelf?.away ?? null) : null;
	}

	// Write (an empty text: clear) a grey book's Where-is-it note. Saved at once, like addToShelf.
	setAwayNote(path: string, typed: string): void {
		if (!setAwayNote(this.records, path, typed)) return;
		this.saveSoon();
		this.flush();
	}

	// Take a book off the Shelf (spec §9): only its "shelf" group goes; Bookmarks and language stay.
	// Saved at once, like addToShelf. Returns true when it was on the Shelf. Stage 4.6: a book Not in
	// this vault gets today as its "deletedOn" (spec §8).
	removeFromShelf(path: string): boolean {
		if (!removeFromShelf(this.records, path, todayString())) return false;
		this.saveSoon();
		this.flush();
		return true;
	}

	// A Shelf book's Finished day ("2026-12-20T21:05"), or null (not Finished, or not on the Shelf).
	// Plain view's Progress line shows it at the end of the book (spec §10.3).
	finishedOn(path: string): string | null {
		const record = this.records[path];
		return isShelfBook(record) ? (record?.shelf?.finished ?? null) : null;
	}

	// --- The Shown name and tags (stage 4.8, spec §7, §8.2; shelf.ts, tags.ts) ---

	// The name this book shows: the Shown name you typed, else "byDefault" (an EPUB's own title, else
	// the file name).
	shownName(path: string, byDefault: string): string {
		return shownName(this.records[path], byDefault);
	}

	// The Book details window's Shown name field. Saved at once, like the language.
	setShownName(path: string, typed: string, byDefault: string): void {
		if (!setShownName(this.records, path, typed, byDefault)) return;
		this.saveSoon();
		this.flush();
	}

	// A Shelf book's tags ([] = none, or not a Shelf book: a book off the Shelf has no tags).
	tags(path: string): string[] {
		return isShelfBook(this.records[path]) ? tagsOf(this.records[path]) : [];
	}

	// The Book details window's tags. Saved at once, like the language.
	setTags(path: string, tags: readonly string[]): void {
		if (!setTags(this.records, path, tags)) return;
		this.saveSoon();
		this.flush();
	}

	// Every tag on the Shelf (books Not in this vault too), each once, A–Z.
	shelfTags(): string[] {
		return allTags(Object.values(this.records).map((record) => (record.shelf === undefined ? [] : tagsOf(record))));
	}

	// --- Groups (stage 4.8 step 6, shelf.ts) ---

	// The group a Shelf book (or a book Not in this vault) is in, or null.
	groupOf(path: string): string | null {
		return this.records[path]?.shelf === undefined ? null : groupOf(this.records[path]);
	}

	// Every group on the Shelf (books Not in this vault too), each once, A–Z (allTags does just that
	// for any list of names).
	shelfGroups(): string[] {
		const names: string[][] = [];
		for (const record of Object.values(this.records)) {
			const group = record.shelf === undefined ? null : groupOf(record);
			if (group !== null) names.push([group]);
		}
		return allTags(names);
	}

	// "Move to group…": a group's name, or null for no group. Saved at once.
	setGroup(path: string, name: string | null): void {
		if (!setGroup(this.records, path, name, this.shelfGroups())) return;
		this.saveSoon();
		this.flush();
	}

	// "Rename group…" ("to" empty: Ungroup, every book leaves it). Saved at once.
	renameGroup(from: string, to: string): void {
		if (renameGroup(this.records, from, to, this.shelfGroups()) === 0) return;
		this.saveSoon();
		this.flush();
	}

	// Choose a Reading state by hand (spec §10.2, §10.3): one hand-set state at a time, the date is
	// now. Saved at once, like addToShelf.
	setReadingState(path: string, state: ReadingState, now: string): void {
		if (!setReadingState(this.records, path, state, now)) return;
		this.saveSoon();
		this.flush();
	}

	// The upgrade, once (spec §13): every book file with a Plain view Bookmark joins the Shelf, and
	// Files.json is saved at once. "firstTimes": each file's first Plain view row in the Reading log.
	// Returns how many joined, or null when Files.json couldn't be read (then the records in memory
	// aren't the real ones, and the upgrade must wait for the next start).
	upgradeToShelf(firstTimes: Map<string, string>, now: string): number | null {
		if (!this.readable || this.fullPath() === null) return null;
		const joined = upgradeToShelf(this.records, firstTimes, now);
		if (joined.length > 0) {
			this.saveSoon();
			this.flush();
		}
		return joined.length;
	}

	// --- A book's Audio (stage 4.5, spec §3, §9; audio/audio-list.ts) ---

	// The book's Audio list, in order ([] = no Audio). A copy: changing it changes nothing here.
	audioFiles(path: string): string[] {
		return [...(this.records[path]?.audio?.files ?? [])];
	}

	// The Audio… box's Save: the new list (an empty one = no Audio). Saved at once, like the language.
	setAudioFiles(path: string, files: readonly string[]): void {
		const record = this.records[path] ?? {};
		const before = JSON.stringify(record.audio);
		const audio = withFiles(record.audio, files);
		if (JSON.stringify(audio) === before) return;
		if (audio === undefined) delete record.audio;
		else record.audio = audio;
		this.records[path] = record;
		this.saveSoon();
		this.flush();
	}

	// Stage 4.5, step 2: the book's whole Audio group (the player reads its place and lengths), or
	// undefined: no Audio. Not a copy: don't change it.
	audioGroup(path: string): Readonly<AudioGroup> | undefined {
		return this.records[path]?.audio;
	}

	// The player's Audio place (spec §5): on pause, a file change, a tab close, quit, and every 15 s
	// while playing. Saved a moment later (quit and close flush it). Only for a file on the list. The
	// Shelf isn't drawn again for it (nothing it shows changed).
	setAudioPlace(path: string, place: { file: string; second: number }): void {
		const audio = this.records[path]?.audio;
		if (!audio || !audio.files.includes(place.file)) return;
		const second = Math.round(place.second * 10) / 10;
		if (audio.place?.file === place.file && audio.place.second === second) return;
		audio.place = { ...(audio.place ?? {}), file: place.file, second };
		this.saveSoon(false);
	}

	// Stage 4.5, step 3 (spec §6): a sound file's length, read once, kept with its size (a changed
	// size = read again). Saved a moment later; the Shelf isn't drawn again for it.
	setAudioLength(path: string, file: string, seconds: number, size: number): void {
		const audio = this.records[path]?.audio;
		if (audio && setLength(audio, file, seconds, size)) this.saveSoon(false);
	}

	// --- Renames, moves and deletes inside Obsidian (spec §11.4) ---

	// Stage 4.5: a sound file (or its folder) on a book's Audio list follows too, in every book.
	renamed(oldPath: string, newPath: string): void {
		const moved = renameRecords(this.records, oldPath, newPath);
		const audioMoved = renameAudio(this.records, oldPath, newPath);
		if (moved || audioMoved) this.saveSoon();
	}

	deleted(path: string): void {
		if (markDeleted(this.records, path, todayString())) this.saveSoon();
	}

	// A file appeared (put back from the trash): its record is back.
	created(path: string): void {
		if (markBack(this.records, path)) this.saveSoon();
	}

	// --- Saving ---

	private saveSoon(tellShelf = true): void {
		if (tellShelf) this.plugin.shelfChanged(); // stage 2b: a record changed, so the Shelf page is drawn again
		if (this.saveTimer !== null) return; // a save is already waiting: it takes this change too
		this.saveTimer = window.setTimeout(() => {
			this.saveTimer = null;
			this.writeNow();
		}, SAVE_EVERY_MS);
	}

	private stopTimer(): void {
		if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
		this.saveTimer = null;
	}

	// The safe save of every record in memory. Returns true when the file has them now.
	private writeNow(): boolean {
		this.stopTimer();
		const fullPath = this.fullPath();
		if (fullPath === null) return false;
		// Did someone else write the file since Ob Reader last read or wrote it? Read it first,
		// so a hand edit isn't written over.
		const stat = statOf(fullPath);
		if (stat === null) this.known = null; // no file (deleted by hand?): written again from memory
		else if (!this.readable || !sameStat(stat, this.known)) {
			if (!this.reread(fullPath)) return false;
		}

		const tempPath = fullPath + ".tmp";
		try {
			fs.mkdirSync(path.dirname(fullPath), { recursive: true });
			if (statOf(fullPath) !== null) backUp(fullPath);
			// 1. Write the new copy. 2. Swap it in ("rename" replaces the old file in one go).
			fs.writeFileSync(tempPath, filesJsonText(this.records), "utf8");
			fs.renameSync(tempPath, fullPath);
		} catch (error) {
			// The old file is still there and whole. The records stay in memory.
			try {
				if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
			} catch {
				// left over: the next save replaces it
			}
			console.error("Ob Reader couldn't save Files.json", error);
			if (this.failedNotice === null) this.failedNotice = new Notice(TEXTS.filesNotSaved, 0);
			this.saveSoon(); // try again in 5 seconds
			return false;
		}

		this.saved = copyRecords(this.records);
		this.known = statOf(fullPath);
		if (this.failedNotice !== null) {
			this.failedNotice.hide();
			this.failedNotice = null;
			new Notice(TEXTS.filesSavedAgain, this.plugin.settings.undoSeconds * 1000);
		}
		return true;
	}

	// --- Noticing changes on disk (a hand edit) ---

	// The file changed (or you came back to Obsidian): read it again if it's not as Ob Reader left it.
	private checkDisk(): void {
		const fullPath = this.fullPath();
		if (fullPath === null) return;
		const stat = statOf(fullPath);
		if (this.readable && sameStat(stat, this.known)) return;
		if (stat === null) {
			this.known = null; // deleted: the records are still in memory, and the next save writes them
			return;
		}
		if (!this.reread(fullPath)) return;
		// Bookmarks that were added back (or a broken file put right) are saved soon.
		if (this.known === null || filesJsonText(this.records) !== filesJsonText(this.saved)) this.saveSoon();
	}

	// Read the file again and take it, with the changes Ob Reader hadn't saved yet added back.
	// Returns false when it can't be read (then it must not be written either).
	private reread(fullPath: string): boolean {
		const disk = readDisk(fullPath);
		if (disk.kind === "missing") {
			this.known = null;
			return true;
		}
		if (disk.kind === "error") {
			this.cantRead(disk.error);
			return false;
		}
		const parsed = readFilesJson(disk.text);
		if ("problem" in parsed) {
			// A hand edit broke it while Obsidian is open: keep it under another name. The records in
			// memory are newer than any backup, so they become Files.json again.
			console.error(`Ob Reader: ${FILES_PATH} is broken (${parsed.problem})`);
			const brokenName = keepBroken(fullPath);
			if (brokenName === null) {
				this.cantRead(new Error("the broken file couldn't be renamed"));
				return false;
			}
			new Notice(TEXTS.filesRepaired(brokenName), 0);
			this.known = null;
			this.canReadAgain();
			return true;
		}
		const { records, handEditWon } = mergeRecords(this.saved, this.records, parsed.records);
		if (handEditWon.length > 0) {
			// eslint-disable-next-line no-console -- for checking a hand edit
			console.info("Ob Reader: your hand edit in Files.json won for", handEditWon);
		}
		this.records = records;
		this.take(parsed.records, disk.stat, false);
		return true;
	}

	// This version of the file is now Ob Reader's "last read". (fromStart: memory is the file.)
	private take(records: FileRecords, stat: Stat, fromStart = true): void {
		if (fromStart) this.records = copyRecords(records);
		this.saved = copyRecords(records);
		this.known = stat;
		this.canReadAgain();
		this.plugin.shelfChanged(); // a hand edit may have changed Shelf books
	}

	private cantRead(error: unknown): void {
		console.error("Ob Reader couldn't read Files.json", error);
		this.readable = false;
		if (this.unreadableNotice === null) this.unreadableNotice = new Notice(TEXTS.filesUnreadable, 0);
	}

	private canReadAgain(): void {
		this.readable = true;
		this.unreadableNotice?.hide();
		this.unreadableNotice = null;
	}

	// The real place of the file on your computer. null when Obsidian isn't the desktop app.
	private fullPath(): string | null {
		const adapter = this.plugin.app.vault.adapter;
		if (!(adapter instanceof FileSystemAdapter)) return null;
		return path.join(adapter.getBasePath(), FILES_PATH);
	}
}

// --- Helpers (files on disk) ---

function readDisk(fullPath: string): DiskRead {
	try {
		const stat = statOf(fullPath);
		if (stat === null) return { kind: "missing" };
		return { kind: "read", text: fs.readFileSync(fullPath, "utf8"), stat };
	} catch (error) {
		return { kind: "error", error };
	}
}

function statOf(fullPath: string): Stat | null {
	try {
		const stat = fs.statSync(fullPath);
		return { size: stat.size, mtimeMs: stat.mtimeMs };
	} catch {
		return null;
	}
}

function sameStat(a: Stat | null, b: Stat | null): boolean {
	if (a === null || b === null) return a === b;
	return a.size === b.size && a.mtimeMs === b.mtimeMs;
}

// The daily backup: copy the file as it is now to Backups, if today has no copy yet, then keep only
// the newest 7 copies of Files.json. If it fails, the save still goes on (the next one tries again).
function backUp(fullPath: string): void {
	try {
		const folder = path.join(path.dirname(fullPath), BACKUP_FOLDER_NAME);
		fs.mkdirSync(folder, { recursive: true });
		const names = fs.readdirSync(folder);
		const today = todayString();
		if (!needsBackup(names, today, FILES_BACKUP, JSON_ENDING)) return;
		const name = backupName(today, FILES_BACKUP, JSON_ENDING);
		fs.copyFileSync(fullPath, path.join(folder, name));
		for (const old of backupsToDelete([...names, name], BACKUPS_KEPT, FILES_BACKUP, JSON_ENDING)) {
			fs.unlinkSync(path.join(folder, old));
		}
	} catch (error) {
		console.error("Ob Reader couldn't back up Files.json", error);
	}
}

// The newest backup that can be read, with its day. null: none.
function newestGoodBackup(fullPath: string): { day: string; records: FileRecords } | null {
	const folder = path.join(path.dirname(fullPath), BACKUP_FOLDER_NAME);
	let names: string[];
	try {
		names = fs.readdirSync(folder);
	} catch {
		return null; // no Backups folder
	}
	const backups = names.filter((name) => backupDate(name, FILES_BACKUP, JSON_ENDING) !== null).sort().reverse();
	for (const name of backups) {
		const disk = readDisk(path.join(folder, name));
		const parsed = disk.kind === "read" ? readFilesJson(disk.text) : null;
		if (parsed && "records" in parsed) return { day: backupDate(name, FILES_BACKUP, JSON_ENDING) ?? name, records: parsed.records };
	}
	return null;
}

// Keep a broken Files.json as "Files (broken 2026-11-30).json" (or "… 2026-11-30 2).json" when
// that name is taken). Returns the new name, or null when it couldn't be renamed.
function keepBroken(fullPath: string): string | null {
	const folder = path.dirname(fullPath);
	const today = todayString();
	try {
		for (let count = 1; ; count++) {
			const name = count === 1 ? `Files (broken ${today}).json` : `Files (broken ${today} ${count}).json`;
			const brokenPath = path.join(folder, name);
			if (fs.existsSync(brokenPath)) continue;
			fs.renameSync(fullPath, brokenPath);
			return name;
		}
	} catch (error) {
		console.error("Ob Reader couldn't rename the broken Files.json", error);
		return null;
	}
}
