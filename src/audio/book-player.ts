// The one player (播放器, stage 4.5, spec §2, §4, §5): one <audio> element, owned by the plugin.
//
// 🎓 and ✕ replace the view in the same tab (main.ts, leaf.setViewState), so a player living inside
// the Reader or Plain view would stop at every swap. This one is made once in onload and lives as long
// as Ob Reader: the Player bars (audio/player-bar.ts) only show it and send it clicks. When something
// changes (play, pause, the time, another file, another book), it tells every bar ("listeners").
//
// - One book at a time: ▶ in another book's bar saves this book's Audio place and loads that book.
// - The Audio place is saved on pause, a file change, closing the book's last tab, quit, and every
//   15 seconds while playing (the plugin's timer calls tick()).
// - A file that can't be found is skipped; after the last file it stops at the end.
// - Step 3: the Playlist plays a file from its start (playFile), the commands go forward 5 s, each
//   file's length is read once (an <audio> loading only its metadata 元数据) and kept with its size,
//   and Windows' media keys and media box talk to it through the Media Session (媒体会话).
// The sums (which file is next, back 5 s across a file…) are in audio-moving.ts, with tests.

import { Notice, TFile } from "obsidian";
import type ObReaderPlugin from "../main";
import { TEXTS } from "../texts";
import { renamedPath } from "../words/sentence-list";
import { knownLength } from "./audio-list";
import {
	type AudioTarget,
	atTapeEnd,
	backTarget,
	fileTitle,
	forwardTarget,
	nextFile,
	secondAt,
	secondOf,
	startTarget,
} from "./audio-moving";

// What a Player bar shows for its book.
export interface PlayerState {
	live: boolean; // the player has this book loaded (else: the saved Audio place, paused)
	playing: boolean;
	file: string | null; // the file playing now, or at the Audio place (null: no file can be found)
	second: number;
	length: number | null; // the file's length in seconds (null: not known yet)
	speed: number;
}

export class BookPlayer {
	private readonly plugin: ObReaderPlugin;
	private readonly audio: HTMLAudioElement;
	// The book loaded now (its path) and its file playing now. null: nothing loaded.
	private book: string | null = null;
	private file: string | null = null;
	// Where to go once the file loading now knows its length, and whether to play then.
	private pending: AudioTarget | null = null;
	private playAfterLoad = false;
	// Stage 5 (spec §2.4): paused for a moment because a 🔊 speaks (hold), to go on after it (release).
	// The Player bar still shows "playing" then, so a click on it is a real pause, and it stays paused.
	private held = false;
	// A click on the seek line before the file's length was known: that share of the file, once it is.
	private pendingFraction: number | null = null;
	private readonly listeners = new Set<() => void>();
	// Step 3: files whose length is still to be read (one at a time), and the <audio> reading one now.
	private lengthQueue: { book: string; file: string }[] = [];
	private measurer: HTMLAudioElement | null = null;
	// What Windows' media box shows now ("book|file"), so it is told only when that changes.
	private shownInMediaBox = "";
	// Step 4 (spec §8): who is told when a book starts or stops playing (Listening time), and the
	// book they were last told about (null: nothing playing). Only on a real change, not every
	// "timeupdate" several times a second.
	private readonly playStateListeners = new Set<(playingBook: string | null) => void>();
	private toldPlaying: string | null = null;

	constructor(plugin: ObReaderPlugin) {
		this.plugin = plugin;
		this.audio = new Audio();
		this.audio.preload = "metadata";
		const audio = this.audio;
		audio.addEventListener("loadedmetadata", () => this.onLoaded());
		audio.addEventListener("timeupdate", () => this.changed());
		audio.addEventListener("play", () => this.changed());
		audio.addEventListener("pause", () => {
			this.savePlace();
			this.changed();
		});
		audio.addEventListener("ended", () => this.onEnded());
		audio.addEventListener("error", () => this.onError());
		this.setUpMediaSession();
	}

	// --- For the bars ---

