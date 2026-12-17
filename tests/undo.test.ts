// Automatic tests for undo.ts: stacked Undo messages, and the safe rule (spec §7).
// Since stage 11 step 3 (spec §4.2) each action carries its language ("en"): the old tests are English's.

import { test } from "node:test";
import assert from "node:assert/strict";
import { UndoList } from "../src/words/undo.ts";

test("an action can be undone once", () => {
	const list = new UndoList<string>();
	const { id } = list.offer("finish page 1", "en", ["cat", "dog"]);
	assert.equal(list.take(id), "finish page 1");
	assert.equal(list.take(id), null); // a second click does nothing
});

test("messages stack: each Undo undoes its own action, in any order", () => {
	const list = new UndoList<string>();
	const first = list.offer("finish page 1", "en", ["cat", "dog"]);
	const second = list.offer("finish page 2", "en", ["bread", "milk"]);
	assert.deepEqual(second.blocked, []); // no shared Words: nothing turns grey
	assert.equal(list.take(first.id), "finish page 1");
	assert.equal(list.take(second.id), "finish page 2");
});

test("a newer action on the same Word turns the older Undo grey", () => {
	const list = new UndoList<string>();
	const finish = list.offer("finish: cat Known", "en", ["cat", "dog"]); // A
	const removeCat = list.offer("cat is New", "en", ["cat"]); // B
	assert.deepEqual(removeCat.blocked, [finish.id]);
	assert.equal(list.take(finish.id), null); // A can't bring "cat" back wrong
	assert.equal(list.take(removeCat.id), "cat is New"); // B still works
	assert.equal(list.take(finish.id), null); // and A stays grey after B is undone
});

test("only the older actions that share a Word are blocked", () => {
	const list = new UndoList<string>();
	const a = list.offer("a", "en", ["cat"]);
	const b = list.offer("b", "en", ["bread"]);
	const c = list.offer("c", "en", ["cat", "milk"]);
	assert.deepEqual(c.blocked, [a.id]);
	assert.equal(list.take(b.id), "b");
	assert.equal(list.take(c.id), "c");
});

test("a Status button on the Word card blocks older actions on that Word too", () => {
	const list = new UndoList<string>();
	const finish = list.offer("finish", "en", ["cat", "dog"]);
	assert.deepEqual(list.touch("en", ["dog"]), [finish.id]);
	assert.deepEqual(list.touch("en", ["dog"]), []); // already grey: not counted twice
	assert.equal(list.take(finish.id), null);
	assert.deepEqual(list.touch("en", ["shop"]), []); // a Word no action changed
});

test("when a message's time is up, its action can't be undone, and others stay", () => {
	const list = new UndoList<string>();
	const first = list.offer("finish page 1", "en", ["cat"]);
	const second = list.offer("shop is New", "en", ["shop"]);
	list.forget(first.id);
	assert.equal(list.take(first.id), null);
	assert.equal(list.take(second.id), "shop is New");
});

test("a forgotten action can't be blocked any more", () => {
	const list = new UndoList<string>();
	const first = list.offer("finish", "en", ["cat"]);
	list.forget(first.id);
	assert.deepEqual(list.offer("cat is New", "en", ["cat"]).blocked, []);
});

// Stage 11 step 3 (spec §4.2): the same spelling in two languages is two different Words.
test("a change of English \"die\" never greys out an undo of German \"die\"", () => {
	const list = new UndoList<string>();
	const german = list.offer("die is New (German)", "de", ["die", "haus"]);
	assert.deepEqual(list.touch("en", ["die"]), []); // English "die" marked Known on the card
	assert.deepEqual(list.offer("finish (English)", "en", ["die", "cat"]).blocked, []);
	assert.equal(list.take(german.id), "die is New (German)"); // still works
});

test("in its own language the safe rule works as before", () => {
	const list = new UndoList<string>();
	const english = list.offer("finish (English)", "en", ["die", "cat"]);
	const german = list.offer("finish (German)", "de", ["die"]);
	assert.deepEqual(list.touch("de", ["die"]), [german.id]); // only German's
	assert.equal(list.take(german.id), null);
	assert.deepEqual(list.offer("cat is New", "en", ["cat"]).blocked, [english.id]);
	assert.equal(list.take(english.id), null);
});
