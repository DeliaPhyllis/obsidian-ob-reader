// Automatic tests for review-session.ts (release 1.15.0, spec §4, §5): whole reviews, played many times
// with different chance. A seed in a failing test's message plays that review again.

import { test } from "node:test";
import assert from "node:assert/strict";
import { QUESTION_KINDS, type QuestionKind } from "../src/review/question-kinds.ts";
import { type Mark, type Question, ReviewSession, markOfChoice } from "../src/review/review-session.ts";
import { type QuestionSource, type ReviewWord, kindsFor, pickWords, shuffled } from "../src/review/review-words.ts";
import { made, manyMade, seeded } from "./review-helpers.ts";

const ALL: Pick<QuestionSource, "kinds" | "hasVoice"> = { kinds: QUESTION_KINDS, hasVoice: true };

function start(list: ReviewWord[], seed: number, facts: Partial<QuestionSource> = {}): { session: ReviewSession; source: QuestionSource } {
	const source: QuestionSource = { ...ALL, pool: list, ...facts };
	const random = seeded(seed);
	return { session: new ReviewSession(pickWords(list, source, random), source, random), source };
}

const TWENTY = manyMade(20);
const THIRTY = manyMade(30);

// Play a review to its end; "mark" says how each question goes. Gives back the questions in order.
function play(session: ReviewSession, mark: (question: Question, index: number) => Mark): Question[] {
	const asked: Question[] = [];
	while (session.current) {
		assert.ok(asked.length < 100, "the review never ends");
		const question = session.current;
		asked.push(question);
		assert.equal(session.place.number, asked.length);
		assert.equal(session.answer(mark(question, asked.length - 1)), true);
		assert.equal(session.next(), true);
	}
	assert.equal(session.place.total, asked.length);
	return asked;
}

const byWord = (questions: Question[]) => {
	const map = new Map<string, Question[]>();
	for (const question of questions) map.set(question.word.word, [...(map.get(question.word.word) ?? []), question]);
	return map;
};
const timesOfKinds = (questions: Question[], kinds: readonly QuestionKind[]) =>
	kinds.map((kind) => questions.filter((question) => question.kind === kind).length);

// --- Everything right: two rounds ---

test("10 Words, all right: 20 questions, two rounds, two kinds for each Word, six kinds 3 times and one twice", () => {
	for (let seed = 0; seed < 100; seed++) {
		const asked = play(start(THIRTY, seed).session, () => "right");
		assert.equal(asked.length, 20, `seed ${seed}`);
		// The second question comes after every Word had its first.
		assert.equal(new Set(asked.slice(0, 10).map((question) => question.word)).size, 10, `seed ${seed}`);
		assert.equal(new Set(asked.slice(10).map((question) => question.word)).size, 10, `seed ${seed}`);
		assert.notEqual(asked[9]?.word, asked[10]?.word, `seed ${seed}`);
		for (const [first, second] of byWord(asked).values()) assert.notEqual(first?.kind, second?.kind, `seed ${seed}`);
		assert.deepEqual(timesOfKinds(asked, QUESTION_KINDS).sort(), [2, 3, 3, 3, 3, 3, 3], `seed ${seed}`);
	}
});

test("the order is random: every kind and every Word can open a review", () => {
	const words = manyMade(10);
	const kinds = new Set<string>();
	const first = new Set<string>();
	for (let seed = 0; seed < 100; seed++) {
		const question = start(words, seed).session.current;
		assert.ok(question);
		kinds.add(question.kind.id);
		first.add(question.word.word);
	}
	assert.equal(kinds.size, 7);
	assert.equal(first.size, 10);
});

// --- Mistakes add questions ---

