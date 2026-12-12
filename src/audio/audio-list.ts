// A book's Audio list (音频列表, stage 4.5, spec §3, §9): the book's sound files, in order, kept in
// its File record in _Ob Reader/Files.json as an "audio" group:
//
//   "Books/Wind.epub": {
//     "audio": {
//       "files": ["_Ob Reader/Audio/Wind/01 - The River Bank.mp3", "…"],
//       "place": { "file": "_Ob Reader/Audio/Wind/02 - The Open Road.mp3", "second": 760.4 },
//       "lengths": { "_Ob Reader/Audio/Wind/01 - The River Bank.mp3": { "seconds": 1694.2, "size": 27105280 } } } }
//
// - "files": the list, in the order they play (one long tape). No "audio" group = no Audio.
// - "place": the Audio place (音频位置): which file and which second (the player saves it, step 2).
// - "lengths": each file's length, read once with the file's size (the Playlist, step 3): a changed
//   size means the file changed, so its length is read again.
//
// This file holds only rules, with no Obsidian, so the tests can check it (tests/audio-list.test.ts).
// file-records.ts reads the group with audioGroupFrom; file-records-file.ts saves it.

// The sound file types the Audio… box offers (spec §3). m4b (the usual audiobook type) is checked in
// step 2: if Obsidian can't play it, it leaves this list.
export const SOUND_ENDINGS: readonly string[] = ["mp3", "m4a", "m4b", "wav", "ogg", "oga", "opus", "flac", "webm", "aac"];

// Where you are in the Audio: a file of the list and the second in it.
export interface AudioPlace {
	file: string;
	second: number;
	[other: string]: unknown;
}

// One file's length in seconds, and its size in bytes then (a changed size = read the length again).
export interface AudioLength {
	seconds: number;
	size: number;
	[other: string]: unknown;
}

export interface AudioGroup {
	files: string[];
	place?: AudioPlace;
	lengths?: Record<string, AudioLength>;
	[other: string]: unknown; // values a newer Ob Reader may write are kept
}

// --- Reading the group from Files.json ---

// The "audio" group as read from the file → the group Ob Reader can use, or null (no Audio).
// - not a group, or no "files" list → null (broken);
// - a file that isn't text, or a second copy of a file → left out; an empty list → null;
// - a place or a length Ob Reader can't use → left out; a place in a file not on the list → left out
//   (the Audio place is then the start of file 1);
// - anything else it doesn't know is kept.
export function audioGroupFrom(raw: unknown): AudioGroup | null {
	if (!isObject(raw) || !Array.isArray(raw.files)) return null;
	const files = withoutDoubles(raw.files.filter((file): file is string => typeof file === "string" && file !== ""));
	if (files.length === 0) return null;
	const group: AudioGroup = { ...raw, files };
	const place = placeFrom(raw.place);
	if (place !== null && files.includes(place.file)) group.place = place;
	else delete group.place;
	if (isObject(raw.lengths)) {
		const lengths: Record<string, AudioLength> = {};
		for (const [file, length] of Object.entries(raw.lengths)) {
			if (isObject(length) && isAmount(length.seconds) && isAmount(length.size)) lengths[file] = { ...length } as AudioLength;
		}
		group.lengths = lengths;
	} else delete group.lengths;
	return group;
}

function placeFrom(raw: unknown): AudioPlace | null {
	if (!isObject(raw) || typeof raw.file !== "string" || !isAmount(raw.second)) return null;
	return { ...raw } as AudioPlace;
}

// --- Sound files ---

// Is this a sound file the Audio… box offers? ("Chapter 1.MP3" → true; "notes.md" → false)
export function isSoundFile(name: string): boolean {
	return soundFileName(name) !== null;
}

// A file picked on your computer → the name its copy gets: the ending in small letters
// ("01.MP3" → "01.mp3"). Not a sound file → null.
export function soundFileName(picked: string): string | null {
	const dot = picked.lastIndexOf(".");
	if (dot <= 0) return null;
	const ending = picked.slice(dot + 1).toLowerCase();
	if (!SOUND_ENDINGS.includes(ending)) return null;
	return `${picked.slice(0, dot)}.${ending}`;
}

// "_Ob Reader/Audio/Wind/02 - The Open Road.mp3" → "02 - The Open Road.mp3".
export function fileNameOf(path: string): string {
	return path.slice(path.lastIndexOf("/") + 1);
}

// --- The order ---

// Names with numbers in their natural order (自然排序): "2" before "10", capitals don't count.
const names = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

// Paths sorted by their file name (then by the whole path, for two files with the same name).
export function sortByName(paths: readonly string[]): string[] {
	return [...paths].sort((a, b) => names.compare(fileNameOf(a), fileNameOf(b)) || names.compare(a, b));
}

