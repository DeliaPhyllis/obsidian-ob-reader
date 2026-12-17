// The tokenizer (分词器): cuts one text block into Words and plain text (spec §8).
//
// Example: "Don't worry, it's the teacher's 1990 well-known cat-loving book." becomes
//   Word "Don't" (don't) · Word "worry" · Word "it's" (the Dictionary has "it's") ·
//   Word "the" · Word "teacher's" (teacher: the owning 's is cut off) · plain " 1990 " ·
//   Word "well-known" (the Dictionary has it) · Word "cat" · plain "-" · Word "loving" · Word "book"
//
// Like text-blocks.ts, this file knows nothing about Obsidian or the screen,
// so it can be tested on its own (tests/tokenizer.test.ts, run with "npm test").
//
// Stage 11 step 2: the language's own rules (short forms, the owning 's) come from its Language
// record. With no rules given, English's are used, as before.

import { ENGLISH_WORD_RULES } from "../language-records.ts";

// One piece of the text.
export interface Token {
	text: string; // the text exactly as written in the Text, such as "Teacher's"
	word: string | null; // the Word it belongs to, such as "teacher". null = plain text (no color, no click)
}

// "Is this word in the Dictionary?" Since step 9 the Reader gives the real Dictionary's
// answer (plugin.hasWord). noDictionary always answers "no": the tests use it, and so
// does anything that calls tokenize() without a Dictionary.
export type HasWord = (word: string) => boolean;
export const noDictionary: HasWord = () => false;

// A language's Word rules (stage 11 step 2, spec §5). Each Language record holds its own
// (language-records.ts: ENGLISH_WORD_RULES); the Reader gives the open Text's language's rules.
export interface WordRules {
	// Short forms written with a dot, kept with their dot as one Word: "Mr." → "mr." (spec §8.7).
	// (Single letters with dots, like "U.S." and "e.g.", are found by the pattern below instead.)
	shortForms: ReadonlySet<string>;
	// Old short forms that start with an apostrophe, kept as one Word: "'em", "'cause".
	oldShortForms: ReadonlySet<string>;
	// Is an owning 's cut off ("teacher's" → teacher)? English: yes.
	owningS: boolean;
	// Stage 11 step 4 (spec §5): short forms with an apostrophe, German's "geht's", "gibt's", "hab'".
	// One Word when the Dictionary has it (with the apostrophe at the end: "hab'"). If not, the Word
	// stops at the apostrophe, and the rest is plain text: "geht" + "'s". English: no (its "don't"
	// stays whole, as before).
	apostropheShortForms: boolean;
}

// The letters a Word can be made of: Latin letters (with accents, like é) and digits.
// Chinese characters are not in this list, so they stay plain text.
const LETTERS = "\\p{Script=Latin}\\p{M}\\p{Nd}";

// A regular expression (正则表达式) that finds the next interesting piece of text.
// It tries four patterns, in this order:
const FINDER = new RegExp(
	[
		"((?:https?://|www\\.)[^\\s<>\"'()\\[\\]]+)", // 1. a web link
		"([\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+)", // 2. an email address
		"((?:\\p{Script=Latin}\\.){2,})", // 3. single letters with dots: "U.S.", "e.g.", "a.m."
		`([${LETTERS}]+(?:['’-][${LETTERS}]+)*)`, // 4. letters, maybe joined by ' ’ or -: "don't", "well-known"
	].join("|"),
	"gu",
);

// Letters with a dot, two or more times, at one place ("y": only right there): "f.eks.", "bl.a.".
// The tokenizer asks the Dictionary before it makes them one Word (stage 11.1, spec §5).
const DOTTED = new RegExp(`(?:[${LETTERS}]+\\.){2,}`, "uy");

