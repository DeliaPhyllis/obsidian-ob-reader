// Tests for ☰'s foldable Contents (src/views/contents-rows.ts, stage 5 step 5a).

import { test } from "node:test";
import assert from "node:assert/strict";
import type { ContentsItem } from "../src/books/foliate.ts";
import { type ContentsFolds, anyOpen, contentsRows, contentsWidth, contentsWidthFrom, foldAllClicked, foldClicked, listScroll, newFolds } from "../src/views/contents-rows.ts";

const line = (label: string, ...children: ContentsItem[]): ContentsItem => ({ label, href: label, children });

// A book with four levels, like a collected edition; two lines have the same name.
const BOOK = [
	line("Cover"),
	line("Volume 1", line("Book 15", line("Tang", line("Taizong"))), line("Book 16", line("Notes"))),
	line("Volume 2", line("Book 17", line("Notes"))),
];
const find = (name: string, list = BOOK): ContentsItem | undefined =>
	list.flatMap((item) => [item, find(name, item.children)]).find((item) => item?.label === name);
const rowsAt = (name: string | null, folds: ContentsFolds = newFolds()) => {
	const here = name === null ? undefined : find(name);
	return contentsRows(BOOK, (item) => item === here, folds);
};
const shown = (rows: ReturnType<typeof rowsAt>) => rows.map((row) => row.item.label);
const row = (rows: ReturnType<typeof rowsAt>, name: string) => rows.find((entry) => entry.item.label === name)!;

test("at first only the branch you're reading is open", () => {
	const rows = rowsAt("Taizong");
	assert.deepEqual(shown(rows), ["Cover", "Volume 1", "Book 15", "Tang", "Taizong", "Book 16", "Volume 2"]);
	assert.deepEqual(rows.map((entry) => entry.depth), [0, 0, 1, 2, 3, 1, 0]);
	assert.deepEqual(rows.filter((entry) => entry.marked).map((entry) => entry.item.label), ["Taizong"]);
});

test("before the first line everything is folded, and nothing is marked", () => {
	const rows = rowsAt(null);
	assert.deepEqual(shown(rows), ["Cover", "Volume 1", "Volume 2"]);
	assert.equal(rows.some((entry) => entry.marked), false);
});

test("a line you're in is open too, so its own lines show", () => {
	assert.deepEqual(shown(rowsAt("Volume 2")), ["Cover", "Volume 1", "Volume 2", "Book 17"]);
});

test("only a line with lines under it has an arrow", () => {
	const rows = rowsAt("Taizong");
	assert.equal(row(rows, "Cover").foldable, false);
	assert.equal(row(rows, "Taizong").foldable, false);
	assert.equal(row(rows, "Book 16").foldable, true);
	assert.equal(row(rows, "Book 16").open, false);
});

test("a book with one level shows every line and no arrow, whatever was folded", () => {
	const flat = [line("Chapter 1"), line("Chapter 2")];
	const folds = newFolds();
	folds.all = false;
	const rows = contentsRows(flat, (item) => item === flat[1], folds);
	assert.deepEqual(rows.map((entry) => entry.item.label), ["Chapter 1", "Chapter 2"]);
	assert.equal(rows.some((entry) => entry.foldable), false);
});

test("folding the branch you're in marks the folded line instead", () => {
	const folds = newFolds();
	foldClicked(folds, row(rowsAt("Taizong", folds), "Book 15"));
	const rows = rowsAt("Taizong", folds);
	assert.deepEqual(shown(rows), ["Cover", "Volume 1", "Book 15", "Book 16", "Volume 2"]);
	assert.deepEqual(rows.filter((entry) => entry.marked).map((entry) => entry.item.label), ["Book 15"]);
});

test("a line you opened stays open when you read on; the branch you left folds by itself", () => {
	const folds = newFolds();
	foldClicked(folds, row(rowsAt("Taizong", folds), "Volume 2"));
	assert.deepEqual(shown(rowsAt("Cover", folds)), ["Cover", "Volume 1", "Volume 2", "Book 17"]);
});

test("Fold all folds everything, your clicks too; then the button unfolds everything", () => {
	const folds = newFolds();
	foldClicked(folds, row(rowsAt("Taizong", folds), "Volume 2"));
	foldAllClicked(folds, rowsAt("Taizong", folds));
	assert.deepEqual(shown(rowsAt("Taizong", folds)), ["Cover", "Volume 1", "Volume 2"]);
	assert.equal(row(rowsAt("Taizong", folds), "Volume 1").marked, true);
	assert.equal(anyOpen(rowsAt("Taizong", folds)), false);
	foldAllClicked(folds, rowsAt("Taizong", folds));
	assert.equal(rowsAt("Taizong", folds).length, 10);
	foldClicked(folds, row(rowsAt("Taizong", folds), "Volume 1"));
	assert.deepEqual(shown(rowsAt("Taizong", folds)), ["Cover", "Volume 1", "Volume 2", "Book 17", "Notes"]);
});

test("two lines with the same name fold apart (the key is the place, not the name)", () => {
	const folds = newFolds();
	folds.all = true;
	const keys = rowsAt(null, folds).filter((entry) => entry.item.label === "Notes").map((entry) => entry.key);
	assert.deepEqual(keys, ["1.1.0", "2.0.0"]);
});

test("the list's width: not under 180, and the page keeps 400", () => {
	assert.equal(contentsWidth(300.4, 1200), 300);
	assert.equal(contentsWidth(20, 1200), 180);
	assert.equal(contentsWidth(1100, 1200), 800);
	assert.equal(contentsWidth(900, 700), 300);
});

test("the saved width: only a usable number", () => {
	assert.equal(contentsWidthFrom(260.6), 261);
	for (const bad of [undefined, null, "300", Number.NaN, 0, -5, 90]) assert.equal(contentsWidthFrom(bad), null);
});

test("the list scrolls to the marked line first, then only when you move out of sight", () => {
	const folds = newFolds();
	assert.equal(listScroll(folds, "5", { top: 500, height: 20 }, 100), 460);
	folds.scrollTop = 460;
	// The same line, but you scrolled the list yourself: it stays where you left it.
	folds.scrollTop = 0;
	assert.equal(listScroll(folds, "5", { top: 500, height: 20 }, 100), 0);
	// The next line is out of sight: it comes to the middle. A line in sight: nothing moves.
	assert.equal(listScroll(folds, "6", { top: 520, height: 20 }, 100), 480);
	folds.scrollTop = 480;
	assert.equal(listScroll(folds, "7", { top: 540, height: 20 }, 100), 480);
	// Nothing marked: it stays.
	assert.equal(listScroll(folds, "", null, 100), 480);
});
