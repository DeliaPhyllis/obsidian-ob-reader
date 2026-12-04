// A Book card on the Shelf page (stage 2b, spec §4, §5.2):
//
//   ┌────────┐
//   │EPUB    │ ← type label
//   │ Title  │ ← the Title card (a real cover comes in step 3)
//   │ card   │
//   │55% · 3 h 20 min│ ← the dark strip: Reading progress · Reading time
//   │▬▬▬▬────│ ← the progress bar
//   └────────┘
//   Pride and      ← the title, up to 2 lines
//   Prejudice
//   3 days ago     ← Last read day, grey (nothing when never read)
//
// The card only draws; the Shelf page (shelf-view.ts) says what to do when you click it.

import { setTooltip } from "obsidian";
import type { TFile } from "obsidian";
import type { FileRecord } from "../records/file-records";
import { type BookReading, cardProgress, dayAgo } from "../records/shelf-numbers";
import { readingState } from "../records/shelf";
import { todayString } from "../words/vocabulary";
import { TOOLTIP_DELAY_MS } from "./tooltips";
import { TEXTS } from "../texts";

// What one card shows.
export interface ShelfBook {
	file: TFile;
	record: Readonly<FileRecord>;
	reading: BookReading | null; // from the Reading log; null: never read
	title: string; // the title shown: the file name without its ending (an EPUB's own title in step 3)
}

// The Title card's colour pairs (spec §5.2): dark and quiet, a diagonal gradient (the prototype's).
const TITLE_CARD_COLOURS: [string, string][] = [
	["#3b4a5a", "#26313d"],
	["#4a3b5a", "#2f263d"],
	["#5a4a3b", "#3d3126"],
	["#3b5a4a", "#263d31"],
	["#5a3b45", "#3d262e"],
	["#3b555a", "#263a3d"],
	["#4f5a3b", "#353d26"],
	["#5a3b3b", "#3d2626"],
	["#3b3f5a", "#26293d"],
	["#5a523b", "#3d3726"],
	["#45465a", "#2e2f3d"],
	["#3b5a3e", "#263d29"],
];

// The same book always gets the same colours: a number made from its path picks the pair.
function titleCardColours(path: string): [string, string] {
	let hash = 0;
	for (const char of path) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) | 0;
	return TITLE_CARD_COLOURS[Math.abs(hash) % TITLE_CARD_COLOURS.length] ?? ["#3b4a5a", "#26313d"];
}

// Draw one card into "parent", and return it (the Shelf page adds the clicks).
export function drawBookCard(parent: HTMLElement, book: ShelfBook): HTMLElement {
	const card = parent.createDiv({ cls: "ob-reader-shelf-card" });
	const cover = card.createDiv({ cls: "ob-reader-shelf-cover" });

	// The Title card (标题卡): only the whole title, from the top, up to 6 lines.
	const [from, to] = titleCardColours(book.file.path);
	const titleCard = cover.createDiv({ cls: "ob-reader-shelf-title-card" });
	titleCard.setCssProps({ "--ob-reader-title-card-from": from, "--ob-reader-title-card-to": to });
	titleCard.createDiv({ cls: "ob-reader-shelf-title-card-text", text: book.title });

	cover.createDiv({ cls: "ob-reader-shelf-type", text: TEXTS.bookType(book.file.extension) });

	// The dark strip: "55% · 3 h 20 min" and the bar. No Bookmark and no Reading time: no strip.
	const progress = cardProgress(book.record.plainView);
	const minutes = book.reading?.minutes ?? null;
	if (progress !== null || minutes !== null) {
		const strip = cover.createDiv({ cls: "ob-reader-shelf-strip" });
		const parts: string[] = [];
		if (progress !== null) parts.push(`${progress.percent}%`);
		if (minutes !== null) parts.push(TEXTS.readingTime(minutes));
		strip.createDiv({ cls: "ob-reader-shelf-strip-text", text: TEXTS.joined(parts) });
		if (progress !== null) {
			const bar = strip.createDiv({ cls: "ob-reader-shelf-bar" });
			const fill = bar.createDiv({ cls: "ob-reader-shelf-bar-fill" });
			fill.setCssProps({ "--ob-reader-shelf-fill": `${progress.bar * 100}%` });
		}
	}

	card.createDiv({ cls: "ob-reader-shelf-title", text: book.title });
	const lastDay = book.reading?.lastDay ?? null;
	const ago = lastDay === null ? null : dayAgo(lastDay, todayString());
	if (ago !== null) card.createDiv({ cls: "ob-reader-shelf-day", text: TEXTS.lastRead(ago) });

	// Hover (悬停): the full file name, the Date added and the Reading state. Above the card (your
	// choice: you look at the upper part of the screen), after 0.3 seconds like the Count bar.
	const added = book.record.shelf?.added;
	const state = TEXTS.readingStates[readingState(book.record)];
	setTooltip(card, TEXTS.cardHover(book.file.name, added === undefined ? null : TEXTS.fullDay(added.slice(0, 10)), state), {
		placement: "top",
		delay: TOOLTIP_DELAY_MS,
	});
	return card;
}