// The main function: one text block in, a list of tokens out. "rules": the Text's language's.
export function tokenize(text: string, hasWord: HasWord = noDictionary, rules: WordRules = ENGLISH_WORD_RULES): Token[] {
	const tokens: Token[] = [];
	let done = 0; // everything before this position is already in "tokens"

	FINDER.lastIndex = 0;
	let match: RegExpExecArray | null;
	while ((match = FINDER.exec(text)) !== null) {
		let start = match.index;
		let piece = match[0];

		if (match[1] !== undefined) {
			// 1. A web link: plain text. A dot or comma at its very end belongs to the sentence.
			piece = piece.replace(/[.,;:!?]+$/, "");
			FINDER.lastIndex = start + piece.length;
			continue; // plain text is added later, together with what's around it
		}
		if (match[2] !== undefined) continue; // 2. An email address: plain text.

		if (match[3] !== undefined) {
			// 3. "U.S.", "e.g.": one Word, dots included.
			addPlain(start);
			addWord(piece, normalize(piece));
			continue;
		}

		// 4. Letters. Look at the characters just before and just after.
		const before = text.charAt(start - 1);
		const beforeThat = text.charAt(start - 2);
		const after = text.charAt(start + piece.length);

		// Letters with dots inside, like "f.eks." and "bl.a." (stage 11.1, spec §5): one Word when
		// the Dictionary has them; otherwise they're cut as before ("f" "." "eks" ".").
		if (after === "." && !/['’-]/.test(piece)) {
			const dotted = dottedWordAt(start);
			if (dotted !== null) {
				addPlain(start);
				addWord(dotted, normalize(dotted));
				FINDER.lastIndex = start + dotted.length;
				continue;
			}
		}

		// An old short form like "'em": take the apostrophe in.
		if (isApostrophe(before) && !isLetter(beforeThat) && rules.oldShortForms.has("'" + normalize(piece))) {
			start -= 1;
			piece = text.slice(start, start + piece.length + 1);
		}
		// A short form with a dot, like "Mr.": take the dot in.
		if (after === "." && rules.shortForms.has(normalize(piece))) {
			piece += ".";
			FINDER.lastIndex = start + piece.length;
		}

		addPlain(start);
		if (rules.apostropheShortForms && addApostropheShortForm(piece, after)) continue;
		addPieceWithHyphens(piece);
	}
	addPlain(text.length);
	return tokens;

	// --- helpers that add tokens to the list ---

	// Add the plain text between the last token and "end" (if there is any).
	function addPlain(end: number) {
		if (end > done) addToken(text.slice(done, end), null);
	}

	function addWord(written: string, word: string | null) {
		addToken(written, word);
	}

	// Add a token. Plain text next to plain text is joined into one piece.
	function addToken(written: string, word: string | null) {
		const last = tokens[tokens.length - 1];
		if (word === null && last && last.word === null) last.text += written;
		else tokens.push({ text: written, word });
		done += written.length;
	}

	// Hyphens (spec §8.5): "well-known" stays one Word if the Dictionary has it.
	// Otherwise it's cut at each hyphen: "cat-loving" → "cat" "-" "loving".
	function addPieceWithHyphens(piece: string) {
		if (piece.includes("-")) {
			const whole = wordFor(piece);
			if (whole !== null && hasWord(whole)) {
				addWord(piece, whole);
				return;
			}
			piece.split("-").forEach((part, index) => {
				if (index > 0) addToken("-", null);
				addWord(part, wordFor(part));
			});
			return;
		}
		addWord(piece, wordFor(piece));
	}

	// German's short forms with an apostrophe (spec §5). true = the piece is added.
	//   "hab'" (the Dictionary has it): the apostrophe after the letters is taken in → Word "hab'".
	//   "geht's" (the Dictionary has it) → one Word; "steht's" (not in it) → Word "steht" + plain "'s".
	// A piece with a hyphen too ("Wie-geht's") goes the hyphen way, as before.
	function addApostropheShortForm(piece: string, after: string): boolean {
		if (piece.includes("-")) return false;
		if (isApostrophe(after) && !piece.includes("'") && !piece.includes("’") && hasWord(normalize(piece + after))) {
			addWord(piece + after, normalize(piece + after));
			FINDER.lastIndex = done;
			return true;
		}
		const apostrophe = piece.search(/['’]/);
		if (apostrophe <= 0) return false; // none, or "'s" alone (an old short form): as before
		const word = normalize(piece);
		if (hasWord(word) || /\p{Nd}/u.test(word)) return false; // whole, or plain: as before
		const head = piece.slice(0, apostrophe);
		addWord(head, wordFor(head));
		addToken(piece.slice(apostrophe), null);
		return true;
	}

	// Letters with a dot, two or more times, starting at "start" ("f.eks.", "bl.a.", "Ph.D."): the
	// longest that the Dictionary has, or null. "el.lign.x." tries "el.lign.x.", then "el.lign.".
	function dottedWordAt(start: number): string | null {
		DOTTED.lastIndex = start;
		const match = DOTTED.exec(text);
		if (match === null) return null;
		let candidate = match[0];
		while (candidate.split(".").length > 2) {
			if (hasWord(normalize(candidate))) return candidate;
			candidate = candidate.slice(0, candidate.lastIndexOf(".", candidate.length - 2) + 1);
		}
		return null;
	}

	// Which Word does this written piece belong to? null = it's plain text.
	function wordFor(written: string): string | null {
		const word = normalize(written);
		// Anything with a digit is plain text: "1990", "MP3", "3rd" (spec §8.6).
		if (/\p{Nd}/u.test(word)) return null;
		// Short forms and owning 's (spec §8.3, §8.4):
		// if the Dictionary has the whole word ("it's", "let's"), keep it whole.
		// If not, cut off the owning 's: "teacher's" → "teacher".
		if (hasWord(word)) return word;
		if (rules.owningS && word.endsWith("'s") && word.length > 2) return word.slice(0, -2);
		return word;
	}
}

// The Word key: small letters, and the curly ’ turned into the straight ' (spec §8.1, §8.2).
export function normalize(written: string): string {
	return written.replace(/’/g, "'").toLowerCase();
}

function isApostrophe(char: string): boolean {
	return char === "'" || char === "’";
}

function isLetter(char: string): boolean {
	return char !== "" && new RegExp(`[${LETTERS}]`, "u").test(char);
}
