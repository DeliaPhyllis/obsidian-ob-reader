// Automatic tests for exact-place.ts: the `#obr=…` part for EPUB and .txt, and Obsidian's PDF
// `#page=…&selection=…` part (stage 4.8 spec §2).

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	bookPlaceSubpath,
	isBookPlaceSubpath,
	pdfPlaceSubpath,
	readBookPlaceSubpath,
	readPdfPlaceSubpath,
	wordsCheck,
} from "../src/notes/exact-place.ts";

const ALICE = "epubcfi(/6/14!/4/2/10,/1:0,/3:57)";

test("a plain CFI is written as it is, with at and w", () => {
	const subpath = bookPlaceSubpath({ cfi: ALICE, at: 0.34123, words: "0a1b2c3d" });
	assert.equal(subpath, "#obr=epubcfi(/6/14!/4/2/10,/1:0,/3:57)&at=0.3412&w=0a1b2c3d");
	assert.deepEqual(readBookPlaceSubpath(subpath), { cfi: ALICE, at: 0.3412, words: "0a1b2c3d" });
});

test("characters that break a [[link]] are written as %xx and read back", () => {
	const cfi = "epubcfi(/6/14[chap 3]!/4/2[p#1|x^y]/10:5[a&b=c%d])";
	const subpath = bookPlaceSubpath({ cfi, at: null, words: null });
	assert.equal(subpath, "#obr=epubcfi(/6/14%5Bchap%203%5D!/4/2%5Bp%231%7Cx%5Ey%5D/10:5%5Ba%26b%3Dc%25d%5D)");
	assert.doesNotMatch(subpath.slice(1), /[[\]|#^ ]/);
	assert.deepEqual(readBookPlaceSubpath(subpath), { cfi, at: null, words: null });
});

test("Obsidian may hand the part over already decoded: it's still read", () => {
	const cfi = "epubcfi(/6/14[chap3]!/4/2/10:5)";
	assert.deepEqual(readBookPlaceSubpath(`#obr=${cfi}&at=0.5`), { cfi, at: 0.5, words: null });
});

test("without the leading # it's read too", () => {
	assert.equal(readBookPlaceSubpath(`obr=${ALICE}`)?.cfi, ALICE);
});

test("the fraction is kept between 0 and 1, with 4 places", () => {
	assert.equal(bookPlaceSubpath({ cfi: ALICE, at: 1.5, words: null }), `#obr=${ALICE}&at=1`);
	assert.equal(bookPlaceSubpath({ cfi: ALICE, at: -0.2, words: null }), `#obr=${ALICE}&at=0`);
	assert.equal(bookPlaceSubpath({ cfi: ALICE, at: 0.123456, words: null }), `#obr=${ALICE}&at=0.1235`);
});

test("a bad at or w is left out, the CFI is still read", () => {
	assert.deepEqual(readBookPlaceSubpath(`#obr=${ALICE}&at=x&w=123`), { cfi: ALICE, at: null, words: null });
	assert.deepEqual(readBookPlaceSubpath(`#obr=${ALICE}&at=2&w=ABCDEFGH`), { cfi: ALICE, at: null, words: null });
	assert.deepEqual(readBookPlaceSubpath(`#obr=${ALICE}&at=`), { cfi: ALICE, at: null, words: null });
});

test("other # parts aren't ours", () => {
	for (const other of ["#Chapter 3", "#page=12", "#^block", "#obr=", "#obr=chapter3.xhtml", "", "#at=0.5"]) {
		assert.equal(readBookPlaceSubpath(other), null, other);
		assert.equal(isBookPlaceSubpath(other), false, other);
	}
	assert.equal(isBookPlaceSubpath(undefined), false);
	assert.equal(isBookPlaceSubpath(`#obr=${ALICE}`), true);
});

test("the words check: 8 letters, the same without spaces and line breaks, different words differ", () => {
	const check = wordsCheck("What IS a Caucus-race?");
	assert.match(check, /^[0-9a-f]{8}$/);
	assert.equal(wordsCheck("What IS a\nCaucus-race?"), check);
	assert.equal(wordsCheck("  What  IS a Caucus-race? "), check);
	assert.notEqual(wordsCheck("What IS a Caucus-race!"), check);
	assert.notEqual(wordsCheck("我喜欢读书"), wordsCheck("我喜欢看书"));
	assert.equal(bookPlaceSubpath({ cfi: ALICE, at: null, words: check }), `#obr=${ALICE}&w=${check}`);
	assert.equal(readBookPlaceSubpath(`#obr=${ALICE}&w=${check}`)?.words, check);
});

test("the PDF form is Obsidian's own", () => {
	assert.equal(pdfPlaceSubpath(12, { start: 4, startLetter: 0, end: 5, endLetter: 20 }), "#page=12&selection=4,0,5,20");
	assert.equal(pdfPlaceSubpath(12, { start: 4, startLetter: 0, end: 5, endLetter: 20 }, "0a1b2c3d"), "#page=12&selection=4,0,5,20&w=0a1b2c3d");
	assert.equal(pdfPlaceSubpath(40, null, "0a1b2c3d"), "#page=40");
	assert.equal(pdfPlaceSubpath(40, null), "#page=40");
	assert.equal(readPdfPlaceSubpath("#page=12&selection=4,0,5,20&w=0a1b2c3d")?.words, "0a1b2c3d");
	assert.equal(readPdfPlaceSubpath("#page=12&selection=4,0,5,20&w=zz")?.words, null);
	assert.deepEqual(readPdfPlaceSubpath("#page=12&selection=4,0,5,20"), {
		page: 12,
		selection: { start: 4, startLetter: 0, end: 5, endLetter: 20 },
		words: null,
	});
	assert.deepEqual(readPdfPlaceSubpath("#page=40"), { page: 40, selection: null, words: null });
	assert.deepEqual(readPdfPlaceSubpath("#page=40&selection=1,2,3"), { page: 40, selection: null, words: null });
	assert.equal(readPdfPlaceSubpath("#page=0"), null);
	assert.equal(readPdfPlaceSubpath(`#obr=${ALICE}`), null);
});
