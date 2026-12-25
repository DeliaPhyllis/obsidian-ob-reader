// Automatic tests for language-records.ts: the English Language record (stage 3.5, spec §6), and
// since stage 11 step 2 the list of languages the Reader reads and languageRecordFor.
// Every place that reads from it must get exactly the value written by hand before stage 3.5.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	CHINESE_MEANINGS,
	DANISH,
	DANISH_WORD_RULES,
	DEFAULT_MEANING_LANGUAGE,
	DICTIONARIES,
	ECDICT_EN_ZH,
	ENGLISH,
	ENGLISH_MEANINGS,
	ENGLISH_WORD_RULES,
	GERMAN,
	GERMAN_WORD_RULES,
	MEANING_LANGUAGES,
	READER_LANGUAGES,
	WIKTIONARY_DA_EN,
	WIKTIONARY_DE_EN,
	languageRecordFor,
} from "../src/language-records.ts";
import { EN } from "../src/texts/en.ts";
import { backupName } from "../src/records/backups.ts";
import { ankiExport } from "../src/tools/anki-export.ts";
import { TEXTS } from "../src/texts.ts";
import { ZH } from "../src/texts/zh.ts";

test("the English record", () => {
	assert.deepEqual(ENGLISH, {
		code: "en",
		vocabularyFile: "English Vocabulary.csv",
		vocabularyBackup: "English Vocabulary",
		ankiDeck: "Ob Reader English",
		ankiFile: "Anki export English.csv", // stage 11 step 4: renamed, the human's choice
		dictionary: ECDICT_EN_ZH,
		askAiName: "English",
		askAiTips: [],
		wordRules: ENGLISH_WORD_RULES,
		nounsHaveCapital: false,
		voiceTest: "Hello! This is how I read your words.",
	});
});

// Stage 11 step 2 (spec §3.3, §4.1): the Dictionary pair's own record.
test("the English → Chinese Dictionary (ECDICT)", () => {
	assert.deepEqual(ECDICT_EN_ZH, {
		pair: "en-zh",
		file: "dictionary-en-zh.tsv",
		licenseFile: "ECDICT-LICENSE.txt",
		megabytes: 25,
		meaningShape: { kind: "ecdict" },
	});
});

// Stage 11 step 4 (spec §4.1, §3.3, §6): German, and its Dictionary from Wiktionary.
test("the German record", () => {
	assert.deepEqual(GERMAN, {
		code: "de",
		vocabularyFile: "German Vocabulary.csv",
		vocabularyBackup: "German Vocabulary",
		ankiDeck: "Ob Reader German",
		ankiFile: "Anki export German.csv",
		dictionary: WIKTIONARY_DE_EN,
		askAiName: "German",
		// Stage 11 step 6 (spec §8.2): ✨'s three German lines, in no Meaning language ("…").
		askAiTips: [
			'- If the word is part of a German separable verb (its other part is elsewhere in the sentence, like "fängt … an"), give the meaning of the whole verb, then the whole verb in brackets, like this: … (anfangen)',
			"- If the word is a German compound word, give its parts in brackets after the meaning, like this: … (Donau + Dampf + Schiff)",
			"- If the word is a German noun, start the meaning with its article and the noun, like this: das Haus: …",
		],
		wordRules: GERMAN_WORD_RULES,
		nounsHaveCapital: true,
		voiceTest: "Hallo! So lese ich deine Wörter vor.",
	});
	assert.equal(backupName("2026-12-17", GERMAN.vocabularyBackup), "German Vocabulary 2026-12-17.csv");
});

test("the German → English Dictionary (Wiktionary)", () => {
	assert.deepEqual(WIKTIONARY_DE_EN, {
		pair: "de-en",
		file: "dictionary-de-en.tsv",
		licenseFile: "WIKTIONARY-LICENSE.txt",
		megabytes: 15,
		meaningShape: { kind: "wiktionary", articles: ["der", "die", "das"] },
	});
	assert.equal(EN.dictionaryPairNames["de-en"], "German → English (Wiktionary)");
	assert.equal(ZH.dictionaryPairNames["de-en"], "德语 → 英语（Wiktionary）");
	assert.equal(EN.dictionaryPairNames["en-zh"], "English → Chinese (ECDICT)"); // as before
});

