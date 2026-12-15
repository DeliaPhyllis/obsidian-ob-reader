// Automatic tests for page-bookmarks.ts: page bookmarks (stage 4.8 spec §6): "this page has one",
// add and remove with 🔖, book order, rename, ✕, where a click goes (.txt stamps), the first words,
// and reading the list from Files.json. CFIs are compared with foliate's own code, as in Ob Reader.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	type PageBookmark,
	type PageOnScreen,
	bookmarkKey,
	bookmarkTarget,
	bookmarksOnPage,
	firstWords,
	pageBookmarksFrom,
	removePageBookmark,
	renamePageBookmark,
	sortPageBookmarks,
	togglePageBookmark,
} from "../src/records/page-bookmarks.ts";
import { compare } from "../src/vendor/foliate-js/epubcfi.js";

const compareCfi = (a: string, b: string) => {
	try {
		return compare(a, b);
	} catch {
		return Number.NaN;
	}
};

// Chapter 3's page: from paragraph 10 to paragraph 14 of section 14.
const PAGE: PageOnScreen = { kind: "book", start: "epubcfi(/6/14!/4/2/10/1:0)", end: "epubcfi(/6/14!/4/2/14/1:20)" };

function bookmark(place: Partial<PageBookmark>, label = "x", added = "2026-12-15T10:00"): PageBookmark {
	return { label, added, ...place };
}

test("a book's page has a page bookmark from its start (included) to its end (not included)", () => {
	const atStart = bookmark({ cfi: "epubcfi(/6/14!/4/2/10/1:0)" });
	const inside = bookmark({ cfi: "epubcfi(/6/14!/4/2/12/1:5)" });
	const atEnd = bookmark({ cfi: "epubcfi(/6/14!/4/2/14/1:20)" });
	const before = bookmark({ cfi: "epubcfi(/6/12!/4/2/40/1:0)" });
	const after = bookmark({ cfi: "epubcfi(/6/16!/4/2/2/1:0)" });
	assert.deepEqual(bookmarksOnPage([before, atStart, inside, atEnd, after], PAGE, compareCfi), [atStart, inside]);
});

test("a comic's or PDF's page bookmark is on the page or pages on screen", () => {
	const twelve = bookmark({ page: 12 });
	const thirteen = bookmark({ page: 13 });
	assert.deepEqual(bookmarksOnPage([twelve, thirteen], { kind: "pages", first: 12, last: 12 }, compareCfi), [twelve]);
	assert.deepEqual(bookmarksOnPage([twelve, thirteen], { kind: "pages", first: 12, last: 13 }, compareCfi), [twelve, thirteen]);
	// A book's page never matches a page number, and the other way round.
	assert.deepEqual(bookmarksOnPage([twelve], PAGE, compareCfi), []);
	assert.deepEqual(bookmarksOnPage([bookmark({ cfi: PAGE.kind === "book" ? PAGE.start : "" })], { kind: "pages", first: 1, last: 99 }, compareCfi), []);
});

test("a .txt page bookmark counts only while its stamps match the text", () => {
	const stamps = { rule: "en-0", size: 1000, changed: 5 };
	const txt = bookmark({ cfi: "epubcfi(/6/14!/4/2/12/1:5)", fraction: 0.4, ...stamps });
	assert.equal(bookmarksOnPage([txt], { ...PAGE, stamps } as PageOnScreen, compareCfi).length, 1);
	assert.equal(bookmarksOnPage([txt], { ...PAGE, stamps: { ...stamps, size: 1001 } } as PageOnScreen, compareCfi).length, 0);
	// Where a click goes: its CFI while the stamps match, else its fraction.
	assert.deepEqual(bookmarkTarget(txt, stamps), { cfi: txt.cfi });
	assert.deepEqual(bookmarkTarget(txt, { ...stamps, changed: 6 }), { fraction: 0.4 });
	assert.deepEqual(bookmarkTarget(bookmark({ page: 40, fraction: 0.08 })), { page: 40 });
	assert.deepEqual(bookmarkTarget(bookmark({ cfi: "epubcfi(/6/2!/4/1:0)" })), { cfi: "epubcfi(/6/2!/4/1:0)" });
});

test("a CFI that can't be read is never on the page", () => {
	assert.deepEqual(bookmarksOnPage([bookmark({ cfi: "epubcfi(broken" })], PAGE, compareCfi), []);
});

