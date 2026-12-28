// The Vocabulary file: _Ob Reader/Vocabularies/English Vocabulary.csv in your vault (spec §9; the
// Vocabularies folder since stage 11 step 3a, vocabulary-place.ts: before, _Ob Reader/ itself).
// Stage 11 step 3 (stage 11 spec §4.2): one per language. Each VocabularyFile is given its Language
// record, and takes from it its file name ("German Vocabulary.csv"), its backups' names, and its own
// part of data.json (its good count and its waiting clicks, records/vocabulary-data.ts). Everything
// below works the same for each one, on its own.
//
// How it works:
// - When Obsidian starts, the file is read once into memory (内存).
// - Each click changes the Vocabulary in memory at once (so the colors change at once),
//   then the file is saved a moment later (a "debounce" 防抖: five quick clicks = one save).
// - A safe save (原子写入, atomic write): the new Vocabulary is written to a second file first,
//   "English Vocabulary.csv.tmp", and only then swapped in for the old one. If Obsidian crashes
//   in the middle, you have the old file or the new one, never half a file.
//
// Step 13 (spec §9.4, §9.5) keeps your words safe:
// - The first save of each day first copies the file to _Ob Reader/Backups/ (backups.ts). (Stage 11
//   step 3a: still there, not beside the file in Vocabularies/: the human's choice.)
// - Ob Reader notices when the file changes on disk (you saved it in Excel, or put a backup
//   back), reads it again, and adds back the clicks it hadn't saved yet (merge.ts).
// - Excel locks (锁定, a file lock 文件锁) the file while it's open: then the clicks wait, and
//   Ob Reader tries again every 2 seconds until Excel lets go (rule 1).
// - A broken file is never written over (rule 6). A file with a lot of Words suddenly missing
//   makes Ob Reader stop and ask (the safety stop, safety-stop.ts).
// - While the file can't be saved, your unsaved clicks are also kept in data.json, so they
//   survive closing Obsidian.
//
// To notice changes, Ob Reader remembers the file's "stat" (its size and the time it was last
// written) each time it reads or writes the file. Another size or time = someone else wrote it.

import { FileSystemAdapter, Notice, TAbstractFile, debounce } from "obsidian";
// Node's own tools for files and paths. Ob Reader is desktop only, so they are always there.
import { promises as fs } from "fs";
import * as path from "path";
import { BOM } from "../csv";
import type { LanguageRecord } from "../language-records";
import type { Status } from "./statuses";
import { type BeforePicture, type SavedSentence, Vocabulary, todayString } from "./vocabulary";
import type { DateOrder } from "../dates";
import { type Change, applyChanges, changesBetween } from "../records/merge";
import { BACKUPS_KEPT, backupName, backupsToDelete, needsBackup } from "../records/backups";
import { dropsTooMany } from "../records/safety-stop";
import { goodCountOf, waitingClicksOf, withGoodCount, withWaitingClicks } from "../records/vocabulary-data";
import {
	VOCABULARIES_FOLDER,
	VOCABULARY_BACKUP_FOLDER,
	VOCABULARY_FOLDER,
	moveVocabularyFile,
	vocabularyPlace,
} from "./vocabulary-place";
import { type DropChoice, askAboutDrop } from "../modals/safety-stop-modal";
import { undoneChanges } from "../records/word-changes";
import type ObReaderPlugin from "../main";
import { TEXTS } from "../texts";

// Where the files are: vocabulary-place.ts (stage 11 step 3a). Each language's file name is in its
// Language record: "English Vocabulary.csv". The _Ob Reader folder's name is passed on from here, so the
// files that use it for their own files (Files.json, the Reading log, Comic text …) didn't change.
export { VOCABULARY_FOLDER };

// How long to wait after the last click before saving, in milliseconds (1000 = 1 second).
const SAVE_DELAY_MS = 500;
// While Excel holds the file: how often to try saving again.
const RETRY_MS = 2000;
// After the file changes on disk, wait a moment before reading it (Excel may still be writing).
const CHECK_DELAY_MS = 300;

// What the file looks like from outside: its size and the time it was last written.
interface Stat {
	size: number;
	mtimeMs: number;
}

