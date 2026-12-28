// What the quick review's tests share (release 1.15.0): chance with a seed, and made-up Words.

import type { Random, ReviewWord } from "../src/review/review-words.ts";

// Random with a seed (带种子的随机): the same seed gives the same "chance" every time, so a review that
// fails a test can be played again exactly. (The small well-known generator "mulberry32".)
export function seeded(seed: number): Random {
	let state = seed;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

// A Word that every kind of question fits: it has a Meaning, and stands in its Sentence.
export function made(word: string, facts: Partial<ReviewWord> = {}): ReviewWord {
	return {
		word,
		shown: word,
		status: "learning-1",
		meanings: [`n. meaning of ${word}`],
		sentence: `Here is ${word}, alone.`,
		textPath: "a.md",
		lastReviewed: "",
		...facts,
	};
}

// "w1", "w2" …
export function manyMade(count: number, facts: Partial<ReviewWord> = {}): ReviewWord[] {
	return Array.from({ length: count }, (_, index) => made(`w${index + 1}`, facts));
}
