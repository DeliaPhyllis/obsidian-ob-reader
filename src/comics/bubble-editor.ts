// Fixing a Bubble in place (stage 4, spec §10.1; "editing in place", 就地编辑): a comic page's Bubble
// in the Reader turns into a small text box, and back after Enter, a click outside, or Esc.
//
//   ┌──────────────────────────────────────┐
//   │ I'M GONNA FIND HIM, MJ.              │   ← the text box: Enter or a click outside saves, Esc cancels,
//   └──────────────────────────────────────┘     Shift+Enter is a new line, empty deletes
//   [↑] [↓]                                    ← move the Bubble in the reading order
//                                                 (Shift + click: to the top / the bottom)
//
// This file only draws the box and listens to its keys and to clicks outside it; the Reader saves (reader-view.ts).

import { setIcon, setTooltip } from "obsidian";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";

export interface BubbleEditorActions {
	save: (text: string) => void; // Enter (or ✎ on another Bubble): the text in the box
	clickOutside: (text: string) => void; // a click anywhere outside the box: the text in the box
	cancel: () => void; // Esc
	// ↑ ↓ with the text in the box; "toEnd": Shift was held, so to the top / the bottom (release
	// 1.8.1). A new Bubble's box moves too (the Reader saves nothing before Enter).
	move: (text: string, step: -1 | 1, toEnd: boolean) => void;
	canMove: { up: boolean; down: boolean };
}

// A mouse that moved further than this (in px) between press and release was a drag, not a click.
const DRAG_DISTANCE = 5;

export interface BubbleEditor {
	el: HTMLElement;
	text: () => string; // what's in the box now
}

// Draw the box in "parent" with "text" in it, and put the cursor at its end.
export function drawBubbleEditor(parent: HTMLElement, text: string, actions: BubbleEditorActions): BubbleEditor {
	const el = parent.createDiv({ cls: "ob-reader-bubble-editor" });
	const box = el.createEl("textarea", { cls: "ob-reader-bubble-box" });
	box.value = text;
	box.placeholder = TEXTS.comicEditPlaceholder;
	box.rows = Math.max(2, Math.ceil(text.length / 40));
	box.addEventListener("keydown", (event) => {
		// While an input method (输入法) is still choosing characters, Enter is for it, not for us.
		if (event.isComposing) return;
		if (event.key === "Enter" && !event.shiftKey) {
			event.preventDefault();
			event.stopPropagation();
			actions.save(box.value);
		} else if (event.key === "Escape") {
			event.preventDefault();
			event.stopPropagation();
			actions.cancel();
		}
	});

	const row = el.createDiv({ cls: "ob-reader-bubble-moves" });
	const button = (icon: string, help: string, step: -1 | 1, enabled: boolean) => {
		const buttonEl = row.createEl("button", { cls: "ob-reader-bubble-move" });
		setIcon(buttonEl, icon);
		setTooltip(buttonEl, help);
		buttonEl.disabled = !enabled;
		// Keep the focus in the text box (a mousedown on a button would take it).
		buttonEl.addEventListener("mousedown", (event) => event.preventDefault());
		buttonEl.onClickEvent((event) => actions.move(box.value, step, event.shiftKey));
	};
	button(ICONS.moveUp, TEXTS.comicMoveUp, -1, actions.canMove.up);
	button(ICONS.moveDown, TEXTS.comicMoveDown, 1, actions.canMove.down);

	window.setTimeout(() => {
		box.focus();
		box.setSelectionRange(box.value.length, box.value.length);
	}, 0);
	listenOutside(el, () => actions.clickOutside(box.value));
	return { el, text: () => box.value };
}

// Call "onClick" after a click outside "el". Not for scrolling, not for a drag (the zoomed picture, the
// drag line), and not when you select text in the box and let the mouse go outside it.
// It waits until the click has done its own work (a Word card, the next page, another ✎), because the
// page is drawn again after a save, and what you clicked would be gone. The listeners go when "el" is gone.
function listenOutside(el: HTMLElement, onClick: () => void): void {
	const doc = el.ownerDocument;
	let press: { x: number; y: number } | null = null; // where the mouse went down, if outside
	const isOutside = (event: Event) => !event.composedPath().includes(el);
	const stopWhenGone = () => {
		if (el.isConnected) return false;
		doc.removeEventListener("pointerdown", onDown, true);
		doc.removeEventListener("click", onUp, true);
		return true;
	};
	const onDown = (event: PointerEvent) => {
		if (stopWhenGone()) return;
		press = isOutside(event) ? { x: event.clientX, y: event.clientY } : null;
	};
	const onUp = (event: MouseEvent) => {
		if (stopWhenGone()) return;
		const from = press;
		press = null;
		if (!from || !isOutside(event)) return;
		if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > DRAG_DISTANCE) return;
		window.setTimeout(onClick, 0);
	};
	doc.addEventListener("pointerdown", onDown, true);
	doc.addEventListener("click", onUp, true);
}
