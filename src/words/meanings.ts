// The meaning buttons (释义按钮) on the Word card (step 10, spec §5.1, §5.3).
//
// ECDICT gives each Word a few meaning lines, such as
//   "vt. 使跑, 参赛, 追究, 驾驶, 开动, 管理, 经营, 使流出, 运行"
// This file cuts each line into pieces (one button per Chinese word), and decides which
// buttons show when a line is folded (折叠). It knows nothing about Obsidian or the screen,
// so it can be tested on its own (tests/meanings.test.ts, "npm test").
//
// Cutting a text into pieces means working with strings (字符串): a string is a piece of
// text inside the code, such as "vt. 经营". The code looks for marks in it (commas, dots,
// brackets) and cuts it there.
//
// Stage 11 step 4 (spec §6): each Dictionary pair has its own way of writing (its record's
// meaningShape). The German Dictionary (Wiktionary) has English meanings, one per " | ".

import type { MeaningShape } from "../language-records.ts";

const ECDICT_SHAPE: MeaningShape = { kind: "ecdict" };

// One line of buttons on the card: "vt." and its Chinese words.
export interface MeaningLine {
	label: string; // "vt.", "adj.", "[计]", or "" when ECDICT gives the line no label ("阁下, 先生")
	pieces: string[]; // ["使跑", "参赛", "追究", …], one button each, in ECDICT's order
	// Stage 11 step 4 (spec §6): a German noun's article, "das" or "der/die", shown in grey after the
	// label. Not saved with a Meaning ("n. house"). Only Wiktionary lines have one.
	article?: string;
}

// Everything the card shows from a Word's meaning lines.
export interface CardMeanings {
	lines: MeaningLine[]; // the normal lines: n., vi., vt., adj. …
	more: MeaningLine[]; // the special-subject lines ([医], [计], [网络] …), folded under "More"
	notes: string[]; // Word-form notes such as "run的过去式和过去分词": grey text, not buttons
}

// Each folded line shows its first 3 buttons (spec §5.1).
export const FOLDED_COUNT = 3;

// The marks that part one Chinese word from the next: , ， ; ；
const SEPARATORS = new Set([",", "，", ";", "；"]);
// Brackets: a comma inside them doesn't cut ("精制法(加氢饱和芳烃组分, 改善喷气燃料质量)").
const OPENING = new Set(["(", "（", "[", "【"]);
const CLOSING = new Set([")", "）", "]", "】"]);

// A part-of-speech label (词性) at the start of a line: "n. ", "vt.", "a. & n.", "vt., vi.".
// Small letters, then a dot, then a space, a Chinese character, "&", "," or "/" (so "a.m." isn't one).
const LABEL = /^([a-z]{1,6}\.(?:\s*[&,/]\s*[a-z]{1,6}\.)*)(?=[\s&,/]|[^\p{ASCII}]|$)\s*/u;
// A special-subject mark at the start of a line: "[医]", "[计]", "[网络]".
const SUBJECT = /^\[[^\]]+\]\s*/;
// ECDICT's short labels, shown the way the card writes them (spec §5.1). vi. and vt. stay apart.
const LABEL_NAMES: Record<string, string> = { "a.": "adj.", "ad.": "adv." };

// A note about a Word form (词形), such as "run的过去式", "（cosmetic的复数）" or
// "(brutalise 的第三人称 -s形式)". These are information, not meanings you'd save.
const FORM_NOTE = /的.*(过去式|过去分词|现在分词|复数|第三人称|比较级|最高级)/;
// The same kind of note inside brackets, inside a piece: "化妆品（cosmetic的复数）" → "化妆品".
// "(= do not)不要" → "不要": a bracket that starts with "=" only says what the short form stands for.
const BRACKET_NOTE = /[(（]\s*(?:=[^()（）]*|[^()（）]*的[^()（）]*(?:过去式|过去分词|现在分词|复数|第三人称|比较级|最高级)[^()（）]*)[)）]/g;

