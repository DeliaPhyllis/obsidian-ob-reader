// The Comic text files on disk: _Ob Reader/Comic text/<comic's name>.json (stage 4 spec §7).
// comic-text.ts has the rules; this file reads and writes the real files.
//
// - Read when a page is needed; the file is small (a 160-page comic ≈ 150 KB).
// - Written whole after each page is read, the safe way, as Files.json: a new copy first
//   ("… .json.tmp"), then swapped in, so a crash never leaves half a file.
// - A file Ob Reader can't read is never written over: it's renamed "… (unreadable).json", a
//   message says so, and a new file is started (spec §7).
// Like Files.json, it uses the disk directly (desktop only), and waits for it ("synchronous").

import { FileSystemAdapter, Notice } from "obsidian";
import * as fs from "fs";
import * as path from "path";
import { VOCABULARY_FOLDER } from "../words/vocabulary-file";
import { type ComicText, comicTextJson, comicTextName, newComicText, readComicText } from "./comic-text";
import { TEXTS } from "../texts";
import type ObReaderPlugin from "../main";

export const COMIC_TEXT_FOLDER = `${VOCABULARY_FOLDER}/Comic text`;

export class ComicTextFiles {
	private readonly plugin: ObReaderPlugin;

	constructor(plugin: ObReaderPlugin) {
		this.plugin = plugin;
	}

	// The comic's Comic text file, or a new empty one (not written until a page is saved).
	load(comicPath: string, comicBaseName: string): ComicText {
		const fullPath = this.fullPath(comicBaseName);
		if (fullPath === null || !fs.existsSync(fullPath)) return newComicText(comicPath);
		let text: ComicText | null = null;
		try {
			text = readComicText(fs.readFileSync(fullPath, "utf8"));
		} catch (error) {
			console.warn("Ob Reader couldn't read a Comic text file", error);
		}
		if (text) return text;
		const asideName = this.setAside(fullPath);
		new Notice(TEXTS.comicTextUnreadable(comicTextName(comicBaseName), asideName), 0);
		return newComicText(comicPath);
	}

	// Write the whole file. Throws when the disk refuses (the caller says so).
	save(comicBaseName: string, text: ComicText): void {
		const fullPath = this.fullPath(comicBaseName);
		if (fullPath === null) throw new Error("Comic text files need the desktop app");
		fs.mkdirSync(path.dirname(fullPath), { recursive: true });
		const tempPath = `${fullPath}.tmp`;
		fs.writeFileSync(tempPath, comicTextJson(text), "utf8");
		fs.renameSync(tempPath, fullPath);
	}

	// "Spider-Man 001.json" → "Spider-Man 001 (unreadable).json" (" (unreadable 2)" if that's taken).
	private setAside(fullPath: string): string {
		const stem = fullPath.slice(0, -".json".length);
		let aside = `${stem} (unreadable).json`;
		for (let n = 2; fs.existsSync(aside); n++) aside = `${stem} (unreadable ${n}).json`;
		fs.renameSync(fullPath, aside);
		return path.basename(aside);
	}

	private fullPath(comicBaseName: string): string | null {
		const adapter = this.plugin.app.vault.adapter;
		if (!(adapter instanceof FileSystemAdapter)) return null;
		return path.join(adapter.getBasePath(), COMIC_TEXT_FOLDER, comicTextName(comicBaseName));
	}
}
