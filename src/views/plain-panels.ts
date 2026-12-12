// The two small panels (面板) under Plain view's header icons (spec §5, §6):
// ☰ the contents panel: the book's chapters, a click jumps there;
// Aa the look panel: Move, Font size, Line spacing and Pages, for every book;
//    on a comic: Pages and Fit for every comic, and this comic's Direction (step 10, spec §8.3).
// One panel piece (HeaderPanel) is used for both: it opens under its icon, and closes on a click
// outside, on Esc, or on its icon again. What's inside comes from drawContents or drawLook.
// Stage 4.5 step 3: the Player bar's ♫ Playlist uses it too, opening ABOVE its icon (the bar is at
// the tab's bottom).

import type { BookContents, ContentsItem } from "../books/foliate";
import { FONT_SIZE, LINE_SPACING, type StepLimits, stepped } from "../books/book-css";
import type { BookSettings, ComicSettings } from "../settings";
import { TEXTS } from "../texts";

export class HeaderPanel {
	private readonly host: HTMLElement; // the tab's own box (the panel is placed inside it)
	private readonly icon: HTMLElement; // its icon in the tab header
	private readonly draw: (panelEl: HTMLElement) => void;
	private readonly opensAbove: boolean;
	private panelEl: HTMLElement | null = null;
	// While the panel is open: our listeners on Obsidian's page, to be removed when it closes.
	private readonly onPointerDown = (event: PointerEvent) => {
		const target = event.target as Node | null;
		// A click on the panel itself or on its icon (the icon closes it by itself) isn't "outside".
		if (target && (this.panelEl?.contains(target) || this.icon.contains(target))) return;
		this.close();
	};
	private readonly onKeyDown = (event: KeyboardEvent) => {
		if (event.key !== "Escape") return;
		event.preventDefault();
		event.stopPropagation(); // Esc closes only the panel, nothing else in Obsidian
		this.close();
	};

	constructor(host: HTMLElement, icon: HTMLElement, draw: (panelEl: HTMLElement) => void, opensAbove = false) {
		this.host = host;
		this.icon = icon;
		this.draw = draw;
		this.opensAbove = opensAbove;
	}

	get isOpen(): boolean {
		return this.panelEl !== null;
	}

	// The icon was clicked: open, or close if it's open.
	toggle(): void {
		if (this.isOpen) this.close();
		else this.open();
	}

	open(): void {
		if (this.isOpen) return;
		const panelEl = this.host.createDiv({ cls: "ob-reader-panel" });
		this.panelEl = panelEl;
		this.place();
		this.icon.addClass("is-active"); // the icon looks pressed while its panel is open
		this.redraw();
		// On the window, with "capture": we hear the click or key before anything on the page can stop it.
		const win = this.host.win;
		win.addEventListener("pointerdown", this.onPointerDown, true);
		win.addEventListener("keydown", this.onKeyDown, true);
	}

	close(): void {
		if (!this.panelEl) return;
		this.panelEl.remove();
		this.panelEl = null;
		this.icon.removeClass("is-active");
		const win = this.host.win;
		win.removeEventListener("pointerdown", this.onPointerDown, true);
		win.removeEventListener("keydown", this.onKeyDown, true);
	}

	// Draw what's inside again (after a change, or the book moved). Nothing when it's closed.
	redraw(): void {
		if (!this.panelEl) return;
		this.panelEl.empty();
		this.draw(this.panelEl);
	}

	// Under its icon, with its right edge at the icon's right edge (the icons sit on the right).
	// Above it for the Playlist, no taller than the room above the icon.
	// The numbers go to styles.css as CSS variables (变量).
	private place(): void {
		if (!this.panelEl) return;
		const hostBox = this.host.getBoundingClientRect();
		const iconBox = this.icon.getBoundingClientRect();
		if (this.opensAbove) {
			this.panelEl.setCssProps({
				"--ob-reader-panel-top": "auto",
				"--ob-reader-panel-bottom": `${hostBox.bottom - iconBox.top + 4}px`,
				"--ob-reader-panel-right": `${Math.max(4, hostBox.right - iconBox.right)}px`,
				"--ob-reader-panel-max-height": `${Math.max(120, iconBox.top - hostBox.top - 48)}px`,
			});
			return;
		}
		this.panelEl.setCssProps({
			"--ob-reader-panel-top": `${iconBox.bottom - hostBox.top + 4}px`,
			"--ob-reader-panel-right": `${Math.max(4, hostBox.right - iconBox.right)}px`,
		});
	}
}

