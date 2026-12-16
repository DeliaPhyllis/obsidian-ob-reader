// Automatic tests for comic-pages.ts: which files are pages, ComicInfo.xml, the pairs, the grey
// ends, the Progress line and the Bookmark of a comic (spec §8).

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	atComicEnd,
	atComicStart,
	comicBarFraction,
	comicPageAt,
	comicPages,
	comicStartPage,
	isComicInfo,
	pageBoxDigits,
	pageFromBox,
	pagesToLoadEarly,
	pagesToUnload,
	pictureType,
	readComicInfo,
	shownPages,
} from "../src/books/comic-pages.ts";
import { TEXTS } from "../src/texts.ts";

test("pages: pictures whatever their capitals, in natural order", () => {
	const names = ["page10.jpg", "page2.JPG", "page07.PNG", "page1.webp", "ComicInfo.xml", "notes.txt", "Scans/"];
	assert.deepEqual(comicPages(names), ["page1.webp", "page2.JPG", "page07.PNG", "page10.jpg"]);
});

test("pages: a Mac's hidden copies aren't pages", () => {
	const names = ["__MACOSX/._page1.jpg", "Comic/._page2.jpg", "Comic/page1.jpg", "Comic/page2.jpg"];
	assert.deepEqual(comicPages(names), ["Comic/page1.jpg", "Comic/page2.jpg"]);
});

test("pages: none", () => {
	assert.deepEqual(comicPages(["ComicInfo.xml", "readme.txt"]), []);
});

test("picture types by their ending", () => {
	assert.equal(pictureType("a/page07.PNG"), "image/png");
	assert.equal(pictureType("x.jpeg"), "image/jpeg");
	assert.equal(pictureType("x.svg"), "image/svg+xml");
	assert.equal(pictureType("x.txt"), "");
});

test("ComicInfo.xml: right to left only for YesAndRightToLeft", () => {
	assert.ok(isComicInfo("ComicInfo.xml"));
	assert.ok(isComicInfo("comicinfo.XML"));
	assert.ok(!isComicInfo("Comic/ComicInfo.xml"));
	const manga = '<?xml version="1.0"?><ComicInfo><LanguageISO> ja </LanguageISO><Manga>YesAndRightToLeft</Manga></ComicInfo>';
	assert.deepEqual(readComicInfo(manga), { rightToLeft: true, language: "ja" });
	assert.deepEqual(readComicInfo("<ComicInfo><Manga>Yes</Manga></ComicInfo>"), { rightToLeft: false, language: null });
	assert.deepEqual(readComicInfo("<comicinfo><manga>yesandrighttoleft</manga><languageiso>en</languageiso></comicinfo>"), {
		rightToLeft: true,
		language: "en",
	});
	assert.deepEqual(readComicInfo("not xml at all"), { rightToLeft: false, language: null });
	assert.deepEqual(readComicInfo("<ComicInfo><LanguageISO></LanguageISO></ComicInfo>"), { rightToLeft: false, language: null });
});

test("Two pages: the cover alone, then 2+3, 4+5 …", () => {
	assert.deepEqual(shownPages(0, 12, true), { first: 0, last: 0 });
	assert.deepEqual(shownPages(1, 12, true), { first: 1, last: 2 });
	assert.deepEqual(shownPages(2, 12, true), { first: 1, last: 2 });
	assert.deepEqual(shownPages(6, 12, true), { first: 5, last: 6 });
	// 12 pages: the last pair is 10+11 (counted from 0), so page 12 (11) is in it.
	assert.deepEqual(shownPages(11, 12, true), { first: 11, last: 11 });
	// 11 pages: 0 | 1 2 | … | 9 10.
	assert.deepEqual(shownPages(10, 11, true), { first: 9, last: 10 });
});

test("One page on screen (a tab taller than wide): only that page", () => {
	assert.deepEqual(shownPages(6, 12, false), { first: 6, last: 6 });
});

test("grey ends: the cover, and the last page or pair", () => {
	assert.equal(atComicStart(shownPages(0, 12, true)), true);
	assert.equal(atComicStart(shownPages(1, 12, true)), false);
	assert.equal(atComicEnd(shownPages(11, 12, true), 12), true);
	assert.equal(atComicEnd(shownPages(9, 12, true), 12), false);
	assert.equal(atComicEnd(shownPages(9, 11, true), 11), true); // the last pair, 10–11
	assert.equal(atComicEnd(shownPages(9, 11, false), 11), false); // one page: 10 of 11
	assert.equal(atComicEnd(shownPages(0, 1, true), 1), true); // a comic of one page
});

