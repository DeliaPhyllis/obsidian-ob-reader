// Automatic tests for file-records.ts: reading and writing Files.json, Bookmarks, renames and
// deletes, the 30-day rule, the move of v1's Reader places, and a hand edit (spec §11).

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	type FileRecords,
	copyRecords,
	daysBetween,
	directionOf,
	filesJsonText,
	hasRecord,
	languageOf,
	markBack,
	markDeleted,
	mergeRecords,
	moveReadingPlaces,
	pageBookmarksOf,
	placesMissing,
	placesToTry,
	readFilesJson,
	readerPlace,
	renameRecords,
	setComicPlace,
	setDirection,
	setLanguage,
	setPageBookmarks,
	setPdfPlace,
	setPlainViewPlace,
	setPlainViewStart,
	setReaderPlace,
	tidyRecords,
} from "../src/records/file-records.ts";
import { backupDate, backupName, backupsToDelete, needsBackup } from "../src/records/backups.ts";

function read(text: string): FileRecords {
	const result = readFilesJson(text);
	if ("problem" in result) throw new Error(result.problem);
	return result.records;
}

test("Files.json is read and written back the same", () => {
	const records: FileRecords = {
		"Books/Alice.epub": { language: "en", plainView: { cfi: "epubcfi(/6/8!/4/2/10)", fraction: 0.31 } },
		"How To Design a Town.md": { reader: 11 },
		"Old/Gone.txt": { reader: 3, deletedOn: "2026-11-29" },
	};
	const text = filesJsonText(records);
	assert.deepEqual(read(text), records);
	assert.ok(text.startsWith('{\n  "files": {\n    "Books/Alice.epub"'));
	assert.ok(text.endsWith("}\n"));
	// a BOM at the start (from a text editor) is fine
	assert.deepEqual(read("\uFEFF" + text), records);
});

test("the records are written sorted by path", () => {
	const text = filesJsonText({ "b.md": { reader: 1 }, "a.md": { reader: 2 } });
	assert.ok(text.indexOf('"a.md"') < text.indexOf('"b.md"'));
});

test("a broken Files.json is a problem, not an empty file", () => {
	assert.ok("problem" in readFilesJson('{ "files": { "a.md": { "reader": 1 }'));
	assert.ok("problem" in readFilesJson(""));
	assert.ok("problem" in readFilesJson("[]"));
	assert.ok("problem" in readFilesJson('{ "places": {} }'));
	assert.deepEqual(read('{ "files": {} }'), {});
});

test("values Ob Reader can't use are left out; values it doesn't know are kept", () => {
	const records = read(
		JSON.stringify({
			files: {
				"a.md": { reader: "eleven", language: 5, shelf: true, later: 1 },
				"b.epub": { plainView: { cfi: 7, fraction: 2, page: 4 }, deletedOn: "yesterday" },
				"c.epub": { plainView: "somewhere" },
				"d.md": "not a record",
				"e.md": { reader: 2.5 },
			},
		}),
	);
	assert.deepEqual(records, {
		"a.md": { later: 1 }, // "shelf" must be a group (stage 2b)
		"b.epub": { plainView: { page: 4 } },
		"c.epub": {},
		"e.md": {},
	});
});

test("the Reader's Bookmark", () => {
	const records: FileRecords = {};
	assert.equal(readerPlace(records, "a.md"), 0);
	assert.equal(setReaderPlace(records, "a.md", 7), true);
	assert.equal(setReaderPlace(records, "a.md", 7), false); // nothing changed
	assert.equal(readerPlace(records, "a.md"), 7);
	assert.deepEqual(records, { "a.md": { reader: 7 } });
});

test("Plain view's Bookmark keeps the record's other values", () => {
	const records: FileRecords = { "a.epub": { language: "en", reader: 3, plainView: { fraction: 0.1, page: 2 } } };
	assert.equal(setPlainViewPlace(records, "a.epub", { cfi: "epubcfi(/6/4!/4/2)", fraction: 0.2, atEnd: false }), true);
	assert.equal(setPlainViewPlace(records, "a.epub", { cfi: "epubcfi(/6/4!/4/2)", fraction: 0.2, atEnd: false }), false);
	assert.deepEqual(records["a.epub"], {
		language: "en",
		reader: 3,
		plainView: { fraction: 0.2, page: 2, cfi: "epubcfi(/6/4!/4/2)" },
	});
	// no CFI this time: the old one goes (it would point somewhere else)
	setPlainViewPlace(records, "a.epub", { fraction: 0.5, atEnd: false });
	assert.deepEqual(records["a.epub"]?.plainView, { fraction: 0.5, page: 2 });
});

