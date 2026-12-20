// Automatic tests for dictionary-download.ts: the Dictionary Download button's rules
// (stage 3.5, spec §9). Run with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	OLD_DICTIONARY_FILE,
	downloadUrl,
	failureOf,
	dictionaryPlaces,
	inDictionaryFolder,
	lineWithSize,
	oldPlaces,
	oldPlacesOf,
	shouldMove,
	stateBeforeReading,
	stateLine,
	stateOf,
} from "../src/words/dictionary-download.ts";
import { ECDICT_EN_ZH, ENGLISH, dictionaryFileName } from "../src/language-records.ts";
import { EN } from "../src/texts/en.ts";
import { ZH } from "../src/texts/zh.ts";

test("the file name comes from the Dictionary pair (spec §9.4)", () => {
	assert.equal(dictionaryFileName("en-zh"), "dictionary-en-zh.tsv");
	assert.equal(dictionaryFileName("en-en"), "dictionary-en-en.tsv");
	assert.equal(ENGLISH.dictionary.file, "dictionary-en-zh.tsv");
	assert.equal(OLD_DICTIONARY_FILE, "dictionary.tsv");
});

test("a file moves only when its new place is empty", () => {
	assert.equal(shouldMove(false, true), true); // NowWeOn after the update
	assert.equal(shouldMove(true, true), false); // both: keep the new one, leave the old alone
	assert.equal(shouldMove(true, false), false); // already moved
	assert.equal(shouldMove(false, false), false); // none: the "missing" message
});

test("step 7: the Dictionary and its license move into dictionaries/, the new name first", () => {
	assert.equal(inDictionaryFolder("dictionary-en-zh.tsv"), "dictionaries/dictionary-en-zh.tsv");
	assert.deepEqual(oldPlaces("dictionary-en-zh.tsv"), [
		{ from: "dictionary-en-zh.tsv", to: "dictionaries/dictionary-en-zh.tsv" },
		{ from: "dictionary.tsv", to: "dictionaries/dictionary-en-zh.tsv" },
		{ from: "ECDICT-LICENSE.txt", to: "dictionaries/ECDICT-LICENSE.txt" },
	]);
});

test("the address is the release of your own version (spec §9.2)", () => {
	assert.equal(
		downloadUrl("1.4.0", "dictionary-en-zh.tsv"),
		"https://github.com/DeliaPhyllis/obsidian-ob-reader/releases/download/1.4.0/dictionary-en-zh.tsv",
	);
	assert.equal(
		downloadUrl("1.4.0", "ECDICT-LICENSE.txt"),
		"https://github.com/DeliaPhyllis/obsidian-ob-reader/releases/download/1.4.0/ECDICT-LICENSE.txt",
	);
});

test("a download's check: status 200 and some words", () => {
	assert.equal(failureOf(200, 400000), null);
	assert.deepEqual(failureOf(404, 0), { kind: "status", status: 404 });
	assert.deepEqual(failureOf(500, 0), { kind: "status", status: 500 });
	assert.deepEqual(failureOf(200, 0), { kind: "no-words" });
});

test("the state line in English (spec §9.1)", () => {
	assert.deepEqual(stateOf(0), { kind: "missing" });
	assert.equal(stateLine(stateOf(400000), EN), "✓ 400,000 words");
	assert.equal(stateLine(stateOf(0), EN), "✗ Not downloaded");
	assert.equal(stateLine({ kind: "downloading", megabytes: 25 }, EN), "Downloading (about 25 MB)…");
	assert.equal(stateLine({ kind: "downloaded", words: 400000 }, EN), "✓ Ready: 400,000 words");
	const failed = (failure: Parameters<typeof stateLine>[0]) => stateLine(failure, EN);
	assert.equal(
		failed({ kind: "failed", failure: { kind: "status", status: 404 } }),
		"✗ Download failed: GitHub has no such file (404).",
	);
	assert.equal(failed({ kind: "failed", failure: { kind: "status", status: 503 } }), "✗ Download failed: GitHub answered 503.");
	assert.equal(
		failed({ kind: "failed", failure: { kind: "connection" } }),
		"✗ Download failed: can't reach GitHub. Check your internet connection.",
	);
	assert.equal(failed({ kind: "failed", failure: { kind: "no-words" } }), "✗ Download failed: the file has no words in it.");
});

// Stage 11 step 4 (spec §3.3): a pair whose file is there but isn't read yet (German's, before the
// first German book): "✓ Downloaded", no word count; the button says "Download again".
test("a file there but not read yet: ✓ Downloaded", () => {
	assert.deepEqual(stateBeforeReading(true), { kind: "on-disk" });
	assert.deepEqual(stateBeforeReading(false), { kind: "missing" });
	assert.equal(stateLine(stateBeforeReading(true), EN), "✓ Downloaded");
	assert.equal(stateLine(stateBeforeReading(true), ZH), "✓ 已下载");
	assert.equal(stateLine(stateBeforeReading(false), EN), "✗ Not downloaded");
	assert.equal(stateLine({ kind: "downloading", megabytes: 15 }, EN), "Downloading (about 15 MB)…");
});

