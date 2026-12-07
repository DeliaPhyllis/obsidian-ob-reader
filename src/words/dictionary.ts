// The Dictionary (词典): ECDICT's words, trimmed by scripts/make-dictionary.ts (spec §13).
//
// The file dictionary-en-zh.tsv (dictionary.tsv before 1.4.0) has one line per Word, the columns split by a tab:
//   run	rʌn	n. 跑, 赛跑…\nvi. 跑, 奔跑…	zk gk	p:ran/i:running/…	208	202
//
// How a lookup is fast: a map (映射). It works like the index of a paper dictionary.
// When the file is read, Ob Reader writes down only "the line for 'run' starts at
// letter number 1,234,567". Finding a Word in the map takes the same short time for
// any Word, even among 400,000. The rest of the line is read only when you click.
//
// This file knows nothing about Obsidian, so it can be tested on its own
// (tests/dictionary.test.ts). dictionary-file.ts reads the file from your computer.

// The exam tags, in the order the card shows them (spec §5.1).
// ECDICT's short name → the label on the card.
export const EXAM_TAGS = ["zk", "gk", "cet4", "cet6", "ky", "ielts", "toefl", "gre"] as const;
export type ExamTag = (typeof EXAM_TAGS)[number];

// One Word's row, ready for the Word card.
export interface DictionaryEntry {
	word: string; // "run"
	phonetic: string; // "rʌn", or "" when ECDICT has none
	meaningLines: string[]; // ["n. 跑, 赛跑, …", "vi. 跑, 奔跑, …", …]
	examTags: ExamTag[]; // ["zk", "gk"], in EXAM_TAGS order
	exchange: string; // Word forms: "p:ran/i:running/…/0:run" (used from step 11)
}

// The phonetics as the card and the Anki export show them: between slashes, "/rʌn/", the IPA
// way dictionaries write a pronunciation in every language (your choice in build step 17).
// No phonetics = nothing, never "//". A few ECDICT rows already have slashes or brackets at
// the edge ("/'klæsis/", "[ˈɔ:ltmən"): those are taken off first, so it's never "//x//".
export function phoneticShown(phonetic: string): string {
	const bare = phonetic.replace(/^[\s/[\]]+|[\s/[\]]+$/g, "");
	return bare === "" ? "" : `/${bare}/`;
}

export class Dictionary {
	// The whole file, kept as one long text.
	private text: string;
	// The map: Word → where its line starts in "text".
	private lineStarts = new Map<string, number>();

	// An empty Dictionary (no file yet) knows no Words.
	constructor(text = "") {
		this.text = text;
		// Line 1 is the header (the column names), so start at line 2.
		let start = text.indexOf("\n") + 1;
		if (start === 0) return; // an empty text: no Words
		while (start < text.length) {
			let end = text.indexOf("\n", start);
			if (end === -1) end = text.length;
			const tab = text.indexOf("\t", start);
			if (tab > start && tab < end) this.lineStarts.set(text.slice(start, tab), start);
			start = end + 1;
		}
	}

	// How many Words it has.
	get size(): number {
		return this.lineStarts.size;
	}

	// "Is this Word in the Dictionary?" The tokenizer asks this (spec §8.3–8.5).
	// The Word must be a Word key: small letters, straight ' ("don't", "well-known").
	has(word: string): boolean {
		return this.lineStarts.has(word);
	}

	// Everything the Dictionary says about a Word, or null if it isn't in it.
	lookup(word: string): DictionaryEntry | null {
		const start = this.lineStarts.get(word);
		if (start === undefined) return null;
		let end = this.text.indexOf("\n", start);
		if (end === -1) end = this.text.length;
		const [, phonetic = "", translation = "", tag = "", exchange = ""] = this.text.slice(start, end).split("\t");
		const tags = tag.split(" ");
		return {
			word,
			phonetic,
			// Lines are parted by the two characters \n. One row ("a") has \r\n: the \r goes too.
			meaningLines: translation.split(/(?:\\r)?\\n/).filter((line) => line !== ""),
			examTags: EXAM_TAGS.filter((examTag) => tags.includes(examTag)),
			exchange,
		};
	}
}
