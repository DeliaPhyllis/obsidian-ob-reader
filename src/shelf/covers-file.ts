// The covers' hidden folder, _Ob Reader/.covers/ (stage 2b, spec §5.3, §5.4).
//
// - Small cover pictures (.webp) with short made-up names, and the list covers.json (covers.ts has
//   its rules). It's a cache (缓存): delete the folder, and every cover is simply made again.
// - A hidden folder (隐藏文件夹, its name starts with a dot): Obsidian doesn't show it, Obsidian Sync
//   never uploads it. Obsidian's Vault API doesn't see hidden files, so this file uses the Adapter
//   API (app.vault.adapter), which reads and writes any path inside the vault.
// - In memory: each cover already shown has a "blob:" address (an address for a picture in memory),
//   so a Shelf drawn again shows it at once. They're freed when the Shelf tab closes (forget()).
// - Covers are made one book at a time, in the background (spec §5.4): the Shelf asks with want(),
//   and hears about each cover as it arrives.

import { TFile, debounce } from "obsidian";
import { VOCABULARY_FOLDER } from "../words/vocabulary-file";
import { makeCover } from "./cover-picture";
import { problemOf } from "../books/foliate";
import { COVER_ENDINGS } from "../books/book-types";
import {
	COVERS_FOLDER_NAME,
	COVERS_LIST_NAME,
	type CoverLine,
	type CoverList,
	type FileFacts,
	coverListText,
	endingOf,
	failedForTime,
	isFresh,
	looksLikeFileName,
	pictureName,
	pictureTypeOf,
	readCoverList,
	renameCovers,
	tidyCovers,
} from "./covers";
import type ObReaderPlugin from "../main";

export const COVERS_FOLDER = `${VOCABULARY_FOLDER}/${COVERS_FOLDER_NAME}`;
const LIST_PATH = `${COVERS_FOLDER}/${COVERS_LIST_NAME}`;

// covers.json is written at most once a second while covers are being made.
const SAVE_DELAY_MS = 1000;

// Books that can have a cover. (.txt never has one: always the Title card.)
const COVER_EXTENSIONS = COVER_ENDINGS;

// What the Shelf hears when a cover is ready: its "blob:" address (null: no cover, the Title card
// stays), and whether the book's own title is new (then the Shelf is drawn again).
export type CoverArrived = (path: string, url: string | null, titleChanged: boolean) => void;

// A cover in memory: its address, and the book file's facts it was made for.
interface Shown extends FileFacts {
	url: string;
}

export class CoversFile {
	private readonly plugin: ObReaderPlugin;
	private list: CoverList = new Map();
	private readonly shown = new Map<string, Shown>();
	// Kept when covers.json has been read (once, when Obsidian has started).
	private loaded: Promise<void> | null = null;

	// The books still waiting for a cover, in the Shelf's order, and who to tell.
	private waiting: TFile[] = [];
	private arrived: CoverArrived | null = null;
	private working = false;
	// For the console line when the queue is done (step 3's check: the big comics).
	private madeCount = 0;
	private readCount = 0;
	private startedAt = 0;

	// Books whose cover failed for time and was tried again since Obsidian started (once each).
	private readonly triedAgain = new Set<string>();

	private readonly saveSoon = debounce(() => void this.save(), SAVE_DELAY_MS, true);

	constructor(plugin: ObReaderPlugin) {
		this.plugin = plugin;
	}

	private get adapter() {
		return this.plugin.app.vault.adapter;
	}

	// Read covers.json (once). Missing or broken: an empty list, every cover is made again.
	load(): Promise<void> {
		this.loaded ??= (async () => {
			try {
				const text = (await this.adapter.exists(LIST_PATH)) ? await this.adapter.read(LIST_PATH) : null;
				this.list = readCoverList(text);
			} catch (error) {
				console.warn("Ob Reader couldn't read the covers list; covers will be made again", error);
				this.list = new Map();
			}
		})();
		return this.loaded;
	}

	// An EPUB's own title, once its cover has been made (spec §4). null: not read yet, or none, or
	// one that looks like a file name (then the Shelf shows the real file name).
	titleOf(path: string): string | null {
		const title = this.list.get(path)?.title;
		return title === undefined || looksLikeFileName(title) ? null : title;
	}

