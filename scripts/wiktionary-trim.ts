// The trimming rules (裁剪规则) for Wiktionary data from kaikki.org (stage 11, spec §3.2).
//
// kaikki.org turns the English Wiktionary into one file per language, all in the same shape:
// JSONL, one JSON object per line, one line per entry (a word + its part of speech). The German
// file is about 1.0 GB (99 MB packed as .gz): about 372,000 entries, most of them Word forms
// ("ging", "first/third-person singular preterite of gehen").
//
// This file turns those entries into Ob Reader's own Dictionary file, with the same 7 columns as
// dictionary-en-zh.tsv (ecdict-trim.ts), so the plugin reads both the same way. It takes the
// language as an input, so Danish (stage 11.1) and later any kaikki.org language use the same rules.
//
// It only knows the rules: make-dictionary.ts reads the big file line by line and hands each line
// to addLine(), then asks finish() for the whole Dictionary. So the automatic tests can check the
// rules on a few made-up lines (tests/wiktionary-trim.test.ts) without the real file.
//
// What one row looks like (the columns are parted by tabs; \n is two characters, as in ECDICT):
//   haus   haʊ̯s   n. das | house, building | home (in various phrases) | theatre     0:hausen/1:nm/w:haus
//   ging   ɡɪŋ                     0:gehen/1:p
//   essen  ˈɛsən  n. das | meal | food | groceries\nv. | to eat | to eat; to dine
//   læste  lɛsd̥ə                   0:læse/1:pd/+:læst:s
//
// - The meaning column has one line per part of speech (and, for nouns, per article). A line is
//   its label ("n."), for a noun its article ("das", "der/das"), then the English meanings,
//   all parted by " | ". (Wiktionary's meanings have commas and ";" inside them, "to go, to walk",
//   but never "|", so "|" is the one safe mark between two meanings.)
// - The exchange column says what a Word form is a form of, in ECDICT's shape: "0:" the Base form,
//   "1:" the kinds as letters (FORM_LETTERS). ECDICT's letters keep their meaning (p d s r t);
//   the new kinds get new letters. A new "w:" part says the Word is a form only when written
//   exactly so ("haus", small h, is a form of hausen; "Haus" is the noun): see formOf.
//   A Word form of more than one Base form ("læste": læse, to read, and læst, a shoe last) writes
//   the others in "+:" parts after the first (stage 11.1): see formOf.

import { normalize } from "../src/words/tokenizer.ts";
import { DICTIONARY_COLUMNS } from "./ecdict-trim.ts";

// What belongs to one kaikki.org language. "code" is kaikki's lang_code ("de").
// "articles": a noun's gender tag → the article shown for it, in the order they're written
// ("der/das" for a noun that is masculine and neuter).
// "definiteEnding": the language shows "the" by an ending on the noun (Danish hus → huset), so a
// noun's "definite" tag is a kind of Word form (definite form). In German "definite" means
// something else: a noun made from an adjective, after der/die/das ("der Geimpfte"); its ending
// comes from the article, as an adjective's does, so it isn't a definite form.
// "mostMeaningsFirst": a Word form of two or more Base forms puts the one with the most meanings
// first (formOf). Danish yes: its common verb forms win ("læste": læse, to read, before læst, a
// shoe last). German no, the file's order (as in 1.10.0): German verbs have many meanings in
// Wiktionary, so rare subjunctives would win over common plurals ("Abstände": abstehen before
// Abstand). Stage 11.1 step 1, the human's choice after the comparison.
export interface WiktionaryLanguage {
	code: string;
	articles: [tag: string, article: string][];
	definiteEnding?: boolean;
	mostMeaningsFirst?: boolean;
}

// The languages the script can make a Dictionary for, by their code: "de-en" uses WIKTIONARY_LANGUAGES.de.
// kaikki.org writes Danish's two genders as "common-gender" (en-words: en bil) and "neuter" (et hus).
export const WIKTIONARY_LANGUAGES: Record<string, WiktionaryLanguage> = {
	de: {
		code: "de",
		articles: [
			["masculine", "der"],
			["feminine", "die"],
			["neuter", "das"],
		],
	},
	da: {
		code: "da",
		articles: [
			["common-gender", "en"],
			["neuter", "et"],
		],
		definiteEnding: true,
		mostMeaningsFirst: true,
	},
};

