// The end page of a quick review (release 1.15.0 step 3, spec §8): each Word with its marks and its next
// Status. You tick the Words that move up; nothing moves by itself.
//
//   Review finished                                             Score 20.5 / 23
//   ───────────────────────────────────────────────────────────────────────────
//   ☐ tired      ✓ ✓      adj. 疲倦的             Learning 1 → Learning 2
//   ☑ stiff      × ✓ ✓    adj. 坚硬的             Learning 2 → Learning 3
//   ───────────────────────────────────────────────────────────────────────────
//   [Tick all]                          [Back to the list] [Move up 1 Word]
//
// The Status is always the one the Word has NOW. One that became Known, Ignored or New elsewhere meanwhile
// has no tick box; its Status stands there. The marks and the score are gone when this page closes.

import { setIcon, setTooltip } from "obsidian";
import { ICONS } from "../icons";
import type { LanguageRecord } from "../language-records";
import type ObReaderPlugin from "../main";
import { type TickAll, tickAll } from "../shelf/tick-all";
import { TickAllButton } from "../shelf/tick-all-button";
import { TEXTS } from "../texts";
import { articleOf } from "../vocabulary-page/articles";
import { TOOLTIP_DELAY_MS } from "../views/tooltips";
import { nextStatus } from "../words/statuses";
import type { Mark, ReviewSession, WordResult } from "./review-session";
import { meaningsText } from "./review-words";

export class ReviewEnd {
	private readonly results: readonly WordResult[];
	private readonly linesEl: HTMLElement;
	private readonly tickAllButton: TickAllButton;
	private readonly moveUpButton: HTMLButtonElement;
	private ticked: ReadonlySet<string> = new Set();
	private drawnStatuses = ""; // the Words' Statuses in the lines on the screen

	constructor(
		private readonly plugin: ObReaderPlugin,
		parent: HTMLElement,
		private readonly language: LanguageRecord,
		session: ReviewSession,
		closed: () => void,
	) {
		this.results = session.results();
		const { points, questions } = session.score();
		const el = parent.createDiv({ cls: "ob-reader-review-end" });
		const head = el.createDiv({ cls: "ob-reader-review-end-head" });
		head.createDiv({ cls: "ob-reader-review-end-title", text: TEXTS.reviewFinished });
		head.createDiv({ cls: "ob-reader-review-score", text: TEXTS.reviewScore(points, questions) });
		this.linesEl = el.createDiv();

		const actions = el.createDiv({ cls: "ob-reader-review-end-actions" });
		this.tickAllButton = new TickAllButton(
			actions,
			"ob-reader-page-toggle",
			() => {
				this.ticked = this.tickAll().ticks;
				this.drawLines();
			},
			{ tick: TEXTS.tickAll, untick: TEXTS.untickAll },
		);
		const right = actions.createDiv({ cls: "ob-reader-page-row-group ob-reader-page-row-end" });
		right.createEl("button", { cls: "ob-reader-page-toggle", text: TEXTS.reviewBack }).addEventListener("click", closed);
		this.moveUpButton = right.createEl("button", { cls: "mod-cta ob-reader-review-move-up" });
		this.moveUpButton.addEventListener("click", () => {
			this.plugin.moveWordsUp([...this.ticked], this.language);
			closed();
		});
		this.drawLines();
	}

	// Something changed in Ob Reader: draw the lines again, but only when one of these Words has another Status.
	bringUpToDate(): void {
		if (this.statuses() !== this.drawnStatuses) this.drawLines();
	}

	private statuses(): string {
		return this.results.map(({ word }) => this.plugin.statusOf(word.word, this.language)).join();
	}

	// The Words that can move up.
	private movable(): string[] {
		return this.results
			.map(({ word }) => word.word)
			.filter((word) => nextStatus(this.plugin.statusOf(word, this.language)) !== null);
	}

	private tickAll(): TickAll {
		return tickAll(this.movable(), this.ticked);
	}

	private drawLines(): void {
		this.drawnStatuses = this.statuses();
		const movable = this.movable();
		this.ticked = new Set(movable.filter((word) => this.ticked.has(word)));
		this.linesEl.empty();
		for (const result of this.results) this.drawLine(result);
		this.showButtons();
	}

	private drawLine({ word, marks }: WordResult): void {
		const status = this.plugin.statusOf(word.word, this.language);
		const next = nextStatus(status);
		// A <label>: a click anywhere on the line ticks its box, as in Import.
		const line = this.linesEl.createEl(next === null ? "div" : "label", { cls: "ob-reader-review-line" });
		if (next !== null) {
			const tick = line.createEl("input", { type: "checkbox" });
			tick.checked = this.ticked.has(word.word);
			tick.addEventListener("change", () => {
				const ticks = new Set(this.ticked);
				if (tick.checked) ticks.add(word.word);
				else ticks.delete(word.word);
				this.ticked = ticks;
				this.showButtons();
			});
		}
		const name = line.createSpan({ cls: "ob-reader-review-line-word" });
		const entry = this.plugin.lookUp(word.word, this.language);
		const article = articleOf(word.meanings, entry, this.language.dictionary.meaningShape);
		name.createSpan({ cls: "ob-reader-review-article", text: article });
		name.createSpan({ text: word.shown });
		const marksEl = line.createSpan({ cls: "ob-reader-review-line-marks" });
		for (const mark of marks) drawMark(marksEl.createSpan({ cls: `is-${mark}` }), mark);
		const meanings = line.createSpan({ cls: "ob-reader-review-line-meanings", text: meaningsText(word) });
		if (word.meanings.length > 0) setTooltip(meanings, word.meanings.join("\n"), { delay: TOOLTIP_DELAY_MS });
		const names = TEXTS.statusNames;
		line.createSpan({
			cls: "ob-reader-review-line-status",
			text: next === null ? names[status] : `${names[status]} → ${names[next]}`,
		});
	}

	private showButtons(): void {
		this.tickAllButton.show(this.tickAll().kind);
		this.moveUpButton.setText(TEXTS.reviewMoveUp(this.ticked.size));
		this.moveUpButton.disabled = this.ticked.size === 0;
	}
}

// ✓, ⍻ or ×.
export function drawMark(el: HTMLElement, mark: Mark): void {
	if (mark === "half") el.setText("⍻");
	else setIcon(el, mark === "right" ? ICONS.reviewRight : ICONS.reviewWrong);
}