test("a comic's Bookmark: page and picture name; its direction", () => {
	const records = read(
		JSON.stringify({
			files: {
				"a.cbz": { direction: "rtl", plainView: { page: 7, image: "page07.PNG" } },
				"b.cbz": { direction: "up", plainView: { page: 0, image: 7 } },
				"c.cbz": { plainView: { page: 2.5 } },
			},
		}),
	);
	assert.deepEqual(records, {
		"a.cbz": { direction: "rtl", plainView: { page: 7, image: "page07.PNG" } },
		"b.cbz": { plainView: {} },
		"c.cbz": { plainView: {} },
	});
	assert.equal(directionOf(records, "a.cbz"), "rtl");
	assert.equal(directionOf(records, "b.cbz"), undefined);
	assert.equal(setComicPlace(records, "a.cbz", { page: 9, image: "page09.png", fraction: 0.6, pages: 15, atEnd: false }), true);
	assert.equal(setComicPlace(records, "a.cbz", { page: 9, image: "page09.png", fraction: 0.6, pages: 15, atEnd: false }), false);
	assert.deepEqual(records["a.cbz"], {
		direction: "rtl",
		plainView: { page: 9, image: "page09.png", fraction: 0.6, pages: 15 },
	});
	setComicPlace(records, "new.cbz", { page: 1, image: "p1.jpg", fraction: 0.1, pages: 20, atEnd: false });
	assert.deepEqual(records["new.cbz"], { plainView: { page: 1, image: "p1.jpg", fraction: 0.1, pages: 20 } });
});

test("4.7: a Shelf PDF's Bookmark is its page, page count, fraction and atEnd; other values stay", () => {
	const records: FileRecords = { "Book.pdf": { language: "zh", shelf: { added: "2026-12-13 20:00", size: 100 } } };
	assert.equal(setPdfPlace(records, "Book.pdf", { page: 120, pages: 480, fraction: 0.25, atEnd: false }), true);
	assert.equal(setPdfPlace(records, "Book.pdf", { page: 120, pages: 480, fraction: 0.25, atEnd: false }), false);
	assert.deepEqual(records["Book.pdf"]?.plainView, { page: 120, fraction: 0.25, pages: 480 });
	setPdfPlace(records, "Book.pdf", { page: 480, pages: 480, fraction: 1, atEnd: true });
	assert.deepEqual(records["Book.pdf"]?.plainView, { page: 480, fraction: 1, pages: 480, atEnd: true });
	setPdfPlace(records, "Book.pdf", { page: 479, pages: 480, fraction: 479 / 480, atEnd: false });
	assert.equal(records["Book.pdf"]?.plainView?.atEnd, undefined);
	assert.equal(records["Book.pdf"]?.language, "zh");
	// It reads back from Files.json as it was written.
	assert.deepEqual(read(filesJsonText(records))["Book.pdf"]?.plainView, records["Book.pdf"]?.plainView);
});

test("2b: atEnd is saved on the very last page, and taken away when you move back", () => {
	const records: FileRecords = {};
	setPlainViewPlace(records, "a.epub", { cfi: "epubcfi(/6/20!/4/2)", fraction: 0.97, atEnd: true });
	assert.deepEqual(records["a.epub"]?.plainView, { fraction: 0.97, cfi: "epubcfi(/6/20!/4/2)", atEnd: true });
	assert.equal(setPlainViewPlace(records, "a.epub", { cfi: "epubcfi(/6/20!/4/2)", fraction: 0.97, atEnd: true }), false);
	setPlainViewPlace(records, "a.epub", { cfi: "epubcfi(/6/18!/4/2)", fraction: 0.95, atEnd: false });
	assert.deepEqual(records["a.epub"]?.plainView, { fraction: 0.95, cfi: "epubcfi(/6/18!/4/2)" });
	// A comic: the same, with its fraction and page count.
	setComicPlace(records, "c.cbz", { page: 29, image: "p29.png", fraction: 1, pages: 30, atEnd: true });
	assert.deepEqual(records["c.cbz"]?.plainView, { page: 29, image: "p29.png", fraction: 1, pages: 30, atEnd: true });
	setComicPlace(records, "c.cbz", { page: 27, image: "p27.png", fraction: 28 / 30, pages: 30, atEnd: false });
	assert.equal(records["c.cbz"]?.plainView?.atEnd, undefined);
});

