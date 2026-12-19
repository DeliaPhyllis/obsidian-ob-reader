// The Reading log file: _Ob Reader/Reading log.csv in your vault (step 14, spec §11).
//
// How it works:
// - When a reading session ends, its row goes into data.json first ("waiting"), then into the file.
//   Only when the file has it is it taken out of data.json. So a row is never lost in between.
// - Each write reads the file again first, adds the rows, and writes it back (reading-log.ts),
//   so hand edits are kept. It's the same safe save as the Vocabulary: a new copy first
//   ("Reading log.csv.tmp"), then swapped in. The first write of each day makes a backup
//   in _Ob Reader/Backups/ (its own 7 copies, backups.ts). An upgrade of the file's columns
//   (stage 2a step 11, stage 11.5 step 1) always makes the backup first, even when today already
//   has one.
// - Excel locks (锁定) the file while it's open: then the rows wait, and Ob Reader tries again
//   every 2 seconds until Excel lets go (rule 1).
// - A broken file isn't touched (rule 6). The rows wait until it's fixed or put back.
// - It never touches the Vocabulary.
//
// The reading and writing here is "synchronous" (同步): Ob Reader waits for the disk before doing
// anything else. The log is small (a year of reading is about 1,000 rows), so that takes a few
// milliseconds. It means a row is really in the file before Obsidian quits or the plugin reloads.

import { FileSystemAdapter, Notice, TAbstractFile } from "obsidian";
import * as fs from "fs";
import * as path from "path";
import { VOCABULARY_FOLDER, computerDateOrder, isLockError } from "../words/vocabulary-file";
import { BACKUP_FOLDER_NAME, READING_LOG_BACKUP, backupName, backupsToDelete, needsBackup, BACKUPS_KEPT } from "./backups";
import { type ReadRow, type Rename, updateLog } from "./reading-log";
import { logRows } from "../shelf/shelf-numbers";
import { type LogRow, type SessionSnapshot, rowFrom, worthKeeping } from "./reading-session";
import { renamedPath } from "../words/sentence-list";
import { todayString } from "../words/vocabulary";
import type ObReaderPlugin from "../main";
import { TEXTS } from "../texts";

export const READING_LOG_PATH = `${VOCABULARY_FOLDER}/Reading log.csv`;

// While Excel holds the file: how often to try again (the same as the Vocabulary).
const RETRY_MS = 2000;

// - "ok": writing works.
// - "locked": Excel holds the file. The rows wait; Ob Reader tries again every 2 seconds.
// - "broken": the file has a problem (rule 6). Ob Reader doesn't touch it until it changes.
type LogState = "ok" | "locked" | "broken";

export class ReadingLogFile {
	private plugin: ObReaderPlugin;
	private state: LogState = "ok";
	// The warning that stays on screen while the file can't be written.
	private stateNotice: Notice | null = null;
	private retryTimer: number | null = null;

	constructor(plugin: ObReaderPlugin) {
		this.plugin = plugin;
	}

	private get data() {
		return this.plugin.settings.readingLog;
	}

	// --- Starting and stopping ---

	// When Obsidian starts: sessions still in data.json were going on when Obsidian quit or
	// crashed last time. They become rows now, with the minutes counted up to then.
	// (Called before any Reader opens, so no session of this start is mixed in.)
	async start(): Promise<void> {
		const leftover = this.data.open.map(rowFrom).filter(worthKeeping);
		this.data.open = [];
		this.data.waiting.push(...leftover);
		await this.plugin.saveSettings();
		// Look at the file even with nothing to add: an older file is upgraded now (File and Language
		// code, stage 2a spec §12.2; Seconds and Words estimated, stage 11.5 spec §2.1), so you see
		// the new columns at once.
		this.write(true);
	}

	// Start noticing when you fix, delete or put back the file (after a problem, rule 6).
	watch(): void {
		const plugin = this.plugin;
		const onEvent = (file: TAbstractFile, oldPath?: string) => {
			if (file.path !== READING_LOG_PATH && oldPath !== READING_LOG_PATH) return;
			this.tryAgain();
			plugin.shelfChanged(); // stage 2b: you changed the log (a row deleted by hand)
		};
		plugin.registerEvent(plugin.app.vault.on("modify", (file) => onEvent(file)));
		plugin.registerEvent(plugin.app.vault.on("create", (file) => onEvent(file)));
		plugin.registerEvent(plugin.app.vault.on("delete", (file) => onEvent(file)));
		plugin.registerEvent(plugin.app.vault.on("rename", (file, oldPath) => onEvent(file, oldPath)));
		// Coming back to Obsidian (from Excel or Windows Explorer) also tries again.
		plugin.registerDomEvent(window, "focus", () => this.tryAgain());
	}

	// The plugin stops: no more trying again, and no messages left on screen.
	close(): void {
		this.stopRetrying();
		this.stateNotice?.hide();
		this.stateNotice = null;
	}

	// --- Reading the rows (stage 2b) ---

	// Every row of the log: the rows in the file, then the rows still waiting in data.json (Excel
	// held the file, or it was broken). A file that can't be read gives only the waiting rows.
	// (Read from the disk each time: the log is never kept in memory.)
	// (The rule is logRows in shelf-numbers.ts, with tests.)
	rows(): ReadRow[] {
		let text: string | null = null;
		const fullPath = this.fullPath();
		try {
			if (fullPath !== null && fs.existsSync(fullPath)) text = fs.readFileSync(fullPath, "utf8");
		} catch (error) {
			console.error("Ob Reader couldn't read the Reading log", error);
		}
		return logRows(text, this.data.waiting, this.data.renames, computerDateOrder());
	}

	// --- What the Readers tell it ---

