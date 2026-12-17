// Word forms (词形) on the Word card (step 11, spec §5.2, layout C).
//
// "saw" is a Word form of "see". ECDICT says so in two places:
//   1. the word-forms field (exchange), such as "0:see/1:p/i:sawing/s:saws":
//        0: the Base form (原形)                         → "see"
//        1: which kind of form this Word is (p = past tense) → "past tense"
//      The other parts are this Word's own forms ("sawing", "saws"); the card doesn't use them,
//      except to check a note (below).
//   2. a note (注释) among the meanings, such as "see的过去式" (see's past tense).
//
// This file reads both, decides which Base form the card shows, and lays out the card's
// meaning sections: the Base form's buttons first, then "saw's own meanings".
// It knows nothing about Obsidian or the screen, so it can be tested on its own
// (tests/word-forms.test.ts, "npm test").

import type { DictionaryEntry } from "./dictionary";
import { type CardMeanings, cardMeanings } from "./meanings.ts";
import type { MeaningShape } from "../language-records.ts";

// The kinds of Word form, in the order the card names them: "kept → keep (past tense, past participle)".
export const FORM_KINDS = [
	"past-tense", // 过去式: ran, saw, went
	"past-participle", // 过去分词: bitten, kept
	"ing-form", // 现在分词: running
	"s-form", // 第三人称单数: runs (he runs)
	"plural", // 复数: children, cats
	"comparative", // 比较级: better
	"superlative", // 最高级: best
] as const;
export type FormKind = (typeof FORM_KINDS)[number];

// The kinds in the "→" line's brackets (stage 3.5, spec §8): first the names in the interface
// language, then, after " · ", the names in the Meaning language, but only when they differ.
//   English interface, Chinese Meanings  → "past tense · 过去式"   (as before 3.5)
//   简体中文 interface, Chinese Meanings  → "过去式"               (the same twice: once is enough)
//   English interface, English Meanings  → "past tense"
// The whole lists are compared: "past tense, past participle · 过去式, 过去分词". No kinds → "".
export function formKindsText(
	kinds: readonly FormKind[],
	interfaceNames: Record<FormKind, string>,
	meaningNames: Record<FormKind, string>,
): string {
	const first = kinds.map((kind) => interfaceNames[kind]).join(", ");
	const second = kinds.map((kind) => meaningNames[kind]).join(", ");
	return second === first ? first : `${first} · ${second}`;
}

// What the "→" line says: "saw → see (past tense)".
export interface WordForm {
	base: string; // "see", a Word key (small letters), always in the Dictionary
	kinds: FormKind[]; // ["past-tense"]; can be empty when the Dictionary doesn't say ("are → be")
}

// ECDICT's letters after "1:" → the kinds. "1:pd" = past tense and past participle;
// "1:s3" = plural and -s form ("runs": a plural noun, and "he runs").
const EXCHANGE_KINDS: Record<string, FormKind> = {
	p: "past-tense",
	d: "past-participle",
	i: "ing-form",
	"3": "s-form",
	s: "plural",
	r: "comparative",
	t: "superlative",
};

// The Chinese names of the kinds, as the notes write them right after "的".
const NOTE_KINDS: [string, FormKind][] = [
	["过去分词", "past-participle"], // before 过去式: the two start alike
	["过去式", "past-tense"],
	["现在分词", "ing-form"],
	["第三人称", "s-form"], // "第三人称单数", "第三人称单数形式", "第三人称单数现在式"
	["复数", "plural"],
	["比较级", "comparative"],
	["最高级", "superlative"],
];

