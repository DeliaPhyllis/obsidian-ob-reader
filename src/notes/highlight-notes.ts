// The small box's notes (stage 4.9 spec §8, §9): reading them for the box, and what its buttons do to
// them. These are the only places where Ob Reader changes or deletes a note you have (with ↻ in
// Book details), and only on your click: a dot writes the one line HighlightColor; 🗑 moves the note to
// the trash after a question.

import { type App, MarkdownView, Notice, type TFile, type WorkspaceLeaf } from "obsidian";
import { shelfTime } from "../shelf/shelf";
import { TEXTS } from "../texts";
import { moveToTrash } from "../trash";
import { colorOnItsWay, colorOfNote } from "./book-notes";
import { type BoxNote, type BoxSpot, HighlightBox } from "./highlight-box";
import { type HighlightColor, thoughtOf } from "./highlight-colors";

// The box for these notes, over a tab ("host", "areaEl": see highlight-box.ts). "leaf": the book's tab,
// ⤢ opens the note on its right. "repaint": the book shows its highlights again, now (a color changed).
// "wanted": asked after the notes were read; false: something else happened meanwhile, no box.
// null: no box.
export async function openHighlightBox(
	app: App,
	tab: { host: HTMLElement; areaEl: HTMLElement; leaf: WorkspaceLeaf },
	spot: BoxSpot,
	paths: readonly string[],
	on: { repaint(): void; closed(): void; wanted(): boolean },
): Promise<HighlightBox | null> {
	const notes: BoxNote[] = [];
	for (const path of paths) {
		const file = app.vault.getFileByPath(path);
		if (file) notes.push(await readNote(app, file));
	}
	if (notes.length === 0 || !on.wanted()) return null;
	const withFile = (note: BoxNote, action: (file: TFile) => Promise<unknown>) => {
		const file = app.vault.getFileByPath(note.path);
		if (file) void action(file);
	};
	return new HighlightBox(tab.host, tab.areaEl, spot, notes, {
		pickColor: (note, color) => withFile(note, (file) => saveColor(app, file, color, () => on.repaint())),
		open: (note) => withFile(note, (file) => openBeside(app, file, tab.leaf)),
		// The color goes, and the note leaves the box, when Obsidian says the note is deleted.
		remove: (note) => withFile(note, (file) => moveToTrash(app, file)),
		closed: () => on.closed(),
	});
}

async function readNote(app: App, file: TFile): Promise<BoxNote> {
	const created: unknown = app.metadataCache.getFileCache(file)?.frontmatter?.DateCreated;
	const date = typeof created === "string" && created.trim() !== "" ? created.trim() : shelfTime(new Date(file.stat.ctime));
	return {
		path: file.path,
		thought: thoughtOf(await app.vault.cachedRead(file)),
		date: date.replace("T", " "),
		color: colorOfNote(app, file),
	};
}

// A dot: the page shows the color at once, then the note gets its line, with Obsidian's own way of
// changing properties (processFrontMatter, official). When that fails, the old color is back.
async function saveColor(app: App, note: TFile, color: HighlightColor, repaint: () => void): Promise<void> {
	const arrived = colorOnItsWay(note.path, color);
	repaint();
	try {
		await app.fileManager.processFrontMatter(note, (properties: Record<string, unknown>) => {
			properties.HighlightColor = color;
		});
		// Obsidian's list knows the new color a moment after the file is written.
		window.setTimeout(() => {
			if (arrived()) repaint();
		}, 1000);
	} catch (error) {
		console.error(error);
		new Notice(TEXTS.highlightColorFailed(note.basename, error instanceof Error ? error.message : String(error)));
		if (arrived()) repaint();
	}
}

// The split ⤢ opened last: the next note opens there again.
let noteLeaf: WorkspaceLeaf | null = null;

// ⤢: the note on the right of the book. It's open already: its tab comes to the front.
async function openBeside(app: App, note: TFile, bookLeaf: WorkspaceLeaf): Promise<void> {
	const { workspace } = app;
	const open = workspace.getLeavesOfType("markdown").find((leaf) => leaf.getViewState().state?.file === note.path);
	if (open) {
		await workspace.revealLeaf(open);
		workspace.setActiveLeaf(open, { focus: true });
		return;
	}
	// The last split, when it's still there, in the same window, and shows a note (not a book you put there).
	let again: WorkspaceLeaf | null = null;
	workspace.iterateAllLeaves((leaf) => {
		if (leaf !== noteLeaf || leaf === bookLeaf || leaf.getContainer() !== bookLeaf.getContainer()) return;
		if (leaf.view instanceof MarkdownView && !leaf.getViewState().pinned) again = leaf;
	});
	noteLeaf = again ?? workspace.createLeafBySplit(bookLeaf, "vertical");
	await noteLeaf.openFile(note, { active: true });
}
