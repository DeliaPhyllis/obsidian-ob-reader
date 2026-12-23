// The Word changes file: _Ob Reader/Word changes.csv in your vault (stage 11.5 spec §3).
//
// How it works (the Reading log's way, reading-log-file.ts):
// - Every Status change goes through VocabularyFile.setStatus, every Undo through putBack
//   (words/vocabulary-file.ts). They tell this file "count(language, from, to, ±n)".
// - The counts wait in data.json ("wordChanges") until the file has them, and are written half a
//   second after the last change (a "debounce" 防抖: a Finish page of 300 Words is one write, not 300).
// - Each write reads the file again first, adds the counts, and writes it back (word-changes.ts), so
//   hand edits are kept. The same safe save as the Reading log: a new copy first ("Word changes.csv.tmp"),
//   then swapped in. The first write of each day makes a backup in _Ob Reader/Backups/ (its own 7
//   copies, backups.ts).
// - Excel locks (锁定) the file while it's open: then the counts wait, and Ob Reader tries again every
//   2 seconds until Excel lets go (rule 1).
// - A broken file isn't touched (rule 6). The counts wait until it's fixed or put back.
// - Changes you make in a Vocabulary file by hand (in Excel) aren't counted: Ob Reader didn't see a click.

import { FileSystemAdapter, Notice, TAbstractFile, debounce } from "obsidian";
import * as fs from "fs";
import * as path from "path";
import { VOCABULARY_FOLDER, computerDateOrder, isLockError } from "../words/vocabulary-file";
import { BACKUP_FOLDER_NAME, BACKUPS_KEPT, WORD_CHANGES_BACKUP, backupName, backupsToDelete, needsBackup } from "./backups";
import { STATUS_WORDS, type WordChange, readChangeRows, updateChanges, withChange, withWaitingChanges } from "./word-changes";
import type { Status } from "../words/statuses";
import type { LanguageRecord } from "../language-records";
import { todayString } from "../words/vocabulary";
import type ObReaderPlugin from "../main";
import { TEXTS } from "../texts";

export const WORD_CHANGES_PATH = `${VOCABULARY_FOLDER}/Word changes.csv`;

// How long after the last change to write (the same as the Vocabulary's save).
const WRITE_DELAY_MS = 500;
// While Excel holds the file: how often to try again.
const RETRY_MS = 2000;

// - "ok": writing works.
// - "locked": Excel holds the file. The counts wait; Ob Reader tries again every 2 seconds.
// - "broken": the file has a problem (rule 6). Ob Reader doesn't touch it until it changes.
type FileState = "ok" | "locked" | "broken";

export class WordChangesFile {
	private plugin: ObReaderPlugin;
	private state: FileState = "ok";
	// The warning that stays on screen while the file can't be written.
	private stateNotice: Notice | null = null;
	private retryTimer: number | null = null;
	// "Write soon": called after every change, but only runs WRITE_DELAY_MS after the last call.
	private writeSoon = debounce(() => this.write(), WRITE_DELAY_MS, true);
	// The waiting counts as last saved in data.json, so a retry every 2 seconds doesn't save it again.
	private kept = "[]";

	constructor(plugin: ObReaderPlugin) {
		this.plugin = plugin;
	}

	// The counts waiting (in data.json).
	private get waiting(): WordChange[] {
		return this.plugin.settings.wordChanges;
	}
	private set waiting(list: WordChange[]) {
		this.plugin.settings.wordChanges = list;
	}

	// --- Starting and stopping ---

	// When Obsidian starts: counts left in data.json (Excel held the file last time) go in now.
	start(): void {
		this.kept = JSON.stringify(this.waiting);
		if (this.waiting.length > 0) this.write();
	}

	// Start noticing when you fix, delete or put back the file (after a problem, rule 6).
	watch(): void {
		const plugin = this.plugin;
		const onEvent = (file: TAbstractFile, oldPath?: string) => {
			if (file.path === WORD_CHANGES_PATH || oldPath === WORD_CHANGES_PATH) this.tryAgain();
		};
		plugin.registerEvent(plugin.app.vault.on("modify", (file) => onEvent(file)));
		plugin.registerEvent(plugin.app.vault.on("create", (file) => onEvent(file)));
		plugin.registerEvent(plugin.app.vault.on("delete", (file) => onEvent(file)));
		plugin.registerEvent(plugin.app.vault.on("rename", (file, oldPath) => onEvent(file, oldPath)));
		// Coming back to Obsidian (from Excel or Windows Explorer) also tries again.
		plugin.registerDomEvent(window, "focus", () => this.tryAgain());
	}

	// Write now if a write is waiting (when the plugin stops, so the last click isn't lost).
	flush(): void {
		this.writeSoon.run();
	}

	// The plugin stops: no more trying again, and no messages left on screen.
	close(): void {
		this.stopRetrying();
		this.stateNotice?.hide();
		this.stateNotice = null;
	}

	// --- What the Vocabularies tell it ---

	// "count" Words of this language changed from → to (a negative count: Undo takes them back).
	// "day": the day of the change ("2026-12-20"); an Undo passes the day of the action it undoes.
	count(language: LanguageRecord, from: Status, to: Status, count: number, day: string = todayString()): void {
		if (from === to || count === 0) return;
		this.waiting = withChange(this.waiting, {
			date: day,
			// The language's own name, like the Reading log's Language column (English, Deutsch, Dansk).
			language: this.plugin.languages.find(language.code)?.ownName ?? language.code,
			languageCode: language.code,
			from: STATUS_WORDS[from],
			to: STATUS_WORDS[to],
			count,
		});
		this.writeSoon();
	}