// How the saving is going:
// - "ok": saving works.
// - "locked": Excel holds the file. The clicks wait; Ob Reader tries again every 2 seconds.
// - "broken": the file has a problem (rule 6). Ob Reader doesn't touch it until it's fixed.
// - "stopped": the safety stop. A lot of Words went missing, and you haven't said yet that's right.
type SaveState = "ok" | "locked" | "broken" | "stopped";

// What reading the file gave.
type DiskRead =
	| { kind: "missing" } // there's no file
	| { kind: "read"; text: string; stat: Stat }
	| { kind: "error"; error: unknown }; // it couldn't be read

export class VocabularyFile {
	private plugin: ObReaderPlugin;
	// Stage 11 step 3: whose Vocabulary this is (English's), and so its file's name and place in the vault.
	readonly language: LanguageRecord;
	private readonly file: string; // "English Vocabulary.csv", for the messages
	// "_Ob Reader/Vocabularies/English Vocabulary.csv". Stage 11 step 3a: set again in load() by the move; it
	// stays the old "_Ob Reader/English Vocabulary.csv" until the next start only when Excel held that file.
	private vaultPath: string;
	// The Vocabulary in memory: the file plus your clicks that aren't saved yet.
	// Empty until load() has read the file.
	vocabulary = new Vocabulary();
	// The file as Ob Reader last read it or wrote it. The difference between this and
	// "vocabulary" is your unsaved clicks (merge.ts).
	private saved = new Vocabulary();
	// The file's stat when Ob Reader last read or wrote it. null = there was no file.
	private known: Stat | null = null;
	// How many Words the last good version of the file had (for the safety stop).
	// Kept in data.json too, so it's there when Obsidian starts. null = not known yet.
	private goodCount: number | null = null;
	private state: SaveState = "ok";
	// The message that stays on screen while saving doesn't work (Excel, a broken file, the safety stop).
	private stateNotice: Notice | null = null;
	// Did we tell you to close Excel? Then we also tell you when the words are saved.
	private toldAboutExcel = false;
	private retryTimer: number | null = null;
	// The safety stop: your real clicks when it stopped (the rest is Words the file lost),
	// and whether its question is on screen now.
	private clicksAtStop: Change[] | null = null;
	private asking = false;
	// Every read and write of the file waits for the one before, so two never overlap.
	private queue: Promise<void> = Promise.resolve();
	// "Save soon": called after every change, but only runs SAVE_DELAY_MS after the last call.
	private saveSoon = debounce(() => void this.saveNow(), SAVE_DELAY_MS, true);
	// "Look at the file soon": after Obsidian says it changed, or when you come back to Obsidian.
	private checkSoon = debounce(() => void this.enqueue(() => this.checkDisk()), CHECK_DELAY_MS, true);

	constructor(plugin: ObReaderPlugin, language: LanguageRecord) {
		this.plugin = plugin;
		this.language = language;
		this.file = language.vocabularyFile;
		this.vaultPath = vocabularyPlace(language.vocabularyFile);
	}

	// --- Starting and stopping ---

	// Read the file into memory. No file yet = no Words yet (it's made at the first save).
	async load(): Promise<void> {
		await this.moveIntoFolder();
		this.goodCount = goodCountOf(this.plugin.settings.vocabularyWords, this.language.code);
		const disk = await this.readDisk();
		if (disk.kind === "error") {
			// Excel can hold the file so that Ob Reader can't even read it. Then the Words come
			// in when you close Excel (Ob Reader looks again when you come back to Obsidian).
			console.error(disk.error);
			this.enterState("broken", isLockError(disk.error) ? TEXTS.closeExcelToRead(this.file) : TEXTS.vocabularyUnreadable(this.file));
		} else if (disk.kind === "read") {
			this.known = disk.stat;
			const { vocabulary, problems } = Vocabulary.fromCsv(disk.text, computerDateOrder());
			this.saved = vocabulary;
			const firstProblem = problems[0];
			// Rule 6: the Words that could be read are shown, but the file is never written over.
			if (firstProblem) this.enterState("broken", TEXTS.vocabularyProblem(this.file, firstProblem));
		}

		// Clicks that couldn't be saved before Obsidian closed (Excel held the file, or it was
		// broken) are in data.json: put them back in, the same way as after a hand edit.
		// (Only this language's: each click carries its language.)
		const waiting = waitingClicksOf(this.plugin.settings.waitingClicks, this.language.code);
		this.vocabulary = this.saved.clone();
		this.mergeClicks(waiting, null);
		if (this.state === "broken") return; // the clicks stay in data.json until the file is fixed

		// The safety stop: a lot fewer Words than Ob Reader saved last time (or no file at all).
		if (this.goodCount !== null && dropsTooMany(this.goodCount, this.saved.size)) {
			await this.safetyStop(waiting);
			return;
		}
		if (waiting.length > 0) {
			this.tell(TEXTS.waitingClicksBack(waiting.length));
			this.saveSoon();
		} else if (disk.kind === "read" && disk.text !== BOM + this.saved.toCsv()) {
			// Excel changed the dates (or something else about how the file is written)
			// while Obsidian was closed: write it back Ob Reader's way (rule 3).
			this.saveSoon();
		}
	}

