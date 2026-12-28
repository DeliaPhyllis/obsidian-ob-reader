// Automatic tests for vocabulary-page/word-list.ts: the Vocabulary page's rows, filters, search and
// orders (stage 5 spec §3.5, §4.2), and its choices read back from data.json.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	LEARNING_STATUSES,
	LIST_STATUSES,
	type ListChoice,
	changedCount,
	clickedRow,
	rowNow,
	sameRowText,
	shortcutTicks,
	naturalOrder,
	tickedSummary,
	vocabularyPageFrom,
	withTick,
	wordRow,
	wordRows,
} from "../src/vocabulary-page/word-list.ts";
import type { SavedStatus, VocabularyEntry } from "../src/words/vocabulary.ts";
import { ENGLISH, GERMAN } from "../src/language-records.ts";

function entry(word: string, status: SavedStatus, facts: Partial<VocabularyEntry> = {}): VocabularyEntry {
	return { word, status, added: "2026-12-01", statusChanged: "2026-12-01", lastReviewed: "", sentences: [], meanings: [], ownCells: [], ...facts };
}

const ALL: ListChoice = { language: "en", statuses: LIST_STATUSES, ...naturalOrder("unchanged"), search: "" };

const words = (entries: VocabularyEntry[], choice: Partial<ListChoice> = {}) =>
	wordRows(entries, { ...ALL, ...(choice.order ? naturalOrder(choice.order) : {}), ...choice }).map((row) => row.word);

// --- Rows ---

test("a row: all Meanings, the first saved Sentence, the Status", () => {
	const monat = entry("monat", "learning-1", {
		meanings: ["n. month", "my own meaning"],
		sentences: [
			{ sentence: "Seit einem Monat wohne ich in Berlin.", text: "Cafe.epub" },
			{ sentence: "Ein Monat ist lang.", text: "Cafe.epub" },
		],
	});
	assert.deepEqual(wordRow(monat), {
		word: "monat",
		status: "learning-1",
		meanings: ["n. month", "my own meaning"],
		sentence: "Seit einem Monat wohne ich in Berlin.",
		textPath: "Cafe.epub",
		book: "",
	});
	assert.deepEqual(wordRow(entry("the", "known")), { word: "the", status: "known", meanings: [], sentence: "", textPath: "", book: "" });
});

// --- Step 5: the chosen book's Sentence (spec §4.3) ---

test("with a book chosen, a row shows the first Sentence from it, on the card too; else the first saved one", () => {
	const sentences = [
		{ sentence: "Ein Monat ist lang.", text: "Other.md" },
		{ sentence: "Seit einem Monat wohne ich in Berlin.", text: "Cafe.epub" },
		{ sentence: "Der Monat war kalt.", text: "Cafe.epub" },
	];
	const monat = entry("monat", "learning-1", { sentences });
	const [row] = wordRows([monat], { ...ALL, language: "de", book: "Cafe.epub" });
	assert.ok(row);
	assert.deepEqual([row.sentence, row.textPath], ["Seit einem Monat wohne ich in Berlin.", "Cafe.epub"]);
	assert.equal(clickedRow(row, GERMAN).textPath, "Cafe.epub");
	assert.equal(wordRow(monat, "Not saved from.epub").sentence, "Ein Monat ist lang.");
	// The row made again after a change keeps the book's Sentence, and falls back when it's deleted.
	assert.equal(rowNow(row, { ...monat, status: "learning-2" }).sentence, "Seit einem Monat wohne ich in Berlin.");
	assert.equal(rowNow(row, { ...monat, sentences: sentences.slice(0, 1) }).sentence, "Ein Monat ist lang.");
});

// --- Step 4: a row's Word on the Word card (spec §6) ---

