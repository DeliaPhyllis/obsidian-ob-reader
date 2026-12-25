// ☰'s panel in Plain view and the Reader (stage 5 step 5a): on the left INSIDE the book's own tab,
// like the PDF view's side panel in Obsidian. The text gets narrower, so nothing is covered, and the
// panel stays open while you read. ☰ shows and hides it.
//
//   ┌ tab header ──────────────── ☰ ┐
//   │ Contents │ the page            │
//   ├──────────┴─────────────────────┤
//   │ Player bar (books with Audio)  │
//   └────────────────────────────────┘
//
// A tab too narrow for both gets the small panel under ☰ instead, as before (HeaderPanel): it lies
// over the text, and closes at a click on a line, a click outside, or Esc.
//
// "Is it open?" is remembered for books (data.json "contentsOpen"): the next book, and the other view
// of the same book (🎓, ✕), opens with it too. Not for comics: their picture needs the room.
//
// The line at its right edge changes its width (the human's wish, like Obsidian's sidebar): not under
// 180 pixels, and the page keeps 400. One width for every book and comic (data.json "contentsWidth").
//
// How it's placed: styles.css turns the tab's box into a grid (网格) while the panel is open
// ("ob-reader-has-contents"), so nothing here measures the header or the Player bar.

import { HeaderPanel } from "./plain-panels";
import { contentsWidth } from "./contents-rows";

// A tab narrower than this (in pixels) gets the small panel under ☰.
const ROOM_FOR_BOTH = 700;

export interface ContentsPanelFacts {
	draw: (panelEl: HTMLElement) => void; // what's inside
	// The page is about to get narrower or wider. What comes back puts it at the same place again; while
	// the line is dragged it's called many times (always the place where you started: no drifting).
	keepPlace: () => () => void;
	// ☰ was clicked in a tab with room: remember it (null: this file's ☰ isn't remembered, a comic).
	remember: (open: boolean) => void;
	width: () => number | null; // the width you dragged it to, in pixels (null: never)
	saveWidth: (width: number) => void;
}

export class ContentsPanel {
	private readonly small: HeaderPanel;
	private sideEl: HTMLElement | null = null;
	private lineEl: HTMLElement | null = null; // the line you drag, at the list's right edge
	private wanted = false; // open on the left, whenever the tab has room for it

	constructor(
		private readonly host: HTMLElement,
		private readonly icon: HTMLElement,
		private readonly facts: ContentsPanelFacts,
	) {
		this.small = new HeaderPanel(host, icon, facts.draw);
	}

	get isOpen(): boolean {
		return this.small.isOpen || this.sideEl !== null;
	}

	// On the left, so it stays while you read (the views draw it again when you move).
	get isOnSide(): boolean {
		return this.sideEl !== null;
	}

	// ☰ was clicked.
	toggle(): void {
		if (this.small.isOpen) {
			this.small.close();
			return;
		}
		if (!this.sideEl && !this.hasRoom()) {
			this.small.open();
			return;
		}
		this.wanted = this.sideEl === null;
		this.facts.remember(this.wanted);
		this.fit();
	}

	// A command asks for it ("Show page bookmarks").
	open(): void {
		if (this.isOpen) return;
		if (!this.hasRoom()) {
			this.small.open();
			return;
		}
		this.wanted = true;
		this.fit();
	}

	// Another file is in the tab: open on the left (a book, when ☰ was left open), or not.
	newFile(open: boolean): void {
		this.small.close();
		this.wanted = open;
		this.fit();
		this.redraw();
	}

	// The small panel goes (a click on the page, a line picked, the book closed); the one on the left stays.
	closeSmall(): void {
		this.small.close();
	}

	// The tab closes.
	close(): void {
		this.small.close();
		this.wanted = false;
		this.removeSide();
	}

	// The tab changed size, or "wanted" changed: on the left when there's room, else away. It comes
	// back by itself when the tab is wide again.
	fit(): void {
		const width = this.host.clientWidth;
		if (width === 0) return; // a tab behind another one has no size yet: Obsidian says so when it shows
		const show = this.wanted && width >= ROOM_FOR_BOTH;
		if (show) this.small.close();
		if (show === (this.sideEl !== null)) return;
		const putBack = this.facts.keepPlace();
		if (show) this.addSide();
		else this.removeSide();
		putBack();
		this.redraw();
	}

	// Draw what's inside again.
	redraw(): void {
		this.small.redraw();
		if (!this.sideEl) return;
		this.sideEl.empty();
		this.facts.draw(this.sideEl);
	}

	private hasRoom(): boolean {
		return this.host.clientWidth >= ROOM_FOR_BOTH;
	}

	private addSide(): void {
		this.sideEl = this.host.createDiv({ cls: "ob-reader-contents-side" });
		this.lineEl = this.host.createDiv({ cls: "ob-reader-contents-line" });
		this.lineEl.addEventListener("pointerdown", (event) => this.dragWidth(event));
		const width = this.facts.width();
		if (width !== null) this.showWidth(width);
		this.host.addClass("ob-reader-has-contents");
		this.icon.addClass("is-active"); // the icon looks pressed while it's open
	}

	// styles.css keeps it inside the limits when the tab gets narrower.
	private showWidth(width: number): void {
		this.host.setCssProps({ "--ob-reader-contents-width": `${width}px` });
	}

	// The line is dragged: the list follows the mouse, and the width is saved when you let go.
	private dragWidth(event: PointerEvent): void {
		const line = this.lineEl;
		if (!line || !this.sideEl || event.button !== 0) return;
		event.preventDefault(); // no text gets selected
		// The line gets every mouse message until you let go, also over a book's page (its own iframe).
		line.setPointerCapture(event.pointerId);
		line.addClass("is-dragged");
		const putBack = this.facts.keepPlace();
		const from = this.sideEl.getBoundingClientRect();
		const grabbed = from.right - event.clientX; // you may take the line a little beside its middle
		let width: number | null = null;
		const move = (moved: PointerEvent) => {
			const now = contentsWidth(moved.clientX + grabbed - from.left, this.host.clientWidth);
			if (now === width) return;
			width = now;
			this.showWidth(now);
			putBack();
		};
		const stop = () => {
			line.removeEventListener("pointermove", move);
			line.removeEventListener("lostpointercapture", stop);
			line.removeClass("is-dragged");
			if (width !== null) this.facts.saveWidth(width);
		};
		line.addEventListener("pointermove", move);
		line.addEventListener("lostpointercapture", stop); // you let go (or the tab closed)
	}

	private removeSide(): void {
		if (!this.sideEl) return;
		// A page bookmark's name being typed is saved first (its box saves when it loses the focus).
		const typing = this.host.doc.activeElement;
		if (typing && this.sideEl.contains(typing)) (typing as HTMLElement).blur();
		this.sideEl?.remove();
		this.sideEl = null;
		this.lineEl?.remove();
		this.lineEl = null;
		this.host.removeClass("ob-reader-has-contents");
		this.icon.removeClass("is-active");
	}
}