test("2b: bad atEnd and pages values are left out when read", () => {
	const records = read(
		JSON.stringify({
			files: {
				"a.epub": { plainView: { fraction: 1, atEnd: true } },
				"b.epub": { plainView: { fraction: 1, atEnd: "yes" } },
				"c.cbz": { plainView: { page: 3, pages: 30 } },
				"d.cbz": { plainView: { page: 3, pages: 0 } },
				"e.cbz": { plainView: { page: 3, pages: "30" } },
			},
		}),
	);
	assert.deepEqual(records, {
		"a.epub": { plainView: { fraction: 1, atEnd: true } },
		"b.epub": { plainView: { fraction: 1 } },
		"c.cbz": { plainView: { page: 3, pages: 30 } },
		"d.cbz": { plainView: { page: 3 } },
		"e.cbz": { plainView: { page: 3 } },
	});
});

test("2b: the shelf group is read, its bad times left out, and kept with what it doesn't know", () => {
	const records = read(
		JSON.stringify({
			files: {
				"a.epub": { shelf: { added: "2026-12-04T10:31", finished: "2026-12-20T21:05", tags: ["x"] } },
				"b.epub": { shelf: { added: "yesterday", abandoned: "2026-12-10" } },
				"c.epub": { shelf: [] },
				"d.epub": { shelf: "yes" },
			},
		}),
	);
	assert.deepEqual(records, {
		"a.epub": { shelf: { added: "2026-12-04T10:31", finished: "2026-12-20T21:05", tags: ["x"] } },
		"b.epub": { shelf: {} }, // still on the Shelf (spec §15)
		"c.epub": {},
		"d.epub": {},
	});
	assert.deepEqual(read(filesJsonText(records)), records);
});

test("a comic's direction is saved only when you change it", () => {
	const records: FileRecords = { "m.cbz": { plainView: { page: 3, image: "p3.jpg" } } };
	assert.equal(directionOf(records, "m.cbz"), undefined);
	assert.equal(setDirection(records, "m.cbz", "rtl"), true);
	assert.equal(setDirection(records, "m.cbz", "rtl"), false);
	assert.deepEqual(records["m.cbz"], { plainView: { page: 3, image: "p3.jpg" }, direction: "rtl" });
	// Back to left to right: still saved, so a ComicInfo.xml saying "right to left" doesn't win.
	assert.equal(setDirection(records, "m.cbz", "ltr"), true);
	assert.equal(directionOf(records, "m.cbz"), "ltr");
	setDirection(records, "new.cbz", "rtl");
	assert.deepEqual(records["new.cbz"], { direction: "rtl" });
});

test("reading a deleted file's record again makes it live", () => {
	const records: FileRecords = { "a.md": { reader: 3, deletedOn: "2026-11-01" } };
	setReaderPlace(records, "a.md", 4);
	assert.deepEqual(records, { "a.md": { reader: 4 } });
});

test("a book's language: saved as a code, or as typed; a file never opened gets a record", () => {
	const records: FileRecords = { "Alice.epub": { plainView: { fraction: 0.5 } } };
	assert.equal(languageOf(records, "Alice.epub"), undefined); // never asked
	assert.equal(setLanguage(records, "Alice.epub", "en"), true);
	assert.equal(setLanguage(records, "Alice.epub", "en"), false); // nothing changed
	assert.equal(languageOf(records, "Alice.epub"), "en");
	assert.deepEqual(records["Alice.epub"], { plainView: { fraction: 0.5 }, language: "en" });
	setLanguage(records, "New.epub", "Swahilii");
	assert.deepEqual(records["New.epub"], { language: "Swahilii" });
	assert.equal(languageOf({ "a.txt": { language: " " } }, "a.txt"), undefined); // empty = never asked
});

test("a language that isn't text is left out when the file is read", () => {
	assert.deepEqual(read('{ "files": { "a.epub": { "language": 7, "reader": 2 } } }'), { "a.epub": { reader: 2 } });
});

