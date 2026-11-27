// Automatic tests for dates.ts: reading any date style Excel writes (spec §9.5 rule 3).

import { test } from "node:test";
import assert from "node:assert/strict";
import { dateOrderOf, readDate } from "../src/dates.ts";

test("Ob Reader's own style stays as it is", () => {
	assert.equal(readDate("2026-11-25", "mdy"), "2026-11-25");
	assert.equal(readDate(" 2026-1-5 ", "mdy"), "2026-01-05");
});

test("the year first: the Chinese styles", () => {
	assert.equal(readDate("2026/11/25", "mdy"), "2026-11-25");
	assert.equal(readDate("2026/1/5", "dmy"), "2026-01-05");
	assert.equal(readDate("2026.11.25", "mdy"), "2026-11-25");
	assert.equal(readDate("2026年11月25日", "mdy"), "2026-11-25");
	assert.equal(readDate("2026年11月25日星期三", "mdy"), "2026-11-25");
});

test("your computer's style (US, month first)", () => {
	assert.equal(readDate("11/25/2026", "mdy"), "2026-11-25");
	assert.equal(readDate("3/4/2026", "mdy"), "2026-03-04");
	assert.equal(readDate("11/25/26", "mdy"), "2026-11-25");
});

test("the UK and European styles (day first)", () => {
	assert.equal(readDate("25/11/2026", "dmy"), "2026-11-25");
	assert.equal(readDate("3/4/2026", "dmy"), "2026-04-03");
	assert.equal(readDate("25.11.2026", "dmy"), "2026-11-25");
	assert.equal(readDate("25-11-26", "dmy"), "2026-11-25");
});

test("month names", () => {
	assert.equal(readDate("25-Nov-26", "mdy"), "2026-11-25");
	assert.equal(readDate("25 November 2026", "mdy"), "2026-11-25");
	assert.equal(readDate("Nov 25, 2026", "dmy"), "2026-11-25");
	assert.equal(readDate("November 25, 2026", "mdy"), "2026-11-25");
	assert.equal(readDate("Wednesday, November 25, 2026", "mdy"), "2026-11-25");
	assert.equal(readDate("Sept 3, 2026", "mdy"), "2026-09-03");
});

test("a time after the date is dropped", () => {
	assert.equal(readDate("11/25/2026 0:00", "mdy"), "2026-11-25");
	assert.equal(readDate("2026/11/25 8:30:00", "mdy"), "2026-11-25");
	assert.equal(readDate("11/25/2026 8:30 PM", "mdy"), "2026-11-25");
});

test("Excel's own day number", () => {
	assert.equal(readDate("46351", "mdy"), "2026-11-25");
	assert.equal(readDate("1", "mdy"), null); // too small to be a date
});

test("things that aren't dates are left alone (null)", () => {
	assert.equal(readDate("", "mdy"), null);
	assert.equal(readDate("yesterday", "mdy"), null);
	assert.equal(readDate("2026-02-30", "mdy"), null); // no February 30
	assert.equal(readDate("13/13/2026", "mdy"), null);
	assert.equal(readDate("25/11/2026", "mdy"), null); // month 25: only works day first
	assert.equal(readDate("Foo 25, 2026", "mdy"), null);
});

test("the whole file settles which number comes first", () => {
	assert.equal(dateOrderOf(["3/4/2026", "11/25/2026"], "dmy"), "mdy"); // 25 can only be the day
	assert.equal(dateOrderOf(["3/4/2026", "25/11/2026"], "mdy"), "dmy");
	assert.equal(dateOrderOf(["3/4/2026", "2026-11-25"], "dmy"), "dmy"); // nothing settles it: your computer's style
	assert.equal(dateOrderOf([], "mdy"), "mdy");
});