// --- ☰ The contents panel (spec §5) ---

// The book's chapters, sub-chapters pushed in; the one you're in is marked and shown.
// contents is null while no book is open.
export function drawContents(panelEl: HTMLElement, contents: BookContents | null, pick: (item: ContentsItem) => void): void {
	panelEl.addClass("ob-reader-contents-panel");
	if (!contents || contents.items.length === 0) {
		panelEl.createDiv({ cls: "ob-reader-panel-empty", text: TEXTS.noContents });
		return;
	}
	const listEl = panelEl.createDiv({ cls: "ob-reader-contents-list" });
	// The Reader's ☰ keeps room for ✓ on every line, so a ✓ never moves the text (spec §11).
	listEl.toggleClass("has-done", contents.done !== undefined);
	const drawItems = (items: ContentsItem[], depth: number) => {
		for (const item of items) {
			const rowEl = listEl.createDiv({ cls: "ob-reader-contents-item", text: item.label });
			rowEl.setCssProps({ "--ob-reader-depth": String(depth) });
			if (item.href === null) {
				rowEl.addClass("is-heading"); // a heading with no place of its own: not a link
			} else {
				rowEl.addEventListener("click", () => pick(item));
			}
			if (item === contents.current || contents.marked?.includes(item)) rowEl.addClass("is-current");
			// Stage 3.5 (spec §11): ✓ at the right end of a read line (only in the Reader's ☰).
			if (contents.done?.has(item)) rowEl.createSpan({ cls: "ob-reader-contents-done", text: "✓", attr: { "aria-label": TEXTS.contentsDone } });
			drawItems(item.children, depth + 1);
		}
	};
	drawItems(contents.items, 0);
	// The chapter you're in, in the middle of the list (scrolled into view, spec §5).
	const shown = listEl.querySelector<HTMLElement>(".is-current");
	if (shown) listEl.scrollTop = Math.max(0, shown.offsetTop - (listEl.clientHeight - shown.offsetHeight) / 2);
}

// --- Aa The look panel (spec §6) ---
//   Move:         [Turn pages] [Scroll]
//   Font size:    [A−]  100%  [A+]
//   Line spacing: [−]   1.4   [+]
//   Pages:        [One page] [Two pages]
// "change" saves the new settings and sends them to every open book (main.ts); then the panel is
// drawn again.
export function drawLook(panelEl: HTMLElement, books: BookSettings, change: (changed: Partial<BookSettings>) => void): void {
	const { row } = lookGrid(panelEl);

	// − the number +, each button grey at its limit.
	const steps = (controlsEl: HTMLElement, step: StepControls) => {
		const button = (direction: 1 | -1, [text, help]: [string, string]) => {
			const el = controlsEl.createEl("button", { text, cls: "ob-reader-look-step" });
			el.setAttr("aria-label", help);
			el.disabled = direction < 0 ? step.value <= step.limits.min : step.value >= step.limits.max;
			el.addEventListener("click", () => step.set(stepped(step.value, direction, step.limits)));
		};
		button(-1, step.less);
		controlsEl.createSpan({ cls: "ob-reader-look-value", text: step.shown });
		button(1, step.more);
	};

	const move = row(TEXTS.lookMove);
	choices(move.controlsEl, [["turn", TEXTS.moveTurnPages], ["scroll", TEXTS.moveScroll]], books.move, (value) => change({ move: value }));

	const font = row(TEXTS.lookFontSize);
	steps(font.controlsEl, {
		value: books.fontSize,
		limits: FONT_SIZE,
		shown: TEXTS.percent(books.fontSize),
		less: [TEXTS.fontSmaller, TEXTS.fontSmallerHelp],
		more: [TEXTS.fontBigger, TEXTS.fontBiggerHelp],
		set: (value) => change({ fontSize: value }),
	});

	const spacing = row(TEXTS.lookLineSpacing);
	steps(spacing.controlsEl, {
		value: books.lineSpacing,
		limits: LINE_SPACING,
		shown: TEXTS.lineSpacing(books.lineSpacing),
		less: [TEXTS.spacingLess, TEXTS.spacingLessHelp],
		more: [TEXTS.spacingMore, TEXTS.spacingMoreHelp],
		set: (value) => change({ lineSpacing: value }),
	});

	// Pages only matter when turning pages: grey while scrolling, not hidden, so the panel doesn't jump.
	const pages = row(TEXTS.lookPages);
	const scrolling = books.move === "scroll";
	if (scrolling) {
		pages.nameEl.addClass("is-disabled");
		pages.controlsEl.addClass("is-disabled");
	}
	choices(pages.controlsEl, [["one", TEXTS.pagesOne], ["two", TEXTS.pagesTwo]], books.pages, (value) => change({ pages: value }), scrolling);
}

