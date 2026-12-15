// Automatic tests for shelf.ts: "is this a Shelf book?", the Reading state, the shelf group's
// times, and the upgrade, once (stage 2b spec §10.1, §13, §15). Stage 4.6: books Not in this vault.

import { test } from "node:test";
import assert from "node:assert/strict";
import type { FileRecords } from "../src/records/file-records.ts";
import {
	type LoggedRow,
	AWAY_NOTE_MAX,
	SHOWN_NAME_MAX,
	addToShelf,
	awayNoteFrom,
	firstPlainViewTimes,
	groupNameFrom,
	groupOf,
	isAwayBook,
	isShelfBook,
	markCameBack,
	readingState,
	removeFromShelf,
	renameGroup,
	setAwayNote,
	setGroup,
	setReadingState,
	setShelfSize,
	setShownName,
	setTags,
	shelfGroupFrom,
	shelfTime,
	shownName,
	shownNameFrom,
	stateFromBookmarks,
	tagsOf,
	upgradeToShelf,
} from "../src/shelf/shelf.ts";

const PLAIN = "Plain view";

test("stage 4.6: Not in this vault = a shelf group and a deletedOn", () => {
	assert.equal(isAwayBook({ shelf: { added: "2026-12-04T10:31" }, deletedOn: "2026-12-05" }), true);
	assert.equal(isAwayBook({ shelf: {}, deletedOn: "2026-12-05" }), true);
	assert.equal(isAwayBook({ shelf: { added: "2026-12-04T10:31" } }), false); // a normal Shelf book
	assert.equal(isAwayBook({ reader: 3, deletedOn: "2026-12-05" }), false); // a deleted note
	assert.equal(isAwayBook(undefined), false);
});

test("stage 4.6: removing a book Not in this vault counts its 30 days from today", () => {
	const records: FileRecords = {
		"gone.cbz": { plainView: { page: 7 }, shelf: { added: "2026-12-04T10:31" }, deletedOn: "2026-11-01" },
		"only-shelf.cbz": { shelf: { added: "2026-12-04T10:31" }, deletedOn: "2026-11-01" },
	};
	assert.equal(removeFromShelf(records, "gone.cbz", "2026-12-13"), true);
	assert.deepEqual(records["gone.cbz"], { plainView: { page: 7 }, deletedOn: "2026-12-13" });
	// Nothing but the day left: still kept (its 30 days count from today), not on the Shelf.
	assert.equal(removeFromShelf(records, "only-shelf.cbz", "2026-12-13"), true);
	assert.deepEqual(records["only-shelf.cbz"], { deletedOn: "2026-12-13" });
	assert.equal(isAwayBook(records["only-shelf.cbz"]), false);
});

test("a Shelf book: a shelf group and no deletedOn", () => {
	assert.equal(isShelfBook({ shelf: { added: "2026-12-04T10:31" } }), true);
	assert.equal(isShelfBook({ shelf: {} }), true); // a bad "added" was left out: still on the Shelf
	assert.equal(isShelfBook({ shelf: { added: "2026-12-04T10:31" }, deletedOn: "2026-12-05" }), false);
	assert.equal(isShelfBook({ plainView: { fraction: 0.3 } }), false);
	assert.equal(isShelfBook(undefined), false);
});

test("the Reading state", () => {
	assert.equal(readingState({ shelf: {} }), "not-started");
	assert.equal(readingState({ shelf: {}, plainView: { fraction: 0 } }), "reading");
	assert.equal(readingState({ shelf: {}, reader: 0 }), "reading"); // the Reader's Bookmark counts too
	assert.equal(readingState({ shelf: { finished: "2026-12-20T21:05" }, plainView: { fraction: 0.4 } }), "finished");
	assert.equal(readingState({ shelf: { abandoned: "2026-12-10T08:00" } }), "abandoned"); // read on paper
});

test("shelf times: date and time on your computer's clock", () => {
	assert.equal(shelfTime(new Date(2026, 11, 4, 9, 5)), "2026-12-04T09:05");
	assert.deepEqual(shelfGroupFrom({ added: "2026-12-04T09:05", finished: "4 Dec" }), { added: "2026-12-04T09:05" });
	assert.equal(shelfGroupFrom(null), null);
	assert.equal(shelfGroupFrom(["2026-12-04T09:05"]), null);
});

