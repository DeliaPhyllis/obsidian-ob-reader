// Automatic tests for undo.ts: stacked Undo messages, and the safe rule (spec §7).

import { test } from "node:test";
import assert from "node:assert/strict";
import { UndoList } from "../src/words/undo.ts";

test("an action can be undone once", () => {
	const list = new UndoList<string>();
	const { id } = list.offer("finish page 1", ["cat", "dog"]);
	assert.equal(list.take(id), "finish page 1");
	assert.equal(list.take(id), null); // a second click does nothing
});

test("messages stack: each Undo undoes its own action, in any order", () => {
	const list = new UndoList<string>();
	const first = list.offer("finish page 1", ["cat", "dog"]);
	const second = list.offer("finish page 2", ["bread", "milk"]);
	assert.deepEqual(second.blocked, []); // no shared Words: nothing turns grey
	assert.equal(list.take(first.id), "finish page 1");
	assert.equal(list.take(second.id), "finish page 2");
});

test("a newer action on the same Word turns the older Undo grey", () => {
	const list = new UndoList<string>();
	const finish = list.offer("finish: cat Known", ["cat", "dog"]); // A
	const removeCat = list.offer("cat is New", ["cat"]); // B
	assert.deepEqual(removeCat.blocked, [finish.id]);
	assert.equal(list.take(finish.id), null); // A can't bring "cat" back wrong
	assert.equal(list.take(removeCat.id), "cat is New"); // B still works
	assert.equal(list.take(finish.id), null); // and A stays grey after B is undone
});

test("only the older actions that share a Word are blocked", () => {
	const list = new UndoList<string>();
	const a = list.offer("a", ["cat"]);
	const b = list.offer("b", ["bread"]);
	const c = list.offer("c", ["cat", "milk"]);
	assert.deepEqual(c.blocked, [a.id]);
	assert.equal(list.take(b.id), "b");
	assert.equal(list.take(c.id), "c");
});

test("a Status button on the Word card blocks older actions on that Word too", () => {
	const list = new UndoList<string>();
	const finish = list.offer("finish", ["cat", "dog"]);
	assert.deepEqual(list.touch(["dog"]), [finish.id]);
	assert.deepEqual(list.touch(["dog"]), []); // already grey: not counted twice
	assert.equal(list.take(finish.id), null);
	assert.deepEqual(list.touch(["shop"]), []); // a Word no action changed
});

test("when a message's time is up, its action can't be undone, and others stay", () => {
	const list = new UndoList<string>();
	const first = list.offer("finish page 1", ["cat"]);
	const second = list.offer("shop is New", ["shop"]);
	list.forget(first.id);
	assert.equal(list.take(first.id), null);
	assert.equal(list.take(second.id), "shop is New");
});

test("a forgotten action can't be blocked any more", () => {
	const list = new UndoList<string>();
	const first = list.offer("finish", ["cat"]);
	list.forget(first.id);
	assert.deepEqual(list.offer("cat is New", ["cat"]).blocked, []);
});
