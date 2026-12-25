// Automatic tests for sentence-list.ts: the rules for a Word's Sentences (step 12, spec §5.4).
// Run them with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	type SavedSentence,
	MAX_SENTENCES,
	addState,
	renamedPath,
	sameSentence,
	statusSavesSentence,
	textName,
	withRenamedText,
	withSentence,
	withoutSentence,
} from "../src/words/sentence-list.ts";
import { Vocabulary } from "../src/words/vocabulary.ts";
import { BOOK_ENDINGS } from "../src/books/book-types.ts";

const one = (sentence: string, text = "Sample Texts/a.md"): SavedSentence => ({ sentence, text });
const five = ["One.", "Two.", "Three.", "Four.", "Five."].map((sentence) => one(sentence));

// --- The limit: 5 ---

test("a Word keeps up to 5 Sentences, and a 6th isn't added", () => {
	assert.equal(MAX_SENTENCES, 5);
	assert.equal(withSentence(five.slice(0, 4), one("Five."))?.length, 5);
	assert.equal(withSentence(five, one("Six.")), null);
});

test("what the card shows for the sentence you're reading", () => {
	assert.equal(addState([], "They run a shop."), "can-add");
	assert.equal(addState([one("They run a shop.")], "They run a shop."), "saved");
	assert.equal(addState(five, "Six."), "full");
	// Already one of the 5: nothing to say, not "full".
	assert.equal(addState(five, "Three."), "saved");
	assert.equal(addState([], "  "), "none");
});

test("a new Sentence goes at the end (oldest first), and the old list isn't changed", () => {
	const before = [one("One.")];
	const after = withSentence(before, one("Two.", "b.md"));
	assert.deepEqual(after, [one("One."), one("Two.", "b.md")]);
	assert.deepEqual(before, [one("One.")]);
});

// --- Duplicates ---

test("the same sentence isn't saved twice, even from another Text", () => {
	assert.equal(withSentence([one("They run a shop.", "a.md")], one("They run a shop.", "b.md")), null);
});

test("spaces and the quote style don't make a sentence different; capitals do", () => {
	assert.ok(sameSentence("Don’t  run.", "Don't run."));
	assert.ok(sameSentence("“Run!” she said.", '"Run!" she said.'));
	assert.ok(!sameSentence("They run.", "they run."));
});

// --- Deleting ---

test("× deletes one Sentence, and the ones after it move up (no gaps)", () => {
	assert.deepEqual(
		withoutSentence(five, 1)?.map((saved) => saved.sentence),
		["One.", "Three.", "Four.", "Five."],
	);
	assert.equal(withoutSentence(five, 5), null);
	assert.equal(withoutSentence(five, -1), null);
	assert.equal(five.length, 5); // the old list isn't changed
});

test("after deleting one of 5, a new one can be added again", () => {
	const four = withoutSentence(five, 0) ?? [];
	assert.equal(addState(four, "Six."), "can-add");
});

// --- Renaming and moving a Text ---

test("a renamed Text: its own path changes", () => {
	assert.equal(renamedPath("Sample Texts/a.md", "Sample Texts/a.md", "Sample Texts/b.md"), "Sample Texts/b.md");
	assert.equal(renamedPath("Sample Texts/a.md", "Sample Texts/a.md", "Reading/a.md"), "Reading/a.md");
});

test("a renamed folder: every Text inside it moves too", () => {
	assert.equal(renamedPath("Sample Texts/x/a.md", "Sample Texts", "Old Texts"), "Old Texts/x/a.md");
});

test("other Texts don't change, even with a name that starts the same way", () => {
	assert.equal(renamedPath("Sample Texts 2/a.md", "Sample Texts", "Old Texts"), "Sample Texts 2/a.md");
	assert.equal(renamedPath("Sample Texts/ab.md", "Sample Texts/a.md", "b.md"), "Sample Texts/ab.md");
});

test("a rename changes only the Sentences from that Text", () => {
	const list = [one("One.", "a.md"), one("Two.", "b.md")];
	assert.deepEqual(withRenamedText(list, "a.md", "c.md"), [one("One.", "c.md"), one("Two.", "b.md")]);
	assert.equal(withRenamedText(list, "z.md", "c.md"), null);
});

// --- Status buttons that also save the sentence (choice C, step 12) ---

test("the first save of a New Word saves the sentence, with any Status", () => {
	assert.equal(statusSavesSentence("new", "learning-1", 0), true);
	assert.equal(statusSavesSentence("new", "known", 0), true);
	assert.equal(statusSavesSentence("new", "ignored", 0), true);
});

test("a saved Word with no Sentences, moved to Learning 1–3, gets the sentence", () => {
	assert.equal(statusSavesSentence("known", "learning-1", 0), true);
	assert.equal(statusSavesSentence("ignored", "learning-3", 0), true);
	assert.equal(statusSavesSentence("learning-1", "learning-2", 0), true);
});

