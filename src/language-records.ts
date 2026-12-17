// Language records (语言档案, stage 3.5, spec §6): the ONE place that holds what belongs to a
// language the Reader supports. The rest of the code asks the record instead of writing "en" or
// "English Vocabulary.csv" by hand, so adding a language starts by adding one record here (the
// guide: guides/adding-a-language.md).
//
// Stage 11 step 2 (spec §4.1): the Reader reads a LIST of languages (READER_LANGUAGES), and the code
// asks "what is THIS file's language?" (languageRecordFor) instead of "what is THE language?".
// Since then the tokenizer's rules (WordRules) are in the record too.
//
// Left out on purpose (spec §6): the word forms (words/word-forms.ts): their shape follows the
// Dictionary pair. And V1_KIND in records/reading-log.ts, which describes old v1 rows and must never
// change.
//
// The Meaning language record (释义语言档案, stage 3.5, spec §7) lives here too: what belongs to the
// language Meanings are written in (Chinese today). A Language record links to its Meaning
// language's record. Left out on purpose (spec §7): splitting Dictionary meanings at ，；and the
// "run的过去式" notes (words/meanings.ts): they follow what the Dictionary writes, so they belong
// to the Dictionary pair.
//
// No Obsidian here, so the tests can check it (tests/language-records.test.ts).

import type { FormKind } from "./words/word-forms.ts";
import type { WordRules } from "./words/tokenizer.ts";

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
		"present-tense": "现在时",
		subjunctive: "虚拟式",
		imperative: "命令式",
		"ing-form": "现在分词",
		"s-form": "第三人称单数",
		plural: "复数",
		"case-form": "变格形式",
		"inflected-form": "词尾变化",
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

// The Dictionary pairs (词典语言对) Ob Reader has: the language you learn + the Meaning language.
// A new pair is added here, and TypeScript then lists what it still needs (its name on its Settings
// line: dictionaryPairNames in both text sets).
export type DictionaryPair = "en-zh" | "de-en";

// How a Dictionary writes its meaning lines (stage 11 step 4, spec §6), so the Word card cuts them
// into buttons the right way (words/meanings.ts):
// - "ecdict": "vt. 使跑, 参赛, 经营": one button per Chinese word, cut at , ， ; ；
// - "wiktionary": "n. das | house, building | home": one button per meaning, cut only at " | "
//   (a Wiktionary meaning has commas inside: "to go, to walk"). The label first; on an "n." line
//   an article may come next (one of "articles", or a "/" list of them: "der/das").
export type MeaningShape = { kind: "ecdict" } | { kind: "wiktionary"; articles: readonly string[] };

// The Dictionary record (stage 11 step 2, spec §3.3): what belongs to one Dictionary pair. Settings →
// Dictionary has one line per record, and Ob Reader keeps one Dictionary in memory per record in use.
export interface DictionaryRecord {
	pair: DictionaryPair; // "en-zh"
	file: string; // "dictionary-en-zh.tsv": in the plugin's dictionaries/ folder, and in every release
	licenseFile: string; // "ECDICT-LICENSE.txt": its source's license, next to it and in every release
	megabytes: number; // about how big the download is: "Downloading (about 25 MB)…"
	meaningShape: MeaningShape; // stage 11 step 4: how its meaning lines are cut into buttons
}

export const ECDICT_EN_ZH: DictionaryRecord = {
	pair: "en-zh",
	file: dictionaryFileName("en-zh"),
	licenseFile: "ECDICT-LICENSE.txt",
	megabytes: 25,
	meaningShape: { kind: "ecdict" },
};

// Stage 11 (spec §3): German → English, made from kaikki.org's Wiktionary data by
// scripts/wiktionary-trim.ts (step 1). 14.3 MB, so the Download button says "about 15 MB".
export const WIKTIONARY_DE_EN: DictionaryRecord = {
	pair: "de-en",
	file: dictionaryFileName("de-en"),
	licenseFile: "WIKTIONARY-LICENSE.txt",
	megabytes: 15,
	meaningShape: { kind: "wiktionary", articles: ["der", "die", "das"] },
};

export interface LanguageRecord {
	code: string; // "en": the language's code, as in File records and the Reading log
	vocabularyFile: string; // "English Vocabulary.csv": its Vocabulary, in _Ob Reader/Vocabularies/ (step 3a)
	vocabularyBackup: string; // "English Vocabulary": the start of its backups' names
	ankiDeck: string; // "Ob Reader English": the Anki deck its export goes to
	// Stage 11 step 3 (spec §4.2): its Anki export's file name, in Downloads. Since step 4 (the human's
	// choice) every language's is "Anki export <Language>.csv": "Anki export English.csv" (before 1.10.0
	// English's was "Anki export.csv"; Anki matches cards by the first field and the deck, not the file).
	ankiFile: string;
	dictionary: DictionaryRecord; // its Dictionary pair: English → Chinese (ECDICT)
	meaningLanguage: MeaningLanguageRecord; // the language its Meanings are written in (Chinese)
	// Stage 11 step 2 (spec §4.1): filled for English so that nothing changes. Step 6 puts the two
	// Ask AI fields into the default prompts ({text language}, {text language tips}).
	askAiName: string; // "English": the name Ask AI is told ("You help … read English.")
	askAiTips: readonly string[]; // ✨'s extra lines for this language (none for English)
	wordRules: WordRules; // how the tokenizer cuts its Texts into Words (spec §5)
}