	// A bar starts or stops listening. Returns the function that stops it.
	listen(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	// Step 4: told "this book plays now" or "nothing plays now" (null), only when that changes.
	// Returns the function that stops it.
	onPlayState(listener: (playingBook: string | null) => void): () => void {
		this.playStateListeners.add(listener);
		return () => this.playStateListeners.delete(listener);
	}

	// The book playing now (or loaded, paused), or null.
	loadedBook(): string | null {
		return this.book;
	}

	// (Also while it's held for a 🔊: for you, the book is still playing.)
	isPlaying(): boolean {
		return this.book !== null && (!this.audio.paused || this.held);
	}

	// Stage 5 (spec §2.4): a 🔊 starts speaking: a playing book waits. Not playing: nothing to do.
	hold(): void {
		if (this.held || this.book === null || (this.audio.paused && !this.playAfterLoad)) return;
		this.held = true;
		this.playAfterLoad = false; // it was about to play, once its file is loaded
		this.audio.pause();
	}

	// The 🔊 ended: the book goes on, unless you pressed play or pause meanwhile (then held is off).
	release(): void {
		if (this.held && this.book !== null) this.play(this.book);
	}

	// What a bar for this book shows: the player itself if it has the book, else the saved place.
	stateOf(bookPath: string): PlayerState {
		const speed = this.plugin.settings.audio.speed;
		if (this.book === bookPath && this.file !== null) {
			const length = this.fileLength(bookPath, this.file);
			const second = this.pending && "second" in this.pending ? this.pending.second : this.audio.currentTime;
			return { live: true, playing: this.isPlaying(), file: this.file, second, length, speed };
		}
		const group = this.plugin.fileRecords.audioGroup(bookPath);
		const target = group ? startTarget(group.files, group.place, this.exists) : null;
		const length = target ? this.fileLength(bookPath, target.file) : null;
		return { live: false, playing: false, file: target?.file ?? null, second: target?.second ?? 0, length, speed };
	}

	// A bar for this book was drawn: if nothing plays, the book is loaded (paused), so its seek line
	// knows the file's length. Opening a book never starts playing (spec §4).
	offer(bookPath: string): void {
		if (this.book === bookPath || this.isPlaying()) return;
		this.load(bookPath, false);
	}

	// ▶ / ⏸ in a bar.
	toggle(bookPath: string): void {
		if (this.book === bookPath && this.isPlaying()) this.pause();
		else this.play(bookPath);
	}

	play(bookPath: string): void {
		this.held = false;
		if (this.book !== bookPath) {
			this.load(bookPath, true); // one book at a time: the other one's place is saved first
			return;
		}
		if (this.file === null) return;
		const group = this.plugin.fileRecords.audioGroup(bookPath);
		// After the last file ended, ▶ starts the tape again at the start of file 1 (spec §4).
		if (group && atTapeEnd(group.files, this.file, this.audio.currentTime, this.audio.duration, this.exists)) {
			const first = startTarget(group.files, undefined, this.exists);
			if (first) this.loadFile(first.file, first, true);
			return;
		}
		if (this.pending) {
			this.playAfterLoad = true;
			return;
		}
		this.audio.playbackRate = this.plugin.settings.audio.speed;
		this.audio.play().catch((error: unknown) => this.playFailed(error));
	}

	pause(): void {
		const wasHeld = this.held; // the sound is off already, so no "pause" event comes
		this.held = false;
		this.playAfterLoad = false;
		this.savePlace(); // now: the "pause" event comes later, maybe after another book is loaded
		if (!this.audio.paused) this.audio.pause();
		else if (wasHeld) this.changed();
	}

	// ⏮5s: back 5 seconds, across into the end of the file before (spec §4).
	back(bookPath: string): void {
		if (this.book !== bookPath) this.load(bookPath, false);
		const group = this.plugin.fileRecords.audioGroup(bookPath);
		if (!group || this.file === null) return;
		const second = this.pending && "second" in this.pending ? this.pending.second : this.audio.currentTime;
		this.goTo(backTarget(group.files, this.file, second, this.exists));
	}

	// The "Audio: forward 5 seconds" command (spec §7): on into the next file past this one's end.
	forward(bookPath: string): void {
		if (this.book !== bookPath) this.load(bookPath, false);
		const group = this.plugin.fileRecords.audioGroup(bookPath);
		if (!group || this.file === null) return;
		const second = this.pending && "second" in this.pending ? this.pending.second : this.audio.currentTime;
		const length = this.fileLength(bookPath, this.file) ?? Number.NaN;
		this.goTo(forwardTarget(group.files, this.file, second, length, this.exists));
	}

	// A click on a Playlist line (spec §6): that file of the book, from its start, playing. Another
	// book playing is paused first (its place saved), like ▶.
	playFile(bookPath: string, path: string): void {
		const group = this.plugin.fileRecords.audioGroup(bookPath);
		if (!group || !group.files.includes(path) || !this.exists(path)) return;
		if (this.book !== bookPath) {
			if (this.book !== null) {
				this.pause();
				this.unload();
			}
			this.book = bookPath;
		}
		if (this.file === path && !this.pending) {
			this.seekTo(0);
			this.play(bookPath);
		} else this.loadFile(path, { file: path, second: 0 }, true);
	}

	// --- Lengths (the Playlist, spec §6) ---

	// Can this file be found in the vault now? (A missing file is grey in the Playlist and skipped.)
	fileExists(path: string): boolean {
		return this.exists(path);
	}

	// A file's length in seconds: the player's own if it has the file loaded, else the one kept in
	// Files.json if the file's size hasn't changed since. null: not known (yet).
	fileLength(bookPath: string, path: string): number | null {
		if (this.book === bookPath && this.file === path && !this.pending && Number.isFinite(this.audio.duration)) {
			return this.audio.duration;
		}
		const group = this.plugin.fileRecords.audioGroup(bookPath);
		const file = this.plugin.app.vault.getFileByPath(path);
		if (!group || !(file instanceof TFile)) return null;
		return knownLength(group, path, file.stat.size);
	}

	// The Playlist opened: the lengths not known yet are read, one file after another (only the
	// metadata, not the whole file). Each one found is kept and the bars draw again.
	readLengths(bookPath: string): void {
		const group = this.plugin.fileRecords.audioGroup(bookPath);
		if (!group) return;
		const waiting = new Set(this.lengthQueue.map((item) => item.file));
		for (const file of group.files) {
			if (!waiting.has(file) && this.exists(file) && this.fileLength(bookPath, file) === null) {
				this.lengthQueue.push({ book: bookPath, file });
			}
		}
		if (this.measurer === null) this.measureNext();
	}

	// A click or drag on the seek line: that share (0–1) of the file playing now.
	seek(bookPath: string, fraction: number): void {
		if (this.book !== bookPath) this.load(bookPath, false);
		if (this.pending) {
			this.pendingFraction = fraction; // the file's length isn't known yet: go there once it is
			return;
		}
		this.seekTo(secondAt(fraction, this.audio.duration));
	}

	// The speed drop-down: one speed for all books, kept in data.json (spec §4, §9).
	setSpeed(speed: number): void {
		this.plugin.settings.audio.speed = speed;
		void this.plugin.saveSettings();
		this.audio.defaultPlaybackRate = speed;
		this.audio.playbackRate = speed;
		this.changed();
	}

	// --- Told by the plugin ---

	// The Audio… box saved this book's list (or 🎧 hid or showed the bars): the bars draw again. The
	// book loaded now: its file left the list → paused, and loaded again at its Audio place.
	listChanged(bookPath: string): void {
		if (this.book === bookPath) {
			const files = this.plugin.fileRecords.audioGroup(bookPath)?.files ?? [];
			if (this.file === null || !files.includes(this.file)) {
				this.pause();
				this.unload();
			}
		}
		this.changed();
	}

	// The bars draw again (🎧 hid or showed them).
	redrawBars(): void {
		this.changed();
	}

	// A file or folder was renamed in Obsidian: the book's and the file's paths follow (the File
	// records follow by themselves, file-records-file.ts).
	renamed(oldPath: string, newPath: string): void {
		if (this.book !== null) this.book = renamedPath(this.book, oldPath, newPath);
		if (this.file !== null) this.file = renamedPath(this.file, oldPath, newPath);
		if (this.pending) this.pending = { ...this.pending, file: renamedPath(this.pending.file, oldPath, newPath) };
		// Not a new book playing: the Listening tracker renames its session by itself.
		if (this.toldPlaying !== null) this.toldPlaying = renamedPath(this.toldPlaying, oldPath, newPath);
	}

	// Every 15 seconds (the plugin's timer): while playing, the Audio place is saved.
	tick(): void {
		if (this.isPlaying()) this.savePlace();
	}

	// Tabs opened, closed or changed: closing the book's LAST tab pauses (spec §2). "open": the books
	// open in some tab now.
	tabsChanged(open: Set<string>): void {
		if (this.book !== null && !open.has(this.book) && this.isPlaying()) this.pause();
	}

	// Obsidian quits, or Ob Reader stops: the place is saved, and the sound stops.
	close(): void {
		this.savePlace();
		this.held = false;
		this.playAfterLoad = false;
		this.audio.pause();
		this.audio.removeAttribute("src");
		this.audio.load();
		this.tellPlayState();
		this.listeners.clear();
		this.playStateListeners.clear();
		this.lengthQueue = [];
		this.stopMeasuring();
		this.closeMediaSession();
	}

	// Quit: only the place (Obsidian closes the window by itself).
	saveNow(): void {
		this.savePlace();
	}

	// --- Inside ---

	private exists = (path: string): boolean => this.plugin.app.vault.getFileByPath(path) !== null;

	// Load a book at its Audio place. The book loaded before keeps its place (saved first).
	private load(bookPath: string, playNow: boolean): void {
		if (this.book !== null && this.book !== bookPath) {
			this.pause();
			this.unload();
		}
		const group = this.plugin.fileRecords.audioGroup(bookPath);
		if (!group) return;
		const target = startTarget(group.files, group.place, this.exists);
		this.book = bookPath;
		if (target === null) {
			this.file = null;
			if (playNow) new Notice(TEXTS.playerNoFiles);
			this.changed();
			return;
		}
		this.loadFile(target.file, target, playNow);
	}

	// Put a file into the <audio>; once its length is known, go to the target, and play if asked.
	private loadFile(path: string, target: AudioTarget, playNow: boolean): void {
		const file = this.plugin.app.vault.getFileByPath(path);
		if (!(file instanceof TFile)) return;
		const before = this.file;
		this.file = path;
		this.pending = target;
		this.pendingFraction = null;
		this.playAfterLoad = playNow;
		if (playNow) this.held = false;
		this.audio.src = this.plugin.app.vault.getResourcePath(file);
		this.audio.defaultPlaybackRate = this.plugin.settings.audio.speed;
		if (before !== path) this.savePlace(); // a file change saves the place (the new file, its target)
		this.changed();
	}

	private onLoaded(): void {
		const target = this.pending;
		if (target === null) return;
		this.pending = null;
		const length = this.audio.duration;
		this.keepLength(this.book, this.file, length); // the player knows this file's length now anyway
		const fraction = this.pendingFraction;
		this.pendingFraction = null;
		this.audio.currentTime = fraction === null ? secondOf(target, length) : secondAt(fraction, length);
		this.audio.playbackRate = this.plugin.settings.audio.speed;
		if (this.playAfterLoad) {
			this.playAfterLoad = false;
			this.audio.play().catch((error: unknown) => this.playFailed(error));
		}
		this.changed();
	}

	// A file ended: the next one starts by itself; after the last, it stops at the end (spec §4).
	private onEnded(): void {
		const group = this.book === null ? undefined : this.plugin.fileRecords.audioGroup(this.book);
		if (!group || this.file === null) return;
		const next = nextFile(group.files, this.file, this.exists);
		if (next === null) {
			this.savePlace();
			this.changed();
			return;
		}
		this.loadFile(next, { file: next, second: 0 }, true);
	}

	// The file couldn't be read (broken, or a type this computer can't play): say so, and stop.
	private onError(): void {
		if (this.file === null || !this.audio.getAttribute("src")) return;
		console.warn("Ob Reader couldn't play", this.file, this.audio.error);
		new Notice(TEXTS.playerCantPlay(this.file.slice(this.file.lastIndexOf("/") + 1)));
		this.pending = null;
		this.held = false;
		this.playAfterLoad = false;
		this.changed();
	}

	private playFailed(error: unknown): void {
		// A pause or a new file while play() was starting isn't a problem.
		if (error instanceof DOMException && error.name === "AbortError") return;
		console.warn("Ob Reader couldn't start playing", error);
	}

	// Go to a target: in the file loaded now → jump there; another file → load it, playing if this
	// one was playing.
	private goTo(target: AudioTarget): void {
		if (target.file === this.file && "second" in target) {
			if (this.pending) {
				this.pending = target; // the file is still loading: go there once it has
				this.pendingFraction = null;
				this.savePlace();
				this.changed();
			} else this.seekTo(target.second);
			return;
		}
		this.loadFile(target.file, target, !this.audio.paused || this.playAfterLoad);
	}

	private seekTo(second: number): void {
		this.audio.currentTime = second;
		this.savePlace();
		this.changed();
	}

	// The Audio place, saved for the loaded book (a moment later in Files.json).
	private savePlace(): void {
		if (this.book === null || this.file === null) return;
		if (this.pending && !("second" in this.pending)) return; // its second isn't known yet
		const second = this.pending ? secondOf(this.pending, Number.NaN) : this.audio.currentTime;
		this.plugin.fileRecords.setAudioPlace(this.book, { file: this.file, second });
	}

	// The book leaves the player (its place was saved before).
	private unload(): void {
		this.book = null;
		this.file = null;
		this.pending = null;
		this.held = false;
		this.playAfterLoad = false;
		this.audio.removeAttribute("src");
		this.audio.load();
	}

	private changed(): void {
		this.updateMediaSession();
		this.tellPlayState();
		for (const listener of this.listeners) listener();
	}

	// Step 4: a book started or stopped playing since the last time? Tell the play-state listeners.
	private tellPlayState(): void {
		// (Held for a 🔊 isn't Listening time: the sound itself counts here.)
		const playing = !this.audio.paused ? this.book : null;
		if (playing === this.toldPlaying) return;
		this.toldPlaying = playing;
		for (const listener of this.playStateListeners) listener(playing);
	}

	// --- Reading lengths, one file at a time ---

	private measureNext(): void {
		this.stopMeasuring();
		const next = this.lengthQueue.shift();
		if (next === undefined) return;
		const file = this.plugin.app.vault.getFileByPath(next.file);
		if (!(file instanceof TFile) || this.fileLength(next.book, next.file) !== null) {
			this.measureNext();
			return;
		}
		const measurer = new Audio();
		measurer.preload = "metadata";
		measurer.muted = true;
		this.measurer = measurer;
		const done = () => {
			if (this.measurer !== measurer) return; // stopped meanwhile
			this.measureNext();
		};
		measurer.addEventListener("loadedmetadata", () => {
			this.keepLength(next.book, next.file, measurer.duration);
			done();
		});
		measurer.addEventListener("error", done);
		measurer.src = this.plugin.app.vault.getResourcePath(file);
	}

	private stopMeasuring(): void {
		if (this.measurer === null) return;
		this.measurer.removeAttribute("src");
		this.measurer.load();
		this.measurer = null;
	}

	// A file's length, kept in Files.json with its size (setAudioLength ignores a length that isn't real).
	private keepLength(book: string | null, path: string | null, seconds: number): void {
		if (book === null || path === null) return;
		const file = this.plugin.app.vault.getFileByPath(path);
		if (!(file instanceof TFile)) return;
		const before = this.plugin.fileRecords.audioGroup(book)?.lengths?.[path]?.seconds;
		this.plugin.fileRecords.setAudioLength(book, path, seconds, file.stat.size);
		if (this.plugin.fileRecords.audioGroup(book)?.lengths?.[path]?.seconds !== before) this.changed();
	}

	// --- The Media Session (spec §7): the keyboard's play/pause key, headphone buttons, Windows' media box ---

	private setUpMediaSession(): void {
		const session = typeof navigator === "undefined" ? undefined : navigator.mediaSession;
		if (!session) return;
		const actions: [MediaSessionAction, () => void][] = [
			["play", () => this.withBook((book) => this.play(book))],
			["pause", () => this.pause()],
			["seekbackward", () => this.withBook((book) => this.back(book))],
			["seekforward", () => this.withBook((book) => this.forward(book))],
		];
		for (const [action, handler] of actions) {
			try {
				session.setActionHandler(action, handler);
			} catch {
				// This action isn't known here: the others still work.
			}
		}
	}

	// The keys act on the book loaded now (playing, or paused); nothing loaded → nothing to do.
	private withBook(act: (book: string) => void): void {
		if (this.book !== null) act(this.book);
	}

	// The book's and the file's names in Windows' media box, and whether it plays.
	private updateMediaSession(): void {
		const session = typeof navigator === "undefined" ? undefined : navigator.mediaSession;
		if (!session) return;
		const shown = this.book === null || this.file === null ? "" : `${this.book}|${this.file}`;
		if (shown !== this.shownInMediaBox) {
			this.shownInMediaBox = shown;
			session.metadata =
				this.book === null || this.file === null
					? null
					: new MediaMetadata({ title: fileTitle(this.file), artist: fileTitle(this.book), album: fileTitle(this.book) });
		}
		session.playbackState = this.book === null ? "none" : this.isPlaying() ? "playing" : "paused";
	}

	private closeMediaSession(): void {
		const session = typeof navigator === "undefined" ? undefined : navigator.mediaSession;
		if (!session) return;
		for (const action of ["play", "pause", "seekbackward", "seekforward"] as MediaSessionAction[]) {
			try {
				session.setActionHandler(action, null);
			} catch {
				// not known here
			}
		}
		session.metadata = null;
		session.playbackState = "none";
	}
}
