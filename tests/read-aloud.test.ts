// Automatic tests for speech/read-aloud.ts (stage 5 step 1, spec §2.1, §2.4): the one speaker, with a
// pretend engine and a pretend book player. Like the real engine, the pretend one says "ended" for a
// stopped sound only a moment later (here: when the test calls it).

import { test } from "node:test";
import assert from "node:assert/strict";
import { ReadAloud } from "../src/speech/read-aloud.ts";

interface PretendUtterance {
	text: string;
	voice: { name: string } | null;
	rate: number;
	fire: (event: "end" | "error") => void;
}

function setUp(voices: { name: string; lang: string; localService: boolean }[]) {
	const log: string[] = [];
	const spoken: PretendUtterance[] = [];
	let voicesCame = () => {};
	let fiveSeconds = () => {};
	const settings = { voices: {} as Record<string, string>, speed: 0.8, onClick: false };
	const engine = {
		getVoices: () => voices,
		addEventListener: (_: string, listener: () => void) => (voicesCame = listener),
		removeEventListener: () => log.push("unlisten"),
		cancel: () => log.push("cancel"),
		speak: (utterance: PretendUtterance) => {
			spoken.push(utterance);
			log.push(`speak ${utterance.text}`);
		},
	};
	const newUtterance = (text: string) => {
		const listeners: Record<string, (event: { error: string }) => void> = {};
		return {
			text,
			voice: null,
			rate: 1,
			addEventListener: (name: string, listener: (event: { error: string }) => void) => (listeners[name] = listener),
			fire: (name: string) => listeners[name]?.({ error: "test" }),
		};
	};
	const speaker = new ReadAloud({
		engine: engine as unknown as SpeechSynthesis,
		newUtterance: newUtterance as unknown as (text: string) => SpeechSynthesisUtterance,
		settings: () => settings,
		player: { hold: () => log.push("hold"), release: () => log.push("release") },
		failed: () => log.push("failed"),
		later: (job) => {
			fiveSeconds = job;
			return () => {};
		},
	});
	return { speaker, log, spoken, settings, voicesCame: () => voicesCame(), fiveSeconds: () => fiveSeconds() };
}

const DAVID = { name: "David", lang: "en-US", localService: true };
const ZIRA = { name: "Zira", lang: "en-US", localService: true };
const word = { key: "word|en|run", text: "run", language: "en" };
const sentence = { key: "sentence|en|They run.", text: "They run.", language: "en" };

test("a click speaks with the picked voice and speed; the book waits and goes on", () => {
	const { speaker, log, spoken, settings } = setUp([DAVID, ZIRA]);
	settings.voices.en = "Zira";
	speaker.toggle(word);
	assert.equal(spoken[0]?.voice?.name, "Zira");
	assert.equal(spoken[0]?.rate, 0.8);
	assert.equal(speaker.stateOf(word), "speaking");
	assert.equal(speaker.stateOf(sentence), "ready");
	spoken[0]?.fire("end");
	assert.equal(speaker.stateOf(word), "ready");
	assert.deepEqual(log, ["cancel", "hold", "speak run", "release"]);
});

test("the same 🔊 again only stops; its late 'ended' changes nothing", () => {
	const { speaker, log, spoken } = setUp([DAVID]);
	speaker.toggle(word);
	speaker.toggle(word);
	assert.equal(speaker.stateOf(word), "ready");
	assert.deepEqual(log, ["cancel", "hold", "speak run", "cancel", "release"]);
	spoken[0]?.fire("error"); // Chromium: "canceled"
	assert.equal(log.length, 5);
});

test("another 🔊 takes over: the book goes on only after the last one", () => {
	const { speaker, log, spoken } = setUp([DAVID]);
	speaker.toggle(word);
	speaker.toggle(sentence);
	spoken[0]?.fire("error"); // the stopped one: ignored
	assert.equal(speaker.stateOf(sentence), "speaking");
	assert.ok(!log.includes("release"));
	assert.ok(!log.includes("failed"));
	spoken[1]?.fire("end");
	assert.equal(log.filter((line) => line === "release").length, 1);
});

test("speak() (a click on the Word in the Text) starts again, it never stops", () => {
	const { speaker, spoken } = setUp([DAVID]);
	speaker.speak(word);
	speaker.speak(word);
	assert.equal(spoken.length, 2);
	assert.equal(speaker.stateOf(word), "speaking");
});

test("the voice fails: said once, and the book goes on", () => {
	const { speaker, log, spoken } = setUp([DAVID]);
	const warn = console.warn;
	console.warn = () => {};
	speaker.speak(word);
	spoken[0]?.fire("error");
	console.warn = warn;
	assert.deepEqual(log.slice(-2), ["release", "failed"]);
	assert.equal(speaker.stateOf(word), "ready");
});

test("no voice for the language: grey, and nothing is spoken", () => {
	const { speaker, log } = setUp([DAVID]);
	const german = { key: "word|de|haus", text: "Haus", language: "de" };
	assert.equal(speaker.stateOf(german), "no-voice");
	speaker.speak(german);
	assert.deepEqual(log, []);
});

test("an empty list just after the start isn't 'no voice'; when the voices come, every 🔊 is told", () => {
	const voices: (typeof DAVID)[] = [];
	const { speaker, voicesCame, fiveSeconds } = setUp(voices);
	let told = 0;
	const stop = speaker.listen(() => told++);
	speaker.listenToVoices(() => told++);
	assert.equal(speaker.stateOf(word), "ready");
	fiveSeconds();
	assert.equal(speaker.stateOf(word), "no-voice"); // none came in 5 seconds
	assert.equal(told, 2);
	voices.push(DAVID);
	voicesCame();
	assert.equal(speaker.stateOf(word), "ready");
	assert.equal(told, 4);
	stop();
	voicesCame();
	assert.equal(told, 5);
});
