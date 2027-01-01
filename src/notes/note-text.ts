// An Excerpt note's or a Book note's name and text (stage 4.8 spec §5). No Obsidian here, so it can
// be tested (tests/note-text.test.ts). note-file.ts makes the file with them.
//
// The note's text:
//
//   ---
//   ResourceName: Alice's Adventures in Wonderland
//   ResourceLink: "[[Alice.epub]]"
//   ResourcePlace: "Chapter III. A Caucus-Race and a Long Tale"   ← not in a Book note
//   HighlightColor: purple                                          ← not in a Book note (stage 4.9)
//   tags:                                                           ← the book's tags, copied when it's made
//   DateCreated: 2026-12-14T20:14
//   ---
//   > the quote, its line breaks kept                               ← not in a Book note
//   >
//   > [[Alice.epub#obr=…|Alice's Adventures in Wonderland, Chapter III…]]
//
//   Your thought, as you typed it.            ← the note's last line (⤢: the cursor goes at its end)

import type { HighlightColor } from "./highlight-colors.ts";

// The longest quote a note keeps (spec §3.1); a longer selection is cut, with a Notice.
export const QUOTE_MAX = 2000;

// The Shown name's part of a file name is cut here, so a long title still leaves a name a computer
// can save (most allow 255 letters). (Claude's detail)
const SHOWN_NAME_MAX = 100;

// What a new note holds. The two links are made by Obsidian (fileManager.generateMarkdownLink).
export interface NoteParts {
	shownName: string; // the book's Shown name (Book details; by default the card's title)
	bookLink: string; // the [[link]] to the whole book
	date: string; // "2026-12-14T20:14" (shelf.ts shelfTime)
	tags: readonly string[];
	thought: string; // what you typed (may be empty in an Excerpt note)
	// An Excerpt note's quote and color; null: a Book note (no ResourcePlace, no HighlightColor, no quote part).
	excerpt: { quote: string; place: string; placeLink: string; color: HighlightColor } | null;
}

// The whole note, as it's written in the .md file.
export function noteText(parts: NoteParts): string {
	const lines = [
		"---",
		`ResourceName: ${yamlText(parts.shownName)}`,
		`ResourceLink: ${JSON.stringify(parts.bookLink)}`,
	];
	if (parts.excerpt) lines.push(`ResourcePlace: ${JSON.stringify(parts.excerpt.place)}`, `HighlightColor: ${parts.excerpt.color}`);
	lines.push("tags:", ...parts.tags.map((tag) => `  - ${yamlText(tag)}`));
	lines.push(`DateCreated: ${parts.date}`, "---");
	if (parts.excerpt) {
		lines.push(...quoteLines(parts.excerpt.quote), ">", `> ${parts.excerpt.placeLink}`);
	}
	// An empty line after the quote, so what follows isn't part of it. The note ends with your thought
	// (no line after it), or with an empty line ready to type in: ⤢ puts the cursor at the very end.
	if (parts.excerpt) lines.push("");
	const thought = parts.thought.replace(/\s+$/, "");
	if (thought === "") return lines.join("\n") + "\n";
	lines.push(thought);
	return lines.join("\n");
}

// The quote as Markdown quote lines: "> " before each line, an empty line as ">".
function quoteLines(quote: string): string[] {
	return quote.split(/\r?\n/).map((line) => (line.trim() === "" ? ">" : `> ${line.replace(/\s+$/, "")}`));
}

// The selected words as the note's quote: spaces at the ends trimmed, at most QUOTE_MAX characters.
export function cutQuote(text: string): { quote: string; cut: boolean } {
	const quote = text.trim();
	const letters = Array.from(quote);
	if (letters.length <= QUOTE_MAX) return { quote, cut: false };
	return { quote: letters.slice(0, QUOTE_MAX).join("").trimEnd() + "…", cut: true };
}