	// Sessions ended: write their rows. "open" is every session still going on, for data.json.
	// (Both go into data.json in one save, so a session is never there twice, or not at all.)
	add(rows: LogRow[], open: SessionSnapshot[]): void {
		if (rows.length === 0) return;
		this.data.waiting.push(...rows);
		this.data.open = open;
		void this.plugin.saveSettings();
		this.write();
		this.plugin.shelfChanged(); // stage 2b: the Shelf's Reading time and Last read day
	}

	// Every 15 seconds or so: keep the sessions going on now in data.json, so a crash doesn't
	// lose them. Only saved when something changed.
	keepOpenSessions(open: SessionSnapshot[]): void {
		if (JSON.stringify(open) === JSON.stringify(this.data.open)) return;
		this.data.open = open;
		void this.plugin.saveSettings();
	}

	// A file (or a folder) was renamed or moved: the File column follows, in the file and in the
	// rows still waiting. The Readers rename their own sessions.
	renameFile(oldPath: string, newPath: string): void {
		for (const row of this.data.waiting) row.file = renamedPath(row.file, oldPath, newPath);
		this.data.renames.push({ oldPath, newPath });
		this.write();
		// Written into the file (or nothing to write): the rename isn't waiting any more.
		if (this.data.renames.length > 0) void this.plugin.saveSettings();
	}

	// --- Writing ---

	// After a problem: try again (Excel let go, or the file changed: maybe you fixed it).
	private tryAgain(): void {
		if (this.state !== "ok" || this.data.waiting.length > 0) this.write();
	}

	// Write the waiting rows and renames into the file, the safe way.
	// "lookAnyway": read the file even when nothing waits (at start, for the upgrade).
	private write(lookAnyway = false): void {
		const rows = [...this.data.waiting];
		const renames: Rename[] = [...this.data.renames];
		if (!lookAnyway && rows.length === 0 && renames.length === 0 && this.state === "ok") return;
		const fullPath = this.fullPath();
		if (fullPath === null) return; // only on the desktop app

		const tempPath = fullPath + ".tmp";
		try {
			const text = fs.existsSync(fullPath) ? fs.readFileSync(fullPath, "utf8") : null;
			const result = updateLog(text, rows, renames, computerDateOrder());
			if ("problem" in result) {
				// Rule 6: don't touch the file. The rows wait in data.json until it's fixed.
				this.enterState("broken", TEXTS.readingLogProblem(result.problem));
				return;
			}
			if (result.text !== null) {
				fs.mkdirSync(path.dirname(fullPath), { recursive: true });
				// The day's backup first. An upgrade replaces today's copy, so the copy has every row
				// from just before the upgrade.
				if (text !== null) this.backUp(fullPath, result.upgraded);
				// 1. Write the new copy (with the BOM, so Excel reads it as UTF-8).
				fs.writeFileSync(tempPath, result.text, "utf8");
				// 2. Swap it in. This is the step Excel's lock stops (rule 1).
				fs.renameSync(tempPath, fullPath);
			}
		} catch (error) {
			// The old file is still there and whole. The rows stay in data.json.
			try {
				if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
			} catch {
				// Nothing more to do: the .tmp file is left over, and the next write replaces it.
			}
			if (isLockError(error)) return this.waitForExcel();
			console.error(error);
			new Notice(TEXTS.readingLogNotSaved, this.plugin.settings.undoSeconds * 1000);
			return;
		}

		// Written: these rows and renames aren't waiting any more. (Rows added meanwhile stay.)
		this.data.waiting = this.data.waiting.slice(rows.length);
		this.data.renames = this.data.renames.slice(renames.length);
		void this.plugin.saveSettings();
		this.leaveState();
	}

	// The daily backup: copy the file as it is now to Backups, if today has no copy yet (or
	// "replaceToday": always, over today's copy), then keep only the newest 7 copies of the Reading log.
	// If it fails, the write still goes on, and the next write tries the backup again.
	private backUp(fullPath: string, replaceToday = false): void {
		try {
			const folder = path.join(path.dirname(fullPath), BACKUP_FOLDER_NAME);
			fs.mkdirSync(folder, { recursive: true });
			const names = fs.readdirSync(folder);
			const today = todayString();
			if (!replaceToday && !needsBackup(names, today, READING_LOG_BACKUP)) return;
			const name = backupName(today, READING_LOG_BACKUP);
			fs.copyFileSync(fullPath, path.join(folder, name));
			const all = names.includes(name) ? names : [...names, name];
			for (const old of backupsToDelete(all, BACKUPS_KEPT, READING_LOG_BACKUP)) {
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
			this.stateNotice = new Notice(TEXTS.readingLogCloseExcel, 0); // stays until Excel lets go
		}
		if (this.retryTimer === null) {
			this.retryTimer = this.plugin.registerInterval(window.setInterval(() => this.write(), RETRY_MS));
		}
	}

	private stopRetrying(): void {
		if (this.retryTimer !== null) window.clearInterval(this.retryTimer);
		this.retryTimer = null;
	}

	// --- States and their messages (like the Vocabulary's, spec §9.5) ---

	private enterState(state: "broken", message: string): void {
		this.stopRetrying();
		if (this.state === state) return; // the warning is already on screen
		this.state = state;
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
		const message = was === "locked" ? TEXTS.readingLogSavedAfterExcel : TEXTS.readingLogFixed;
		new Notice(message, this.plugin.settings.undoSeconds * 1000);
	}

	// --- Helpers ---

	// The real place of the file on your computer. null when Obsidian isn't the desktop app.
	private fullPath(): string | null {
		const adapter = this.plugin.app.vault.adapter;
		if (!(adapter instanceof FileSystemAdapter)) return null;
		return path.join(adapter.getBasePath(), READING_LOG_PATH);
	}
}
