// The line under a book in Plain view (spec §3, §4.3):
//   [←]        Chapter III. A Caucus-Race · 31%        [→]
//              ███████████░░░░░░░░░░░░░░░░░░
// ← and → turn pages (grey at the very start and end). The bar shows how far into the whole
// book you are; a click or a drag on it jumps there.
// A comic (spec §8.4): "Page 7 of 30" or "Pages 6–7 of 30", the bar counting every page the
// same. In a comic that reads right to left, ← is the next page and the bar fills from the right.
// Step 10 (spec §8.5): a click on a comic's "Page 7 of 30" turns it into a box, "Page [ 7 ] of 30":
// type a page number and press Enter to go there.
// Stage 2b step 7 (spec §10.3): at the very end of a Shelf book (100%, or a comic's last page), a
// small "✓ Mark as finished" button right after the words. A Finished book shows
// "· ✓ Finished 4 Dec 2026" after the words on every page (the human's choice in build step 7).

import type { BookPlace } from "../books/foliate";
import { barFraction, chapterName, clampFraction, progressPercent } from "../books/plain-moving";
import { comicPageAt, pageBoxDigits, pageFromBox } from "../books/comic-pages";
import { TEXTS } from "../texts";
import { leaveRoomForStatusBar } from "./status-bar-room";

// What the line asks Plain view to do.
export interface ProgressActions {
	prev(): void;
	next(): void;
	jump(fraction: number): void;
	goToPage(page: number): void; // a comic: "go to page", counted from 0
	// The book's Shelf state, asked each time the line is drawn: null = not on the
	// Shelf (no button); else its Finished time ("2026-12-20T21:05"), or null when not Finished.
	shelf(): { finished: string | null } | null;
	markFinished(): void;
}

export class ProgressLine {
	private readonly lineEl: HTMLElement;
	private readonly prevButton: HTMLButtonElement;
	private readonly nextButton: HTMLButtonElement;
	private readonly wordsEl: HTMLElement;
	private readonly barEl: HTMLElement;
	private readonly fillEl: HTMLElement;
	private readonly actions: ProgressActions;
	// The last place the book sent (null: none yet).
	private place: BookPlace | null = null;
	// While you drag on the bar: where the mouse is (0–1). null: not dragging.
	private dragFraction: number | null = null;
	// A comic's "go to page" box while it's open (spec §8.5). null: the words show.
	private pageBox: HTMLInputElement | null = null;

	constructor(parent: HTMLElement, actions: ProgressActions) {
		this.actions = actions;
		const line = parent.createDiv({ cls: "ob-reader-plain-line" });
		this.lineEl = line;
		// The same ← → buttons as the Reader's (v1), with the same words for screen readers.
		// The left button is "before" and the right one "next", the other way round in a comic
		// that reads right to left (draw() sets their words for screen readers).
		this.prevButton = line.createEl("button", { text: "←", cls: "ob-reader-page-button" });
		this.prevButton.setAttr("aria-label", TEXTS.previousPage);
		this.prevButton.onClickEvent(() => (this.rightToLeft() ? this.actions.next() : this.actions.prev()));

		const middle = line.createDiv({ cls: "ob-reader-plain-progress" });
		this.wordsEl = middle.createDiv({ cls: "ob-reader-plain-progress-words" });
		this.wordsEl.addEventListener("click", () => this.openPageBox());
		// The bar: a taller strip you can click (easier to hit), with the thin bar inside.
		this.barEl = middle.createDiv({ cls: "ob-reader-plain-progress-bar" });
		this.barEl.setAttr("aria-label", TEXTS.progressBarHelp);
		const track = this.barEl.createDiv({ cls: "ob-reader-plain-progress-track" });
		this.fillEl = track.createDiv({ cls: "ob-reader-plain-progress-fill" });

		this.nextButton = line.createEl("button", { text: "→", cls: "ob-reader-page-button" });
		this.nextButton.setAttr("aria-label", TEXTS.nextPage);
		this.nextButton.onClickEvent(() => (this.rightToLeft() ? this.actions.prev() : this.actions.next()));

		this.listenToBar();
		this.draw();
	}

	// The book moved: show its new place.
	show(place: BookPlace): void {
		this.place = place;
		this.draw();
	}

