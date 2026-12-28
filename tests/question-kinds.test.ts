// Automatic tests for question-kinds.ts (release 1.15.0, spec §3).

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	FALLBACK_KIND,
	QUESTION_KINDS,
	chosenKinds,
	needsMeaning,
	needsSentence,
	needsVoice,
	quickReviewFrom,
	reviewVoices,
	untickedAfter,
} from "../src/review/question-kinds.ts";

test("the seven kinds need what the spec's table says", () => {
	const table = QUESTION_KINDS.map((kind) => {
		const needs = [needsMeaning(kind) && "Meaning", needsSentence(kind) && "Sentence", needsVoice(kind) && "voice"];
		return [kind.id, ...needs.filter((one) => one !== false)].join(" | ");
	});
	assert.deepEqual(table, [
		"card-word-meaning | Meaning",
		"card-meaning-word | Meaning",
		"choice-gap-word | Sentence",
		"choice-word-meaning | Meaning",
		"choice-meaning-word | Meaning",
		"choice-sound-word | voice",
		"choice-sound-meaning | Meaning | voice",
	]);
});

test("every kind has its own id, and the fallback is in the list", () => {
	assert.equal(new Set(QUESTION_KINDS.map((kind) => kind.id)).size, QUESTION_KINDS.length);
	assert.ok(QUESTION_KINDS.includes(FALLBACK_KIND));
});

// --- Settings (step 3, spec §10) ---

const SOUND = ["choice-sound-word", "choice-sound-meaning"];
const ALL_VOICES = reviewVoices([{ name: "English", hasVoice: true }, { name: "Dansk", hasVoice: true }]);
const SOME_VOICES = reviewVoices([{ name: "English", hasVoice: true }, { name: "Dansk", hasVoice: false }]);
const NO_VOICES = reviewVoices([{ name: "English", hasVoice: false }, { name: "Dansk", hasVoice: false }]);
const ids = (kinds: { id: string }[]) => kinds.map((kind) => kind.id);

test("data.json: nothing saved, or something broken, means every kind is ticked", () => {
	for (const saved of [undefined, null, 3, {}, { untickedKinds: "x" }, { untickedKinds: [1, null] }]) {
		assert.deepEqual(quickReviewFrom(saved), { untickedKinds: [] });
	}
	assert.equal(chosenKinds(quickReviewFrom(undefined), ALL_VOICES).length, QUESTION_KINDS.length);
	assert.deepEqual(quickReviewFrom({ untickedKinds: ["a", 1, "a", "b"] }), { untickedKinds: ["a", "b"] });
});

test("the sound kinds are locked only when no language has a voice", () => {
	assert.deepEqual(ALL_VOICES, { none: false, missing: [] });
	assert.deepEqual(SOME_VOICES, { none: false, missing: ["Dansk"] });
	assert.deepEqual(NO_VOICES, { none: true, missing: ["English", "Dansk"] });
	const all = quickReviewFrom(undefined);
	assert.equal(chosenKinds(all, SOME_VOICES).length, 7);
	assert.deepEqual(ids(chosenKinds(all, NO_VOICES)), ids(QUESTION_KINDS.slice(0, 5)));
});

test("a click without a voice keeps the choice for the sound kinds, and an unknown id", () => {
	const saved = { untickedKinds: ["choice-sound-word", "from-a-later-version"] };
	const after = { untickedKinds: untickedAfter(saved, new Set(["card-word-meaning"]), NO_VOICES) };
	assert.ok(after.untickedKinds.includes("from-a-later-version"));
	assert.deepEqual(ids(chosenKinds(after, NO_VOICES)), ["card-word-meaning"]);
	assert.deepEqual(ids(chosenKinds(after, ALL_VOICES)), ["card-word-meaning", "choice-sound-meaning"]);
});

test("only sound kinds ticked, and no voice: no kind is left", () => {
	const onlySound = { untickedKinds: untickedAfter({ untickedKinds: [] }, new Set(SOUND), ALL_VOICES) };
	assert.deepEqual(ids(chosenKinds(onlySound, ALL_VOICES)), SOUND);
	assert.deepEqual(chosenKinds(onlySound, NO_VOICES), []);
});