test("🔖 adds one on a page with none, in book order, and removes the ones on a page that has some", () => {
	const late = bookmark({ cfi: "epubcfi(/6/20!/4/2/1:0)", fraction: 0.6 }, "late");
	const early = bookmark({ cfi: "epubcfi(/6/4!/4/2/1:0)", fraction: 0.1 }, "early");
	const here = bookmark({ cfi: "epubcfi(/6/14!/4/2/10/1:0)", fraction: 0.3 }, "here");
	const first = togglePageBookmark([late, early], PAGE, here, compareCfi);
	assert.equal(first.added, true);
	assert.deepEqual(first.list.map((b) => b.label), ["early", "here", "late"]);
	const second = togglePageBookmark(first.list, PAGE, bookmark({ cfi: "epubcfi(/6/14!/4/2/12/1:0)", fraction: 0.31 }), compareCfi);
	assert.equal(second.added, false);
	assert.deepEqual(second.list.map((b) => b.label), ["early", "late"]);
});

test("book order: by page, else by fraction; the same place: the older first", () => {
	const list = sortPageBookmarks([
		bookmark({ page: 40 }, "40"),
		bookmark({ page: 3 }, "3"),
		bookmark({ fraction: 0.5 }, "half", "2026-12-15T10:05"),
		bookmark({ fraction: 0.5 }, "half older", "2026-12-15T10:01"),
		bookmark({ fraction: 0.1 }, "tenth"),
	]);
	assert.deepEqual(list.map((b) => b.label), ["tenth", "half older", "half", "3", "40"]);
});

test("rename and remove find a page bookmark by its place", () => {
	const a = bookmark({ cfi: "epubcfi(/6/4!/4/2/1:0)" }, "Chapter 1 · 'Alice was…'");
	const b = bookmark({ page: 12 }, "Page 12");
	const renamed = renamePageBookmark([a, b], bookmarkKey(a), "  The   rabbit hole ");
	assert.deepEqual(renamed.map((x) => x.label), ["The rabbit hole", "Page 12"]);
	assert.equal(a.label, "Chapter 1 · 'Alice was…'", "the old list isn't changed");
	assert.deepEqual(renamePageBookmark([a, b], bookmarkKey(b), "   ").map((x) => x.label), [a.label, "Page 12"], "an empty name keeps the old one");
	assert.deepEqual(removePageBookmark([a, b], bookmarkKey(b)), [a]);
	assert.equal(bookmarkKey(b), "page:12");
});

test("the first words: one space, about 40 letters, cut at a space, … when cut", () => {
	assert.equal(firstWords("  “What IS a\n Caucus-race?” said Alice  "), "“What IS a Caucus-race?” said Alice");
	assert.equal(
		firstWords("Alice was beginning to get very tired of sitting by her sister on the bank"),
		"Alice was beginning to get very tired of…",
	);
	// Chinese letters count as two: about 20 of them.
	assert.equal(firstWords("中世纪的欧洲是一个漫长而复杂的历史时期，从西罗马帝国灭亡开始"), "中世纪的欧洲是一个漫长而复杂的历史时期…");
	// A long word with no space in its second half is cut in the word.
	assert.equal(firstWords("a " + "b".repeat(60)), "a " + "b".repeat(38) + "…");
	assert.equal(firstWords(""), "");
});

test("the list from Files.json: entries it can't use are left out, others kept as they are", () => {
	const list = pageBookmarksFrom([
		{ cfi: "epubcfi(/6/4!/4/2/1:0)", fraction: 0.1, label: "A", added: "2026-12-15T10:00", note: "kept" },
		{ page: 12, fraction: 0.025, label: "Page 12", added: "2026-12-15T10:01" },
		{ page: "12", label: "page as text" }, // no place left: out
		{ cfi: "not a cfi", fraction: 2, label: "nothing" }, // no place left: out
		{ page: 3 }, // no label: out
		"text",
		{ fraction: 0.5, label: "no date" },
	]);
	assert.deepEqual(list, [
		{ cfi: "epubcfi(/6/4!/4/2/1:0)", fraction: 0.1, label: "A", added: "2026-12-15T10:00", note: "kept" },
		{ page: 12, fraction: 0.025, label: "Page 12", added: "2026-12-15T10:01" },
		{ fraction: 0.5, label: "no date", added: "" },
	]);
	assert.equal(pageBookmarksFrom({ page: 1 }), undefined);
});
