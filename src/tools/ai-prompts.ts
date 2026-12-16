// The two editable prompts (stage 7, spec §5): what ✨ Ask AI and 🌐 Translate send to the AI.
//
// A prompt here is a template (模板): text with gaps. Each gap is a placeholder (占位符) such as
// {word} or {sentence}, and fillPrompt puts the real text into it just before sending:
//   {word}      the Word as written in the sentence ("Peter")
//   {sentence}  the sentence (for 🌐 in a comic: the whole Bubble)
//   {context}   the paragraph around it (in a comic: the page's Bubbles)
//   {book}      the book name; a line with {book} is left out when the name isn't sent
//   {language}  the Meaning language's name for the AI, "Simplified Chinese"
//
// You can change both prompts in Settings → ✨ Ask AI. What's saved is "" until you change one
// ("empty = default", 空值即默认), so a better default in a later release reaches you if you never did.
// Pure, no Obsidian: tests/ai-prompts.test.ts, and the golden test tests/ask-ai-prompt.test.ts.

import type { MeaningLanguageRecord } from "../language-records.ts";

// What fills the placeholders.
export interface PromptFacts {
	word: string; // the Word as written in the sentence ("Peter")
	sentence: string; // the sentence, or (🌐 in a comic) the whole Bubble
	context: string; // the paragraph, or the page's Bubbles, one per line
	bookName: string | null; // null or empty: the book name isn't sent → lines with {book} are left out
}

// The fixed last line of ✨'s prompt. It isn't in the box: Ob Reader adds a blank line and this line
// at the end, because the card can read only this kind of reply (spec §5.3).
export const WORD_JSON_LINE = 'Reply with JSON only, like this: {"pos": "vt.", "meaning": "经营"}';

// The book line both defaults use. Only a line with {book} can be left out, so it's one line.
const BOOK_LINE = "Book: {book} (it may be the real title; ignore it if it looks random or wrong)";

// The default Word-meaning prompt: the prompt ✨ has sent since v1, made from the Meaning language
// record (its lines written out), without the JSON line. Filled in without a book name, it gives
// v1's prompt letter for letter (the golden test).
export function defaultWordPrompt(meaning: MeaningLanguageRecord): string {
	return [
		`You help ${meaning.askAi.reader} read English.`,
		"",
		"Word: {word}",
		"Sentence: {sentence}",
		BOOK_LINE,
		"",
		"Give the one meaning of the word that fits this sentence, in {language}.",
		`- Keep it short, like a dictionary entry: usually ${meaning.askAi.meaningSize}.`,
		"- Add its part of speech. Use one of: n. vi. vt. adj. adv. prep. conj. pron. num. int.",
		meaning.askAi.nameLine,
	].join("\n");
}

// The default Sentence-translation prompt (spec §5.3, the draft the human checked in step 1).
export function defaultSentencePrompt(meaning: MeaningLanguageRecord): string {
	return [
		`You help ${meaning.askAi.reader} read English.`,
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
		meaning.askAi.translateNameLine,
		"- Reply with the translation only: no quote marks, no notes, no English.",
	].join("\n");
}

// Put the facts into a prompt's placeholders (spec §5.2).
// - Every {word} {sentence} {context} {book} {language} is replaced, wherever it is.
// - Without a book name, a line that has {book} is left out. When that line stood alone between two
//   blank lines, one of them goes too, so no double gap is left.
// - Anything else in {…} stays as you typed it.
// - The text put in is never looked at again, so a sentence that has "{word}" in it stays as it is.
export function fillPrompt(template: string, facts: PromptFacts, meaning: MeaningLanguageRecord): string {
	const book = facts.bookName?.trim() ?? "";
	const values: Record<string, string> = {
		word: facts.word,
		sentence: facts.sentence,
		context: facts.context,
		book,
		language: meaning.askAiName,
	};
	const lines = template.replace(/\r\n?/g, "\n").split("\n");
	const kept: string[] = [];
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i] ?? "";
		if (book === "" && line.includes("{book}")) {
			const blankBefore = kept.length === 0 || (kept[kept.length - 1] ?? "").trim() === "";
			if (blankBefore && (lines[i + 1] ?? "x").trim() === "") i++; // skip the blank line after it too
			continue;
		}
		kept.push(line);
	}
	return kept
		.join("\n")
		.replace(/\{(word|sentence|context|book|language)\}/g, (_all, name: string) => values[name] ?? "")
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
