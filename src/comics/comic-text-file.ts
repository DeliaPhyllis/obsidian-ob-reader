// The Comic text files on disk: _Ob Reader/Comic text/<comic's name>.json (stage 4 spec §7).
// comic-text.ts has the rules; this file reads and writes the real files.
//
// - Read when a page is needed; the file is small (a 160-page comic ≈ 150 KB).
// - Written whole after each page is read, the safe way, as Files.json: a new copy first
//   ("… .json.tmp"), then swapped in, so a crash never leaves half a file.
// - A file Ob Reader can't read is never written over: it's renamed "… (unreadable).json", a
//   message says so, and a new file is started (spec §7).
// - Stage 4, step 7: a comic's file is found by the "comic" path inside it, not by its name. So a
//   renamed or moved comic keeps its file (renamed() changes the path inside), and a second comic
//   with the same name in another folder gets its own file, "… (2).json".
// Like Files.json, it uses the disk directly (desktop only), and waits for it ("synchronous").

import { FileSystemAdapter, Notice } from "obsidian";
import * as fs from "fs";
import * as path from "path";
import { VOCABULARY_FOLDER } from "../words/vocabulary-file";
import {
	type ComicText,
	comicTextJson,
	freeComicTextName,
	isComicTextFileName,
	isComicTextNameOf,
	newComicText,
	preferredComicTextName,
	readComicText,
	renamedComicPath,
} from "./comic-text";
import { TEXTS } from "../texts";
import type ObReaderPlugin from "../main";

export const COMIC_TEXT_FOLDER = `${VOCABULARY_FOLDER}/Comic text`;

export class ComicTextFiles {
	private readonly plugin: ObReaderPlugin;
	// Which file holds which comic: the comic's path → the file's name. Made by reading every file
	// in the folder, and made again only when the folder's list of files changes (a file added,
	// deleted or renamed by hand). "seen" is that list; "unreadable" the files that couldn't be read.
	private names = new Map<string, string>();
	private seen: string[] | null = null;
	private unreadable = new Set<string>();

	constructor(plugin: ObReaderPlugin) {
		this.plugin = plugin;
	}

	// The comic's Comic text file, or a new empty one (not written until a page is saved).
	load(comicPath: string, comicBaseName: string): ComicText {
		const folder = this.folder();
		if (folder === null) return newComicText(comicPath);
		const name = this.find(folder, comicPath);
		if (name === null) {
			// No file says it's this comic's. A broken file with this comic's name may have been
			// it (its path can't be read): set it aside, so it isn't lost and the message says so.
			for (const broken of [...this.unreadable]) {
				if (isComicTextNameOf(broken, comicBaseName)) this.setAside(folder, broken);
			}
			return newComicText(comicPath);
		}
		const text = readFile(folder, name);
		if (text === null) {
			this.setAside(folder, name);
			return newComicText(comicPath);
		}
		if (text.comic === comicPath) return text;
		// The path inside was changed by hand since the folder was looked at: look again.
		this.seen = null;
		const again = this.find(folder, comicPath);
		const other = again === null ? null : readFile(folder, again);
		return other?.comic === comicPath ? other : newComicText(comicPath);
	}

	// Write the whole file (its own file, found by text.comic; a new one gets a free name).
	// Throws when the disk refuses (the caller says so).
	save(comicBaseName: string, text: ComicText): void {
		const folder = this.folder();
		if (folder === null) throw new Error("Comic text files need the desktop app");
		fs.mkdirSync(folder, { recursive: true });
		const name =
			this.find(folder, text.comic) ??
			freeComicTextName(comicBaseName, (taken) => fs.existsSync(path.join(folder, taken)));
		writeFile(folder, name, text);
		this.remember(text.comic, name);
	}