test("the Progress line's words", () => {
	assert.equal(TEXTS.comicProgress({ first: 6, last: 6 }, 30), "Page 7 of 30");
	assert.equal(TEXTS.comicProgress({ first: 5, last: 6 }, 30), "Pages 6–7 of 30");
});

test("the bar: every page counts the same, the last one fills it", () => {
	assert.equal(comicBarFraction({ first: 0, last: 0 }, 4), 0.25);
	assert.equal(comicBarFraction({ first: 1, last: 2 }, 4), 0.75);
	assert.equal(comicBarFraction({ first: 3, last: 3 }, 4), 1);
	assert.equal(comicBarFraction({ first: 0, last: 0 }, 0), 0);
});

test("a click on the bar → the page there", () => {
	assert.equal(comicPageAt(0, 30), 0);
	assert.equal(comicPageAt(0.5, 30), 15);
	assert.equal(comicPageAt(0.999, 30), 29);
	assert.equal(comicPageAt(1, 30), 29);
	assert.equal(comicPageAt(-0.2, 30), 0);
	assert.equal(comicPageAt(0.5, 0), 0);
});

test("Bookmark: the picture by its name, then its number, then the start", () => {
	const pages = ["page01.png", "page02.png", "page07.PNG"];
	assert.equal(comicStartPage(pages, { page: 7, image: "page07.PNG" }), 2); // a page was removed
	assert.equal(comicStartPage(pages, { page: 2, image: "gone.png" }), 1);
	assert.equal(comicStartPage(pages, { page: 9, image: "gone.png" }), null);
	assert.equal(comicStartPage(pages, { page: 0 }), null);
	assert.equal(comicStartPage(pages, { page: 1.5 }), null);
	assert.equal(comicStartPage(pages, {}), null);
	assert.equal(comicStartPage(pages, undefined), null);
});

test("memory: pages more than 5 away are let go of", () => {
	assert.deepEqual(pagesToUnload([0, 1, 2, 3, 9, 10, 15, 16, 17], 10), [0, 1, 2, 3, 16, 17]);
	assert.deepEqual(pagesToUnload([], 10), []);
});

test("go to page: the box keeps only digits", () => {
	assert.equal(pageBoxDigits("abc"), "");
	assert.equal(pageBoxDigits("p. 12"), "12");
	assert.equal(pageBoxDigits(" 1 2 "), "12");
	assert.equal(pageBoxDigits("１２"), "12");
	assert.equal(pageBoxDigits("9"), "9");
});

test("go to page: Enter → the page (from 0), first or last when out of range, nothing when empty", () => {
	assert.equal(pageFromBox("", 12), null);
	assert.equal(pageFromBox("abc", 12), null);
	assert.equal(pageFromBox("9", 12), 8);
	assert.equal(pageFromBox("p. 12", 12), 11);
	assert.equal(pageFromBox("99", 12), 11);
	assert.equal(pageFromBox("0", 12), 0);
	assert.equal(pageFromBox("000", 12), 0);
	assert.equal(pageFromBox("1", 12), 0);
	assert.equal(pageFromBox("99999999999999999999999", 12), 11);
});

// --- Release 1.8.1 (spec §6): the next page loaded early ---

test("the page(s) loaded early: the next page, the next pair with Two pages, none after the last", () => {
	assert.deepEqual(pagesToLoadEarly(0, 10, false), [1]);
	assert.deepEqual(pagesToLoadEarly(8, 10, false), [9]);
	assert.deepEqual(pagesToLoadEarly(9, 10, false), []);
	// Two pages: the cover alone, then 1+2, 3+4 … (code numbers).
	assert.deepEqual(pagesToLoadEarly(0, 10, true), [1, 2]);
	assert.deepEqual(pagesToLoadEarly(1, 10, true), [3, 4]);
	assert.deepEqual(pagesToLoadEarly(2, 10, true), [3, 4]);
	assert.deepEqual(pagesToLoadEarly(7, 10, true), [9]); // the last pair is one page alone
	assert.deepEqual(pagesToLoadEarly(9, 10, true), []);
});
