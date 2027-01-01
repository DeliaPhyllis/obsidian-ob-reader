// Automatic tests for settings-summary.ts: the Settings part's groups and each folded card's grey
// one-line summary (stage 11.5 spec §8), in both text sets.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	SETTINGS_GROUPS,
	type SummaryFacts,
	cardName,
	groupName,
	groupSummary,
	shownSettingsKey,
} from "../src/settings-summary.ts";
import type { ObReaderSettings } from "../src/settings.ts";
import { EN } from "../src/texts/en.ts";
import { ZH } from "../src/texts/zh.ts";

// The settings a new Ob Reader starts with (settings.ts settingsFrom(undefined)), written out here
// because settings.ts needs Obsidian. Only what the summaries read matters.
function settings(): ObReaderSettings {
	return {
		interfaceLanguage: "obsidian",
		pageSize: "short",
		undoSeconds: 5,
		examLabels: true,
		ankiExportLanguage: "en",
		vocabularyWords: {},
		waitingClicks: [],
		readingLog: { open: [], rows: [], renames: [] },
		wordChanges: [],
		askAi: {
			button: "click",
			sendBookName: false,
			apiAddress: "https://api.deepseek.com",
			secretName: "deepseek",
			model: "deepseek-chat",
			wordPrompt: "",
			sentencePrompt: "",
			meaningLanguage: "zh",
		},
		books: { move: "turn", fontSize: 100, lineSpacing: 1.7, pages: "two", showHighlights: true },
		comics: {
			pages: "two",
			fit: "page",
			reader: {
				engine: "gemini",
				apiAddress: "",
				model: "",
				secretName: "",
				boxOrder: "y-x",
				answerShape: "schema",
				readWhen: "click",
			},
			pictureWidth: 0.5,
			pictureZoomed: false,
		},
		shelf: {} as ObReaderSettings["shelf"],
		audio: {} as ObReaderSettings["audio"],
		readAloud: { voices: {}, speed: 1, onClick: false },
	} as unknown as ObReaderSettings;
}

const LABELS: Record<string, string> = { zh: "中文 (Chinese)", en: "English", de: "Deutsch (German)" };
const FACTS: SummaryFacts = {
	languageLabel: (code) => LABELS[code] ?? code,
	askAiReady: true,
	voices: [
		{ language: "English", voice: "Zira" },
		{ language: "Deutsch", voice: null },
		{ language: "Dansk", voice: "Helle" },
	],
	dictionaries: { downloaded: 2, total: 3, downloading: false },
};

test("eight groups, each view's settings together (the order of Obsidian's Settings list too)", () => {
	assert.deepEqual(
		SETTINGS_GROUPS.map((group) => groupName(group, EN)),
		["General", "Reader", "✨ Ask AI", "Comics in the Reader", "Plain view", "Vocabulary", "Read aloud", "Dictionary"],
	);
	assert.deepEqual(
		SETTINGS_GROUPS.map((group) => groupName(group, ZH)),
		["常规", "学习视图", "✨ 问 AI", "学习视图中的漫画", "阅读视图", "生词本", "朗读", "词典"],
	);
});

test("a card's name has no emoji at its start (the card has its own icon)", () => {
	assert.equal(cardName("askAi", EN), "Ask AI");
	assert.equal(cardName("askAi", ZH), "问 AI");
	assert.equal(cardName("comicReader", EN), "Comics in the Reader");
});

test("every group's summary with the settings a new Ob Reader starts with", () => {
	const summaries = SETTINGS_GROUPS.map((group) => groupSummary(group, settings(), FACTS, EN));
	assert.deepEqual(summaries, [
		"Interface language: Follow Obsidian · Messages 5 s",
		"Short pages · Exam labels on",
		"deepseek-chat · 中文 (Chinese)",
		"Gemini (Google) · Only when I click",
		"Books: Turn pages · 100% · 1.7 · Two pages; Comics: Two pages · Whole page",
		"Anki export: English",
		"English: Zira · Deutsch: no voice · Dansk: Helle",
		"2 of 3 downloaded",
	]);
});

test("the same in 简体中文", () => {
	const summaries = SETTINGS_GROUPS.map((group) => groupSummary(group, settings(), FACTS, ZH));
	assert.deepEqual(summaries, [
		"界面语言：跟随 Obsidian · 消息 5 秒",
		"短页 · 显示考试标签",
		"deepseek-chat · 中文 (Chinese)",
		"Gemini（Google） · 仅在点击时",
		"书籍：翻页 · 100% · 1.7 · 双页；漫画：双页 · 整页",
		"Anki 导出：English",
		"English：Zira · Deutsch：无语音 · Dansk：Helle",
		"已下载 2/3",
	]);
});

test("Plain view says it only when highlights are off", () => {
	const off = settings();
	off.books.showHighlights = false;
	assert.equal(groupSummary("plainView", off, FACTS, EN), "Books: Turn pages · 100% · 1.7 · Two pages · Highlights off; Comics: Two pages · Whole page");
	assert.equal(groupSummary("plainView", off, FACTS, ZH), "书籍：翻页 · 100% · 1.7 · 双页 · 高亮已关闭；漫画：双页 · 整页");
});

test("summaries follow the settings", () => {
	const changed = settings();
	changed.interfaceLanguage = "zh";
	changed.pageSize = "none";
	changed.examLabels = false;
	changed.books.move = "scroll"; // Pages isn't said: it counts only when turning pages
	changed.books.fontSize = 120;
	changed.comics.fit = "width";
	changed.comics.reader.engine = "ollama";
	changed.comics.reader.readWhen = "whole";
	changed.ankiExportLanguage = "de";
	const facts: SummaryFacts = { ...FACTS, askAiReady: false, dictionaries: { downloaded: 1, total: 3, downloading: true } };
	assert.deepEqual(
		SETTINGS_GROUPS.map((group) => groupSummary(group, changed, facts, EN)),
		[
			"Interface language: 简体中文 · Messages 5 s",
			"No pages · Exam labels off",
			"Not set up · 中文 (Chinese)",
			"Ollama (this computer) · The whole comic when I open it",
			"Books: Scroll · 120% · 1.7; Comics: Two pages · Page width",
			"Anki export: Deutsch (German)",
			"English: Zira · Deutsch: no voice · Dansk: Helle",
			"Downloading…",
		],
	);
});

test("the shown settings' key changes with a setting, not with what changes while reading", () => {
	const before = shownSettingsKey(settings());
	const reading = settings();
	reading.comics.pictureWidth = 0.7;
	reading.comics.pictureZoomed = true;
	reading.wordChanges = [{ date: "2026-12-20", language: "en", from: "new", to: "learning-1", count: 1 }] as never;
	assert.equal(shownSettingsKey(reading), before);
	const changed = settings();
	changed.askAi.model = "deepseek-reasoner";
	assert.notEqual(shownSettingsKey(changed), before);
	const comic = settings();
	comic.comics.reader.readWhen = "next";
	assert.notEqual(shownSettingsKey(comic), before);
	const voice = settings();
	voice.readAloud.voices.en = "Microsoft Zira - English (United States)";
	assert.notEqual(shownSettingsKey(voice), before);
});
