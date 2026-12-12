// A book section's page → the text blocks the Reader shows (stage 3, spec §4).
//
// An EPUB's chapter is a web page (HTML). The Reader never puts anything from that page into
// Obsidian's page (spec §19, "strings only"): foliate.ts walks the page and hands out small pieces
// (片段) made only of strings: "a block starts here", "some text", "a line break", "a Contents line
// points here". This file turns those pieces into text blocks, by the rules of spec §4.1, the same
// rules as a .md note wherever they fit:
// - every block element (<p>, <div>, <td> …) gives a paragraph, <h1>–<h6> a heading, <li> a list item;
// - the element a Contents line points to is a heading too (Alice's <p class="Heading-1">);
// - <br> is a line break inside the paragraph; any other whitespace is one space;
// - a footnote mark (a link or a <sup> whose whole text is "1", "23", "*", "†" …) is dropped.
//
// It knows nothing about pages or Obsidian (a pure function, 纯函数), so the tests check it in
// plain Node (tests/book-blocks.test.ts), with no web page at all.

import { LINE_BREAK_MARK, type TextBlock, keepLineBreaks } from "../books/text-blocks.ts";

// One small piece of a section's page, in page order.
export type BookPiece =
	// A new block starts: the nearest block element around the next text changed. "tag": its tag
	// name ("p", "h2", "li"); "target": a Contents line points at this very element (its id).
	| { kind: "block"; tag: string; target: boolean }
	// Some text. "wrapper": the whole text of the link (<a>) or <sup> it's inside, or null when it
	// isn't inside one. A wrapper that is only a footnote mark ("1", "*") drops the text.
	| { kind: "text"; text: string; wrapper: string | null }
	// A <br>.
	| { kind: "break" }
	// An element a Contents line points to ("#chap03"): a Chapter starts at the next block.
	| { kind: "mark"; id: string };

// A text block of a book, and the Contents places (ids) that start at it.
export interface BookBlock extends TextBlock {
	marks: string[];
}

// A footnote mark (spec §4.1): up to 3 characters, only digits or only note signs; spaces around
// don't count. "1", "23", "*", "†", "‡‡" are; "th", "1990", "Chapter 1" aren't.
export function isNoteMark(text: string): boolean {
	const mark = text.trim();
	return Array.from(mark).length <= 3 && /^(\d+|[*†‡§]+)$/u.test(mark);
}

// The pieces of one section → its text blocks. "line" in each block is its number in the section.
export function blocksFromPieces(pieces: BookPiece[]): BookBlock[] {
	const blocks: BookBlock[] = [];
	// The block being collected: its kind, its text so far, and the marks that start at it.
	let current: { kind: TextBlock["kind"]; level: number; text: string; marks: string[] | null } | null = null;
	// Marks seen, waiting for the next text: a Chapter starts where its next words are.
	let waiting: string[] = [];

	const finish = () => {
		if (current?.marks) {
			// "\s" isn't the line-break stand-in, so this squashes only real whitespace.
			const text = keepLineBreaks(current.text.replace(/\s+/g, " ")).trim();
			if (text !== "") {
				blocks.push({ kind: current.kind, level: current.level, text, line: blocks.length, marks: current.marks });
			} else {
				waiting = [...current.marks, ...waiting]; // nothing to show: the marks go on to the next block
			}
		}
		current = null;
	};

	for (const piece of pieces) {
		if (piece.kind === "block") {
			finish();
			current = { ...kindOf(piece.tag, piece.target), text: "", marks: null };
		} else if (piece.kind === "mark") {
			waiting.push(piece.id);
		} else if (piece.kind === "break") {
			if (current) current.text += LINE_BREAK_MARK;
		} else {
			if (piece.wrapper !== null && isNoteMark(piece.wrapper)) continue;
			current ??= { kind: "paragraph", level: 0, text: "", marks: null };
			// The block's first real words: the marks waiting so far start here.
			if (current.marks === null && piece.text.trim() !== "") {
				current.marks = waiting;
				waiting = [];
			}
			current.text += piece.text;
		}
	}
	finish();
	// Marks after the last words point at the section's end: they start nothing in this section.
	return blocks;
}

// A tag → the block's kind (spec §4.1). The element a Contents line points to is a heading (level 1).
function kindOf(tag: string, target: boolean): { kind: TextBlock["kind"]; level: number } {
	const heading = /^h([1-6])$/.exec(tag.toLowerCase());
	if (heading) return { kind: "heading", level: Number(heading[1]) };
	if (target) return { kind: "heading", level: 1 };
	if (tag.toLowerCase() === "li") return { kind: "list-item", level: 0 };
	return { kind: "paragraph", level: 0 };
}
