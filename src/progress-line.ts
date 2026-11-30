// The line under a book in Plain view (spec §3, §4.3):
//   [←]        Chapter III. A Caucus-Race · 31%        [→]
//              ███████████░░░░░░░░░░░░░░░░░░
// ← and → turn pages (grey at the very start and end). The bar shows how far into the whole
// book you are; a click or a drag on it jumps there.

import type { BookPlace } from "./foliate";
import { barFraction, chapterName, clampFraction, progressPercent } from "./plain-moving";
import { TEXTS } from "./texts";

// What the line asks Plain view to do.
export interface ProgressActions {
	prev(): void;
	next(): void;
	jump(fraction: number): void;
}

export class ProgressLine {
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

	constructor(parent: HTMLElement, actions: ProgressActions) {
		this.actions = actions;
		const line = parent.createDiv({ cls: "ob-reader-plain-line" });
		// The same ← → buttons as the Reader's (v1), with the same words for screen readers.
		this.prevButton = line.createEl("button", { text: "←", cls: "ob-reader-page-button" });
		this.prevButton.setAttr("aria-label", TEXTS.previousPage);
		this.prevButton.onClickEvent(() => this.actions.prev());

		const middle = line.createDiv({ cls: "ob-reader-plain-progress" });
		this.wordsEl = middle.createDiv({ cls: "ob-reader-plain-progress-words" });
		// The bar: a taller strip you can click (easier to hit), with the thin bar inside.
		this.barEl = middle.createDiv({ cls: "ob-reader-plain-progress-bar" });
		this.barEl.setAttr("aria-label", TEXTS.progressBarHelp);
		const track = this.barEl.createDiv({ cls: "ob-reader-plain-progress-track" });
		this.fillEl = track.createDiv({ cls: "ob-reader-plain-progress-fill" });

		this.nextButton = line.createEl("button", { text: "→", cls: "ob-reader-page-button" });
		this.nextButton.setAttr("aria-label", TEXTS.nextPage);
		this.nextButton.onClickEvent(() => this.actions.next());

		this.listenToBar();
		this.draw();
	}

	// The book moved: show its new place.
	show(place: BookPlace): void {
		this.place = place;
		this.draw();
	}

	private draw(): void {
		const place = this.place;
		// Before the first place comes, both buttons are grey.
		this.prevButton.disabled = place === null || place.atStart;
		this.nextButton.disabled = place === null || place.atEnd;
		if (this.dragFraction !== null) {
			// While you drag, the % follows the mouse; the chapter isn't known yet.
			this.wordsEl.setText(TEXTS.progressLine(null, progressPercent(this.dragFraction, false)));
			this.setBar(this.dragFraction);
			return;
		}
		if (place === null) {
			this.wordsEl.setText("");
			this.setBar(0);
			return;
		}
		this.wordsEl.setText(TEXTS.progressLine(chapterName(place.chapter), progressPercent(place.fraction, place.atEnd)));
		this.setBar(barFraction(place.fraction, place.atEnd));
	}

	// The bar's length goes to styles.css as a CSS variable (变量).
	private setBar(fraction: number): void {
		this.fillEl.setCssProps({ "--ob-reader-progress": `${fraction * 100}%` });
	}

	// A click or a drag on the bar. "Pointer capture" (指针捕获): once you press on the bar,
	// the bar keeps getting the mouse's moves, even outside it, until you let go.
	// The jump happens when you let go.
	private listenToBar(): void {
		const fractionAt = (event: PointerEvent) => {
			const rect = this.barEl.getBoundingClientRect();
			return rect.width > 0 ? clampFraction((event.clientX - rect.left) / rect.width) : 0;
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
			this.wordsEl.setText(TEXTS.progressLine(null, progressPercent(fraction, false)));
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
