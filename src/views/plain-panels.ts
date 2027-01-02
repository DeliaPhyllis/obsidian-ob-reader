// The two small panels (面板) under Plain view's header icons (spec §5, §6):
// ☰ the contents panel: the book's chapters, a click jumps there;
// Aa the look panel: Move, Font size, Line spacing, Pages and Show highlights, for every book;
//    on a comic: Pages and Fit for every comic, and this comic's Direction (step 10, spec §8.3).
// One panel piece (HeaderPanel) is used for both: it opens under its icon, and closes on a click
// outside, on Esc, or on its icon again. What's inside comes from drawContents or drawLook.
// Stage 4.5 step 3: the Player bar's ♫ Playlist uses it too, opening ABOVE its icon (the bar is at
// the tab's bottom).
// Stage 5 step 2: the Vocabulary page's Status box uses it too (vocabulary-page/status-box.ts).
// Stage 4.8 step 4 (spec §6.1): ☰ gets two tabs, Contents | Bookmarks (a comic too since stage 5 step 5a:
// its Contents are its pages, as in the Reader), and
// the page bookmarks' rows (drawBookmarkRows), which a Shelf PDF's ☰ panel uses too (pdf/pdf-bookmarks.ts).
// Stage 5 step 5a: ☰'s lines fold (contents-rows.ts), and ☰ in a wide tab is on the left inside it
// (contents-panel.ts); HeaderPanel is then for narrow tabs.

import type { BookContents, ContentsItem } from "../books/foliate";
import { FONT_SIZE, LINE_SPACING, type StepLimits, stepped } from "../books/book-css";
import type { BookSettings, ComicSettings } from "../settings";
import { TEXTS } from "../texts";
import { ICONS } from "../icons";
import { TOOLTIP_DELAY_MS } from "./tooltips";
import { setIcon, setTooltip } from "obsidian";
import { type ContentsFolds, type ContentsRow, anyOpen, contentsRows, foldAllClicked, foldClicked, listScroll } from "./contents-rows";