// English's Word rules: exactly the lists words/tokenizer.ts had before stage 11 (spec §8.3, §8.4, §8.7).
export const ENGLISH_WORD_RULES: WordRules = {
	// Short forms written with a dot, kept with their dot as one Word: "Mr." → "mr.".
	shortForms: new Set([
		"mr", "mrs", "ms", "dr", "prof", "sr", "jr", "st", "mt", "vs", "etc", "inc", "ltd",
		"jan", "feb", "apr", "aug", "sept", "oct", "nov", "dec",
	]),
	// Old short forms that start with an apostrophe, kept as one Word: "'em", "'cause".
	oldShortForms: new Set(["'em", "'cause", "'tis", "'twas", "'til", "'bout"]),
	// The owning 's is cut off: "teacher's" → teacher (unless the Dictionary has the whole word: "it's").
	owningS: true,
	apostropheShortForms: false,
};

export const ENGLISH: LanguageRecord = {
	code: "en",
	vocabularyFile: "English Vocabulary.csv",
	vocabularyBackup: "English Vocabulary",
	ankiDeck: "Ob Reader English",
	ankiFile: "Anki export English.csv",
	dictionary: ECDICT_EN_ZH,
	meaningLanguage: CHINESE_MEANINGS,
	askAiName: "English",
	askAiTips: [],
	wordRules: ENGLISH_WORD_RULES,
};

// German's Word rules (stage 11 step 4, spec §5).
export const GERMAN_WORD_RULES: WordRules = {
	// German short forms written with a dot, each in the German Dictionary with its dot ("usw." →
	// "und so weiter"). Left out on purpose: short forms that are also German Words, which could end
	// a sentence ("sog." is "sog", sucked; "geb." is "geb", give; "So." is "so"), and the months ("Jan"
	// is a name). "z.B.", "d.h.", "u.a.", "s.o." are found as single letters with dots, as in English.
	shortForms: new Set([
		"usw", "bzw", "etc", "ca", "evtl", "ggf", "vgl", "bspw", "inkl", "zzgl", "näml",
		"nr", "dr", "prof", "hr", "fr", "frl", "str", "st", "abb", "anm", "bsp", "bd", "jh",
		"ff", "mio", "mrd", "dt", "engl", "ehem", "gest", "hl",
	]),
	// "'s" alone ("Wie geht 's?") is a German short form of "es" / "das" (in the Dictionary).
	oldShortForms: new Set(["'s"]),
	// No owning 's in German ("Peters Buch").
	owningS: false,
	// "geht's", "gibt's", "hab'": one Word when the Dictionary has it; else "geht" + plain "'s".
	apostropheShortForms: true,
};

// Stage 11 step 4 (spec §4.1): German. Its Meanings are Chinese (✨, 🌐) or the Dictionary's English.
export const GERMAN: LanguageRecord = {
	code: "de",
	vocabularyFile: "German Vocabulary.csv",
	vocabularyBackup: "German Vocabulary",
	ankiDeck: "Ob Reader German",
	ankiFile: "Anki export German.csv",
	dictionary: WIKTIONARY_DE_EN,
	meaningLanguage: CHINESE_MEANINGS,
	askAiName: "German",
	askAiTips: [], // step 6 adds ✨'s three German lines (separable verb, compound parts, article)
	wordRules: GERMAN_WORD_RULES,
};

// The languages the Reader reads (stage 11 step 2, spec §4.1; German since step 4).
export const READER_LANGUAGES: readonly LanguageRecord[] = [ENGLISH, GERMAN];

// Every Dictionary the Reader's languages use, each once, in the list's order: Settings → Dictionary
// draws one line for each (spec §3.3).
export const DICTIONARIES: readonly DictionaryRecord[] = READER_LANGUAGES.map((language) => language.dictionary).filter(
	(dictionary, index, all) => all.indexOf(dictionary) === index,
);

// The record of a language the Reader reads, from its code as saved in Files.json ("en"), or
// undefined: the Reader can't read it (yet), or the language was never asked. Spaces around the code
// don't count (viewToOpen always worked so).
export function languageRecordFor(code: string | undefined): LanguageRecord | undefined {
	const wanted = code?.trim();
	return READER_LANGUAGES.find((language) => language.code === wanted);
}
