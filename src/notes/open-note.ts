// Opening a note from Ob Reader: one rule everywhere (the human's, 2027-01-01): in a new split on the
// right, and everything that was open stays as it is. Is the note open already: its tab comes to the
// front. Used by ⤢ in the floating box and in the small box, the message "Excerpt note made: …", and
// the notes in Book details.

import type { App, OpenViewState, TFile, WorkspaceLeaf } from "obsidian";

// "beside": the tab it opens on the right of; none given: the tab in front.
export async function openNote(app: App, note: TFile, beside?: WorkspaceLeaf, how: OpenViewState = {}): Promise<WorkspaceLeaf> {
	const { workspace } = app;
	const open = workspace.getLeavesOfType("markdown").find((leaf) => leaf.getViewState().state?.file === note.path);
	if (open) {
		await workspace.revealLeaf(open);
		workspace.setActiveLeaf(open, { focus: true });
		return open;
	}
	const leaf = beside ? workspace.createLeafBySplit(beside, "vertical") : workspace.getLeaf("split", "vertical");
	await leaf.openFile(note, { ...how, active: true });
	return leaf;
}
