// The rules for a Word's list of Sentences (句子列表, step 12, spec §5.4).
//
// - A Word keeps up to 5 Sentences, oldest first. Each remembers the Text it came from.
// - The same sentence is never saved twice for one Word, even from another Text.
// - Nothing is ever replaced by itself: at 5, you delete one first.
// - Deleting one moves the ones after it up, so there are no gaps (spec §9.2).
// - When a Text (or a folder it's in) is renamed or moved, the Text next to its Sentences follows.
//
// Every function here gives back a NEW list and never changes the one it's given.
// Like the tokenizer, this file knows nothing about Obsidian (tests/sentence-list.test.ts).

import { BOOK_ENDINGS } from "../books/book-types.ts";

// A Word keeps up to 5 Sentences (spec §5.4).
export const MAX_SENTENCES = 5;

// A Sentence saved with a Word, and the Text it came from, as a path in your vault.
export interface SavedSentence {
	sentence: string; // "They run a small shop in the town."
	text: string; // "Sample Texts/BBC shops.md"
}

// What the card shows under the saved Sentences, for the sentence you're reading now:
// - "can-add": "+ Add this sentence"
// - "saved":   nothing (it's already in the list)
// - "full":    the grey "5 sentences saved. Delete one to add this one."
// - "none":    nothing (there is no sentence to add, such as an empty one)
export type AddState = "can-add" | "saved" | "full" | "none";

// Are these two the same sentence? Runs of spaces and the quote style (’ or ') don't matter,
// capitals do. ("They run." and "They  run." are the same; "they run." is not.)
export function sameSentence(a: string, b: string): boolean {
	return comparable(a) === comparable(b);
}

function comparable(sentence: string): string {
	return sentence
		.replace(/[‘’]/g, "'")
		.replace(/[“”]/g, '"')
		.replace(/\s+/g, " ")
		.trim();
}

// What to show for the sentence you're reading now (see AddState).
// "Saved" comes before "full": when the 5 Sentences already have it, there's nothing to say.
export function addState(saved: SavedSentence[], sentence: string): AddState {
	if (sentence.trim() === "") return "none";
	if (saved.some((old) => sameSentence(old.sentence, sentence))) return "saved";
	if (saved.length >= MAX_SENTENCES) return "full";
	return "can-add";
}

// The list with one more Sentence at the end, or null when it can't be added
// (already saved, 5 already, or empty).
export function withSentence(saved: SavedSentence[], next: SavedSentence): SavedSentence[] | null {
	if (addState(saved, next.sentence) !== "can-add") return null;
	return [...copyList(saved), { sentence: next.sentence.trim(), text: next.text }];
}

// The list without Sentence number "index" (0 = the first), or null when there's no such one.
// The ones after it move up.
export function withoutSentence(saved: SavedSentence[], index: number): SavedSentence[] | null {
	if (!Number.isInteger(index) || index < 0 || index >= saved.length) return null;
	return copyList(saved).filter((_, i) => i !== index);
}

// A Text was renamed or moved from oldPath to newPath. Where is this Text now?
// - The Text itself: "Sample Texts/a.md" → "Reading/b.md".
// - A folder: every Text inside it moves too ("Sample Texts/a.md" → "Old Texts/a.md").
// - Anything else stays as it was. ("Sample Texts 2/a.md" isn't inside "Sample Texts".)
export function renamedPath(text: string, oldPath: string, newPath: string): string {
	if (oldPath === "" || oldPath === newPath) return text;
	if (text === oldPath) return newPath;
	if (text.startsWith(oldPath + "/")) return newPath + text.slice(oldPath.length);
	return text;
}

// The list after a rename (see renamedPath), or null when no Sentence came from that Text.
export function withRenamedText(saved: SavedSentence[], oldPath: string, newPath: string): SavedSentence[] | null {
	let changed = false;
	const list = saved.map((old) => {
		const text = renamedPath(old.text, oldPath, newPath);
		if (text !== old.text) changed = true;
		return { sentence: old.sentence, text };
	});
	return changed ? list : null;
}

// A Status button on the Word card changes a Word's Status from "before" to "after".
// Does it also save the sentence you're reading, with its Text?
// - The first save of a New Word, to any Status: yes (step 10, spec §5.3).
// - A saved Word with no Sentences (such as one Finish page marked Known) that you move to
//   Learning 1, 2 or 3: yes. You're learning it now, so it gets the sentence you met it in
//   (your choice C in build step 12, 2026-11-27).
// - Anything else (Known → Ignored, Learning → Known, a Word that has Sentences): no.
// Stage 5 step 4: "fromList": the card shows a Word of the Vocabulary page's list. You aren't reading a
// sentence there, so only the first rule holds (a Word you made New by mistake and save again gets its
// row's Sentence back). Without this, a Sentence you had just deleted would come back by itself.
// (Only plain strings, so this file needs nothing from statuses.ts.)
export function statusSavesSentence(before: string, after: string, sentenceCount: number, fromList = false): boolean {
	if (after === "new") return false;
	if (before === "new") return true;
	return !fromList && sentenceCount === 0 && after.startsWith("learning");
}

// The name of a Text as the card shows it under a Sentence: the file name without its folder
// and its ending: ".md", ".txt", and since stage 3 (spec §12.2) ".epub" and ".cbz" too, so one rule
// works for every file. "Sample Texts/Short story.md" → "Short story".
// Stage 3.5: the endings come from the one list of book file types (book-types.ts), plus ".md".
const TEXT_ENDING = new RegExp(`\\.(${["md", ...BOOK_ENDINGS].join("|")})$`, "i");

export function textName(path: string): string {
	const file = path.split("/").pop() ?? path;
	return file.replace(TEXT_ENDING, "") || path;
}

function copyList(saved: SavedSentence[]): SavedSentence[] {
	return saved.map((old) => ({ ...old }));
}
