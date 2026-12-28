// The "Tick all shown" / "Untick all shown" button (release 1.14.1, spec §7), for Import and the
// Audio… box. What a click does is tick-all.ts's rule; this only draws it.
//
// Both words stand in the same place and only one can be seen, so the button is always as wide as the
// longer one and nothing beside it moves.

import { TEXTS } from "../texts";
import type { TickAllKind } from "./tick-all";

export class TickAllButton {
	private readonly button: HTMLButtonElement;
	private readonly tickEl: HTMLElement;
	private readonly untickEl: HTMLElement;

	constructor(parent: HTMLElement, cls: string, clicked: () => void) {
		this.button = parent.createEl("button", { cls: `ob-reader-tick-all ${cls}` });
		const words = this.button.createSpan({ cls: "ob-reader-tick-all-words" });
		this.tickEl = words.createSpan({ text: TEXTS.tickAllShown });
		this.untickEl = words.createSpan({ text: TEXTS.untickAllShown });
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