// Stage 11 step 4: the console line names the pair, as there are two Dictionaries now.
test("the console line names the Dictionary pair", () => {
	assert.equal(
		EN.dictionaryReadyLog(EN.dictionaryPairNames["de-en"], 316852, 900),
		"Ob Reader: the Dictionary German → English (Wiktionary) is ready (316,852 words, 900 ms)",
	);
	assert.equal(
		ZH.dictionaryReadyLog(ZH.dictionaryPairNames["en-zh"], 400000, 1200),
		"Ob Reader：词典 英语 → 中文（ECDICT） 已就绪（400,000 个词，1200 ms）",
	);
});

test("the state line in 简体中文", () => {
	assert.equal(stateLine(stateOf(400000), ZH), "✓ 400,000 个词");
	assert.equal(stateLine(stateOf(0), ZH), "✗ 未下载");
	assert.equal(stateLine({ kind: "downloaded", words: 400000 }, ZH), "✓ 已就绪：400,000 个词");
	assert.equal(stateLine({ kind: "failed", failure: { kind: "connection" } }, ZH), "✗ 下载失败：无法连接 GitHub，请检查网络连接。");
});

test("Settings lists the Dictionaries you have and those downloading; the others are in the drop-down", () => {
	type State = Parameters<typeof stateLine>[0];
	const states: Record<string, State> = {
		"en-zh": { kind: "ready", words: 400000 },
		"de-en": { kind: "on-disk" },
		"da-en": { kind: "missing" },
		"fr-en": { kind: "downloading", megabytes: 9 },
		"es-en": { kind: "failed", failure: { kind: "connection" } },
	};
	const stateOf = (pair: string): State => states[pair] ?? { kind: "missing" };
	const has = (pair: string) => ["ready", "on-disk", "downloaded"].includes(stateOf(pair).kind);
	assert.deepEqual(
		dictionaryPlaces(Object.keys(states), has, stateOf),
		{ listed: ["en-zh", "de-en", "fr-en"], toDownload: ["da-en", "es-en"] },
	);
	// A failed "Download again": the old Dictionary still works, so it stays listed.
	assert.deepEqual(
		dictionaryPlaces(["en-zh"], () => true, () => ({ kind: "failed", failure: { kind: "connection" } })),
		{ listed: ["en-zh"], toDownload: [] },
	);
});

test("a listed Dictionary's line gets its file's size", () => {
	assert.equal(lineWithSize({ kind: "on-disk" }, "✓ Downloaded", "14.3 MB"), "✓ Downloaded · 14.3 MB");
	assert.equal(lineWithSize({ kind: "ready", words: 1 }, "✓ 1 words", null), "✓ 1 words");
	assert.equal(
		lineWithSize({ kind: "downloading", megabytes: 9 }, "Downloading (about 9 MB)…", "1 KB"),
		"Downloading (about 9 MB)…",
	);
});

test("the missing message names the file and the Download button", () => {
	assert.equal(
		EN.dictionaryMissing("dictionary-en-zh.tsv"),
		"Ob Reader couldn't read its Dictionary (dictionary-en-zh.tsv in the plugin folder). You can still click and save Words, but the Word card shows no meanings. Download it in Settings → Ob Reader → Dictionary.",
	);
	assert.ok(ZH.dictionaryMissing("dictionary-en-zh.tsv").endsWith("请在“设置 → Ob Reader → 词典”中下载。"));
});

// --- Stage 11 step 2 (spec §3.3, guide "Where they meet" §4, §5): one Dictionary per pair ---

test("only English → Chinese moves from the old places next to main.js", () => {
	assert.deepEqual(oldPlacesOf(ECDICT_EN_ZH), oldPlaces("dictionary-en-zh.tsv"));
	// Every other pair came after 1.4.0, so it was never next to main.js.
	assert.deepEqual(oldPlacesOf({ pair: "de-en", file: "dictionary-de-en.tsv" }), []);
});

test("each pair's file and license come from the release of your version", () => {
	assert.equal(
		downloadUrl("1.9.1", ECDICT_EN_ZH.file),
		"https://github.com/DeliaPhyllis/obsidian-ob-reader/releases/download/1.9.1/dictionary-en-zh.tsv",
	);
	assert.equal(inDictionaryFolder(ECDICT_EN_ZH.licenseFile), "dictionaries/ECDICT-LICENSE.txt");
});

test("the download's size is the pair's", () => {
	assert.equal(stateLine({ kind: "downloading", megabytes: ECDICT_EN_ZH.megabytes }, EN), "Downloading (about 25 MB)…");
	assert.equal(stateLine({ kind: "downloading", megabytes: 15 }, EN), "Downloading (about 15 MB)…");
	assert.equal(stateLine({ kind: "downloading", megabytes: 25 }, ZH), "正在下载（约 25 MB）…");
	assert.equal(stateLine({ kind: "downloading", megabytes: 15 }, ZH), "正在下载（约 15 MB）…");
});

test("each pair has its name on its Settings line, as before for English", () => {
	assert.equal(EN.dictionaryPairNames[ECDICT_EN_ZH.pair], "English → Chinese (ECDICT)");
	assert.equal(ZH.dictionaryPairNames[ECDICT_EN_ZH.pair], "英语 → 中文（ECDICT）");
});
