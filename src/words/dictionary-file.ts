// The Dictionary file: dictionaries/dictionary-en-zh.tsv in the plugin folder (spec §13; stage 3.5
// spec §9.4: before 1.4.0 it was dictionary.tsv, next to main.js). Stage 11 step 2: one file per
// Dictionary pair; each function gets the pair's record (language-records.ts, DictionaryRecord).
//
// It isn't in your vault's notes, and Obsidian never shows it. scripts/make-dictionary.ts makes it;
// the Download button in Settings fetches it from Ob Reader's GitHub release (stage 3.5, spec §9).
// Next to it, dictionaries/ECDICT-LICENSE.txt keeps ECDICT's MIT notice (许可声明).

import { FileSystemAdapter, Notice, type Plugin, requestUrl } from "obsidian";
// Node's own tools for files and paths. Ob Reader is desktop only, so they are always there.
import { promises as fs } from "fs";
import * as path from "path";
import { Dictionary } from "./dictionary";
import { TEXTS } from "../texts";
import type { DictionaryRecord } from "../language-records";
import {
	DOWNLOAD_ENDING,
	type DownloadFailure,
	downloadUrl,
	failureOf,
	inDictionaryFolder,
	oldPlacesOf,
	shouldMove,
} from "./dictionary-download";

// The plugin folder's real place on your computer: the vault folder + ".obsidian/plugins/ob-reader".
// null = not a vault on a disk (never on desktop).
function pluginFolder(plugin: Plugin): string | null {
	const adapter = plugin.app.vault.adapter;
	if (!(adapter instanceof FileSystemAdapter) || !plugin.manifest.dir) return null;
	return path.join(adapter.getBasePath(), plugin.manifest.dir);
}

async function exists(file: string): Promise<boolean> {
	try {
		await fs.access(file);
		return true;
	} catch {
		return false;
	}
}

// Stage 11 step 4 (spec §3.3): is a pair's file in dictionaries/? Only looked at, not read, so
// Settings can say "✓ Downloaded" for a Dictionary that's read only when it's first needed.
export async function dictionaryFileExists(plugin: Plugin, record: DictionaryRecord): Promise<boolean> {
	const folder = pluginFolder(plugin);
	return folder !== null && (await exists(path.join(folder, inDictionaryFolder(record.file))));
}

// Stage 11.5 step 6: how big a pair's file is, in bytes (null = no file), for Settings → Dictionary.
// Only looked at, not read.
export async function dictionaryFileBytes(plugin: Plugin, record: DictionaryRecord): Promise<number | null> {
	const folder = pluginFolder(plugin);
	if (folder === null) return null;
	try {
		return (await fs.stat(path.join(folder, inDictionaryFolder(record.file)))).size;
	} catch {
		return null;
	}
}

// Read a pair's Dictionary from the plugin folder. If it's missing or can't be read,
// say so in a message, and give back an empty Dictionary: the Reader still works,
// and every card says "Not in the Dictionary".
export async function loadDictionary(plugin: Plugin, record: DictionaryRecord): Promise<Dictionary> {
	const folder = pluginFolder(plugin);
	if (!folder) return new Dictionary();
	// Its place in the plugin folder: "dictionaries/dictionary-en-zh.tsv".
	const place = inDictionaryFolder(record.file);
	const fullPath = path.join(folder, place);
	try {
		// Stage 3.5 (spec §9.4, the folder since step 7): the Dictionary next to main.js (old name or
		// new) and its license move into dictionaries/, once, by themselves (English → Chinese only).
		await fs.mkdir(path.dirname(fullPath), { recursive: true });
		for (const { from, to } of oldPlacesOf(record)) {
			const oldPath = path.join(folder, from);
			const newPath = path.join(folder, to);
			if (shouldMove(await exists(newPath), await exists(oldPath))) await fs.rename(oldPath, newPath);
		}
		// readFile waits for the disk without stopping Obsidian; building the map takes a moment after.
		return new Dictionary(await fs.readFile(fullPath, "utf8"));
	} catch (error) {
		console.error(error);
		new Notice(TEXTS.dictionaryMissing(place), 0); // 0 = the message stays until you click it
		return new Dictionary();
	}
}

// What the Download button gets back: the new Dictionary, or why it failed.
export type DownloadResult = { dictionary: Dictionary } | { failure: DownloadFailure };

// The Download button (stage 3.5, spec §9.2, §9.3): fetch a pair's Dictionary and its license from the
// release of your version, check it has words, then write it safely: first as
// "dictionaries/dictionary-en-zh.tsv.download", then swapped in for the old file. A failed download leaves the
// old file as it was, and no half file. The Dictionary comes back ready to use (no restart).
export async function downloadDictionary(plugin: Plugin, record: DictionaryRecord): Promise<DownloadResult> {
	const folder = pluginFolder(plugin);
	if (!folder) return { failure: { kind: "not-saved" } };
	const version = plugin.manifest.version;

	// 1. Download both, held in memory (about 25 MB). requestUrl follows GitHub's jump (跳转) to its
	//    file server; throw: false gives back the status (404…) instead of stopping.
	let dictionary: Dictionary;
	let license: ArrayBuffer;
	let dictionaryBytes: ArrayBuffer;
	try {
		const licenseAnswer = await requestUrl({ url: downloadUrl(version, record.licenseFile), throw: false });
		const licenseFailure = failureOf(licenseAnswer.status, 1);
		if (licenseFailure) return { failure: licenseFailure };
		const answer = await requestUrl({ url: downloadUrl(version, record.file), throw: false });
		// 2. The check (spec §9.5): GitHub said 200, and the file can be read and has words.
		const statusFailure = failureOf(answer.status, 1);
		if (statusFailure) return { failure: statusFailure };
		dictionary = new Dictionary(answer.text);
		const wordsFailure = failureOf(answer.status, dictionary.size);
		if (wordsFailure) return { failure: wordsFailure };
		license = licenseAnswer.arrayBuffer;
		dictionaryBytes = answer.arrayBuffer;
	} catch (error) {
		console.error(error); // the real reason (such as net::ERR_INTERNET_DISCONNECTED) for the console
		return { failure: { kind: "connection" } };
	}

	// 3. Write it safely: the whole file under the .download name, then swap it in.
	const target = path.join(folder, inDictionaryFolder(record.file));
	const temporary = target + DOWNLOAD_ENDING;
	try {
		await fs.mkdir(path.dirname(target), { recursive: true });
		await fs.writeFile(temporary, new Uint8Array(dictionaryBytes));
		await fs.rename(temporary, target); // replaces the old file in one move
		await fs.writeFile(path.join(folder, inDictionaryFolder(record.licenseFile)), new Uint8Array(license));
	} catch (error) {
		console.error(error);
		await fs.rm(temporary, { force: true }).catch(() => undefined);
		return { failure: { kind: "not-saved" } };
	}
	return { dictionary };
}