	// Stage 11.5 step 11 (spec §9.4): every row in Word changes.csv plus counts waiting in data.json.
	rows(): WordChange[] {
		const fullPath = this.fullPath();
		let disk: WordChange[] = [];
		if (fullPath !== null && fs.existsSync(fullPath)) {
			try {
				disk = readChangeRows(fs.readFileSync(fullPath, "utf8"), computerDateOrder());
			} catch {
				disk = [];
			}
		}
		return withWaitingChanges(disk, this.waiting);
	}

	// --- Writing ---

	// After a problem: try again (Excel let go, or the file changed: maybe you fixed it).
	private tryAgain(): void {
		if (this.state !== "ok" && this.waiting.length > 0) this.write();
		else if (this.state !== "ok") this.leaveState(); // nothing waits: the problem doesn't matter now
	}

	// Write the waiting counts into the file, the safe way.
	private write(): void {
		const changes = [...this.waiting];
		if (changes.length === 0) return;
		const fullPath = this.fullPath();
		if (fullPath === null) return; // only on the desktop app

		const tempPath = fullPath + ".tmp";
		try {
			const text = fs.existsSync(fullPath) ? fs.readFileSync(fullPath, "utf8") : null;
			const result = updateChanges(text, changes, computerDateOrder());
			if ("problem" in result) {
				// Rule 6: don't touch the file. The counts wait in data.json until it's fixed.
				this.enterState(TEXTS.wordChangesProblem(result.problem));
				this.keepInData();
				return;
			}
			if (result.text !== null) {
				fs.mkdirSync(path.dirname(fullPath), { recursive: true });
				if (text !== null) this.backUp(fullPath);
				// 1. Write the new copy (with the BOM, so Excel reads it as UTF-8).
				fs.writeFileSync(tempPath, result.text, "utf8");
				// 2. Swap it in. This is the step Excel's lock stops (rule 1).
				fs.renameSync(tempPath, fullPath);
			}
		} catch (error) {
			// The old file is still there and whole. The counts stay in data.json.
			try {
				if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
			} catch {
				// Nothing more to do: the .tmp file is left over, and the next write replaces it.
			}
			this.keepInData();
			if (isLockError(error)) return this.waitForExcel();
			console.error(error);
			new Notice(TEXTS.wordChangesNotSaved, this.plugin.settings.undoSeconds * 1000);
			return;
		}

		// Written: nothing waits any more. (The write is synchronous 同步, so no click came in between.)
		this.waiting = [];
		// Always saved: Ob Reader's other saves may have put these counts into data.json meanwhile,
		// and a count left there would be added again at the next start.
		this.kept = "[]";
		void this.plugin.saveSettings();
		this.leaveState();
	}

	// The file can't be written now: keep the waiting counts in data.json, so they survive closing
	// Obsidian. Saved only when the list changed (not at every retry).
	private keepInData(): void {
		const json = JSON.stringify(this.waiting);
		if (json === this.kept) return;
		this.kept = json;
		void this.plugin.saveSettings();
	}

	// The daily backup: copy the file as it is now to Backups, if today has no copy yet, then keep
	// only the newest 7 copies of Word changes. If it fails, the write still goes on.
	private backUp(fullPath: string): void {
		try {
			const folder = path.join(path.dirname(fullPath), BACKUP_FOLDER_NAME);
			fs.mkdirSync(folder, { recursive: true });
			const names = fs.readdirSync(folder);
			const today = todayString();
			if (!needsBackup(names, today, WORD_CHANGES_BACKUP)) return;
			const name = backupName(today, WORD_CHANGES_BACKUP);
			fs.copyFileSync(fullPath, path.join(folder, name));
			for (const old of backupsToDelete([...names, name], BACKUPS_KEPT, WORD_CHANGES_BACKUP)) {
				fs.unlinkSync(path.join(folder, old));
			}
		} catch (error) {
			if (isLockError(error)) throw error; // Excel holds the file: wait for it, like the write
			console.error(error);
		}
	}

	// Rule 1: Excel holds the file. Show the message, and try again every 2 seconds.
	private waitForExcel(): void {
		if (this.state !== "locked") {
			this.state = "locked";
			this.stateNotice?.hide();
			this.stateNotice = new Notice(TEXTS.wordChangesCloseExcel, 0); // stays until Excel lets go
		}
		if (this.retryTimer === null) {
			this.retryTimer = this.plugin.registerInterval(window.setInterval(() => this.write(), RETRY_MS));
		}
	}

	private stopRetrying(): void {
		if (this.retryTimer !== null) window.clearInterval(this.retryTimer);
		this.retryTimer = null;
	}

	// --- States and their messages (like the Reading log's) ---

	private enterState(message: string): void {
		this.stopRetrying();
		if (this.state === "broken") return; // the warning is already on screen
		this.state = "broken";
		this.stateNotice?.hide();
		this.stateNotice = new Notice(message, 0); // stays until the file is fixed, or you click it
	}

	// Writing works again. If there was a problem, a short message says so.
	private leaveState(): void {
		if (this.state === "ok") return;
		const was = this.state;
		this.state = "ok";
		this.stopRetrying();
		this.stateNotice?.hide();
		this.stateNotice = null;
		const message = was === "locked" ? TEXTS.wordChangesSavedAfterExcel : TEXTS.wordChangesFixed;
		new Notice(message, this.plugin.settings.undoSeconds * 1000);
	}

	// --- Helpers ---

	// The real place of the file on your computer. null when Obsidian isn't the desktop app.
	private fullPath(): string | null {
		const adapter = this.plugin.app.vault.adapter;
		if (!(adapter instanceof FileSystemAdapter)) return null;
		return path.join(adapter.getBasePath(), WORD_CHANGES_PATH);
	}
}