	// Stage 11 step 3a: before the file is read, move it from _Ob Reader/ into _Ob Reader/Vocabularies/
	// once (vocabulary-place.ts has the cases). Both places have it: the new one is used, and a message
	// says so (each start, until you delete one). Excel holds the old file: it's used where it is this
	// time, quietly, and the next start tries again.
	private async moveIntoFolder(): Promise<void> {
		const base = this.vaultFolder();
		if (base === null) return;
		const { move, place, error } = await moveVocabularyFile(base, this.file);
		this.vaultPath = place;
		if (move === "both") new Notice(TEXTS.vocabularyInTwoPlaces(this.file, VOCABULARY_FOLDER, VOCABULARIES_FOLDER), 0);
		if (error !== null && !isLockError(error)) console.error(error);
	}

	// Start noticing changes to the file on disk. Called once Obsidian has finished starting.
	watch(): void {
		const plugin = this.plugin;
		const onEvent = (file: TAbstractFile, oldPath?: string) => {
			if (file.path === this.vaultPath || oldPath === this.vaultPath) this.checkSoon();
		};
		plugin.registerEvent(plugin.app.vault.on("modify", (file) => onEvent(file)));
		plugin.registerEvent(plugin.app.vault.on("create", (file) => onEvent(file)));
		plugin.registerEvent(plugin.app.vault.on("delete", (file) => onEvent(file)));
		plugin.registerEvent(plugin.app.vault.on("rename", (file, oldPath) => onEvent(file, oldPath)));
		// Coming back to Obsidian (from Excel, or from Windows Explorer after putting a backup
		// back) also looks, in case Obsidian didn't notice the change.
		plugin.registerDomEvent(window, "focus", () => this.checkSoon());
	}

	// Save now if a save is waiting (when the plugin stops, so the last click isn't lost).
	flush(): void {
		this.saveSoon.run();
	}

	// The plugin stops: no more trying again, and no messages left on screen.
	close(): void {
		this.stopRetrying();
		this.stateNotice?.hide();
		this.stateNotice = null;
	}

	// --- Reading and changing the Vocabulary in memory ---

	statusOf(word: string): Status {
		return this.vocabulary.statusOf(word);
	}

	// Change a Word's Status in memory now, and save the file a moment later.
	// Returns true if anything changed.
	// Stage 11.5 (spec §3.2): every Status change comes through here (the Word card, a Meaning on a
	// New Word, Finish page), so this is where it's counted in Word changes.csv: from → to, +1.
	setStatus(word: string, status: Status): boolean {
		const from = this.vocabulary.statusOf(word);
		const changed = this.saveIf(this.vocabulary.setStatus(word, status, todayString()));
		if (changed) this.plugin.wordChanges.count(this.language, from, status, 1);
		return changed;
	}

	// A Word was asked in a quick review (release 1.15.0, spec §9): keep today as its day, and save it
	// like a click (it waits while Excel holds the file, also over a restart). False: it had today already.
	markReviewed(word: string): boolean {
		return this.saveIf(this.vocabulary.markReviewed(word, todayString()));
	}

	// Meanings and Sentences (step 10): change them in memory now, save a moment later.
	// Each returns true if anything changed.
	addMeaning(word: string, meaning: string): boolean {
		return this.saveIf(this.vocabulary.addMeaning(word, meaning));
	}

