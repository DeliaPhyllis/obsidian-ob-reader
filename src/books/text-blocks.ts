// Text blocks: turn a file's text into the pieces the Reader shows.
//
// The Reader never reads a .md file directly. It reads "text blocks + where
// they came from" (spec §1). In v1 a text block is a paragraph, a heading or a
// list item from a file. In stage 2 it will be a speech bubble on a comic page.
//
// This file only works with text: it doesn't know about Obsidian or the screen.
// That makes it easy to test (自动测试) in step 3.

// The three kinds of text block (spec §2).
export type TextBlockKind = "paragraph" | "heading" | "list-item";

// One text block. An "interface" (接口) describes what an object holds.
export interface TextBlock {
	kind: TextBlockKind;
	level: number; // for headings: 1 for "#", 2 for "##" and so on. 0 for the rest.
	// The words, with the Markdown marks taken out. In a .md file, a block can hold
	// line breaks ("\n"): the Reader shows them, the tokenizer sees them as plain text.
	text: string;
	line: number; // where it came from: its first line in the file (0 = the first line)
}

// The main function (函数): file text in, text blocks out.
// "extension" is "md" or "txt".
export function readTextBlocks(content: string, extension: string): TextBlock[] {
	// Windows ends lines with "\r\n", Mac and Linux with "\n". Make them all "\n",
	// take away the invisible mark some editors put at the start (BOM),
	// then cut the text into lines.
	const withoutBom = content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
	const lines = withoutBom.replace(/\r\n?/g, "\n").split("\n");
	return extension === "txt" ? readPlainText(lines) : readMarkdown(lines);
}

// A .txt file is all paragraphs. A blank line starts a new paragraph.
function readPlainText(lines: string[]): TextBlock[] {
	const blocks: TextBlock[] = [];
	let collected: string[] = [];
	let start = 0;
	lines.forEach((line, index) => {
		if (line.trim() === "") {
			addParagraph();
		} else {
			if (collected.length === 0) start = index;
			collected.push(line.trim());
		}
	});
	addParagraph();
	return blocks;

	function addParagraph() {
		const text = collected.join(" ").replace(/\s+/g, " ").trim();
		if (text !== "") blocks.push({ kind: "paragraph", level: 0, text, line: start });
		collected = [];
	}
}

// A block while its lines are still being collected.
interface CollectedBlock {
	kind: TextBlockKind;
	level: number;
	lines: string[];
	start: number;
}

