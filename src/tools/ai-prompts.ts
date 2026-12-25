// The two editable prompts (stage 7, spec §5): what ✨ Ask AI and 🌐 Translate send to the AI.
//
// A prompt here is a template (模板): text with gaps. Each gap is a placeholder (占位符) such as
// {word} or {sentence}, and fillPrompt puts the real text into it just before sending:
//   {word}      the Word as written in the sentence ("Peter")
//   {sentence}  the sentence (for 🌐 in a comic: the whole Bubble)
//   {context}   the paragraph around it (in a comic: the page's Bubbles)
//   {book}      the book name; a line with {book} is left out when the name isn't sent
//   {language}  the Meaning language's name for the AI, "Simplified Chinese" (the setting)
//   {text language}       (stage 11 step 6) the book's language for the AI, "English", "German"
//   {text language tips}  (stage 11 step 6) ✨'s extra lines for the book's language (German: the
//                         separable verb, the compound's parts, the noun's article); a line with it
//                         is left out when the language has none (English)
//   {name kinds}          (stage 11 step 6) how to name a name's kind, in the Meaning language,
//                         with examples: "人名, 地名 or 机构名. Like this: 玛莎（人名）, …"
//
// Since stage 11 step 6 (the human's decision) the defaults write no language by hand: every
// language word comes from a placeholder, so one default serves every book and Meaning language.
//
// You can change both prompts in Settings → ✨ Ask AI. What's saved is "" until you change one
// ("empty = default", 空值即默认), so a better default in a later release reaches you if you never did.
// Pure, no Obsidian: tests/ai-prompts.test.ts, and the golden test tests/ask-ai-prompt.test.ts.

import type { LanguageRecord, MeaningLanguageRecord } from "../language-records.ts";

// What fills the placeholders.
export interface PromptFacts {
	word: string; // the Word as written in the sentence ("Peter")
	sentence: string; // the sentence, or (🌐 in a comic) the whole Bubble; "" = none (NO_SENTENCE)
	context: string; // the paragraph, or the page's Bubbles, one per line; "" = none
	bookName: string | null; // null or empty: the book name isn't sent → lines with {book} are left out
}

// The fixed last lines of ✨'s prompt. They aren't in the box: Ob Reader adds a blank line and these
// at the end, because the card can read only this kind of reply (spec §5.3). Since stage 11 step 6
// the example meaning is "…", in no language, and the reply names the word's language ("en"): Ob
// Reader then labels a word from another language itself (这（英语）), the same way every time.
export const WORD_JSON_LINE = [
	'Reply with JSON only, like this: {"pos": "vt.", "meaning": "…", "language": "en"}',
	'"language" is the two-letter code (ISO 639-1) of the language the word is in, in this sentence.',
].join("\n");

// Stage 5 step 4 (spec §6): ✨ on a Word of the Vocabulary page that has no Sentence. These stand where
// {sentence} and {context} are, so your own prompt works too.
export const NO_SENTENCE = "(none: give the word's most usual meaning)";
export const NO_CONTEXT = "(none)";

// The book line both defaults use. Only a line with {book} can be left out, so it's one line.
const BOOK_LINE = "Book: {book} (it may be the real title; ignore it if it looks random or wrong)";

// The first line of both defaults.
const READER_LINE = "You help someone who speaks {language} read {text language}.";

// The default Word-meaning prompt: v1's ✨ prompt, with its language words made placeholders
// (stage 11 step 6), without the JSON line.
export const DEFAULT_WORD_PROMPT = [
	READER_LINE,
	"",
	"Word: {word}",
	"Sentence: {sentence}",
	BOOK_LINE,
	"",
	"Give the one meaning of the word that fits this sentence, in {language}.",
	"- Keep it short, like a dictionary entry: usually 1 to 4 {language} words.",
	"- Add its part of speech. Use one of: n. vi. vt. adj. adv. prep. conj. pron. num. int.",
	"- If the word is a name, give its usual {language} name, then its kind in brackets: {name kinds}",
	// Stage 11 step 6 (the human's wish): a word from another language ("the" in a German book). The
	// AI names its language in the JSON line's "language"; Ob Reader adds the label (ask-ai.ts).
	"- The book is in {text language}, but it may have words or sentences in other languages. A word in another language still gets its meaning in {language}, and no {text language} word.",
	"{text language tips}",
].join("\n");

// The default Sentence-translation prompt (spec §5.3, the draft the human checked in step 1), with
// its language words made placeholders (stage 11 step 6).
export const DEFAULT_SENTENCE_PROMPT = [
	READER_LINE,
	"",
	"Context:",
	"{context}",
	"",
	BOOK_LINE,
	"",
	"Translate only this sentence into {language}, so that it fits the context:",
	"{sentence}",
	"",
	"- Translate the meaning naturally, not word by word.",
	"- Give names their usual {language} names.",
	"- Reply with the translation only: no quote marks, no notes, no {text language}.",
].join("\n");

// Put the facts into a prompt's placeholders (spec §5.2).
// - Every {word} {sentence} {context} {book} {language} {text language} {text language tips}
//   {name kinds} is replaced, wherever it is. "text" is the book's Language record ({text language},
//   {text language tips}); "meaning" the Meaning language of the setting ({language}, {name kinds}).
// - Without a book name, a line that has {book} is left out; without tips (English), a line that
//   has {text language tips} is left out. When such a line stood alone between two blank lines,
//   one of them goes too, so no double gap is left.
// - The tips are put in one per line.
// - Anything else in {…} stays as you typed it.
// - The text put in is never looked at again, so a sentence that has "{word}" in it stays as it is.
export function fillPrompt(
	template: string,
	facts: PromptFacts,
	text: LanguageRecord,
	meaning: MeaningLanguageRecord,
): string {
	const book = facts.bookName?.trim() ?? "";
	const tips = text.askAiTips.join("\n");
	const values: Record<string, string> = {
		word: facts.word,
		sentence: facts.sentence === "" ? NO_SENTENCE : facts.sentence,
		context: facts.context === "" ? NO_CONTEXT : facts.context,
		book,
		language: meaning.askAiName,
		"text language": text.askAiName,
		"text language tips": tips,
		"name kinds": meaning.nameKinds,
	};
	// The placeholders whose line goes when they have nothing to put in.
	const leftOut = (line: string) =>
		(book === "" && line.includes("{book}")) || (tips === "" && line.includes("{text language tips}"));
	const lines = template.replace(/\r\n?/g, "\n").split("\n");
	const kept: string[] = [];
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i] ?? "";
		if (leftOut(line)) {
			const blankBefore = kept.length === 0 || (kept[kept.length - 1] ?? "").trim() === "";
			if (blankBefore && (lines[i + 1] ?? "x").trim() === "") i++; // skip the blank line after it too
			continue;
		}
		kept.push(line);
	}
	return kept
		.join("\n")
		.replace(/\{(word|sentence|context|book|language|text language|text language tips|name kinds)\}/g, (_all, name: string) => values[name] ?? "")
		.trim();
}

// The prompt to use: yours, or the default when you saved none ("").
export function promptOrDefault(saved: string, defaultText: string): string {
	return saved.trim() === "" ? defaultText : saved;
}

// What to save for a box's text: "" when it's empty or the same as the default (spaces and line
// ends at the start and end don't count), so you keep following the default; else the text.
export function promptToSave(typed: string, defaultText: string): string {
	const clean = (text: string) => text.replace(/\r\n?/g, "\n").trim();
	return clean(typed) === "" || clean(typed) === clean(defaultText) ? "" : typed;
}
