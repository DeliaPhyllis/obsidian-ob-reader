// Language records (语言档案, stage 3.5, spec §6): the ONE place that holds what belongs to a
// language the Reader supports. The rest of the code asks the record instead of writing "en" or
// "English Vocabulary.csv" by hand, so adding a language starts by adding one record here (the
// guide: guides/adding-a-language.md).
//
// Left out on purpose (spec §6): the tokenizer (words/tokenizer.ts) and the word forms
// (words/word-forms.ts): their shape is decided when a second language comes. And V1_KIND in
// records/reading-log.ts, which describes old v1 rows and must never change.
//
// The Meaning language record (释义语言档案, stage 3.5, spec §7) lives here too: what belongs to the
// language Meanings are written in (Chinese today). A Language record links to its Meaning
// language's record. Left out on purpose (spec §7): splitting Dictionary meanings at ，；and the
// "run的过去式" notes (words/meanings.ts): they follow what the Dictionary writes, so they belong
// to the Dictionary pair.
//
// No Obsidian here, so the tests can check it (tests/language-records.test.ts).

import type { FormKind } from "./words/word-forms.ts";

export interface MeaningLanguageRecord {
	code: string; // "zh"
	askAiName: string; // "Simplified Chinese": the name Ask AI is told ("…, in Simplified Chinese.")
	// The Word-form kinds in this language: the second name on the Word card's "→" line (spec §8).
	formKindNames: Record<FormKind, string>;
	// Its lines in the Ask AI prompt (tools/ask-ai.ts puts them in their places).
	askAi: {
		reader: string; // "a Chinese speaker": "You help {reader} read English."
		meaningSize: string; // "1 to 4 Chinese words": "usually {meaningSize}."
		nameLine: string; // how to give a name (人名, 地名, 机构名), with examples
		// Stage 7: the name line of 🌐 Translate's prompt (tools/translate.ts), shorter: a sentence's
		// names are translated in place, without their kind in brackets.
		translateNameLine: string; // "- Give names their usual Chinese names."
	};
}

export const CHINESE_MEANINGS: MeaningLanguageRecord = {
	code: "zh",
	askAiName: "Simplified Chinese",
	formKindNames: {
		"past-tense": "过去式",
		"past-participle": "过去分词",
		"ing-form": "现在分词",
		"s-form": "第三人称单数",
		plural: "复数",
		comparative: "比较级",
		superlative: "最高级",
	},
	askAi: {
		reader: "a Chinese speaker",
		meaningSize: "1 to 4 Chinese words",
		nameLine:
			"- If the word is a name, give its usual Chinese name, then its kind in brackets: 人名, 地名 or 机构名. Like this: 玛莎（人名）, 哥本哈根（地名）",
		translateNameLine: "- Give names their usual Chinese names.",
	},
};

// The Dictionary's file name, from its Dictionary pair (stage 3.5, spec §9.4): the language you learn
// + the Meaning language, so English with English Meanings can later be "dictionary-en-en.tsv".
// Before 1.4.0 it was "dictionary.tsv" (OLD_DICTIONARY_FILE in words/dictionary-download.ts).
export function dictionaryFileName(dictionaryPair: string): string {
	return `dictionary-${dictionaryPair}.tsv`;
}

export interface LanguageRecord {
	code: string; // "en": the language's code, as in File records and the Reading log
	vocabularyFile: string; // "English Vocabulary.csv": its Vocabulary, in the _Ob Reader folder
	vocabularyBackup: string; // "English Vocabulary": the start of its backups' names
	ankiDeck: string; // "Ob Reader English": the Anki deck its export goes to
	dictionaryPair: string; // "en-zh": the language you learn + the Meaning language
	dictionaryFile: string; // "dictionary-en-zh.tsv": the Dictionary file, next to main.js (spec §9.4)
	meaningLanguage: MeaningLanguageRecord; // the language its Meanings are written in (Chinese)
}

export const ENGLISH: LanguageRecord = {
	code: "en",
	vocabularyFile: "English Vocabulary.csv",
	vocabularyBackup: "English Vocabulary",
	ankiDeck: "Ob Reader English",
	dictionaryPair: "en-zh",
	dictionaryFile: dictionaryFileName("en-zh"),
	meaningLanguage: CHINESE_MEANINGS,
};

// The language the Reader reads: only English for now (2a spec §10).
export const READER_LANGUAGE_RECORD: LanguageRecord = ENGLISH;
