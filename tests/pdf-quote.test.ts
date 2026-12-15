// Automatic tests for pdf-quote.ts: a PDF quote's line ends joined (stage 4.8 step 3).

import { test } from "node:test";
import assert from "node:assert/strict";
import { joinPdfLines } from "../src/pdf/pdf-quote.ts";

test("English lines are joined with a space", () => {
	assert.equal(joinPdfLines("The Mole had been working\nvery hard all the morning"), "The Mole had been working very hard all the morning");
});

test("spaces around a line end and empty lines go", () => {
	assert.equal(joinPdfLines("  one  \n\n  two \r\nthree  "), "one two three");
});

test("Chinese lines are joined with nothing", () => {
	assert.equal(joinPdfLines("欧洲中世纪的\n历史，从五世纪\n开始。"), "欧洲中世纪的历史，从五世纪开始。");
});

test("Chinese next to English gets a space", () => {
	assert.equal(joinPdfLines("见 Pirenne\n的书"), "见 Pirenne 的书");
});

test("a hyphen at a line end stays, with no space", () => {
	assert.equal(joinPdfLines("a well-\nknown river"), "a well-known river");
});

test("one line is kept as it is", () => {
	assert.equal(joinPdfLines("Spring was moving in the air"), "Spring was moving in the air");
});