test("adding a book to the Shelf, and not twice", () => {
	const records: FileRecords = { "a.epub": { language: "en" } };
	assert.equal(addToShelf(records, "a.epub", "2026-12-04T10:31"), true);
	assert.equal(addToShelf(records, "a.epub", "2026-12-05T08:00"), false);
	assert.deepEqual(records["a.epub"], { language: "en", shelf: { added: "2026-12-04T10:31" } });
	addToShelf(records, "new.cbz", "2026-12-04T10:40");
	assert.deepEqual(records["new.cbz"], { shelf: { added: "2026-12-04T10:40" } });
});

test("removing a book takes only its shelf group", () => {
	const records: FileRecords = {
		"a.epub": {
			language: "en",
			plainView: { fraction: 0.4 },
			shelf: { added: "2026-12-04T10:31", finished: "2026-12-20T21:05" },
		},
		"never-opened.cbz": { shelf: { added: "2026-12-04T10:40" } },
		"not-on-shelf.txt": { language: "en" },
	};
	assert.equal(removeFromShelf(records, "a.epub", "2026-12-13"), true);
	assert.deepEqual(records["a.epub"], { language: "en", plainView: { fraction: 0.4 } });
	assert.equal(isShelfBook(records["a.epub"]), false);
	// Imported again: its Bookmark is still there, the date added is new, Finished doesn't come back.
	addToShelf(records, "a.epub", "2026-12-06T09:00");
	assert.equal(readingState(records["a.epub"]), "reading");
	// Nothing left in the record: the record goes.
	assert.equal(removeFromShelf(records, "never-opened.cbz", "2026-12-13"), true);
	assert.equal("never-opened.cbz" in records, false);
	// Not on the Shelf, or no record: nothing changes.
	assert.equal(removeFromShelf(records, "not-on-shelf.txt", "2026-12-13"), false);
	assert.equal(removeFromShelf(records, "missing.epub", "2026-12-13"), false);
});

test("the state the Bookmarks give, without Finished or Abandoned", () => {
	assert.equal(stateFromBookmarks({ shelf: { added: "2026-12-04T10:31", finished: "2026-12-20T21:05" } }), "not-started");
	assert.equal(stateFromBookmarks({ reader: 3, shelf: { abandoned: "2026-12-20T21:05" } }), "reading");
	assert.equal(stateFromBookmarks({ plainView: { fraction: 0 } }), "reading");
});

test("choosing a Reading state by hand: one at a time, Bookmarks stay", () => {
	const records: FileRecords = {
		"a.epub": { plainView: { fraction: 0.4 }, shelf: { added: "2026-12-04T10:31" } },
		"paper.epub": { shelf: { added: "2026-12-04T10:31" } },
		"not-on-shelf.txt": { language: "en" },
		"deleted.epub": { shelf: { added: "2026-12-04T10:31" }, deletedOn: "2026-12-05" },
	};
	assert.equal(setReadingState(records, "a.epub", "finished", "2026-12-20T21:05"), true);
	assert.deepEqual(records["a.epub"]?.shelf, { added: "2026-12-04T10:31", finished: "2026-12-20T21:05" });
	// Finished again: the first date stays, nothing changes.
	assert.equal(setReadingState(records, "a.epub", "finished", "2026-12-21T08:00"), false);
	assert.equal(records["a.epub"]?.shelf?.finished, "2026-12-20T21:05");
	// Abandoned takes Finished's place.
	assert.equal(setReadingState(records, "a.epub", "abandoned", "2026-12-22T08:00"), true);
	assert.deepEqual(records["a.epub"]?.shelf, { added: "2026-12-04T10:31", abandoned: "2026-12-22T08:00" });
	assert.equal(readingState(records["a.epub"] ?? {}), "abandoned");
	// "Reading" (what its Bookmark gives) takes both away; the Bookmark stays.
	assert.equal(setReadingState(records, "a.epub", "reading", "2026-12-23T08:00"), true);
	assert.deepEqual(records["a.epub"], { plainView: { fraction: 0.4 }, shelf: { added: "2026-12-04T10:31" } });
	assert.equal(setReadingState(records, "a.epub", "reading", "2026-12-23T08:00"), false);
	// A book never opened (read on paper) can be Finished.
	assert.equal(setReadingState(records, "paper.epub", "finished", "2026-12-20T21:05"), true);
	assert.equal(readingState(records["paper.epub"] ?? {}), "finished");
	// Stage 4.6: a book Not in this vault (its file went missing) can still be marked Finished.
	assert.equal(setReadingState(records, "deleted.epub", "finished", "2026-12-20T21:05"), true);
	assert.equal(readingState(records["deleted.epub"] ?? {}), "finished");
	assert.equal(records["deleted.epub"]?.deletedOn, "2026-12-05");
	// Not on the Shelf, or no record: nothing changes.
	assert.equal(setReadingState(records, "not-on-shelf.txt", "finished", "2026-12-20T21:05"), false);
	assert.deepEqual(records["not-on-shelf.txt"], { language: "en" });
	assert.equal(setReadingState(records, "missing.epub", "finished", "2026-12-20T21:05"), false);
	assert.equal("missing.epub" in records, false);
});

