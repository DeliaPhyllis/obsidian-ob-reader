// Reading a .txt file's bytes as text (stage 2a, spec §7.1).
//
// An encoding (编码) is how letters are stored as bytes. Today almost every file is UTF-8, but old
// Chinese books are often saved as GBK: the same bytes mean other letters there. Read as UTF-8, a
// GBK file looks broken (乱码). So Ob Reader tries, in this order:
//   1. a BOM (字节顺序标记): a few invisible bytes at the start that name UTF-8 or UTF-16;
//   2. UTF-8;
//   3. the old encoding of the book's language (Chinese → GB18030, which reads every GBK file);
//   4. none fits: a message asks you to save the file as UTF-8.
// The browser engine inside Obsidian knows all these encodings (TextDecoder), so no library is
// needed. The file itself is never changed.
//
// This file only works with bytes and text, so the tests can check it (tests/text-decode.test.ts).
// Both views use it: Plain view, and the Reader for a .txt (main.ts, readTxt).

// The result: the text, and the encoding that fitted. Or "not-text": no encoding fitted.
export type DecodeResult = { text: string; encoding: string } | { problem: "not-text" };

// The old encoding for each language (spec §7.1), by its code (§9.3).
const OLD_ENCODINGS: Record<string, string> = {
	zh: "gb18030", // Chinese (GB18030 reads every GBK and GB2312 file too)
	ja: "shift_jis", // Japanese
	ko: "euc-kr", // Korean
	ru: "windows-1251", // Russian
};

// English and the other Western European languages: Windows-1252, the old Windows encoding for them
// (Claude's detail, spec §7.1). Languages whose letters all fit in it.
const WESTERN_EUROPEAN = [
	"en", "de", "fr", "es", "it", "pt", "nl", "da", "sv", "no", "nb", "nn", "is", "fo", "fi",
	"ca", "gl", "eu", "ga", "gd", "br", "oc", "lb", "rm", "af", "la", "wa", "fy", "co",
];

// Any other language, and a name Ob Reader doesn't know: GB18030 (spec §7.1).
const OTHER = "gb18030";

// The old encoding to try for a book in this language (its code, or a name as typed).
export function oldEncodingFor(language: string | undefined): string {
	const code = (language ?? "").trim().toLowerCase();
	if (WESTERN_EUROPEAN.includes(code)) return "windows-1252";
	return OLD_ENCODINGS[code] ?? OTHER;
}

// The file's bytes → its text. "language": the book's language (it picks the old encoding).
export function decodeText(data: ArrayBuffer | Uint8Array, language: string | undefined): DecodeResult {
	const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
	// 1. A BOM names the encoding. Then only that one is tried.
	const bom = bomEncoding(bytes);
	if (bom) return decodeAs(bytes, bom) ?? { problem: "not-text" };
	// 2. UTF-8, 3. the language's old encoding.
	for (const encoding of ["utf-8", oldEncodingFor(language)]) {
		const result = decodeAs(bytes, encoding);
		if (result) return result;
	}
	// 4. Nothing fitted.
	return { problem: "not-text" };
}

// The encoding a BOM at the start names, or null: no BOM.
function bomEncoding(bytes: Uint8Array): string | null {
	if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return "utf-8";
	if (bytes[0] === 0xff && bytes[1] === 0xfe) return "utf-16le";
	if (bytes[0] === 0xfe && bytes[1] === 0xff) return "utf-16be";
	return null;
}

// Read the bytes in one encoding. null: they don't fit it ("looks wrong", spec §7.1):
// - bytes that can't be letters in this encoding ("fatal": the decoder stops instead of
//   putting a "?" in their place);
// - or control characters (控制字符): bytes that are letters in no real text. A picture or a
//   zip file read as text is full of them (an old Western encoding reads ANY byte as a letter,
//   so this second check is what finds those). A very few are allowed (at most 1 in 1,000
//   characters, such as the "end of file" mark that old DOS editors put at the end); they are
//   taken out of the text.
function decodeAs(bytes: Uint8Array, encoding: string): DecodeResult | null {
	let text: string;
	try {
		// The decoder also takes away the BOM itself.
		text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
	} catch {
		return null;
	}
	const controls = countControls(text);
	if (controls > Math.floor(text.length / 1000)) return null;
	if (controls > 0) text = removeControls(text);
	return { text, encoding };
}

// Is this character code a control character? Tab (9), new line (10), form feed (12) and
// carriage return (13) are normal in a text file; the others aren't. (C0: 0–31 and 127; C1: 128–159.)
function isControl(code: number): boolean {
	if (code === 9 || code === 10 || code === 12 || code === 13) return false;
	return code < 32 || (code >= 127 && code < 160);
}

function countControls(text: string): number {
	let count = 0;
	for (let i = 0; i < text.length; i++) if (isControl(text.charCodeAt(i))) count++;
	return count;
}

function removeControls(text: string): string {
	let result = "";
	for (let i = 0; i < text.length; i++) {
		if (!isControl(text.charCodeAt(i))) result += text.charAt(i);
	}
	return result;
}
