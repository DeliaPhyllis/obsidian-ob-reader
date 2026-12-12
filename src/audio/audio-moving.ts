// Moving through a book's Audio (stage 4.5, spec §4, §5): the player's sums, with no Obsidian, so the
// tests can check them (tests/audio-moving.test.ts). The player itself is audio/book-player.ts.
//
// The Audio is "one long tape": the files of the list, one after another. A file that can't be found
// (deleted, moved outside Obsidian) is skipped. "exists" says whether a file can be found now.

export type Exists = (path: string) => boolean;

// Where to go in the tape: a file and a second in it, or (back 5 s across into the file before) a
// number of seconds before that file's end, which is known only once the file is loaded.
export type AudioTarget = { file: string; second: number } | { file: string; fromEnd: number };

// The speeds in the bar's drop-down (spec §4). One speed for all books.
export const SPEEDS: readonly number[] = [0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];

// ⏮5s goes back this far; the "forward 5 seconds" command (stage 4.5 step 3) goes forward this far.
export const BACK_SECONDS = 5;
export const FORWARD_SECONDS = 5;

// Closer than this to a file's end counts as "at the end" (the last file ended).
const END_MARGIN = 0.5;

// --- data.json ---

// data.json's "audio" group (spec §9): the speed and whether the Player bar shows (🎧).
export interface AudioSettings {
	speed: number;
	showBar: boolean;
}

// Missing or wrong values → 1× and shown.
export function audioSettingsFrom(raw: unknown): AudioSettings {
	const data = (typeof raw === "object" && raw !== null ? raw : {}) as Partial<Record<keyof AudioSettings, unknown>>;
	const speed = typeof data.speed === "number" && SPEEDS.includes(data.speed) ? data.speed : 1;
	const showBar = typeof data.showBar === "boolean" ? data.showBar : true;
	return { speed, showBar };
}

// --- Where to start ---

// The first file of the list that can be found, or null (none can).
export function firstFile(files: readonly string[], exists: Exists): string | null {
	return files.find(exists) ?? null;
}

// Where a book's Audio starts when it's loaded: its Audio place if that file is on the list and can
// be found; a place in a file that can't be found → the start of the next file that can; no place →
// the start of the first file that can. null: no file can be found.
export function startTarget(
	files: readonly string[],
	place: { file: string; second: number } | undefined,
	exists: Exists,
): { file: string; second: number } | null {
	if (place && files.includes(place.file)) {
		if (exists(place.file)) return { file: place.file, second: place.second };
		const next = nextFile(files, place.file, exists);
		if (next !== null) return { file: next, second: 0 };
	}
	const first = firstFile(files, exists);
	return first === null ? null : { file: first, second: 0 };
}

// --- Moving ---

// The file after this one that can be found (a file ended), or null: it was the last.
// A file no longer on the list → the first file that can be found.
export function nextFile(files: readonly string[], current: string, exists: Exists): string | null {
	const at = files.indexOf(current);
	if (at < 0) return firstFile(files, exists);
	return files.slice(at + 1).find(exists) ?? null;
}

// The file before this one that can be found, or null: it's the first.
export function previousFile(files: readonly string[], current: string, exists: Exists): string | null {
	const at = files.indexOf(current);
	if (at <= 0) return null;
	for (let i = at - 1; i >= 0; i--) {
		const file = files[i] as string;
		if (exists(file)) return file;
	}
	return null;
}

// ⏮5s (spec §4): 5 seconds back in this file; less than 5 seconds into it → across into the end of
// the file before (the rest of the 5 seconds before its end); in the first file → its start.
export function backTarget(files: readonly string[], current: string, second: number, exists: Exists): AudioTarget {
	if (second >= BACK_SECONDS) return { file: current, second: second - BACK_SECONDS };
	const before = previousFile(files, current, exists);
	if (before === null) return { file: current, second: 0 };
	return { file: before, fromEnd: BACK_SECONDS - second };
}

// "Audio: forward 5 seconds" (spec §7): 5 seconds on in this file; past its end → on into the next
// file that can be found (the rest of the 5 seconds); in the last file → its end. The file's length
// not known yet (NaN) → 5 seconds on in this file.
export function forwardTarget(
	files: readonly string[],
	current: string,
	second: number,
	length: number,
	exists: Exists,
): { file: string; second: number } {
	const to = second + FORWARD_SECONDS;
	if (!Number.isFinite(length) || length <= 0 || to < length) return { file: current, second: to };
	const next = nextFile(files, current, exists);
	if (next === null) return { file: current, second: length };
	return { file: next, second: to - length };
}

// The second a target means, once its file's length is known.
export function secondOf(target: AudioTarget, length: number): number {
	if ("second" in target) return clamp(target.second, length);
	return clamp(length - target.fromEnd, length);
}

// Is this the end of the tape (the last file that can be found, played to its end)? Then ▶ starts
// again at the start of file 1 (spec §4).
export function atTapeEnd(files: readonly string[], current: string, second: number, length: number, exists: Exists): boolean {
	if (!Number.isFinite(length) || length <= 0) return false;
	return second >= length - END_MARGIN && nextFile(files, current, exists) === null;
}

// The seek line (0–1) → a second in the file.
export function secondAt(fraction: number, length: number): number {
	if (!Number.isFinite(length) || length <= 0) return 0;
	return clamp(fraction * length, length);
}

// --- What the bar shows ---

// 760.4 → "12:40"; 3725 → "1:02:05". Not known → "–:––".
export function timeText(seconds: number | null): string {
	if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return "–:––";
	const whole = Math.floor(seconds);
	const hours = Math.floor(whole / 3600);
	const minutes = Math.floor((whole % 3600) / 60);
	const secs = String(whole % 60).padStart(2, "0");
	if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${secs}`;
	return `${minutes}:${secs}`;
}

// "_Ob Reader/Audio/Wind/02 - The Open Road.mp3" → "02 - The Open Road" (the name without its type).
export function fileTitle(path: string): string {
	const name = path.slice(path.lastIndexOf("/") + 1);
	const dot = name.lastIndexOf(".");
	return dot > 0 ? name.slice(0, dot) : name;
}

// 1.5 → "1.5×".
export function speedText(speed: number): string {
	return `${speed}×`;
}

function clamp(second: number, length: number): number {
	if (!Number.isFinite(second) || second < 0) return 0;
	if (Number.isFinite(length) && length > 0 && second > length) return length;
	return second;
}