test("a book opens at its CFI, then its fraction, then the start", () => {
	assert.deepEqual(placesToTry({ cfi: "epubcfi(/6/8!/4/2/10)", fraction: 0.31 }), [
		{ cfi: "epubcfi(/6/8!/4/2/10)" },
		{ fraction: 0.31 },
	]);
	assert.deepEqual(placesToTry({ fraction: 0.31 }), [{ fraction: 0.31 }]);
	assert.deepEqual(placesToTry({ cfi: "/6/8", fraction: 0.31 }), [{ fraction: 0.31 }]); // not a CFI
	assert.deepEqual(placesToTry({ cfi: "epubcfi(/6/2!/4)", fraction: 0 }), [{ cfi: "epubcfi(/6/2!/4)" }]);
	assert.deepEqual(placesToTry({ fraction: 0 }), []); // the start
	assert.deepEqual(placesToTry(undefined), []); // never opened: the start
});

test("a .txt's Bookmark keeps its two stamps, and its CFI is used only when both match", () => {
	const records: FileRecords = { "a.txt": { language: "en" } };
	const stamps = { rule: "en-0", size: 182034, changed: 1764400000000 };
	setPlainViewPlace(records, "a.txt", { cfi: "epubcfi(/6/4!/4/2/10)", fraction: 0.31, atEnd: false, stamps });
	const bookmark = records["a.txt"]?.plainView;
	assert.deepEqual(bookmark, { fraction: 0.31, cfi: "epubcfi(/6/4!/4/2/10)", rule: "en-0", size: 182034, changed: 1764400000000 });
	// The same stamps: the CFI, then the fraction.
	assert.deepEqual(placesToTry(bookmark, stamps), [{ cfi: "epubcfi(/6/4!/4/2/10)" }, { fraction: 0.31 }]);
	// The file changed, or the language: only the fraction.
	assert.deepEqual(placesToTry(bookmark, { ...stamps, size: 182040 }), [{ fraction: 0.31 }]);
	assert.deepEqual(placesToTry(bookmark, { ...stamps, changed: 1764400000001 }), [{ fraction: 0.31 }]);
	assert.deepEqual(placesToTry(bookmark, { ...stamps, rule: "de-0" }), [{ fraction: 0.31 }]);
	// A Bookmark with no stamps (not from Plain view's .txt): only the fraction.
	assert.deepEqual(placesToTry({ cfi: "epubcfi(/6/4!/4/2/10)", fraction: 0.31 }, stamps), [{ fraction: 0.31 }]);
	// Stamps that aren't right are left out when the file is read.
	assert.deepEqual(read('{ "files": { "a.txt": { "plainView": { "fraction": 0.5, "rule": 3, "size": "big", "changed": -1 } } } }'), {
		"a.txt": { plainView: { fraction: 0.5 } },
	});
});

test("a rename or a move carries the record along", () => {
	const records: FileRecords = { "Books/Alice.epub": { reader: 1 }, "Notes/a.md": { reader: 2 } };
	assert.equal(renameRecords(records, "Books/Alice.epub", "Old books/Alice.epub"), true);
	assert.deepEqual(Object.keys(records).sort(), ["Notes/a.md", "Old books/Alice.epub"]);
	assert.equal(renameRecords(records, "Nothing.md", "Else.md"), false);
});

test("renaming a folder carries every record inside it, and nothing else", () => {
	const records: FileRecords = {
		"Books/a.epub": { reader: 1 },
		"Books/Old/b.txt": { reader: 2 },
		"Books 2/c.epub": { reader: 3 },
		"Books.md": { reader: 4 },
	};
	renameRecords(records, "Books", "Library");
	assert.deepEqual(Object.keys(records).sort(), ["Books 2/c.epub", "Books.md", "Library/Old/b.txt", "Library/a.epub"]);
});

test("a delete keeps the record with today's date; putting the file back brings it back", () => {
	const records: FileRecords = { "Books/a.epub": { reader: 1 }, "Books/b.epub": { reader: 2 }, "c.md": { reader: 3 } };
	assert.equal(markDeleted(records, "Books/a.epub", "2026-11-30"), true);
	assert.deepEqual(records["Books/a.epub"], { reader: 1, deletedOn: "2026-11-30" });
	// a second delete event doesn't change the day
	assert.equal(markDeleted(records, "Books/a.epub", "2026-12-01"), false);
	// a deleted folder: everything inside it
	markDeleted(records, "Books", "2026-12-01");
	assert.equal(records["Books/b.epub"]?.deletedOn, "2026-12-01");
	assert.equal(records["c.md"]?.deletedOn, undefined);
	assert.equal(markBack(records, "Books/a.epub"), true);
	assert.deepEqual(records["Books/a.epub"], { reader: 1 });
	assert.equal(markBack(records, "c.md"), false);
});