// The kinds of Word form (spec §7), in the order the Word card names them, and the letter each
// one has in the exchange column. p d s r t are ECDICT's own letters, with the same meaning.
// The others are new (stage 11): n present, k subjunctive (German "Konjunktiv"), m imperative,
// c case form, f inflected form (flexion). Stage 11.1 (Danish): v passive (passive voice),
// b definite form (Danish "bestemt form").
export const FORM_LETTERS = [
	["past-tense", "p"], // ging → gehen
	["past-participle", "d"], // gegangen → gehen
	["present-tense", "n"], // gehst, geht → gehen
	["subjunctive", "k"], // ginge, gehe → gehen
	["imperative", "m"], // geh → gehen
	["passive", "v"], // spises → spise
	["plural", "s"], // Häuser → Haus
	["definite-form", "b"], // huset → hus
	["case-form", "c"], // Hauses → Haus
	["inflected-form", "f"], // schönen → schön
	["comparative", "r"], // schöner → schön
	["superlative", "t"], // schönsten → schön
] as const;
type FormKindName = (typeof FORM_LETTERS)[number][0];

// The parts of speech, as the short labels the Word card shows (like ECDICT's "n.", "v.").
// A part of speech that isn't here gets no label.
const POS_LABELS: Record<string, string> = {
	noun: "n.",
	verb: "v.",
	adj: "adj.",
	adv: "adv.",
	name: "name.",
	pron: "pron.",
	det: "det.",
	article: "art.",
	num: "num.",
	prep: "prep.",
	postp: "postp.",
	conj: "conj.",
	intj: "int.",
	particle: "part.",
	contraction: "contr.",
	phrase: "phr.",
	proverb: "prov.",
};

// Parts of speech that are never a Word in a text: bits of words ("-heit", "Ge-"), single letters
// and signs. Left out.
const LEFT_OUT_POS = new Set(["suffix", "prefix", "infix", "interfix", "circumfix", "character", "symbol", "punct"]);

// Which kinds of Word form a part of speech can have (kindsOf).
const VERB_POS = new Set(["verb"]);
// (Articles and pronouns get no kinds: "die" is feminine singular AND plural of "der", so
// "die → der (plural)" would be half wrong. They show their Base form only: "die → der".)
const NOUN_POS = new Set(["noun", "name"]);
const ADJECTIVE_POS = new Set(["adj", "adv"]);
const CASES = ["genitive", "dative", "accusative", "vocative", "ablative", "instrumental", "locative"];
// Tags that mean an adjective has an ending: German "strong" "weak" "mixed" (schönen); Danish
// "neuter" (stort), "definite", "plural", "attributive" (smukke).
const ADJECTIVE_ENDINGS = ["strong", "weak", "mixed", "neuter", "definite", "plural", "attributive"];

// How much of a part of speech's meanings is kept (spec §3.2): the "+N" button on the card
// shows the rest of the kept ones.
export const MAX_MEANINGS = 8;
export const MAX_MEANING_LENGTH = 80;

// The mark between meanings on a line.
export const MEANING_MARK = " | ";

// What one run did, so the script can tell you.
export interface WiktionaryReport {
	linesRead: number; // lines in the file
	broken: number; // left out: a line that isn't a whole JSON entry
	otherLanguage: number; // left out: an entry of another language (the big all-languages file has them all)
	phrases: number; // left out: more than one word ("zum Beispiel", "z. B.")
	wordParts: number; // left out: suffixes, prefixes, single letters, signs
	rows: number; // rows written
	rowsWithMeanings: number; // … of them with meanings of their own
	formOnlyRows: number; // … of them a Word form only ("ging": no meanings, a Base form)
	namesHidden: number; // keys whose name line ("a municipality of Styria") was left out for their common word
	formsLost: number; // Word forms left out because their Base form isn't in the file
	formsBySpelling: number; // Word forms with "w:", a form only when written so ("haus" → hausen), for any of their Base forms
	rowsWithMoreBaseForms: number; // Word forms of two or more Base forms ("læste": læse and læst)
	moreBaseForms: number; // … their Base forms after the first, in "+:" parts
	meaningsCut: number; // meanings past MAX_MEANINGS on a line, left out
	meaningsShortened: number; // meanings longer than MAX_MEANING_LENGTH, shortened
}

export interface WiktionaryResult {
	text: string; // the whole Dictionary file
	report: WiktionaryReport;
}

// --- The kaikki.org shape (only the parts used here) ---

