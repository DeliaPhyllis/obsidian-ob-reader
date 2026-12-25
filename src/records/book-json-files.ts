// A folder of JSON files, one per book file, each found by the book's path written inside it
// (stage 4.7: made from stage 4's Comic text files, so Page text files are kept the same way).
// Used by comics/comic-text-file.ts (_Ob Reader/Comic text/) and pdf/page-text-file.ts
// (_Ob Reader/Page text/). What's inside a file is the user's business (its "kind"); this class
// only knows how to find, read and write them safely:
//
// - Read when needed; the files are small (a 160-page comic ≈ 150 KB).
// - Written whole, the safe way, as Files.json: a new copy first ("… .json.tmp"), then swapped in,
//   so a crash never leaves half a file.
// - A file Ob Reader can't read is never written over: it's renamed "… (unreadable).json", a
//   message says so, and a new file is started.
// - A book's file is found by the path inside it, not by its name. So a renamed or moved book keeps
//   its file (renamed() changes the path inside), and a second book with the same name in another
//   folder gets its own file, "… (2).json".
// Like Files.json, it uses the disk directly (desktop only), and waits for it ("synchronous").

import { FileSystemAdapter, Notice } from "obsidian";
import * as fs from "fs";
import * as path from "path";
import {
	freeComicTextName as freeName,
	isComicTextFileName as isFileName,
	isComicTextNameOf as isNameOf,
	preferredComicTextName as preferredName,
	renamedComicPath as renamedBookPath,
} from "../comics/comic-text";
import type ObReaderPlugin from "../main";

// What a kind of file is: its folder in the vault (from the vault's top), and how its text is read
// and written. The name rules ("X.json", "X (2).json", set-aside files) are the same for every kind.
export interface BookJsonKind<T> {
	folder: string; // "_Ob Reader/Comic text"
	what: string; // for the developer console: "Comic text"
	read: (json: string) => T | null; // null: not a file Ob Reader can read
	json: (text: T) => string;
	bookOf: (text: T) => string; // the book's path written inside
	withBook: (text: T, bookPath: string) => T;
	fresh: (bookPath: string) => T; // a new empty one
	unreadable: (name: string, aside: string) => string; // the message for a file set aside
}

export class BookJsonFiles<T> {
	// Which file holds which book: the book's path → the file's name. Made by reading every file in
	// the folder, and made again only when the folder's list of files changes (a file added, deleted
	// or renamed by hand). "seen" is that list; "unreadable" the files that couldn't be read.
	private names = new Map<string, string>();
	private seen: string[] | null = null;
	private unreadableFiles = new Set<string>();

	constructor(
		private readonly plugin: ObReaderPlugin,
		private readonly kind: BookJsonKind<T>,
	) {}

	// The book's file, or a new empty one (not written until a page is saved).
	load(bookPath: string, bookBaseName: string): T {
		const folder = this.folder();
		if (folder === null) return this.kind.fresh(bookPath);
		const name = this.find(folder, bookPath);
		if (name === null) {
			// No file says it's this book's. A broken file with this book's name may have been it
			// (its path can't be read): set it aside, so it isn't lost and the message says so.
			for (const broken of [...this.unreadableFiles]) {
				if (isNameOf(broken, bookBaseName)) this.setAside(folder, broken);
			}
			return this.kind.fresh(bookPath);
		}
		const text = this.readFile(folder, name);
		if (text === null) {
			this.setAside(folder, name);
			return this.kind.fresh(bookPath);
		}
		if (this.kind.bookOf(text) === bookPath) return text;
		// The path inside was changed by hand since the folder was looked at: look again.
		this.seen = null;
		const again = this.find(folder, bookPath);
		const other = again === null ? null : this.readFile(folder, again);
		return other !== null && this.kind.bookOf(other) === bookPath ? other : this.kind.fresh(bookPath);
	}

	// Write the whole file (its own file, found by the path inside; a new one gets a free name).
	// Throws when the disk refuses (the caller says so).
	save(bookBaseName: string, text: T): void {
		const folder = this.folder();
		if (folder === null) throw new Error(`${this.kind.what} files need the desktop app`);
		fs.mkdirSync(folder, { recursive: true });
		const bookPath = this.kind.bookOf(text);
		const name = this.find(folder, bookPath) ?? freeName(bookBaseName, (taken) => fs.existsSync(path.join(folder, taken)));
		this.writeFile(folder, name, text);
		this.remember(bookPath, name);
	}

