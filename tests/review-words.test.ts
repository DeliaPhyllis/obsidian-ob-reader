// Automatic tests for review-words.ts (release 1.15.0, spec §2–§4): which Words come, which kinds of
// question they can have, the wrong answers, the gap.

import { test } from "node:test";
import assert from "node:assert/strict";
import { QUESTION_KINDS, type QuestionKind } from "../src/review/question-kinds.ts";
import {
	type QuestionSource,
	type ReviewWord,
	choicesFor,
	gapSentence,
	kindsFor,
	pickWords,
	reviewWord,
	shuffled,
} from "../src/review/review-words.ts";
import { made, manyMade, seeded } from "./review-helpers.ts";

const kind = (id: string): QuestionKind => {
	const found = QUESTION_KINDS.find((one) => one.id === id);
	assert.ok(found, id);
	return found;
};
const source = (pool: ReviewWord[], facts: Partial<QuestionSource> = {}): QuestionSource => ({
	kinds: QUESTION_KINDS,
	pool,
	hasVoice: true,
	...facts,
});
const ids = (kinds: QuestionKind[]) => kinds.map((one) => one.id);
const names = (words: ReviewWord[]) => words.map((one) => one.word);

// --- A Word as the review shows it ---

test("a Word: a German noun's capital, the chosen book's Sentence, its day", () => {
	const entry = {
		word: "monat",
		status: "learning-2" as const,
		added: "2026-12-01",
		statusChanged: "2026-12-01",
		lastReviewed: "2026-12-20",
		sentences: [
			{ sentence: "Ein Monat.", text: "a.epub" },
			{ sentence: "Der Monat ist lang.", text: "b.epub" },
		],
		meanings: ["n. month"],
		ownCells: [],
	};
	const word = reviewWord(entry, true, "b.epub");
	assert.deepEqual(word, {
		word: "monat",
		shown: "Monat",
		status: "learning-2",
		meanings: ["n. month"],
		sentence: "Der Monat ist lang.",
		textPath: "b.epub",
		lastReviewed: "2026-12-20",
	});
	entry.meanings.push("n. moon"); // changed elsewhere meanwhile: the review's copy stays
	assert.deepEqual(word.meanings, ["n. month"]);
	assert.equal(reviewWord(entry, false).sentence, "Ein Monat.");
});

// --- Which 10 Words (spec §2) ---

test("never reviewed first, then the longest ago; a day that can't be read counts as never", () => {
	const list = [
		made("yesterday", { lastReviewed: "2026-12-27" }),
		made("long-ago", { lastReviewed: "2026-11-30" }),
		made("never"),
		made("typed", { lastReviewed: "last week" }),
	];
	for (let seed = 0; seed < 20; seed++) {
		const picked = names(pickWords(list, source(list), seeded(seed)));
		assert.deepEqual(picked.slice(0, 2).sort(), ["never", "typed"]);
		assert.deepEqual(picked.slice(2), ["long-ago", "yesterday"]);
	}
});

test("the same day: at random, so other Words come each time; never more than 10, never one twice", () => {
	const list = manyMade(40);
	const seen = new Set<string>();
	for (let seed = 0; seed < 50; seed++) {
		const picked = names(pickWords(list, source(list), seeded(seed)));
		assert.equal(new Set(picked).size, 10);
		for (const word of picked) seen.add(word);
	}
	assert.equal(seen.size, 40);
	const again = () => names(pickWords(list, source(list), seeded(7)));
	assert.deepEqual(again(), again()); // the same seed, the same Words
});

test("only Learning Words; fewer than 10: the ones there are", () => {
	const list = [made("a"), made("b", { status: "known" }), made("c", { status: "ignored" }), made("d", { status: "learning-3" })];
	assert.deepEqual(names(pickWords(list, source(list), seeded(1))).sort(), ["a", "d"]);
	assert.deepEqual(pickWords([], source([]), seeded(1)), []);
});

test("a Word nothing can be asked about is passed over, and the next one comes", () => {
	const empty = made("empty", { meanings: [], sentence: "" });
	const list = [empty, ...manyMade(12, { lastReviewed: "2026-12-01" })];
	const picked = pickWords(list, source(list, { hasVoice: false }), seeded(1));
	assert.equal(picked.length, 10);
	assert.ok(!picked.includes(empty));
	// With a voice, "Sound → Word" is possible.
	assert.ok(pickWords(list, source(list), seeded(1)).includes(empty));
});

test("no kind ticked: no review", () => {
	const list = manyMade(12);
	assert.deepEqual(pickWords(list, source(list, { kinds: [] }), seeded(1)), []);
});

// --- Which kinds a Word can have (spec §3, §4) ---

test("without a voice, a Meaning or a Sentence, the kinds that need it are left out", () => {
	const pool = manyMade(10);
	const [full] = pool as [ReviewWord];
	assert.equal(kindsFor(full, source(pool)).length, 7);
	assert.deepEqual(ids(kindsFor(full, source(pool, { hasVoice: false }))).filter((id) => id.includes("sound")), []);
	assert.deepEqual(ids(kindsFor(made("x", { meanings: [] }), source([...pool, made("x", { meanings: [] })]))), [
		"choice-gap-word",
		"choice-sound-word",
	]);
	const noSentence = made("x", { sentence: "" });
	assert.ok(!ids(kindsFor(noSentence, source(pool))).includes("choice-gap-word"));
	const notInIt = made("x", { sentence: "Another xylophone." });
	assert.ok(!ids(kindsFor(notInIt, source(pool))).includes("choice-gap-word"));
});