// Cut a Word's meaning lines into the card's lines of buttons.
// Lines with the same label are put together ("a." and "adj." both become "adj."),
// and a word that comes twice in one line gets one button.
// Stage 11 step 4: "shape" says how the Dictionary writes its lines (its record's meaningShape);
// no shape = ECDICT's, as before.
export function cardMeanings(meaningLines: string[], shape: MeaningShape = ECDICT_SHAPE): CardMeanings {
	if (shape.kind === "wiktionary") return wiktionaryMeanings(meaningLines, shape.articles);
	const result: CardMeanings = { lines: [], more: [], notes: [] };
	for (const rawLine of meaningLines) {
		const line = rawLine.trim();
		if (line === "") continue;

		// A whole line that is only a Word-form note: "run的过去式和过去分词", "(been 的复数) be的过去分词".
		const withoutNotes = line.replace(BRACKET_NOTE, "").trim();
		if (withoutNotes !== "" && !LABEL.test(withoutNotes) && !SUBJECT.test(withoutNotes) && FORM_NOTE.test(withoutNotes)) {
			result.notes.push(withoutNotes);
			continue;
		}

		const { label, special, rest } = readLabel(withoutNotes);
		const pieces: string[] = [];
		for (const piece of splitPieces(rest)) {
			if (FORM_NOTE.test(piece)) result.notes.push(piece);
			else pieces.push(piece);
		}
		if (pieces.length > 0) addLine(special ? result.more : result.lines, label, pieces);
	}
	return result;
}

// Stage 11 step 4 (spec §6): a Wiktionary Dictionary's lines (scripts/wiktionary-trim.ts), such as
//   "n. das | house, building | home"   → label "n.", article "das", ["house, building", "home"]
//   "n. der/das | …"                    → article "der/das" (two genders)
//   "n. | abbreviation of Neubau"       → a noun with no gender: no article
//   "v. | to eat | to eat; to dine"     → label "v.", ["to eat", "to eat; to dine"]
// One button per meaning, cut only at " | ": commas and ";" stay inside a meaning. Lines are put
// together only when the label AND the article are the same, so "See" keeps "n. der | lake" and
// "n. die | sea, ocean" apart. No special subjects, no notes.
function wiktionaryMeanings(meaningLines: string[], articles: readonly string[]): CardMeanings {
	const result: CardMeanings = { lines: [], more: [], notes: [] };
	for (const rawLine of meaningLines) {
		const [first = "", ...rest] = rawLine.split(" | ").map((piece) => piece.trim());
		let label = first;
		let article: string | undefined;
		// "n. das": the trim script writes the article right after "n.", in the same piece.
		const space = first.indexOf(" ");
		if (space !== -1) {
			label = first.slice(0, space);
			const maybe = first.slice(space + 1).trim();
			if (label === "n." && isArticle(maybe, articles)) article = maybe;
			else rest.unshift(maybe); // never written so; kept as a meaning, so nothing is lost
		}
		const pieces = rest.filter((piece) => piece !== "");
		if (pieces.length === 0) continue;
		let line = result.lines.find((existing) => existing.label === label && existing.article === article);
		if (!line) {
			line = article === undefined ? { label, pieces: [] } : { label, pieces: [], article };
			result.lines.push(line);
		}
		for (const piece of pieces) {
			if (!line.pieces.includes(piece)) line.pieces.push(piece);
		}
	}
	return result;
}

// "das", or a "/" list of articles: "der/das".
function isArticle(text: string, articles: readonly string[]): boolean {
	return text !== "" && text.split("/").every((part) => articles.includes(part));
}

// The text a Meaning is saved as: the label + the Chinese word, "vt. 经营" (spec §5.3).
// A line with no label saves the word alone: "先生".
export function meaningText(label: string, piece: string): string {
	return label === "" ? piece : `${label} ${piece}`;
}

// A saved Meaning, taken apart again (release 1.15.0, for the quick review's wrong answers):
//   "vt. 经营"           → label "vt.", pieces ["经营"]
//   "n. house, building" → label "n.",  pieces ["house", "building"]
//   "先生"               → label "",    pieces ["先生"]
export function meaningParts(saved: string): { label: string; pieces: string[] } {
	const { label, rest } = readLabel(saved.trim());
	return { label, pieces: splitPieces(rest) };
}

