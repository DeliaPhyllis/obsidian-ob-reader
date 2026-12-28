// Automatic tests for vocabulary-data.ts (stage 11 step 3, spec §4.3): what data.json keeps for the
// Vocabularies, one per language, and the one-time upgrade of the old shape (before 1.10.0: one
// number and clicks without a language, both English's).

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	type WaitingClick,
	goodCountOf,
	goodCountsFrom,
	needsVocabularyDataUpgrade,
	waitingClicksFrom,
	waitingClicksOf,
	withGoodCount,
	withWaitingClicks,
} from "../src/records/vocabulary-data.ts";
import { changesFrom } from "../src/records/merge.ts";
import type { WordRow } from "../src/words/vocabulary.ts";

// A Word's row as data.json keeps it (the same shape merge.ts checks).
function row(status: WordRow["status"]): WordRow {
	return { status, added: "2026-12-16", statusChanged: "2026-12-17", lastReviewed: "", sentences: [], meanings: [], own: [] };
}

// An old waiting click (data.json before 1.10.0): no language.
const OLD_CLICK = { word: "shop", before: null, after: row("learning-1") };

// --- The good count (for the safety stop): one number per language ---

test("upgrade: the old single number belongs to English", () => {
	assert.deepEqual(goodCountsFrom(1890), { en: 1890 });
	assert.deepEqual(goodCountsFrom(0), { en: 0 });
});

test("the new shape is kept as it is", () => {
	assert.deepEqual(goodCountsFrom({ en: 1890, de: 12 }), { en: 1890, de: 12 });
});

test("missing or strange counts fall back as before: not known yet", () => {
	// Before stage 11 a missing or strange number became null ("never saved yet"); now that's "no count".
	assert.deepEqual(goodCountsFrom(undefined), {});
	assert.deepEqual(goodCountsFrom(null), {});
	assert.deepEqual(goodCountsFrom(-3), {});
	assert.deepEqual(goodCountsFrom("1890"), {});
	assert.deepEqual(goodCountsFrom([1890]), {});
	// One strange language doesn't cost the others theirs.
	assert.deepEqual(goodCountsFrom({ en: 1890, de: "12", da: -1 }), { en: 1890 });
});

test("each language has its own good count", () => {
	const counts = goodCountsFrom(1890);
	assert.equal(goodCountOf(counts, "en"), 1890);
	assert.equal(goodCountOf(counts, "de"), null); // German never saved yet
	assert.equal(goodCountOf({}, "constructor"), null); // a name every object has inside doesn't count
	const both = withGoodCount(counts, "de", 12);
	assert.deepEqual(both, { en: 1890, de: 12 });
	assert.deepEqual(counts, { en: 1890 }); // the old object isn't changed
	assert.deepEqual(withGoodCount(both, "en", 1891), { en: 1891, de: 12 }); // German's count stays
});

// --- The waiting clicks: each one carries its language ---

test("upgrade: old waiting clicks belong to English", () => {
	assert.deepEqual(waitingClicksFrom([OLD_CLICK]), [{ language: "en", ...OLD_CLICK }]);
});

test("new waiting clicks keep their language", () => {
	const german = { language: "de", word: "die", before: row("known"), after: null };
	assert.deepEqual(waitingClicksFrom([german]), [german]);
});

test("strange waiting clicks are left out, as before", () => {
	assert.deepEqual(waitingClicksFrom(undefined), []);
	assert.deepEqual(waitingClicksFrom("shop"), []);
	// The same rule as before for the click itself (merge.ts changesFrom) ...
	const broken = { word: "shop", before: null, after: { status: "maybe" } };
	assert.deepEqual(changesFrom([broken]), []);
	assert.deepEqual(waitingClicksFrom([broken, OLD_CLICK]), [{ language: "en", ...OLD_CLICK }]);
	// ... and a language that isn't a name is strange too (only a missing one means "old, English").
	assert.deepEqual(waitingClicksFrom([{ ...OLD_CLICK, language: 5 }]), []);
	assert.deepEqual(waitingClicksFrom([{ ...OLD_CLICK, language: " " }]), []);
});

test("each Vocabulary gets only its own language's waiting clicks", () => {
	const all: WaitingClick[] = [
		{ language: "en", word: "die", before: null, after: row("known") },
		{ language: "de", word: "die", before: null, after: row("learning-1") },
		{ language: "en", word: "shop", before: null, after: row("learning-2") },
	];
	assert.deepEqual(
		waitingClicksOf(all, "en").map((change) => [change.word, change.after?.status]),
		[
			["die", "known"],
			["shop", "learning-2"],
		],
	);
	// Without the language: the same shape as merge.ts's changes, so VocabularyFile works as before.
	assert.deepEqual(waitingClicksOf(all, "de"), [{ word: "die", before: null, after: row("learning-1") }]);
	assert.deepEqual(waitingClicksOf(all, "da"), []);
});

test("keeping one language's clicks leaves the other languages' clicks alone", () => {
	const all: WaitingClick[] = [
		{ language: "en", word: "die", before: null, after: row("known") },
		{ language: "de", word: "die", before: null, after: row("learning-1") },
	];
	// English saved its file: its clicks are gone, German's stay.
	assert.deepEqual(withWaitingClicks(all, "en", []), [{ language: "de", word: "die", before: null, after: row("learning-1") }]);
	// English can't save: its clicks now are these.
	const shop = { word: "shop", before: null, after: row("learning-1") };
	assert.deepEqual(withWaitingClicks(all, "en", [shop]), [
		{ language: "de", word: "die", before: null, after: row("learning-1") },
		{ language: "en", ...shop },
	]);
	assert.equal(all.length, 2); // the old list isn't changed
});

// --- When data.json is saved once at start, in its new shape ---

test("the old shape needs the upgrade; the new shape and an empty data.json don't", () => {
	assert.equal(needsVocabularyDataUpgrade(null), false); // a new vault: nothing to upgrade
	assert.equal(needsVocabularyDataUpgrade({}), false);
	assert.equal(needsVocabularyDataUpgrade({ vocabularyWords: 1890, waitingClicks: [] }), true);
	assert.equal(needsVocabularyDataUpgrade({ vocabularyWords: { en: 1890 }, waitingClicks: [OLD_CLICK] }), true);
	assert.equal(
		needsVocabularyDataUpgrade({ vocabularyWords: { en: 1890 }, waitingClicks: [{ language: "en", ...OLD_CLICK }] }),
		false,
	);
	assert.equal(needsVocabularyDataUpgrade({ vocabularyWords: null, waitingClicks: [] }), false);
});

test("a data.json from 1.9.1 comes out right, and the upgrade done twice changes nothing", () => {
	const old = { vocabularyWords: 1890, waitingClicks: [OLD_CLICK] };
	const upgraded = { vocabularyWords: goodCountsFrom(old.vocabularyWords), waitingClicks: waitingClicksFrom(old.waitingClicks) };
	assert.deepEqual(upgraded, { vocabularyWords: { en: 1890 }, waitingClicks: [{ language: "en", ...OLD_CLICK }] });
	// Written to data.json and read again (at the next start): the same, and no upgrade needed.
	const again = JSON.parse(JSON.stringify(upgraded)) as typeof upgraded;
	assert.equal(needsVocabularyDataUpgrade(again), false);
	assert.deepEqual(goodCountsFrom(again.vocabularyWords), upgraded.vocabularyWords);
	assert.deepEqual(waitingClicksFrom(again.waitingClicks), upgraded.waitingClicks);
});
