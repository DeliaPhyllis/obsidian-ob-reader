// Moving through a book in Plain view (spec §4): the rules, with no screen and no foliate-js,
// so the automatic tests (tests/plain-moving.test.ts) can check them.

// --- The mouse wheel (spec §4.1, §4.2) ---
// One roll of the wheel sends many small "wheel" events (a mouse: one per notch; a touchpad:
// dozens, and more while it slows down by itself). So Ob Reader groups them into rolls:
// a roll ends when the wheel is quiet for ROLL_GAP_MS. One roll moves one page at most.
// This kind of waiting for quiet is called a debounce (防抖).
export const ROLL_GAP_MS = 200;
// After a turn, the wheel does nothing for this long (spec: "about half a second"), so one
// fast roll doesn't turn many pages or run on through the next section.
export const WHEEL_PAUSE_MS = 500;

// What one wheel event should do:
// "next" / "prev": turn a page, or go to the next / previous section while scrolling;
// "scroll": let the browser scroll the section as usual (only while scrolling);
// "nothing": do nothing, and stop the browser from scrolling.
export type WheelAction = "next" | "prev" | "scroll" | "nothing";

// Where the book is, for the wheel.
export interface WheelPlace {
	scrolled: boolean; // Move: Scroll?
	atTop: boolean; // scrolling: at the top of the section
	atBottom: boolean; // scrolling: at the bottom of the section
}

interface Roll {
	down: boolean; // rolling down (toward the end of the book)?
	startedAtEdge: boolean; // scrolling: did it start at the bottom (down) or the top (up)?
	done: boolean; // this roll already turned, or it started during the pause
}

// Remembers the rolls of one tab.
export class WheelRolls {
	private lastWheel = -Infinity;
	private lastTurn = -Infinity;
	private roll: Roll | null = null;

	// One wheel event: "now" in milliseconds, "deltaY" > 0 = down.
	decide(now: number, deltaY: number, place: WheelPlace): WheelAction {
		if (deltaY === 0) return place.scrolled ? "scroll" : "nothing";
		const down = deltaY > 0;
		const newRoll = this.roll === null || this.roll.down !== down || now - this.lastWheel >= ROLL_GAP_MS;
		this.lastWheel = now;
		if (newRoll) {
			this.roll = {
				down,
				startedAtEdge: down ? place.atBottom : place.atTop,
				// A roll that starts during the pause does nothing at all, to its end.
				done: now - this.lastTurn < WHEEL_PAUSE_MS,
			};
		}
		const roll = this.roll as Roll;
		if (roll.done) return "nothing";
		const turn: WheelAction = down ? "next" : "prev";
		if (!place.scrolled) {
			// Turning pages: one page per roll.
			roll.done = true;
			this.lastTurn = now;
			return turn;
		}
		// Scrolling: the wheel scrolls inside the section. Only a roll that STARTS at the bottom
		// (or the top, rolling up) goes on to the next (previous) section: the roll that brought
		// you to the bottom stops there, and "one more roll" goes on (spec §4.2).
		const atEdge = down ? place.atBottom : place.atTop;
		if (roll.startedAtEdge && atEdge) {
			roll.done = true;
			this.lastTurn = now;
			return turn;
		}
		return "scroll";
	}
}

// --- The Progress line (spec §4.3) ---

// The % on the Progress line: how far into the whole book, rounded down, so 100% shows only
// at the very end. ("fraction" never quite reaches 1 on the last page, so the end is told apart.)
export function progressPercent(fraction: number, atEnd: boolean): number {
	if (atEnd) return 100;
	const percent = Math.floor(clampFraction(fraction) * 100);
	return Math.min(percent, 99);
}

// The bar's length (0–1).
export function barFraction(fraction: number, atEnd: boolean): number {
	return atEnd ? 1 : clampFraction(fraction);
}

// A number from 0 to 1 (anything else, like "not a number", becomes 0).
export function clampFraction(fraction: number): number {
	if (!Number.isFinite(fraction)) return 0;
	return Math.min(1, Math.max(0, fraction));
}

// A chapter's name from the book's contents list, on one line. null: no name.
export function chapterName(label: unknown): string | null {
	if (typeof label !== "string") return null;
	const name = label.replace(/\s+/g, " ").trim();
	return name === "" ? null : name;
}