// The quote for the floating box's one line (stage 4.9 step 2, the human's change: the words are marked
// in the book already): its last words apart, so the box can cut the line before them with "…" and
// show the beginning and the end. end "": a short quote, shown as it is.
const QUOTE_LINE_SHORT = 40; // letters
const QUOTE_END_WORDS = 3;
const QUOTE_END_MAX = 24; // letters; longer last words, or a language without spaces: see below
const QUOTE_END_LETTERS = 8;
export function quoteEnds(quote: string): { start: string; end: string } {
	const line = quote.replace(/\s+/g, " ").trim();
	const letters = Array.from(line);
	if (letters.length <= QUOTE_LINE_SHORT) return { start: line, end: "" };
	const words = line.split(" ").slice(-QUOTE_END_WORDS).join(" ");
	const length = Array.from(words).length;
	const cut = letters.length - (length <= QUOTE_END_MAX ? length : QUOTE_END_LETTERS);
	return { start: letters.slice(0, cut).join(""), end: letters.slice(cut).join("") };
}

// The note's file name without ".md": "<Shown name> – <date and time>", "Alice – 2026-12-14 23.09"
// (the human's change in build step 2: the words are in the note already; a file name can't have
// ":", so the time has a dot). "created": the note's DateCreated, "2026-12-14T23:09". "fallback":
// for a Shown name with nothing left that a file name can have.
export function noteName(shownName: string, created: string, fallback: string): string {
	const name = shortened(fileNameText(shownName), SHOWN_NAME_MAX) || fallback;
	return `${name} – ${created.replace("T", " ").replace(/:/g, ".")}`;
}

// At most "max" characters, cut at the last space before that if there is one.
function shortened(text: string, max: number): string {
	const letters = Array.from(text);
	if (letters.length <= max) return text;
	const cut = letters.slice(0, max + 1).join("");
	const space = cut.lastIndexOf(" ");
	return (space > 0 ? cut.slice(0, space) : letters.slice(0, max).join("")).trim();
}

// Text that can be part of a file name: the characters a file name can't have, or that break a
// [[link]], dropped (\ / : * ? " < > | # ^ [ ]); line breaks and runs of spaces → one space; no
// dot at the start (a hidden file) or the end (Windows drops it).
function fileNameText(text: string): string {
	return text
		.replace(/[\\/:*?"<>|#^[\]]/g, "")
		// eslint-disable-next-line no-control-regex -- control characters can't be in a file name
		.replace(/[\u0000-\u001f\s]+/g, " ")
		.trim()
		.replace(/^\.+/, "")
		.replace(/[. ]+$/, "");
}

// A free file name: "name", else "name (2)", "name (3)"… "taken" holds the names in the folder,
// small letters (Windows and macOS see "A.md" and "a.md" as the same file).
export function freeName(name: string, taken: ReadonlySet<string>): string {
	if (!taken.has(`${name}.md`.toLowerCase())) return name;
	for (let number = 2; ; number++) {
		const next = `${name} (${number})`;
		if (!taken.has(`${next}.md`.toLowerCase())) return next;
	}
}

// A link's alias (the words it shows): "<Shown name>, <place>". The characters that break a
// [[link|alias]] ([ ] |) are dropped, and line breaks become spaces.
export function linkAlias(shownName: string, place: string): string {
	const clean = (text: string) => text.replace(/[[\]|]/g, "").replace(/\s+/g, " ").trim();
	const name = clean(shownName);
	const where = clean(place);
	return where === "" ? name : `${name}, ${where}`;
}

// A property's value: as it is when YAML reads it as the same text, else in "quotes".
function yamlText(text: string): string {
	const plain =
		/^[\p{L}\p{N}_(][^\n]*$/u.test(text) &&
		!/[:#]\s|:$|\s#|\s$|[{}[\],&*!|>%@`]/.test(text) &&
		!/^(true|false|yes|no|on|off|null|~|[-+]?[\d._]+(e[-+]?\d+)?)$/i.test(text);
	return plain ? text : JSON.stringify(text);
}
