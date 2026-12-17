// Automatic tests for vocabulary-place.ts: where each language's Vocabulary file lives, and the
// one-time move into _Ob Reader/Vocabularies/ (stage 11 step 3a). Run with: npm test
//
// The last tests move real files, but only in a new, empty folder in the computer's temp folder
// (made up for each test, deleted after it): never in a vault.

import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "fs";
import * as os from "os";
import * as path from "path";
import {
	VOCABULARIES_FOLDER,
	VOCABULARY_BACKUP_FOLDER,
	VOCABULARY_FOLDER,
	moveVocabularyFile,
	oldVocabularyPlace,
	placeToUse,
	vocabularyMoveOf,
	vocabularyPlace,
} from "../src/words/vocabulary-place.ts";
import { ENGLISH } from "../src/language-records.ts";
import { EN } from "../src/texts/en.ts";
import { ZH } from "../src/texts/zh.ts";

const FILE = "English Vocabulary.csv";

test("the places: the new folder, the old place, and the backups (which stay where they were)", () => {
	assert.equal(VOCABULARY_FOLDER, "_Ob Reader");
	assert.equal(VOCABULARIES_FOLDER, "_Ob Reader/Vocabularies");
	assert.equal(vocabularyPlace(FILE), "_Ob Reader/Vocabularies/English Vocabulary.csv");
	assert.equal(vocabularyPlace("German Vocabulary.csv"), "_Ob Reader/Vocabularies/German Vocabulary.csv");
	assert.equal(oldVocabularyPlace(FILE), "_Ob Reader/English Vocabulary.csv");
	assert.equal(vocabularyPlace(ENGLISH.vocabularyFile), "_Ob Reader/Vocabularies/English Vocabulary.csv");
	// The human's choice (2026-12-17): the daily backups stay in _Ob Reader/Backups/, with the others.
	assert.equal(VOCABULARY_BACKUP_FOLDER, "_Ob Reader/Backups");
});

test("what to do: only the old file → move; only the new one or none → nothing; both → tell", () => {
	assert.equal(vocabularyMoveOf(true, false), "move"); // NowWeOn at 1.10.0's first start
	assert.equal(vocabularyMoveOf(false, true), "nothing"); // already moved
	assert.equal(vocabularyMoveOf(false, false), "nothing"); // no Words yet (German before its first save)
	assert.equal(vocabularyMoveOf(true, true), "both"); // a copy put back by hand: nothing moves
});

test("which place is used: the new one, except when the move didn't happen (Excel)", () => {
	assert.equal(placeToUse(FILE, "move", true), "_Ob Reader/Vocabularies/English Vocabulary.csv");
	assert.equal(placeToUse(FILE, "move", false), "_Ob Reader/English Vocabulary.csv"); // this time only
	assert.equal(placeToUse(FILE, "nothing", false), "_Ob Reader/Vocabularies/English Vocabulary.csv");
	assert.equal(placeToUse(FILE, "both", false), "_Ob Reader/Vocabularies/English Vocabulary.csv");
});

// --- The real move, in a made-up folder ---

const OLD_TEXT = "\uFEFFWord,Status\nrun,Known\n";
const NEW_TEXT = "\uFEFFWord,Status\nwalk,Learning 1\n";

async function madeUpVault(): Promise<string> {
	return fs.mkdtemp(path.join(os.tmpdir(), "ob-reader-test-"));
}

async function put(base: string, place: string, text: string): Promise<void> {
	const full = path.join(base, place);
	await fs.mkdir(path.dirname(full), { recursive: true });
	await fs.writeFile(full, text, "utf8");
}

async function textOf(base: string, place: string): Promise<string | null> {
	try {
		return await fs.readFile(path.join(base, place), "utf8");
	} catch {
		return null;
	}
}

test("moving for real: only the old file → it moves, the same bytes, nothing left behind", async () => {
	const base = await madeUpVault();
	try {
		await put(base, oldVocabularyPlace(FILE), OLD_TEXT);
		const result = await moveVocabularyFile(base, FILE);
		assert.deepEqual(result, { move: "move", place: vocabularyPlace(FILE), error: null });
		assert.equal(await textOf(base, vocabularyPlace(FILE)), OLD_TEXT);
		assert.equal(await textOf(base, oldVocabularyPlace(FILE)), null);
		// The next start: nothing to do.
		assert.deepEqual(await moveVocabularyFile(base, FILE), { move: "nothing", place: vocabularyPlace(FILE), error: null });
	} finally {
		await fs.rm(base, { recursive: true, force: true });
	}
});