	removeMeaning(word: string, meaning: string): boolean {
		return this.saveIf(this.vocabulary.removeMeaning(word, meaning));
	}

	addSentence(word: string, saved: SavedSentence): boolean {
		return this.saveIf(this.vocabulary.addSentence(word, saved));
	}

	// Sentences (step 12): × on one, and a renamed Text.
	removeSentence(word: string, index: number): boolean {
		return this.saveIf(this.vocabulary.removeSentence(word, index));
	}

	// Returns the Words whose Sentences changed.
	renameText(oldPath: string, newPath: string): string[] {
		const changed = this.vocabulary.renameText(oldPath, newPath);
		this.saveIf(changed.length > 0);
		return changed;
	}

	// The Sentences saved with a Word, oldest first ([] for a New Word).
	sentencesOf(word: string): SavedSentence[] {
		return this.vocabulary.sentencesOf(word);
	}

	// The Meanings saved with a Word, in the order you picked them ([] for a New Word).
	meaningsOf(word: string): string[] {
		return this.vocabulary.entryOf(word)?.meanings ?? [];
	}

	private saveIf(changed: boolean): boolean {
		if (changed) this.saveSoon();
		return changed;
	}

	// Undo (step 8): a before picture of these Words, taken just before they change.
	// Stage 11.5: with today's date, for the Word changes counts Undo takes back.
	takePicture(words: Iterable<string>): BeforePicture {
		return { ...this.vocabulary.takePicture(words), day: todayString() };
	}

	// Undo (step 8): put the Words back as the picture shows them, and save a moment later.
	// Stage 11.5 (spec §3.2): the counts the action added go back down (on the action's day).
	putBack(picture: BeforePicture): void {
		const undone = undoneChanges(picture, (word) => this.vocabulary.statusOf(word));
		this.vocabulary.putBack(picture);
		this.saveSoon();
		for (const { from, to } of undone) this.plugin.wordChanges.count(this.language, from, to, -1, picture.day);
	}

	// --- Saving ---

	private enqueue(task: () => Promise<void>): Promise<void> {
		this.queue = this.queue.then(task).catch((error) => console.error(error));
		return this.queue;
	}

	private saveNow(): Promise<void> {
		return this.enqueue(() => this.write());
	}

	// The safe save. Writes the whole Vocabulary as it is in memory right now.
	private async write(): Promise<void> {
		// A broken file, or the safety stop: don't touch the file. Keep the clicks in data.json.
		if (this.notSaving()) return this.keepWaitingClicks();
		const fullPath = this.fullPath();
		if (fullPath === null) return; // only on the desktop app

		// Did someone else write the file since Ob Reader last read or wrote it? Then read it
		// first, so their changes aren't written over (rule 2).
		const stat = await statOf(fullPath);
		if (stat === null) this.known = null; // no file (yet): write it from memory
		else if (!sameStat(stat, this.known)) {
			await this.reread();
			if (this.notSaving()) return this.keepWaitingClicks();
		}

		// The version being written. (Clicks during the save go in the next one.)
		const writing = this.vocabulary.clone();
		const tempPath = fullPath + ".tmp";
		try {
			await fs.mkdir(path.dirname(fullPath), { recursive: true });
			// The first save of the day copies the file as it is now (before this save) to Backups.
			if (stat !== null) await this.backUp(fullPath);
			// 1. Write the new copy (with the BOM first, so Excel shows Chinese correctly).
			await fs.writeFile(tempPath, BOM + writing.toCsv(), "utf8");
			// 2. Swap it in. "rename" replaces the old file in one go.
			//    This is the step Excel's lock stops (rule 1).
			await fs.rename(tempPath, fullPath);
		} catch (error) {
			// The old file is still there and whole. Your clicks stay in memory (and in data.json).
			await fs.unlink(tempPath).catch(() => undefined);
			await this.keepWaitingClicks();
			if (isLockError(error)) return this.waitForExcel(writing);
			console.error(error);
			this.tell(TEXTS.vocabularyNotSaved(this.file));
			return;
		}

		// Saved.
		this.known = await statOf(fullPath);
		this.saved = writing;
		if (this.state === "locked") {
			this.state = "ok";
			this.stopRetrying();
			this.stateNotice?.hide();
			this.stateNotice = null;
			if (this.toldAboutExcel) this.tell(TEXTS.savedAfterExcel(this.file));
			this.toldAboutExcel = false;
		}
		await this.rememberGoodVersion();
	}