interface KaikkiSense {
	glosses?: string[];
	tags?: string[];
	form_of?: { word?: string }[];
}
interface KaikkiEntry {
	word?: string;
	pos?: string;
	lang_code?: string;
	senses?: KaikkiSense[];
	sounds?: { ipa?: string; tags?: string[] }[];
}

// --- What is kept for one Word key while the file is read ---

interface MeaningLineData {
	label: string; // "n."
	article: string; // "das", "der/das", or "" (not a noun, or no gender)
	meanings: string[];
}
interface FormLink {
	base: string; // the Base form's key, "gehen"
	pos: string; // the part of speech of the entry that says so
	spelling: string; // how that entry writes the Word, capitals and all: "haus"
	kinds: FormKindName[];
}
interface KeyData {
	phonetic: string;
	lines: Map<string, MeaningLineData>; // by label + article, in the order first seen
	nameLines: Map<string, MeaningLineData>; // proper names ("Essen", the city), kept apart
	// The spellings that have meanings, and for which parts of speech: "Haus" → noun, name.
	lemmaSpellings: Map<string, Set<string>>;
	links: FormLink[]; // what it's a Word form of, in the order of the file
}

// The rules. Make one, give it every line of the file, then ask finish().
export class WiktionaryTrim {
	private readonly language: WiktionaryLanguage;
	private readonly keys = new Map<string, KeyData>();
	private readonly report: WiktionaryReport = {
		linesRead: 0,
		broken: 0,
		otherLanguage: 0,
		phrases: 0,
		wordParts: 0,
		rows: 0,
		rowsWithMeanings: 0,
		formOnlyRows: 0,
		namesHidden: 0,
		formsLost: 0,
		formsBySpelling: 0,
		rowsWithMoreBaseForms: 0,
		moreBaseForms: 0,
		meaningsCut: 0,
		meaningsShortened: 0,
	};

	constructor(language: WiktionaryLanguage) {
		this.language = language;
	}

	// One line of the file: one entry.
	addLine(line: string): void {
		if (line.trim() === "") return;
		this.report.linesRead++;
		let entry: KaikkiEntry;
		try {
			entry = JSON.parse(line) as KaikkiEntry;
		} catch {
			this.report.broken++;
			return;
		}
		const written = typeof entry.word === "string" ? entry.word.trim() : "";
		const pos = typeof entry.pos === "string" ? entry.pos : "";
		if (written === "" || !Array.isArray(entry.senses)) {
			this.report.broken++;
			return;
		}
		if (entry.lang_code !== this.language.code) {
			this.report.otherLanguage++;
			return;
		}
		// Single words only: a space means a phrase ("z. B.", "zum Beispiel").
		if (/\s/.test(written)) {
			this.report.phrases++;
			return;
		}
		if (LEFT_OUT_POS.has(pos) || written.startsWith("-") || written.endsWith("-")) {
			this.report.wordParts++;
			return;
		}

		// The same key the tokenizer makes: "Haus" and "haus" are one Word, "haus".
		const key = normalize(written);
		const data = this.dataFor(key);
		if (data.phonetic === "") data.phonetic = phoneticOf(entry);

		const meanings: string[] = [];
		const genders = new Set<string>();
		for (const sense of entry.senses) {
			const tags = Array.isArray(sense.tags) ? sense.tags : [];
			const formOf = Array.isArray(sense.form_of) ? sense.form_of : [];
			if (formOf.length > 0) {
				// "first/third-person singular preterite of gehen": not a meaning, a link to the Base form.
				const kinds = kindsOf(pos, tags, this.language);
				for (const target of formOf) {
					if (typeof target.word === "string" && target.word.trim() !== "") {
						data.links.push({ base: normalize(target.word.trim()), pos, spelling: written, kinds });
					}
				}
				continue;
			}
			// A meaning. When Wiktionary nests meanings, glosses holds the outer one first and the
			// exact one last ("to go" → "to go by foot"): the last one is kept.
			const glosses = Array.isArray(sense.glosses) ? sense.glosses : [];
			const gloss = glosses.length > 0 ? this.shorten(glosses[glosses.length - 1] ?? "") : "";
			if (gloss === "") continue;
			meanings.push(gloss);
			for (const [tag] of this.language.articles) if (tags.includes(tag)) genders.add(tag);
		}
		if (meanings.length === 0) return;

		let spellingPos = data.lemmaSpellings.get(written);
		if (!spellingPos) {
			spellingPos = new Set();
			data.lemmaSpellings.set(written, spellingPos);
		}
		spellingPos.add(pos);
		const label = POS_LABELS[pos] ?? "";
		const article =
			pos === "noun"
				? this.language.articles
						.filter(([tag]) => genders.has(tag))
						.map(([, word]) => word)
						.join("/")
				: "";
		const lines = pos === "name" ? data.nameLines : data.lines;
		const lineKey = `${label}\t${article}`;
		let lineData = lines.get(lineKey);
		if (!lineData) {
			lineData = { label, article, meanings: [] };
			lines.set(lineKey, lineData);
		}
		for (const meaning of meanings) if (!lineData.meanings.includes(meaning)) lineData.meanings.push(meaning);
	}

