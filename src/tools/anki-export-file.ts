// Export for Anki (step 17, spec §10): writes "Anki export.csv" when you click
// "Export for Anki" in Settings. anki-export.ts builds the text; this file only writes it.
// Stage 11 step 3 (spec §4.2): one of these per language (main.ts), each writing its Language
// record's ankiFile ("Anki export.csv" for English, "Anki export German.csv") to its deck.
//
// - Where (your choice in build step 17): your computer's Downloads folder (下载文件夹), because
//   that's where people look for a file they just made. If there's no Downloads folder in your
//   user folder (for example, Windows moved it into OneDrive), it goes to _Ob Reader in the vault.
//   Each export writes over the same file name, so importing it again updates your Anki cards.
// - The "Exported N words" message names the folder and has a "Show file" button, which opens
//   Windows Explorer (文件资源管理器) with the file picked.
// - It only writes a file. It never connects to Anki or to any other plugin.
// - Your Vocabulary file isn't touched: the Words come from Ob Reader's memory, so clicks
//   that aren't saved yet (Excel holds English Vocabulary.csv) are in the export too.
// - The same safe save as the other files: write "Anki export.csv.tmp" first, then swap it in.
//   UTF-8 with the BOM, so Excel shows Chinese correctly (Anki skips the BOM).
// - Excel holds the file (rule 1, spec §9.5): a message stays until Excel lets go, Ob Reader
//   tries again every 2 seconds by itself, then says how many Words it exported.

import { FileSystemAdapter, Notice } from "obsidian";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { BOM } from "../csv";
import { ankiExport } from "./anki-export";
import type { VocabularyEntry } from "../words/vocabulary";
import { VOCABULARY_FOLDER, isLockError } from "../words/vocabulary-file";
import type ObReaderPlugin from "../main";
import type { LanguageRecord } from "../language-records";
import { TEXTS } from "../texts";

// While Excel holds the file: how often to try again (the same as the other files).
const RETRY_MS = 2000;

export class AnkiExportFile {
	private plugin: ObReaderPlugin;
	private language: LanguageRecord; // its file name and deck
	private retryTimer: number | null = null;
	// "Close Anki export.csv in Excel …": stays on screen until Excel lets go.
	private excelNotice: Notice | null = null;

	constructor(plugin: ObReaderPlugin, language: LanguageRecord) {
		this.plugin = plugin;
		this.language = language;
	}

	// Write the file now, with the Words as they are now. Clicking again while Ob Reader waits
	// for Excel just tries again at once.
	export(entries: () => VocabularyEntry[], phoneticOf: (word: string) => string): void {
		const fullPath = this.fullPath();
		if (fullPath === null) return; // only on the desktop app
		const { text, count } = ankiExport(entries(), phoneticOf, this.language.ankiDeck);
		const tempPath = fullPath + ".tmp";
		try {
			fs.mkdirSync(path.dirname(fullPath), { recursive: true });
			// 1. Write the new copy. 2. Swap it in (the step Excel's lock stops).
			fs.writeFileSync(tempPath, BOM + text, "utf8");
			fs.renameSync(tempPath, fullPath);
		} catch (error) {
			try {
				if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
			} catch {
				// Nothing more to do: the next export writes the .tmp file again.
			}
			if (isLockError(error)) {
				// Try again later with the Words as they are then.
				this.waitForExcel(() => this.export(entries, phoneticOf));
				return;
			}
			console.error(error);
			this.stopWaiting();
			new Notice(TEXTS.ankiExportFailed(this.language.ankiFile), this.plugin.settings.undoSeconds * 1000);
			return;
		}
		this.stopWaiting();
		this.tellExported(count, fullPath);
	}

	// "Exported 26 words to Anki export.csv in C:\Users\…\Downloads." and a "Show file" button,
	// laid out like the Undo messages (text on the left, the button on the right).
	private tellExported(count: number, fullPath: string): void {
		const fragment = document.createDocumentFragment();
		fragment.createSpan({ text: TEXTS.ankiExported(this.language.ankiFile, count, path.dirname(fullPath)) });
		const button = fragment.createEl("button", { text: TEXTS.ankiShowFile, cls: "ob-reader-undo-button" });
		// The click also reaches the message, and Obsidian closes a clicked message.
		button.addEventListener("click", () => showInExplorer(fullPath));
		const notice = new Notice(fragment, this.plugin.settings.undoSeconds * 1000);
		notice.messageEl.addClass("ob-reader-undo-notice");
	}

	// Rule 1: Excel holds the file. Show the message (once), and try again every 2 seconds.
	private waitForExcel(tryAgain: () => void): void {
		if (this.excelNotice === null) this.excelNotice = new Notice(TEXTS.ankiExportCloseExcel(this.language.ankiFile), 0);
		if (this.retryTimer === null) {
			this.retryTimer = this.plugin.registerInterval(window.setInterval(tryAgain, RETRY_MS));
		}
	}

	private stopWaiting(): void {
		if (this.retryTimer !== null) window.clearInterval(this.retryTimer);
		this.retryTimer = null;
		this.excelNotice?.hide();
		this.excelNotice = null;
	}

	// The plugin stops: stop trying (the file just isn't written).
	close(): void {
		this.stopWaiting();
	}

	// The real place of the file on your computer: Downloads\Anki export.csv, or, when there's
	// no Downloads folder in your user folder, the vault folder + "_Ob Reader/Anki export.csv".
	private fullPath(): string | null {
		const adapter = this.plugin.app.vault.adapter;
		if (!(adapter instanceof FileSystemAdapter)) return null;
		const downloads = path.join(os.homedir(), "Downloads");
		if (isFolder(downloads)) return path.join(downloads, this.language.ankiFile);
		return path.join(adapter.getBasePath(), VOCABULARY_FOLDER, this.language.ankiFile);
	}
}

function isFolder(fullPath: string): boolean {
	try {
		return fs.statSync(fullPath).isDirectory();
	} catch {
		return false;
	}
}

// Open Windows Explorer with the file picked. Electron (the program Obsidian is built on) has
// this as shell.showItemInFolder. Obsidian doesn't promise it to plugins, so if it's ever
// missing, a message names the file's place instead.
function showInExplorer(fullPath: string): void {
	try {
		// Obsidian's desktop window has "require", which hands out Electron's tools at run time.
		const load = (window as unknown as { require?: (name: string) => unknown }).require;
		const electron = load?.("electron") as { shell?: { showItemInFolder?: (fullPath: string) => void } } | undefined;
		const show = electron?.shell?.showItemInFolder;
		if (typeof show !== "function") throw new Error("no showItemInFolder");
		show(fullPath);
	} catch (error) {
		console.error(error);
		new Notice(TEXTS.ankiShowFileFailed(fullPath), 0);
	}
}