test("at start: missing files are marked, files that came back are unmarked, old ones go", () => {
	const records: FileRecords = {
		"here.md": { reader: 1 },
		"missing.md": { reader: 2 },
		"back.md": { reader: 3, deletedOn: "2026-11-01" },
		"30 days.md": { reader: 4, deletedOn: "2026-10-31" },
		"31 days.md": { reader: 5, deletedOn: "2026-10-30" },
	};
	const there = new Set(["here.md", "back.md"]);
	assert.equal(tidyRecords(records, (path) => there.has(path), "2026-11-30"), true);
	assert.deepEqual(records, {
		"here.md": { reader: 1 },
		"missing.md": { reader: 2, deletedOn: "2026-11-30" },
		"back.md": { reader: 3 },
		"30 days.md": { reader: 4, deletedOn: "2026-10-31" },
	});
	assert.equal(tidyRecords(records, (path) => there.has(path), "2026-11-30"), false);
});

test("stage 4.6: at start, a Shelf book's record is never removed by the 30-day rule", () => {
	const records: FileRecords = {
		"gone.cbz": { plainView: { page: 7 }, shelf: { added: "2026-12-04T10:31" }, deletedOn: "2026-01-01" },
		"just-gone.epub": { shelf: { added: "2026-12-04T10:31", finished: "2026-12-10T21:00" } },
		"old note.md": { reader: 5, deletedOn: "2026-10-30" },
	};
	assert.equal(tidyRecords(records, () => false, "2026-11-30"), true);
	assert.deepEqual(records, {
		// Kept for good, with the day it went missing.
		"gone.cbz": { plainView: { page: 7 }, shelf: { added: "2026-12-04T10:31" }, deletedOn: "2026-01-01" },
		// Missing now: gets today, like any record, and keeps its shelf group.
		"just-gone.epub": { shelf: { added: "2026-12-04T10:31", finished: "2026-12-10T21:00" }, deletedOn: "2026-11-30" },
		// Not a Shelf book: removed after 30 days, as before.
	});
	// Put back at the same path: a normal Shelf book again.
	assert.equal(tidyRecords(records, (path) => path === "gone.cbz", "2026-11-30"), true);
	assert.deepEqual(records["gone.cbz"], { plainView: { page: 7 }, shelf: { added: "2026-12-04T10:31" } });
});

test("days between two dates", () => {
	assert.equal(daysBetween("2026-11-01", "2026-11-30"), 29);
	assert.equal(daysBetween("2026-12-31", "2027-01-01"), 1);
	assert.equal(daysBetween("2026-03-28", "2026-03-30"), 2); // over a summer-time change
});

test("v1's Reader places move in; a Reader Bookmark already in Files.json is kept", () => {
	const records: FileRecords = { "a.md": { reader: 9 }, "book.epub": { plainView: { fraction: 0.5 } } };
	const places = { "a.md": 3, "b.md": 0, "book.epub": 4, "bad.md": "x" };
	assert.equal(moveReadingPlaces(records, places), true);
	assert.deepEqual(records, {
		"a.md": { reader: 9 },
		"b.md": { reader: 0 },
		"book.epub": { plainView: { fraction: 0.5 }, reader: 4 },
	});
	assert.equal(moveReadingPlaces(records, places), false); // already moved
});

test("the check before v1's places are deleted from data.json", () => {
	const places = { "a.md": 3, "b.md": 0 };
	assert.deepEqual(placesMissing({ "a.md": { reader: 3 }, "b.md": { reader: 0 } }, places), []);
	assert.deepEqual(placesMissing({ "a.md": { reader: 3 } }, places), ["b.md"]);
	assert.deepEqual(placesMissing({ "a.md": { reader: 3 }, "b.md": {} }, places), ["b.md"]);
	assert.deepEqual(placesMissing({}, {}), []);
});

