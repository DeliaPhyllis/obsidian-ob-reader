// The trimming rules (裁剪规则) for ECDICT (spec §13).
//
// ECDICT's ecdict.csv is 66 MB: about 770,000 rows, many of them phrases ("give up")
// with long English definitions. This file turns it into Ob Reader's own, smaller
// Dictionary file: only single words that have Chinese meanings, and only the columns
// Ob Reader uses. make-dictionary.ts reads and writes the files; this file only knows
// the rules, so the automatic tests can check them (tests/ecdict-trim.test.ts).
//
// A later stage that wants phrases or English definitions changes the rules here
// and runs the script again ("npm run dictionary", see make-dictionary.ts).

import { parseCsv } from "../src/csv.ts";
import { normalize } from "../src/words/tokenizer.ts";

// The columns of Ob Reader's Dictionary file, in this order. The file's first line
// says the same, so you can read it in a text editor.
//   word        the Word key: small letters, straight ' ("spider-man", "don't")
//   phonetic    音标, mostly British ("rʌn")
//   translation the Chinese meanings, one line per part of speech, the lines joined by \n
//               written as two characters (that's how ECDICT writes them too)
//   tag         exam tags (考试标签): zk gk cet4 cet6 ky ielts toefl gre
//   exchange    Word forms (词形): "p:ran/i:running/…/0:run" (0 = the Base form)
//   bnc, frq    how common the word is (词频) in two word lists. Empty = not ranked.
export const DICTIONARY_COLUMNS = ["word", "phonetic", "translation", "tag", "exchange", "bnc", "frq"] as const;

// What one run of the script did, so it can tell you.
export interface TrimReport {
	rowsRead: number; // rows in ecdict.csv (without the header line)
	kept: number; // rows written to the Dictionary
	phrases: number; // left out: more than one word ("give up")
	noChinese: number; // left out: no Chinese meaning
	twice: number; // left out: the same Word key came a second time (only the first is kept)
}

export interface TrimResult {
	text: string; // the whole Dictionary file
	report: TrimReport;
}

// The rules. "csvText" is the whole of ecdict.csv.
export function trimEcdict(csvText: string): TrimResult {
	const rows = parseCsv(csvText);
	const header = rows.shift() ?? [];
	// Find ECDICT's columns by their names, so a new column in a later ECDICT doesn't break this.
	const column = (name: string): number => {
		const index = header.indexOf(name);
		if (index === -1) throw new Error(`ecdict.csv has no "${name}" column.`);
		return index;
	};
	const at = {
		word: column("word"),
		phonetic: column("phonetic"),
		translation: column("translation"),
		tag: column("tag"),
		exchange: column("exchange"),
		bnc: column("bnc"),
		frq: column("frq"),
	};

	const report: TrimReport = { rowsRead: rows.length, kept: 0, phrases: 0, noChinese: 0, twice: 0 };
	const seen = new Set<string>();
	const lines: string[] = [DICTIONARY_COLUMNS.join("\t")];

	for (const row of rows) {
		const cell = (index: number) => clean(row[index] ?? "");
		const written = cell(at.word);
		if (written === "") continue; // an empty line
		// Single words only: a space means a phrase.
		if (/\s/.test(written)) {
			report.phrases++;
			continue;
		}
		const translation = cleanMeanings(row[at.translation] ?? "");
		if (!/\p{Script=Han}/u.test(translation)) {
			report.noChinese++;
			continue;
		}
		// The same key the tokenizer makes: "Spider-Man" → "spider-man".
		const word = normalize(written);
		if (seen.has(word)) {
			report.twice++;
			continue;
		}
		seen.add(word);
		lines.push(
			[
				word,
				cell(at.phonetic),
				translation,
				cell(at.tag),
				cell(at.exchange),
				rank(cell(at.bnc)),
				rank(cell(at.frq)),
			].join("\t"),
		);
		report.kept++;
	}
	return { text: lines.join("\n") + "\n", report };
}

// A cell, with no tab (the Dictionary file's column mark) and no space at either end.
function clean(cell: string): string {
	return cell.replace(/[\t\r\n]+/g, " ").trim();
}

// The meaning lines: each line cleaned, empty lines left out, joined again by the two characters \n.
function cleanMeanings(translation: string): string {
	return translation
		.split(/\\n|\r?\n/)
		.map(clean)
		.filter((line) => line !== "")
		.join("\\n");
}

// "0" means "not ranked" in ECDICT. An empty cell says the same and saves space.
function rank(cell: string): string {
	return cell === "0" ? "" : cell;
}
