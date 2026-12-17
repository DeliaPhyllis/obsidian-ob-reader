// Export for Anki (导出到 Anki, step 17, spec §10): the text of "Anki export.csv" (in Downloads).
//
// Anki is a flashcard (闪卡) program. Its File → Import reads a CSV file: one row = one note,
// one cell = one field (字段). This file builds that text from your Vocabulary:
//
//   #separator:Comma
//   #html:false
//   #notetype:Ob Reader
//   #deck:Ob Reader English
//   #if matches:update current
//   #columns:Word,Phonetics,Meanings,Sentences,Status
//   run,/rʌn/,"vt. 经营
//   vi. 运转","They run a small shop. 📖 BBC shops
//   The bus runs every hour. 📖 Buses",Learning 1
//
// - The lines starting with "#" are file headers (文件头): instructions for Anki, not cards.
//   Anki 2.1.54 brought them; "if matches" and skipping the BOM came later. Anki 2.1.66 or newer
//   has all of them (checked in Anki's own code, 2026-11-28).
// - "if matches: update current": when a note with the same first field (the Word) already
//   exists, Anki updates it instead of making a second one, and keeps its review history.
// - html:false (your choice in build step 17): every cell is plain text. Anki itself turns
//   "<" and "&" into safe HTML and a line break into a line break on the card. So this file
//   escapes nothing for HTML, and Excel shows each Meaning and Sentence on its own line too.
// - notetype "Ob Reader" (your choice in build step 17): the import dialog picks your "Ob Reader"
//   note type (笔记类型) first, whose fields are named like the columns (Word, Phonetics, Meanings,
//   Sentences, Status), so Anki puts each column in its field by itself. You make that note type
//   once in Anki (the README says how). If it doesn't exist, Anki ignores the line.
// - Only Learning 1, 2 and 3 Words. Known, Ignored and New ones are left out.
//
// - Stage 11 step 3 (spec §4.2): one file per language that has Words, each from its own Vocabulary,
//   to its own deck (the Language record's ankiFile and ankiDeck). English keeps "Anki export.csv"
//   and "Ob Reader English", so your Anki import doesn't change; German gets "Anki export German.csv"
//   and "Ob Reader German".
//
// Like csv.ts, this file knows nothing about Obsidian (tests/anki-export.test.ts).
// anki-export-file.ts writes the text to the file.

import { formatCsv } from "../csv.ts";
import { phoneticShown } from "../words/dictionary.ts";
import { textName } from "../words/sentence-list.ts";
import { STATUS_IN_FILE, type VocabularyEntry } from "../words/vocabulary.ts";

// The note type the import dialog picks first (see above). Its first field must be Word.
export const ANKI_NOTETYPE = "Ob Reader";

// The columns, in order. The Word must be first: Anki finds an existing note by its first field.
export const ANKI_COLUMNS = ["Word", "Phonetics", "Meanings", "Sentences", "Status"];

// The line break inside one cell: "\n" only. (Anki turns "\n" into a line break on the card;
// "\r\n" would leave a stray "\r" in the field.) Rows still end with "\r\n", like the other files.
const IN_CELL = "\n";

// The whole file (without the BOM: the file writer adds it), and how many Words it holds.
// phoneticOf: the Word's phonetics from the Dictionary at export time ("" when it has none).
// They're written between slashes, like on the Word card: /rʌn/.
// deck: the deck (牌组) Anki's import dialog picks first (your choice in build step 17), the Language
// record's ankiDeck ("Ob Reader English"). You can pick another one there. If it doesn't exist yet,
// Anki makes it. Updated notes stay in their own deck.
export function ankiExport(
	entries: Iterable<VocabularyEntry>,
	phoneticOf: (word: string) => string,
	deck: string,
): { text: string; count: number } {
	const rows: string[][] = [];
	for (const entry of entries) {
		if (!entry.status.startsWith("learning")) continue; // Known and Ignored stay out
		rows.push([
			entry.word,
			phoneticShown(phoneticOf(entry.word)),
			entry.meanings.map(oneLine).join(IN_CELL),
			entry.sentences.map((saved) => withTextName(saved.sentence, saved.text)).join(IN_CELL),
			STATUS_IN_FILE[entry.status],
		]);
	}
	// The header lines are written as they are, not as CSV cells: "#columns:Word,Phonetics,…"
	// must keep its commas (Anki reads them as the column names). "#separator" comes first,
	// because Anki reads "#columns" with the separator it already knows.
	const header = [
		"#separator:Comma",
		"#html:false",
		`#notetype:${ANKI_NOTETYPE}`,
		`#deck:${deck}`,
		"#if matches:update current",
		`#columns:${ANKI_COLUMNS.join(",")}`,
	];
	return { text: header.map((line) => line + "\r\n").join("") + formatCsv(rows), count: rows.length };
}

// Which languages get a file when you click "Export for Anki" (stage 11 step 3, spec §4.2): each one
// whose Vocabulary has Words, in the list's order. When none has any, the first (English) still gets
// its file, as before 1.10.0 ("No Learning words to export yet"), so the button always says something.
export function ankiExportLanguages<L>(languages: readonly L[], wordsIn: (language: L) => number): L[] {
	const withWords = languages.filter((language) => wordsIn(language) > 0);
	if (withWords.length > 0) return withWords;
	return languages.slice(0, 1);
}

// A Sentence with the name of its Text after a 📖 (your choice in build step 17):
// "They run a small shop. 📖 BBC shops". One mark that reads the same in every language, and
// that a Sentence never has itself (brackets were hard to see after "(TIM23, TIM44, and TOM20)").
// No Text (it can be empty after a hand edit) = nothing added.
export function withTextName(sentence: string, text: string): string {
	const name = text.trim() === "" ? "" : textName(text);
	const line = oneLine(sentence);
	return name === "" ? line : `${line} 📖 ${name}`;
}

// One Meaning or Sentence is one line on the card: a line break inside it (from a hand edit)
// would look like two, so it becomes a space.
function oneLine(cell: string): string {
	return cell.replace(/\s*[\r\n]+\s*/g, " ").trim();
}