test("a mistake adds one question at the end, at once in the number at the top", () => {
	const { session } = start(manyMade(20), 5);
	assert.deepEqual(session.place, { number: 1, total: 20 });
	const word = session.current?.word;
	session.answer("wrong");
	assert.deepEqual(session.place, { number: 1, total: 21 });
	session.next();
	session.answer("half"); // ⍻ adds one too
	assert.deepEqual(session.place, { number: 2, total: 22 });
	session.next();
	// All the rest right: the first mistake's question is the last but one.
	const rest: (ReviewWord | undefined)[] = [];
	while (session.current) {
		rest.push(session.current.word);
		session.answer("right");
		session.next();
	}
	assert.equal(rest[rest.length - 2], word);
});

test("everything wrong: 4 questions for each Word, of 4 different kinds", () => {
	for (let seed = 0; seed < 60; seed++) {
		const asked = play(start(TWENTY, seed).session, () => "wrong");
		assert.equal(asked.length, 40);
		for (const questions of byWord(asked).values()) {
			assert.equal(new Set(questions.map((question) => question.kind)).size, 4, `seed ${seed}`);
		}
	}
});

// --- Any marks, any Words, any ticked kinds: the rules that always hold ---

test("a thousand mixed reviews keep every rule", () => {
	const MARKS: Mark[] = ["right", "half", "wrong"];
	for (let seed = 0; seed < 1000; seed++) {
		const random = seeded(seed + 100_000);
		// Words of every sort: some without a Meaning or a Sentence, some that share a Meaning.
		const count = [1, 2, 3, 4, 9, 10, 25][Math.floor(random() * 7)] ?? 1;
		const list = manyMade(count).map((word, index) =>
			made(word.word, {
				meanings: random() < 0.15 ? [] : random() < 0.3 ? [`v. shared ${index % 3}`] : word.meanings,
				sentence: random() < 0.2 ? "" : word.sentence,
				status: random() < 0.1 ? "known" : "learning-2",
			}),
		);
		const kinds = shuffled(QUESTION_KINDS, random).slice(0, 1 + Math.floor(random() * 7));
		const { session, source } = start(list, seed, { kinds, hasVoice: random() < 0.5 });
		const asked = play(session, () => MARKS[Math.floor(random() * 3)] ?? "right");
		const say = `seed ${seed}`;

		for (const questions of byWord(asked).values()) {
			const word = questions[0]?.word as ReviewWord;
			const possible = kindsFor(word, source);
			const most = possible.length > 1 ? 4 : 2;
			const needed = possible.length > 1 ? 2 : 1;
			assert.ok(questions.length <= most, say);
			// Finished: enough ✓, or no more questions allowed. And never one more than that.
			const right = questions.filter((question) => question.mark === "right").length;
			assert.ok(right === needed || questions.length === most, say);
			assert.ok(right <= needed, say);
			// No kind twice while another is left.
			const had = questions.map((question) => question.kind);
			assert.equal(new Set(had).size, Math.min(had.length, possible.length), say);
			for (const question of questions) {
				assert.ok(possible.includes(question.kind), say);
				assert.equal(question.choices.length, question.kind.style === "choice" ? 4 : 0, say);
				assert.equal(question.gap !== null, question.kind.shows === "sentence", say);
				if (question.kind.style !== "choice") continue;
				assert.equal(new Set(question.choices.map((choice) => choice.text)).size, 4, say);
				assert.equal(question.choices.filter((choice) => choice.right).length, 1, say);
				// A Word that shares a Meaning isn't among the wrong ones.
				const shares = list.filter((other) => other.word !== word.word && other.meanings.some((one) => word.meanings.includes(one)));
				const texts = question.choices.map((choice) => choice.text);
				if (question.kind.asks === "word") assert.ok(!shares.some((other) => texts.includes(other.shown)), say);
			}
		}
		const { points, questions } = session.score();
		assert.equal(questions, asked.length, say);
		assert.equal(points, asked.reduce((sum, { mark }) => sum + (mark === "right" ? 1 : mark === "half" ? 0.5 : 0), 0), say);
	}
});