// A note: an English word, then "的", then (soon after, before any comma) a kind's Chinese name.
//   "run的过去式", "（cosmetic的复数）", "pl. man的复数", "(brutalise 的第三人称 -s形式)",
//   "be的现在时复数或第二人称单数"
// The English word may have a hyphen or an apostrophe ("ad-lib").
const NOTE = /([A-Za-z][A-Za-z'-]*)\s*的[^,，;；]*?(?:过去分词|过去式|现在分词|第三人称|复数|比较级|最高级)/;

// Read ECDICT's exchange field: the Base form (after "0:") and the kinds (after "1:").
//   "0:run/1:p/s:rans" → { base: "run", kinds: ["past-tense"] }
//   "p:ran/i:running"  → { base: null, kinds: [] }   (a Base form itself: no "0:")
export function readExchange(exchange: string): { base: string | null; kinds: FormKind[] } {
	let base: string | null = null;
	let letters = "";
	for (const part of exchange.split("/")) {
		const colon = part.indexOf(":");
		if (colon === -1) continue;
		const key = part.slice(0, colon);
		const value = part.slice(colon + 1).trim();
		if (key === "0" && value !== "") base = value.toLowerCase();
		else if (key === "1") letters = value;
	}
	return { base, kinds: sortKinds([...letters].flatMap((letter) => EXCHANGE_KINDS[letter] ?? [])) };
}

// Read a Word-form note among the meaning lines, the first one found.
//   ["bite的过去分词"]                   → { base: "bite", kinds: ["past-participle"] }
//   ["run的过去式和过去分词"]            → { base: "run", kinds: ["past-tense", "past-participle"] }
//   ["be的现在时复数或第二人称单数"]     → { base: "be", kinds: [] }  ("现在时" isn't a kind we name)
//   ["n. 猫"]                            → null
export function readNote(meaningLines: string[]): { base: string; kinds: FormKind[] } | null {
	for (const line of meaningLines) {
		const match = NOTE.exec(line);
		if (!match?.[1]) continue;
		// The kinds: read the note on from "的", one kind after another, joined by 和 / 或 / 、.
		//   "的过去式和过去分词" → past tense, past participle
		let rest = line.slice(line.indexOf("的", match.index) + 1).trim();
		const kinds: FormKind[] = [];
		for (;;) {
			const found = NOTE_KINDS.find(([chinese]) => rest.startsWith(chinese));
			if (!found) break;
			kinds.push(found[1]);
			rest = rest.slice(found[0].length).replace(/^[^和或、及]*?(?=[和或、及]|$)/, ""); // skip "单数形式" …
			if (!/^[和或、及]/.test(rest)) break;
			rest = rest.slice(1).trim();
		}
		return { base: match[1].toLowerCase(), kinds: sortKinds(kinds) };
	}
	return null;
}

// Find the Base form the card shows for a Word, or null if the Word isn't a Word form
// (then the card has no "→" line). "lookUp" asks the Dictionary.
//
// ECDICT's two places usually agree. When they don't (the build choice, spec §17):
//   - the exchange field names the Word itself ("bitten": 0:bitten), names nothing ("was"),
//     or names a Word that isn't in the Dictionary → the note's Base form is used;
//   - the two name different Words ("does": exchange says doe 母鹿, the note says do) → the note
//     wins only if the note's Base form lists this Word among its own forms (do: "3:does").
//     In the real Dictionary that fixes "aches → ach", "aped → ap", "atoned → aton"…, and keeps
//     the exchange field where the note is the wrong one ("asphyxiated", note: aspirant).
//   - if neither gives another Word that's in the Dictionary, there's no "→" line.
export function findWordForm(
	word: string,
	entry: DictionaryEntry,
	lookUp: (word: string) => DictionaryEntry | null,
): WordForm | null {
	const fromExchange = readExchange(entry.exchange);
	const fromNote = readNote(entry.meaningLines);
	const usable = (base: string | null | undefined): base is string => !!base && base !== word && lookUp(base) !== null;

	const exchangeOk = usable(fromExchange.base);
	const noteOk = usable(fromNote?.base);
	if (exchangeOk && noteOk && fromNote && fromNote.base !== fromExchange.base) {
		const noteEntry = lookUp(fromNote.base);
		if (noteEntry && listsForm(noteEntry.exchange, word)) return { base: fromNote.base, kinds: fromNote.kinds };
	}
	if (exchangeOk && fromExchange.base) return { base: fromExchange.base, kinds: fromExchange.kinds };
	if (noteOk && fromNote) return { base: fromNote.base, kinds: fromNote.kinds };
	return null;
}

// --- The layout of the meanings (layout C, spec §5.2) ---

// One set of meaning buttons on the card.
//   "base": the Base form's buttons (see's), right under the "→" line;
//   "own":  the Word's own buttons. For a Word form they come last, under "saw's own meanings".
export interface MeaningSection {
	key: "base" | "own"; // also keeps the fold state of each set apart ("+N", More, Show all)
	meanings: CardMeanings;
}

// Which sets of buttons the card shows, top to bottom.
//   A normal Word ("run"): its own buttons, exactly as in step 10 (notes included).
//   A Word form ("saw"): see's buttons, then saw's own buttons, if it has any. Both lose their
//   Word-form notes ("see的过去式"), because the "→" line says the same in English.
//   ("ran" has only a note, so its card shows run's buttons and no "own meanings" part.)
// Stage 11 step 4: "shape" is how the Dictionary writes its lines (no shape = ECDICT's).
export function meaningSections(
	own: DictionaryEntry,
	form: WordForm | null,
	lookUp: (word: string) => DictionaryEntry | null,
	shape?: MeaningShape,
): MeaningSection[] {
	const ownMeanings = cardMeanings(own.meaningLines, shape);
	const baseEntry = form ? lookUp(form.base) : null;
	if (!baseEntry) return [{ key: "own", meanings: ownMeanings }];

	const sections: MeaningSection[] = [{ key: "base", meanings: withoutNotes(cardMeanings(baseEntry.meaningLines, shape)) }];
	if (ownMeanings.lines.length > 0 || ownMeanings.more.length > 0) {
		sections.push({ key: "own", meanings: withoutNotes(ownMeanings) });
	}
	return sections;
}

// --- Helpers ---

// Does this exchange field list "word" as one of its forms? "p:ran/i:running/3:runs" lists "runs".
function listsForm(exchange: string, word: string): boolean {
	return exchange.split("/").some((part) => {
		const colon = part.indexOf(":");
		return colon !== -1 && part.slice(0, colon) !== "0" && part.slice(0, colon) !== "1" && part.slice(colon + 1).toLowerCase() === word;
	});
}

// The kinds in FORM_KINDS order, each once.
function sortKinds(kinds: FormKind[]): FormKind[] {
	return FORM_KINDS.filter((kind) => kinds.includes(kind));
}

function withoutNotes(meanings: CardMeanings): CardMeanings {
	return { ...meanings, notes: [] };
}
