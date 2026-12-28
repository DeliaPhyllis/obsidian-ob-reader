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

// --- Settings → Vocabulary → "Quick review: kinds of question" (step 3, spec §10) ---

// data.json keeps the UNTICKED kinds, so a kind added in a later version starts ticked.
export interface QuickReviewSettings {
	untickedKinds: string[];
}

export function quickReviewFrom(saved: unknown): QuickReviewSettings {
	const { untickedKinds } = (saved ?? {}) as Partial<Record<keyof QuickReviewSettings, unknown>>;
	const ids = Array.isArray(untickedKinds) ? untickedKinds.filter((id): id is string => typeof id === "string") : [];
	return { untickedKinds: [...new Set(ids)] };
}

// The languages you learn, and whether this computer has a voice for them.
export interface ReviewVoices {
	none: boolean; // no language has one: the sound kinds are locked (grey, they can't be ticked)
	missing: string[]; // the languages without one: "Dansk"
}

export function reviewVoices(languages: readonly { name: string; hasVoice: boolean }[]): ReviewVoices {
	const missing = languages.filter(({ hasVoice }) => !hasVoice).map(({ name }) => name);
	return { none: missing.length === languages.length, missing };
}

export function isLocked(kind: QuestionKind, voices: ReviewVoices): boolean {
	return voices.none && needsVoice(kind);
}

// The kinds a review uses now: ticked, and not locked.
export function chosenKinds(settings: QuickReviewSettings, voices: ReviewVoices): QuestionKind[] {
	return QUESTION_KINDS.filter((kind) => !settings.untickedKinds.includes(kind.id) && !isLocked(kind, voices));
}

// The unticked kinds after a click. "ticks": the ids ticked now. A locked kind keeps your earlier choice
// (it comes back with a voice), and so does an id this version doesn't know.
export function untickedAfter(settings: QuickReviewSettings, ticks: ReadonlySet<string>, voices: ReviewVoices): string[] {
	const open = QUESTION_KINDS.filter((kind) => !isLocked(kind, voices)).map((kind) => kind.id);
	return [...settings.untickedKinds.filter((id) => !open.includes(id)), ...open.filter((id) => !ticks.has(id))];
}