const row = (file: string, date: string, start: string, view = PLAIN): LoggedRow => ({ file, date, start, view });

test("each file's first Plain view row", () => {
	const rows = [
		row("a.epub", "2026-12-01", "21:00"),
		row("a.epub", "2026-12-01", "20:06"),
		row("a.epub", "2026-11-30", "09:00", "Reader"), // the Reader doesn't count
		row("b.txt", "2026-12-03", "8:15"), // not Ob Reader's way of writing a time: skipped
		row("c.cbz", "2026-12-04", "12:24"),
	];
	const first = firstPlainViewTimes(rows, PLAIN);
	assert.deepEqual([...first.entries()].sort(), [
		["a.epub", "2026-12-01T20:06"],
		["c.cbz", "2026-12-04T12:24"],
	]);
});

test("the upgrade: books with a Plain view Bookmark join, the rest don't", () => {
	const records: FileRecords = {
		"Books/a.epub": { language: "en", plainView: { cfi: "epubcfi(/6/8!/4/2)", fraction: 0.3 } },
		"Books/b.cbz": { plainView: { page: 4, image: "p4.png" } },
		"Books/gone.epub": { plainView: { fraction: 0.5 }, deletedOn: "2026-12-03" }, // deleted
		"Notes/town.md": { reader: 11, plainView: { fraction: 0.1 } }, // a note, never
		"Books/reader only.txt": { language: "en", reader: 4 }, // opened only in the Reader
		"Books/language only.epub": { language: "de" }, // never moved in Plain view
		"Books/on shelf.epub": { plainView: { fraction: 0.2 }, shelf: { added: "2026-12-02T08:00", finished: "2026-12-03T09:00" } },
	};
	const first = new Map([["Books/a.epub", "2026-12-01T20:06"]]);
	const joined = upgradeToShelf(records, first, "2026-12-04T10:31");
	assert.deepEqual(joined, ["Books/a.epub", "Books/b.cbz"]);
	assert.deepEqual(records["Books/a.epub"]?.shelf, { added: "2026-12-01T20:06" }); // its first row
	assert.deepEqual(records["Books/b.cbz"]?.shelf, { added: "2026-12-04T10:31" }); // no row: now
	assert.equal(records["Books/gone.epub"]?.shelf, undefined);
	assert.equal(records["Notes/town.md"]?.shelf, undefined);
	assert.equal(records["Books/reader only.txt"]?.shelf, undefined);
	assert.equal(records["Books/language only.epub"]?.shelf, undefined);
	// a book already on the Shelf keeps its group as it is
	assert.deepEqual(records["Books/on shelf.epub"]?.shelf, { added: "2026-12-02T08:00", finished: "2026-12-03T09:00" });
	// Run again: nobody joins (the "done" mark in data.json stops it anyway).
	assert.deepEqual(upgradeToShelf(records, first, "2026-12-05T10:00"), []);
});

test("the upgrade on a new install: nothing joins", () => {
	assert.deepEqual(upgradeToShelf({}, new Map(), "2026-12-04T10:31"), []);
});

