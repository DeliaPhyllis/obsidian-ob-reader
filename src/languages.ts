// Each book's language (stage 2a, spec §9): the list of languages, their names, and what the
// language box understands.
//
// Ob Reader keeps only the list of two-letter codes ("de", "fr", "ja"). The names come from the
// browser engine's own knowledge of languages: Intl (国际化, "internationalization"), with its
// Intl.DisplayNames ("what is this language called in that language?"). They're built in memory
// when Ob Reader starts, and never saved.
//
// The rule (spec §9.3): data that only Ob Reader reads saves the CODE ("language": "de"), because a
// code never changes; what you read on screen shows a NAME ("Deutsch (German)").
//
// This file uses no Obsidian tools, so the tests can check it (tests/languages.test.ts).

// Every language with a two-letter code (ISO 639-1, 183 codes). The old codes that were replaced
// ("iw" → "he", "in" → "id") aren't in it.
export const LANGUAGE_CODES: readonly string[] = [
	"aa", "ab", "ae", "af", "ak", "am", "an", "ar", "as", "av", "ay", "az",
	"ba", "be", "bg", "bi", "bm", "bn", "bo", "br", "bs",
	"ca", "ce", "ch", "co", "cr", "cs", "cu", "cv", "cy",
	"da", "de", "dv", "dz",
	"ee", "el", "en", "eo", "es", "et", "eu",
	"fa", "ff", "fi", "fj", "fo", "fr", "fy",
	"ga", "gd", "gl", "gn", "gu", "gv",
	"ha", "he", "hi", "ho", "hr", "ht", "hu", "hy", "hz",
	"ia", "id", "ie", "ig", "ii", "ik", "io", "is", "it", "iu",
	"ja", "jv",
	"ka", "kg", "ki", "kj", "kk", "kl", "km", "kn", "ko", "kr", "ks", "ku", "kv", "kw", "ky",
	"la", "lb", "lg", "li", "ln", "lo", "lt", "lu", "lv",
	"mg", "mh", "mi", "mk", "ml", "mn", "mr", "ms", "mt", "my",
	"na", "nb", "nd", "ne", "ng", "nl", "nn", "no", "nr", "nv", "ny",
	"oc", "oj", "om", "or", "os",
	"pa", "pi", "pl", "ps", "pt",
	"qu",
	"rm", "rn", "ro", "ru", "rw",
	"sa", "sc", "sd", "se", "sg", "si", "sk", "sl", "sm", "sn", "so", "sq", "sr", "ss", "st", "su", "sv", "sw",
	"ta", "te", "tg", "th", "ti", "tk", "tl", "tn", "to", "tr", "ts", "tt", "tw", "ty",
	"ug", "uk", "ur", "uz",
	"ve", "vi", "vo",
	"wa", "wo",
	"xh",
	"yi", "yo",
	"za", "zh", "zu",
];

// The language that comes first in the full list.
const FIRST_CODE = "en";

// Labels that say "no language" (an EPUB may carry one): the box starts empty for them.
const NO_LANGUAGE = ["und", "mul", "zxx", "mis"];

// "What is the language with this code called in that language?" ("de", "zh") → "德语".
// undefined: the browser doesn't know.
export type NameOf = (code: string, inLanguage: string) => string | undefined;

// One language, as the box shows it.
export interface Language {
	code: string; // "de"
	ownName: string; // its own name, with a capital first letter: "Deutsch"
	label: string; // the line in the list: "Deutsch (German)", or "Deutsch（德语）" with the 简体中文 interface
}

// One language with every name the box understands for it (made simple, see simple()).
interface Entry {
	language: Language;
	keys: string[]; // its code, its own name, its English name, its names in the two languages below, its label
}

// All the languages, with their names on screen in Ob Reader's interface language ("en" or "zh",
// stage 3.5 spec §2.2). "typedLanguage" is Obsidian's own language: a name typed in it is understood
// too (德语 in a Chinese Obsidian with the English interface), as the box's help text says.
export class Languages {
	private readonly entries: Entry[];
	// What you typed (made simple) → its language. If two languages share a name, the first wins.
	private readonly byKey = new Map<string, Entry>();
	private readonly nameOf: NameOf;

	constructor(
		interfaceLanguage: string,
		nameOf: NameOf = browserName,
		codes: readonly string[] = LANGUAGE_CODES,
		typedLanguage: string = interfaceLanguage,
	) {
		this.nameOf = nameOf;
		// Chinese and Japanese write full-width brackets: Deutsch（德语）.
		const fullWidth = /^(zh|ja)\b/i.test(interfaceLanguage);
		const entries = codes.map((code): Entry => {
			const englishName = nameOf(code, "en") ?? code;
			// A language the browser has no own name for gets its English name.
			const ownName = capitalized(nameOf(code, code) ?? englishName);
			const interfaceName = nameOf(code, interfaceLanguage) ?? englishName;
			const typedName = nameOf(code, typedLanguage) ?? englishName;
			const same = simple(interfaceName) === simple(ownName);
			const label = same ? ownName : fullWidth ? `${ownName}（${interfaceName}）` : `${ownName} (${interfaceName})`;
			return {
				language: { code, ownName, label },
				keys: [code, ownName, englishName, interfaceName, typedName, label].map(simple),
			};
		});
		// The order of the full list: English first, then A–Z by the own name.
		const collator = new Intl.Collator("en", { sensitivity: "base" });
		entries.sort((a, b) => {
			if (a.language.code === FIRST_CODE) return -1;
			if (b.language.code === FIRST_CODE) return 1;
			return collator.compare(a.language.ownName, b.language.ownName);
		});
		// Two languages with the same line (the browser calls Twi "tw" "Akan", like "ak"): the first
		// wins, and the other isn't in the list. Its code still finds it.
		const lines = new Set<string>();
		this.entries = entries.filter((entry) => {
			const line = simple(entry.language.label);
			if (lines.has(line)) return false;
			lines.add(line);
			return true;
		});
		// The codes first, so a typed code always means that code.
		for (const entry of entries) this.remember(entry.keys[0] ?? "", entry);
		for (const entry of entries) for (const key of entry.keys) this.remember(key, entry);
	}

