// A noun on the Vocabulary page (stage 5 step 3, spec §3.4), with no Obsidian in it, so the tests can
// check it (tests/articles.test.ts):
// - its article (冠词) from the Dictionary: "das Haus", "et hus", "der/die See";
// - its capital letter: German writes every noun with one, but the Vocabulary file keeps every Word in
//   small letters ("monat"), and "der monat" would teach you wrong German.
// Both are only shown. Nothing here is written into the Vocabulary file.
//
// A Word is a noun here when you saved a noun Meaning with it: one that starts with "n.".

import type { MeaningShape } from "../language-records.ts";
import type { DictionaryEntry } from "../words/dictionary.ts";
import { cardMeanings, meaningText } from "../words/meanings.ts";
import { type FormKind, readExchange, readMoreBaseForms } from "../words/word-forms.ts";

// The articles a language's Dictionary gives: ["der", "die", "das"], ["en", "et"], or none (English).
// The ONE rule for "does this language have articles?": the page's article button and the reading of the
// Dictionary follow it, so a new language with articles gets both by itself.
export function articlesOf(shape: MeaningShape): readonly string[] {
	return shape.kind === "wiktionary" ? shape.articles : [];
}

const NOUN = /^n\.(?:\s|$)/;

export function isNoun(meanings: readonly string[]): boolean {
	return meanings.some((meaning) => NOUN.test(meaning));
}

// The Word as the list writes it: "Monat" for a German noun, else as it's saved.
// "nounsHaveCapital" is the language's own rule (its Language record).
export function shownWord(word: string, meanings: readonly string[], nounsHaveCapital: boolean): string {
	if (!nounsHaveCapital || !isNoun(meanings)) return word;
	const [first = ""] = word; // the first letter, also one the computer keeps as two pieces
	return first.toUpperCase() + word.slice(first.length);
}

// These kinds of Word form belong to another noun: Häuser (plural), Hauses (case), huset (definite).
const NOUN_FORMS: readonly FormKind[] = ["plural", "case-form", "definite-form"];

// The noun's article: "das"; "der/die" when the Dictionary has more than one (See), in the Language's
// own order (der, die, das). "" when there's none to show:
// - the Word isn't saved as a noun, or it isn't in the Dictionary (or the Dictionary isn't read yet);
// - the Dictionary gives no article ("Leute", and every English Word);
// - it's a form of another noun: "Häuser" isn't "das Häuser". A few forms are nouns themselves too
//   ("Tausende" has its own "n. das" line): those keep their article only if you saved one of their
//   OWN Meanings.
export function articleOf(meanings: readonly string[], entry: DictionaryEntry | null, shape: MeaningShape): string {
	if (shape.kind !== "wiktionary" || entry === null || !isNoun(meanings)) return "";
	const nounLines = cardMeanings(entry.meaningLines, shape).lines.filter((line) => line.label === "n.");
	const kinds = [readExchange(entry.exchange), ...readMoreBaseForms(entry.exchange)].flatMap((form) => form.kinds);
	if (kinds.some((kind) => NOUN_FORMS.includes(kind))) {
		const savedItsOwn = nounLines.some((line) => line.pieces.some((piece) => meanings.includes(meaningText(line.label, piece))));
		if (!savedItsOwn) return "";
	}
	const found = nounLines.flatMap((line) => line.article?.split("/") ?? []);
	return articlesOf(shape).filter((article) => found.includes(article)).join("/");
}
