// The Settings groups (设置分组) and their one-line summaries (摘要, stage 11.5 step 6, spec §8), with
// no Obsidian in it, so the tests can check them (tests/settings-summary.test.ts).
//
// Settings show in two places, drawn by the same code (settings.ts, SettingsDrawer): Obsidian's
// Settings → Ob Reader (a plain list, one heading per group) and the ⚙ part of the Ob Reader page
// (shelf/settings-part.ts: one folded card per group, with the group's summary in grey). This file
// says which groups there are, in which order, and what each card's grey line says:
//   General      Interface language: Follow Obsidian · Messages 5 s
//   Reader       Short pages · Exam labels on
//   Ask AI       deepseek-chat · 中文 (Chinese)            (Not set up · …, until it is)
//   Comics in the Reader   Gemini (Google) · Only when I click
//   Plain view   Books: Turn pages · 100% · 1.7 · Two pages; Comics: Two pages · Whole page
//                (Scroll: the books' Pages isn't said; "Highlights off" only when they're off)
//   Vocabulary   Anki export: English
//   Read aloud   English: Zira · Deutsch: no voice · Dansk: Helle
//   Dictionary   2 of 3 downloaded                         (Downloading…, while one downloads)

import type { ObReaderSettings } from "./settings";
import type { Texts } from "./texts/en.ts";
import { INTERFACE_LANGUAGE_NAMES } from "./texts.ts";

// The groups, in the order both places show them. Step 6 (the human's change): the settings of each
// view together. Message time moved from "Reading" to General (it's for every view), "Reading"
// became Reader (Page size, Exam labels), followed by the Reader's two AI groups; Books and Comics
// became one Plain view group, with Books and Comics as its two parts. Stage 5 step 1: Read aloud, the eighth.
export const SETTINGS_GROUPS = [
	"general",
	"reader",
	"askAi",
	"comicReader",
	"plainView",
	"vocabulary",
	"readAloud",
	"dictionary",
] as const;
export type SettingsGroup = (typeof SETTINGS_GROUPS)[number];

// What a summary needs that isn't in data.json: the plugin works these out (settings.ts).
export interface SummaryFacts {
	languageLabel: (code: string) => string; // "zh" → "中文 (Chinese)", as the drop-downs show it
	askAiReady: boolean; // address, model and key all there (tools/ask-ai.ts isSetUp)
	voices: { language: string; voice: string | null }[]; // each Reader language's voice: "Deutsch", "Katja" or none
	dictionaries: { downloaded: number; total: number; downloading: boolean };
}

// A group's name: the heading in Obsidian's list.
export function groupName(group: SettingsGroup, texts: Texts): string {
	switch (group) {
		case "general":
			return texts.settingsGeneral;
		case "reader":
			return texts.settingsReader;
		case "plainView":
			return texts.settingsPlainView;
		case "askAi":
			return texts.settingsAskAi;
		case "comicReader":
			return texts.settingsComicReader;
		case "vocabulary":
			return texts.settingsVocabulary;
		case "readAloud":
			return texts.settingsReadAloud;
		case "dictionary":
			return texts.settingsDictionary;
	}
}

// A card's name: the same, without an emoji at its start ("✨ Ask AI" → "Ask AI"): the card has its
// own icon there.
export function cardName(group: SettingsGroup, texts: Texts): string {
	return groupName(group, texts).replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, "");
}

// A group's grey one-line summary: its main settings, joined by " · ".
export function groupSummary(group: SettingsGroup, settings: ObReaderSettings, facts: SummaryFacts, texts: Texts): string {
	const parts: string[] = [];
	switch (group) {
		case "general": {
			const language = settings.interfaceLanguage;
			parts.push(
				texts.summaryInterface(language === "obsidian" ? texts.interfaceFollowObsidian : INTERFACE_LANGUAGE_NAMES[language]),
				texts.summaryMessageTime(settings.undoSeconds),
			);
			break;
		}
		case "reader":
			parts.push(texts.summaryPageSize[settings.pageSize], texts.summaryExamLabels(settings.examLabels));
			break;
		case "plainView": {
			const books = settings.books;
			const bookParts = [
				books.move === "scroll" ? texts.moveScroll : texts.moveTurnPages,
				texts.percent(books.fontSize),
				texts.lineSpacing(books.lineSpacing),
			];
			// Pages counts only when turning pages (it's grey under Scroll).
			if (books.move === "turn") bookParts.push(books.pages === "one" ? texts.pagesOne : texts.pagesTwo);
			if (!books.showHighlights) bookParts.push(texts.summaryHighlightsOff);
			const comicParts = [
				settings.comics.pages === "one" ? texts.pagesOne : texts.pagesTwo,
				settings.comics.fit === "width" ? texts.fitWidth : texts.fitPage,
			];
			parts.push(texts.summaryPlainView(bookParts.join(" · "), comicParts.join(" · ")));
			break;
		}
		case "askAi":
			parts.push(
				facts.askAiReady ? settings.askAi.model : texts.summaryNotSetUp,
				facts.languageLabel(settings.askAi.meaningLanguage),
			);
			break;
		case "comicReader":
			parts.push(
				texts.comicEngineNames[settings.comics.reader.engine],
				texts.comicReadWhenNames[settings.comics.reader.readWhen],
			);
			break;
		case "vocabulary":
			parts.push(texts.summaryAnkiExport(facts.languageLabel(settings.ankiExportLanguage)));
			break;
		case "readAloud":
			parts.push(...facts.voices.map(({ language, voice }) => texts.summaryVoice(language, voice)));
			break;
		case "dictionary": {
			const { downloaded, total, downloading } = facts.dictionaries;
			parts.push(downloading ? texts.summaryDictionaryDownloading : texts.summaryDictionaries(downloaded, total));
			break;
		}
	}
	return parts.join(" · ");
}

// The settings both places show, as one text. The ⚙ part keeps the one it drew: when it differs
// (a setting changed somewhere else: Obsidian's Settings window, a book's Aa panel), the part draws
// itself again; when it's the same, nothing is redrawn, so a box you're typing in keeps its place.
// Not in it: what changes while you read (the comic picture's width and zoom, the Shelf's sort,
// the records), which no setting shows.
export function shownSettingsKey(settings: ObReaderSettings): string {
	const { pages, fit, reader } = settings.comics;
	return JSON.stringify([
		settings.interfaceLanguage,
		settings.pageSize,
		settings.undoSeconds,
		settings.examLabels,
		settings.ankiExportLanguage,
		settings.askAi,
		settings.books,
		{ pages, fit, reader },
		settings.readAloud,
		settings.quickReview,
	]);
}
