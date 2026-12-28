// Automatic tests for the text sets (stage 3.5 spec §2, §17): both sets have the same names, the
// Follow Obsidian rule, the switch, the samples, and the load-order guard (no file reads a text
// when it's first loaded, before onload chooses the set).

import { QUESTION_KINDS } from "../src/review/question-kinds.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { EN } from "../src/texts/en.ts";
import { ZH } from "../src/texts/zh.ts";
import { TEXTS, TEXT_SETS, interfaceLanguageOf, interfaceSettingFrom, useTextSet } from "../src/texts.ts";
import { CHINESE_MEANINGS } from "../src/language-records.ts";

// Every name in a set, with nested lists ("statusNames.known") and each small function's number of
// inputs ("pageOf()2").
function shape(set: object, prefix = ""): string[] {
	return Object.entries(set)
		.flatMap(([name, value]: [string, unknown]) => {
			if (typeof value === "function") return [`${prefix}${name}()${value.length}`];
			if (typeof value === "object" && value !== null) return shape(value, `${prefix}${name}.`);
			return [`${prefix}${name}`];
		})
		.sort();
}

test("the 简体中文 set has exactly the English set's names and inputs (the run-time check)", () => {
	assert.deepEqual(shape(ZH), shape(EN));
	assert.ok(shape(EN).length > 300);
	assert.deepEqual(Object.keys(TEXT_SETS).sort(), ["en", "zh"]);
});

test("the setting in data.json: missing or unknown → Follow Obsidian", () => {
	assert.equal(interfaceSettingFrom(undefined), "obsidian");
	assert.equal(interfaceSettingFrom("fr"), "obsidian");
	assert.equal(interfaceSettingFrom(3), "obsidian");
	assert.equal(interfaceSettingFrom("obsidian"), "obsidian");
	assert.equal(interfaceSettingFrom("en"), "en");
	assert.equal(interfaceSettingFrom("zh"), "zh");
});

test("Follow Obsidian: a code starting with zh → 简体中文, every other → English", () => {
	assert.equal(interfaceLanguageOf("obsidian", "zh"), "zh");
	assert.equal(interfaceLanguageOf("obsidian", "zh-TW"), "zh");
	assert.equal(interfaceLanguageOf("obsidian", "en"), "en");
	assert.equal(interfaceLanguageOf("obsidian", "de"), "en");
	assert.equal(interfaceLanguageOf("obsidian", ""), "en");
	// A chosen language wins over Obsidian's.
	assert.equal(interfaceLanguageOf("en", "zh"), "en");
	assert.equal(interfaceLanguageOf("zh", "en"), "zh");
});

test("TEXTS is English at first, and points at the chosen set after useTextSet", () => {
	assert.equal(TEXTS, EN);
	useTextSet("zh");
	assert.equal(TEXTS.statusNames.known, "已掌握");
	useTextSet("en");
	assert.equal(TEXTS.statusNames.known, "Known");
});

test("the 简体中文 samples: Status names, Settings headings, Word-form kinds, days", () => {
	assert.deepEqual(Object.values(ZH.statusNames), ["新词", "学习中 1", "学习中 2", "学习中 3", "已掌握", "忽略"]);
	assert.equal(ZH.settingsReader, "学习视图");
	assert.equal(ZH.settingsGeneral, "常规");
	// The same names as the Meaning language record, so the "→" line names each kind once (spec §8).
	assert.deepEqual(ZH.formKinds, CHINESE_MEANINGS.formKindNames);
	assert.equal(ZH.fullDay("2026-12-04"), "2026年12月4日");
	assert.equal(ZH.lastRead({ kind: "date", day: 4, month: 11, year: null }), "12月4日");
	assert.equal(ZH.lastRead({ kind: "date", day: 4, month: 11, year: 2025 }), "2025年12月4日");
	// The English days are as before.
	assert.equal(EN.fullDay("2026-12-04"), "4 Dec 2026");
	assert.equal(EN.lastRead({ kind: "date", day: 4, month: 11, year: 2025 }), "4 Dec 2025");
	// The setting's own name is in both languages in both sets.
	assert.equal(ZH.settingsInterfaceLanguage, EN.settingsInterfaceLanguage);
});

// Every text by name, with each small function as its code ("pageOf" → "(page, pageCount) => …"), so
// a function the 简体中文 set never translated looks exactly like the English one.
function texts(set: object, prefix = ""): Map<string, string> {
	const found = new Map<string, string>();
	for (const [name, value] of Object.entries(set) as [string, unknown][]) {
		if (typeof value === "object" && value !== null) {
			for (const [inner, text] of texts(value, `${prefix}${name}.`)) found.set(inner, text);
		} else found.set(`${prefix}${name}`, String(value));
	}
	return found;
}

