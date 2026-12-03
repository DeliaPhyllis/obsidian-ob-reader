// Finish page (spec §3.4): which Words the button marks Known.
//
// Like count-bar.ts, this file knows nothing about Obsidian or the screen,
// so it can be tested on its own (tests/finish-page.test.ts, run with "npm test").

import type { Status } from "./statuses.ts";
import type { Token } from "./tokenizer.ts";

// Every different blue (New) Word on a Page, once each, in the order you meet them.
// "pageTokens" is the Page's blocks, cut into Words by the tokenizer.
// A Word you clicked but didn't save is still New, so it is in the list too.
// The button's number ("✓ 27 New → Known") is the length of this list.
export function newWordsOnPage(pageTokens: Token[][], statusOf: (word: string) => Status): string[] {
	const words = new Set<string>(); // a set (集合), like the Count bar: each Word once
	for (const tokens of pageTokens) {
		for (const token of tokens) {
			if (token.word !== null && statusOf(token.word) === "new") words.add(token.word);
		}
	}
	return [...words];
}
