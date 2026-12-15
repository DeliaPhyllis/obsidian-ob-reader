// The quote of words selected in a PDF (stage 4.8 step 3, spec §3.2). No Obsidian, so it can be
// tested (tests/pdf-quote.test.ts).
//
// A PDF has no paragraphs, only lines on a page: the browser gives a line break at the end of each
// line you see. Those breaks are joined, as Obsidian's own "Copy as quote" does:
//   - a space between two lines ("the river\nbank" → "the river bank"),
//   - nothing between two Chinese (or Japanese, Korean) letters ("中世\n纪" → "中世纪"),
//   - nothing after a hyphen at the end of a line ("well-\nknown" → "well-known"; the hyphen stays,
//     since we can't tell a split word from a word with a hyphen).
// Spaces around a line break go too.

// A Chinese, Japanese or Korean letter, or their punctuation (。，「」…).
const CJK = /[\u3000-\u303F\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/u;

export function joinPdfLines(text: string): string {
	return text
		.trim()
		.replace(/[ \t]*\r?\n\s*/g, (lineEnd: string, offset: number, whole: string) => {
			const before = whole.charAt(offset - 1);
			const after = whole.charAt(offset + lineEnd.length);
			if (before === "" || after === "") return "";
			if (CJK.test(before) && CJK.test(after)) return "";
			if (before === "-" || before === "‐") return "";
			return " ";
		});
}
