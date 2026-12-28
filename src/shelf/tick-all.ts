// "Tick all shown" / "Untick all shown" (release 1.14.1, spec §7; layout-spec.md part 11): one rule for
// the two lists with ticks, Import (import-list.ts) and the Audio… box's "Add from the vault…"
// (audio-modal.ts), with no Obsidian, so the tests can check it (tests/tick-all.test.ts).
//
// - Everything shown is ticked → the click unticks it all. Else the click ticks the rest.
// - Only what is shown changes: ticks made in another search stay.
// - "shown": the rows shown now, WITHOUT the locked ones (a book on the Shelf, a file on the audio
//   list). None left → "nothing": the button is grey.
//
// Not for the Vocabulary page's Status box: its buttons mean "exactly this group" (shortcutTicks).

export type TickAllKind = "tick" | "untick" | "nothing";

export interface TickAll {
	kind: TickAllKind; // what a click does now
	ticks: Set<string>; // the ticks after that click
}

export function tickAll(shown: readonly string[], ticked: ReadonlySet<string>): TickAll {
	const ticks = new Set(ticked);
	if (shown.length === 0) return { kind: "nothing", ticks };
	if (shown.every((path) => ticked.has(path))) {
		for (const path of shown) ticks.delete(path);
		return { kind: "untick", ticks };
	}
	for (const path of shown) ticks.add(path);
	return { kind: "tick", ticks };
}
