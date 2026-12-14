// The 📝 button by words you selected (stage 4.8 spec §3.1): a small button just above the end of
// the selection (below it when there's no room above). A click opens the floating box.
// It goes away when the selection does, when you turn a page, or after 📝 (the view says when).
//
// Where: "position: fixed" in the window the tab is in (a popout window has its own), from the
// selection's place on screen (books/foliate.ts rectOnScreen, pdf/pdf-tab.ts). It stays inside the
// tab ("area": the tab's own place on screen).

import { setIcon } from "obsidian";
import type { ScreenRect } from "../books/foliate";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";

const SIZE = 28; // the button's width and height, in pixels (styles.css .ob-reader-select-button)
const GAP = 4;

export class SelectButton {
	private buttonEl: HTMLElement | null = null;
	private onClick: (() => void) | null = null;

	// Show the button by "rect" (the selection), kept inside "area" (the tab). Shown already: it moves.
	show(doc: Document, rect: ScreenRect, area: ScreenRect, onClick: () => void): void {
		// The words are out of the tab: no button. Above or below (scrolled away), or left or right (in
		// Turn pages, a page you turned past stays just beside the tab, with its selection).
		if (rect.bottom < area.top || rect.top > area.bottom || rect.right < area.left || rect.left > area.right) {
			this.hide();
			return;
		}
		let button = this.buttonEl;
		if (!button || button.ownerDocument !== doc) {
			this.hide();
			button = doc.body.createEl("button", {
				cls: "clickable-icon ob-reader-select-button",
				attr: { "aria-label": TEXTS.excerptButton },
			});
			setIcon(button, ICONS.excerptNote);
			// It acts as soon as the mouse button goes down (not on "click"): pressing it can make the
			// book's page say its selection changed, and the button must not be gone before the click
			// arrives. preventDefault: the press doesn't clear the selection or take the focus.
			button.addEventListener("pointerdown", (event) => {
				if (event.button !== 0) return;
				event.preventDefault();
				event.stopPropagation();
				const click = this.onClick;
				this.hide();
				try {
					click?.();
				} catch (error) {
					console.error("Ob Reader: 📝 couldn't open the box", error);
				}
			});
			this.buttonEl = button;
		}
		// After the button is made: making a new one first clears the old one, and its action.
		this.onClick = onClick;
		const above = rect.top - SIZE - GAP;
		const top = above >= area.top ? above : Math.min(rect.bottom + GAP, area.bottom - SIZE);
		const left = Math.min(Math.max(rect.right - SIZE / 2, area.left), area.right - SIZE);
		button.setCssStyles({ left: `${Math.round(left)}px`, top: `${Math.round(top)}px` });
	}

	isShown(): boolean {
		return this.buttonEl !== null;
	}

	hide(): void {
		this.buttonEl?.remove();
		this.buttonEl = null;
		this.onClick = null;
	}
}