test("a hand edit: unsaved Bookmarks are added back, the hand edit wins the same record", () => {
	const saved: FileRecords = { "a.md": { reader: 1 }, "b.md": { reader: 2 }, "c.md": { reader: 3 } };
	const memory = copyRecords(saved);
	setReaderPlace(memory, "a.md", 10); // Ob Reader's change, not saved yet
	setReaderPlace(memory, "b.md", 20); // … also changed by hand
	setReaderPlace(memory, "new.md", 5); // a new record, not saved yet
	const disk: FileRecords = { "a.md": { reader: 1 }, "b.md": { reader: 99 }, "c.md": { reader: 3, language: "en" } };
	const { records, handEditWon } = mergeRecords(saved, memory, disk);
	assert.deepEqual(records, {
		"a.md": { reader: 10 },
		"b.md": { reader: 99 },
		"c.md": { reader: 3, language: "en" },
		"new.md": { reader: 5 },
	});
	assert.deepEqual(handEditWon, ["b.md"]);
});

test("a hand edit: a rename not saved yet follows into the file", () => {
	const saved: FileRecords = { "old.md": { reader: 4 } };
	const memory = copyRecords(saved);
	renameRecords(memory, "old.md", "new.md");
	const { records } = mergeRecords(saved, memory, { "old.md": { reader: 4 }, "x.md": { reader: 1 } });
	assert.deepEqual(records, { "new.md": { reader: 4 }, "x.md": { reader: 1 } });
});

test("Files.json's daily backups have their own name and ending", () => {
	assert.equal(backupName("2026-11-30", "Files", ".json"), "Files 2026-11-30.json");
	assert.equal(backupDate("Files 2026-11-30.json", "Files", ".json"), "2026-11-30");
	assert.equal(backupDate("Files 2026-11-30.csv", "Files", ".json"), null);
	assert.equal(backupDate("Files (broken 2026-11-30).json", "Files", ".json"), null);
	assert.equal(needsBackup(["Files 2026-11-30.json"], "2026-11-30", "Files", ".json"), false);
	const names = ["Reading log 2026-11-01.csv", ...[1, 2, 3, 4, 5, 6, 7, 8].map((day) => `Files 2026-11-0${day}.json`)];
	assert.deepEqual(backupsToDelete(names, 7, "Files", ".json"), ["Files 2026-11-01.json"]);
});

test("2b: a note has a File record only while its file is there (🎓 on notes, spec §14)", () => {
	const records: FileRecords = {
		"Old note.md": { reader: 4 },
		"German note.md": { language: "de" },
		"Gone.md": { reader: 2, deletedOn: "2026-12-01" },
	};
	assert.equal(hasRecord(records, "Old note.md"), true);
	assert.equal(hasRecord(records, "German note.md"), true);
	assert.equal(hasRecord(records, "Gone.md"), false);
	assert.equal(hasRecord(records, "Shopping list.md"), false);
});

// --- Stage 3 (spec §10): "Sync reading progress" moves Plain view's Bookmark ---

test("Sync puts the Chapter's start (href + fraction) in Plain view's Bookmark; the CFI and atEnd go", () => {
	const records: FileRecords = {};
	setPlainViewPlace(records, "a.epub", { cfi: "epubcfi(/6/20!/4/2)", fraction: 0.97, atEnd: true });
	assert.equal(setPlainViewStart(records, "a.epub", { href: "ch05.xhtml#chap05", fraction: 0.23 }), true);
	assert.deepEqual(records["a.epub"]?.plainView, { fraction: 0.23, href: "ch05.xhtml#chap05" });
	assert.equal(setPlainViewStart(records, "a.epub", { href: "ch05.xhtml#chap05", fraction: 0.23 }), false);
	// Plain view tries the href after a CFI and before the fraction.
	assert.deepEqual(placesToTry(records["a.epub"]?.plainView), [{ href: "ch05.xhtml#chap05" }, { fraction: 0.23 }]);
	// Plain view's next real move replaces it with a CFI.
	setPlainViewPlace(records, "a.epub", { cfi: "epubcfi(/6/12!/4/2)", fraction: 0.25, atEnd: false });
	assert.deepEqual(records["a.epub"]?.plainView, { fraction: 0.25, cfi: "epubcfi(/6/12!/4/2)" });
});

test("Sync to the book's start: no href, fraction 0, so Plain view opens at its first page", () => {
	const records: FileRecords = {};
	setPlainViewPlace(records, "a.epub", { cfi: "epubcfi(/6/20!/4/2)", fraction: 0.5, atEnd: false });
	setPlainViewStart(records, "a.epub", { href: null, fraction: 0 });
	assert.deepEqual(placesToTry(records["a.epub"]?.plainView), []);
});

