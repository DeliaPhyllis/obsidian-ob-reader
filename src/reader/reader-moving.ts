// Moving through a Text or a book in the Reader (stage 3, spec §6): the rules, with no screen,
// so the automatic tests (tests/reader-moving.test.ts) can check them.
//
// In a book, the Reader is one long line of Pages: on a Chapter's (or Part's) last Page, → opens
// the next Text at its first Page; on its first Page, ← opens the Text before at its last Page.

// Where the Reader is now. "textCount" is 0 for a note (a note is one Text, with no book around it).
export interface ReaderPlace {
	pageIndex: number; // the Page on screen (0 = the first)
	pageCount: number; // how many Pages the open Text has
	textIndex: number; // the book's Text on screen (0 = the first)
	textCount: number; // how many Texts the book has (0: not a book)
}

// Where a move goes:
// "page": another Page of the same Text;
// "text": another Text of the book, at its first Page (forward) or its last Page (back);
// null: nowhere (the first Page of the first Text going back, the book's last Page going forward).
export type ReaderMove = { kind: "page"; page: number } | { kind: "text"; text: number; at: "first" | "last" } | null;

// Where does ← (step -1) or → (step +1) go from here?
export function whereTo(place: ReaderPlace, step: -1 | 1): ReaderMove {
	const page = place.pageIndex + step;
	if (page >= 0 && page < place.pageCount) return { kind: "page", page };
	const text = place.textIndex + step;
	if (text < 0 || text >= place.textCount) return null;
	return { kind: "text", text, at: step > 0 ? "first" : "last" };
}

// Is this the book's very last Page (or a note's last Page)? There → is grey, Finish page only
// marks, and in a book "End of the book." shows.
export function isEndOfAll(place: ReaderPlace): boolean {
	return whereTo(place, 1) === null;
}

// --- The keys (spec §6.3) ---
// ← / Page Up go back, → / Page Down go forward, Enter presses Finish page (no Ctrl, Alt or Shift).
export type ReaderKey = "back" | "forward" | "finish";
export const READER_KEYS: Record<string, ReaderKey> = {
	ArrowLeft: "back",
	PageUp: "back",
	ArrowRight: "forward",
	PageDown: "forward",
	Enter: "finish",
};

// --- More keys (release 1.8.1, spec §4 and §7) ---
// ↑ ↓ scroll a zoomed comic picture a little, Space / Shift + Space one screen down / up (on a book
// with Audio Space plays or pauses first), Esc takes a Ctrl-zoomed picture back to the fit. Unlike
// the keys above, each one goes on to the browser when it has nothing to do (no zoomed picture, no
// Audio), so ↑ ↓ still scroll a long page.
// Release 1.11.1: one list for the Reader and the Word card, so after a click on the card these keys
// still work in the Reader (before, the card handed on only the keys above).
// (" " is Space's name; "Space" too, in case Obsidian uses that.)
export type ReaderExtraKey = "up" | "down" | "space" | "shiftSpace" | "escape";
export const READER_EXTRA_KEYS: readonly { shift: boolean; key: string; extraKey: ReaderExtraKey }[] = [
	{ shift: false, key: "ArrowUp", extraKey: "up" },
	{ shift: false, key: "ArrowDown", extraKey: "down" },
	{ shift: false, key: " ", extraKey: "space" },
	{ shift: false, key: "Space", extraKey: "space" },
	{ shift: true, key: " ", extraKey: "shiftSpace" },
	{ shift: true, key: "Space", extraKey: "shiftSpace" },
	{ shift: false, key: "Escape", extraKey: "escape" },
];

// How far the page is scrolled: the numbers the browser gives for the Reader's page.
export interface ScrollPlace {
	top: number; // how far down it's scrolled (scrollTop)
	height: number; // the height you can see (clientHeight)
	total: number; // the height of everything (scrollHeight)
}

// A few pixels of slack: the browser's numbers can be off by part of a pixel.
const EDGE_SLACK = 4;

// A key on a Page taller than the window scrolls one screen first (Plain view's rule, 2a spec §4.2),
// and turns only at the bottom (forward) or the top (back). "scroll": scroll; "turn": turn the Page.
export function keyScrollsFirst(scroll: ScrollPlace, step: -1 | 1): "scroll" | "turn" {
	if (step < 0) return scroll.top > EDGE_SLACK ? "scroll" : "turn";
	return scroll.top + scroll.height < scroll.total - EDGE_SLACK ? "scroll" : "turn";
}