	// A comic (or a folder with comics) was renamed or moved in the vault: the path inside its file
	// follows. The file keeps its name (spec §7).
	renamed(oldPath: string, newPath: string): void {
		const folder = this.folder();
		if (folder === null || !fs.existsSync(folder)) return;
		this.find(folder, oldPath); // makes sure the list of files is up to date
		for (const [comicPath, name] of [...this.names]) {
			const moved = renamedComicPath(comicPath, oldPath, newPath);
			if (moved === null) continue;
			const text = readFile(folder, name);
			if (text?.comic !== comicPath) continue;
			try {
				writeFile(folder, name, { ...text, comic: moved });
				this.names.delete(comicPath);
				this.names.set(moved, name);
			} catch (error) {
				console.error("Ob Reader couldn't move a Comic text file to the comic's new path", error);
			}
		}
	}

	// The name of the file that holds this comic, or null. The folder is read again only when its
	// list of files changed since the last time.
	private find(folder: string, comicPath: string): string | null {
		const files = listFiles(folder);
		if (this.seen === null || files.length !== this.seen.length || files.some((name, i) => name !== this.seen?.[i])) {
			this.lookAt(folder, files);
		}
		return this.names.get(comicPath) ?? null;
	}

	// Read every file in the folder: which comic it holds (its "comic" path).
	private lookAt(folder: string, files: string[]): void {
		this.names = new Map();
		this.unreadable = new Set();
		for (const name of files) {
			const text = readFile(folder, name);
			if (text === null) {
				this.unreadable.add(name);
				continue;
			}
			const known = this.names.get(text.comic);
			this.names.set(text.comic, known === undefined ? name : preferredComicTextName(known, name));
		}
		this.seen = files;
	}

	// A file Ob Reader just wrote: no need to read the folder again because of it.
	private remember(comicPath: string, name: string): void {
		this.names.set(comicPath, name);
		if (this.seen !== null && !this.seen.includes(name)) this.seen = [...this.seen, name].sort();
	}

	// "Spider-Man 001.json" → "Spider-Man 001 (unreadable).json" (" (unreadable 2)" if that's
	// taken), with a message that stays until you close it.
	private setAside(folder: string, name: string): void {
		const fullPath = path.join(folder, name);
		const stem = fullPath.slice(0, -".json".length);
		let aside = `${stem} (unreadable).json`;
		for (let n = 2; fs.existsSync(aside); n++) aside = `${stem} (unreadable ${n}).json`;
		try {
			fs.renameSync(fullPath, aside);
		} catch (error) {
			console.error("Ob Reader couldn't set aside an unreadable Comic text file", error);
			return;
		}
		this.unreadable.delete(name);
		for (const [comicPath, known] of this.names) if (known === name) this.names.delete(comicPath);
		this.seen = this.seen?.filter((one) => one !== name) ?? null;
		new Notice(TEXTS.comicTextUnreadable(name, path.basename(aside)), 0);
	}

	private folder(): string | null {
		const adapter = this.plugin.app.vault.adapter;
		if (!(adapter instanceof FileSystemAdapter)) return null;
		return path.join(adapter.getBasePath(), COMIC_TEXT_FOLDER);
	}
}

// The folder's Comic text files, by name (A–Z). No folder yet: none.
function listFiles(folder: string): string[] {
	if (!fs.existsSync(folder)) return [];
	return fs
		.readdirSync(folder)
		.filter(isComicTextFileName)
		.sort();
}

// One file, or null if Ob Reader can't read it (or it's gone).
function readFile(folder: string, name: string): ComicText | null {
	try {
		return readComicText(fs.readFileSync(path.join(folder, name), "utf8"));
	} catch (error) {
		console.warn("Ob Reader couldn't read a Comic text file", error);
		return null;
	}
}

// Written the safe way: a new copy first, then swapped in.
function writeFile(folder: string, name: string, text: ComicText): void {
	const fullPath = path.join(folder, name);
	const tempPath = `${fullPath}.tmp`;
	fs.writeFileSync(tempPath, comicTextJson(text), "utf8");
	fs.renameSync(tempPath, fullPath);
}