test("an extra question isn't the same kind as the one just asked, if another is possible", () => {
	const kinds = QUESTION_KINDS.slice(0, 2);
	for (let seed = 0; seed < 100; seed++) {
		const asked = play(start(manyMade(1), seed, { kinds }).session, () => "wrong");
		assert.equal(asked.length, 4);
		for (let i = 1; i < 4; i++) assert.notEqual(asked[i]?.kind, asked[i - 1]?.kind, `seed ${seed}`);
	}
});

// --- Few Words, few kinds, no voice ---

test("1, 2, 3 or 9 Words: the review is shorter", () => {
	for (const count of [1, 2, 3, 9]) {
		assert.equal(play(start(manyMade(count), 1).session, () => "right").length, count * 2);
	}
});

test("only one kind ticked: 10 questions; a mistake adds one, at most 2 for a Word", () => {
	for (const kind of QUESTION_KINDS) {
		assert.equal(play(start(manyMade(20), 1, { kinds: [kind] }).session, () => "right").length, 10);
		const wrong = play(start(manyMade(20), 1, { kinds: [kind] }).session, () => "wrong");
		assert.equal(wrong.length, 20);
		assert.ok(wrong.every((question) => question.kind === kind));
	}
});

test("no voice: no sound questions, and the other five come 4 times each", () => {
	for (let seed = 0; seed < 100; seed++) {
		const asked = play(start(TWENTY, seed, { hasVoice: false }).session, () => "right");
		const five = QUESTION_KINDS.filter((kind) => kind.shows !== "sound");
		assert.deepEqual(timesOfKinds(asked, five), [4, 4, 4, 4, 4]);
	}
});

// --- Marks, the end, stopping in the middle ---

test("a choice's mark: 👁 opened before a right answer is ⍻; a wrong one is ×", () => {
	assert.equal(markOfChoice(true, false), "right");
	assert.equal(markOfChoice(true, true), "half");
	assert.equal(markOfChoice(false, false), "wrong");
	assert.equal(markOfChoice(false, true), "wrong");
});

test("a question is marked once, and Next waits for the answer", () => {
	const { session } = start(manyMade(5), 1);
	assert.equal(session.next(), false);
	assert.equal(session.answer("wrong"), true);
	assert.equal(session.answer("right"), false); // a second key press changes nothing
	assert.equal(session.place.total, 11);
	assert.equal(session.next(), true);
	assert.equal(session.next(), false);
});

test("End review after 3 answers: only those Words, with their marks", () => {
	const { session } = start(manyMade(10), 3);
	assert.deepEqual(session.results(), []);
	const met: string[] = [];
	for (const mark of ["right", "wrong", "half"] as const) {
		met.push(session.current?.word.word ?? "");
		session.answer(mark);
		session.next();
	}
	assert.deepEqual(session.results().map(({ word, marks }) => [word.word, marks]), [
		[met[0], ["right"]],
		[met[1], ["wrong"]],
		[met[2], ["half"]],
	]);
	assert.deepEqual(session.score(), { points: 1.5, questions: 3 });
});

test("a whole review with 3 mistakes: 20 ✓, 1 ⍻ and 2 × are 20.5 of 23", () => {
	const { session } = start(manyMade(10), 4);
	const asked = play(session, (_question, index) => (index < 2 ? "wrong" : index === 2 ? "half" : "right"));
	assert.equal(asked.length, 23);
	assert.deepEqual(session.score(), { points: 20.5, questions: 23 });
	// The marks stand in the order you gave them.
	assert.deepEqual(session.results().slice(0, 4).map((result) => result.marks), [
		["wrong", "right", "right"],
		["wrong", "right", "right"],
		["half", "right", "right"],
		["right", "right"],
	]);
});

test("a review with no Words is finished at once", () => {
	const { session } = start([], 1);
	assert.equal(session.current, null);
	assert.equal(session.answer("right"), false);
	assert.deepEqual(session.score(), { points: 0, questions: 0 });
});
