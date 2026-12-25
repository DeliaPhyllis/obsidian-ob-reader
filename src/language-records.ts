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
// The Meaning language record (释义语言档案, stage 3.5, spec §7) lives here too: the few words of
// the AI prompts that are written in the language ✨ and 🌐 answer in. Since stage 11 step 6 it's
// chosen in Settings (one for every book), not linked from a Language record. Left out on purpose
// (spec §7): splitting Dictionary meanings at ，；and the "run的过去式" notes (words/meanings.ts):
// they follow what the Dictionary writes, so they belong to the Dictionary pair.
//
// No Obsidian here, so the tests can check it (tests/language-records.test.ts).

import type { FormKind } from "./words/word-forms.ts";
import type { WordRules } from "./words/tokenizer.ts";

// Stage 11 step 6 (the human's decision): the Meaning language is ONE setting for every book
// (Settings → ✨ Ask AI → Meaning language, saved as a code: "zh"). ✨ Ask AI and 🌐 Translate
// answer in it; the local Dictionaries don't change (English → Chinese, German → English). The
// prompts say no language by hand: they use placeholders, filled from this record.
export interface MeaningLanguageRecord {
	code: string; // "zh"
	askAiName: string; // "Simplified Chinese": the name Ask AI is told ({language})
	// {name kinds}: how ✨ names the kind of a name, with examples in this language.
	nameKinds: string;
	// The Word-form kinds in this language: the second name on the Word card's "→" line
	// ("past tense · 过去式"). null: none (a language not in MEANING_LANGUAGES): the "→" line shows
	// only the interface's names.
	formKindNames: Record<FormKind, string> | null;
}

export const CHINESE_MEANINGS: MeaningLanguageRecord = {
	code: "zh",
	askAiName: "Simplified Chinese",
	nameKinds: "人名, 地名 or 机构名. Like this: 玛莎（人名）, 哥本哈根（地名）",
	formKindNames: {
		"past-tense": "过去式",
		"past-participle": "过去分词",
		"present-tense": "现在时",
		subjunctive: "虚拟式",
		imperative: "命令式",
		passive: "被动式",
		"ing-form": "现在分词",
		"s-form": "第三人称单数",
		plural: "复数",
		"definite-form": "定指形式",
		"case-form": "变格形式",
		"inflected-form": "词尾变化",
		comparative: "比较级",
		superlative: "最高级",
	},
};

export const ENGLISH_MEANINGS: MeaningLanguageRecord = {
	code: "en",
	askAiName: "English",
	nameKinds: "person, place or organization. Like this: Martha (person), Copenhagen (place)",
	formKindNames: {
		"past-tense": "past tense",
		"past-participle": "past participle",
		"present-tense": "present tense",
		subjunctive: "subjunctive",
		imperative: "imperative",
		passive: "passive",
		"ing-form": "-ing form",
		"s-form": "-s form",
		plural: "plural",
		"definite-form": "definite form",
		"case-form": "case form",
		"inflected-form": "inflected form",
		comparative: "comparative",
		superlative: "superlative",
	},
};

// The Meaning languages with their own words. Any other language works too (meaningLanguageOf).
export const MEANING_LANGUAGES: readonly MeaningLanguageRecord[] = [CHINESE_MEANINGS, ENGLISH_MEANINGS];

// The Meaning language when none is chosen: Chinese, as before stage 11.
export const DEFAULT_MEANING_LANGUAGE = CHINESE_MEANINGS.code;

// The record for the chosen code. A language not in MEANING_LANGUAGES gets its English name from
// the browser ("ja" → "Japanese"), general name kinds, and no Word-form names.
export function meaningLanguageOf(code: string): MeaningLanguageRecord {
	const known = MEANING_LANGUAGES.find((language) => language.code === code);
	if (known) return known;
	const name = englishNameOf(code);
	return { code, askAiName: name, nameKinds: `person, place or organization, in ${name}`, formKindNames: null };
}

// "ja" → "Japanese" (the browser's own list of names); a code it doesn't know stays as it is.
function englishNameOf(code: string): string {
	try {
		return new Intl.DisplayNames(["en"], { type: "language", fallback: "code" }).of(code) ?? code;
	} catch {
		return code;
	}
}

// The Dictionary's file name, from its Dictionary pair (stage 3.5, spec §9.4): the language you learn
// + the Meaning language, so English with English Meanings can later be "dictionary-en-en.tsv".
// Before 1.4.0 it was "dictionary.tsv" (OLD_DICTIONARY_FILE in words/dictionary-download.ts).
export function dictionaryFileName(dictionaryPair: string): string {
	return `dictionary-${dictionaryPair}.tsv`;
}

// The Dictionary pairs (词典语言对) Ob Reader has: the language you learn + the Meaning language.
// A new pair is added here, and TypeScript then lists what it still needs (its name on its Settings
// line: dictionaryPairNames in both text sets).
export type DictionaryPair = "en-zh" | "de-en" | "da-en";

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

