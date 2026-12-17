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
//
// Stage 11 step 5: the German Dictionary (Wiktionary) writes its exchange field in ECDICT's shape
// ("ging": 0:gehen/1:p), with five more kinds and a "w:" part (below), and has no Chinese notes.
//
// Stage 11.1 step 3 (Danish, spec §6): two more kinds (definite form, passive), and a Word form
// can have more than one Base form: "læste" is the past tense of læse (to read) and the plural of
// læst (a shoe last). The card shows a "→" line for each, with its buttons under it.

import type { DictionaryEntry } from "./dictionary";
import { type CardMeanings, cardMeanings } from "./meanings.ts";
import type { MeaningShape } from "../language-records.ts";

// The kinds of Word form, in the order the card names them: "kept → keep (past tense, past participle)".
// Stage 11 step 5 (spec §7): German's five new kinds join the list, in the order of spec §7's
// table (verbs, then nouns, then adjectives): "Häusern → Haus (plural, case form)".
export const FORM_KINDS = [
	"past-tense", // 过去式: ran, saw, went; German ging
	"past-participle", // 过去分词: bitten, kept; German gegangen
	"present-tense", // 现在时: German gehst, geht (English has none: "runs" is the -s form)
	"subjunctive", // 虚拟式: German ginge, gehe
	"imperative", // 命令式: German geh; Danish spis
	"passive", // 被动式: Danish spises (stage 11.1)
	"ing-form", // 现在分词: running (English only)
	"s-form", // 第三人称单数: runs (he runs) (English only)
	"plural", // 复数: children, cats; German Häuser; Danish huse
	"definite-form", // 定指形式: Danish huset (the house), bilen (the car) (stage 11.1)
	"case-form", // 变格形式: German Hauses (a noun's ending for its case)
	"inflected-form", // 词尾变化: German schönen (an adjective's ending)
	"comparative", // 比较级: better; German schöner
	"superlative", // 最高级: best; German schönsten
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
	meaningNames: Record<FormKind, string> | null, // null: a Meaning language with no names (stage 11 step 6)
): string {
	const first = kinds.map((kind) => interfaceNames[kind]).join(", ");
	if (meaningNames === null) return first;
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
// Stage 11 step 5: the German file (scripts/wiktionary-trim.ts, FORM_LETTERS) uses the same
// letters for the same kinds, and five new ones: "1:nm" = present tense and imperative ("geht").
// ECDICT never writes n, k, m, c or f, so English reads exactly as before.
// Stage 11.1: the Danish file adds v (passive) and b (definite form, Danish "bestemt form").
const EXCHANGE_KINDS: Record<string, FormKind> = {
	p: "past-tense",
	d: "past-participle",
	n: "present-tense",
	k: "subjunctive",
	m: "imperative",
	v: "passive",
	i: "ing-form",
	"3": "s-form",
	s: "plural",
	b: "definite-form",
	c: "case-form",
	f: "inflected-form",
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
//   "0:run/1:p/s:rans" → { base: "run", kinds: ["past-tense"], written: null }
//   "p:ran/i:running"  → { base: null, kinds: [], written: null }   (a Base form itself: no "0:")
// Stage 11 step 5: the German file can add "w:" (written), the one spelling that is the Word form:
//   "0:hausen/1:nm/w:haus" → { base: "hausen", kinds: ["present-tense", "imperative"], written: "haus" }
//   ("haus" is a form of the verb hausen; "Haus", the noun, is not). ECDICT never writes "w:".
// Stage 11.1: only the first Base form; the others ("+:" parts) are readMoreBaseForms's.
export function readExchange(exchange: string): { base: string | null; kinds: FormKind[]; written: string | null } {
	let base: string | null = null;
	let letters = "";
	let written: string | null = null;
	for (const part of exchange.split("/")) {
		const colon = part.indexOf(":");
		if (colon === -1) continue;
		const key = part.slice(0, colon);
		const value = part.slice(colon + 1).trim();
		if (key === "0" && value !== "") base = value.toLowerCase();
		else if (key === "1") letters = value;
		else if (key === "w" && value !== "") written = value;
	}
	return { base, kinds: sortKinds([...letters].flatMap((letter) => EXCHANGE_KINDS[letter] ?? [])), written };
}

// One more Base form, from a "+:" part (stage 11.1).
export interface MoreBaseForm {
	base: string;
	kinds: FormKind[];
	written: string | null;
}

// Stage 11.1 step 3: the Base forms after the first. The trim script (scripts/wiktionary-trim.ts)
// writes each in its own part, "+:<Base form>:<letters>:<written>", the empty end left out:
//   "0:læse/1:pd/+:læst:s"                  → [{ base: "læst", kinds: ["plural"], written: null }]
//   "0:lieb/1:f/w:liebe/+:lieben:nkm:liebe" → [{ base: "lieben", kinds: [present tense, subjunctive,
//                                               imperative], written: "liebe" }]
//   "+:hausen::haus"                        → [{ base: "hausen", kinds: [], written: "haus" }]
// A Base form never has "/" or ":" in it (the trim script leaves those out). ECDICT has no "+:".
export function readMoreBaseForms(exchange: string): MoreBaseForm[] {
	const more: MoreBaseForm[] = [];
	for (const part of exchange.split("/")) {
		if (!part.startsWith("+:")) continue;
		const [base = "", letters = "", written = ""] = part.slice(2).split(":");
		if (base.trim() === "") continue;
		more.push({
			base: base.trim().toLowerCase(),
			kinds: sortKinds([...letters].flatMap((letter) => EXCHANGE_KINDS[letter] ?? [])),
			written: written === "" ? null : written,
		});
	}
	return more;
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

// Find the Base forms the card shows for a Word, each with its "→" line; an empty list if the
// Word isn't a Word form (then the card has no "→" line). "lookUp" asks the Dictionary.
// Almost every Word has one at most, and every English Word (ECDICT has no "+:" parts).
//
// Stage 11.1 step 3 (spec §6.3): the first Base form as below, then every "+:" one in the file's
// order (the trim script already put the most likely first for Danish). Each is checked on its
// own: it must be in the Dictionary and not the Word itself, its own "w:" must match the spelling,
// and the article rule hides it. A Base form already in the list isn't shown twice.
//   "læste" → [læse (past tense, past participle), læst (plural)]
//   "liebe" (German, written small) → [lieb (inflected form), lieben (present tense, …)]
//
// ECDICT's two places usually agree. When they don't (the build choice, spec §17):
//   - the exchange field names the Word itself ("bitten": 0:bitten), names nothing ("was"),
//     or names a Word that isn't in the Dictionary → the note's Base form is used;
//   - the two name different Words ("does": exchange says doe 母鹿, the note says do) → the note
//     wins only if the note's Base form lists this Word among its own forms (do: "3:does").
//     In the real Dictionary that fixes "aches → ach", "aped → ap", "atoned → aton"…, and keeps
//     the exchange field where the note is the wrong one ("asphyxiated", note: aspirant).
//   - if neither gives another Word that's in the Dictionary, there's no "→" line.
//
// Stage 11 step 5 (spec §7), the two things a Dictionary that isn't ECDICT changes:
//   - "written": the Word as written in the Text ("Haus", "haus"). When the exchange field has
//     "w:haus", the "→" line is shown only for exactly that spelling: "haus → hausen" (a verb
//     form), but "Haus" (the noun) gets no "→" line. A Word at a sentence start written with a
//     capital ("Schöner Tag!") then gets none either: a known small gap. No "written" (a test, or
//     a caller that doesn't know it) = "w:" is never matched.
//   - "shape": how the Dictionary writes its lines (no shape = ECDICT's). Only ECDICT has the
//     Chinese notes ("see的过去式"), so only it reads them.
//   - articles (the human's choice in step 5): "die → der", "eine → ein" have no kind, and
//     der's meanings ("masculine … the") would mislead on die's card, so a form with no kind
//     whose Base form is an article gets no "→" line. ("gehend → gehen" has no kind either, but
//     gehen isn't an article; pronoun forms, "ihm → er", still show it.) Not for ECDICT, so
//     English stays exactly as before.
export function findWordForms(
	word: string,
	entry: DictionaryEntry,
	lookUp: (word: string) => DictionaryEntry | null,
	options: { written?: string; shape?: MeaningShape } = {},
): WordForm[] {
	const readsNotes = (options.shape?.kind ?? "ecdict") === "ecdict";
	const usable = (base: string | null | undefined): base is string => !!base && base !== word && lookUp(base) !== null;
	// "w:" (written): the same apostrophes as the key ("geht’s" = "geht's"), but the capitals count.
	const spellingOk = (written: string | null) => written === null || written === options.written?.replace(/’/g, "'");

	// Articles (stage 11 step 5): a form with no kind whose first Base form is an article ("die → der",
	// "eine → ein") gets no "→" line at all, also not to its other Base forms (stage 11.1: German
	// "eine" is also a form of the pronoun einer, "one, someone", which would mislead the same way).
	if (!readsNotes && isArticleForm(readExchange(entry.exchange), lookUp)) return [];

	const first = firstWordForm(word, entry, lookUp, readsNotes, usable, spellingOk);
	const forms: WordForm[] = first ? [first] : [];
	for (const more of readMoreBaseForms(entry.exchange)) {
		if (!usable(more.base) || !spellingOk(more.written)) continue;
		if (forms.some((form) => form.base === more.base)) continue;
		if (!readsNotes && isArticleForm(more, lookUp)) continue;
		forms.push({ base: more.base, kinds: more.kinds });
	}
	return forms;
}

// The first Base form: the exchange field's "0:" (with its "1:" and "w:"), or ECDICT's note.
function firstWordForm(
	word: string,
	entry: DictionaryEntry,
	lookUp: (word: string) => DictionaryEntry | null,
	readsNotes: boolean,
	usable: (base: string | null | undefined) => base is string,
	spellingOk: (written: string | null) => boolean,
): WordForm | null {
	const fromExchange = readExchange(entry.exchange);
	const fromNote = readsNotes ? readNote(entry.meaningLines) : null;
	const exchangeOk = spellingOk(fromExchange.written) && usable(fromExchange.base);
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
//   a Base form's buttons (see's), right under its "→" line: key "base:see", form = see;
//   the Word's own buttons: key "own", form = null. For a Word form they come last, under
//   "saw's own meanings".
// The key also keeps the fold state of each set apart ("+N", More, Show all). Stage 11.1: one
// "base:" set for each Base form ("base:læse", "base:læst").
export interface MeaningSection {
	key: string;
	form: WordForm | null;
	meanings: CardMeanings;
}


// Which sets of buttons the card shows, top to bottom.
//   A normal Word ("run"): its own buttons, exactly as in step 10 (notes included).
//   A Word form ("saw"): see's buttons, then saw's own buttons, if it has any. Both lose their
//   Word-form notes ("see的过去式"), because the "→" line says the same in English.
//   ("ran" has only a note, so its card shows run's buttons and no "own meanings" part.)
// Stage 11 step 4: "shape" is how the Dictionary writes its lines (no shape = ECDICT's).
// Stage 11.1 step 3: one "base" set for each Base form, in the order of "forms". A Word whose
// "→" lines are all weak gets its own buttons first (ownComesFirst: "hus", "afgørende").
export function meaningSections(
	own: DictionaryEntry,
	forms: WordForm[],
	lookUp: (word: string) => DictionaryEntry | null,
	shape?: MeaningShape,
): MeaningSection[] {
	const ownMeanings = cardMeanings(own.meaningLines, shape);
	const bases: MeaningSection[] = forms.flatMap((form) => {
		const baseEntry = lookUp(form.base);
		return baseEntry ? [{ key: `base:${form.base}`, form, meanings: withoutNotes(cardMeanings(baseEntry.meaningLines, shape)) }] : [];
	});
	if (bases.length === 0) return [{ key: "own", form: null, meanings: ownMeanings }];
	if (ownMeanings.lines.length === 0 && ownMeanings.more.length === 0) return bases;

	const ownSection: MeaningSection = { key: "own", form: null, meanings: withoutNotes(ownMeanings) };
	return ownComesFirst(forms, shape) ? [ownSection, ...bases] : [...bases, ownSection];
}

// Stage 11.1 step 3 (the human's choice, layout D of three tried on real cards): a Word with
// meanings of its own AND "→" lines shows its own buttons first when every "→" line is weak:
//   - an imperative only: "hus" (house) is also the imperative of huse (to house); "tag" (roof) of
//     tage; the bare verb stem looks like a noun or adjective, which is almost always meant;
//   - no kind: "afgørende" (decisive) is also the present participle of afgøre.
// Then the "→" lines come under the own meanings, each with its buttons. Any other kind keeps
// layout C, the → lines first ("huse → hus (plural)", then huse's own "to house"; "lave → lag,
// lav", then "to make"). Not for ECDICT: English stays layout C ("saw → see", then saw's own).
function ownComesFirst(forms: WordForm[], shape?: MeaningShape): boolean {
	if ((shape?.kind ?? "ecdict") === "ecdict") return false;
	return forms.every((form) => form.kinds.length === 0 || (form.kinds.length === 1 && form.kinds[0] === "imperative"));
}

// --- Helpers ---

// Does this exchange field list "word" as one of its forms? "p:ran/i:running/3:runs" lists "runs".
// ("0:", "1:", "w:" and "+:" aren't forms of the Word: its Base forms, its kinds, its own spelling.)
function listsForm(exchange: string, word: string): boolean {
	return exchange.split("/").some((part) => {
		const colon = part.indexOf(":");
		const key = part.slice(0, colon);
		return colon !== -1 && !["0", "1", "w", "+"].includes(key) && part.slice(colon + 1).toLowerCase() === word;
	});
}

// Stage 11 step 5: a form of an article, with no kind ("die", "dem": 0:der)? The Base form's
// Dictionary entry has an article line: "art. | nominative masculine singular definite article, the".
// ("art." is the Wiktionary label for an article: scripts/wiktionary-trim.ts.)
function isArticleForm(form: { base: string | null; kinds: FormKind[] }, lookUp: (word: string) => DictionaryEntry | null): boolean {
	if (form.kinds.length > 0 || !form.base) return false;
	return lookUp(form.base)?.meaningLines.some((line) => line.startsWith("art. ")) ?? false;
}

// The kinds in FORM_KINDS order, each once.
function sortKinds(kinds: FormKind[]): FormKind[] {
	return FORM_KINDS.filter((kind) => kinds.includes(kind));
}

function withoutNotes(meanings: CardMeanings): CardMeanings {
	return { ...meanings, notes: [] };
}
