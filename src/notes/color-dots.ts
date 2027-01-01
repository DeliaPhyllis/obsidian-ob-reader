// The four color dots (圆点, stage 4.9 spec §7): a row of dots, one for each highlight color; the chosen
// one has a ring. Used by the floating box (note-box.ts) and by the small box of a
// Painted highlight (highlight-box.ts). The colors come from the one list in highlight-colors.ts.

import { TEXTS } from "../texts";
import { HIGHLIGHT_COLORS, type HighlightColor } from "./highlight-colors";

export class ColorDots {
	readonly el: HTMLElement;
	private readonly dots = new Map<HighlightColor, HTMLButtonElement>();
	private color: HighlightColor;

	// "picked" is called after every click on a dot, also on the one that is chosen already.
	constructor(parentEl: HTMLElement, chosen: HighlightColor, picked: (color: HighlightColor) => void) {
		this.color = chosen;
		this.el = parentEl.createDiv({ cls: "ob-reader-color-dots" });
		for (const { name, color } of HIGHLIGHT_COLORS) {
			const dot = this.el.createEl("button", { cls: "ob-reader-color-dot", attr: { "aria-label": TEXTS.highlightColorNames[name] } });
			dot.setCssProps({ "--ob-reader-dot-color": color });
			dot.addEventListener("click", () => {
				this.choose(name);
				picked(name);
			});
			this.dots.set(name, dot);
		}
		this.choose(chosen);
	}

	get chosen(): HighlightColor {
		return this.color;
	}

	// Move the ring to this color (without calling "picked").
	choose(color: HighlightColor): void {
		this.color = color;
		this.dots.forEach((dot, name) => {
			dot.toggleClass("is-chosen", name === color);
			dot.setAttr("aria-pressed", String(name === color));
		});
	}
}