// The texts allowed to be the same in both sets (spec §17): names, symbols, examples and formats
// with no words in them.
const SAME_IN_BOTH = [
	"readerTabNoFile", // "Ob Reader"
	"settingsInterfaceLanguage", // in both languages on purpose (spec §2.1)
	"examLabels.zk",
	"examLabels.gk",
	"examLabels.cet4",
	"examLabels.cet6",
	"examLabels.ky",
	"examLabels.ielts",
	"examLabels.toefl",
	"examLabels.gre",
	"countNumber",
	"picked",
	"moreButtons",
	"foldLine",
	"removeMark",
	"formLine",
	"askAiAnswer",
	"askAiAgain",
	"settingsApiAddressExample",
	"settingsModelExample",
	"progressLine",
	"fontSmaller",
	"fontBigger",
	"spacingLess",
	"spacingMore",
	"percent",
	"noNumber", // stage 4.8: "—", a number Book details has none of
	"lineSpacing",
	"bookType",
	"joined",
	"moreTags", // stage 4.8: "+2", the tags a card doesn't show
	"cardSizes.s", // S · M · L on the Shelf (spec §10)
	"cardSizes.m",
	"cardSizes.l",
	"vocabularyStatusButtons.learning-1", // "1": only a number (stage 5 step 3)
	"vocabularyStatusButtons.learning-2",
	"vocabularyStatusButtons.learning-3",
].sort();

test("no 简体中文 text is still the English one, except the allowed list (spec §17)", () => {
	const english = texts(EN);
	const same = [...texts(ZH)].filter(([name, text]) => english.get(name) === text).map(([name]) => name);
	assert.deepEqual(same.sort(), SAME_IN_BOTH);
});

test("⇅'s hint on the Shelf follows Show Reader progress (release 1.14.1)", () => {
	assert.equal(ZH.sortDirection("progress", true, false), "阅读进度降序");
	assert.equal(ZH.sortDirection("progress", true, true), "学习进度降序");
	assert.equal(ZH.sortDirection("progress", false, true), "学习进度升序");
	assert.equal(EN.sortDirection("progress", true, true), "Most studied first");
	assert.equal(EN.sortDirection("lastRead", false, true), "Oldest first");
});

test("a few 简体中文 texts with numbers and names filled in", () => {
	assert.equal(ZH.pageOf(3, 12), "第 3 页，共 12 页");
	assert.equal(ZH.finishPage(4, "page"), "✓ 4 个新词 → 已掌握，下一页");
	assert.equal(ZH.finishPage(0, "chapter"), "✓ 下一章");
	assert.equal(ZH.notABookFile(["EPUB", "CBZ", ".txt"], "a.pdf"), "只能添加 EPUB、CBZ 和 .txt 文件：a.pdf");
	assert.equal(ZH.importNoFiles(["EPUB", ".txt"]), "这个仓库里还没有 EPUB 或 .txt 文件。");
	assert.equal(ZH.readingTime(200), "3 小时 20 分钟");
	assert.equal(ZH.formLine("saw", "see", "过去式"), "saw → see (过去式)");
	// "LWT" never shows on screen (spec §3.2).
	assert.ok(![...texts(ZH).values()].some((text) => text.includes("LWT")));
});

// Load order (spec §17): a TEXTS read outside any function, or in a class field's first value, runs
// when the file loads, before onload chooses the set, so it would stay English.
function earlyReads(file: string): number[] {
	const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
	const lines: number[] = [];
	const visit = (node: ts.Node, early: boolean): void => {
		if (early && ts.isIdentifier(node) && node.text === "TEXTS" && !ts.isImportSpecifier(node.parent)) {
			lines.push(source.getLineAndCharacterOfPosition(node.getStart()).line + 1);
		}
		// Inside a function, nothing runs at load. A class field's first value runs when the object is
		// made (main.ts's fields: before onload), so it counts as early.
		const inFunction = ts.isFunctionLike(node);
		ts.forEachChild(node, (child) => visit(child, early && !inFunction));
	};
	ts.forEachChild(source, (child) => visit(child, true));
	return lines;
}

function sourceFiles(folder: string): string[] {
	return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
		const path = join(folder, entry.name);
		if (entry.isDirectory()) return entry.name === "vendor" || entry.name === "texts" ? [] : sourceFiles(path);
		return entry.name.endsWith(".ts") && path !== join("src", "texts.ts") ? [path] : [];
	});
}

test("no file reads a text when it's first loaded (load order)", () => {
	const found = sourceFiles("src").flatMap((file) => earlyReads(file).map((line) => `${file}:${line}`));
	assert.deepEqual(found, []);
});

// Release 1.15.0: the kinds of question are named by their ids.
test("every kind of question in a quick review has a name in both languages", () => {
	const ids = QUESTION_KINDS.map((kind) => kind.id);
	assert.deepEqual(Object.keys(EN.reviewKindNames), ids);
	assert.deepEqual(Object.keys(ZH.reviewKindNames), ids);
});