	// Every line has been given: build the Dictionary file.
	// It can be asked again: the counts made here start from 0 each time.
	finish(): WiktionaryResult {
		const report = this.report;
		report.rows = report.rowsWithMeanings = report.formOnlyRows = report.namesHidden = 0;
		report.formsLost = report.formsBySpelling = report.meaningsCut = 0;
		report.rowsWithMoreBaseForms = report.moreBaseForms = 0;
		// Which keys have meanings of their own (a common word, or a name when there's nothing else).
		const shownLines = new Map<string, MeaningLineData[]>();
		for (const [key, data] of this.keys) {
			const lines = [...data.lines.values()];
			if (lines.length > 0) {
				if (data.nameLines.size > 0) report.namesHidden++;
				shownLines.set(key, lines);
			}
		}
		const hasMeanings = (key: string) => shownLines.has(key);
		// How many meanings a key has for a part of speech (its label), to put Base forms in order.
		const meaningCount = (key: string, label: string) =>
			(shownLines.get(key) ?? []).filter((line) => line.label === label).reduce((sum, line) => sum + line.meanings.length, 0);

		const rows: string[] = [];
		for (const [key, data] of this.keys) {
			const exchange = this.formOf(key, data, hasMeanings, meaningCount);
			let lines = shownLines.get(key) ?? [];
			// A name only when the key is nothing else: "Deutschland" keeps its line; "Essen" the city
			// doesn't (the word "Essen" has meanings), nor "Häusern" the village (a form of "Haus").
			if (lines.length === 0 && exchange === "") lines = [...data.nameLines.values()];
			if (lines.length === 0 && exchange === "") continue;

			const translation = lines.map((line) => this.lineText(line)).join("\\n");
			rows.push([key, data.phonetic, translation, "", exchange, "", ""].join("\t"));
			report.rows++;
			if (lines.length > 0) report.rowsWithMeanings++;
			else report.formOnlyRows++;
		}
		rows.sort((a, b) => {
			const keyA = a.slice(0, a.indexOf("\t"));
			const keyB = b.slice(0, b.indexOf("\t"));
			return keyA < keyB ? -1 : keyA > keyB ? 1 : 0;
		});
		return { text: [DICTIONARY_COLUMNS.join("\t"), ...rows].join("\n") + "\n", report: { ...report } };
	}

	// --- Helpers ---

	private dataFor(key: string): KeyData {
		let data = this.keys.get(key);
		if (!data) {
			data = { phonetic: "", lines: new Map(), nameLines: new Map(), lemmaSpellings: new Map(), links: [] };
			this.keys.set(key, data);
		}
		return data;
	}