test("clickedRow: the row's Sentence, its Text, the Word as written there, and its own language", () => {
	const sentences = [
		{ sentence: "Seit einem Monat wohne ich in Berlin.", text: "Cafe.epub" },
		{ sentence: "Ein Monat ist lang.", text: "Other.md" },
	];
	assert.deepEqual(clickedRow(wordRow(entry("monat", "learning-1", { sentences })), GERMAN), {
		word: "monat",
		written: "Monat",
		sentence: "Seit einem Monat wohne ich in Berlin.",
		textPath: "Cafe.epub",
		fromList: { language: "de" },
	});
});

test("clickedRow: without a Sentence it's empty, and only a German noun gets its capital", () => {
	const known = (word: string, meanings: string[]) => wordRow(entry(word, "known", { meanings }));
	const haus = clickedRow(known("haus", ["n. house"]), GERMAN);
	assert.deepEqual([haus.written, haus.sentence, haus.textPath], ["Haus", "", ""]);
	assert.equal(clickedRow(known("gehen", ["v. to go"]), GERMAN).written, "gehen");
	assert.equal(clickedRow(known("house", ["n. 房子"]), ENGLISH).written, "house");
});

test("clickedRow: 🌐 has nothing to translate, so the card has no Sentence part", () => {
	assert.equal("translate" in clickedRow(wordRow(entry("the", "known")), ENGLISH), false);
});

test("sameRowText: a Status alone doesn't make a row's words different", () => {
	const before = wordRow(entry("stiff", "learning-1", { meanings: ["adj. 坚硬的"] }));
	assert.equal(sameRowText(before, wordRow(entry("stiff", "known", { meanings: ["adj. 坚硬的"] }))), true);
	assert.equal(sameRowText(before, wordRow(entry("stiff", "learning-1", { meanings: ["adj. 坚硬的", "adj. 僵硬的"] }))), false);
});

test("a row's Meanings are its own: a later change in the Vocabulary doesn't change them unseen", () => {
	const stiff = entry("stiff", "learning-1", { meanings: ["adj. 坚硬的"] });
	const before = wordRow(stiff);
	stiff.meanings.push("adj. 僵硬的");
	assert.equal(sameRowText(before, wordRow(stiff)), false);
});

test("rowNow: a Word that is New now keeps its row's words", () => {
	const before = wordRow(entry("stiff", "learning-1", { meanings: ["adj. 坚硬的"] }));
	assert.deepEqual(rowNow(before, undefined), { ...before, status: "new" });
	assert.equal(rowNow(before, entry("stiff", "learning-2")).status, "learning-2");
});

test("changedCount: another Status than at first; put back isn't counted; New is", () => {
	const row = (status: SavedStatus) => wordRow(entry("a", status));
	const first = ["learning-1", "learning-1", "known"] as const;
	assert.equal(changedCount([row("learning-1"), row("learning-1"), row("known")], first), 0);
	assert.equal(changedCount([row("learning-2"), row("learning-1"), row("ignored")], first), 2);
	assert.equal(changedCount([rowNow(row("learning-1"), undefined), row("learning-1"), row("known")], first), 1);
	assert.equal(changedCount([], []), 0);
});

// --- Statuses ---

test("only Words with a ticked Status; none ticked: no Words", () => {
	const all = [entry("a", "learning-1"), entry("b", "learning-3"), entry("c", "known"), entry("d", "ignored")];
	assert.deepEqual(words(all), ["a", "b", "c", "d"]);
	assert.deepEqual(words(all, { statuses: LEARNING_STATUSES }), ["a", "b"]);
	assert.deepEqual(words(all, { statuses: ["ignored", "known"] }), ["c", "d"]);
	assert.deepEqual(words(all, { statuses: [] }), []);
});

test("ticking keeps the box's order", () => {
	assert.deepEqual(withTick(["known"], "learning-2", true), ["learning-2", "known"]);
	assert.deepEqual(withTick(LEARNING_STATUSES, "learning-1", false), ["learning-2", "learning-3"]);
	assert.deepEqual(withTick(["known"], "known", false), []);
	assert.deepEqual(withTick(["known"], "known", true), ["known"]);
});

