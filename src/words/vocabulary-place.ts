// Where each language's Vocabulary file lives (stage 11 step 3a, the human's wish, 2026-12-17):
//   _Ob Reader/Vocabularies/English Vocabulary.csv
//   _Ob Reader/Vocabularies/German Vocabulary.csv   (stage 11 step 4)
// one folder for them all, so _Ob Reader/ doesn't fill up with "… Vocabulary.csv" files.
// Before 1.10.0 English's file was in _Ob Reader/ itself. When Obsidian starts, it moves into the
// folder once, by itself, like the Dictionary's move into dictionaries/ (stage 3.5 step 7):
// - only the old file → move it;
// - only the new file, or no file → nothing (already moved, or no Words yet);
// - both → nothing moves: the new one is used, and a message names both (a copy put back by hand?);
// - Excel holds the old file (Windows won't move a file Excel has open) → it stays, the old place is
//   used this time, and the next start tries again. Quietly: the human's choice.
// The daily backups stay in _Ob Reader/Backups/, with the Reading log's and Files.json's (the human's
// choice): one place to look for every backup.
//
// No Obsidian here, so the tests can check it (tests/vocabulary-place.test.ts); only Node's own file
// tools. vocabulary-file.ts calls moveVocabularyFile in load(), before the file is read.

import { promises as fs } from "fs";
import * as path from "path";
import { BACKUP_FOLDER_NAME } from "../records/backups.ts";

// Ob Reader's own folder in your vault (fixed in v1, spec §9.1). The "_" sorts it to the top of your
// file list. (Its name stays VOCABULARY_FOLDER: main.ts and the Anki export use it for the whole folder.)
export const VOCABULARY_FOLDER = "_Ob Reader";
// The Vocabularies' folder, inside it.
export const VOCABULARIES_FOLDER = `${VOCABULARY_FOLDER}/Vocabularies`;
// Where the Vocabularies' daily backups go: the same place as before step 3a.
export const VOCABULARY_BACKUP_FOLDER = `${VOCABULARY_FOLDER}/${BACKUP_FOLDER_NAME}`;

// A Vocabulary's place in the vault: "_Ob Reader/Vocabularies/English Vocabulary.csv".
// (Always with "/": it's only joined into a real path on your computer by path.join.)
export function vocabularyPlace(file: string): string {
	return `${VOCABULARIES_FOLDER}/${file}`;
}

// Its place before 1.10.0: "_Ob Reader/English Vocabulary.csv".
export function oldVocabularyPlace(file: string): string {
	return `${VOCABULARY_FOLDER}/${file}`;
}

// What the move does, from which places have the file.
export type VocabularyMove = "move" | "nothing" | "both";

export function vocabularyMoveOf(hasOldPlace: boolean, hasNewPlace: boolean): VocabularyMove {
	if (hasOldPlace && hasNewPlace) return "both";
	return hasOldPlace ? "move" : "nothing";
}

// The place to read and save this time. "moved": the move worked (false when Excel held the file).
export function placeToUse(file: string, move: VocabularyMove, moved: boolean): string {
	return move === "move" && !moved ? oldVocabularyPlace(file) : vocabularyPlace(file);
}

// What moveVocabularyFile did: the case, the place to use, and why a move failed (null = it didn't).
export interface VocabularyMoveResult {
	move: VocabularyMove;
	place: string;
	error: unknown;
}

// The move itself, in the vault folder "base" (the real folder on your computer). "rename" is Node's
// own, except in the tests, which pretend Excel holds the file. It never throws: a failed move leaves
// the old file where it was, whole (a rename moves a file in one go, or not at all).
export async function moveVocabularyFile(
	base: string,
	file: string,
	rename: (from: string, to: string) => Promise<void> = fs.rename,
): Promise<VocabularyMoveResult> {
	const oldPath = path.join(base, oldVocabularyPlace(file));
	const newPath = path.join(base, vocabularyPlace(file));
	const move = vocabularyMoveOf(await exists(oldPath), await exists(newPath));
	if (move !== "move") return { move, place: placeToUse(file, move, false), error: null };
	try {
		await fs.mkdir(path.dirname(newPath), { recursive: true });
		await rename(oldPath, newPath);
		return { move, place: placeToUse(file, move, true), error: null };
	} catch (error) {
		return { move, place: placeToUse(file, move, false), error };
	}
}

async function exists(fullPath: string): Promise<boolean> {
	try {
		await fs.stat(fullPath);
		return true;
	} catch {
		return false;
	}
}
