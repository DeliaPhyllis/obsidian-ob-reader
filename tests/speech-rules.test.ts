// Automatic tests for speech/speech-rules.ts (stage 5 step 1, spec §2): which voice a language gets,
// what is given to the voice, and the Read aloud settings read back from data.json.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	isAllCaps,
	readAloudSettingsFrom,
	sentenceSpeech,
	sentenceToRead,
	trySpeech,
	voiceFor,
	voiceMenuName,
	voiceShortName,
	voicesFor,
	wordSpeech,
	wordToRead,
} from "../src/speech/speech-rules.ts";
import { READER_LANGUAGES } from "../src/language-records.ts";

const DAVID = { name: "Microsoft David - English (United States)", lang: "en-US", localService: true };
const ZIRA = { name: "Microsoft Zira - English (United States)", lang: "en-US", localService: true };
const HELLE = { name: "Microsoft Helle - Danish (Denmark)", lang: "da-DK", localService: true };
const HUIHUI = { name: "Microsoft Huihui - Chinese (Simplified, PRC)", lang: "zh-CN", localService: true };
const ONLINE = { name: "Google Deutsch", lang: "de-DE", localService: false };
const VOICES = [HUIHUI, DAVID, ZIRA, HELLE, ONLINE];

test("a language's voices: its own, in Windows' order, never one that needs the internet", () => {
	assert.deepEqual(voicesFor(VOICES, "en"), [DAVID, ZIRA]);
	assert.deepEqual(voicesFor(VOICES, "da"), [HELLE]);
	assert.deepEqual(voicesFor(VOICES, "de"), []);
	// "en_US" (some systems) is English too; "den" isn't "de".
	assert.equal(voicesFor([{ ...DAVID, lang: "en_US" }], "en").length, 1);
	assert.equal(voicesFor([{ ...DAVID, lang: "den-CA" }], "de").length, 0);
});

test("the voice: the picked one, else the first of the language, else none", () => {
	assert.equal(voiceFor(VOICES, "en", ZIRA.name), ZIRA);
	assert.equal(voiceFor(VOICES, "en", undefined), DAVID);
	assert.equal(voiceFor(VOICES, "en", "Microsoft Hazel - English (United Kingdom)"), DAVID); // not on this computer
	assert.equal(voiceFor(VOICES, "en", HELLE.name), DAVID); // another language's voice
	assert.equal(voiceFor(VOICES, "de", undefined), null);
	assert.equal(voiceFor([], "en", ZIRA.name), null); // the list isn't here yet
});

test("a voice's name in the summary and in the menu", () => {
	assert.equal(voiceShortName(ZIRA.name), "Zira");
	assert.equal(voiceMenuName(ZIRA.name), "Zira (United States)");
	assert.equal(voiceMenuName(HUIHUI.name), "Huihui (Simplified, PRC)");
	assert.equal(voiceShortName("Samantha"), "Samantha");
	assert.equal(voiceMenuName("Samantha"), "Samantha");
});

test("a sentence in capitals is read in small letters, another as it is", () => {
	assert.equal(sentenceToRead("CRIMINALS ARE A SUPERSTITIOUS COWARDLY LOT."), "criminals are a superstitious cowardly lot.");
	assert.equal(sentenceToRead("SCHÖNE GRÜẞE! SO GROß!"), "schöne grüße! so groß!");
	assert.equal(sentenceToRead("The FBI came."), "The FBI came.");
	assert.equal(sentenceToRead("1984 …"), "1984 …");
	assert.equal(isAllCaps("???"), false);
	assert.equal(isAllCaps("I"), true);
});

test("a Word is read as written in its sentence", () => {
	assert.equal(wordToRead({ word: "monat", written: "Monat", sentence: "Seit einem Monat wohne ich hier." }), "Monat");
	assert.equal(wordToRead({ word: "fbi", written: "FBI", sentence: "The FBI came." }), "FBI");
	// In a comic every Word is in capitals: that says nothing about the Word.
	assert.equal(wordToRead({ word: "criminals", written: "CRIMINALS", sentence: "CRIMINALS ARE A LOT." }), "criminals");
	// More than the capitals differ: the Word on the card is read.
	assert.equal(wordToRead({ word: "teacher", written: "Teacher's", sentence: "Teacher's here." }), "teacher");
	// ’ and ' are the same letter for a Word.
	assert.equal(wordToRead({ word: "don't", written: "Don’t", sentence: "Don’t go." }), "Don’t");
});

test("each 🔊 has its own key, with its language", () => {
	const die = { word: "die", written: "die", sentence: "die Welt" };
	assert.deepEqual(wordSpeech(die, "de"), { key: "word|de|die", text: "die", language: "de" });
	assert.notEqual(wordSpeech(die, "de").key, wordSpeech(die, "en").key);
	assert.notEqual(wordSpeech(die, "de").key, sentenceSpeech("die", "de").key);
	assert.equal(sentenceSpeech("GO AWAY!", "en").text, "go away!");
});

test("every Reader language has a sentence for 🔊 Try", () => {
	for (const language of READER_LANGUAGES) {
		const speech = trySpeech(language);
		assert.equal(speech.language, language.code);
		assert.ok(speech.text.length > 10);
	}
});

test("the settings from data.json: missing or wrong → no voice picked, 1×, off", () => {
	const fresh = { voices: {}, speed: 1, onClick: false };
	assert.deepEqual(readAloudSettingsFrom(undefined), fresh);
	assert.deepEqual(readAloudSettingsFrom("x"), fresh);
	assert.deepEqual(readAloudSettingsFrom({ voices: { en: 3, da: "" }, speed: 7, onClick: "yes" }), fresh);
	const saved = { voices: { en: ZIRA.name }, speed: 0.8, onClick: true };
	assert.deepEqual(readAloudSettingsFrom(JSON.parse(JSON.stringify(saved))), saved);
});