test("stage 4.6: shelf.size is read, kept, and written only for Shelf books when it changed", () => {
	assert.deepEqual(shelfGroupFrom({ added: "2026-12-04T10:31", size: 1477748455 }), { added: "2026-12-04T10:31", size: 1477748455 });
	assert.deepEqual(shelfGroupFrom({ size: -1 }), {});
	assert.deepEqual(shelfGroupFrom({ size: "12" }), {});
	assert.deepEqual(shelfGroupFrom({ size: 1.5, tags: ["x"] }), { tags: ["x"] }); // unknown values kept
	const records: FileRecords = {
		"a.cbz": { shelf: { added: "2026-12-04T10:31" } },
		"grey.cbz": { shelf: { added: "2026-12-04T10:31", size: 3 }, deletedOn: "2026-12-10" },
		"note.md": { reader: 2 },
	};
	assert.equal(setShelfSize(records, "a.cbz", 100), true);
	assert.equal(setShelfSize(records, "a.cbz", 100), false); // the same: not saved again
	assert.equal(records["a.cbz"]?.shelf?.size, 100);
	assert.equal(setShelfSize(records, "grey.cbz", 5), false); // a grey book has no file to measure
	assert.equal(setShelfSize(records, "note.md", 5), false);
	assert.equal(setShelfSize(records, "missing.cbz", 5), false);
});

test("stage 4.6: a book that came back loses its deletedOn and Where-is-it note, nothing else", () => {
	const records: FileRecords = {
		"new.cbz": { plainView: { page: 7 } as never, shelf: { added: "2026-12-04T10:31", size: 3, away: "SSD" }, deletedOn: "2026-12-10" },
		"shelf.cbz": { shelf: { added: "2026-12-04T10:31" } },
	};
	assert.equal(markCameBack(records, "new.cbz"), true);
	assert.deepEqual(records["new.cbz"], { plainView: { page: 7 }, shelf: { added: "2026-12-04T10:31", size: 3 } });
	assert.equal(markCameBack(records, "shelf.cbz"), false);
	assert.equal(markCameBack(records, "none.cbz"), false);
});

test("stage 4.6: shelf.away (the Where-is-it note) is read and kept; a bad one is left out", () => {
	assert.deepEqual(shelfGroupFrom({ added: "2026-12-04T10:31", away: "SSD, Comics 2026" }), { added: "2026-12-04T10:31", away: "SSD, Comics 2026" });
	assert.deepEqual(shelfGroupFrom({ away: 12 }), {});
	assert.deepEqual(shelfGroupFrom({ away: "   " }), {});
	assert.deepEqual(shelfGroupFrom({ away: "  two\nlines " }), { away: "two lines" });
	assert.equal((shelfGroupFrom({ away: "x".repeat(300) })?.away as string).length, AWAY_NOTE_MAX);
});

test("stage 4.6: the note as saved: one line, trimmed, at most 200 characters (not cut inside an emoji)", () => {
	assert.equal(awayNoteFrom("  SSD,   Comics 2026 "), "SSD, Comics 2026");
	assert.equal(awayNoteFrom(""), "");
	assert.equal(Array.from(awayNoteFrom("😀".repeat(250))).length, AWAY_NOTE_MAX);
});

test("stage 4.6: setAwayNote writes and clears the note, only on a grey book", () => {
	const records: FileRecords = {
		"grey.cbz": { shelf: { added: "2026-12-04T10:31" }, deletedOn: "2026-12-10" },
		"shelf.cbz": { shelf: { added: "2026-12-04T10:31" } },
	};
	assert.equal(setAwayNote(records, "grey.cbz", " SSD "), true);
	assert.equal(records["grey.cbz"]?.shelf?.away, "SSD");
	assert.equal(setAwayNote(records, "grey.cbz", "SSD"), false); // the same: not saved again
	assert.equal(setAwayNote(records, "grey.cbz", "   "), true); // an empty Save clears it
	assert.deepEqual(records["grey.cbz"], { shelf: { added: "2026-12-04T10:31" }, deletedOn: "2026-12-10" });
	assert.equal(setAwayNote(records, "grey.cbz", ""), false);
	assert.equal(setAwayNote(records, "shelf.cbz", "SSD"), false); // a book in the vault has no note
	assert.equal(setAwayNote(records, "none.cbz", "SSD"), false);
});

test("stage 4.8: shelf.tags and shelf.shownName are read; bad ones are left out", () => {
	assert.deepEqual(shelfGroupFrom({ added: "2026-12-04T09:05", tags: ["History", "history", "2026"], shownName: "  Alice  " }), {
		added: "2026-12-04T09:05",
		tags: ["History"],
		shownName: "Alice",
	});
	assert.deepEqual(shelfGroupFrom({ tags: ["2026"], shownName: 5 }), {});
	assert.deepEqual(shelfGroupFrom({ tags: "History", shownName: "   " }), {});
});

