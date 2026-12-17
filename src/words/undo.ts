// The Undo list (撤销, spec §7): every action you can still undo, one per message on screen.
//
// Messages stack (your choice in build step 8, 2026-11-27): each has its own Undo button,
// and each Undo undoes its own action. One safe rule keeps that from going wrong:
// - When a newer change touches a Word that an older action also changed, the older action
//   is "blocked" (挡住): its Undo button turns grey and does nothing.
//   Example: Finish page marks "cat" Known (A), then you pick New on "cat" (B).
//   Undoing A now would bring "cat" back wrong, so A's Undo goes grey. B's Undo still works.
// - Actions that share no Word with a newer change stay usable.
// - Stage 11 step 3 (spec §4.2): each action knows its language ("en"), and a Word is a Word in one
//   language: marking English "die" never greys out an undo of German "die".
//
// Each action gets a number (编号) when it's offered. Its message's Undo button remembers
// that number. When the message's time is up, its action is "forgotten".
//
// This file knows nothing about Obsidian, so it can be tested on its own (tests/undo.test.ts).
// "A" is whatever an action needs to be undone (main.ts uses a before picture and a Page).

export class UndoList<A> {
	// Number → the action, the Words it changed, and whether a newer change blocked it.
	// A Map (映射) keeps them in order, oldest first.
	private actions = new Map<number, { action: A; language: string; words: Set<string>; blocked: boolean }>();
	private lastId = 0;

	// A new action that can be undone, the language of its Vocabulary ("en"), and the Words it changed.
	// Older actions that changed any of the same Words in that language are blocked first.
	// Returns the new action's number, and the numbers of the actions it blocked
	// (so their buttons can turn grey).
	offer(action: A, language: string, words: Iterable<string>): { id: number; blocked: number[] } {
		const wordSet = new Set(words);
		const blocked = this.touch(language, wordSet);
		this.lastId += 1;
		this.actions.set(this.lastId, { action, language, words: wordSet, blocked: false });
		return { id: this.lastId, blocked };
	}

	// These Words of this language just changed (by a new action, or by a Status button on the Word
	// card). Every action that changed one of them in the same language is blocked. Returns the
	// numbers newly blocked.
	touch(language: string, words: Iterable<string>): number[] {
		const wordSet = new Set(words);
		const blocked: number[] = [];
		for (const [id, entry] of this.actions) {
			if (entry.blocked || entry.language !== language) continue;
			if ([...entry.words].some((word) => wordSet.has(word))) {
				entry.blocked = true;
				blocked.push(id);
			}
		}
		return blocked;
	}

	// An Undo button was clicked: give back its action, and take it off the list, so it
	// can't be undone twice. null = it can't be undone (blocked, or its time was up).
	take(id: number): A | null {
		const entry = this.actions.get(id);
		if (!entry || entry.blocked) return null;
		this.actions.delete(id);
		return entry.action;
	}

	// The message's time is up: this action can't be undone any more.
	forget(id: number): void {
		this.actions.delete(id);
	}
}