	// The cover's "blob:" address, if it's in memory and still right for the book file as it is now.
	coverNow(file: TFile): string | null {
		const shown = this.shown.get(file.path);
		if (shown === undefined) return null;
		if (isFresh(shown, factsOf(file))) return shown.url;
		this.free(file.path); // the book changed: its cover is made again
		return null;
	}

	// Stage 4.6 (spec §3): a grey card's cover (a book Not in this vault), if it's in memory. There's
	// no file to compare it with, so it's shown as it was made.
	awayCoverNow(path: string): string | null {
		return this.shown.get(path)?.url ?? null;
	}

	// Stage 4.6: read a grey card's saved cover from .covers/. A cover can't be made without the file,
	// so a book whose cover is gone (or never made) gets null: its Title card stays.
	async awayCover(path: string): Promise<string | null> {
		await this.load();
		const now = this.awayCoverNow(path);
		if (now !== null) return now;
		const line = this.list.get(path);
		if (line?.picture === undefined) return null;
		const url = await this.readPicture(line.picture);
		if (url !== null) {
			this.free(path);
			this.shown.set(path, { url, size: line.size, modified: line.modified });
		}
		return url;
	}

	// The Shelf asks for these books' covers (in its order). Each one that comes is told to "arrived".
	// Asking again replaces the list (a new drawing of the Shelf).
	want(files: TFile[], arrived: CoverArrived): void {
		this.waiting = files.filter((file) => COVER_EXTENSIONS.includes(file.extension) && this.coverNow(file) === null);
		this.arrived = arrived;
		if (!this.working) void this.work();
	}

	// The Shelf tab closed (or Ob Reader stops): stop making covers, free every "blob:" address.
	forget(): void {
		this.waiting = [];
		this.arrived = null;
		for (const path of [...this.shown.keys()]) this.free(path);
	}

	// Tidy the folder when the Shelf opens (spec §5.3): lines and pictures of books no longer on the
	// Shelf (or no longer in the vault) go, and any picture no line names. Stage 4.6: the keep list
	// has the books Not in this vault too (the Shelf page passes them), so their covers stay.
	async tidy(shelfPaths: ReadonlySet<string>): Promise<void> {
		await this.load();
		const before = this.list.size;
		let names: string[] = [];
		try {
			if (await this.adapter.exists(COVERS_FOLDER)) {
				names = (await this.adapter.list(COVERS_FOLDER)).files.map((path) => path.slice(path.lastIndexOf("/") + 1));
			}
		} catch (error) {
			console.warn("Ob Reader couldn't look into the covers folder", error);
		}
		for (const name of tidyCovers(this.list, shelfPaths, names)) await this.removePicture(name);
		for (const path of [...this.shown.keys()]) if (!shelfPaths.has(path)) this.free(path);
		if (this.list.size !== before) this.saveSoon();
	}

	// A book file (or a folder) was renamed or moved: its cover follows (spec §5.3).
	async renamed(oldPath: string, newPath: string): Promise<void> {
		await this.load();
		if (renameCovers(this.list, oldPath, newPath)) this.saveSoon();
		for (const [path, shown] of [...this.shown]) {
			let moved: string | null = null;
			if (path === oldPath) moved = newPath;
			else if (path.startsWith(oldPath + "/")) moved = newPath + path.slice(oldPath.length);
			if (moved === null) continue;
			this.shown.delete(path);
			this.shown.set(moved, shown);
		}
	}

	// Write covers.json now if a change is waiting (Ob Reader stops).
	saveNow(): void {
		this.saveSoon.run();
	}

	// --- Making covers, one book at a time ---

	private async work(): Promise<void> {
		this.working = true;
		this.madeCount = 0;
		this.readCount = 0;
		this.startedAt = Date.now();
		await this.load();
		try {
			for (let file = this.waiting.shift(); file !== undefined; file = this.waiting.shift()) {
				await this.coverOf(file);
				// A short breath between books, so Obsidian answers your clicks meanwhile.
				await new Promise((done) => window.setTimeout(done, 0));
			}
		} finally {
			this.working = false;
		}
		if (this.madeCount + this.readCount > 0) {
			const seconds = ((Date.now() - this.startedAt) / 1000).toFixed(1);
			// eslint-disable-next-line no-console -- for checking how long covers take (step 3)
			console.log(`Ob Reader: ${this.madeCount} covers made, ${this.readCount} read from .covers, in ${seconds} s`);
		}
	}

