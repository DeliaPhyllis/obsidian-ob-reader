// ✨ Ask AI in stage 3 (spec §13.3, §13.4): what Ob Reader remembers about asking, and when it
// asks by itself. Pure rules (no Obsidian, no internet), so they're tested in tests/ask-ai-memory.test.ts.
//
// Three small ideas live here:
//   1. Kept answers (保留的答案): what happened for each Word + sentence you asked about. The plugin
//      keeps them until Obsidian closes (in memory only, never in a file), so switching tabs and
//      back shows the answer again without paying again.
//   2. The asking-by-itself rule: only New Words, only after a real click, only when Ask AI is set
//      up, and never twice for the same Word + sentence.
//   3. Debounce (防抖): wait 0.5 s after a click. Another click within that time cancels the wait
//      and starts a new one, so of five quick clicks only the last Word is asked about.

import type { ClickedWord } from "../words/sentences";
import type { AskAiButton, AskAnswer, AskProblem } from "./ask-ai";

// What happened for one Word + sentence: asking now, its answer, or why it didn't work.
export type AskState = { kind: "asking" } | { kind: "answer"; answer: AskAnswer } | { kind: "problem"; problem: AskProblem };

// How many Word + sentence pairs are kept. Each answer is tiny; asking by itself can pass v1's
// 50 in one chapter, so the limit is 1,000 (spec §13.4).
export const KEPT_ANSWERS = 1000;

// How long a New Word's card must stay open before it asks by itself (spec §13.3).
export const ASK_BY_ITSELF_WAIT_MS = 500;

// One Word in one sentence: the same Word in another sentence may need another meaning, so it's
// asked about again ("run" in "They run a shop" and in "I run every day").
export function askKey(word: string, sentence: string): string {
	return `${word}\n${sentence}`;
}

// The key of the Word on the card. Stage 5 step 4: a Word of the Vocabulary page may have no Sentence.
// Then its language stands in the sentence's place, because two languages can have the same Word
// ("die" in English and in German).
export function askKeyOf(clicked: ClickedWord): string {
	return askKey(clicked.word, clicked.sentence !== "" ? clicked.sentence : (clicked.fromList?.language ?? ""));
}

// The kept answers: newest last. When there are more than the limit, the oldest is forgotten.
// Stage 7: a generic type (泛型): "State" is what's kept for each key. ✨'s answers keep an AskState
// (the default); 🌐's translations keep a TranslateState (tools/translate.ts). One store, two kinds.
export class KeptAnswers<State = AskState> {
	private states = new Map<string, State>();
	private readonly limit: number;

	constructor(limit: number = KEPT_ANSWERS) {
		this.limit = limit;
	}

	get(key: string): State | undefined {
		return this.states.get(key);
	}

	has(key: string): boolean {
		return this.states.has(key);
	}

	// Keep this state for this key, as the newest one.
	set(key: string, state: State): void {
		this.states.delete(key); // put back at the end
		this.states.set(key, state);
		for (const old of this.states.keys()) {
			if (this.states.size <= this.limit) break;
			this.states.delete(old);
		}
	}

	get size(): number {
		return this.states.size;
	}

	// Forget everything (stage 11 step 6: after the Meaning language changes, an old answer in the
	// other language must not show).
	clear(): void {
		this.states.clear();
	}
}

// Should the card ask by itself for this Word? (spec §13.3)
export interface AskByItselfFacts {
	button: AskAiButton; // the "✨ Ask AI button" setting
	ready: boolean; // Ask AI is set up
	byClick: boolean; // you clicked the Word in the Text (not: the card came back after a tab switch)
	isNew: boolean; // the Word's Status is New
	asked: boolean; // this Word + sentence was already asked about (answer, problem, or asking now)
}

export function shouldAskByItself(facts: AskByItselfFacts): boolean {
	// "asked" covers "never twice" and "no retry by itself": a kept problem stops it too.
	return facts.button === "newWords" && facts.ready && facts.byClick && facts.isNew && !facts.asked;
}

// Debounce (防抖): run() waits, then calls its job. A new run() or cancel() within the wait
// throws the old job away. The timer functions come in from outside, so a test can use fake ones.
export class Debounce {
	private timer: number | null = null;
	private readonly waitMs: number;
	private readonly setTimer: (job: () => void, ms: number) => number;
	private readonly clearTimer: (timer: number) => void;

	constructor(waitMs: number, setTimer: (job: () => void, ms: number) => number, clearTimer: (timer: number) => void) {
		this.waitMs = waitMs;
		this.setTimer = setTimer;
		this.clearTimer = clearTimer;
	}

	run(job: () => void): void {
		this.cancel();
		this.timer = this.setTimer(() => {
			this.timer = null;
			job();
		}, this.waitMs);
	}

	cancel(): void {
		if (this.timer === null) return;
		this.clearTimer(this.timer);
		this.timer = null;
	}
}