test("moving for real: only the new file → nothing changes", async () => {
	const base = await madeUpVault();
	try {
		await put(base, vocabularyPlace(FILE), NEW_TEXT);
		assert.deepEqual(await moveVocabularyFile(base, FILE), { move: "nothing", place: vocabularyPlace(FILE), error: null });
		assert.equal(await textOf(base, vocabularyPlace(FILE)), NEW_TEXT);
	} finally {
		await fs.rm(base, { recursive: true, force: true });
	}
});

test("moving for real: both files → nothing moves, both stay as they were, the new one is used", async () => {
	const base = await madeUpVault();
	try {
		await put(base, oldVocabularyPlace(FILE), OLD_TEXT);
		await put(base, vocabularyPlace(FILE), NEW_TEXT);
		assert.deepEqual(await moveVocabularyFile(base, FILE), { move: "both", place: vocabularyPlace(FILE), error: null });
		assert.equal(await textOf(base, oldVocabularyPlace(FILE)), OLD_TEXT);
		assert.equal(await textOf(base, vocabularyPlace(FILE)), NEW_TEXT);
	} finally {
		await fs.rm(base, { recursive: true, force: true });
	}
});

test("moving for real: no file → nothing, and no empty folder is made", async () => {
	const base = await madeUpVault();
	try {
		assert.deepEqual(await moveVocabularyFile(base, FILE), { move: "nothing", place: vocabularyPlace(FILE), error: null });
		await assert.rejects(fs.stat(path.join(base, VOCABULARIES_FOLDER)));
	} finally {
		await fs.rm(base, { recursive: true, force: true });
	}
});

test("Excel holds the old file → it stays, the old place is used this time, and the next start tries again", async () => {
	const base = await madeUpVault();
	try {
		await put(base, oldVocabularyPlace(FILE), OLD_TEXT);
		// What Windows says when Excel has the file open.
		const busy = Object.assign(new Error("EBUSY: resource busy or locked"), { code: "EBUSY" });
		const result = await moveVocabularyFile(base, FILE, () => Promise.reject(busy));
		assert.deepEqual(result, { move: "move", place: oldVocabularyPlace(FILE), error: busy });
		assert.equal(await textOf(base, oldVocabularyPlace(FILE)), OLD_TEXT);
		assert.equal(await textOf(base, vocabularyPlace(FILE)), null);
		// Excel let go: the next start moves it.
		assert.deepEqual(await moveVocabularyFile(base, FILE), { move: "move", place: vocabularyPlace(FILE), error: null });
		assert.equal(await textOf(base, vocabularyPlace(FILE)), OLD_TEXT);
	} finally {
		await fs.rm(base, { recursive: true, force: true });
	}
});

// --- The messages ---

test("the 'both places' message names the file and both folders (both text sets)", () => {
	assert.equal(
		EN.vocabularyInTwoPlaces(FILE, VOCABULARY_FOLDER, VOCABULARIES_FOLDER),
		"There are two copies of English Vocabulary.csv: one in _Ob Reader and one in _Ob Reader/Vocabularies. Ob Reader uses the one in _Ob Reader/Vocabularies and didn't touch the other. When you're sure you don't need the one in _Ob Reader, delete it.",
	);
	assert.equal(
		ZH.vocabularyInTwoPlaces(FILE, VOCABULARY_FOLDER, VOCABULARIES_FOLDER),
		"存在两份 English Vocabulary.csv：一份在 _Ob Reader 中，一份在 _Ob Reader/Vocabularies 中。Ob Reader 使用 _Ob Reader/Vocabularies 中的那份，未改动另一份。确认不再需要 _Ob Reader 中的那份后，可将其删除。",
	);
});

test("the safety stop's message names where the file is now (both text sets)", () => {
	const place = vocabularyPlace(FILE);
	assert.equal(
		EN.stoppedSaving(FILE, place),
		"Ob Reader stopped saving English Vocabulary.csv, because a lot of words are missing from it. Your clicks are kept. To put a backup back: close Obsidian, copy a file from _Ob Reader/Backups over _Ob Reader/Vocabularies/English Vocabulary.csv, then start Obsidian again.",
	);
	assert.equal(
		ZH.stoppedSaving(FILE, place),
		"Ob Reader 已停止保存 English Vocabulary.csv，因为里面少了很多词。你的点击会保留。使用备份：关闭 Obsidian，从 _Ob Reader/Backups 复制一个文件覆盖 _Ob Reader/Vocabularies/English Vocabulary.csv，然后重新打开 Obsidian。",
	);
});
