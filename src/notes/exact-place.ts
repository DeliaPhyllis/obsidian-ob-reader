// The exact place (精确位置, stage 4.8 spec §2): the `#…` part of a link that opens a book at some
// words. No Obsidian here, so it can be tested (tests/exact-place.test.ts).
//
// Two forms:
// - EPUB and .txt (Plain view): `#obr=<CFI>&at=<fraction>&w=<words check>`. "obr" = Ob Reader.
//   - The CFI (EPUB 定位符) is foliate-js's exact place of the words. Characters that would break a
//     `[[link]]` or this `#…` part ([ ] | # ^ % & = and spaces) are written as %5B and so on.
//   - "at": how far into the whole book (0–1). Used when the CFI can't be found any more (a .txt
//     that changed since): the book opens near the words (spec §2.2).
//   - "w": 8 letters made from the selected words (a "fingerprint", 指纹). A CFI can still point
//     somewhere after a .txt changed, but at other words; the fingerprint shows that it's not the
//     same words, and then "at" is used. (Build step 1's own detail.)
// - PDF (Obsidian's own form, spec §2.1): `#page=12&selection=4,0,5,20`, the same as Obsidian's
//   "Copy link to selection". Obsidian opens it itself. Since stage 4.9 step 5 also `&w=`, the words'
//   fingerprint, for the Painted highlights. Obsidian (and PDF++) read over it.
//
// Without Ob Reader, Obsidian opens the book file and ignores the `#obr=` part.

// A place in an EPUB or a .txt.
export interface BookExactPlace {
	cfi: string;
	at: number | null; // 0–1; null: not in the link
	words: string | null; // the fingerprint; null: not in the link (then the CFI is trusted)
}

// Obsidian's PDF selection numbers: the text piece the words begin in, the letter in it, the text
// piece they end in, the letter in it (pdf.js's text layer, the pieces' data-idx numbers).
export interface PdfSelectionNumbers {
	start: number;
	startLetter: number;
	end: number;
	endLetter: number;
}

const BOOK_KEY = "obr";

// The characters written as %xx inside the CFI: those that break `[[…]]` ([ ] |), start another
// part of a link (# ^), break our own `&at=` parts (& =), the % itself, and spaces.
const UNSAFE = /[%[\]|#^&=\s]/g;

function encodeCfi(cfi: string): string {
	return cfi.replace(UNSAFE, (char) => "%" + char.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0"));
}

function decodeCfi(text: string): string {
	try {
		return decodeURIComponent(text);
	} catch {
		return text; // a lone % (Obsidian decoded it already): keep it as it is
	}
}

// The `#obr=…` part for a place in an EPUB or a .txt.
export function bookPlaceSubpath(place: BookExactPlace): string {
	let subpath = `#${BOOK_KEY}=${encodeCfi(place.cfi)}`;
	if (place.at !== null) subpath += `&at=${roundFraction(place.at)}`;
	if (place.words !== null) subpath += `&w=${place.words}`;
	return subpath;
}

// The place in a `#obr=…` part, or null when it isn't one (another link's `#heading`, a PDF's
// `#page=3`, a broken one).
export function readBookPlaceSubpath(subpath: string): BookExactPlace | null {
	const parts = linkParts(subpath);
	const raw = parts.get(BOOK_KEY);
	if (raw === undefined) return null;
	const cfi = decodeCfi(raw).trim();
	if (!/^epubcfi\(.+\)$/.test(cfi)) return null;
	const atText = parts.get("at");
	const at = atText === undefined || atText.trim() === "" ? NaN : Number(atText);
	return {
		cfi,
		at: Number.isFinite(at) && at >= 0 && at <= 1 ? at : null,
		words: fingerprint(parts.get("w")),
	};
}

// Is this `#…` part one of ours (it makes a book open in Plain view, views/last-view-patch.ts)?
export function isBookPlaceSubpath(subpath: unknown): boolean {
	return typeof subpath === "string" && readBookPlaceSubpath(subpath) !== null;
}

// The `#page=N&selection=…` part for a PDF; `#page=N` alone when the numbers aren't known.
// "words": the fingerprint of the words there; null: not known.
export function pdfPlaceSubpath(page: number, selection: PdfSelectionNumbers | null, words: string | null = null): string {
	if (!selection) return `#page=${page}`;
	const { start, startLetter, end, endLetter } = selection;
	return `#page=${page}&selection=${start},${startLetter},${end},${endLetter}` + (words === null ? "" : `&w=${words}`);
}

// A place in a PDF.
export interface PdfExactPlace {
	page: number;
	selection: PdfSelectionNumbers | null; // null: only the page is known
	words: string | null; // the fingerprint; null: not in the link (then the place is trusted)
}

// The place in a PDF's `#page=…` part, or null when it has no page.
export function readPdfPlaceSubpath(subpath: string): PdfExactPlace | null {
	const parts = linkParts(subpath);
	const page = wholeNumber(parts.get("page"));
	if (page === null || page < 1) return null;
	const numbers = (parts.get("selection") ?? "").split(",").map(wholeNumber);
	const [start, startLetter, end, endLetter] = numbers;
	const selection =
		numbers.length === 4 && start != null && startLetter != null && end != null && endLetter != null
			? { start, startLetter, end, endLetter }
			: null;
	return { page, selection, words: fingerprint(parts.get("w")) };
}

// The fingerprint of some words: 8 letters (0–9, a–f) that change when the words change. Spaces and
// line breaks don't count, so the same words selected a little differently give the same letters.
// (FNV-1a, a short well-known way to make such a number.)
export function wordsCheck(text: string): string {
	let hash = 0x811c9dc5;
	for (const char of text.replace(/\s+/g, "")) {
		const code = char.codePointAt(0) ?? 0;
		hash ^= code;
		hash = Math.imul(hash, 0x01000193) >>> 0;
	}
	return hash.toString(16).padStart(8, "0");
}

// "#obr=…&at=0.3" → { obr: "…", at: "0.3" }. Each part is split at its first "=".
function linkParts(subpath: string): Map<string, string> {
	const parts = new Map<string, string>();
	const text = subpath.startsWith("#") ? subpath.slice(1) : subpath;
	for (const part of text.split("&")) {
		const equals = part.indexOf("=");
		if (equals > 0 && !parts.has(part.slice(0, equals))) parts.set(part.slice(0, equals), part.slice(equals + 1));
	}
	return parts;
}

function fingerprint(text: string | undefined): string | null {
	return text !== undefined && /^[0-9a-f]{8}$/.test(text) ? text : null;
}

function wholeNumber(text: string | undefined): number | null {
	if (text === undefined || !/^\d+$/.test(text.trim())) return null;
	return Number(text.trim());
}

// 4 places after the point are enough to land near the words (0.3412).
function roundFraction(fraction: number): string {
	const clamped = Math.min(1, Math.max(0, fraction));
	return String(Math.round(clamped * 10_000) / 10_000);
}