	// Something else changed (the book was set Finished on the Shelf, or taken off it): draw again.
	refresh(): void {
		this.draw();
	}

	// Stage 4.5 step 2: where Obsidian's floating status bar covers the line, → moves left of it
	// (views/status-bar-room.ts). Plain view calls this when the window's size changes too.
	clearStatusBar(): void {
		leaveRoomForStatusBar(this.lineEl, "var(--size-4-3)");
	}

	private draw(): void {
		this.clearStatusBar();
		const place = this.place;
		const rightToLeft = this.rightToLeft();
		// Before the first place comes, both buttons are grey. Right to left: ← is "next", so it's
		// grey at the end, and → on the cover.
		const startGrey = place === null || place.atStart;
		const endGrey = place === null || place.atEnd;
		this.prevButton.disabled = rightToLeft ? endGrey : startGrey;
		this.nextButton.disabled = rightToLeft ? startGrey : endGrey;
		this.prevButton.setAttr("aria-label", rightToLeft ? TEXTS.nextPage : TEXTS.previousPage);
		this.nextButton.setAttr("aria-label", rightToLeft ? TEXTS.previousPage : TEXTS.nextPage);
		this.barEl.toggleClass("is-right-to-left", rightToLeft);
		this.barEl.setAttr("aria-label", place?.comic ? TEXTS.comicBarHelp : TEXTS.progressBarHelp);
		// A comic's words can be clicked: "go to page" (spec §8.5). A book's can't.
		this.wordsEl.toggleClass("is-page-link", place?.comic != null);
		if (place?.comic) this.wordsEl.setAttr("aria-label", TEXTS.goToPageHelp);
		else this.wordsEl.removeAttribute("aria-label");
		// While the box is open, the words around it stay (the comic may still move under it).
		if (this.pageBox) return;
		if (this.dragFraction !== null) {
			// While you drag, the % (a comic: the page) follows the mouse; the chapter isn't known yet.
			this.writeWords(this.dragWords(this.dragFraction), null);
			this.setBar(this.dragFraction);
			return;
		}
		if (place === null) {
			this.writeWords("", null);
			this.setBar(0);
			return;
		}
		const words = place.comic
			? TEXTS.comicProgress(place.comic.shown, place.comic.total)
			: TEXTS.progressLine(chapterName(place.chapter), progressPercent(place.fraction, place.atEnd));
		this.writeWords(words, this.actions.shelf(), place.atEnd);
		this.setBar(place.comic ? place.fraction : barFraction(place.fraction, place.atEnd));
	}

	// The middle words (spec §10.3). A Finished Shelf book: "· ✓ Finished 4 Dec 2026" after them, on
	// every page. A Shelf book not Finished, at the very end ("atEnd"): the "✓ Mark as finished"
	// button. "shelf" null: neither (not a Shelf book, or while you drag on the bar).
	private writeWords(words: string, shelf: { finished: string | null } | null, atEnd = false): void {
		this.wordsEl.empty();
		const finished = shelf?.finished ?? null;
		const button = atEnd && shelf !== null && finished === null;
		// With a button, the words and the button sit side by side; a long chapter name ends in "…"
		// but the button always shows.
		this.wordsEl.toggleClass("has-button", button);
		const text = finished === null ? words : TEXTS.joined([words, TEXTS.finishedOn(TEXTS.fullDay(finished.slice(0, 10)))]);
		this.wordsEl.createSpan({ cls: "ob-reader-plain-progress-text", text });
		if (!button) return;
		const markButton = this.wordsEl.createEl("button", { cls: "ob-reader-mark-finished", text: TEXTS.markAsFinished });
		markButton.addEventListener("click", (event) => {
			event.stopPropagation(); // not a click on a comic's words ("go to page")
			this.actions.markFinished();
			this.draw();
		});
	}

	// Does the book on screen read right to left (a manga, spec §8.3)?
	private rightToLeft(): boolean {
		return this.place?.comic?.rightToLeft === true;
	}

	// The words while you drag on the bar (or right after you let go): the % of a book, or the
	// page (comic) there.
	private dragWords(fraction: number): string {
		const comic = this.place?.comic;
		if (!comic) return TEXTS.progressLine(null, progressPercent(fraction, false));
		const page = comicPageAt(fraction, comic.total);
		return TEXTS.comicProgress({ first: page, last: page }, comic.total);
	}

