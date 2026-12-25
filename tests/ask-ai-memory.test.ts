// Automatic tests for ask-ai-memory.ts (stage 3, spec §13.3, §13.4): kept answers, when ✨ Ask AI
// asks by itself, and the 0.5 s wait (debounce, 防抖). No internet, no real clock.
// Run them with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	ASK_BY_ITSELF_WAIT_MS,
	type AskByItselfFacts,
	Debounce,
	KEPT_ANSWERS,
	KeptAnswers,
	askKey,
	askKeyOf,
	shouldAskByItself,
} from "../src/tools/ask-ai-memory.ts";

const ANSWER = { kind: "answer", answer: { pos: "vt.", meaning: "经营" } } as const;

// --- Kept answers ---

test("kept answers: one per Word + sentence; the same Word in another sentence is another key", () => {
	assert.notEqual(askKey("run", "They run a shop."), askKey("run", "I run every day."));
	const kept = new KeptAnswers();
	kept.set(askKey("run", "They run a shop."), ANSWER);
	assert.deepEqual(kept.get(askKey("run", "They run a shop.")), ANSWER);
	assert.equal(kept.has(askKey("run", "I run every day.")), false);
});

test("stage 5: the same sentence has one answer in the Reader and in the Vocabulary page's list", () => {
	const reader = { word: "run", written: "run", sentence: "They run a shop.", textPath: "a.md" };
	assert.equal(askKeyOf(reader), askKey("run", "They run a shop."));
	assert.equal(askKeyOf({ ...reader, fromList: { language: "en" } }), askKeyOf(reader));
});

test("stage 5: a Word without a Sentence: English \"die\" and German \"die\" have their own answers", () => {
	const die = (language: string) => askKeyOf({ word: "die", written: "die", sentence: "", textPath: "", fromList: { language } });
	assert.notEqual(die("en"), die("de"));
});

test("kept answers: a new answer replaces the old one (↻); the oldest goes past the limit", () => {
	assert.equal(KEPT_ANSWERS, 1000);
	const kept = new KeptAnswers(3);
	kept.set("a", ANSWER);
	kept.set("b", ANSWER);
	kept.set("c", ANSWER);
	kept.set("a", { kind: "asking" }); // ↻ on "a": it becomes the newest
	kept.set("d", ANSWER); // one too many: "b" (now the oldest) is forgotten
	assert.equal(kept.size, 3);
	assert.equal(kept.has("b"), false);
	assert.deepEqual(kept.get("a"), { kind: "asking" });
	assert.equal(kept.has("c") && kept.has("d"), true);
});

// --- When it asks by itself ---

const YES: AskByItselfFacts = { button: "newWords", ready: true, byClick: true, isNew: true, asked: false };

test("asking by itself: a New Word, clicked, with Ask by itself chosen and Ask AI set up", () => {
	assert.equal(shouldAskByItself(YES), true);
});

test("asking by itself: never with the other two choices", () => {
	assert.equal(shouldAskByItself({ ...YES, button: "click" }), false);
	assert.equal(shouldAskByItself({ ...YES, button: "hide" }), false);
});

test("asking by itself: only New Words, only a real click, only when set up", () => {
	assert.equal(shouldAskByItself({ ...YES, isNew: false }), false, "Learning, Known, Ignored: ✨ only");
	assert.equal(shouldAskByItself({ ...YES, byClick: false }), false, "the card came back after a tab switch");
	assert.equal(shouldAskByItself({ ...YES, ready: false }), false, "not set up: the ✨ button is grey");
});

test("asking by itself: never twice for the same Word + sentence, and no retry after a problem", () => {
	// "asked" is true when anything is kept for it: an answer, a problem, or asking now.
	assert.equal(shouldAskByItself({ ...YES, asked: true }), false);
});

// --- Debounce (防抖) ---

// A fake clock: timers run only when the test moves the time on.
function fakeClock() {
	let now = 0;
	let next = 1;
	const timers = new Map<number, { at: number; job: () => void }>();
	return {
		set: (job: () => void, ms: number) => {
			timers.set(next, { at: now + ms, job });
			return next++;
		},
		clear: (id: number) => void timers.delete(id),
		pass(ms: number) {
			now += ms;
			for (const [id, timer] of [...timers]) {
				if (timer.at <= now) {
					timers.delete(id);
					timer.job();
				}
			}
		},
		get waiting() {
			return timers.size;
		},
	};
}

test("debounce: the job runs after 0.5 s", () => {
	assert.equal(ASK_BY_ITSELF_WAIT_MS, 500);
	const clock = fakeClock();
	const wait = new Debounce(ASK_BY_ITSELF_WAIT_MS, clock.set, clock.clear);
	const asked: string[] = [];
	wait.run(() => asked.push("toad"));
	clock.pass(499);
	assert.deepEqual(asked, [], "not yet");
	clock.pass(1);
	assert.deepEqual(asked, ["toad"]);
	clock.pass(5000);
	assert.deepEqual(asked, ["toad"], "only once");
});

test("debounce: five quick clicks ask only about the last Word", () => {
	const clock = fakeClock();
	const wait = new Debounce(ASK_BY_ITSELF_WAIT_MS, clock.set, clock.clear);
	const asked: string[] = [];
	for (const word of ["mole", "rat", "toad", "badger", "otter"]) {
		wait.run(() => asked.push(word));
		clock.pass(200); // the next click comes before 0.5 s are over
	}
	clock.pass(500);
	assert.deepEqual(asked, ["otter"]);
	assert.equal(clock.waiting, 0);
});

test("debounce: cancel (the card closed, or a Known Word clicked) asks nothing", () => {
	const clock = fakeClock();
	const wait = new Debounce(ASK_BY_ITSELF_WAIT_MS, clock.set, clock.clear);
	const asked: string[] = [];
	wait.run(() => asked.push("toad"));
	clock.pass(300);
	wait.cancel();
	wait.cancel(); // twice is fine
	clock.pass(1000);
	assert.deepEqual(asked, []);
});
