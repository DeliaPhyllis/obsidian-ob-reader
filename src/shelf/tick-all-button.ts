// The "Tick all shown" / "Untick all shown" button (release 1.14.1, spec §7), for Import and the
// Audio… box; with its own words ("Tick all") for a quick review's end page and its kinds of question
// (release 1.15.0), where nothing is ever filtered out. What a click does is tick-all.ts's rule; this only draws it.
//
// Both words stand in the same place and only one can be seen, so the button is always as wide as the
// longer one and nothing beside it moves.

import { TEXTS } from "../texts";
import type { TickAllKind } from "./tick-all";

export class TickAllButton {
	private readonly button: HTMLButtonElement;
	private readonly tickEl: HTMLElement;
	private readonly untickEl: HTMLElement;

	constructor(
		parent: HTMLElement,
		cls: string,
		clicked: () => void,
		texts: { tick: string; untick: string } = { tick: TEXTS.tickAllShown, untick: TEXTS.untickAllShown },
	) {
		this.button = parent.createEl("button", { cls: `ob-reader-tick-all ${cls}` });
		const words = this.button.createSpan({ cls: "ob-reader-tick-all-words" });
		this.tickEl = words.createSpan({ text: texts.tick });
		this.untickEl = words.createSpan({ text: texts.untick });
		this.button.addEventListener("click", clicked);
		this.show("nothing");
	}

	// What a click does now. "nothing": grey, "Tick all shown".
	show(kind: TickAllKind): void {
		this.tickEl.toggleClass("is-off", kind === "untick");
		this.untickEl.toggleClass("is-off", kind !== "untick");
		this.button.disabled = kind === "nothing";
	}
}