test("Sync on a .txt saves its stamps; the href is used only while they still match", () => {
	const records: FileRecords = {};
	const stamps = { rule: "en-1", size: 1000, changed: 5 };
	setPlainViewStart(records, "b.txt", { href: "part-3", fraction: 0.4, stamps });
	assert.deepEqual(records["b.txt"]?.plainView, { fraction: 0.4, href: "part-3", rule: "en-1", size: 1000, changed: 5 });
	assert.deepEqual(placesToTry(records["b.txt"]?.plainView, stamps), [{ href: "part-3" }, { fraction: 0.4 }]);
	assert.deepEqual(placesToTry(records["b.txt"]?.plainView, { ...stamps, size: 1001 }), [{ fraction: 0.4 }]);
});

test("an href that isn't text is dropped when Files.json is read", () => {
	const read = readFilesJson(JSON.stringify({ files: { "a.epub": { plainView: { href: 3, fraction: 0.2 } } } }));
	assert.ok("records" in read);
	assert.deepEqual(read.records["a.epub"]?.plainView, { fraction: 0.2 });
});

test("stage 4.6: a grey book put back at its old path loses its Where-is-it note (create and at start)", () => {
	const records: FileRecords = {
		"a.cbz": { shelf: { added: "2026-12-04T10:31", away: "SSD" }, deletedOn: "2026-12-10" },
		"b.cbz": { shelf: { added: "2026-12-04T10:31", away: "Cloud" }, deletedOn: "2026-12-10" },
		"c.cbz": { shelf: { added: "2026-12-04T10:31", away: "Still away" }, deletedOn: "2026-12-10" },
	};
	assert.equal(markBack(records, "a.cbz"), true);
	assert.deepEqual(records["a.cbz"], { shelf: { added: "2026-12-04T10:31" } });
	assert.equal(tidyRecords(records, (path) => path !== "c.cbz", "2026-12-13"), true);
	assert.deepEqual(records["b.cbz"], { shelf: { added: "2026-12-04T10:31" } });
	assert.equal(records["c.cbz"]?.shelf?.away, "Still away"); // still away: the note stays
});

// --- Stage 4.8: page bookmarks ---

test("page bookmarks are read from Files.json, kept, and follow a rename", () => {
	const text = JSON.stringify({
		files: {
			"Books/Alice.epub": {
				pageBookmarks: [
					{ cfi: "epubcfi(/6/14!/4/2/1:0)", fraction: 0.231, label: "Chapter 3 · 'What IS a…'", added: "2026-12-14T20:14" },
					{ page: "x", label: "broken" },
				],
			},
			"Old.cbz": { pageBookmarks: "not a list" },
		},
	});
	const records = read(text);
	assert.deepEqual(pageBookmarksOf(records, "Books/Alice.epub"), [
		{ cfi: "epubcfi(/6/14!/4/2/1:0)", fraction: 0.231, label: "Chapter 3 · 'What IS a…'", added: "2026-12-14T20:14" },
	]);
	assert.equal(records["Old.cbz"]?.pageBookmarks, undefined);
	assert.deepEqual(pageBookmarksOf(records, "Nothing.epub"), []);
	renameRecords(records, "Books", "Library");
	assert.equal(pageBookmarksOf(records, "Library/Alice.epub").length, 1);
	assert.deepEqual(read(filesJsonText(records)), records);
});

test("setPageBookmarks saves a list, says when nothing changed, and an empty list takes the key away", () => {
	const records: FileRecords = { "Comic.cbz": { language: "en" } };
	const list = [{ page: 12, fraction: 0.025, label: "Page 12", added: "2026-12-14T20:20" }];
	assert.equal(setPageBookmarks(records, "Comic.cbz", list), true);
	assert.equal(setPageBookmarks(records, "Comic.cbz", list), false);
	list[0]!.label = "changed outside";
	assert.equal(pageBookmarksOf(records, "Comic.cbz")[0]?.label, "Page 12", "the record keeps its own copy");
	assert.equal(setPageBookmarks(records, "Comic.cbz", []), true);
	assert.deepEqual(records["Comic.cbz"], { language: "en" });
	assert.equal(setPageBookmarks(records, "New.pdf", []), false);
	assert.equal(records["New.pdf"], undefined, "no record is made for nothing");
});
