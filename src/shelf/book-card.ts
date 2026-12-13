// A Book card on the Shelf page (stage 2b, spec §4, §5.2):
//
//   ┌────────┐
//   │EPUB  ▼ │ ← type label; the green ribbon flag of a Finished book (an Abandoned one: a pale
//   │        │   cover and an "Abandoned" tag in the top-right corner)
//   │ cover  │ ← the Cover on top of the Title card (step 3); the Title card shows
//   │        │   until the cover comes, and when there's none
//   │55% · 3 h 20 min│ ← the dark strip: Reading progress · Reading time
//   │▬▬▬▬────│ ← the progress bar
//   └────────┘
//   Pride and      ← the title, up to 2 lines
//   Prejudice
//   3 days ago     ← Last read day, grey (nothing when never read)
//
// Stage 4.6 (spec §3): a book Not in this vault (file: null) gets a grey card: paler, with
// "Not in this vault" in the dark strip instead of the progress (no %), and its Reading time under
// it. It never touches a file: everything it shows comes from the record, the Reading log and the
// saved cover.
//
// Stage 3 (spec §11.1): with "Show LWT progress" on, the same strip and day line show the Reader's
// numbers (LWT progress · Learning time, Last studied day); a book with none says "No data".
//
// The card only draws; the Shelf page (shelf-view.ts) says what to do when you click it.

import { setIcon, setTooltip } from "obsidian";
import type { TFile } from "obsidian";
import { type ListBook, fileType } from "./shelf-list";
import { cardNumbers, dayAgo } from "./shelf-numbers";
import { readingState } from "./shelf";
import { todayString } from "../words/vocabulary";
import { TOOLTIP_DELAY_MS } from "../views/tooltips";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";

// What one card shows. From ListBook (the list rules in shelf-list.ts use these): path, record,
// reading (null: never read), and title, the title shown (an EPUB's own title once read, else the
// file name without its ending).
// Stage 4.6: "file" is null for a book Not in this vault (its file is missing): a grey card.
export interface ShelfBook extends ListBook {
	file: TFile | null;
	cover: string | null; // the cover's "blob:" address, if it's ready now (else it comes later: showCover)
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

// Draw one card into "parent", and return it (the Shelf page adds the clicks). "lwt": "Show LWT
// progress" is on.
export function drawBookCard(parent: HTMLElement, book: ShelfBook, lwt = false): HTMLElement {
	const card = parent.createDiv({ cls: "ob-reader-shelf-card" });
	const cover = card.createDiv({ cls: "ob-reader-shelf-cover" });

	// The Title card (标题卡): only the whole title, from the top, up to 6 lines.
	const [from, to] = titleCardColours(book.path);
	const titleCard = cover.createDiv({ cls: "ob-reader-shelf-title-card" });
	titleCard.setCssProps({ "--ob-reader-title-card-from": from, "--ob-reader-title-card-to": to });
	titleCard.createDiv({ cls: "ob-reader-shelf-title-card-text", text: book.title });
	if (book.cover !== null) showCover(card, book.cover, false);

	cover.createDiv({ cls: "ob-reader-shelf-type", text: TEXTS.bookType(book.file?.extension ?? fileType(book.path)) });

	// The Reading state's look (spec §4): Finished = a green ribbon flag (书签角标) with a white ✓,
	// hanging from the cover's top edge; Abandoned = a pale cover with a small "Abandoned" tag.
	// Not started and Reading have no mark.
	const state = readingState(book.record);
	if (state === "finished") setIcon(cover.createDiv({ cls: "ob-reader-shelf-finished" }), ICONS.finished);
	if (state === "abandoned") {
		card.addClass("is-abandoned");
		cover.createDiv({ cls: "ob-reader-shelf-abandoned", text: TEXTS.readingStates.abandoned });
	}

	// The dark strip: "55% · 3 h 20 min" and the bar. No Bookmark and no Reading time: no strip
	// (with "Show LWT progress" on: "No data", so it doesn't look like a bug).
	const { progress, minutes, day: lastDay } = cardNumbers(book.record, book.reading, lwt);
	if (book.file === null) {
		// A grey card (stage 4.6): "Not in this vault", then its Reading time; no % and no bar.
		card.addClass("is-away");
		const strip = cover.createDiv({ cls: "ob-reader-shelf-strip" });
		strip.createDiv({ cls: "ob-reader-shelf-strip-text ob-reader-shelf-away-label", text: TEXTS.notInThisVault });
		if (minutes !== null) strip.createDiv({ cls: "ob-reader-shelf-strip-text", text: TEXTS.readingTime(minutes) });
	} else if (progress !== null || minutes !== null || lwt) {
		const strip = cover.createDiv({ cls: "ob-reader-shelf-strip" });
		const parts: string[] = [];
		if (progress !== null) parts.push(`${progress.percent}%`);
		if (minutes !== null) parts.push(TEXTS.readingTime(minutes));
		if (parts.length === 0) parts.push(TEXTS.noData);
		strip.createDiv({ cls: "ob-reader-shelf-strip-text", text: TEXTS.joined(parts) });
		if (progress !== null) {
			const bar = strip.createDiv({ cls: "ob-reader-shelf-bar" });
			const fill = bar.createDiv({ cls: "ob-reader-shelf-bar-fill" });
			fill.setCssProps({ "--ob-reader-shelf-fill": `${progress.bar * 100}%` });
		}
	}

	card.createDiv({ cls: "ob-reader-shelf-title", text: book.title });
	const ago = lastDay === null ? null : dayAgo(lastDay, todayString());
	if (ago !== null) card.createDiv({ cls: "ob-reader-shelf-day", text: TEXTS.lastRead(ago) });

	// Hover (悬停): the full file name, the Date added and the Reading state (stage 4.6: and a grey
	// card's Where-is-it note on a second line). Above the card (your
	// choice: you look at the upper part of the screen), after 0.3 seconds like the Count bar.
	const added = book.record.shelf?.added;
	const hoverDay = added === undefined ? null : TEXTS.fullDay(added.slice(0, 10));
	const fileName = book.path.slice(book.path.lastIndexOf("/") + 1);
	const note = book.file === null ? book.record.shelf?.away : undefined;
	const hover = TEXTS.cardHover(fileName, hoverDay, TEXTS.readingStates[state]);
	setTooltip(card, note === undefined ? hover : `${hover}\n${TEXTS.awayNote(note)}`, {
		placement: "top",
		delay: TOOLTIP_DELAY_MS,
	});
	return card;
}

// Put a real cover on a card, over its Title card (spec §5.4): under the type label and the strip,
// so they stay on top. "fadeIn": a cover that arrives later fades in gently, instead of popping.
// A picture that can't be shown is taken away again, so the Title card shows (no broken-picture icon).
export function showCover(card: HTMLElement, url: string, fadeIn = true): void {
	const cover = card.querySelector<HTMLElement>(".ob-reader-shelf-cover");
	const titleCard = card.querySelector<HTMLElement>(".ob-reader-shelf-title-card");
	if (cover === null || titleCard === null) return;
	cover.querySelector(".ob-reader-shelf-cover-picture")?.remove();
	const picture = cover.createEl("img", { cls: "ob-reader-shelf-cover-picture", attr: { src: url, alt: "" } });
	if (fadeIn) picture.addClass("ob-reader-shelf-cover-fade");
	picture.addEventListener("error", () => picture.remove());
	titleCard.after(picture);
}
