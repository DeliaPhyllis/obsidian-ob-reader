// Automatic tests for text-decode.ts: reading a .txt file's bytes as text (spec §7.1).

import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeText, oldEncodingFor } from "../src/books/text-decode.ts";

// Bytes written by hand: "中文" saved as GBK, "日本" as Shift-JIS, "한국" as EUC-KR,
// "Мир" as Windows-1251, "café" as Windows-1252.
const GBK_CHINESE = [0xd6, 0xd0, 0xce, 0xc4];
const SHIFT_JIS_JAPAN = [0x93, 0xfa, 0x96, 0x7b];
const EUC_KR_KOREA = [0xc7, 0xd1, 0xb1, 0xb9];
const WINDOWS_1251_PEACE = [0xcc, 0xe8, 0xf0];
const WINDOWS_1252_CAFE = [0x63, 0x61, 0x66, 0xe9];

function bytes(...parts: (number[] | string)[]): Uint8Array {
	const all: number[] = [];
	for (const part of parts) all.push(...(typeof part === "string" ? Array.from(new TextEncoder().encode(part)) : part));
	return new Uint8Array(all);
}

function textOf(data: Uint8Array, language: string | undefined): string {
	const result = decodeText(data, language);
	if ("problem" in result) throw new Error("not text");
	return result.text;
}

test("each language has its old encoding", () => {
	assert.equal(oldEncodingFor("zh"), "gb18030");
	assert.equal(oldEncodingFor("ja"), "shift_jis");
	assert.equal(oldEncodingFor("ko"), "euc-kr");
	assert.equal(oldEncodingFor("ru"), "windows-1251");
	assert.equal(oldEncodingFor("en"), "windows-1252");
	assert.equal(oldEncodingFor("de"), "windows-1252");
	assert.equal(oldEncodingFor("fr"), "windows-1252");
	// Any other language, a name Ob Reader doesn't know, or none: GB18030.
	assert.equal(oldEncodingFor("sw"), "gb18030");
	assert.equal(oldEncodingFor("Swahilii"), "gb18030");
	assert.equal(oldEncodingFor(undefined), "gb18030");
});

test("UTF-8 is read first, in every language", () => {
	const data = bytes("Alice was beginning — 中文 — café");
	assert.deepEqual(decodeText(data, "en"), { text: "Alice was beginning — 中文 — café", encoding: "utf-8" });
	assert.equal(textOf(data, "zh"), "Alice was beginning — 中文 — café");
});

test("a BOM names the encoding, and is taken away", () => {
	assert.deepEqual(decodeText(bytes([0xef, 0xbb, 0xbf], "Hello"), "en"), { text: "Hello", encoding: "utf-8" });
	// UTF-16: two bytes for each letter, the small end first (le) or the big end first (be).
	assert.deepEqual(decodeText(bytes([0xff, 0xfe, 0x48, 0x00, 0x2d, 0x4e]), "zh"), { text: "H中", encoding: "utf-16le" });
	assert.deepEqual(decodeText(bytes([0xfe, 0xff, 0x00, 0x48, 0x4e, 0x2d]), "zh"), { text: "H中", encoding: "utf-16be" });
});

test("an old Chinese file (GBK) is read with GB18030", () => {
	assert.deepEqual(decodeText(bytes(GBK_CHINESE, "\r\n"), "zh"), { text: "中文\r\n", encoding: "gb18030" });
	// A language with no old encoding of its own tries GB18030 too.
	assert.equal(textOf(bytes(GBK_CHINESE), "sw"), "中文");
});

test("Japanese, Korean, Russian and English old files", () => {
	assert.equal(textOf(bytes(SHIFT_JIS_JAPAN), "ja"), "日本");
	assert.equal(textOf(bytes(EUC_KR_KOREA), "ko"), "한국");
	assert.equal(textOf(bytes(WINDOWS_1251_PEACE), "ru"), "Мир");
	assert.equal(textOf(bytes(WINDOWS_1252_CAFE), "en"), "café");
	assert.equal(textOf(bytes(WINDOWS_1252_CAFE), "de"), "café");
});

test("a file that isn't text at all doesn't fit any encoding", () => {
	// The start of a zip file (a .cbz or .epub renamed to .txt): full of 0 bytes.
	const zip = bytes([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00, 0x08, 0x00, 0x8c, 0x5a, 0x00, 0x00, 0xff, 0x01]);
	assert.deepEqual(decodeText(zip, "en"), { problem: "not-text" });
	assert.deepEqual(decodeText(zip, "zh"), { problem: "not-text" });
	// UTF-16 with no BOM: a 0 byte between the letters.
	assert.deepEqual(decodeText(bytes([0x48, 0x00, 0x69, 0x00]), "en"), { problem: "not-text" });
	// A BOM, but the bytes after it aren't UTF-8.
	assert.deepEqual(decodeText(bytes([0xef, 0xbb, 0xbf], GBK_CHINESE), "zh"), { problem: "not-text" });
});

test("a very few control characters are allowed, and taken out", () => {
	// The "end of file" mark (26) an old DOS editor put at the end of a long text.
	const long = "a".repeat(1000);
	assert.equal(textOf(bytes(long, [26]), "en"), long);
	// Tabs, new lines and form feeds are normal.
	assert.equal(textOf(bytes("a\tb\r\nc\fd"), "en"), "a\tb\r\nc\fd");
	// A short text with one is refused: more than 1 in 1,000.
	assert.deepEqual(decodeText(bytes("abc", [26]), "en"), { problem: "not-text" });
});

test("an empty file is an empty text", () => {
	assert.deepEqual(decodeText(new Uint8Array(0), "en"), { text: "", encoding: "utf-8" });
	assert.deepEqual(decodeText(new ArrayBuffer(0), "en"), { text: "", encoding: "utf-8" });
});
