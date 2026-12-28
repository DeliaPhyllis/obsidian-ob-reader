// One quick review from its first question to its score (release 1.15.0, spec §4, §5), with no Obsidian
// in it (tests/review-session.test.ts).
//
// - Each Word gets 2 questions of different kinds: one in the first round, one in the second.
// - A mistake (× or ⍻) adds a question for that Word at the end, until it has 2 ✓, at most 4 questions.
// - A Word that can have only one kind gets 1 question, and at most 2.
//
// Nothing here is ever saved. The day (Last reviewed) is VocabularyFile.markReviewed's work.
// The screen (step 2) shows "current", calls answer() once, then next().

import type { QuestionKind } from "./question-kinds.ts";
import {
	type Choice,
	type QuestionSource,
	type Random,
	type ReviewWord,
	choicesFor,
	gapSentence,
	kindsFor,
	shuffled,
} from "./review-words.ts";

// How a question went (评分标记): ✓, ⍻ or ×.
export type Mark = "right" | "half" | "wrong";
export const MARK_POINTS: Readonly<Record<Mark, number>> = { right: 1, half: 0.5, wrong: 0 };

// A choice's mark (spec §5): right is ✓, but only ⍻ if you opened 👁 before you answered; wrong is ×.
export function markOfChoice(right: boolean, openedMeaning: boolean): Mark {
	if (!right) return "wrong";
	return openedMeaning ? "half" : "right";
}

export interface Question {
	readonly word: ReviewWord;
	readonly kind: QuestionKind;
	readonly choices: readonly Choice[]; // 4; [] for a card
	readonly gap: readonly string[] | null; // the Sentence's pieces around its gaps; null for the other kinds
	mark: Mark | null; // null = not answered yet
}

// One line of the end page.
export interface WordResult {
	word: ReviewWord;
	marks: Mark[]; // in the order you gave the answers
}

export class ReviewSession {
	private readonly questions: Question[];
	private readonly possible: ReadonlyMap<ReviewWord, readonly QuestionKind[]>;
	private readonly source: QuestionSource;
	private readonly random: Random;
	private at = 0;

	// "words": from pickWords, with the same source.
	constructor(words: readonly ReviewWord[], source: QuestionSource, random: Random) {
		this.source = source;
		this.random = random;
		this.possible = new Map(words.map((word) => [word, kindsFor(word, source)]));
		this.questions = this.twoRounds(words).map(([word, kind]) => this.question(word, kind));
	}

	// The question on the screen; null = the review is finished.
	get current(): Question | null {
		return this.questions[this.at] ?? null;
	}

	// "7 / 20": which question this is, and how many there are now (a mistake adds one).
	get place(): { number: number; total: number } {
		return { number: Math.min(this.at + 1, this.questions.length), total: this.questions.length };
	}

	// The mark of the question on the screen. It counts once: false when it had one already.
	answer(mark: Mark): boolean {
		const question = this.current;
		if (!question || question.mark !== null) return false;
		question.mark = mark;
		if (mark !== "right") this.addQuestion(question.word);
		return true;
	}

	// On to the next question. Only after an answer (false: this one has none yet).
	next(): boolean {
		if (!this.current || this.current.mark === null) return false;
		this.at++;
		return true;
	}

	// The end page (spec §8), also after End review in the middle: only the Words you answered, in the
	// order you first met them.
	results(): WordResult[] {
		const results = new Map<ReviewWord, WordResult>();
		for (const { word, mark } of this.questions) {
			if (mark === null) continue;
			const result = results.get(word) ?? { word, marks: [] };
			result.marks.push(mark);
			results.set(word, result);
		}
		return [...results.values()];
	}

	// "18.5 / 23": the points of all answered questions, extra ones too.
	score(): { points: number; questions: number } {
		const marks = this.results().flatMap((result) => result.marks);
		return { points: marks.reduce((sum, mark) => sum + MARK_POINTS[mark], 0), questions: marks.length };
	}

	// --- Which question comes when ---

	private twoRounds(words: readonly ReviewWord[]): [ReviewWord, QuestionKind][] {
		// Words with the fewest possible kinds choose first, so the kinds come about equally often.
		const order = shuffled(words, this.random).sort((a, b) => this.kindsOf(a).length - this.kindsOf(b).length);
		const times = new Map<QuestionKind, number>();
		const chosen = new Map<ReviewWord, QuestionKind[]>();
		for (const word of order) {
			const kinds: QuestionKind[] = [];
			while (kinds.length < Math.min(2, this.kindsOf(word).length)) {
				const kind = this.rarest(this.kindsOf(word).filter((one) => !kinds.includes(one)), times);
				if (!kind) break;
				kinds.push(kind);
				times.set(kind, (times.get(kind) ?? 0) + 1);
			}
			chosen.set(word, shuffled(kinds, this.random)); // which of the two comes first is chance too
		}

		const round = (index: number) =>
			shuffled(words, this.random).flatMap((word): [ReviewWord, QuestionKind][] => {
				const kind = chosen.get(word)?.[index];
				return kind ? [[word, kind]] : [];
			});
		const first = round(0);
		const second = round(1);
		// Not the same Word twice in a row where the rounds meet: you've just seen its answer.
		if (second.length > 1 && second[0]?.[0] === first[first.length - 1]?.[0]) second.push(...second.splice(0, 1));
		return [...first, ...second];
	}

	// One more question for this Word, at the end, unless it has had its most.
	private addQuestion(word: ReviewWord): void {
		const possible = this.kindsOf(word);
		const had = this.questions.filter((question) => question.word === word).map((question) => question.kind);
		if (had.length >= (possible.length > 1 ? 4 : 2)) return;

		// A kind it hasn't had yet, also not one still to come; none left: one it had the fewest times,
		// and not the kind right before it, if there's another.
		const timesHad = (kind: QuestionKind) => had.filter((one) => one === kind).length;
		const fewest = Math.min(...possible.map(timesHad));
		const best = possible.filter((kind) => timesHad(kind) === fewest);
		const others = best.filter((kind) => kind !== had[had.length - 1]);

		const times = new Map<QuestionKind, number>();
		for (const { kind } of this.questions) times.set(kind, (times.get(kind) ?? 0) + 1);
		const kind = this.rarest(others.length > 0 ? others : best, times);
		if (kind) this.questions.push(this.question(word, kind));
	}

	// The kind that came the fewest times so far in this review; several: one of them at random.
	private rarest(kinds: readonly QuestionKind[], times: ReadonlyMap<QuestionKind, number>): QuestionKind | undefined {
		const count = (kind: QuestionKind) => times.get(kind) ?? 0;
		const fewest = Math.min(...kinds.map(count));
		return shuffled(kinds.filter((kind) => count(kind) === fewest), this.random)[0];
	}

	private kindsOf(word: ReviewWord): readonly QuestionKind[] {
		return this.possible.get(word) ?? [];
	}

	private question(word: ReviewWord, kind: QuestionKind): Question {
		return {
			word,
			kind,
			choices: choicesFor(word, kind, this.source.pool, this.random),
			gap: kind.shows === "sentence" ? gapSentence(word) : null,
			mark: null,
		};
	}
}