	// A book (or a folder with books) was renamed or moved in the vault: the path inside its file
	// follows. The file keeps its name.
	renamed(oldPath: string, newPath: string): void {
		const folder = this.folder();
		if (folder === null || !fs.existsSync(folder)) return;
		this.find(folder, oldPath); // makes sure the list of files is up to date
		for (const [bookPath, name] of [...this.names]) {
			const moved = renamedBookPath(bookPath, oldPath, newPath);
			if (moved === null) continue;
			const text = this.readFile(folder, name);
			if (text === null || this.kind.bookOf(text) !== bookPath) continue;
			try {
				this.writeFile(folder, name, this.kind.withBook(text, moved));
				this.names.delete(bookPath);
				this.names.set(moved, name);
			} catch (error) {
				console.error(`Ob Reader couldn't move a ${this.kind.what} file to the book's new path`, error);
			}
		}
	}

	// Every book that has a file here, by its path (stage 5 step 5: the Vocabulary page's Book menu).
	books(): Set<string> {
		const folder = this.folder();
		if (folder === null) return new Set();
		this.find(folder, ""); // makes sure the list of files is up to date
		return new Set(this.names.keys());
	}

	// The name of the file that holds this book, or null. The folder is read again only when its
	// list of files changed since the last time.
	private find(folder: string, bookPath: string): string | null {
		const files = listFiles(folder);
		if (this.seen === null || files.length !== this.seen.length || files.some((name, i) => name !== this.seen?.[i])) {
			this.lookAt(folder, files);
		}
		return this.names.get(bookPath) ?? null;
	}

	// Read every file in the folder: which book it holds (the path inside).
	private lookAt(folder: string, files: string[]): void {
		this.names = new Map();
		this.unreadableFiles = new Set();
		for (const name of files) {
			const text = this.readFile(folder, name);
			if (text === null) {
				this.unreadableFiles.add(name);
				continue;
			}
			const bookPath = this.kind.bookOf(text);
			const known = this.names.get(bookPath);
			this.names.set(bookPath, known === undefined ? name : preferredName(known, name));
		}
		this.seen = files;
	}

	// A file Ob Reader just wrote: no need to read the folder again because of it.
	private remember(bookPath: string, name: string): void {
		this.names.set(bookPath, name);
		if (this.seen !== null && !this.seen.includes(name)) this.seen = [...this.seen, name].sort();
	}

	// "X.json" → "X (unreadable).json" (" (unreadable 2)" if that's taken), with a message that
	// stays until you close it.
	private setAside(folder: string, name: string): void {
		const fullPath = path.join(folder, name);
		const stem = fullPath.slice(0, -".json".length);
		let aside = `${stem} (unreadable).json`;
		for (let n = 2; fs.existsSync(aside); n++) aside = `${stem} (unreadable ${n}).json`;
		try {
			fs.renameSync(fullPath, aside);
		} catch (error) {
			console.error(`Ob Reader couldn't set aside an unreadable ${this.kind.what} file`, error);
			return;
		}
		this.unreadableFiles.delete(name);
		for (const [bookPath, known] of this.names) if (known === name) this.names.delete(bookPath);
		this.seen = this.seen?.filter((one) => one !== name) ?? null;
		new Notice(this.kind.unreadable(name, path.basename(aside)), 0);
	}

	private folder(): string | null {
		const adapter = this.plugin.app.vault.adapter;
		if (!(adapter instanceof FileSystemAdapter)) return null;
		return path.join(adapter.getBasePath(), this.kind.folder);
	}

	// One file, or null if Ob Reader can't read it (or it's gone).
	private readFile(folder: string, name: string): T | null {
		try {
			return this.kind.read(fs.readFileSync(path.join(folder, name), "utf8"));
		} catch (error) {
			console.warn(`Ob Reader couldn't read a ${this.kind.what} file`, error);
			return null;
		}
	}

	// Written the safe way: a new copy first, then swapped in.
	private writeFile(folder: string, name: string, text: T): void {
		const fullPath = path.join(folder, name);
		const tempPath = `${fullPath}.tmp`;
		fs.writeFileSync(tempPath, this.kind.json(text), "utf8");
		fs.renameSync(tempPath, fullPath);
	}
}

// The folder's files, by name (A–Z). No folder yet: none.
function listFiles(folder: string): string[] {
	if (!fs.existsSync(folder)) return [];
	return fs.readdirSync(folder).filter(isFileName).sort();
}