export class HeaderPanel {
	private readonly host: HTMLElement; // the tab's own box (the panel is placed inside it)
	private readonly icon: HTMLElement; // its icon in the tab header
	private readonly draw: (panelEl: HTMLElement) => void;
	private readonly opensAbove: boolean;
	private panelEl: HTMLElement | null = null;
	private closingPress: PointerEvent | null = null; // the last click outside that closed it
	// While the panel is open: our listeners on Obsidian's page, to be removed when it closes.
	private readonly onPointerDown = (event: PointerEvent) => {
		const target = event.target as Node | null;
		// A click on the panel itself or on its icon (the icon closes it by itself) isn't "outside".
		if (target && (this.panelEl?.contains(target) || this.icon.contains(target))) return;
		this.closingPress = event;
		this.close();
	};
	private readonly onKeyDown = (event: KeyboardEvent) => {
		if (event.key !== "Escape") return;
		// Stage 4.8: Esc while renaming a page bookmark is for its text box (it stops renaming). Stage 5:
		// not for a checkbox (the Vocabulary page's Status box): there Esc closes the panel.
		const target = event.target as HTMLInputElement | null;
		if (target && this.panelEl?.contains(target) && target.tagName === "INPUT" && target.type !== "checkbox") return;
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

	// Release 1.14.1: did this press (按下, the first half of a click) close the panel? The panel closes before
	// the page hears the press, so the page can't see any more that it was open (vocabulary-part.ts asks this).
	wasClosedBy(press: PointerEvent): boolean {
		return this.closingPress === press;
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
		// Stage 4.8: a page bookmark's name being typed is saved first (its box saves when it loses the focus).
		const typing = this.host.doc.activeElement;
		if (typing && this.panelEl.contains(typing)) (typing as HTMLElement).blur(); // (not instanceof: a popout window has its own HTMLElement)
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
// Stage 5 step 5a: a line with lines under it has an arrow that folds them (contents-rows.ts), and
// "folds" keeps what you folded and where the list is scrolled, so it can be drawn again any time.
export function drawContents(
	panelEl: HTMLElement,
	contents: BookContents | null,
	folds: ContentsFolds,
	pick: (item: ContentsItem) => void,
): void {
	panelEl.addClass("ob-reader-contents-panel");
	if (!contents || contents.items.length === 0) {
		panelEl.createDiv({ cls: "ob-reader-panel-empty", text: TEXTS.noContents });
		return;
	}
	// "Fold all" / "Unfold all", only in a book with something to fold.
	const foldable = contents.items.some((item) => item.children.length > 0);
	const allEl = foldable ? panelEl.createEl("button", { cls: "clickable-icon ob-reader-contents-all" }) : null;
	const listEl = panelEl.createDiv({ cls: "ob-reader-contents-list" });
	// The Reader's ☰ keeps room for ✓ on every line, so a ✓ never moves the text (spec §11).
	listEl.toggleClass("has-done", contents.done !== undefined);
	listEl.toggleClass("has-folds", foldable); // every line keeps room for an arrow
	const isHere = (item: ContentsItem) => item === contents.current || contents.marked?.includes(item) === true;
	let rows: ContentsRow[] = [];
	const drawRow = (row: ContentsRow) => {
		const { item } = row;
		const rowEl = listEl.createDiv({ cls: "ob-reader-contents-item" });
		rowEl.setCssProps({ "--ob-reader-depth": String(row.depth) });
		const fold = () => {
			foldClicked(folds, row);
			drawRows();
		};
		if (row.foldable) {
			const arrow = rowEl.createSpan({ cls: "ob-reader-contents-arrow", attr: { "aria-label": row.open ? TEXTS.contentsFold : TEXTS.contentsUnfold } });
			setIcon(arrow, row.open ? ICONS.contentsOpen : ICONS.contentsFolded);
			arrow.addEventListener("click", (event) => {
				event.stopPropagation(); // not a click on the line (no jump)
				fold();
			});
		}
		rowEl.appendText(item.label);
		if (item.href !== null) rowEl.addEventListener("click", () => pick(item));
		else {
			rowEl.addClass("is-heading"); // a heading with no place of its own: not a link
			if (row.foldable) {
				rowEl.addClass("folds"); // a click on its name folds it
				rowEl.addEventListener("click", fold);
			}
		}
		showWholeName(rowEl, rowEl, item.label);
		if (row.marked) rowEl.addClass("is-current");
		// Stage 3.5 (spec §11): ✓ at the right end of a read line (only in the Reader's ☰).
		if (contents.done?.has(item)) rowEl.createSpan({ cls: "ob-reader-contents-done", text: "✓", attr: { "aria-label": TEXTS.contentsDone } });
	};
	const drawRows = () => {
		rows = contentsRows(contents.items, isHere, folds);
		const scrolled = folds.scrollTop; // emptying the list scrolls it to its top
		listEl.empty();
		rows.forEach(drawRow);
		listEl.scrollTop = scrolled;
		folds.scrollTop = scrolled;
		if (allEl) {
			allEl.empty();
			setIcon(allEl, anyOpen(rows) ? ICONS.contentsFoldAll : ICONS.contentsUnfoldAll);
			allEl.createSpan({ text: anyOpen(rows) ? TEXTS.contentsFoldAll : TEXTS.contentsUnfoldAll });
		}
	};
	drawRows();
	allEl?.addEventListener("click", () => {
		foldAllClicked(folds, rows);
		drawRows();
	});
	// The chapter you're in, in the middle of the list (scrolled into view, spec §5); drawn again for
	// the same chapter, the list stays where you scrolled it.
	const shown = listEl.querySelector<HTMLElement>(".is-current");
	const markedKeys = rows.filter((row) => row.marked).map((row) => row.key).join(" ");
	const line = shown ? { top: shown.offsetTop, height: shown.offsetHeight } : null;
	listEl.scrollTop = listScroll(folds, markedKeys, line, listEl.clientHeight);
	folds.scrollTop = listEl.scrollTop;
	listEl.addEventListener("scroll", () => {
		if (listEl.isConnected) folds.scrollTop = listEl.scrollTop;
	});
}

// A name cut with "…": the whole name in a small hint, with the mouse on the row. Asked each time, as
// the list can get wider or narrower. "textEl": the element whose text is cut.
function showWholeName(rowEl: HTMLElement, textEl: HTMLElement, name: string): void {
	rowEl.addEventListener("mouseenter", () => {
		setTooltip(rowEl, textEl.scrollWidth > textEl.clientWidth ? name : "", { placement: "right", delay: TOOLTIP_DELAY_MS });
	});
}

// --- ☰ with page bookmarks (stage 4.8 step 4, spec §6.1) ---
//   [Contents] [Bookmarks]
//   the chosen tab's list

export type ContentsTab = "contents" | "bookmarks";

// One row of the page bookmarks' list: its key (its place, page-bookmarks.ts), its label, and
// whether it's on the page on screen (marked, like the chapter you're in).
export interface BookmarkRow {
	key: string;
	label: string;
	current: boolean;
}

// What a row's click, ✎ and ✕ do.
export interface BookmarkActions {
	go(key: string): void;
	rename(key: string, label: string): void;
	remove(key: string): void;
}

export function drawContentsPanel(
	panelEl: HTMLElement,
	options: {
		tab: ContentsTab;
		chooseTab: (tab: ContentsTab) => void;
		contents: BookContents | null;
		folds: ContentsFolds; // which lines are folded (stage 5 step 5a)
		pickChapter: (item: ContentsItem) => void;
		bookmarks: BookmarkRow[];
		actions: BookmarkActions;
	},
): void {
	const { tab, chooseTab } = options;
	const tabsEl = panelEl.createDiv({ cls: "ob-reader-contents-tabs" });
	for (const [value, label] of [["contents", TEXTS.contentsTab], ["bookmarks", TEXTS.bookmarksTab]] as const) {
		const button = tabsEl.createEl("button", { text: label, cls: "ob-reader-contents-tab" });
		if (value === tab) button.addClass("is-chosen");
		button.addEventListener("click", () => {
			if (value !== tab) chooseTab(value);
		});
	}
	const partEl = panelEl.createDiv({ cls: "ob-reader-contents-part" });
	if (tab === "contents") drawContents(partEl, options.contents, options.folds, options.pickChapter);
	else {
		panelEl.addClass("ob-reader-contents-panel");
		drawBookmarkRows(partEl, options.bookmarks, options.actions);
	}
}

// The page bookmarks' list (☰'s Bookmarks part in Plain view and in a Shelf PDF): each row is
// its label, ✎ (rename here: Enter or a click elsewhere saves, Esc doesn't) and ✕. A click on the row
// jumps there. None: "No page bookmarks yet. Click 🔖 to add one."
export function drawBookmarkRows(parentEl: HTMLElement, rows: BookmarkRow[], actions: BookmarkActions): void {
	if (rows.length === 0) {
		parentEl.createDiv({ cls: "ob-reader-panel-empty", text: TEXTS.noPageBookmarks });
		return;
	}
	const listEl = parentEl.createDiv({ cls: "ob-reader-contents-list ob-reader-bookmark-list" });
	for (const row of rows) {
		const rowEl = listEl.createDiv({ cls: "ob-reader-contents-item ob-reader-bookmark-row" });
		if (row.current) rowEl.addClass("is-current");
		const labelEl = rowEl.createSpan({ cls: "ob-reader-bookmark-label", text: row.label });
		showWholeName(rowEl, labelEl, row.label);
		rowEl.addEventListener("click", () => actions.go(row.key));
		const button = (icon: string, help: string, click: () => void) => {
			const el = rowEl.createEl("button", { cls: "clickable-icon ob-reader-bookmark-button", attr: { "aria-label": help } });
			setIcon(el, icon);
			el.addEventListener("click", (event) => {
				event.stopPropagation(); // not a click on the row (no jump)
				click();
			});
		};
		button(ICONS.pageBookmarkRename, TEXTS.pageBookmarkRename, () => renameInPlace(rowEl, labelEl, row, actions));
		button(ICONS.pageBookmarkRemove, TEXTS.pageBookmarkRemoveOne, () => actions.remove(row.key));
	}
	const shown = listEl.querySelector<HTMLElement>(".is-current");
	if (shown) listEl.scrollTop = Math.max(0, shown.offsetTop - (listEl.clientHeight - shown.offsetHeight) / 2);
}

// ✎: the label becomes a text box with the name selected. Enter or leaving the box saves; Esc puts
// the old name back. (Saving draws the list again.)
function renameInPlace(rowEl: HTMLElement, labelEl: HTMLElement, row: BookmarkRow, actions: BookmarkActions): void {
	if (rowEl.querySelector("input")) return;
	const input = rowEl.createEl("input", { type: "text", cls: "ob-reader-bookmark-input", value: row.label }); // made at the row's end …
	labelEl.replaceWith(input); // … and moved to where the label was
	rowEl.addClass("is-renaming");
	let done = false;
	const finish = (save: boolean) => {
		if (done) return;
		done = true;
		if (save && input.value.trim() !== "" && input.value !== row.label) actions.rename(row.key, input.value);
		else {
			input.replaceWith(labelEl);
			rowEl.removeClass("is-renaming");
		}
	};
	input.addEventListener("click", (event) => event.stopPropagation());
	input.addEventListener("keydown", (event) => {
		if (event.key === "Enter") {
			event.preventDefault();
			finish(true);
		} else if (event.key === "Escape") {
			event.preventDefault();
			event.stopPropagation(); // Esc stops renaming only (not the panel, not the box)
			finish(false);
		}
	});
	input.addEventListener("blur", () => finish(true));
	input.focus();
	input.select();
}

// --- Aa The look panel (spec §6) ---
//   Move:         [Turn pages] [Scroll]
//   Font size:    [A−]  100%  [A+]
//   Line spacing: [−]   1.4   [+]
//   Pages:        [One page] [Two pages]
//   Show highlights: [On] [Off]             (stage 4.9 spec §10)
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

	highlightsRow(row(TEXTS.lookHighlights).controlsEl, books, change);
}

// Aa on a PDF (stage 4.9 step 5): Obsidian's own bar has the rest (zoom, two pages).
export function drawPdfLook(panelEl: HTMLElement, books: BookSettings, change: (changed: Partial<BookSettings>) => void): void {
	highlightsRow(lookGrid(panelEl).row(TEXTS.lookHighlights).controlsEl, books, change);
}

function highlightsRow(controlsEl: HTMLElement, books: BookSettings, change: (changed: Partial<BookSettings>) => void): void {
	choices(controlsEl, [["on", TEXTS.choiceOn], ["off", TEXTS.choiceOff]], books.showHighlights ? "on" : "off", (value) =>
		change({ showHighlights: value === "on" }),
	);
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
