// Copying a book in from your computer (stage 2b, spec §7.3, §7.4): which name it gets in
// _Ob Reader/Books/, with no Obsidian, so the tests can check it (tests/import-names.test.ts).
//
// The name-clash rule (重名规则, spec §7.4):
// - same name and same size = the same book: nothing is copied;
// - same name, a different size: the copy is called "Emma (2).epub", then "Emma (3).epub"…
// - capitals don't count: Windows treats "emma.epub" and "Emma.epub" as one file.
// A rare miss is accepted: two different books with the same name and exactly the same size.

// The book file endings that can be copied in: every book type (as Plain view opens them).
import { BOOK_ENDINGS } from "../books/book-types.ts";

// A file picked on your computer → the name its copy gets: the ending in small letters
// ("Emma.EPUB" → "Emma.epub", so Obsidian opens it in Plain view). Not a book file → null.
export function bookFileName(picked: string): string | null {
	const dot = picked.lastIndexOf(".");
	if (dot <= 0) return null;
	const ending = picked.slice(dot + 1).toLowerCase();
	if (!BOOK_ENDINGS.includes(ending)) return null;
	return `${picked.slice(0, dot)}.${ending}`;
}

// A file bigger than this gets a Notice before it's copied: it sits in memory for a moment (§7.3).
// (The Import part, import-list.ts, and the Audio… box.)
export const BIG_FILE_BYTES = 300 * 1024 * 1024;

// A file already in _Ob Reader/Books/.
export interface BooksFolderFile {
	name: string; // "Emma.epub"
	size: number; // in bytes
}

// What to do with one picked file:
// - "same": that book is already in the folder (its name there, which may be "Emma (2).epub");
// - "copy": copy it in under this name.
export type ImportPlan = { kind: "same"; name: string } | { kind: "copy"; name: string };

// "name": the copy's name from bookFileName; "size": the picked file's size.
// "Emma.epub", then "Emma (2).epub", "Emma (3).epub"… are looked at in turn: one with the same
// size is the same book; the first name not taken is the copy's name.
export function importPlan(name: string, size: number, inFolder: BooksFolderFile[]): ImportPlan {
	const taken = new Map<string, BooksFolderFile>();
	for (const file of inFolder) taken.set(file.name.toLowerCase(), file);
	const dot = name.lastIndexOf(".");
	const base = name.slice(0, dot);
	const ending = name.slice(dot);
	for (let number = 1; ; number++) {
		const candidate = number === 1 ? name : `${base} (${number})${ending}`;
		const there = taken.get(candidate.toLowerCase());
		if (there === undefined) return { kind: "copy", name: candidate };
		if (there.size === size) return { kind: "same", name: there.name };
	}
}

// Stage 11.5 step 4 (spec §6): a file's size as the Import list shows it: "884 KB" under 1 MB (a
// whole number, at least 1 KB), "4.0 MB" and "1.2 GB" with one decimal. 1 KB = 1024 bytes, as
// Windows counts. The same in every interface language (KB, MB and GB are used in Chinese too).
export function fileSize(bytes: number): string {
	const kb = bytes / 1024;
	if (Math.round(kb) < 1024) return `${bytes > 0 ? Math.max(1, Math.round(kb)) : 0} KB`;
	const mb = kb / 1024;
	if (Number(mb.toFixed(1)) < 1024) return `${mb.toFixed(1)} MB`;
	return `${(mb / 1024).toFixed(1)} GB`;
}