test("what the closed Status box says", () => {
	assert.deepEqual(tickedSummary([]), { kind: "none" });
	assert.deepEqual(tickedSummary(LEARNING_STATUSES), { kind: "learning" });
	assert.deepEqual(tickedSummary(LIST_STATUSES), { kind: "all" });
	assert.deepEqual(tickedSummary(["known"]), { kind: "one", status: "known" });
	assert.deepEqual(tickedSummary(["learning-1", "learning-2"]), { kind: "some", count: 2 });
	// Three Statuses, but not the three Learning ones.
	assert.deepEqual(tickedSummary(["learning-1", "learning-2", "known"]), { kind: "some", count: 3 });
});

// --- Orders ---

test("Longest without a Status change: oldest first; the same day keeps the file's order", () => {
	const all = [
		entry("zebra", "learning-1", { statusChanged: "2026-12-16" }),
		entry("late", "learning-1", { statusChanged: "2026-12-18" }),
		entry("apple", "learning-1", { statusChanged: "2026-12-16" }),
		entry("old", "learning-1", { statusChanged: "2026-11-28" }),
	];
	assert.deepEqual(words(all), ["old", "zebra", "apple", "late"]);
});

test("Newest added: newest first; the same day keeps the file's order", () => {
	const all = [
		entry("zebra", "learning-1", { added: "2026-12-16" }),
		entry("old", "learning-1", { added: "2026-11-28" }),
		entry("late", "learning-1", { added: "2026-12-18" }),
		entry("apple", "learning-1", { added: "2026-12-16" }),
	];
	assert.deepEqual(words(all, { order: "added" }), ["late", "zebra", "apple", "old"]);
});

test("a date that can't be read goes last, in both date orders", () => {
	const all = [
		entry("empty", "learning-1", { added: "", statusChanged: "" }),
		entry("odd", "learning-1", { added: "last week", statusChanged: "last week" }),
		entry("dated", "learning-1"),
	];
	assert.deepEqual(words(all), ["dated", "empty", "odd"]);
	assert.deepEqual(words(all, { order: "added" }), ["dated", "empty", "odd"]);
});

test("A–Z follows the language's alphabet", () => {
	const german = [entry("zeit", "known"), entry("ähnlich", "known"), entry("apfel", "known")];
	assert.deepEqual(words(german, { order: "a-z", language: "de" }), ["ähnlich", "apfel", "zeit"]);
	const danish = [entry("øl", "known"), entry("zoo", "known"), entry("arm", "known"), entry("år", "known")];
	assert.deepEqual(words(danish, { order: "a-z", language: "da" }), ["arm", "zoo", "øl", "år"]);
});

test("⇅ (release 1.14.1) turns each order round; the same day keeps the file's order, no date stays last", () => {
	const all = [
		entry("mid", "known", { added: "2026-12-05", statusChanged: "2026-12-02" }),
		entry("new", "known", { added: "2026-12-09", statusChanged: "2026-12-08" }),
		entry("odd", "known", { added: "", statusChanged: "" }),
		entry("mid2", "known", { added: "2026-12-05", statusChanged: "2026-12-02" }),
	];
	assert.deepEqual(words(all, { order: "unchanged" }), ["mid", "mid2", "new", "odd"]);
	assert.deepEqual(words(all, { order: "unchanged", descending: true }), ["new", "mid", "mid2", "odd"]);
	assert.deepEqual(words(all, { order: "added" }), ["new", "mid", "mid2", "odd"]);
	assert.deepEqual(words(all, { order: "added", descending: false }), ["mid", "mid2", "new", "odd"]);
	assert.deepEqual(words(all, { order: "a-z", descending: true }), ["odd", "new", "mid2", "mid"]);
});

test("the Vocabulary's own entries aren't reordered", () => {
	const all = [entry("b", "known"), entry("a", "known")];
	words(all, { order: "a-z" });
	assert.deepEqual(all.map((one) => one.word), ["b", "a"]);
});

// --- Search ---