test("stage 4.8: the Shown name: the default until you type one; empty or the default typed again → back", () => {
	const records: FileRecords = { "a.epub": { shelf: { added: "2026-12-04T10:31" } }, "off.epub": {} };
	assert.equal(shownName(records["a.epub"], "Alice's Adventures"), "Alice's Adventures");
	assert.equal(setShownName(records, "a.epub", "  Alice \n in  Wonderland ", "Alice's Adventures"), true);
	assert.equal(shownName(records["a.epub"], "Alice's Adventures"), "Alice in Wonderland");
	assert.equal(setShownName(records, "a.epub", "Alice in Wonderland", "Alice's Adventures"), false);
	assert.equal(setShownName(records, "a.epub", "Alice's Adventures", "Alice's Adventures"), true);
	assert.equal(records["a.epub"]?.shelf?.shownName, undefined);
	assert.equal(setShownName(records, "a.epub", "Alice", "x"), true);
	assert.equal(setShownName(records, "a.epub", "", "x"), true);
	assert.equal(records["a.epub"]?.shelf?.shownName, undefined);
	assert.equal(shownNameFrom("x".repeat(SHOWN_NAME_MAX + 10)).length, SHOWN_NAME_MAX);
	// Not a Shelf book: nothing.
	assert.equal(setShownName(records, "off.epub", "Off", "x"), false);
	assert.equal(shownName(undefined, "File"), "File");
});

test("stage 4.8: tags are set only on Shelf books; none → no key; removing from the Shelf drops them", () => {
	const records: FileRecords = { "a.epub": { shelf: { added: "2026-12-04T10:31" } }, "off.epub": {} };
	assert.equal(setTags(records, "a.epub", ["Fiction", "2026-learning"]), true);
	assert.deepEqual(tagsOf(records["a.epub"]), ["Fiction", "2026-learning"]);
	assert.equal(setTags(records, "a.epub", ["Fiction", "2026-learning"]), false);
	assert.equal(setTags(records, "a.epub", []), true);
	assert.equal(records["a.epub"]?.shelf?.tags, undefined);
	assert.equal(setTags(records, "off.epub", ["X"]), false);
	assert.deepEqual(tagsOf(records["off.epub"]), []);
	setTags(records, "a.epub", ["History"]);
	setShownName(records, "a.epub", "Alice", "x");
	removeFromShelf(records, "a.epub", "2026-12-15");
	assert.deepEqual(records["a.epub"], undefined);
});

test("stage 4.8 step 6: Groups: one per book, the known spelling wins, rename joins, empty leaves", () => {
	const records: FileRecords = {
		"a.epub": { shelf: { added: "2026-12-04T10:31" } },
		"b.epub": { shelf: { added: "2026-12-04T10:31" } },
		"grey.epub": { shelf: { added: "2026-12-04T10:31" }, deletedOn: "2026-12-10" },
		"off.epub": {},
	};
	assert.equal(setGroup(records, "a.epub", "  Writing   tips "), true);
	assert.equal(groupOf(records["a.epub"]), "Writing tips");
	assert.equal(setGroup(records, "b.epub", "writing TIPS", ["Writing tips"]), true);
	assert.equal(groupOf(records["b.epub"]), "Writing tips"); // the known spelling
	assert.equal(setGroup(records, "grey.epub", "History"), true); // a grey book can be in a group
	assert.equal(setGroup(records, "off.epub", "History"), false); // not on the Shelf
	assert.equal(setGroup(records, "b.epub", "Writing tips"), false); // no change
	// Rename: every book in it; to a group that's there: they join it.
	assert.equal(renameGroup(records, "writing tips", "Craft"), 2);
	assert.deepEqual([groupOf(records["a.epub"]), groupOf(records["b.epub"])], ["Craft", "Craft"]);
	assert.equal(renameGroup(records, "Craft", "history", ["Craft", "History"]), 2);
	assert.equal(groupOf(records["a.epub"]), "History");
	// Empty: Ungroup.
	assert.equal(renameGroup(records, "History", ""), 3);
	assert.equal(records["a.epub"]?.shelf?.group, undefined);
	assert.equal(groupNameFrom("x".repeat(100)).length, 60);
	// Read from Files.json: not text or empty → no group.
	assert.equal(shelfGroupFrom({ added: "2026-12-04T09:05", group: 3 })?.group, undefined);
	assert.equal(shelfGroupFrom({ added: "2026-12-04T09:05", group: " Craft " })?.group, "Craft");
});
