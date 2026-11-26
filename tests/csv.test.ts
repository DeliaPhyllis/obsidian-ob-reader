// Automatic tests for csv.ts: reading and writing CSV tables (spec §9).

import { test } from "node:test";
import assert from "node:assert/strict";
import { BOM, formatCsv, parseCsv } from "../src/csv.ts";

test("simple rows and cells", () => {
	assert.deepEqual(parseCsv("Word,Status\r\nshop,Known\r\n"), [
		["Word", "Status"],
		["shop", "Known"],
	]);
});

test("the BOM at the start is skipped", () => {
	assert.deepEqual(parseCsv(BOM + "Word\r\nshop\r\n"), [["Word"], ["shop"]]);
});

test("lines may end with \\n only, and the last line may have no line break", () => {
	assert.deepEqual(parseCsv("a,b\nc,d"), [
		["a", "b"],
		["c", "d"],
	]);
});

test("quoted cells keep commas, quote marks and line breaks", () => {
	assert.deepEqual(parseCsv('"one, two","He said ""hi""","line 1\r\nline 2"\r\n'), [
		["one, two", 'He said "hi"', "line 1\r\nline 2"],
	]);
});

test("empty cells stay empty", () => {
	assert.deepEqual(parseCsv("a,,c\r\n,,\r\n"), [
		["a", "", "c"],
		["", "", ""],
	]);
});

test("a quote mark in the middle of a plain cell is just a character", () => {
	assert.deepEqual(parseCsv('5" screen,ok\r\n'), [['5" screen', "ok"]]);
});

test("writing puts quotes only where they're needed, and ends lines with \\r\\n", () => {
	assert.equal(formatCsv([["Word", "Meaning 1"], ["run", "vt. 经营"], ["say", 'He said "hi", then left.']]),
		'Word,Meaning 1\r\nrun,vt. 经营\r\nsay,"He said ""hi"", then left."\r\n');
});

test("what is written reads back the same", () => {
	const rows = [
		["Word", "Sentence 1", "Meaning 1"],
		["don't", "\"Don't,\" she said.\nThen she left.", "助动词; 不要"],
		["", "", ""],
	];
	assert.deepEqual(parseCsv(formatCsv(rows)), rows);
});