test("the German Word rules (spec §5)", () => {
	for (const shortForm of ["usw", "bzw", "nr", "dr", "ca", "evtl", "ggf", "vgl", "str"]) {
		assert.ok(GERMAN_WORD_RULES.shortForms.has(shortForm), shortForm);
	}
	// Never a German Word that could end a sentence, never a month (Jan is a name).
	for (const word of ["sog", "geb", "so", "jan", "mai"]) assert.ok(!GERMAN_WORD_RULES.shortForms.has(word), word);
	assert.deepEqual([...GERMAN_WORD_RULES.oldShortForms], ["'s"]);
	assert.equal(GERMAN_WORD_RULES.owningS, false);
	assert.equal(GERMAN_WORD_RULES.apostropheShortForms, true);
});

// The tokenizer's English rules, as they were written in words/tokenizer.ts before stage 11.
test("the English Word rules (spec §5)", () => {
	assert.deepEqual(
		[...ENGLISH_WORD_RULES.shortForms],
		[
			"mr", "mrs", "ms", "dr", "prof", "sr", "jr", "st", "mt", "vs", "etc", "inc", "ltd",
			"jan", "feb", "apr", "aug", "sept", "oct", "nov", "dec",
		],
	);
	assert.deepEqual([...ENGLISH_WORD_RULES.oldShortForms], ["'em", "'cause", "'tis", "'twas", "'til", "'bout"]);
	assert.equal(ENGLISH_WORD_RULES.owningS, true);
	assert.equal(ENGLISH_WORD_RULES.apostropheShortForms, false); // stage 11 step 4: German only
});

// Stage 11.1 step 2 (spec §4): Danish, and its Dictionary from Wiktionary.
test("the Danish record", () => {
	assert.deepEqual(DANISH, {
		code: "da",
		vocabularyFile: "Danish Vocabulary.csv",
		vocabularyBackup: "Danish Vocabulary",
		ankiDeck: "Ob Reader Danish",
		ankiFile: "Anki export Danish.csv",
		dictionary: WIKTIONARY_DA_EN,
		askAiName: "Danish",
		// Spec §7: ✨'s three Danish lines, in no Meaning language ("…").
		askAiTips: [
			'- If the word is part of a Danish particle verb (a verb with a small word such as op, ud, med, af, which may stand apart in the sentence, like "står … op"), give the meaning of the whole verb, then the whole verb in brackets, like this: … (stå op)',
			"- If the word is a Danish compound word, give its parts in brackets after the meaning, like this: … (sommer + hus)",
			"- If the word is a Danish noun, start the meaning with its indefinite article and the noun's base form, like this: et hus: …",
		],
		wordRules: DANISH_WORD_RULES,
		nounsHaveCapital: false,
		voiceTest: "Hej! Sådan læser jeg dine ord op.",
	});
	assert.equal(backupName("2026-12-17", DANISH.vocabularyBackup), "Danish Vocabulary 2026-12-17.csv");
	// Each tip names Danish, so an English word in a Danish book gets none of them.
	assert.ok(DANISH.askAiTips.every((line) => line.startsWith("- ") && line.includes("Danish")));
});

test("the Danish → English Dictionary (Wiktionary): German's license file, en / et", () => {
	assert.deepEqual(WIKTIONARY_DA_EN, {
		pair: "da-en",
		file: "dictionary-da-en.tsv",
		licenseFile: "WIKTIONARY-LICENSE.txt",
		megabytes: 3,
		meaningShape: { kind: "wiktionary", articles: ["en", "et"] },
	});
	assert.equal(WIKTIONARY_DA_EN.licenseFile, WIKTIONARY_DE_EN.licenseFile); // one file for both (spec §3.4)
	assert.equal(EN.dictionaryPairNames["da-en"], "Danish → English (Wiktionary)");
	assert.equal(ZH.dictionaryPairNames["da-en"], "丹麦语 → 英语（Wiktionary）");
});

test("the Danish Word rules (spec §5)", () => {
	for (const shortForm of ["osv", "dvs", "ca", "nr", "kr", "evt", "pga", "kl", "hr", "stk"]) {
		assert.ok(DANISH_WORD_RULES.shortForms.has(shortForm), shortForm);
	}
	// "mia" is a name (Mia): its dot may end a sentence. "fx" has no dot. "f.eks.", "bl.a." come
	// through the tokenizer's dots rule, not this list.
	for (const word of ["mia", "fx", "f.eks", "bl.a", "i", "en"]) assert.ok(!DANISH_WORD_RULES.shortForms.has(word), word);
	assert.deepEqual([...DANISH_WORD_RULES.oldShortForms], []);
	assert.equal(DANISH_WORD_RULES.owningS, false);
	assert.equal(DANISH_WORD_RULES.apostropheShortForms, false);
});