// Every Meaning the Dictionary offers for this Word, as saved texts ("n. 跑", "vt. 经营" …).
// The card uses it to tell your typed Meanings (not in this list) from picked buttons.
export function dictionaryMeaningTexts(meanings: CardMeanings): Set<string> {
	const texts = new Set<string>();
	for (const line of [...meanings.lines, ...meanings.more]) {
		for (const piece of line.pieces) texts.add(meaningText(line.label, piece));
	}
	return texts;
}

// Which buttons of a line show (spec §5.1):
// - an open line shows them all;
// - a folded line shows its first 3, and any Meaning you picked (✓), even after the first 3.
// "hiddenCount" is the number on the "+N" button (0 = no "+N").
export function foldLine(
	line: MeaningLine,
	isPicked: (piece: string) => boolean,
	open: boolean,
): { shown: string[]; hiddenCount: number } {
	if (open) return { shown: [...line.pieces], hiddenCount: 0 };
	const shown = line.pieces.filter((piece, index) => index < FOLDED_COUNT || isPicked(piece));
	return { shown, hiddenCount: line.pieces.length - shown.length };
}

// Can this line fold at all? Only when it has more than 3 buttons.
export function canFold(line: MeaningLine): boolean {
	return line.pieces.length > FOLDED_COUNT;
}

// The one "Show all" / "Show less" switch for the whole card (spec §5.1).
// "lineKeys" are the lines on the card now that can fold; "openKeys" the ones that are open.
// - "none": no line has more than 3 buttons, so there's no switch;
// - "show-all": at least one line is folded; clicking opens every line;
// - "show-less": every line is open; clicking folds them all again.
export function switchState(lineKeys: string[], openKeys: ReadonlySet<string>): "none" | "show-all" | "show-less" {
	if (lineKeys.length === 0) return "none";
	return lineKeys.every((key) => openKeys.has(key)) ? "show-less" : "show-all";
}

// --- Helpers ---

// Read the label at the start of a line, and say if it's a special subject.
//   "vt. 使跑, 参赛"         → label "vt.",        rest "使跑, 参赛"
//   "a. 熔化的"              → label "adj."
//   "vt., vi. 经营"          → label "vt. & vi."
//   "[计] 运行"              → label "[计]",       special
//   "art. [计] 累加器"       → label "art. [计]",  special
//   "阁下, 先生"             → label "",           rest "阁下, 先生"
function readLabel(line: string): { label: string; special: boolean; rest: string } {
	let rest = line;
	let label = "";
	const pos = LABEL.exec(rest);
	if (pos?.[1]) {
		label = pos[1]
			.split(/\s*[&,/]\s*/)
			.map((part) => LABEL_NAMES[part] ?? part)
			.join(" & ");
		rest = rest.slice(pos[0].length);
	}
	const subject = SUBJECT.exec(rest);
	if (subject) {
		const mark = subject[0].trim();
		label = label === "" ? mark : `${label} ${mark}`;
		rest = rest.slice(subject[0].length);
		return { label, special: true, rest };
	}
	return { label, special: false, rest };
}

// Cut the words of a line at its commas and semicolons, but not inside brackets.
// Spaces around each word are taken away, and empty pieces are left out.
function splitPieces(text: string): string[] {
	const pieces: string[] = [];
	let depth = 0; // how many brackets are open here
	let current = "";
	for (const char of text) {
		if (OPENING.has(char)) depth++;
		else if (CLOSING.has(char) && depth > 0) depth--;
		if (depth === 0 && SEPARATORS.has(char)) {
			pieces.push(current);
			current = "";
		} else {
			current += char;
		}
	}
	pieces.push(current);
	return pieces.map((piece) => piece.trim()).filter((piece) => piece !== "");
}

// Add a line's pieces to the card: to the line with the same label if there is one already.
function addLine(lines: MeaningLine[], label: string, pieces: string[]): void {
	let line = lines.find((existing) => existing.label === label);
	if (!line) {
		line = { label, pieces: [] };
		lines.push(line);
	}
	for (const piece of pieces) {
		if (!line.pieces.includes(piece)) line.pieces.push(piece);
	}
}