	// One book's cover: from .covers/ if it's still right, else made now.
	private async coverOf(file: TFile): Promise<void> {
		if (this.coverNow(file) !== null) return; // shown meanwhile
		const facts = factsOf(file);
		const line = this.list.get(file.path);
		if (isFresh(line, facts)) {
			// Made before: no picture means no cover (or it failed), until the book file changes.
			// A cover that was only too slow is tried again, once each time Obsidian starts.
			if (line.picture === undefined) {
				if (!failedForTime(line.failed) || this.triedAgain.has(file.path)) return;
			} else {
				const url = await this.readPicture(line.picture);
				if (url !== null) {
					this.readCount++;
					this.show(file.path, url, facts, false);
					return;
				}
				// The picture is gone (the folder was deleted, say): made again below.
			}
		}
		this.triedAgain.add(file.path);
		await this.makeCoverOf(file, facts, line);
	}

	private async makeCoverOf(file: TFile, facts: FileFacts, old: CoverLine | undefined): Promise<void> {
		const path = file.path;
		const next: CoverLine = { size: facts.size, modified: facts.modified };
		let picture: Blob | null = null;
		try {
			const made = await makeCover(this.plugin.app, file);
			picture = made.picture;
			if (made.title !== null) next.title = made.title;
		} catch (error) {
			console.warn(`Ob Reader couldn't make the cover of ${path}`, error);
			const problem = problemOf(error);
			next.failed = problem.kind === "other" ? problem.message : problem.kind;
		}
		if (picture !== null) {
			try {
				const name = pictureName(endingOf(picture.type), this.takenNames());
				await this.ensureFolder();
				await this.adapter.writeBinary(`${COVERS_FOLDER}/${name}`, await picture.arrayBuffer());
				next.picture = name;
			} catch (error) {
				// Not saved (the disk is full, say): shown this time, made again next time.
				console.warn("Ob Reader couldn't save a cover in _Ob Reader/.covers", error);
			}
		}
		if (old?.picture !== undefined) await this.removePicture(old.picture);
		// The book may have been renamed meanwhile: file.path is its path now.
		this.list.delete(path);
		this.list.set(file.path, next);
		this.saveSoon();
		this.madeCount++;
		const titleChanged = (next.title ?? null) !== (old?.title ?? null);
		this.show(file.path, picture === null ? null : URL.createObjectURL(picture), facts, titleChanged);
	}

	// Keep the address in memory and tell the Shelf.
	private show(path: string, url: string | null, facts: FileFacts, titleChanged: boolean): void {
		if (url !== null) {
			this.free(path);
			this.shown.set(path, { url, ...facts });
		}
		this.arrived?.(path, url, titleChanged);
	}

	// A saved picture → a "blob:" address. null: it can't be read.
	private async readPicture(name: string): Promise<string | null> {
		try {
			const bytes = await this.adapter.readBinary(`${COVERS_FOLDER}/${name}`);
			return URL.createObjectURL(new Blob([bytes], { type: pictureTypeOf(name) }));
		} catch {
			return null;
		}
	}

	private async removePicture(name: string): Promise<void> {
		try {
			const path = `${COVERS_FOLDER}/${name}`;
			if (await this.adapter.exists(path)) await this.adapter.remove(path);
		} catch (error) {
			console.warn("Ob Reader couldn't delete an old cover", error);
		}
	}

	private free(path: string): void {
		const shown = this.shown.get(path);
		if (shown !== undefined) URL.revokeObjectURL(shown.url);
		this.shown.delete(path);
	}

	private takenNames(): Set<string> {
		const taken = new Set<string>();
		for (const line of this.list.values()) if (line.picture !== undefined) taken.add(line.picture);
		return taken;
	}

	private async ensureFolder(): Promise<void> {
		if (!(await this.adapter.exists(COVERS_FOLDER))) await this.adapter.mkdir(COVERS_FOLDER);
	}

	private async save(): Promise<void> {
		try {
			await this.ensureFolder();
			await this.adapter.write(LIST_PATH, coverListText(this.list));
		} catch (error) {
			console.warn("Ob Reader couldn't save the covers list", error);
		}
	}
}

function factsOf(file: TFile): FileFacts {
	return { size: file.stat.size, modified: file.stat.mtime };
}
