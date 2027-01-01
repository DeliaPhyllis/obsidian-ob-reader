// The small box (高亮小框, stage 4.9 spec §8): a click on painted words opens it by the line you
// clicked: your thought, the date, the four dots, ⤢ and a trash icon.
//
//   ┌────────────────────────────────────┐
//   │ Your thought, as you typed it.     │
//   │ 2026-12-14 20:14                   │
//   │ ◉ ● ● ●                       ⤢ 🗑 │   ← 🗑: "Delete this note?" in this row
//   └────────────────────────────────────┘
//
// Two notes on the same words: both, one under the other. Three or more: one line each (its color,
// the first line of the thought, the day); a click opens one, another click closes it (the human's
// idea, 2027-01-01).
//
// It gets a place on the screen and a list of notes, and knows nothing about the book's page
// (highlight-notes.ts reads and changes the notes), so a PDF can use it too.

import { setIcon } from "obsidian";
import type { ScreenRect } from "../books/foliate";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";
import { boxLeft, boxSide, edgeByLine, roomOn } from "./box-place";
import { ColorDots } from "./color-dots";
import { type HighlightColor, colorValue, firstLine } from "./highlight-colors";

// What the box shows of a note.
export interface BoxNote {
	path: string; // which note it is
	thought: string; // "": none yet
	date: string; // "2026-12-14 20:14"
	color: HighlightColor;
}

// Where you clicked, in the window's own pixels.
export interface BoxSpot {
	line: ScreenRect; // the line of text you clicked: the box never covers it
	x: number; // the mouse
}

export interface HighlightBoxActions {
	pickColor(note: BoxNote, color: HighlightColor): void; // another color than the note has
	open(note: BoxNote): void; // ⤢ (the box is closed already)
	remove(note: BoxNote): void; // 🗑, after the question
	closed(): void; // the box went away, by itself or by close()
}

// Three or more notes: one line each.
const FOLDED_FROM = 3;
// The room a folded list keeps for the note you may open, when its side is chosen.
const OPENED_ROOM = 170;

export class HighlightBox {
	private readonly boxEl: HTMLElement;
	private readonly area: ScreenRect;
	private readonly side: "below" | "above";
	private readonly dots = new Map<string, ColorDots>();
	private notes: BoxNote[];
	private opened: string | null = null; // the opened one of a folded list
	private asking: string | null = null; // "Delete this note?" stands in this note's row
	private isClosed = false;

	// "host": the tab (the box is placed inside it). "areaEl": the part of it the box must stay in.
	constructor(
		private readonly host: HTMLElement,
		areaEl: HTMLElement,
		private readonly spot: BoxSpot,
		notes: BoxNote[],
		private readonly actions: HighlightBoxActions,
	) {
		this.notes = notes;
		host.addClass("ob-reader-note-host");
		this.boxEl = host.createDiv({ cls: "ob-reader-highlight-box" });
		const { left, top, right, bottom } = areaEl.getBoundingClientRect();
		this.area = { left, top, right, bottom };
		this.draw();
		const room = this.isFolded ? OPENED_ROOM : 0;
		this.side = boxSide(spot.line, this.area, this.boxEl.offsetHeight + room);
		this.place();
		// Any press outside closes it. (A press in the book's own page isn't heard here: the page is its
		// own document, so the view closes the box.)
		host.ownerDocument.addEventListener("pointerdown", this.onPress, { capture: true });
	}

	private readonly onPress = (event: PointerEvent) => {
		if (!(event.target instanceof Node && this.boxEl.contains(event.target))) this.close();
	};

	get paths(): string[] {
		return this.notes.map(({ path }) => path);
	}

	private get isFolded(): boolean {
		return this.notes.length >= FOLDED_FROM;
	}

	close(): void {
		if (this.isClosed) return;
		this.isClosed = true;
		this.host.ownerDocument.removeEventListener("pointerdown", this.onPress, { capture: true });
		this.boxEl.remove();
		this.actions.closed();
	}

	// Esc: first the question goes, then the box.
	escape(): void {
		if (this.asking === null) this.close();
		else this.ask(null);
	}

	// The notes' colors as they are now, by path: a note that isn't among them is gone (deleted,
	// renamed, not painted any more) and leaves the box; the last one closes it.
	update(colors: ReadonlyMap<string, HighlightColor>): void {
		if (this.isClosed) return;
		const left = this.notes.filter(({ path }) => colors.has(path));
		if (left.length === 0) {
			this.close();
			return;
		}
		for (const note of left) {
			note.color = colors.get(note.path) ?? note.color;
			this.dots.get(note.path)?.choose(note.color);
			this.lineOf(note.path)?.setCssProps({ "--ob-reader-dot-color": colorValue(note.color) });
		}
		if (left.length === this.notes.length) return;
		this.notes = left;
		if (!left.some(({ path }) => path === this.asking)) this.asking = null;
		this.draw();
		this.place();
	}

	private lineOf(path: string): HTMLElement | null {
		return Array.from(this.boxEl.querySelectorAll<HTMLElement>(".ob-reader-highlight-line")).find((el) => el.dataset.path === path) ?? null;
	}