test("the search looks in Words and Meanings, not in Sentences", () => {
	const all = [
		entry("stretcher", "learning-1", { meanings: ["n. 担架"] }),
		entry("paramedic", "learning-1", {
			meanings: ["n. 急救员"],
			sentences: [{ sentence: "A paramedic nearly drops the stretcher.", text: "Batman.cbz" }],
		}),
		entry("schön", "learning-1", { meanings: ["adj. beautiful"] }),
		entry("don't", "learning-1", { meanings: ["v. do not"] }),
	];
	assert.deepEqual(words(all, { search: "stretch" }), ["stretcher"]);
	assert.deepEqual(words(all, { search: "担架" }), ["stretcher"]);
	assert.deepEqual(words(all, { search: " SCHON " }), ["schön"]);
	assert.deepEqual(words(all, { search: "don’t" }), ["don't"]);
	assert.deepEqual(words(all, { search: "adj beau" }), ["schön"]); // every word, any order
	assert.deepEqual(words(all, { search: "xyz" }), []);
	assert.equal(words(all, { search: "   " }).length, 4);
});

test("the search stays inside the ticked Statuses", () => {
	const all = [entry("stretch", "known"), entry("stretcher", "learning-1")];
	assert.deepEqual(words(all, { statuses: LEARNING_STATUSES, search: "stretch" }), ["stretcher"]);
});

// --- data.json ---

test("the page's choices: missing or wrong → the first ones", () => {
	const first = { language: "", statuses: ["learning-1", "learning-2", "learning-3"], order: "unchanged", descending: false, showMeanings: true, showArticles: true };
	assert.deepEqual(vocabularyPageFrom(undefined), first);
	assert.deepEqual(vocabularyPageFrom(null), first);
	assert.deepEqual(vocabularyPageFrom({ language: 3, statuses: "known", order: "best", showMeanings: "no", showArticles: 0 }), first);
	assert.deepEqual(vocabularyPageFrom({ statuses: ["new", "learned"] }), first);
});

test("the page's choices: what you chose comes back, also with nothing ticked", () => {
	const chosen = { language: "de", statuses: ["learning-2", "known"], order: "a-z", descending: true, showMeanings: true, showArticles: false };
	assert.deepEqual(vocabularyPageFrom(JSON.parse(JSON.stringify(chosen))), chosen);
	// Saved before ⇅ (release 1.14.1), or wrong: the order's natural direction.
	assert.equal(vocabularyPageFrom({ order: "added" }).descending, true);
	assert.equal(vocabularyPageFrom({ order: "a-z", descending: "yes" }).descending, false);
	assert.deepEqual(vocabularyPageFrom({ statuses: [] }).statuses, []);
	assert.deepEqual(vocabularyPageFrom({ statuses: ["known", "new", "learning-1"] }).statuses, ["learning-1", "known"]);
});

test("All and All Learning (release 1.14.1): exactly that group; a second click, nothing", () => {
	assert.deepEqual(shortcutTicks(["known"], LIST_STATUSES), LIST_STATUSES);
	assert.deepEqual(shortcutTicks([], LEARNING_STATUSES), LEARNING_STATUSES);
	assert.deepEqual(shortcutTicks(LIST_STATUSES, LIST_STATUSES), []);
	assert.deepEqual(shortcutTicks(LEARNING_STATUSES, LEARNING_STATUSES), []);
	// Not exactly that group: it's ticked first, and the others are unticked.
	assert.deepEqual(shortcutTicks(["learning-3", "known"], LEARNING_STATUSES), LEARNING_STATUSES);
	assert.deepEqual(shortcutTicks(LIST_STATUSES, LEARNING_STATUSES), LEARNING_STATUSES);
	assert.deepEqual(shortcutTicks(["learning-1", "learning-2", "known"], LEARNING_STATUSES), LEARNING_STATUSES);
	assert.deepEqual(shortcutTicks(LEARNING_STATUSES, LIST_STATUSES), LIST_STATUSES);
});
