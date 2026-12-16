// Fixing a Bubble in place (stage 4, spec §10.1; "editing in place", 就地编辑): a comic page's Bubble
// in the Reader turns into a small text box, and back after Enter or Esc.
//
//   ┌──────────────────────────────────────┐
//   │ I'M GONNA FIND HIM, MJ.              │   ← the text box: Enter saves, Esc cancels,
//   └──────────────────────────────────────┘     Shift+Enter is a new line, empty deletes
//   [↑] [↓]                                    ← move the Bubble in the reading order
//                                                 (Shift + click: to the top / the bottom)
//
// This file only draws the box and listens to its keys; the Reader saves (reader-view.ts).

import { setIcon, setTooltip } from "obsidian";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";

export interface BubbleEditorActions {
	save: (text: string) => void; // Enter (or ✎ on another Bubble): the text in the box
	cancel: () => void; // Esc
	// ↑ ↓ with the text in the box; "toEnd": Shift was held, so to the top / the bottom (release
	// 1.8.1). A new Bubble's box moves too (the Reader saves nothing before Enter).
	move: (text: string, step: -1 | 1, toEnd: boolean) => void;
	canMove: { up: boolean; down: boolean };
}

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
	return { el, text: () => box.value };
}