// A .md file: paragraphs, headings and list items. Some parts are skipped.
function readMarkdown(lines: string[]): TextBlock[] {
	const blocks: TextBlock[] = [];

	// The block we are collecting lines for. A paragraph can be written on
	// several lines; they belong together until a blank line.
	// ("as" tells TypeScript the full type, because the helpers below change it.)
	let current = null as CollectedBlock | null;

	// Inside a code block or a comment, we skip lines until this pattern matches.
	let skipUntil: RegExp | null = null;

	let i = 0;

	// 1. Skip the properties block (属性) at the very top: "---" ... "---".
	if (lines[0]?.trim() === "---") {
		for (let j = 1; j < lines.length; j++) {
			const end = lines[j]?.trim();
			if (end === "---" || end === "...") {
				i = j + 1;
				break;
			}
		}
	}

	for (; i < lines.length; i++) {
		let text = (lines[i] ?? "").trim();

		// 2. Inside something we skip? Look for its end.
		if (skipUntil) {
			if (skipUntil.test(text)) skipUntil = null;
			continue;
		}

		// 3. A quote ("> ...") or a callout ("> [!note] Title"): take the marks away,
		//    then read the rest like a normal line.
		const isQuote = text.startsWith(">");
		while (text.startsWith(">")) text = text.slice(1).trim();
		if (isQuote) text = text.replace(/^\[!\w+\][+-]?\s*/, "");

		// 4. A blank line ends the block we're collecting.
		if (text === "") {
			finish();
			continue;
		}

		// 5. Skipped blocks: code (``` or ~~~), math ($$), comments (%% and <!-- -->).
		const fence = /^(`{3,}|~{3,})/.exec(text);
		if (fence) {
			const mark = fence[1] ?? "```";
			finish();
			skipUntil = new RegExp("^\\" + mark.charAt(0) + "{" + mark.length + ",}\\s*$");
			continue;
		}
		if (startsBlock(text, "$$", /\$\$\s*$/) || startsBlock(text, "%%", /%%/) || startsBlock(text, "<!--", /-->/)) {
			continue;
		}

		// 6. Skipped lines: tables ("| a | b |") and HTML ("<div>").
		if (text.startsWith("|") || /^<[a-zA-Z/]/.test(text)) {
			finish();
			continue;
		}

		// 7. A line of "===" or "---" under a paragraph turns it into a heading.
		//    On its own, "---", "***" or "___" is a line across the page: skipped.
		if (/^=+$/.test(text) && current?.kind === "paragraph") {
			current.kind = "heading";
			current.level = 1;
			finish();
			continue;
		}
		if (/^-+$/.test(text) && current?.kind === "paragraph") {
			current.kind = "heading";
			current.level = 2;
			finish();
			continue;
		}
		if (/^([-*_])(\s*\1){2,}$/.test(text)) {
			finish();
			continue;
		}

		// 8. A heading: "# Title" to "###### Title". ("#tag", with no space, is not a heading.)
		const heading = /^(#{1,6})\s+(.*)$/.exec(text);
		if (heading) {
			finish();
			const title = (heading[2] ?? "").replace(/\s+#+\s*$/, "");
			start("heading", (heading[1] ?? "#").length, title, i);
			finish();
			continue;
		}

		// 9. A list item: "- ", "* ", "+ ", "1. " or "1) ". Tasks ("- [ ] ") lose their box.
		const listItem = /^(?:[-*+]|\d+[.)])\s+(.*)$/.exec(text);
		if (listItem) {
			finish();
			start("list-item", 0, (listItem[1] ?? "").replace(/^\[.\]\s+/, ""), i);
			continue;
		}

		// 10. Any other line belongs to the block we're collecting, or starts a paragraph.
		if (current) current.lines.push(text);
		else start("paragraph", 0, text, i);
	}
	finish();
	return blocks;

	// --- small helpers used above ---

	function start(kind: TextBlockKind, level: number, firstLine: string, lineNumber: number) {
		current = { kind, level, lines: [firstLine], start: lineNumber };
	}

	// Close the block we're collecting and add it to the list (if any words are left).
	// A single line break inside a paragraph stays: it's still one block, but the Reader
	// shows the break, like Obsidian's own reading view (decided in build step 9).
	// (.txt files don't do this; see readPlainText.)
	function finish() {
		if (current) {
			const text = keepLineBreaks(cleanInline(current.lines.join(LINE_BREAK_MARK)));
			if (text !== "") blocks.push({ kind: current.kind, level: current.level, text, line: current.start });
		}
		current = null;
	}

	// Does this line open a block we skip (like "$$" or "%%")?
	// If it's closed on the same line ("%% note %%"), only this line is skipped.
	function startsBlock(text: string, open: string, close: RegExp): boolean {
		if (!text.startsWith(open)) return false;
		finish();
		if (!close.test(text.slice(open.length))) skipUntil = close;
		return true;
	}
}

// While the Markdown marks are taken out, a line break inside a paragraph is kept as
// an invisible stand-in character (U+E000, which no Text uses). It isn't "white space",
// so cleanInline doesn't squash it into a space, and "**bold**" over two lines still
// loses its marks. Afterwards keepLineBreaks turns it into a real line break ("\n").
export const LINE_BREAK_MARK = "\uE000";

// The stand-ins become line breaks. Several in a row, with any spaces around them (a line
// can end up empty, such as a line with only an image), become one line break.
// At the very start or end of the block, they go.
export function keepLineBreaks(text: string): string {
	return text.replace(/\s*\uE000[\s\uE000]*/g, "\n").replace(/^\n|\n$/g, "");
}

// Take the Markdown marks out of one block's text, and keep the words inside.
// Each line below is one rule. The odd-looking patterns are regular expressions
// (正则表达式): a small language for finding patterns in text.
function cleanInline(text: string): string {
	return (
		text
			.replace(/%%.*?%%/g, "") // Obsidian comments: %%note%%
			.replace(/<!--.*?-->/g, "") // HTML comments: <!-- note -->
			.replace(/!\[\[[^\]]*\]\]/g, "") // embedded notes and images: ![[picture.png]]
			.replace(/!\[[^\]]*\]\([^)]*\)/g, "") // images: ![a picture](https://…)
			.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, "$2") // [[Note|shown text]] → shown text
			.replace(/\[\[([^\]]*)\]\]/g, (_all, target: string) => {
				// [[Note name]] → Note name, [[Note#Part]] → Note, [[#Part]] → Part
				const parts = target.split("#");
				return (parts[0] ?? "").trim() || (parts[1] ?? "").replace(/^\^/, "").trim();
			})
			.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // [a link](https://…) → a link
			.replace(/\[\^[^\]]*\]/g, "") // footnote marks: [^1]
			.replace(/<[a-zA-Z/][^>]*>/g, "") // HTML tags: <br>, <b>…</b>
			.replace(/`([^`]*)`/g, "$1") // `code` → code
			.replace(/(\*\*|__)(.+?)\1/g, "$2") // **bold**, __bold__
			.replace(/(~~|==)(.+?)\1/g, "$2") // ~~crossed out~~, ==highlighted==
			.replace(/\*(\S(?:.*?\S)?)\*/g, "$1") // *italic*
			.replace(/(^|\W)_(\S(?:.*?\S)?)_(?=\W|$)/g, "$1$2") // _italic_ (but not snake_case)
			.replace(/\s\^[\w-]+$/, "") // a block id at the end: ^abc123
			.replace(/\\([\\`*_{}[\]()#+\-.!~=|<>])/g, "$1") // "\*" → "*"
			// Many spaces become one, and spaces at the ends go.
			.replace(/\s+/g, " ")
			.trim()
	);
}