	private ask(path: string | null): void {
		const before = this.asking;
		this.asking = path;
		this.draw();
		this.place();
		// The keyboard goes to Cancel (Enter right after 🗑 deletes nothing), and back to 🗑.
		const noteEl = Array.from(this.boxEl.querySelectorAll<HTMLElement>(".ob-reader-highlight-note")).find((el) => el.dataset.path === (path ?? before));
		noteEl?.querySelector<HTMLElement>(path === null ? ".ob-reader-highlight-remove" : ".ob-reader-highlight-cancel")?.focus({ preventScroll: true });
	}

	private draw(): void {
		this.boxEl.empty();
		this.dots.clear();
		this.boxEl.toggleClass("has-more", this.notes.length > 1);
		for (const note of this.notes) {
			if (this.isFolded) this.drawLine(note);
			if (!this.isFolded || this.opened === note.path) this.drawNote(note);
		}
	}

	// One line of a folded list. Opened: its thought is below, so the line has only the color and the day.
	private drawLine(note: BoxNote): void {
		const isOpen = this.opened === note.path;
		const line = this.boxEl.createDiv({
			cls: "ob-reader-highlight-line",
			attr: { role: "button", tabindex: "0", "aria-expanded": String(isOpen), "data-path": note.path },
		});
		line.setCssProps({ "--ob-reader-dot-color": colorValue(note.color) });
		line.toggleClass("is-open", isOpen);
		line.createSpan({ cls: "ob-reader-highlight-line-text", text: isOpen ? "" : firstLine(note.thought) || TEXTS.highlightNoThought });
		line.createSpan({ cls: "ob-reader-highlight-date", text: isOpen ? note.date : note.date.slice(0, 10) });
		setIcon(line.createSpan({ cls: "ob-reader-highlight-line-arrow" }), isOpen ? ICONS.notesFold : ICONS.notesUnfold);
		const toggle = () => {
			this.opened = isOpen ? null : note.path;
			this.asking = null;
			this.draw();
			this.place();
			this.lineOf(note.path)?.focus({ preventScroll: true });
			this.lineOf(note.path)?.scrollIntoView({ block: "nearest" });
		};
		line.addEventListener("click", toggle);
		line.addEventListener("keydown", (event) => {
			if (event.key !== "Enter") return;
			event.preventDefault();
			toggle();
		});
	}

	private drawNote(note: BoxNote): void {
		const noteEl = this.boxEl.createDiv({ cls: "ob-reader-highlight-note", attr: { "data-path": note.path } });
		const thoughtEl = noteEl.createDiv({ cls: "ob-reader-highlight-thought", text: note.thought || TEXTS.highlightNoThought });
		thoughtEl.toggleClass("is-empty", note.thought === "");
		if (!this.isFolded) noteEl.createDiv({ cls: "ob-reader-highlight-date", text: note.date });
		const foot = noteEl.createDiv({ cls: "ob-reader-highlight-foot" });
		if (this.asking === note.path) {
			const askEl = foot.createDiv({ cls: "ob-reader-note-box-ask" });
			askEl.createSpan({ text: TEXTS.highlightDeleteQuestion });
			askEl.createEl("button", { cls: "mod-warning", text: TEXTS.highlightDelete }).addEventListener("click", () => {
				this.ask(null); // the row is as before, should the note stay (it couldn't be deleted)
				this.actions.remove(note);
			});
			askEl.createEl("button", { cls: "ob-reader-highlight-cancel", text: TEXTS.highlightCancel }).addEventListener("click", () => this.ask(null));
			return;
		}
		this.dots.set(
			note.path,
			new ColorDots(foot, note.color, (color) => {
				if (color === note.color) return; // nothing is written for the color it has
				note.color = color;
				this.lineOf(note.path)?.setCssProps({ "--ob-reader-dot-color": colorValue(color) });
				this.actions.pickColor(note, color);
			}),
		);
		const openButton = foot.createEl("button", { cls: "clickable-icon ob-reader-highlight-open", attr: { "aria-label": TEXTS.highlightOpenNote } });
		setIcon(openButton, ICONS.noteOpenFull);
		openButton.addEventListener("click", () => {
			this.close();
			this.actions.open(note);
		});
		const removeButton = foot.createEl("button", { cls: "clickable-icon ob-reader-highlight-remove", attr: { "aria-label": TEXTS.highlightDeleteNote } });
		setIcon(removeButton, ICONS.noteDelete);
		removeButton.addEventListener("click", () => this.ask(note.path));
	}

	// Put the box by its line (inside the tab, which is the host's own place on screen).
	private place(): void {
		const { line, x } = this.spot;
		const host = this.host.getBoundingClientRect();
		const edge = edgeByLine(this.side, line);
		this.boxEl.setCssStyles({
			maxWidth: `${Math.floor(this.area.right - this.area.left - 16)}px`,
			maxHeight: `${Math.floor(roomOn(this.side, line, this.area))}px`,
			top: this.side === "below" ? `${Math.round(edge - host.top)}px` : "auto",
			bottom: this.side === "above" ? `${Math.round(host.bottom - edge)}px` : "auto",
		});
		this.boxEl.setCssStyles({ left: `${Math.round(boxLeft(x, this.area, this.boxEl.offsetWidth) - host.left)}px` });
	}
}
