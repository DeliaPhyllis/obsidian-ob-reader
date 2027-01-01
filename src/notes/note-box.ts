// The floating box (浮动框, stage 4.8 spec §4): a small box over the book, near the bottom of the
// tab, where you type your thought for a new Excerpt note or Book note. Not a window that blocks the
// book: you can still turn pages behind it.
//
//   ┌──────────────────────────────────────── ⤢ ✕ ┐
//   │ "the quote's beginning … its end", greyed    │   ← a Book note: the book's Shown name
//   │ ┌──────────────────────────────────────────┐ │
//   │ │ your thought…                            │ │
//   │ └──────────────────────────────────────────┘ │
//   │ ◉ ● ● ●                                [ ✈ ] │   ← the highlight's color (stage 4.9); not in a Book note
//   └──────────────────────────────────────────────┘
//
// One box at a time in a tab ("host"): opening another asks "Discard your note?" first if you typed.
// The same box is used by Plain view, (step 3) the PDF tab and the Page text tab, and the Shelf.

import { type App, Scope, setIcon } from "obsidian";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";
import { ColorDots } from "./color-dots";
import type { HighlightColor } from "./highlight-colors";
import { quoteEnds } from "./note-text";

export interface NoteBoxOptions {
	app: App;
	// What the box is for: the same words (or the same book's Book note) again only puts the cursor
	// back in the box; something else asks "Discard your note?" first (if you typed).
	key: string;
	// The greyed line at the top: the quote (an Excerpt note) or the Shown name (a Book note).
	topLine: string;
	// A Book note needs some text for ✈ (spec §4.2); an Excerpt note may have none.
	needsText: boolean;
	// The color the dots start on (an Excerpt note); null: no dots (a Book note).
	color: HighlightColor | null;
	// ✈ / Ctrl+Enter ("open": false) or ⤢ ("open": true): make the note with what's typed and the
	// chosen color (null: no dots). Gives back
	// true when it was made (the box closes), false when it couldn't be (the box stays, your text too).
	make(thought: string, open: boolean, color: HighlightColor | null): Promise<boolean>;
}

// The box open in each tab (its "host", the tab's content).
const openBoxes = new WeakMap<HTMLElement, NoteBox>();

// Open a box in a tab. Gives back false when you chose "Keep writing" in the box already open there.
// The box for the same words is open already (📝 or the command again): the cursor goes back in it.
export async function openNoteBox(host: HTMLElement, options: NoteBoxOptions): Promise<boolean> {
	const open = openBoxes.get(host);
	if (open && open.isOpen() && open.key === options.key) {
		open.focus();
		return true;
	}
	if (open && open.isOpen() && !(await open.askToClose())) return false;
	const box = new NoteBox(host, options);
	openBoxes.set(host, box);
	return true;
}

// Close the box in a tab at once, without asking (the tab closes or shows another file; spec §4.2:
// Obsidian can't stop a tab closing).
export function closeNoteBox(host: HTMLElement): void {
	openBoxes.get(host)?.close();
	openBoxes.delete(host);
}

class NoteBox {
	private readonly boxEl: HTMLElement;
	private readonly input: HTMLTextAreaElement;
	private readonly sendButton: HTMLButtonElement;
	private readonly askEl: HTMLElement;
	private readonly dots: ColorDots | null;
	private making = false;
	private closed = false;
	// The answer the "Discard your note?" line is waiting for.
	private answer: ((discard: boolean) => void) | null = null;
	// The box's own keys, put in front of Obsidian's while the box has the focus (Obsidian's Ctrl+Enter
	// ticks a checkbox, and Obsidian sees keys before the box does). A Scope is Obsidian's list of keys.
	private readonly scope: Scope;
	private scopePushed = false;

