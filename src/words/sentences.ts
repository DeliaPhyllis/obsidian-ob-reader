// Finding the sentence (句子) around a clicked Word (step 10, spec §5.3, §5.4).
//
// When you save a Word from the Word card for the first time, the sentence you clicked it in
// is saved with it, as Sentence 1, next to its Text. This file finds that sentence in the
// text block (paragraph) the Word is in.
//
// A sentence ends at . ! ? or … (and the quote marks or brackets right after them), when a
// space or the end of the block comes next. A dot that belongs to a Word, such as "Mr." or
// "U.S.", doesn't end a sentence, and neither does the dot in "3.5". A line break inside a
// .md paragraph doesn't end one either (spec §2): only the sentence's own end mark does.
//
// Like the tokenizer, this file knows nothing about Obsidian (tests/sentences.test.ts).

import { type Token, normalize } from "./tokenizer.ts";

// The Word you clicked, and where you met it. The Reader makes this (and, since stage 5 step 4, the
// Vocabulary page: clickedRow in vocabulary-page/word-list.ts); the Word card keeps it, so a first
// save can store the sentence with the Word.
export interface ClickedWord {
	word: string; // as saved: "peter", "teacher"
	// Stage 11 step 5: the Word as written in the Text ("Teacher's", "Haus"). The German Dictionary's
	// "w:" mark needs it: "haus" is a form of hausen, "Haus" is not (words/word-forms.ts).
	written: string;
	sentence: string; // "They run a small shop in the town."
	textPath: string; // the Text it's in, as a path in your vault: "Sample Texts/BBC shops.md"
	// Stage 7 (spec §3.2): what 🌐 Translate translates, and the context sent with it. In a book or
	// note: the same sentence, and its paragraph. In a comic: the WHOLE Bubble (not just the sentence
	// above, which stays as it is for the saved Sentences), and the page's Bubbles, one per line.
	// Only the Reader fills it in; no field = no Sentence part on the card.
	translate?: { sentence: string; context: string };
	// Stage 5 step 4 (spec §6): only the Vocabulary page fills this in. Its Words are saved ones, so
	// "sentence" and "textPath" are the row's saved Sentence and the Text beside it. Both are "" for a
	// Word without one, so the Text can't say the language: "language" (its code, "de") does. The one
	// place that asks for a clicked Word's language is main.ts languageOfClicked.
	fromList?: { language: string };
}

// Stage 5 step 3: a Word as it's written in a saved Sentence: "monat" → "Monat", "it's" → "It’s".
// Only the capitals and the apostrophe style may differ; the first place it's found counts.
// null: it isn't there as a word of its own (the Sentence has "teacher's", or none was saved).
export function writtenIn(sentence: string, word: string): string | null {
	const [start] = placesOf(sentence, word);
	return start === undefined ? null : sentence.slice(start, start + word.length);
}

// Every place where the Word starts in the sentence, by the same rule ([] = nowhere). Release 1.15.0:
// the quick review leaves a gap at each of them.
export function placesOf(sentence: string, word: string): number[] {
	const small = normalize(sentence);
	if (word === "" || small.length !== sentence.length) return []; // (a rare capital, "İ", becomes two pieces)
	const places: number[] = [];
	let start = small.indexOf(word);
	while (start !== -1) {
		const end = start + word.length;
		const alone = !LETTER_OR_DIGIT.test(small.charAt(start - 1)) && !LETTER_OR_DIGIT.test(small.charAt(end));
		if (alone) places.push(start);
		start = small.indexOf(word, alone ? end : start + 1);
	}
	return places;
}
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

// End marks, in English and in Chinese (a Text can quote some Chinese).
const END_MARK = /[.!?…。！？]/;
// What may follow an end mark and still belong to the sentence: quote marks and brackets.
// Stage 11 step 4 (spec §5): German closes a quote with “ and ‘ („Ja!“, ‚nein.‘), and Swiss and
// French books with «.
const CLOSER = /["'”’“‘«)\]»]/;

// The sentence that the token number "tokenIndex" is in.
// "tokens" are one text block cut by the tokenizer. Line breaks and runs of spaces become one
// space, so the sentence fits in one cell of the Vocabulary file.
export function sentenceAround(tokens: Token[], tokenIndex: number): string {
	const text = tokens.map((token) => token.text).join("");

	// Where each token starts in the block's text, and which letters belong to Words.
	let clickedAt = 0;
	const inWord: boolean[] = new Array<boolean>(text.length).fill(false);
	let position = 0;
	tokens.forEach((token, index) => {
		if (index === tokenIndex) clickedAt = position;
		if (token.word !== null) inWord.fill(true, position, position + token.text.length);
		position += token.text.length;
	});

	// Every place where a sentence ends (just after its end mark and closers).
	const ends: number[] = [];
	for (let i = 0; i < text.length; i++) {
		if (inWord[i] || !END_MARK.test(text.charAt(i))) continue;
		let end = i + 1;
		// "?!", "...", "?”": the whole run of marks belongs to this sentence.
		while (end < text.length && (END_MARK.test(text.charAt(end)) || CLOSER.test(text.charAt(end)))) end++;
		// Only an end when a space or the end of the block comes next ("3.5" goes on).
		if (end === text.length || /\s/.test(text.charAt(end))) ends.push(end);
		i = end - 1;
	}

	// The sentence starts after the last end before the Word, and stops at the first end after it.
	const start = Math.max(0, ...ends.filter((end) => end <= clickedAt));
	const stop = ends.find((end) => end > clickedAt) ?? text.length;
	return text.slice(start, stop).replace(/\s+/g, " ").trim();
}