// --- Aa on a comic (spec §8.3, step 10) ---
//   Pages:     [One page] [Two pages]
//   Fit:       [Whole page] [Page width]
//   ─────────────────────────────────────
//   This comic
//   Direction: [Left to right] [Right to left]
// Pages and Fit are one setting for all comics ("change", saved in data.json like the books' look).
// Direction belongs to this comic only ("setDirection", saved in its File record).
export function drawComicLook(
	panelEl: HTMLElement,
	comics: ComicSettings,
	rightToLeft: boolean,
	change: (changed: Partial<ComicSettings>) => void,
	setDirection: (rightToLeft: boolean) => void,
): void {
	const { gridEl, row } = lookGrid(panelEl);
	const pages = row(TEXTS.lookPages);
	choices(pages.controlsEl, [["one", TEXTS.pagesOne], ["two", TEXTS.pagesTwo]], comics.pages, (value) => change({ pages: value }));
	const fit = row(TEXTS.lookFit);
	choices(fit.controlsEl, [["page", TEXTS.fitPage], ["width", TEXTS.fitWidth]], comics.fit, (value) => change({ fit: value }));

	// A line, then "This comic", across both columns.
	gridEl.createDiv({ cls: "ob-reader-look-line" });
	gridEl.createDiv({ cls: "ob-reader-look-part", text: TEXTS.lookThisComic });
	const direction = row(TEXTS.lookDirection);
	choices(
		direction.controlsEl,
		[["ltr", TEXTS.directionLtr], ["rtl", TEXTS.directionRtl]],
		rightToLeft ? "rtl" : "ltr",
		(value) => setDirection(value === "rtl"),
	);
}

// The look panel's grid: two columns, the names and their buttons. "row" adds one row (a name,
// and the box for its buttons).
function lookGrid(panelEl: HTMLElement): {
	gridEl: HTMLElement;
	row: (name: string) => { nameEl: HTMLElement; controlsEl: HTMLElement };
} {
	panelEl.addClass("ob-reader-look-panel");
	const gridEl = panelEl.createDiv({ cls: "ob-reader-look-grid" });
	const row = (name: string) => {
		const nameEl = gridEl.createDiv({ cls: "ob-reader-look-name", text: name });
		const controlsEl = gridEl.createDiv({ cls: "ob-reader-look-controls" });
		return { nameEl, controlsEl };
	};
	return { gridEl, row };
}

// Two choices side by side; the chosen one is marked.
function choices<T extends string>(
	controlsEl: HTMLElement,
	options: [T, string][],
	chosen: T,
	choose: (value: T) => void,
	disabled = false,
): void {
	for (const [value, label] of options) {
		const button = controlsEl.createEl("button", { text: label, cls: "ob-reader-look-choice" });
		if (value === chosen) button.addClass("is-chosen");
		button.disabled = disabled;
		button.addEventListener("click", () => {
			if (value !== chosen) choose(value);
		});
	}
}

// One "− the number +" line of the look panel.
interface StepControls {
	value: number;
	limits: StepLimits;
	shown: string; // the number as it shows: "100%", "1.4"
	less: [string, string]; // the − button: its text, and its words for screen readers and the tooltip
	more: [string, string]; // the + button
	set(value: number): void;
}