	constructor(
		private readonly host: HTMLElement,
		private readonly options: NoteBoxOptions,
	) {
		host.addClass("ob-reader-note-host");
		const box = host.createDiv({ cls: "ob-reader-note-box" });
		this.boxEl = box;

		const head = box.createDiv({ cls: "ob-reader-note-box-head" });
		const quoteEl = head.createDiv({ cls: "ob-reader-note-box-quote" });
		const { start, end } = quoteEnds(options.topLine);
		quoteEl.createSpan({ cls: "ob-reader-note-box-quote-start", text: start });
		quoteEl.createSpan({ text: end });
		const openFull = head.createEl("button", { cls: "clickable-icon ob-reader-note-box-icon", attr: { "aria-label": TEXTS.noteBoxOpenFull } });
		setIcon(openFull, ICONS.noteOpenFull);
		openFull.addEventListener("click", () => void this.make(true));
		const closeButton = head.createEl("button", { cls: "clickable-icon ob-reader-note-box-icon", attr: { "aria-label": TEXTS.noteBoxClose } });
		setIcon(closeButton, ICONS.noteClose);
		closeButton.addEventListener("click", () => void this.askToClose());

		this.input = box.createEl("textarea", {
			cls: "ob-reader-note-box-input",
			attr: { placeholder: TEXTS.noteBoxPlaceholder, rows: "3", spellcheck: "true" },
		});
		this.input.addEventListener("input", () => this.updateSend());
		this.input.addEventListener("keydown", (event) => this.onKey(event));

		const foot = box.createDiv({ cls: "ob-reader-note-box-foot" });
		// The four dots, at the left. After a click the cursor goes back into your thought.
		this.dots = options.color === null ? null : new ColorDots(foot, options.color, () => this.input.focus());
		this.dots?.el.addEventListener("keydown", (event) => this.onKey(event)); // Esc on a dot, as in your thought
		// "Discard your note?" [Discard] [Keep writing], in the dots' place (hidden until asked).
		this.askEl = foot.createDiv({ cls: "ob-reader-note-box-ask" });
		this.askEl.createSpan({ text: TEXTS.noteDiscardQuestion });
		const discard = this.askEl.createEl("button", { cls: "mod-warning", text: TEXTS.noteDiscard });
		discard.addEventListener("click", () => this.answerAsk(true));
		const keep = this.askEl.createEl("button", { text: TEXTS.noteKeepWriting });
		keep.addEventListener("click", () => this.answerAsk(false));
		this.askEl.hide();
		this.sendButton = foot.createEl("button", { cls: "mod-cta ob-reader-note-box-send", attr: { "aria-label": TEXTS.noteBoxSend } });
		setIcon(this.sendButton, ICONS.noteSend);
		this.sendButton.addEventListener("click", () => void this.make(false));
		// Keys typed in the box are the box's: the book's keys (← →, Space) and Esc don't go on to
		// Obsidian. With Ctrl, Alt or Cmd they do, so Obsidian's own shortcuts still work.
		box.addEventListener("keydown", (event) => {
			if (!event.ctrlKey && !event.altKey && !event.metaKey) event.stopPropagation();
		});
		this.scope = new Scope(options.app.scope);
		this.scope.register(["Mod"], "Enter", () => {
			void this.make(false);
			return false;
		});
		box.addEventListener("focusin", () => this.pushScope());
		box.addEventListener("focusout", (event) => {
			if (!(event.relatedTarget instanceof Node && box.contains(event.relatedTarget))) this.popScope();
		});
		this.updateSend();
		window.setTimeout(() => this.focus(), 0);
	}

	get key(): string {
		return this.options.key;
	}

	isOpen(): boolean {
		return !this.closed;
	}

	focus(): void {
		if (!this.closed) this.input.focus();
	}

	private pushScope(): void {
		if (this.scopePushed || this.closed) return;
		this.options.app.keymap.pushScope(this.scope);
		this.scopePushed = true;
	}

	private popScope(): void {
		if (!this.scopePushed) return;
		this.options.app.keymap.popScope(this.scope);
		this.scopePushed = false;
	}

	// ✕ or Esc: closes; if you typed something, "Discard your note?" first. Gives back true when the
	// box closed.
	async askToClose(): Promise<boolean> {
		if (this.closed) return true;
		if (this.input.value.trim() === "") {
			this.close();
			return true;
		}
		const discard = await new Promise<boolean>((resolve) => {
			this.answer?.(false);
			this.answer = resolve;
			this.dots?.el.hide();
			this.askEl.show();
			this.sendButton.hide();
			this.askEl.querySelector<HTMLButtonElement>("button")?.focus();
		});
		if (discard) this.close();
		return discard;
	}

	close(): void {
		if (this.closed) return;
		this.closed = true;
		this.popScope();
		this.answer?.(false);
		this.answer = null;
		this.boxEl.remove();
		if (openBoxes.get(this.host) === this) openBoxes.delete(this.host);
	}

	private answerAsk(discard: boolean): void {
		const answer = this.answer;
		this.answer = null;
		this.askEl.hide();
		this.dots?.el.show();
		this.sendButton.show();
		answer?.(discard);
		if (!discard) this.input.focus();
	}

	private onKey(event: KeyboardEvent): void {
		if (event.key === "Escape") {
			event.preventDefault();
			if (this.answer) this.answerAsk(true); // Esc again while asked: Discard
			else void this.askToClose();
		} else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
			event.preventDefault();
			void this.make(false);
		}
	}

	// ✈ is greyed while a Book note has no text (spec §4.2), and while a note is being made.
	private updateSend(): void {
		this.sendButton.disabled = this.making || (this.options.needsText && this.input.value.trim() === "");
	}

	private async make(open: boolean): Promise<void> {
		if (this.making || this.closed) return;
		if (!open && this.options.needsText && this.input.value.trim() === "") return;
		this.making = true;
		this.updateSend();
		try {
			if (await this.options.make(this.input.value, open, this.dots?.chosen ?? null)) this.close();
		} finally {
			this.making = false;
			if (!this.closed) this.updateSend();
		}
	}
}