	// Rule 1: Excel holds the file. Show the message (once), and try again every 2 seconds.
	// The message only shows when there are clicks waiting; if Ob Reader only wants to write the
	// dates back (rule 3), it tries again quietly.
	private waitForExcel(writing: Vocabulary): void {
		this.state = "locked";
		if (!this.toldAboutExcel && changesBetween(this.saved, writing).length > 0) {
			this.stateNotice?.hide();
			this.stateNotice = new Notice(TEXTS.closeExcel(this.file), 0); // 0 = it stays until Excel lets go
			this.toldAboutExcel = true;
		}
		if (this.retryTimer === null) {
			this.retryTimer = this.plugin.registerInterval(window.setInterval(() => this.saveSoon(), RETRY_MS));
		}
	}

	private stopRetrying(): void {
		if (this.retryTimer !== null) window.clearInterval(this.retryTimer);
		this.retryTimer = null;
	}

	// The daily backup (spec §9.4): copy the file to Backups, if today has no copy yet,
	// then delete old copies so the newest 7 are left (backups.ts).
	// If it fails, the save still goes on, and the next save tries the backup again.
	private async backUp(fullPath: string): Promise<void> {
		try {
			// _Ob Reader/Backups/, with the other backups (stage 11 step 3a: not beside the file any more).
			const vault = this.vaultFolder();
			if (vault === null) return;
			const folder = path.join(vault, VOCABULARY_BACKUP_FOLDER);
			await fs.mkdir(folder, { recursive: true });
			const names = await fs.readdir(folder);
			const today = todayString();
			const base = this.language.vocabularyBackup; // "English Vocabulary": this language's own series
			if (!needsBackup(names, today, base)) return;
			await fs.copyFile(fullPath, path.join(folder, backupName(today, base)));
			for (const name of backupsToDelete([...names, backupName(today, base)], BACKUPS_KEPT, base)) {
				await fs.unlink(path.join(folder, name));
			}
		} catch (error) {
			if (isLockError(error)) throw error; // Excel holds the file: wait for it, like the save
			console.error(error);
		}
	}

	// --- Noticing changes on disk (rule 2) ---

	// Has the file changed since Ob Reader last read or wrote it? Then read it again.
	private async checkDisk(): Promise<void> {
		const fullPath = this.fullPath();
		if (fullPath === null) return;
		const stat = await statOf(fullPath);
		if (sameStat(stat, this.known)) return;
		if (stat === null) {
			// The file is gone (deleted, or about to be replaced by a backup).
			// Your Words are still in memory; the next save writes the file again.
			this.known = null;
			return;
		}
		await this.reread();
	}

	// Read the file again, and take the new version, with your unsaved clicks added back.
	// A broken file (rule 6) or one with a lot of Words missing (the safety stop) isn't taken.
	private async reread(): Promise<void> {
		const disk = await this.readDisk();
		if (disk.kind === "missing") {
			this.known = null;
			return;
		}
		if (disk.kind === "error") {
			// Excel can hold a file so that even reading waits. Try again at the next look.
			if (isLockError(disk.error)) return;
			console.error(disk.error);
			this.enterState("broken", TEXTS.vocabularyUnreadable(this.file));
			return;
		}

		const { vocabulary, problems } = Vocabulary.fromCsv(disk.text, computerDateOrder());
		const firstProblem = problems[0];
		if (firstProblem) {
			// Rule 6: keep everything in memory as it is, and don't touch the file. Remember this
			// version, so it isn't read again and again; the next change (your fix) is.
			this.known = disk.stat;
			this.enterState("broken", TEXTS.vocabularyProblem(this.file, firstProblem));
			await this.keepWaitingClicks();
			return;
		}

		if (dropsTooMany(this.goodCount ?? this.saved.size, vocabulary.size)) {
			// The safety stop. Your clicks stay in memory, and so do the Words the file lost:
			// from now on, both count as "unsaved", so both are kept in data.json too.
			const realClicks = this.clicksAtStop ?? changesBetween(this.saved, this.vocabulary);
			this.saved = vocabulary;
			this.known = disk.stat;
			await this.safetyStop(realClicks);
			return;
		}
		await this.take(vocabulary, disk);
	}