// Stage 11 step 2 (spec §4.1): the list, and the question "can the Reader read this language?".
test("the Reader reads English, German and Danish (stage 11.1 step 2)", () => {
	assert.deepEqual(READER_LANGUAGES, [ENGLISH, GERMAN, DANISH]);
	assert.deepEqual(DICTIONARIES, [ECDICT_EN_ZH, WIKTIONARY_DE_EN, WIKTIONARY_DA_EN]);
});

test("languageRecordFor: a record, or undefined when the Reader can't read it", () => {
	assert.equal(languageRecordFor("en"), ENGLISH);
	assert.equal(languageRecordFor(" en "), ENGLISH); // as viewToOpen always did: spaces don't count
	assert.equal(languageRecordFor("de"), GERMAN); // since step 4
	assert.equal(languageRecordFor(" de"), GERMAN);
	assert.equal(languageRecordFor("da"), DANISH); // since stage 11.1 step 2
	assert.equal(languageRecordFor("zh"), undefined);
	assert.equal(languageRecordFor("EN"), undefined); // codes are saved small, as the Language box writes them
	assert.equal(languageRecordFor(""), undefined);
	assert.equal(languageRecordFor(undefined), undefined); // never asked
});

test("the Chinese Meaning language record (spec §7)", () => {
	assert.equal(CHINESE_MEANINGS.code, "zh");
	assert.equal(CHINESE_MEANINGS.askAiName, "Simplified Chinese");
	// The Word-form names that were formKindsMeaningLanguage in texts.ts before 3.5,
	// German's five new ones (stage 11 step 5, spec §7), and Danish's two (stage 11.1 step 3, spec §6.1).
	assert.deepEqual(CHINESE_MEANINGS.formKindNames, {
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
	});
	// Stage 11 step 6: the only Chinese words left in the prompts ({name kinds}); the whole prompt is
	// checked letter for letter in tests/ask-ai-prompt.test.ts.
	assert.equal(CHINESE_MEANINGS.nameKinds, "人名, 地名 or 机构名. Like this: 玛莎（人名）, 哥本哈根（地名）");
});

// Stage 11 step 6 (the human's decision): the Meaning language is one setting; English has its own
// words too, and any other language works with general ones (tests/ai-prompts.test.ts).
test("the English Meaning language record", () => {
	assert.equal(ENGLISH_MEANINGS.code, "en");
	assert.equal(ENGLISH_MEANINGS.askAiName, "English");
	assert.equal(ENGLISH_MEANINGS.nameKinds, "person, place or organization. Like this: Martha (person), Copenhagen (place)");
	// Its Word-form names are the English interface's.
	assert.deepEqual(ENGLISH_MEANINGS.formKindNames, EN.formKinds);
	assert.deepEqual(MEANING_LANGUAGES, [CHINESE_MEANINGS, ENGLISH_MEANINGS]);
	assert.equal(DEFAULT_MEANING_LANGUAGE, "zh");
});

// Stage 11 step 3 (spec §4.2): no place keeps a fixed English value any more (VOCABULARY_FILE,
// VOCABULARY_BACKUP, ANKI_DECK are gone); each asks the record. For English they give today's values.
test("each place gets today's value", () => {
	assert.equal(backupName("2026-12-06", ENGLISH.vocabularyBackup), "English Vocabulary 2026-12-06.csv");
	assert.ok(ankiExport([], () => "", ENGLISH.ankiDeck).text.includes("#deck:Ob Reader English\r\n"));
	// The Vocabulary's place (vocabulary-file.ts, which needs Obsidian) is "_Ob Reader/" + ENGLISH.vocabularyFile,
	// and the Anki file's name is ENGLISH.ankiFile, both checked above. (Stage 11 step 2: the Dictionary
	// file is no fixed value any more; each pair's comes from its record, ECDICT_EN_ZH.file, checked above.)
});