	// --- Go to page (spec §8.5) ---

	// A click on a comic's words: "Page [ 7 ] of 30", the box showing the first page on screen,
	// selected, so typing replaces it.
	private openPageBox(): void {
		const comic = this.place?.comic;
		if (!comic || this.pageBox) return;
		const total = comic.total;
		this.wordsEl.empty();
		this.wordsEl.removeClass("has-button");
		this.wordsEl.addClass("is-editing");
		this.wordsEl.removeAttribute("aria-label"); // no hover hint over the box
		this.wordsEl.appendText(`${TEXTS.pageBoxBefore} `);
		const box = this.wordsEl.createEl("input", { type: "text", cls: "ob-reader-page-box" });
		// "numeric": a touch keyboard shows digits. It doesn't stop letters, so "input" below does.
		box.inputMode = "numeric";
		box.size = Math.max(2, String(total).length);
		box.value = String(comic.shown.first + 1);
		box.setAttr("aria-label", TEXTS.pageBoxHelp);
		this.wordsEl.appendText(` ${TEXTS.pageBoxAfter(total)}`);
		this.pageBox = box;
		// Anything that isn't a digit is taken out at once, typed or pasted ("p. 12" → "12"), so it
		// never shows.
		box.addEventListener("input", () => {
			const digits = pageBoxDigits(box.value);
			if (digits !== box.value) box.value = digits;
		});
		box.addEventListener("keydown", (event) => {
			if (event.key === "Enter") {
				event.preventDefault();
				const page = pageFromBox(box.value, total);
				if (page === null) return; // an empty box: nothing happens, the box stays open
				this.closePageBox();
				// Show the new page at once; the comic's own place follows when it gets there.
				this.writeWords(TEXTS.comicProgress({ first: page, last: page }, total), null);
				this.actions.goToPage(page);
			} else if (event.key === "Escape") {
				event.preventDefault();
				event.stopPropagation(); // Esc closes only the box
				this.closePageBox();
			}
		});
		// A click outside (anything that takes the cursor away from the box) cancels.
		box.addEventListener("blur", () => this.closePageBox());
		box.focus();
		box.select();
	}

	// The box closes (Enter, Esc, a click outside): the words show again.
	private closePageBox(): void {
		if (!this.pageBox) return;
		this.pageBox = null;
		this.wordsEl.removeClass("is-editing");
		this.draw();
	}

	// The bar's length goes to styles.css as a CSS variable (变量).
	private setBar(fraction: number): void {
		this.fillEl.setCssProps({ "--ob-reader-progress": `${fraction * 100}%` });
	}

	// A click or a drag on the bar. "Pointer capture" (指针捕获): once you press on the bar,
	// the bar keeps getting the mouse's moves, even outside it, until you let go.
	// The jump happens when you let go.
	private listenToBar(): void {
		// Right to left, the bar starts at the right end.
		const fractionAt = (event: PointerEvent) => {
			const rect = this.barEl.getBoundingClientRect();
			if (rect.width <= 0) return 0;
			const fromLeft = clampFraction((event.clientX - rect.left) / rect.width);
			return this.rightToLeft() ? 1 - fromLeft : fromLeft;
		};
		this.barEl.addEventListener("pointerdown", (event) => {
			if (event.button !== 0 || this.place === null) return;
			this.barEl.setPointerCapture(event.pointerId);
			this.dragFraction = fractionAt(event);
			this.draw();
		});
		this.barEl.addEventListener("pointermove", (event) => {
			if (this.dragFraction === null) return;
			this.dragFraction = fractionAt(event);
			this.draw();
		});
		this.barEl.addEventListener("pointerup", (event) => {
			if (this.dragFraction === null) return;
			const fraction = fractionAt(event);
			this.dragFraction = null;
			// Show the new place at once; the book's own place follows when it gets there.
			this.writeWords(this.dragWords(fraction), null);
			this.setBar(fraction);
			this.actions.jump(fraction);
		});
		// The drag was stopped some other way (the window lost the mouse): no jump.
		this.barEl.addEventListener("lostpointercapture", () => {
			if (this.dragFraction === null) return;
			this.dragFraction = null;
			this.draw();
		});
	}
}
