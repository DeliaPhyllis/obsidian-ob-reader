// Stage 4.1, step 1 (stage 4.1 spec §2–§4): "When a page is read", a setting in Settings → Comics
// in the Reader. It decides WHETHER a comic page that isn't in the Comic text file is sent to the
// engine; HOW it's read doesn't change. No Obsidian here, so it can be tested (tests/read-when.test.ts).
//
// - "click": only when you click Read this page or Read all pages (按需, on demand). At first.
// - "next":  the page you open is read, then the next one quietly (1.5.0's way).
// - "whole": the page you open is read; opening a comic also starts "Read all pages" by itself.

export type ReadWhen = "click" | "next" | "whole";
export const READ_WHEN_CHOICES: readonly ReadWhen[] = ["click", "next", "whole"];

// Whatever is in data.json → a choice. Missing (a data.json from 1.5.0) or unknown → "click".
export function readWhenFrom(saved: unknown): ReadWhen {
	return READ_WHEN_CHOICES.find((choice) => choice === saved) ?? "click";
}

// What the Reader does around a page, for a choice. "opening": the comic was just opened in the
// Reader (not a page turned, and not the comic file changing while it's open).
export interface PagePlan {
	read: boolean; // an unread page is read at once (else: wait for a click)
	readAhead: boolean; // after a page shows, the next page is read quietly
	readAll: boolean; // "Read all pages" starts by itself
}

export function pagePlan(choice: ReadWhen, opening: boolean): PagePlan {
	switch (choice) {
		case "click":
			return { read: false, readAhead: false, readAll: false };
		case "next":
			return { read: true, readAhead: true, readAll: false };
		case "whole":
			return { read: true, readAhead: false, readAll: opening };
	}
}

// "Read all pages" from a page (from 0): that page first, so the page on screen shows soonest, then
// the others from the start. No "first", or one outside the comic: from the start.
export function readAllOrder(pages: number, first?: number): number[] {
	const all = Array.from({ length: pages }, (_, index) => index);
	if (first === undefined || first < 0 || first >= pages) return all;
	return [first, ...all.filter((index) => index !== first)];
}
