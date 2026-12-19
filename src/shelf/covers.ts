// The rules of the cover list, _Ob Reader/.covers/covers.json (stage 2b, spec §5.3, §5.4), with no
// Obsidian, so they can be tested (tests/covers.test.ts). covers-file.ts reads and writes the real
// folder; shelf/cover-picture.ts makes the small pictures.
//
// The list is a cache (缓存): a copy kept to save work. If it's missing or broken, every cover is
// simply made again; nothing else depends on it. One line per book file:
//
//   "Books/Alice.epub": { "size": 183402, "modified": 1764840000000,
//                         "title": "Alice's Adventures in Wonderland", "picture": "k3f9a2qd.webp" }
//
// - size, modified: the book file's size and modified time when its cover was made. When either
//   changes, the cover is made again (spec §5.4).
// - title: an EPUB's own title, read together with its cover (spec §5.3). Missing: none.
// - picture: the small picture's file name in .covers/ (a short made-up name). Missing: no cover
//   (the book has none, or it failed), so the Title card shows.
// - failed: why making it failed, so a broken book isn't read again every time (spec §5.4).
//   Only too slow (the time limit) is tried again, once each time Obsidian starts (failedForTime).

export const COVERS_FOLDER_NAME = ".covers";
export const COVERS_LIST_NAME = "covers.json";

export interface CoverLine {
	size: number;
	modified: number;
	title?: string;
	picture?: string;
	failed?: string;
}

// book path → its line
export type CoverList = Map<string, CoverLine>;

// What a book file looks like now: its size and modified time (Obsidian's file.stat).
export interface FileFacts {
	size: number;
	modified: number;
}

// Read covers.json. Anything broken counts as missing: a bad line is left out, a broken file is an
// empty list (every cover is made again).
export function readCoverList(text: string | null): CoverList {
	const list: CoverList = new Map();
	if (text === null) return list;
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch {
		return list;
	}
	const covers = isObject(data) ? data.covers : null;
	if (!isObject(covers)) return list;
	for (const [path, value] of Object.entries(covers)) {
		const line = lineFrom(value);
		if (line !== null) list.set(path, line);
	}
	return list;
}

// The text of covers.json, books in A–Z order (so the file is easy to read).
export function coverListText(list: CoverList): string {
	const covers: Record<string, CoverLine> = {};
	for (const path of [...list.keys()].sort()) {
		const line = list.get(path);
		if (line !== undefined) covers[path] = line;
	}
	return JSON.stringify({ covers }, null, "\t") + "\n";
}

// Is this line still right for the book file as it is now? (The same size and modified time.)
// Did making the cover fail only because it took too long (the time limit), not because the book
// is broken? Then it's worth trying again (a busy start, a big scanned page 1). The time limit's
// words: foliate's "time-limit" (EPUB, CBZ), and pdf-pages.ts / cover-picture.ts's "… in time".
export function failedForTime(failed: string | undefined): boolean {
	return failed === "time-limit" || (failed?.endsWith(" in time") ?? false);
}

export function isFresh(line: CoverLine | undefined, facts: FileFacts): line is CoverLine {
	return line !== undefined && line.size === facts.size && line.modified === facts.modified;
}

// A book file (or a folder) was renamed or moved: its line follows (spec §5.3). A folder's books
// all follow. Returns true if something changed.
export function renameCovers(list: CoverList, oldPath: string, newPath: string): boolean {
	let changed = false;
	for (const [path, line] of [...list]) {
		let moved: string | null = null;
		if (path === oldPath) moved = newPath;
		else if (path.startsWith(oldPath + "/")) moved = newPath + path.slice(oldPath.length);
		if (moved === null) continue;
		list.delete(path);
		list.set(moved, line);
		changed = true;
	}
	return changed;
}

// Tidy the list when the Shelf page opens (spec §5.3): lines of books no longer on the Shelf, or no
// longer in the vault, go. Returns the picture files that can be deleted: those lines' pictures, and
// any picture in the folder that no line names (left over after a crash, for example).
// "keep": the Shelf books' paths. "filesInFolder": the file names now in .covers/.
export function tidyCovers(list: CoverList, keep: ReadonlySet<string>, filesInFolder: readonly string[]): string[] {
	for (const path of [...list.keys()]) {
		if (!keep.has(path)) list.delete(path);
	}
	const named = new Set<string>();
	for (const line of list.values()) if (line.picture !== undefined) named.add(line.picture);
	return filesInFolder.filter((name) => name !== COVERS_LIST_NAME && !named.has(name));
}

// A new picture's short made-up name, not the book's name (spec §5.3): 8 letters and digits, and
// the picture's ending. "random" gives a number from 0 to 1 (Math.random; a fixed one in tests).
export function pictureName(ending: string, taken: ReadonlySet<string>, random: () => number = Math.random): string {
	const letters = "abcdefghijklmnopqrstuvwxyz0123456789";
	for (;;) {
		let name = "";
		for (let i = 0; i < 8; i++) name += letters[Math.floor(random() * letters.length)] ?? "a";
		const file = `${name}.${ending}`;
		if (!taken.has(file)) return file;
	}
}

// The picture's type from its file name's ending, for showing it ("x.webp" → "image/webp").
export function pictureTypeOf(name: string): string {
	const ending = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
	if (ending === "svg") return "image/svg+xml";
	if (ending === "jpg") return "image/jpeg";
	return `image/${ending}`;
}

// The ending for a picture's type ("image/webp" → "webp", "image/svg+xml" → "svg").
export function endingOf(type: string): string {
	if (type === "image/svg+xml") return "svg";
	if (type === "image/jpeg") return "jpg";
	const ending = type.startsWith("image/") ? type.slice("image/".length) : "";
	return /^[a-z0-9]+$/.test(ending) ? ending : "png";
}

// An EPUB's own title from foliate's metadata: a plain string, or a list by language
// ({ "en": "Alice…", "zh": "爱丽丝…" }: the first one). Spaces tidied. null: none.
export function ownTitle(value: unknown): string | null {
	let text: unknown = value;
	if (isObject(value)) text = Object.values(value).find((one) => typeof one === "string");
	if (typeof text !== "string") return null;
	const title = text.replace(/\s+/g, " ").trim();
	return title === "" ? null : title;
}

// Does a book's own title look like a file name ("Alices-Adventures-in-Wonderland")? Then the Shelf
// shows the file name instead (the human's choice in step 3). Such a title has only Latin letters,
// digits and . - _, no spaces, and at least one - or _. (A Chinese title is never one.)
export function looksLikeFileName(title: string): boolean {
	return /^[A-Za-z0-9._-]+$/.test(title) && /[-_]/.test(title);
}

// --- Inside ---

function lineFrom(value: unknown): CoverLine | null {
	if (!isObject(value)) return null;
	const { size, modified, title, picture, failed } = value;
	if (typeof size !== "number" || typeof modified !== "number") return null;
	const line: CoverLine = { size, modified };
	if (typeof title === "string" && title !== "") line.title = title;
	// A picture name is only a plain file name: never a path out of the folder.
	if (typeof picture === "string" && /^[a-z0-9]+\.[a-z0-9]+$/.test(picture)) line.picture = picture;
	if (typeof failed === "string") line.failed = failed;
	return line;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
