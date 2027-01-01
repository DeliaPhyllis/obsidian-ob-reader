// Moving a file to the trash: a book's copy (the Shelf's "Remove"), and an Excerpt note (the small box
// of a Painted highlight, stage 4.9).

import { type App, Notice, type TFile } from "obsidian";
import { TEXTS } from "./texts";

// Your trash setting in Obsidian decides where it goes (the computer's trash or the vault's .trash).
export async function moveToTrash(app: App, file: TFile): Promise<void> {
	try {
		await app.fileManager.trashFile(file);
	} catch (error) {
		new Notice(TEXTS.couldntTrash(file.name, error instanceof Error ? error.message : String(error)));
		console.error(error);
	}
}
