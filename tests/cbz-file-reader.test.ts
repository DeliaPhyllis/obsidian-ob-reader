// Automatic tests for cbz-file-reader.ts: a CBZ file read by pieces from the disk (release 1.8.1,
// spec §2.2). small-comic.cbz is a tiny zip made for these tests: page01.png (76,800 bytes, packed),
// page02.PNG ("second page", not packed) and a ComicInfo.xml.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";
import { CbzFileReader } from "../src/books/cbz-file-reader.ts";
import { BlobWriter, TextWriter, ZipReader, configure } from "../src/vendor/foliate-js/vendor/zip.js";

const COMIC = path.join(path.dirname(fileURLToPath(import.meta.url)), "small-comic.cbz");
const BYTES = new Uint8Array(fs.readFileSync(COMIC));

test("the reader knows the file's size", async () => {
	const reader = await CbzFileReader.open(COMIC);
	try {
		assert.equal(reader.size, BYTES.length);
	} finally {
		await reader.close();
	}
});

test("it reads the right bytes at an offset", async () => {
	const reader = await CbzFileReader.open(COMIC);
	try {
		assert.deepEqual(await reader.readUint8Array(0, 4), BYTES.subarray(0, 4)); // "PK\x03\x04"
		assert.deepEqual(await reader.readUint8Array(100, 50), BYTES.subarray(100, 150));
		assert.deepEqual(await reader.readUint8Array(0, BYTES.length), BYTES);
	} finally {
		await reader.close();
	}
});

test("at the end of the file it gives what's there, and nothing after it", async () => {
	const reader = await CbzFileReader.open(COMIC);
	try {
		const last = await reader.readUint8Array(BYTES.length - 10, 100);
		assert.deepEqual(last, BYTES.subarray(BYTES.length - 10));
		assert.equal((await reader.readUint8Array(BYTES.length, 10)).length, 0);
		assert.equal((await reader.readUint8Array(BYTES.length + 5, 10)).length, 0);
	} finally {
		await reader.close();
	}
});

test("zip.js reads the comic's file list and pictures through it", async () => {
	configure({ useWebWorkers: false });
	const reader = await CbzFileReader.open(COMIC);
	const zip = new ZipReader(reader);
	try {
		const entries = await zip.getEntries();
		assert.deepEqual(
			entries.map((entry) => entry.filename),
			["page01.png", "page02.PNG", "ComicInfo.xml"],
		);
		const [first, second, info] = entries;
		const packed = await first!.getData(new BlobWriter("image/png"));
		assert.equal(packed.size, 256 * 300);
		assert.equal(packed.type, "image/png");
		const firstBytes = new Uint8Array(await packed.arrayBuffer());
		assert.equal(firstBytes[255], 255);
		assert.equal(firstBytes[256], 0);
		assert.equal(await (await second!.getData(new BlobWriter())).text(), "second page");
		assert.match(await info!.getData(new TextWriter()), /<LanguageISO>en<\/LanguageISO>/);
	} finally {
		await zip.close();
		await reader.close();
	}
});

test("a small piece size still reads a whole picture (the stream reads piece by piece)", async () => {
	configure({ useWebWorkers: false });
	const reader = await CbzFileReader.open(COMIC);
	const zip = new ZipReader(reader);
	try {
		const entries = await zip.getEntries();
		reader.chunkSize = 64; // set after getEntries, as zip.js sets its own
		const second = entries[1]!;
		assert.equal(await (await second.getData(new BlobWriter())).text(), "second page");
		const packed = await entries[0]!.getData(new BlobWriter());
		assert.equal(packed.size, 256 * 300);
	} finally {
		await zip.close();
		await reader.close();
	}
});

test("close() closes the file once; a second close() is fine", async () => {
	const reader = await CbzFileReader.open(COMIC);
	const first = reader.close();
	const second = reader.close();
	assert.equal(first, second);
	await first;
	await assert.rejects(reader.readUint8Array(0, 4));
});

test("a file that isn't there can't be opened", async () => {
	await assert.rejects(CbzFileReader.open(path.join(path.dirname(COMIC), "no-such-comic.cbz")));
});
