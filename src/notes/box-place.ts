// Where the small box of a Painted highlight stands (stage 4.9 spec §8.2): just below the line you
// clicked, or above it when there's no room below. It never covers that line and stays inside the
// tab. No Obsidian here, so it can be tested (tests/box-place.test.ts).

import type { ScreenRect } from "../books/foliate.ts";

const GAP = 6; // between the line and the box, in pixels
const EDGE = 8; // between the box and the tab's edge

// The side is chosen once, when the box opens, so the box doesn't jump over the line when one of its
// notes is opened. "height": what the box needs (with room for a note that may be opened). When
// neither side has that much room: the side with more, and the box scrolls.
export function boxSide(line: ScreenRect, area: ScreenRect, height: number): "below" | "above" {
	const below = roomOn("below", line, area);
	return height <= below || below >= roomOn("above", line, area) ? "below" : "above";
}

// How high the box can be on that side.
export function roomOn(side: "below" | "above", line: ScreenRect, area: ScreenRect): number {
	return Math.max(0, side === "below" ? area.bottom - EDGE - line.bottom - GAP : line.top - GAP - area.top - EDGE);
}

// The edge of the box that stands by the line: its top (below the line) or its bottom (above it).
export function edgeByLine(side: "below" | "above", line: ScreenRect): number {
	return side === "below" ? line.bottom + GAP : line.top - GAP;
}

// Its left edge: the middle of the box under the mouse, but inside the tab.
export function boxLeft(x: number, area: ScreenRect, width: number): number {
	return Math.max(area.left + EDGE, Math.min(x - width / 2, area.right - EDGE - width));
}