	// The Base forms the card shows for this key, as the exchange column writes them, or "".
	//   "0:gehen/1:p"             ging: a form of gehen, past tense
	//   "0:anfangen"              anzufangen: a form of anfangen, of no kind the card names
	//   "0:hausen/1:nm/w:haus"    haus: a form of hausen ONLY when written "haus" (see "w:" below)
	//   "0:læse/1:pd/+:læst:s"    læste: a form of læse (past tense, past participle) and of læst (plural)
	// A link is used only when:
	//   - it names another key ("Essen" is the gerund of "essen": the same key, so no "→" line);
	//   - that key has meanings in the file (else the card would have nothing to show);
	//   - the same spelling has no meanings of its own for the same part of speech: the noun
	//     "Essen" (meal) is also "plural of Esse" (chimney), but a reader means the meal;
	//   - its key has no "/" or ":" (the marks of the exchange column).
	// Every usable Base form is written (stage 11.1 spec §3.3), each with its own kinds: every kind
	// any entry gives for that Base form ("geht": present tense and imperative; "spises": passive,
	// and the case form of the noun spise: one Base form, the kinds put together).
	//
	// Which comes first: in a language with mostMeaningsFirst (Danish), the Base form with the most
	// meanings for the part of speech the form has ("læste": the verb læse has 2 verb meanings, the
	// noun læst 1 noun meaning; so læse first, though the file lists læst first); as many: the
	// file's order. Otherwise (German) the file's order, so the first one is the one 1.10.0 wrote.
	//
	// How: the first Base form in ECDICT's shape ("0:" "1:" "w:"), so the plugin before 1.11.0
	// reads it as before; each other one in its own "+:" part: "+:<Base form>:<letters>:<written>",
	// the empty end left out ("+:læst:s", "+:anfangen", "+:hausen::haus"). The plugin before 1.11.0
	// skips parts it doesn't know (readExchange in src/words/word-forms.ts), so it shows one Base form.
	//
	// "w:" (written): German nouns start with a capital, so one lowercase key can hold two Words:
	// "Haus" (house) and "haus" (a form of the verb hausen, to dwell); "Schöner" (a person from
	// Schön) and "schöner" (the comparative of schön). When the key has meanings of its own and the
	// Word form is written differently from every spelling that has them, "w:" says how the form is
	// written, so the card can show the "→" line only for that spelling (stage 11 step 5). Each
	// Base form has its own, from the first entry that names it.
	// ECDICT has no "w:" or "+:" part, and readExchange skips parts it doesn't know.
	private formOf(
		key: string,
		data: KeyData,
		hasMeanings: (key: string) => boolean,
		meaningCount: (key: string, label: string) => number,
	): string {
		const usable = data.links.filter(
			(link) =>
				link.base !== key &&
				!/[/:]/.test(link.base) &&
				hasMeanings(link.base) &&
				!data.lemmaSpellings.get(link.spelling)?.has(link.pos),
		);
		if (usable.length === 0) {
			if (data.links.length > 0 && data.lemmaSpellings.size === 0) this.report.formsLost++;
			return "";
		}
		// One group per Base form, in the file's order.
		const groups = new Map<string, { spelling: string; kinds: Set<string>; labels: Set<string> }>();
		for (const link of usable) {
			let group = groups.get(link.base);
			if (!group) {
				group = { spelling: link.spelling, kinds: new Set(), labels: new Set() };
				groups.set(link.base, group);
			}
			for (const kind of link.kinds) group.kinds.add(kind);
			group.labels.add(POS_LABELS[link.pos] ?? "");
		}
		const meaningsOf = (base: string, labels: Set<string>) => [...labels].reduce((sum, label) => sum + meaningCount(base, label), 0);
		// Most meanings first (Danish); Array.sort keeps the file's order for the same number.
		// German: the file's order (mostMeaningsFirst, see WiktionaryLanguage).
		const ordered = this.language.mostMeaningsFirst
			? [...groups].sort(([baseA, a], [baseB, b]) => meaningsOf(baseB, b.labels) - meaningsOf(baseA, a.labels))
			: [...groups];

		const parts: string[] = [];
		let anyWritten = false;
		ordered.forEach(([base, group], index) => {
			const letters = FORM_LETTERS.filter(([kind]) => group.kinds.has(kind))
				.map(([, letter]) => letter)
				.join("");
			const written = data.lines.size > 0 && !data.lemmaSpellings.has(group.spelling) ? group.spelling : "";
			if (written !== "") anyWritten = true;
			if (index === 0) {
				parts.push(`0:${base}`);
				if (letters !== "") parts.push(`1:${letters}`);
				if (written !== "") parts.push(`w:${written}`);
			} else {
				parts.push(`+:${[base, letters, written].join(":").replace(/:+$/, "")}`);
			}
		});
		if (anyWritten) this.report.formsBySpelling++;
		if (ordered.length > 1) {
			this.report.rowsWithMoreBaseForms++;
			this.report.moreBaseForms += ordered.length - 1;
		}
		return parts.join("/");
	}

	// One meaning line: "n. das | house, building | home". At most MAX_MEANINGS meanings.
	private lineText(line: MeaningLineData): string {
		const kept = line.meanings.slice(0, MAX_MEANINGS);
		this.report.meaningsCut += line.meanings.length - kept.length;
		const start = [line.label, line.article].filter((part) => part !== "").join(" ");
		return start === "" ? kept.join(MEANING_MARK) : `${start}${MEANING_MARK}${kept.join(MEANING_MARK)}`;
	}