	// Take a version read from disk: add your unsaved clicks back in (rule 2), and repaint.
	private async take(disk: Vocabulary, read: { text: string; stat: Stat }): Promise<void> {
		const clicks = changesBetween(this.saved, this.vocabulary);
		const before = this.vocabulary;
		this.saved = disk;
		this.known = read.stat;
		this.vocabulary = disk.clone();
		const changed = this.mergeClicks(clicks, before);
		if (this.notSaving()) {
			// You fixed the file, or put a backup back.
			this.leaveState();
			this.tell(TEXTS.vocabularyFixed(this.file));
		} else if (changed > 0) {
			this.tell(TEXTS.readAgain(this.file, changed));
		}
		// Write it back when there are clicks to add, or when Excel changed how it's written
		// (its dates, rule 3). Otherwise the file is already right.
		if (clicks.length > 0 || read.text !== BOM + disk.toCsv()) this.saveSoon();
		else await this.rememberGoodVersion();
	}

	// Put unsaved clicks into the Vocabulary in memory (which holds the file's version when this
	// is called). If the same Word was changed by hand, the hand edit wins.
	// "before" is how memory looked before: every Reader repaints the Words that changed, and
	// old Undo buttons for them turn grey. (null = nothing is on screen yet.)
	// Returns how many Words look different now.
	private mergeClicks(clicks: Change[], before: Vocabulary | null): number {
		const { vocabulary, handEditWon } = applyChanges(this.saved, clicks);
		this.vocabulary = vocabulary;
		if (handEditWon.length > 0) this.tell(TEXTS.handEditWon(this.file, handEditWon));
		if (before === null) return 0;
		const changed = changesBetween(before, vocabulary).map((change) => change.word);
		if (changed.length > 0) this.plugin.vocabularyChangedOnDisk(this.language, changed);
		return changed.length;
	}

	// --- The safety stop (spec §9.4) ---

	// Stop saving, keep everything (also in data.json), and ask what to do.
	// "realClicks" are your own unsaved clicks: "Use the file" keeps those.
	private async safetyStop(realClicks: Change[]): Promise<void> {
		this.clicksAtStop = realClicks;
		this.enterState("stopped", TEXTS.stoppedSaving(this.file, this.vaultPath));
		await this.keepWaitingClicks();
		if (this.asking) return; // the question is already on screen
		const goodWords = this.goodCount ?? 0;
		// "Keep Ob Reader's Words" only when Ob Reader has them (not when it started with the short file).
		const keepWords = dropsTooMany(goodWords, this.vocabulary.size) ? null : this.vocabulary.size;
		const question = { file: this.file, fileWords: this.saved.size, goodWords, keepWords };
		this.asking = true;
		this.plugin.app.workspace.onLayoutReady(() => {
			void askAboutDrop(this.plugin.app, question).then((choice) => {
				this.asking = false;
				return this.enqueue(() => this.answerDrop(choice));
			});
		});
	}

	private async answerDrop(choice: DropChoice): Promise<void> {
		// Already sorted out (you put a backup back while the question was open), or "later":
		// nothing to do. "Later" stays stopped; the message says what you can do.
		if (this.state !== "stopped" || choice === "later") return;
		if (choice === "use-file") {
			// Take the file as it is, with only your own clicks added.
			const before = this.vocabulary;
			this.vocabulary = this.saved.clone();
			this.mergeClicks(this.clicksAtStop ?? [], before);
			this.goodCount = this.saved.size;
		}
		// "keep-mine": memory stays as it is, and the next save writes it over the file.
		this.leaveState();
		this.saveSoon();
	}

	// --- States and their messages ---

	// A short message ("your words are saved", "read it again" …). It stays as long as the
	// "Message time" setting says, the same time as the messages with Undo (spec §7).
	// Warnings are different: they stay until the problem is gone (enterState, waitForExcel).
	private tell(message: string): void {
		new Notice(message, this.plugin.settings.undoSeconds * 1000); // in milliseconds
	}

