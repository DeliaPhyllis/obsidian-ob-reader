// The Vocabulary page's Status box (stage 5 step 2, spec §4.2): a drop-down with checkboxes (复选框),
// because a normal drop-down can only have one choice.
//
//   [Status: Learning ▾]
//   ┌───────────────────────┐
//   │ [All Learning] [All]  │   two shortcuts: they tick those Statuses, and no others;
//   │                       │   a second click unticks them (release 1.14.1)
//   │ ☑ Learning 1      341 │   each Status with its number of Words in the chosen language
//   │ ☑ Learning 2        0 │
//   │ …                     │
//   └───────────────────────┘
//
// It stays open while you tick; the list under it changes at once. A click outside, Esc, or a click
// on the box itself closes it: that's HeaderPanel (views/plain-panels.ts), the same small panel as ☰
// in Plain view. Here it opens under the box, from the box's left edge.

import type { SavedStatus } from "../words/vocabulary";
import { HeaderPanel } from "../views/plain-panels";
import { LEARNING_STATUSES, LIST_STATUSES, shortcutTicks, tickedSummary, withTick } from "./word-list";
import { TEXTS } from "../texts";

export interface StatusBoxFacts {
	ticked: () => readonly SavedStatus[];
	counts: () => Record<SavedStatus, number>;
	choose: (statuses: SavedStatus[]) => void;
}

export class StatusBox {
	private readonly button: HTMLButtonElement;
	private readonly panel: HeaderPanel;
	// The open panel's checkboxes and numbers, so refresh() can bring them up to date in place.
	private lines = new Map<SavedStatus, { tick: HTMLInputElement; count: HTMLElement }>();

	constructor(
		parent: HTMLElement,
		private readonly facts: StatusBoxFacts,
	) {
		const place = parent.createDiv({ cls: "ob-reader-vocabulary-status" });
		this.button = place.createEl("button", {
			cls: "dropdown ob-reader-vocabulary-status-button ob-reader-page-filter",
			attr: { "aria-haspopup": "true" },
		});
		this.panel = new HeaderPanel(place, this.button, (panelEl) => this.draw(panelEl));
		this.button.addEventListener("click", () => this.panel.toggle());
	}

	close(): void {
		this.panel.close();
	}

	// Did this press on the page close the open box? (Release 1.14.1: then it doesn't unselect the Word.)
	wasClosedBy(press: PointerEvent): boolean {
		return this.panel.wasClosedBy(press);
	}

	// The closed box's words, and the ticks and numbers if it's open.
	refresh(): void {
		const ticked = this.facts.ticked();
		this.button.setText(TEXTS.vocabularyStatusBox(this.summary()));
		this.button.toggleClass("is-chosen", ticked.length < LIST_STATUSES.length);
		if (!this.panel.isOpen) return;
		const counts = this.facts.counts();
		for (const [status, line] of this.lines) {
			line.tick.checked = ticked.includes(status);
			line.count.setText(TEXTS.vocabularyNumber(counts[status]));
		}
	}

	private summary(): string {
		const summary = tickedSummary(this.facts.ticked());
		if (summary.kind === "one") return TEXTS.statusNames[summary.status];
		if (summary.kind === "some") return TEXTS.vocabularyStatuses(summary.count);
		return { none: TEXTS.vocabularyNoneTicked, learning: TEXTS.vocabularyLearning, all: TEXTS.vocabularyAll }[summary.kind];
	}

	private draw(panelEl: HTMLElement): void {
		panelEl.addClass("ob-reader-vocabulary-status-panel");
		const shortcuts = panelEl.createDiv({ cls: "ob-reader-vocabulary-status-shortcuts" });
		const shortcut = (text: string, statuses: readonly SavedStatus[]) =>
			shortcuts.createEl("button", { text }).addEventListener("click", () => this.facts.choose(shortcutTicks(this.facts.ticked(), statuses)));
		shortcut(TEXTS.vocabularyAllLearning, LEARNING_STATUSES);
		shortcut(TEXTS.vocabularyAll, LIST_STATUSES);

		this.lines.clear();
		for (const status of LIST_STATUSES) {
			const line = panelEl.createEl("label", { cls: `ob-reader-vocabulary-status-line is-status-${status}` });
			const tick = line.createEl("input", { type: "checkbox" });
			tick.addEventListener("change", () => this.facts.choose(withTick(this.facts.ticked(), status, tick.checked)));
			line.createSpan({ cls: "ob-reader-vocabulary-status-name", text: TEXTS.statusNames[status] });
			this.lines.set(status, { tick, count: line.createSpan({ cls: "ob-reader-vocabulary-status-count" }) });
		}
		this.refresh();

		// In a narrow tab, a box at the right side opens to the left, so it isn't cut off.
		const page = this.button.closest(".view-content")?.getBoundingClientRect();
		const left = this.button.getBoundingClientRect().left;
		panelEl.toggleClass("opens-left", page !== undefined && left + panelEl.offsetWidth > page.right);
	}
}