	// A meaning, cleaned and kept short: no tab, line break or "|" (the file's marks), and at most
	// MAX_MEANING_LENGTH letters. A long one first loses its explanations in brackets
	// ("street; road (a way wide enough to be passable for vehicles, …)" → "street; road");
	// if it's still too long, it's cut at a space and ends with "…".
	private shorten(gloss: string): string {
		const clean = gloss.replace(/[\t\r\n|]+/g, " ").replace(/\s+/g, " ").trim();
		if (clean.length <= MAX_MEANING_LENGTH) return clean;
		this.report.meaningsShortened++;
		const withoutBrackets = clean.replace(/\s*\([^()]*\)/g, "").trim();
		if (withoutBrackets !== "" && withoutBrackets.length <= MAX_MEANING_LENGTH) return withoutBrackets;
		const text = withoutBrackets !== "" ? withoutBrackets : clean;
		const space = text.lastIndexOf(" ", MAX_MEANING_LENGTH - 1);
		return `${text.slice(0, space > 0 ? space : MAX_MEANING_LENGTH - 1).replace(/[\s,;:]+$/, "")}…`;
	}
}

// The kinds a Word form has, from its sense's tags and its entry's part of speech.
// The same tag means different things for different parts of speech: "plural" in a verb's
// "second-person plural present" isn't a plural noun.
//   verb  "preterite"               → past tense     (ging)
//         "past participle"         → past participle (gegangen); a present participle (gehend) has no kind
//         "present"                 → present tense  (gehst)
//         "subjunctive-i/-ii"       → subjunctive    (ginge, gehe)
//         "imperative"              → imperative     (geh)
//         "passive"                 → passive        (Danish spises; "passive past" spistes: past tense too)
//   noun  "plural"                  → plural         (Häuser, Danish huse)
//         "definite"                → definite form  (Danish huset; husene: plural too), only in a
//                                     language with definiteEnding (not German "der Geimpfte")
//         a case, but not nominative → case form     (Hauses, Häusern; Häuser is nominative too; Danish husets)
//   adj   "comparative"/"superlative"
//         an ending or a case       → inflected form (schönen; Danish stort, smukke)
// Anything else (a zu-infinitive "anzufangen", a diminutive) has no kind: the card shows only
// the Base form ("anzufangen → anfangen").
export function kindsOf(pos: string, tags: readonly string[], language?: WiktionaryLanguage): FormKindName[] {
	const has = (tag: string) => tags.includes(tag);
	const kinds: FormKindName[] = [];
	if (VERB_POS.has(pos)) {
		if (has("participle")) return has("past") ? ["past-participle"] : [];
		if (has("subjunctive") || has("subjunctive-i") || has("subjunctive-ii")) kinds.push("subjunctive");
		else if (has("preterite") || has("past")) kinds.push("past-tense");
		else if (has("present")) kinds.push("present-tense");
		if (has("imperative")) kinds.push("imperative");
		if (has("passive")) kinds.push("passive");
	} else if (NOUN_POS.has(pos)) {
		if (has("plural")) kinds.push("plural");
		if (has("definite") && language?.definiteEnding) kinds.push("definite-form");
		if (!has("nominative") && CASES.some(has)) kinds.push("case-form");
	} else if (ADJECTIVE_POS.has(pos)) {
		if (has("comparative")) kinds.push("comparative");
		if (has("superlative")) kinds.push("superlative");
		if (ADJECTIVE_ENDINGS.some(has) || CASES.some(has) || has("nominative")) kinds.push("inflected-form");
	}
	return kinds;
}

// The phonetics (音标): the entry's first IPA, without its / / or [ ] (the card adds the / /, as for
// ECDICT). "/…/" (how the word is built) is preferred to "[…]" (how it sounds exactly); old or rare
// ways of saying it are skipped. "" when the entry has none.
function phoneticOf(entry: KaikkiEntry): string {
	const sounds = Array.isArray(entry.sounds) ? entry.sounds : [];
	const ipas = sounds
		.filter((sound) => typeof sound.ipa === "string" && sound.ipa.trim() !== "")
		.filter((sound) => !(sound.tags ?? []).some((tag) => tag === "archaic" || tag === "obsolete" || tag === "dated"))
		.map((sound) => (sound.ipa ?? "").trim());
	const best = ipas.find((ipa) => ipa.startsWith("/")) ?? ipas[0] ?? "";
	return best.replace(/^[\s/[\]]+|[\s/[\]]+$/g, "").replace(/[\t\r\n]+/g, " ");
}
