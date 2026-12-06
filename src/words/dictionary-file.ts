// The Dictionary file: dictionary.tsv, next to main.js in the plugin folder (spec §13).
//
// It ships with the plugin (随插件附带), like main.js and styles.css. It isn't in your
// vault's notes, and Obsidian never shows it. scripts/make-dictionary.ts makes it.
// Next to it, ECDICT-LICENSE.txt keeps ECDICT's MIT notice (许可声明).

import { FileSystemAdapter, Notice, type Plugin } from "obsidian";
// Node's own tools for files and paths. Ob Reader is desktop only, so they are always there.
import { promises as fs } from "fs";
import * as path from "path";
import { Dictionary } from "./dictionary";
import { TEXTS } from "../texts";
import { READER_LANGUAGE_RECORD } from "../language-records";

export const DICTIONARY_FILE = READER_LANGUAGE_RECORD.dictionaryFile;

// Read the Dictionary from the plugin folder. If it's missing or can't be read,
// say so in a message, and give back an empty Dictionary: the Reader still works,
// and every card says "Not in the Dictionary".
export async function loadDictionary(plugin: Plugin): Promise<Dictionary> {
	const adapter = plugin.app.vault.adapter;
	if (!(adapter instanceof FileSystemAdapter) || !plugin.manifest.dir) return new Dictionary();
	// The real place on your computer: the vault folder + ".obsidian/plugins/ob-reader/dictionary.tsv".
	const fullPath = path.join(adapter.getBasePath(), plugin.manifest.dir, DICTIONARY_FILE);
	try {
		// readFile waits for the disk without stopping Obsidian; building the map takes a moment after.
		return new Dictionary(await fs.readFile(fullPath, "utf8"));
	} catch (error) {
		console.error(error);
		new Notice(TEXTS.dictionaryMissing, 0); // 0 = the message stays until you click it
		return new Dictionary();
	}
}