	// A broken file, or the safety stop: Ob Reader doesn't touch the file now.
	// (A method, not a check written out, because the state can change while Ob Reader waits for the disk.)
	private notSaving(): boolean {
		return this.state === "broken" || this.state === "stopped";
	}

	private enterState(state: "broken" | "stopped", message: string): void {
		this.state = state;
		this.stopRetrying();
		this.toldAboutExcel = false;
		this.stateNotice?.hide();
		this.stateNotice = new Notice(message, 0); // 0 = it stays until you click it
	}

	private leaveState(): void {
		this.state = "ok";
		this.clicksAtStop = null;
		this.stateNotice?.hide();
		this.stateNotice = null;
	}

	// --- data.json: unsaved clicks, and the size of the last good version ---
	// Stage 11 step 3: each language reads and writes only its own part (records/vocabulary-data.ts);
	// the other languages' counts and clicks stay as they are.

	// The file can't be saved now: keep your unsaved clicks in data.json, so they survive
	// closing Obsidian.
	private async keepWaitingClicks(): Promise<void> {
		const clicks = changesBetween(this.saved, this.vocabulary);
		const settings = this.plugin.settings;
		const code = this.language.code;
		if (JSON.stringify(clicks) === JSON.stringify(waitingClicksOf(settings.waitingClicks, code))) return;
		settings.waitingClicks = withWaitingClicks(settings.waitingClicks, code, clicks);
		await this.plugin.saveSettings();
	}

	// The file now holds everything: no clicks are waiting, and this is the last good version.
	// (Clicks made during the save are saved by the next save.)
	private async rememberGoodVersion(): Promise<void> {
		this.goodCount = this.saved.size;
		const settings = this.plugin.settings;
		const code = this.language.code;
		const noneWaiting = waitingClicksOf(settings.waitingClicks, code).length === 0;
		if (goodCountOf(settings.vocabularyWords, code) === this.goodCount && noneWaiting) return;
		settings.vocabularyWords = withGoodCount(settings.vocabularyWords, code, this.goodCount);
		settings.waitingClicks = withWaitingClicks(settings.waitingClicks, code, []);
		await this.plugin.saveSettings();
	}

	// --- Helpers ---

	// The real place of the file on your computer: the vault folder + "_Ob Reader/Vocabularies/…".
	// null when Obsidian isn't the desktop app (Ob Reader is desktop only).
	private fullPath(): string | null {
		const base = this.vaultFolder();
		return base === null ? null : path.join(base, this.vaultPath);
	}

	// The vault's folder on your computer, or null when Obsidian isn't the desktop app.
	private vaultFolder(): string | null {
		const adapter = this.plugin.app.vault.adapter;
		return adapter instanceof FileSystemAdapter ? adapter.getBasePath() : null;
	}

	private async readDisk(): Promise<DiskRead> {
		const fullPath = this.fullPath();
		if (fullPath === null) return { kind: "missing" };
		try {
			const stat = await statOf(fullPath);
			if (stat === null) return { kind: "missing" };
			return { kind: "read", text: await fs.readFile(fullPath, "utf8"), stat };
		} catch (error) {
			return { kind: "error", error };
		}
	}
}

// The file's size and time, or null when there's no file.
async function statOf(fullPath: string): Promise<Stat | null> {
	try {
		const stat = await fs.stat(fullPath);
		return { size: stat.size, mtimeMs: stat.mtimeMs };
	} catch {
		return null;
	}
}

function sameStat(a: Stat | null, b: Stat | null): boolean {
	if (a === null || b === null) return a === b;
	return a.size === b.size && a.mtimeMs === b.mtimeMs;
}

// The errors Windows gives when another program (Excel) holds the file.
export function isLockError(error: unknown): boolean {
	const code = (error as { code?: unknown } | null)?.code;
	return code === "EBUSY" || code === "EPERM" || code === "EACCES";
}

// Your computer's date style: day first (25/11/2026) or month first (11/25/2026)?
// Only used for dates like 3/4/2026 when nothing else in the file settles it (dates.ts).
export function computerDateOrder(): DateOrder {
	const written = new Date(2026, 10, 25).toLocaleDateString();
	return written.indexOf("25") < written.indexOf("11") ? "dmy" : "mdy";
}
