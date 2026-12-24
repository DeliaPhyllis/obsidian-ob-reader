// Read aloud's rules (朗读, stage 5 step 1, spec §2), with no Obsidian in it, so the tests can check
// them (tests/speech-rules.test.ts):
// - which voice a language gets: the one you picked, else the first of that language, else none;
// - what is given to the voice: a Word as it's written in its sentence, and ALL CAPS in small letters;
// - the Read aloud settings read back from data.json.
// The one speaker that uses them is speech/read-aloud.ts.

import { normalize } from "../words/tokenizer.ts";

// --- data.json ---

// The speeds in Settings (spec §2.5): 0.5× to 1.5×. Slower ones close together, for learning.
export const READ_ALOUD_SPEEDS: readonly number[] = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5];

// data.json's "readAloud" group (spec §2.5, §9).
export interface ReadAloudSettings {
	// Language code → the voice you picked, by its whole name: { "en": "Microsoft Zira - English
	// (United States)" }. A language not in it was never picked: its first voice is used.
	voices: Record<string, string>;
	speed: number; // one for every language
	onClick: boolean; // "Read a Word aloud when you click it": off at first
}

// Missing or wrong values → no voice picked, 1×, off.
export function readAloudSettingsFrom(raw: unknown): ReadAloudSettings {
	const data = objectFrom(raw);
	const voices: Record<string, string> = {};
	for (const [code, name] of Object.entries(objectFrom(data.voices))) {
		if (typeof name === "string" && name !== "") voices[code] = name;
	}
	const speed = typeof data.speed === "number" && READ_ALOUD_SPEEDS.includes(data.speed) ? data.speed : 1;
	return { voices, speed, onClick: data.onClick === true };
}

function objectFrom(raw: unknown): Record<string, unknown> {
	return typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
}

// --- Voices ---

// What the rules need to know of a voice (the browser's SpeechSynthesisVoice has these).
export interface VoiceFacts {
	name: string; // "Microsoft Zira - English (United States)"
	lang: string; // "en-US"
	localService: boolean; // works on this computer; false: it needs the internet
}

// A language's voices that work on this computer (spec §2.5: never one that needs the internet), in
// the order Windows gives them. "en" finds "en-US" and "en-GB".
export function voicesFor<Voice extends VoiceFacts>(voices: readonly Voice[], language: string): Voice[] {
	return voices.filter((voice) => voice.localService && voice.lang.split(/[-_]/)[0]?.toLowerCase() === language);
}

// The voice a language gets: the one you picked; else (none picked, or this computer doesn't have
// it) the first of that language; else null, and 🔊 is grey.
export function voiceFor<Voice extends VoiceFacts>(
	voices: readonly Voice[],
	language: string,
	picked: string | undefined,
): Voice | null {
	const own = voicesFor(voices, language);
	return own.find((voice) => voice.name === picked) ?? own[0] ?? null;
}

// Windows' long voice names, cut short:
// "Microsoft Zira - English (United States)" → name "Zira", place "United States".
function nameParts(name: string): { short: string; place: string | null } {
	const short = name.replace(/^Microsoft /, "").replace(/ - .*$/, "");
	return { short, place: / - .*\((.+)\)$/.exec(name)?.[1] ?? null };
}

// In the settings' grey summary: "Zira".
export function voiceShortName(name: string): string {
	return nameParts(name).short;
}

// In the voice menu: "Zira (United States)", so US and UK voices can be told apart.
export function voiceMenuName(name: string): string {
	const { short, place } = nameParts(name);
	return place === null ? short : `${short} (${place})`;
}

// --- What is read ---

// One thing to read aloud.
export interface Speech {
	key: string; // which 🔊 it is: a click on the same one stops it
	text: string; // given to the voice
	language: string; // "de": whose voice
}

// Written in capitals only ("CRIMINALS ARE A COWARDLY LOT"), as in most comics. A ß has no capital in
// everyday use, so it doesn't count as a small letter ("GROß").
export function isAllCaps(text: string): boolean {
	return /\p{Lu}/u.test(text) && !/\p{Ll}/u.test(text.replace(/ß/g, ""));
}

// A voice may spell capitals letter by letter, so a sentence with no small letters is read in small
// letters (spec §2.2). The text on the screen doesn't change. Known gap: "FBI" in such a sentence is
// then read as a word.
export function sentenceToRead(sentence: string): string {
	return isAllCaps(sentence) ? sentence.toLowerCase() : sentence;
}

// The Word on the card, as it's written in the sentence you clicked it in ("Monat", "FBI"), not the
// card's small letters. Two exceptions:
// - the whole sentence is in capitals: then "MONAT" says nothing about the Word, so small letters;
// - more than the capitals differ ("Teacher's" for the Word "teacher"): the Word itself is read.
export function wordToRead(clicked: { word: string; written: string; sentence: string }): string {
	const { word, written, sentence } = clicked;
	return isAllCaps(sentence) || normalize(written) !== word ? word : written;
}

// The Word's 🔊 on the card, and "Read a Word aloud when you click it".
export function wordSpeech(clicked: { word: string; written: string; sentence: string }, language: string): Speech {
	return { key: `word|${language}|${clicked.word}`, text: wordToRead(clicked), language };
}

// The 🔊 of one saved Sentence.
export function sentenceSpeech(sentence: string, language: string): Speech {
	return { key: `sentence|${language}|${sentence}`, text: sentenceToRead(sentence), language };
}

// 🔊 Try in Settings: the language's own short sentence (its Language record).
export function trySpeech(language: { code: string; voiceTest: string }): Speech {
	return { key: `try|${language.code}`, text: language.voiceTest, language: language.code };
}
