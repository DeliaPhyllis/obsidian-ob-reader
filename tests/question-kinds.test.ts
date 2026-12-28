// Automatic tests for question-kinds.ts (release 1.15.0, spec §3).

import { test } from "node:test";
import assert from "node:assert/strict";
import { FALLBACK_KIND, QUESTION_KINDS, needsMeaning, needsSentence, needsVoice } from "../src/review/question-kinds.ts";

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
