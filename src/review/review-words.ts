// The Words of a quick review (release 1.15.0, spec §2–§4), with no Obsidian in it
// (tests/review-words.test.ts):
// - a Word as the review shows it;
// - which 10 Words come;
// - which kinds of question a Word can have;
// - the 3 wrong answers beside the right one;
// - the Sentence with a gap.
//
// Chance (随机) always comes from outside ("random", such as Math.random): a test gives its own, with a
// seed (种子), and so gets the same review again.

import { isDay } from "../dates.ts";
import { shownWord } from "../vocabulary-page/articles.ts";
import { LEARNING_STATUSES, wordRow } from "../vocabulary-page/word-list.ts";
import { meaningParts } from "../words/meanings.ts";
import { placesOf } from "../words/sentences.ts";
import type { SavedStatus, VocabularyEntry } from "../words/vocabulary.ts";
import { FALLBACK_KIND, type QuestionKind, needsMeaning, needsSentence, needsVoice } from "./question-kinds.ts";

export const WORDS_IN_A_REVIEW = 10;
const WRONG_ANSWERS = 3;

// Gives a number from 0 up to (not with) 1, like Math.random.
export type Random = () => number;

// A Word in the review: a copy, so a change made elsewhere meanwhile doesn't change its question.
export interface ReviewWord {
	word: string; // as saved: "monat"
	shown: string; // as the list writes it: "Monat"
	status: SavedStatus;
	meanings: readonly string[];
	sentence: string; // the one the list shows; "" without one
	textPath: string; // the Text it came from
	lastReviewed: string; // "2026-12-28"; "" = never
}

// "book": the book chosen above the list ("" = All books): its Sentence comes first, as in the list.
export function reviewWord(entry: VocabularyEntry, nounsHaveCapital: boolean, book = ""): ReviewWord {
	const { word, meanings, sentence, textPath } = wordRow(entry, book);
	const shown = shownWord(word, meanings, nounsHaveCapital);
	return { word, shown, status: entry.status, meanings, sentence, textPath, lastReviewed: entry.lastReviewed };
}

// What questions can be made from.
export interface QuestionSource {
	kinds: readonly QuestionKind[]; // the ticked ones
	pool: readonly ReviewWord[]; // every Word of the language: the wrong answers come from its Learning Words
	hasVoice: boolean; // this computer has a voice for the language
}

// --- Which Words (spec §2) ---

// Up to 10 Learning Words from the list: never reviewed first, then the longest ago; the same day, at
// random. A Word nothing can be asked about is passed over. [] = no review can start.
export function pickWords(list: readonly ReviewWord[], source: QuestionSource, random: Random): ReviewWord[] {
	const waiting = shuffled(list.filter(isLearning), random);
	const day = (word: ReviewWord) => (isDay(word.lastReviewed) ? word.lastReviewed : ""); // "" comes before any day
	waiting.sort((a, b) => (day(a) < day(b) ? -1 : day(a) > day(b) ? 1 : 0)); // the same day: stays shuffled
	const picked: ReviewWord[] = [];
	for (const word of waiting) {
		if (picked.length === WORDS_IN_A_REVIEW) break;
		if (kindsFor(word, source).length > 0) picked.push(word);
	}
	return picked;
}

function isLearning(word: ReviewWord): boolean {
	return LEARNING_STATUSES.includes(word.status);
}

// --- Which kinds of question (spec §3, §4) ---

// The ticked kinds this Word can have. None of them: the card Word → Meaning. Not even that (it has no
// Meaning), or no kind ticked at all: [].
export function kindsFor(word: ReviewWord, source: QuestionSource): QuestionKind[] {
	if (source.kinds.length === 0) return [];
	const possible = source.kinds.filter((kind) => canAsk(word, kind, source));
	if (possible.length > 0) return possible;
	return canAsk(word, FALLBACK_KIND, source) ? [FALLBACK_KIND] : [];
}

function canAsk(word: ReviewWord, kind: QuestionKind, source: QuestionSource): boolean {
	if (needsMeaning(kind) && word.meanings.length === 0) return false;
	if (needsSentence(kind) && gapSentence(word) === null) return false;
	if (needsVoice(kind) && !source.hasVoice) return false;
	return kind.style === "card" || takeWrong(word, kind, possibleWrong(word, kind, source.pool)).length === WRONG_ANSWERS;
}

// --- The answers (spec §4) ---

