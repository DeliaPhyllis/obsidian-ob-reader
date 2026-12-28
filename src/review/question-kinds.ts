// The kinds of question (题型) in a quick review (快速复习, release 1.15.0, spec §3), with no Obsidian
// in it (tests/question-kinds.test.ts).
//
// Each kind is one record in the list below. A new kind is one more record: what it needs from a Word
// follows from what it shows and what it asks for (the "needs…" functions), so nothing else has to know it.

export interface QuestionKind {
	id: string; // for data.json (which kinds are unticked); it never changes
	style: "card" | "choice"; // a card: recall it, then say how it went; a choice: 1 of 4
	shows: "word" | "meanings" | "sentence" | "sound"; // the question. "sentence": with a gap; "sound": read aloud
	asks: "word" | "meanings"; // the answer you recall or choose
}

// For a Word none of the ticked kinds can ask about (spec §4): this one, also when it isn't ticked.
export const FALLBACK_KIND: QuestionKind = { id: "card-word-meaning", style: "card", shows: "word", asks: "meanings" };

// In the order Settings shows them.
export const QUESTION_KINDS: readonly QuestionKind[] = [
	FALLBACK_KIND,
	{ id: "card-meaning-word", style: "card", shows: "meanings", asks: "word" },
	{ id: "choice-gap-word", style: "choice", shows: "sentence", asks: "word" },
	{ id: "choice-word-meaning", style: "choice", shows: "word", asks: "meanings" },
	{ id: "choice-meaning-word", style: "choice", shows: "meanings", asks: "word" },
	{ id: "choice-sound-word", style: "choice", shows: "sound", asks: "word" },
	{ id: "choice-sound-meaning", style: "choice", shows: "sound", asks: "meanings" },
];

// Does the kind show or ask for Meanings? Then the Word needs one, and so does each wrong answer.
export function needsMeaning(kind: QuestionKind): boolean {
	return kind.shows === "meanings" || kind.asks === "meanings";
}

// Does it need a voice on this computer?
export function needsVoice(kind: QuestionKind): boolean {
	return kind.shows === "sound";
}

// Does it need a saved Sentence with the Word in it?
export function needsSentence(kind: QuestionKind): boolean {
	return kind.shows === "sentence";
}
