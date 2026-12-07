// The Dictionary file: dictionaries/dictionary-en-zh.tsv in the plugin folder (spec §13; stage 3.5
// spec §9.4: before 1.4.0 it was dictionary.tsv, next to main.js).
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
import { READER_LANGUAGE_RECORD } from "../language-records";
import {
	DOWNLOAD_ENDING,
	type DownloadFailure,
	LICENSE_FILE,
	downloadUrl,
	failureOf,
	inDictionaryFolder,
	oldPlaces,
	shouldMove,
} from "./dictionary-download";

export const DICTIONARY_FILE = READER_LANGUAGE_RECORD.dictionaryFile;
// Its place in the plugin folder: "dictionaries/dictionary-en-zh.tsv".
const DICTIONARY_PLACE = inDictionaryFolder(DICTIONARY_FILE);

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

// Read the Dictionary from the plugin folder. If it's missing or can't be read,
// say so in a message, and give back an empty Dictionary: the Reader still works,
// and every card says "Not in the Dictionary".
export async function loadDictionary(plugin: Plugin): Promise<Dictionary> {
	const folder = pluginFolder(plugin);
	if (!folder) return new Dictionary();
	const fullPath = path.join(folder, DICTIONARY_PLACE);
	try {
		// Stage 3.5 (spec §9.4, the folder since step 7): the Dictionary next to main.js (old name or
		// new) and its license move into dictionaries/, once, by themselves.
		await fs.mkdir(path.dirname(fullPath), { recursive: true });
		for (const { from, to } of oldPlaces(DICTIONARY_FILE)) {
			const oldPath = path.join(folder, from);
			const newPath = path.join(folder, to);
			if (shouldMove(await exists(newPath), await exists(oldPath))) await fs.rename(oldPath, newPath);
		}
		// readFile waits for the disk without stopping Obsidian; building the map takes a moment after.
		return new Dictionary(await fs.readFile(fullPath, "utf8"));
	} catch (error) {
		console.error(error);
		new Notice(TEXTS.dictionaryMissing(DICTIONARY_PLACE), 0); // 0 = the message stays until you click it
		return new Dictionary();
	}
}

// What the Download button gets back: the new Dictionary, or why it failed.
export type DownloadResult = { dictionary: Dictionary } | { failure: DownloadFailure };

// The Download button (stage 3.5, spec §9.2, §9.3): fetch the Dictionary and its license from the
// release of your version, check it has words, then write it safely: first as
// "dictionaries/dictionary-en-zh.tsv.download", then swapped in for the old file. A failed download leaves the
// old file as it was, and no half file. The Dictionary comes back ready to use (no restart).
export async function downloadDictionary(plugin: Plugin): Promise<DownloadResult> {
	const folder = pluginFolder(plugin);
	if (!folder) return { failure: { kind: "not-saved" } };
	const version = plugin.manifest.version;

	// 1. Download both, held in memory (about 25 MB). requestUrl follows GitHub's jump (跳转) to its
	//    file server; throw: false gives back the status (404…) instead of stopping.
	let dictionary: Dictionary;
	let license: ArrayBuffer;
	let dictionaryBytes: ArrayBuffer;
	try {
		const licenseAnswer = await requestUrl({ url: downloadUrl(version, LICENSE_FILE), throw: false });
		const licenseFailure = failureOf(licenseAnswer.status, 1);
		if (licenseFailure) return { failure: licenseFailure };
		const answer = await requestUrl({ url: downloadUrl(version, DICTIONARY_FILE), throw: false });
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
	const target = path.join(folder, DICTIONARY_PLACE);
	const temporary = target + DOWNLOAD_ENDING;
	try {
		await fs.mkdir(path.dirname(target), { recursive: true });
		await fs.writeFile(temporary, new Uint8Array(dictionaryBytes));
		await fs.rename(temporary, target); // replaces the old file in one move
		await fs.writeFile(path.join(folder, inDictionaryFolder(LICENSE_FILE)), new Uint8Array(license));
	} catch (error) {
		console.error(error);
		await fs.rm(temporary, { force: true }).catch(() => undefined);
		return { failure: { kind: "not-saved" } };
	}
	return { dictionary };
}