// New files join the end of the list, sorted by name among themselves; a file already on the list
// isn't added twice. (The list you ordered by hand keeps its order.)
export function addFiles(list: readonly string[], added: readonly string[]): string[] {
	const fresh = sortByName(withoutDoubles(added.filter((file) => !list.includes(file))));
	return [...list, ...fresh];
}

// ↑: the file one place up (the first stays first).
export function moveUp(list: readonly string[], index: number): string[] {
	return swap(list, index, index - 1);
}

// ↓: the file one place down (the last stays last).
export function moveDown(list: readonly string[], index: number): string[] {
	return swap(list, index, index + 1);
}

// ✕: the file off the list (the file itself stays in the vault).
export function removeAt(list: readonly string[], index: number): string[] {
	return list.filter((_, at) => at !== index);
}

function swap(list: readonly string[], from: number, to: number): string[] {
	const result = [...list];
	if (from < 0 || from >= list.length || to < 0 || to >= list.length) return result;
	[result[from], result[to]] = [result[to] as string, result[from] as string];
	return result;
}

// --- Saving a new list ---

// The Audio… box's Save: the book's group with this list. The Audio place follows its file (it keeps
// a path, so a new order doesn't lose it); a place in a file taken off the list is dropped (= the
// start of file 1). Lengths of files no longer on the list go. An empty list → undefined (no Audio).
export function withFiles(group: AudioGroup | undefined, files: readonly string[]): AudioGroup | undefined {
	const list = withoutDoubles(files);
	if (list.length === 0) return undefined;
	const result: AudioGroup = { ...(group ?? {}), files: list };
	if (result.place !== undefined && !list.includes(result.place.file)) delete result.place;
	if (result.lengths !== undefined) {
		const lengths: Record<string, AudioLength> = {};
		for (const [file, length] of Object.entries(result.lengths)) if (list.includes(file)) lengths[file] = length;
		result.lengths = lengths;
	}
	return result;
}

// --- Lengths (the Playlist, stage 4.5 step 3, spec §6) ---

// The length kept for a file, if it was read when the file had this size; else null (never read, or
// the file changed since: read it again).
export function knownLength(group: Readonly<AudioGroup>, file: string, size: number): number | null {
	const length = group.lengths?.[file];
	return length !== undefined && length.size === size ? length.seconds : null;
}

// Keep a file's length (rounded to 0.1 s) with its size. Only for a file on the list, and only a real
// length. Returns true when something changed.
export function setLength(group: AudioGroup, file: string, seconds: number, size: number): boolean {
	if (!group.files.includes(file) || !Number.isFinite(seconds) || seconds <= 0 || !isAmount(size)) return false;
	const rounded = Math.round(seconds * 10) / 10;
	const before = group.lengths?.[file];
	if (before !== undefined && before.seconds === rounded && before.size === size) return false;
	group.lengths = { ...(group.lengths ?? {}), [file]: { ...(before ?? {}), seconds: rounded, size } };
	return true;
}

// --- Renames ---

// A file or a folder was renamed or moved inside Obsidian: the group's paths follow, in "files",
// "place" and "lengths". Returns true when something changed.
export function renameInGroup(group: AudioGroup, oldPath: string, newPath: string): boolean {
	if (oldPath === "" || oldPath === newPath) return false;
	let changed = false;
	const files = group.files.map((file) => {
		const renamed = renamedPath(file, oldPath, newPath);
		if (renamed !== file) changed = true;
		return renamed;
	});
	group.files = withoutDoubles(files);
	if (group.place !== undefined) {
		const renamed = renamedPath(group.place.file, oldPath, newPath);
		if (renamed !== group.place.file) {
			group.place = { ...group.place, file: renamed };
			changed = true;
		}
	}
	if (group.lengths !== undefined) {
		const lengths: Record<string, AudioLength> = {};
		for (const [file, length] of Object.entries(group.lengths)) {
			const renamed = renamedPath(file, oldPath, newPath);
			if (renamed !== file) changed = true;
			lengths[renamed] = length;
		}
		group.lengths = lengths;
	}
	return changed;
}

// Every record's Audio follows a rename (any book may list the file). Returns true when one changed.
export function renameAudio(records: Record<string, { audio?: AudioGroup }>, oldPath: string, newPath: string): boolean {
	let changed = false;
	for (const record of Object.values(records)) {
		if (record.audio !== undefined && renameInGroup(record.audio, oldPath, newPath)) changed = true;
	}
	return changed;
}

// --- Small helpers ---

// A path after a rename of oldPath (a file or a folder) to newPath.
function renamedPath(path: string, oldPath: string, newPath: string): string {
	if (path === oldPath) return newPath;
	if (path.startsWith(oldPath + "/")) return newPath + path.slice(oldPath.length);
	return path;
}

function withoutDoubles(list: readonly string[]): string[] {
	return Array.from(new Set(list));
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

// A number of seconds or bytes: 0 or more, and finite.
function isAmount(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value) && value >= 0;
}