test("nothing extra: a Word that has Sentences, or a move to Known, Ignored or New", () => {
	assert.equal(statusSavesSentence("known", "learning-1", 1), false);
	assert.equal(statusSavesSentence("learning-1", "known", 0), false);
	assert.equal(statusSavesSentence("known", "ignored", 0), false);
	assert.equal(statusSavesSentence("known", "new", 0), false);
});

test("stage 5: from the Vocabulary page's list, only a New Word gets the row's Sentence (back)", () => {
	assert.equal(statusSavesSentence("known", "learning-1", 0, true), false, "a Sentence you deleted doesn't come back by itself");
	assert.equal(statusSavesSentence("new", "learning-1", 0, true), true);
	assert.equal(statusSavesSentence("learning-1", "new", 1, true), false);
});

test("stage 5: an empty sentence is never saved, and a Text without one neither", () => {
	const vocabulary = new Vocabulary();
	vocabulary.setStatus("haus", "known", "2026-12-25");
	const before = vocabulary.toCsv();
	assert.equal(vocabulary.addSentence("haus", one("", "")), false);
	assert.equal(vocabulary.addSentence("haus", one("  ", "Cafe.epub")), false);
	assert.equal(vocabulary.toCsv(), before);
	assert.equal(renamedPath("", "Cafe.epub", "Books/Cafe.epub"), "");
});

test("the Text's name under a Sentence", () => {
	assert.equal(textName("Sample Texts/Short story.md"), "Short story");
	assert.equal(textName("Plain text.txt"), "Plain text");
});

test("stage 3: textName() drops .epub and .cbz too, and only the last ending", () => {
	assert.equal(textName("Books/The Wind in the Willows.epub"), "The Wind in the Willows");
	assert.equal(textName("Comics/Manga.CBZ"), "Manga");
	assert.equal(textName("v1.2 notes.md"), "v1.2 notes");
	assert.equal(textName("Books/Old.mobi"), "Old.mobi");
});

test("stage 3.5: textName() takes off every book file type's ending, from the one list", () => {
	for (const ending of BOOK_ENDINGS) assert.equal(textName(`Books/Emma.${ending}`), "Emma");
	assert.equal(textName("Notes/Emma.md"), "Emma");
});

// --- The same rules, in the Vocabulary (and its CSV) ---

function savedRun(): Vocabulary {
	const vocabulary = new Vocabulary();
	vocabulary.setStatus("run", "learning-1", "2026-11-27");
	return vocabulary;
}

test("× on a Sentence, then Undo: the CSV is exactly as before", () => {
	const vocabulary = savedRun();
	vocabulary.addSentence("run", one("They run a shop.", "a.md"));
	vocabulary.addSentence("run", one("Run home!", "b.md"));
	vocabulary.addMeaning("run", "vt. 经营");
	const before = vocabulary.toCsv();

	const picture = vocabulary.takePicture(["run"]);
	assert.equal(vocabulary.removeSentence("run", 0), true);
	assert.deepEqual(vocabulary.sentencesOf("run"), [one("Run home!", "b.md")]);
	vocabulary.putBack(picture);
	assert.equal(vocabulary.toCsv(), before);
});

test("a Word with no Sentences left stays saved", () => {
	const vocabulary = savedRun();
	vocabulary.addSentence("run", one("They run a shop."));
	vocabulary.removeSentence("run", 0);
	assert.equal(vocabulary.statusOf("run"), "learning-1");
	assert.equal(vocabulary.toCsv(), "Word,Status,Added,Status changed\r\nrun,Learning 1,2026-11-27,2026-11-27\r\n");
});

test("renaming a Text changes the Text column of every Word that has a Sentence from it", () => {
	const vocabulary = savedRun();
	vocabulary.setStatus("shop", "learning-2", "2026-11-27");
	vocabulary.setStatus("cat", "known", "2026-11-27");
	vocabulary.addSentence("run", one("They run a shop.", "Sample Texts/Short story.md"));
	vocabulary.addSentence("shop", one("They run a shop.", "Sample Texts/Short story.md"));
	vocabulary.addSentence("cat", one("The cat sleeps.", "Other.md"));

	assert.deepEqual(vocabulary.renameText("Sample Texts/Short story.md", "Sample Texts/A story.md"), ["run", "shop"]);
	assert.equal(vocabulary.sentencesOf("shop")[0]?.text, "Sample Texts/A story.md");
	assert.equal(vocabulary.sentencesOf("cat")[0]?.text, "Other.md");
	assert.deepEqual(vocabulary.renameText("Nothing.md", "Still nothing.md"), []);
});
