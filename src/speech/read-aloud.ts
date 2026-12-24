// Read aloud (朗读, stage 5 step 1, spec §2): the ONE speaker of Ob Reader, owned by the plugin, like
// the one player of a book's Audio (audio/book-player.ts). Every 🔊 only asks it. So there's never more
// than one voice at a time, and online voices (step 8) need a change in one place only.
//
// It speaks with the browser engine's own tool (浏览器内核, Chromium): window.speechSynthesis
// (语音合成), which uses the voices installed in Windows. Nothing is sent to the internet.
//
// - Its list of voices can arrive a moment after Obsidian's start ("voiceschanged"), so an empty list
//   isn't "no voice" yet: for the first 5 seconds a 🔊 isn't grey.
// - A new sound stops the old one. The stopped one still says "ended" a moment later; that's ignored
//   (only the one speaking NOW counts).
// - A book's Audio that is playing waits meanwhile (BookPlayer.hold / release).
//
// No Obsidian here (only types), so the tests can check it with a pretend engine
// (tests/read-aloud.test.ts). The 🔊 button itself is speech/speak-buttons.ts.

import type { ReadAloudSettings, Speech } from "./speech-rules.ts";
import { voiceFor, voicesFor } from "./speech-rules.ts";

// How long an empty voice list means "not here yet".
const VOICES_WAIT_MS = 5000;

// What the speaker needs from the outside.
export interface ReadAloudParts {
	engine: SpeechSynthesis;
	newUtterance: (text: string) => SpeechSynthesisUtterance; // one text to speak
	settings: () => ReadAloudSettings;
	player: { hold(): void; release(): void }; // the book's Audio
	failed: () => void; // the voice couldn't speak: say so on the screen
	later: (job: () => void, ms: number) => () => void; // a timer; returns the function that stops it
}

// How a 🔊 looks: ready, speaking (its own sound now), or grey (no voice for its language).
export type SpeakState = "ready" | "speaking" | "no-voice";

export class ReadAloud {
	private readonly parts: ReadAloudParts;
	// What is spoken now. null: nothing.
	private now: { key: string; utterance: SpeechSynthesisUtterance } | null = null;
	private readonly stateListeners = new Set<() => void>();
	private readonly voiceListeners = new Set<() => void>();
	private stillWaiting = true; // the voice list may still arrive
	private readonly stopTimer: () => void;
	private readonly onVoices = () => {
		for (const listener of [...this.voiceListeners, ...this.stateListeners]) listener();
	};

	constructor(parts: ReadAloudParts) {
		this.parts = parts;
		parts.engine.addEventListener("voiceschanged", this.onVoices);
		parts.engine.getVoices(); // the first question makes Chromium fetch the list
		this.stopTimer = parts.later(() => {
			this.stillWaiting = false;
			if (parts.engine.getVoices().length === 0) this.onVoices(); // so there are none: 🔊 turns grey
		}, VOICES_WAIT_MS);
	}

	// --- Voices ---

	// A language's voices, for its menu in Settings.
	voicesOf(language: string): SpeechSynthesisVoice[] {
		return voicesFor(this.parts.engine.getVoices(), language);
	}

	// The voice a language is read with now, or null (none on this computer).
	voiceOf(language: string): SpeechSynthesisVoice | null {
		return voiceFor(this.parts.engine.getVoices(), language, this.parts.settings().voices[language]);
	}

	stateOf(speech: Speech): SpeakState {
		if (this.now?.key === speech.key) return "speaking";
		if (this.voiceOf(speech.language) !== null) return "ready";
		return this.stillWaiting && this.parts.engine.getVoices().length === 0 ? "ready" : "no-voice";
	}

	// --- Speaking ---

	// A click on a 🔊: speak; the same one again only stops it.
	toggle(speech: Speech): void {
		if (this.now?.key === speech.key) this.stop();
		else this.speak(speech);
	}

	// Speak now; the sound before stops. No voice for this language: nothing happens.
	speak(speech: Speech): void {
		const voice = this.voiceOf(speech.language);
		if (voice === null || speech.text.trim() === "") return;
		const { engine, newUtterance, settings, player } = this.parts;
		const utterance = newUtterance(speech.text);
		utterance.voice = voice;
		utterance.lang = voice.lang;
		utterance.rate = settings().speed;
		utterance.addEventListener("end", () => this.ended(utterance));
		utterance.addEventListener("error", (event) => {
			if (this.now?.utterance !== utterance) return; // stopped by us: not a problem
			console.warn("Ob Reader couldn't read aloud:", event.error);
			this.ended(utterance);
			this.parts.failed();
		});
		this.now = { key: speech.key, utterance };
		engine.cancel();
		player.hold(); // the book's Audio waits (it waits already, if another 🔊 was speaking)
		engine.speak(utterance);
		this.stateChanged();
	}

	stop(): void {
		if (this.now === null) return;
		this.now = null;
		this.parts.engine.cancel();
		this.parts.player.release();
		this.stateChanged();
	}

	// --- For the 🔊 buttons and Settings ---

	// Told when a 🔊 may look different (it started, ended, or the voices came). Returns the function
	// that stops it.
	listen(listener: () => void): () => void {
		this.stateListeners.add(listener);
		return () => this.stateListeners.delete(listener);
	}

	// Told only when the list of voices changed.
	listenToVoices(listener: () => void): () => void {
		this.voiceListeners.add(listener);
		return () => this.voiceListeners.delete(listener);
	}

	// Ob Reader stops.
	close(): void {
		this.stop();
		this.stopTimer();
		this.parts.engine.removeEventListener("voiceschanged", this.onVoices);
		this.stateListeners.clear();
		this.voiceListeners.clear();
	}

	// --- Inside ---

	private ended(utterance: SpeechSynthesisUtterance): void {
		if (this.now?.utterance !== utterance) return; // an old one: something else speaks now
		this.now = null;
		this.parts.player.release();
		this.stateChanged();
	}

	private stateChanged(): void {
		for (const listener of this.stateListeners) listener();
	}
}