// Stage 11 step 3: the Anki export's messages take the file's name; English's read exactly as before,
// with its new name since step 4.
test("the Anki export messages read as before, with English's new file name", () => {
	const file = ENGLISH.ankiFile;
	assert.equal(TEXTS.ankiExported(file, 3, "C:\\Downloads"), "Exported 3 words to Anki export English.csv in C:\\Downloads.");
	assert.equal(TEXTS.ankiExported(file, 1, "C:\\Downloads"), "Exported 1 word to Anki export English.csv in C:\\Downloads.");
	assert.equal(
		TEXTS.ankiExported(file, 0, "C:\\Downloads"),
		"No Learning words to export yet: Anki export English.csv in C:\\Downloads has no cards.",
	);
	assert.equal(TEXTS.ankiExportCloseExcel(file), "Close Anki export English.csv in Excel to export your words. Ob Reader tries again by itself.");
	assert.equal(TEXTS.ankiExportFailed(file), "Ob Reader couldn't write Anki export English.csv. Click Export for Anki to try again.");
	assert.equal(ZH.ankiExported(file, 3, "C:\\Downloads"), "已导出 3 个词到 C:\\Downloads 文件夹里的 Anki export English.csv 文件。");
	assert.equal(
		ZH.ankiExported(file, 0, "C:\\Downloads"),
		"没有状态为“学习中”的词可以导出：C:\\Downloads 文件夹里的 Anki export English.csv 文件中没有卡片。",
	);
	assert.equal(ZH.ankiExportCloseExcel(file), "请在 Excel 中关闭 Anki export English.csv 以导出你的词汇。Ob Reader 将自行重试。");
	assert.equal(ZH.ankiExportFailed(file), "Ob Reader 无法写入 Anki export English.csv。点击“导出到 Anki”重试。");
});

test("the Vocabulary messages read exactly as before", () => {
	const file = ENGLISH.vocabularyFile;
	assert.equal(
		TEXTS.vocabularyUnreadable(file),
		"Ob Reader couldn't read English Vocabulary.csv. It stopped saving, and keeps your clicks until the file can be read.",
	);
	assert.equal(
		TEXTS.vocabularyNotSaved(file),
		"Ob Reader couldn't save English Vocabulary.csv. Your words are kept, and the next click tries again.",
	);
	assert.equal(
		TEXTS.closeExcelToRead(file),
		"Close English Vocabulary.csv in Excel: Ob Reader can't read your words while Excel has the file open. Your clicks are kept.",
	);
	assert.equal(TEXTS.closeExcel(file), "Close English Vocabulary.csv in Excel to save your words");
	assert.equal(TEXTS.savedAfterExcel(file), "Excel let go of English Vocabulary.csv: your words are saved.");
	assert.equal(TEXTS.vocabularyFixed(file), "English Vocabulary.csv can be read again: Ob Reader saves your words again.");
	assert.equal(
		TEXTS.readAgain(file, 2),
		"English Vocabulary.csv changed outside Obsidian, so Ob Reader read it again (2 words changed).",
	);
	assert.equal(
		TEXTS.handEditWon(file, ["run"]),
		'You also changed "run" by hand in English Vocabulary.csv. The hand edit wins, so your click on it wasn\'t saved.',
	);
	assert.equal(
		TEXTS.dropText(file, 10, 500),
		"English Vocabulary.csv now has 10 words, but it had 500 when Ob Reader last saved it. The file may be cut short or misread, or you deleted many rows by hand. Ob Reader has stopped saving until you choose.",
	);
	assert.equal(
		// Stage 11 step 3a: the text names the file's place, so it's found in its new folder.
		TEXTS.stoppedSaving(file, "_Ob Reader/Vocabularies/English Vocabulary.csv"),
		"Ob Reader stopped saving English Vocabulary.csv, because a lot of words are missing from it. Your clicks are kept. To put a backup back: close Obsidian, copy a file from _Ob Reader/Backups over _Ob Reader/Vocabularies/English Vocabulary.csv, then start Obsidian again.",
	);
	assert.equal(
		TEXTS.vocabularyProblem(file, { kind: "no-word", row: 3 }),
		"Row 3 of English Vocabulary.csv has no Word. Ob Reader stopped saving, and keeps your clicks until you fix the file or put a backup back.",
	);
	assert.equal(
		TEXTS.vocabularyProblem(file, { kind: "not-utf8" }),
		'English Vocabulary.csv isn\'t saved as UTF-8, so its Chinese can\'t be read. In Excel, use File → Save As → "CSV UTF-8 (Comma delimited)". Ob Reader stopped saving, and keeps your clicks until you fix the file or put a backup back.',
	);
});

// Stage 11 step 2 (spec §4.1): the "not supported" box says what's true: the book's language, by the
// name the box is given (its own name, "中文").
test("the not-supported box names the language (both text sets)", () => {
	assert.equal(
		TEXTS.readerNotSupported("中文"),
		"The Reader doesn't support 中文 yet. You can keep reading this book in Plain view.",
	);
	assert.equal(TEXTS.noteReaderNotSupported("Deutsch"), "The Reader doesn't support Deutsch yet. Your note stays as it is.");
	assert.equal(ZH.readerNotSupported("Deutsch"), "学习视图暂不支持“Deutsch”。你可以继续在阅读视图中读这本书。");
	assert.equal(ZH.noteReaderNotSupported("中文"), "学习视图暂不支持“中文”。你的笔记将保持现有视图。");
});
