// The Vocabulary file: _Ob Reader/English Vocabulary.csv in your vault (spec §9.1).
//
// How it works:
// - When Obsidian starts, the file is read once into memory (内存).
// - Each Status click changes the Vocabulary in memory at once (so the colors change at once),
//   then the file is saved a moment later (a "debounce" 防抖: five quick clicks = one save).
// - A safe save (原子写入, atomic write): the new Vocabulary is written to a second file first,
//   "English Vocabulary.csv.tmp", and only then swapped in for the old one. If Obsidian crashes
//   in the middle, you have the old file or the new one, never half a file.

import { App, FileSystemAdapter, Notice, debounce } from "obsidian";
// Node's own tools for files and paths. Ob Reader is desktop only, so they are always there.
import { promises as fs } from "fs";
import * as path from "path";
import { BOM } from "./csv";
import type { Status } from "./statuses";
import { type BeforePicture, type SavedSentence, Vocabulary, todayString } from "./vocabulary";
import { TEXTS } from "./texts";

// Where the file is (fixed in v1, spec §9.1). The "_" sorts the folder to the top of your file list.
export const VOCABULARY_FOLDER = "_Ob Reader";
export const VOCABULARY_PATH = `${VOCABULARY_FOLDER}/English Vocabulary.csv`;

// How long to wait after the last click before saving, in milliseconds (1000 = 1 second).
const SAVE_DELAY_MS = 500;

export class VocabularyFile {
	private app: App;
	// The Vocabulary in memory. Empty until load() has read the file.
	vocabulary = new Vocabulary();
	// false = the file has rows Ob Reader can't read, so saving would lose them. Then it doesn't save.
	private canSave = true;
	// The save that is running now (if any). The next save waits for it, so two never overlap.
	private saving: Promise<void> = Promise.resolve();
	// "Save soon": called after every change, but only runs SAVE_DELAY_MS after the last call.
	private saveSoon = debounce(() => void this.saveNow(), SAVE_DELAY_MS, true);

	constructor(app: App) {
		this.app = app;
	}

	// Read the file into memory. No file yet = no Words yet (it's made at the first save).
	async load(): Promise<void> {
		const adapter = this.app.vault.adapter;
		try {
			if (!(await adapter.exists(VOCABULARY_PATH))) return;
			const { vocabulary, problems } = Vocabulary.fromCsv(await adapter.read(VOCABULARY_PATH));
			this.vocabulary = vocabulary;
			const firstProblem = problems[0];
			if (firstProblem) this.stopSaving(TEXTS.vocabularyProblem(firstProblem));
		} catch (error) {
			console.error(error);
			this.stopSaving(TEXTS.vocabularyUnreadable);
		}
	}

	statusOf(word: string): Status {
		return this.vocabulary.statusOf(word);
	}

	// Change a Word's Status in memory now, and save the file a moment later.
	// Returns true if anything changed.
	setStatus(word: string, status: Status): boolean {
		const changed = this.vocabulary.setStatus(word, status, todayString());
		if (changed) this.saveSoon();
		return changed;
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
	takePicture(words: Iterable<string>): BeforePicture {
		return this.vocabulary.takePicture(words);
	}

	// Undo (step 8): put the Words back as the picture shows them, and save a moment later.
	putBack(picture: BeforePicture): void {
		this.vocabulary.putBack(picture);
		this.saveSoon();
	}

	// Save now if a save is waiting (when the plugin stops, so the last click isn't lost).
	flush(): void {
		this.saveSoon.run();
	}

	// Save the file now, after any save that's still running.
	private saveNow(): Promise<void> {
		this.saving = this.saving.then(() => this.write());
		return this.saving;
	}

	// The safe save. Writes the whole Vocabulary as it is in memory right now.
	private async write(): Promise<void> {
		if (!this.canSave) return;
		const adapter = this.app.vault.adapter;
		if (!(adapter instanceof FileSystemAdapter)) return; // only on the desktop app
		try {
			if (!(await adapter.exists(VOCABULARY_FOLDER))) await adapter.mkdir(VOCABULARY_FOLDER);
			// The real place of the file on your computer: the vault folder + "_Ob Reader/…".
			const fullPath = path.join(adapter.getBasePath(), VOCABULARY_PATH);
			const tempPath = fullPath + ".tmp";
			// 1. Write the new copy (with the BOM first, so Excel shows Chinese correctly).
			await fs.writeFile(tempPath, BOM + this.vocabulary.toCsv(), "utf8");
			// 2. Swap it in. "rename" replaces the old file in one go.
			await fs.rename(tempPath, fullPath);
		} catch (error) {
			// The old file is still there and whole. Your clicks stay in memory, and the
			// next click tries to save them all again. (Excel's lock gets its own message in step 13.)
			console.error(error);
			new Notice(TEXTS.vocabularyNotSaved);
		}
	}

	// Something is wrong with the file: keep the Words in memory, but never write over the file.
	private stopSaving(message: string): void {
		this.canSave = false;
		new Notice(message, 0); // 0 = the message stays until you click it
	}
}
