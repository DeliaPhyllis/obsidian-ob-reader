// Automatic tests for the text sets (stage 3.5 spec §2, §17): both sets have the same names, the
// Follow Obsidian rule, the switch, the samples, and the load-order guard (no file reads a text
// when it's first loaded, before onload chooses the set).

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
	assert.equal(ZH.settingsReading, "阅读");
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