	private remember(key: string, entry: Entry): void {
		if (key !== "" && !this.byKey.has(key)) this.byKey.set(key, entry);
	}

	// The full list, in its order.
	all(): Language[] {
		return this.entries.map((entry) => entry.language);
	}

	// The list under the box while you type. Empty box: the full list. Otherwise the languages with
	// a name or code that IS what you typed first, then those that START with it, then those with a
	// word starting with it ("bokmål" in "Norsk bokmål"), then those that only contain it.
	// Capitals and accents don't matter ("francais" finds Français).
	suggest(typed: string): Language[] {
		const query = simple(typed);
		if (query === "") return this.all();
		const found: { language: Language; rank: number; order: number }[] = [];
		this.entries.forEach((entry, order) => {
			const rank = Math.min(...entry.keys.map((key) => rankOf(key, query)));
			if (rank < NOT_FOUND) found.push({ language: entry.language, rank, order });
		});
		found.sort((a, b) => a.rank - b.rank || a.order - b.order);
		return found.map((item) => item.language);
	}

	// The language this text means exactly (a code, a name, or a line from the list), or null.
	find(typed: string): Language | null {
		return this.byKey.get(simple(typed))?.language ?? null;
	}

	// The name to show for a saved language: "de" → "Deutsch (German)". A name not found was saved
	// as typed (spec §9.3), so it's shown as it is.
	labelOf(saved: string): string {
		return this.find(saved)?.label ?? saved;
	}

	// What the box starts with for a file's label (an EPUB's dc:language, spec §9.1):
	// "fr", "fr-CA", "fre", "French" → "Français (French)". A label that isn't one of our codes gets
	// its own name from the browser if it can ("yue" → "粵語"). Nothing usable: "" (an empty box).
	fromLabel(label: string | null | undefined): string {
		const text = (label ?? "").trim();
		if (text === "") return "";
		const exact = this.find(text);
		if (exact) return exact.label;
		const base = baseLanguage(text);
		if (base === null || NO_LANGUAGE.includes(base)) return "";
		const known = this.find(base);
		if (known) return known.label;
		const ownName = this.nameOf(base, base);
		return ownName ? capitalized(ownName) : "";
	}
}

// Stage 2b (spec §14): a note's "language:" property (属性, in the note's frontmatter), as a label
// for fromLabel. A property can be text ("de", "German"), a list (the first text in it), or
// anything else (nothing).
export function propertyLabel(value: unknown): string | undefined {
	if (typeof value === "string") return value;
	if (Array.isArray(value)) return value.find((item): item is string => typeof item === "string");
	return undefined;
}

// --- Matching what you typed ---

const NOT_FOUND = 4;

function rankOf(key: string, query: string): number {
	if (key === query) return 0;
	if (key.startsWith(query)) return 1;
	if (key.split(/[\s()（）,-]+/).some((word) => word.startsWith(query))) return 2;
	if (key.includes(query)) return 3;
	return NOT_FOUND;
}

// Text made simple for comparing: no capitals, no accents ("Français" → "francais"), no spaces
// around it. ("NFD" splits "ç" into "c" + its accent mark; the marks are then taken away.)
export function simple(text: string): string {
	return text.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// "français" → "Français" (spec §9.2: own names start with a capital letter).
function capitalized(name: string): string {
	const [first = "", ...rest] = Array.from(name);
	return first.toUpperCase() + rest.join("");
}

// The language part of a label: "fr-CA" → "fr", "en_US" → "en", "fre" → "fr", "eng" → "en".
// The browser knows the old three-letter codes (Intl.getCanonicalLocales). null: not a language tag.
function baseLanguage(label: string): string | null {
	try {
		const [tag = ""] = Intl.getCanonicalLocales(label.replace(/_/g, "-"));
		const base = tag.split("-")[0]?.toLowerCase() ?? "";
		return base === "" ? null : base;
	} catch {
		return null; // "English (US)" isn't a tag
	}
}

// --- The names from the browser ---

// One Intl.DisplayNames per language the names are in, made once.
const displayNames = new Map<string, Intl.DisplayNames | null>();

// The browser's name for a language, in a language: browserName("de", "zh") → "德语".
// undefined: it doesn't know (then Intl answers with nothing, because of fallback: "none").
export function browserName(code: string, inLanguage: string): string | undefined {
	let names = displayNames.get(inLanguage);
	if (names === undefined) {
		try {
			names = new Intl.DisplayNames([inLanguage], { type: "language", fallback: "none" });
		} catch {
			names = null; // not a language the browser can name things in
		}
		displayNames.set(inLanguage, names);
	}
	try {
		const name = names?.of(code);
		return name && name.toLowerCase() !== code.toLowerCase() ? name : undefined;
	} catch {
		return undefined;
	}
}