// Stage 11.1 (spec §3, §4): Danish → English, made the same way (step 1). 2.2 MB, so the Download
// button says "about 3 MB". The license file is German's: one file for every Wiktionary pair.
export const WIKTIONARY_DA_EN: DictionaryRecord = {
	pair: "da-en",
	file: dictionaryFileName("da-en"),
	licenseFile: "WIKTIONARY-LICENSE.txt",
	megabytes: 3,
	meaningShape: { kind: "wiktionary", articles: ["en", "et"] },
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
	// Stage 11 step 2 (spec §4.1): filled for English so that nothing changes. Since step 6 the
	// prompts use them: {text language} and {text language tips} (tools/ai-prompts.ts).
	askAiName: string; // "English": the name Ask AI is told ("You help … read English.")
	askAiTips: readonly string[]; // ✨'s extra lines for this language, each starting "- " (none for English)
	wordRules: WordRules; // how the tokenizer cuts its Texts into Words (spec §5)
	// Stage 5 step 3: does this language write every noun with a capital letter (German: "der Monat")? The
	// Vocabulary keeps Words in small letters, so its page needs to know (vocabulary-page/articles.ts).
	nounsHaveCapital: boolean;
	voiceTest: string; // stage 5: the short sentence 🔊 Try reads in Settings → Read aloud, in this language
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
	askAiName: "English",
	askAiTips: [],
	wordRules: ENGLISH_WORD_RULES,
	nounsHaveCapital: false,
	voiceTest: "Hello! This is how I read your words.",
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

// Stage 11 step 4 (spec §4.1): German. Its Dictionary is German → English; ✨ and 🌐 answer in the
// Meaning language setting (step 6).
export const GERMAN: LanguageRecord = {
	code: "de",
	vocabularyFile: "German Vocabulary.csv",
	vocabularyBackup: "German Vocabulary",
	ankiDeck: "Ob Reader German",
	ankiFile: "Anki export German.csv",
	dictionary: WIKTIONARY_DE_EN,
	askAiName: "German",
	// Stage 11 step 6 (spec §8.2): ✨'s three German lines, put in by {text language tips}. They
	// name no Meaning language: "…" stands for the meaning, in whatever language is chosen. The answer
	// stays one meaning, so these go inside it. (Danish can reuse the first two; the article line is
	// German only.)
	// Each line says "German", so a word in another language ("use" in an English sentence) doesn't
	// get a German article.
	askAiTips: [
		'- If the word is part of a German separable verb (its other part is elsewhere in the sentence, like "fängt … an"), give the meaning of the whole verb, then the whole verb in brackets, like this: … (anfangen)',
		"- If the word is a German compound word, give its parts in brackets after the meaning, like this: … (Donau + Dampf + Schiff)",
		"- If the word is a German noun, start the meaning with its article and the noun, like this: das Haus: …",
	],
	wordRules: GERMAN_WORD_RULES,
	nounsHaveCapital: true,
	voiceTest: "Hallo! So lese ich deine Wörter vor.",
};

// Danish's Word rules (stage 11.1 step 2, spec §5).
export const DANISH_WORD_RULES: WordRules = {
	// Danish short forms written with a dot, each in the Danish Dictionary with its dot ("osv." → "og
	// så videre"), and none a Danish Word without it. Left out on purpose: "mia." (milliard): "Mia" is
	// a name, so "… Mia." must end a sentence (as German left out "Jan"). "f.eks.", "bl.a." (letters
	// with dots inside) come through the tokenizer's general rule; "d.v.s.", "m.m." are single letters
	// with dots, as in English.
	shortForms: new Set([
		"osv", "dvs", "ca", "nr", "kr", "evt", "pga", "mht", "hhv", "jf", "kl", "dr", "hr",
		"sml", "iflg", "vedr", "mv", "stk", "ang", "mio", "gl", "ndf",
	]),
	// No old short forms with an apostrophe in front.
	oldShortForms: new Set(),
	// No owning 's in Danish ("Peters bog", "Jens' bog").
	owningS: false,
	// No "geht's" kind. A spoken form like "ta'r" (tager) is still one Word: the apostrophe is inside.
	apostropheShortForms: false,
};

// Stage 11.1 step 2 (spec §4): Danish. Its Dictionary is Danish → English; ✨ and 🌐 answer in the
// Meaning language setting.
export const DANISH: LanguageRecord = {
	code: "da",
	vocabularyFile: "Danish Vocabulary.csv",
	vocabularyBackup: "Danish Vocabulary",
	ankiDeck: "Ob Reader Danish",
	ankiFile: "Anki export Danish.csv",
	dictionary: WIKTIONARY_DA_EN,
	askAiName: "Danish",
	// Spec §7: ✨'s three Danish lines, like German's, each saying "Danish" and with "…" for the
	// meaning. The noun line differs on purpose: Danish shows "the" by an ending (huset), so ✨ gives
	// the base form with its indefinite article: "et hus: the house".
	askAiTips: [
		'- If the word is part of a Danish particle verb (a verb with a small word such as op, ud, med, af, which may stand apart in the sentence, like "står … op"), give the meaning of the whole verb, then the whole verb in brackets, like this: … (stå op)',
		"- If the word is a Danish compound word, give its parts in brackets after the meaning, like this: … (sommer + hus)",
		"- If the word is a Danish noun, start the meaning with its indefinite article and the noun's base form, like this: et hus: …",
	],
	wordRules: DANISH_WORD_RULES,
	nounsHaveCapital: false,
	voiceTest: "Hej! Sådan læser jeg dine ord op.",
};

// The languages the Reader reads (stage 11 step 2, spec §4.1; German since step 4, Danish since
// stage 11.1 step 2).
export const READER_LANGUAGES: readonly LanguageRecord[] = [ENGLISH, GERMAN, DANISH];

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
