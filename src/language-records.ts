// Language records (语言档案, stage 3.5, spec §6): the ONE place that holds what belongs to a
// language the Reader supports. The rest of the code asks the record instead of writing "en" or
// "English Vocabulary.csv" by hand, so adding a language starts by adding one record here (the
// guide: guides/adding-a-language.md).
//
// Left out on purpose (spec §6): the tokenizer (words/tokenizer.ts) and the word forms
// (words/word-forms.ts): their shape is decided when a second language comes. And V1_KIND in
// records/reading-log.ts, which describes old v1 rows and must never change.
//
// No Obsidian here, so the tests can check it (tests/language-records.test.ts).

export interface LanguageRecord {
	code: string; // "en": the language's code, as in File records and the Reading log
	vocabularyFile: string; // "English Vocabulary.csv": its Vocabulary, in the _Ob Reader folder
	vocabularyBackup: string; // "English Vocabulary": the start of its backups' names
	ankiDeck: string; // "Ob Reader English": the Anki deck its export goes to
	dictionaryPair: string; // "en-zh": the language you learn + the Meaning language
	dictionaryFile: string; // "dictionary.tsv": the Dictionary file, next to main.js
	meaningLanguage: string; // "zh": the language its Meanings are written in (stage 3.5 step 2 links its record)
}

export const ENGLISH: LanguageRecord = {
	code: "en",
	vocabularyFile: "English Vocabulary.csv",
	vocabularyBackup: "English Vocabulary",
	ankiDeck: "Ob Reader English",
	dictionaryPair: "en-zh",
	dictionaryFile: "dictionary.tsv", // stage 3.5 step 6 renames it "dictionary-en-zh.tsv"
	meaningLanguage: "zh",
};

// The language the Reader reads: only English for now (2a spec §10).
export const READER_LANGUAGE_RECORD: LanguageRecord = ENGLISH;
