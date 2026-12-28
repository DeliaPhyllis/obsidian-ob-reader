// Tags (标签, stage 4.8 spec §7): Ob Reader's own words for a Shelf book ("History"), with no
// Obsidian, so the tests can check them (tests/tags.test.ts).
//
// They follow Obsidian's own tag rules (spec §12, answer 1), so a tag is spelt the same on the Shelf
// and in a note's "tags:":
// - a "#" you type at the start is dropped: "#History" → "History";
// - a space becomes "-": "2026 learning" → "2026-learning";
// - only letters (any language), digits, "_", "-" and "/" (a nested tag: "History/Europe");
// - not only digits: "2026" alone isn't a tag;
// - two tags that differ only in capitals are the same tag: "history" typed when "History" is known
//   becomes "History" (the first spelling wins).
//
// Saved in the book's "shelf" group in Files.json: "shelf": { …, "tags": ["History", "2026-learning"] }.

// Why a typed text isn't a tag. "bad": the letters a tag can't have.
export type TagProblem = { kind: "empty" } | { kind: "digits" } | { kind: "bad"; letters: string };

export type TagResult = { tag: string } | { problem: TagProblem };

// The letters a tag may have: letters and marks of any language, digits, "_", "-", "/".
const TAG_LETTER = /[\p{L}\p{M}\p{N}_\-/]/u;

// A typed text → a tag, or why it isn't one.
export function tagFrom(typed: string): TagResult {
	const tag = typed
		.trim()
		.replace(/^#+/, "") // "#History" → "History"
		.trim()
		.replace(/\s+/g, "-") // spaces → "-"
		.replace(/\/{2,}/g, "/") // "a//b" → "a/b"
		.replace(/^\/+|\/+$/g, ""); // no "/" at the ends
	if (tag === "") return { problem: { kind: "empty" } };
	const bad = [...new Set(Array.from(tag).filter((letter) => !TAG_LETTER.test(letter)))];
	if (bad.length > 0) return { problem: { kind: "bad", letters: bad.join(" ") } };
	if (/^[\p{N}/]+$/u.test(tag)) return { problem: { kind: "digits" } };
	return { tag };
}

// Two spellings of one tag? (Capitals don't matter, as in Obsidian.)
export function sameTag(a: string, b: string): boolean {
	return a.toLowerCase() === b.toLowerCase();
}

// The known spelling of "tag" ("history" → "History"), or the tag as it is.
export function knownSpelling(tag: string, known: readonly string[]): string {
	return known.find((one) => sameTag(one, tag)) ?? tag;
}

// A book's tags as read from Files.json: only real tags, each once (the first spelling), in their
// order. Anything that isn't a list of texts → [].
export function tagsFrom(raw: unknown): string[] {
	if (!Array.isArray(raw)) return [];
	const tags: string[] = [];
	for (const one of raw) {
		if (typeof one !== "string") continue;
		const result = tagFrom(one);
		if ("tag" in result && !tags.some((tag) => sameTag(tag, result.tag))) tags.push(result.tag);
	}
	return tags;
}

// Add a typed tag to a book's tags. "known": the tags on the Shelf and in the vault (their spelling
// wins). Gives the new list (the same list when the book has it already), or why it isn't a tag.
export function addTag(tags: readonly string[], typed: string, known: readonly string[]): { tags: string[] } | { problem: TagProblem } {
	const result = tagFrom(typed);
	if ("problem" in result) return result;
	if (tags.some((tag) => sameTag(tag, result.tag))) return { tags: [...tags] };
	return { tags: [...tags, knownSpelling(result.tag, known)] };
}

// Take one tag away (capitals don't matter).
export function removeTag(tags: readonly string[], tag: string): string[] {
	return tags.filter((one) => !sameTag(one, tag));
}

// A click on a tag in Book details (release 1.14.1): that tag first, the others in their order. The
// card shows the first ones. A tag the book hasn't: nothing changes.
export function tagToFront(tags: readonly string[], tag: string): string[] {
	const clicked = tags.find((one) => sameTag(one, tag));
	return clicked === undefined ? [...tags] : [clicked, ...removeTag(tags, clicked)];
}

// Every tag in these lists, each once (the first spelling wins), A–Z. Used for the Shelf's tags
// and the vault's tags, joined for the suggestions (Shelf first, so its spelling wins).
export function allTags(lists: Iterable<readonly string[]>): string[] {
	const tags: string[] = [];
	for (const list of lists) {
		for (const tag of list) if (!tags.some((one) => sameTag(one, tag))) tags.push(tag);
	}
	return tags.sort(compareTags);
}

const tagOrder = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function compareTags(a: string, b: string): number {
	return tagOrder.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
}

// The suggestions while you type (spec §7.2): known tags that hold the typed letters, not on the
// book already; those that start with them first, then A–Z. Nothing typed: no suggestions.
export const SUGGESTIONS_MAX = 8;

export function suggestTags(typed: string, known: readonly string[], tags: readonly string[]): string[] {
	const wanted = typed.trim().replace(/^#+/, "").replace(/\s+/g, "-").toLowerCase();
	if (wanted === "") return [];
	const fits = known.filter((tag) => tag.toLowerCase().includes(wanted) && !tags.some((one) => sameTag(one, tag)));
	const starts = (tag: string) => (tag.toLowerCase().startsWith(wanted) ? 0 : 1);
	return fits.sort((a, b) => starts(a) - starts(b) || compareTags(a, b)).slice(0, SUGGESTIONS_MAX);
}

// ↻ in Book details (stage 4.8 step 5, the human's addition): a note's "tags" property with the
// book's tags added. Only adds: a tag already in the note (any capitals) stays as it is, and nothing
// is taken away (a note may have a tag you typed for your own reason). "noteTags" is the property as
// Obsidian read it: a list, one text ("History, Fiction" or "History Fiction"), or nothing.
// null: the note has them all already (it isn't written).
export function withBookTags(noteTags: unknown, bookTags: readonly string[]): string[] | null {
	const tags: string[] = Array.isArray(noteTags)
		? noteTags.filter((one): one is string => typeof one === "string")
		: typeof noteTags === "string"
			? noteTags.split(/[,\s]+/).filter((one) => one !== "")
			: [];
	const missing = bookTags.filter((tag) => !tags.some((one) => sameTag(one.replace(/^#/, ""), tag)));
	return missing.length === 0 ? null : [...tags, ...missing];
}