// One of the four buttons.
export interface Choice {
	text: string;
	right: boolean;
}

// What a button (or a card's answer) says: "Monat", or "n. month; n. moon".
export function answerText(word: ReviewWord, kind: QuestionKind): string {
	return kind.asks === "word" ? word.shown : meaningsText(word);
}

export function meaningsText(word: ReviewWord): string {
	return word.meanings.join("; ");
}

// The right answer and 3 wrong ones, in a random order. [] for a card.
export function choicesFor(word: ReviewWord, kind: QuestionKind, pool: readonly ReviewWord[], random: Random): Choice[] {
	if (kind.style === "card") return [];
	// Words of the same kind (verbs beside verbs) first, any others after them.
	const { labels } = meaningFacts(word);
	const others = shuffled(possibleWrong(word, kind, pool), random);
	const alike = others.filter((other) => overlap(labels, meaningFacts(other).labels));
	const wrong = takeWrong(word, kind, [...alike, ...others.filter((other) => !alike.includes(other))]);
	const choices = [{ text: answerText(word, kind), right: true }, ...wrong.map((text) => ({ text, right: false }))];
	return shuffled(choices, random);
}

// The Words that may stand as a wrong answer: other Learning Words that share no Meaning with this one.
// Where the question is about Meanings, one without a Meaning can't: nobody could say it's wrong.
function possibleWrong(word: ReviewWord, kind: QuestionKind, pool: readonly ReviewWord[]): ReviewWord[] {
	const { senses } = meaningFacts(word);
	return pool.filter(
		(other) =>
			other.word !== word.word &&
			isLearning(other) &&
			!(needsMeaning(kind) && other.meanings.length === 0) &&
			!overlap(senses, meaningFacts(other).senses),
	);
}

// The texts of the first 3 that fit: never the same text twice among the four.
function takeWrong(word: ReviewWord, kind: QuestionKind, others: readonly ReviewWord[]): string[] {
	const used = new Set([answerText(word, kind).toLowerCase()]);
	const texts: string[] = [];
	for (const other of others) {
		if (texts.length === WRONG_ANSWERS) break;
		const text = answerText(other, kind);
		if (used.has(text.toLowerCase())) continue;
		used.add(text.toLowerCase());
		texts.push(text);
	}
	return texts;
}

// What a Word's Meanings say about it:
// - labels: its kinds of word (词性): "n.", "adj."; "v.", "vi." and "vt." all count as "v.";
// - senses: its Meanings without the label, each piece alone, so "n. house, building" and "n. building"
//   share one, and so do "n. 跑" and "vi. 跑".
interface MeaningFacts {
	labels: ReadonlySet<string>;
	senses: ReadonlySet<string>;
}

// Read once for each Word: a review asks for them hundreds of times.
const factsOf = new WeakMap<ReviewWord, MeaningFacts>();

function meaningFacts(word: ReviewWord): MeaningFacts {
	const known = factsOf.get(word);
	if (known) return known;
	const labels = new Set<string>();
	const senses = new Set<string>();
	for (const meaning of word.meanings) {
		const { label, pieces } = meaningParts(meaning);
		for (const one of label.split(" & ")) if (one !== "") labels.add(/^v[it]\.$/.test(one) ? "v." : one);
		for (const piece of pieces) senses.add(piece.toLowerCase());
	}
	const facts = { labels, senses };
	factsOf.set(word, facts);
	return facts;
}

function overlap(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
	return [...a].some((one) => b.has(one));
}

// --- The Sentence with a gap (spec §3) ---

// The Sentence cut at every place where the Word stands: a gap goes between each two pieces.
//   "She was tired, so tired." → ["She was ", ", so ", "."]
// null: no Sentence, or the Word isn't in it as a word of its own.
export function gapSentence({ word, sentence }: Pick<ReviewWord, "word" | "sentence">): string[] | null {
	const places = placesOf(sentence, word);
	if (places.length === 0) return null;
	const starts = [0, ...places.map((place) => place + word.length)];
	return starts.map((start, index) => sentence.slice(start, places[index] ?? sentence.length));
}

// --- Chance ---

// The same things in a random order, each order as likely as any other (Fisher–Yates). A new list.
export function shuffled<T>(list: readonly T[], random: Random): T[] {
	const left = [...list];
	const result: T[] = [];
	while (left.length > 0) result.push(...left.splice(Math.floor(random() * left.length), 1));
	return result;
}