test("too few Words for 3 wrong answers: only the cards", () => {
	const three = manyMade(3);
	assert.deepEqual(ids(kindsFor(three[0] as ReviewWord, source(three))), ["card-word-meaning", "card-meaning-word"]);
	const four = manyMade(4);
	assert.equal(kindsFor(four[0] as ReviewWord, source(four)).length, 7);
});

test("none of the ticked kinds is possible: the card Word → Meaning, also when it isn't ticked", () => {
	const pool = manyMade(10);
	const only = source(pool, { kinds: [kind("choice-sound-word")], hasVoice: false });
	assert.deepEqual(ids(kindsFor(pool[0] as ReviewWord, only)), ["card-word-meaning"]);
	assert.deepEqual(kindsFor(made("x", { meanings: [] }), only), []);
});

// --- The wrong answers (spec §4) ---

test("four answers, one right, four different texts, and the right one stands anywhere", () => {
	const pool = manyMade(30);
	const word = pool[0] as ReviewWord;
	const places = new Set<number>();
	for (let seed = 0; seed < 60; seed++) {
		const choices = choicesFor(word, kind("choice-meaning-word"), pool, seeded(seed));
		assert.equal(choices.length, 4);
		assert.deepEqual(choices.filter((one) => one.right).map((one) => one.text), ["w1"]);
		assert.equal(new Set(choices.map((one) => one.text)).size, 4);
		places.add(choices.findIndex((one) => one.right));
	}
	assert.equal(places.size, 4);
	assert.deepEqual(choicesFor(word, kind("card-word-meaning"), pool, seeded(1)), []); // a card has none
});

test("two Words that share a Meaning never meet, whatever the label or the rest of the Meaning says", () => {
	const run = made("run", { meanings: ["vt. 经营", "n. 跑"] });
	const jog = made("jog", { meanings: ["vi. 跑"] });
	const house = made("haus", { meanings: ["n. house, building"] });
	const building = made("gebäude", { meanings: ["n. Building"] });
	const pool = [run, jog, house, building, ...manyMade(3)];
	for (let seed = 0; seed < 60; seed++) {
		for (const one of QUESTION_KINDS.filter((each) => each.style === "choice")) {
			const texts = (word: ReviewWord) => choicesFor(word, one, pool, seeded(seed)).map((choice) => choice.text);
			const text = (word: ReviewWord) => (one.asks === "word" ? word.shown : word.meanings.join("; "));
			assert.ok(!texts(run).includes(text(jog)));
			assert.ok(!texts(house).includes(text(building)));
		}
	}
});

test("Words of the same kind first (v., vi. and vt. are one kind), random ones fill the rest", () => {
	const verbs = [made("a", { meanings: ["vi. 1"] }), made("b", { meanings: ["v. 2"] })];
	const nouns = manyMade(20);
	const word = made("go", { meanings: ["vt. 3"] });
	for (let seed = 0; seed < 30; seed++) {
		const texts = choicesFor(word, kind("choice-meaning-word"), [word, ...nouns, ...verbs], seeded(seed)).map((one) => one.text);
		assert.ok(texts.includes("a") && texts.includes("b"), texts.join());
		assert.equal(texts.length, 4);
	}
});

test("the wrong answers come from Learning Words only, and have a Meaning when it's asked or shown", () => {
	const word = made("x");
	const pool = [word, ...manyMade(3), made("known", { status: "known" }), made("empty", { meanings: [] })];
	for (let seed = 0; seed < 30; seed++) {
		const about = choicesFor(word, kind("choice-meaning-word"), pool, seeded(seed)).map((one) => one.text);
		assert.deepEqual(about.sort(), ["w1", "w2", "w3", "x"]);
		assert.ok(!choicesFor(word, kind("choice-sound-word"), pool, seeded(seed)).some((one) => one.text === "known"));
	}
});

test("two Words with the same text never both stand there", () => {
	const twins = ["p", "q"].map((word) => made(word, { meanings: ["n. twin"] }));
	const pool = [made("x"), ...twins, ...manyMade(2)];
	for (let seed = 0; seed < 30; seed++) {
		const texts = choicesFor(pool[0] as ReviewWord, kind("choice-word-meaning"), pool, seeded(seed)).map((one) => one.text);
		assert.equal(new Set(texts).size, 4);
	}
});

// --- The Sentence with a gap (spec §3) ---

test("a gap at every place where the Word stands", () => {
	assert.deepEqual(gapSentence({ word: "tired", sentence: "Tired? She was very tired." }), ["", "? She was very ", "."]);
	assert.deepEqual(gapSentence({ word: "it's", sentence: "It’s late." }), ["", " late."]);
	assert.equal(gapSentence({ word: "monat", sentence: "Eine Monatskarte." }), null);
	assert.equal(gapSentence({ word: "monat", sentence: "" }), null);
});

test("shuffled: the same things, every order possible, the old list isn't changed", () => {
	const list = [1, 2, 3];
	const orders = new Set<string>();
	for (let seed = 0; seed < 200; seed++) orders.add(shuffled(list, seeded(seed)).join(""));
	assert.equal(orders.size, 6);
	assert.deepEqual(list, [1, 2, 3]);
});
