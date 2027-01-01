// The Ob Reader page (Ob Reader 页面, stage 11.5 step 4, spec §5): one tab with five parts, Shelf,
// Statistics, Vocabulary (stage 5), Import and Settings, switched in its top bar (page-tabs.ts). Until stage 11.5 it was
// the Shelf page (书架页, stage 2b, spec §2, §3), and the Shelf is still its first part.
//
// It's a view that isn't a file (like the Word card): one tab shows many books. It opens from the
// 📚 ribbon icon or the command "Open the Shelf" (main.ts), and there is only ever one. Stage 11.5:
// "Open statistics" and "Import books" open it at those parts (main.ts openShelf(part)); stage 5:
// "Open the Vocabulary page" too.
//
// The parts (stage 11.5): the top bar and, under it, the row of the part shown (the Shelf's row, or
// Import's) stay at the top while you scroll (".ob-reader-page-head"). Each part has its own
// element under it (partEls); only the part shown is visible. The part shown is the tab's state
// ({ part }), so Obsidian reopens the page where you were, and the tab's title follows it. Switching
// goes through leaf.setViewState: Obsidian keeps this same view, calls setState, and then draws the
// tab's title again (getDisplayText).
// Statistics: stats/stats-view.ts (StatsPart, step 5: the number row; step 9: a heatmap day's books open as a card does).
// Settings: settings-part.ts (SettingsPart, step 6: folded groups, drawn by settings.ts's drawer).
// Import: import-list.ts (ImportPart).
// Vocabulary: vocabulary-page/vocabulary-part.ts (VocabularyPart, stage 5 step 2). Its list keeps still while
// the part is drawn again; only coming to it from another part makes a new list (startVisit). A click in the Statistics page's Words card
// opens it with those Statuses, for that visit only (showWords, step 5).
//
// What the Shelf part draws, top to bottom:
// - the Shelf's row (step 4, spec §3, §6), under the top bar, only on the Shelf: the search box, the
//   filter drop-downs (下拉菜单; four since stage 4.6, three since 4.8: no File type), Reset, Sort
//   with ⇅, Show Reader progress, S M L. (Until stage 11.5, Import was at its right end.) It's drawn
//   ONCE, when the tab opens, so typing in the search box never loses its place when the books
//   below are drawn again. (The Language drop-down's choices are brought up to date at each drawing.)
// - a grey line: "23 books", or "5 of 23 books" while searching or filtering;
// - the grid (网格) of cards, as many in a row as the tab is wide (CSS grid, styles.css);
// - or "No books match" with Clear search and filters;
// - or, with no Shelf books at all, the empty Shelf (no Shelf row): "Your Shelf is empty", a tip
//   and Import books (stage 11.5: it shows the Import part).
// Which books show and in which order: shelf-list.ts (the rules, tested). The search stays while the
// tab is open and isn't saved. Stage 4.6 (spec §7): the filters and the sort ARE saved, in data.json
// ("shelf.filters", "shelf.sort"), so the Shelf opens as you left it.
// Stage 3 (spec §11.1): "Show LWT progress", a button after Sort, switches every card (and the
// Reading progress / Last read sorts) to the Reader's numbers. It IS saved, in data.json.
// Stage 3.5 (spec §10): S · M · L after it, the card size (110 / 150 / 200 px), saved in data.json too.
// Stage 4.8 step 6 (the human's change, WeChat Read's folders): Groups. Books in a group show as one
// Group card (its first 4 covers, its name, its number of books), A–Z, before the books in no
// group. A click opens it: "← Writing · 12" and its books; ← goes back to where you were. While you
// search or filter, every matching book shows in one list (groups or not): you're looking for one.
// The group you opened isn't saved: the Shelf opens with its Group cards. A card's tag chip puts
// "#tag" in the search box.
//
// Covers (step 3, spec §5.4): every card is drawn at once with its Title card; real covers fill in
// one by one as plugin.covers makes or reads them (covers-file.ts). Covers already in memory show at
// once, so drawing the Shelf again doesn't make them flicker.
//
// It's drawn again when something it shows changes (a Bookmark, a Reading log row, a rename or
// delete), at most about once a second, keeping the scroll position; and at once when you come
// back to its tab, so the minutes you just read in another tab are there.
//
// A click on a card opens the book; a right-click shows the card's menu (step 6, card-menu.ts).
//
// Stage 4.6 (spec §3): books Not in this vault (their file is missing) show too, as grey cards.
// Nothing here touches their file: a click (Ctrl+click, a middle click) opens their box
// (away-modal.ts), their covers are read from .covers/ only, and the cover tidy keeps them.

import { ItemView, Keymap, Menu, Notice, Scope, TFile, type ViewStateResult, WorkspaceLeaf, setIcon, setTooltip } from "obsidian";
import type ObReaderPlugin from "../main";
import { BOOK_FILE_EXTENSIONS } from "../views/plain-view";
import { BOOK_TYPE_NAMES } from "../books/book-types";
import { type ShelfBook, drawBookCard, drawGroupCard, showCover, showSmallCover } from "./book-card";
import { openRenameGroup } from "./group-modal";
import { showCardMenu } from "./card-menu";
import {
	ALL,
	CARD_SIZES,
	CARD_WIDTHS,
	type CardSize,
	FILTERS,
	type FilterChoices,
	type FilterId,
	NOT_SET,
	SORT_KEYS,
	type Sort,
	type SortKey,
	allChoices,
	booksInGroup,
	fileType,
	groupCards,
	isNarrowed,
	naturalSort,
	shelfList,
} from "./shelf-list";
import { TOOLTIP_DELAY_MS } from "../views/tooltips";
import { ImportPart } from "./import-list";
import { StatsPart } from "../stats/stats-view";
import { SettingsPart } from "./settings-part";
import { type VisitChoice, VocabularyPart } from "../vocabulary-page/vocabulary-part";
import { REVIEW_KEYS } from "../review/review-screen";
import type { ClickedWord } from "../words/sentences";
import type { SettingsDrawer } from "../settings";
import { PAGE_PARTS, type PagePart, PageTabs, partInState, partTitle } from "./page-tabs";
import { openAwayModal } from "./away-modal";
import { shelfOpenState } from "../pdf/pdf-open";
import { tabOfBook } from "../views/book-tabs";
import { closeNoteBox } from "../notes/note-box";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";

export const VIEW_TYPE_SHELF = "ob-reader-shelf";

// Drawn again at most this often while things change (spec §3).
const DRAW_EVERY_MS = 1000;

export class ShelfView extends ItemView {
	private plugin: ObReaderPlugin;
	private drawTimer: number | null = null;
	// The cards drawn now, by book path, so a cover that arrives finds its card (stage 4.8: and the
	// small cover places in Group cards).
	private cards = new Map<string, HTMLElement>();
	private smallCovers = new Map<string, HTMLElement>();
	// Stage 4.8 step 6: the group opened (null: the Shelf with its Group cards), and where the Shelf
	// was scrolled to before it opened.
	private openGroup: string | null = null;
	private shelfScroll = 0;

	// Stage 11.5 step 4: the part shown, the top bar, each part's element, the row under the bar that
	// belongs to a part (the Shelf's, Import's), and where each part was scrolled to.
	private part: PagePart = "shelf";
	private partShown = false;
	private tabs: PageTabs | null = null;
	private partEls = new Map<PagePart, HTMLElement>();
	private partRows = new Map<PagePart, HTMLElement>();
	private partScroll = new Map<PagePart, number>();
	private importPart: ImportPart | null = null;
	private statsPart: StatsPart | null = null; // step 5
	private settingsPart: SettingsPart | null = null; // step 6
	private vocabularyPart: VocabularyPart | null = null; // stage 5 step 2
	private nextVisit: VisitChoice | null = null; // stage 5 step 5: what a click in Statistics chose

	// What you chose in the top row. The search isn't saved; the filters and the sort are (stage 4.6:
	// read from data.json when the tab opens, saved at each change, remember()).
	private search = "";
	private chosen: FilterChoices = allChoices();
	private sort: Sort;

	// The top row's parts, drawn once; and the part below it, drawn again and again.
	private top: HTMLElement | null = null;
	private searchBox: HTMLInputElement | null = null;
	private dropdowns = new Map<FilterId, HTMLSelectElement>();
	private resetButton: HTMLButtonElement | null = null;
	private directionButton: HTMLElement | null = null;
	private sortSelect: HTMLSelectElement | null = null;
	private lwtButton: HTMLElement | null = null;
	private sizeButtons = new Map<CardSize, HTMLElement>();
	private body: HTMLElement | null = null;

	constructor(leaf: WorkspaceLeaf, plugin: ObReaderPlugin) {
		super(leaf);
		this.plugin = plugin;
		this.chosen = { ...plugin.settings.shelf.filters };
		this.sort = { ...plugin.settings.shelf.sort };
		// The Shelf takes part in the tab's history, so Obsidian's ← comes back here from a book.
		this.navigation = true;
		// Release 1.15.0: the keys of a quick review (spec §6), while this tab is in front. Without a review
		// they go on to Obsidian, as before (true).
		this.scope = new Scope(this.app.scope);
		for (const [key, reviewKey] of REVIEW_KEYS) {
			this.scope.register([], key, (event) => !(this.vocabularyPart?.pressReviewKey(reviewKey, event.repeat) ?? false));
		}
	}

	getViewType(): string {
		return VIEW_TYPE_SHELF;
	}

	getDisplayText(): string {
		return partTitle(this.part);
	}

	getIcon(): string {
		return ICONS.shelf;
	}

	async onOpen(): Promise<void> {
		const el = this.contentEl;
		el.addClass("ob-reader-shelf");
		// The top bar and the rows under it, staying at the top (stage 11.5).
		const head = el.createDiv({ cls: "ob-reader-page-head" });
		this.tabs = new PageTabs(head.createDiv(), (part) => this.choosePart(part));
		const shelfRow = head.createDiv({ cls: "ob-reader-shelf-top" });
		this.drawTop(shelfRow);
		this.partRows.set("shelf", shelfRow);
		const importRow = head.createDiv({ cls: "ob-reader-part-row" });
		this.partRows.set("import", importRow);
		const statsRow = head.createDiv({ cls: "ob-reader-part-row" }); // step 8: the period chips
		this.partRows.set("stats", statsRow);
		const vocabularyRow = head.createDiv({ cls: "ob-reader-part-row" }); // stage 5: search, language, Status, order, 👁
		this.partRows.set("vocabulary", vocabularyRow);
		// Each part's place. The Shelf's is "body", as before stage 11.5.
		for (const part of PAGE_PARTS) {
			this.partEls.set(part, el.createDiv({ cls: `ob-reader-page-part ob-reader-${part}-part` }));
		}
		this.body = this.partEls.get("shelf") ?? null;
		this.body?.addClass("ob-reader-shelf-body");
		this.importPart = new ImportPart(this.plugin, importRow, this.partEls.get("import") ?? el, () => this.choosePart("shelf"));
		this.statsPart = new StatsPart(this.plugin, statsRow, this.partEls.get("stats") ?? el, {
			book: (file, event) => void this.openBook(file, event),
			words: (visit) => this.showWords(visit),
		});
		this.settingsPart = new SettingsPart(this.plugin, this.partEls.get("settings") ?? el);
		this.vocabularyPart = new VocabularyPart(this.plugin, vocabularyRow, this.partEls.get("vocabulary") ?? el, el, () =>
			this.plugin.pagePartChanged(this.leaf),
		);
		// EPUBs' own titles are in the covers list: read it first (it's small), so they're there at once.
		await this.plugin.covers.load();
		// Obsidian calls setState right after this, with the part saved in the tab, and that draws
		// it. Only if it doesn't (no saved state at all), the Shelf is drawn here a moment later.
		window.setTimeout(() => {
			if (!this.partShown) this.showPart(this.part);
		}, 0);
		// Covers of books no longer on the Shelf go (spec §5.3). Stage 4.6: grey books keep theirs.
		void this.plugin.covers.tidy(new Set(this.books().map((book) => book.path)));
		// You came back to the Shelf's tab: draw it at once. (A moment later, so the book you left
		// has counted its last minutes first.)
		this.registerEvent(
			this.app.workspace.on("active-leaf-change", (leaf) => {
				if (leaf === this.leaf) this.drawIn(0);
			}),
		);
	}

	// --- The parts (stage 11.5 step 4, spec §5) ---

	getState(): Record<string, unknown> {
		return { part: this.part };
	}

	// Obsidian gives the tab's saved state when the tab opens, and again at each switch (choosePart,
	// main.ts openShelf). An old Shelf tab has no part: it stays on the Shelf.
	async setState(state: unknown, result: ViewStateResult): Promise<void> {
		const part = partInState(state) ?? this.part;
		const changed = part !== this.part || !this.partShown;
		this.showPart(part);
		await super.setState(state, result);
		// Saved in the workspace, so Obsidian reopens the page at this part.
		if (changed) this.app.workspace.requestSaveLayout();
	}

	// A click in the top bar (or Import done): through Obsidian, so the tab's title follows.
	choosePart(part: PagePart): void {
		void this.leaf.setViewState({ type: VIEW_TYPE_SHELF, state: { part } });
	}

	// Stage 5 step 5 (spec §7): a click on a number or the bar in the Statistics page's Words card: the
	// Vocabulary part with those Statuses and that language, for this visit only (it isn't in the tab's
	// saved state).
	private showWords(visit: VisitChoice): void {
		this.nextVisit = visit;
		this.choosePart("vocabulary");
	}

	// Show one part: its element and its row; each part keeps where it was scrolled to.
	private showPart(part: PagePart): void {
		const before = this.part;
		if (this.partShown) this.partScroll.set(before, this.contentEl.scrollTop);
		this.part = part;
		this.partShown = true;
		this.tabs?.show(part);
		for (const [which, el] of this.partEls) el.toggleClass("is-hidden", which !== part);
		for (const [which, row] of this.partRows) row.toggleClass("is-hidden", which !== part);
		this.contentEl.toggleClass("is-shelf-part", part === "shelf");
		// The title line in the page's own header (beside ← →): Obsidian writes it once when the view
		// opens and draws again only the tab's title, so it's written here. (titleEl isn't in
		// Obsidian's public API; if it's ever gone, only that line keeps its first title.)
		(this as unknown as { titleEl?: HTMLElement }).titleEl?.setText(partTitle(part));
		if (part === "stats" && before !== "stats") this.statsPart?.resetToCurrent();
		// Stage 5 (spec §5): coming to the Vocabulary part from another part makes a new list, from the top.
		// (Release 1.15.0: a review going on is still there instead.)
		if (before === "vocabulary" && part !== "vocabulary") this.vocabularyPart?.leave();
		if (part === "vocabulary" && before !== "vocabulary") {
			this.vocabularyPart?.startVisit(this.nextVisit);
			this.partScroll.delete("vocabulary");
		}
		this.nextVisit = null;
		this.drawPart();
		this.contentEl.scrollTop = this.partScroll.get(part) ?? 0;
		if (part === "import" && before !== "import") this.importPart?.focus();
		// Stage 5 step 4 (spec §6): the Word card is there beside the Vocabulary part only.
		if (part !== before) this.plugin.pagePartChanged(this.leaf);
	}

	// Stage 5 step 4: the Word you clicked last in the Vocabulary part, while that part is shown. null: no
	// Word card beside this page.
	getClickedWord(): ClickedWord | null {
		return this.partShown && this.part === "vocabulary" ? (this.vocabularyPart?.getClickedWord() ?? null) : null;
	}

	// Draw the part shown. Parts not shown aren't drawn: each is drawn when it's shown again.
	private drawPart(): void {
		if (this.part === "shelf") this.draw(); // keeps its own scroll place
		else if (this.part === "import") {
			const scrollTop = this.contentEl.scrollTop;
			this.importPart?.draw();
			this.contentEl.scrollTop = scrollTop;
		} else if (this.part === "stats") this.statsPart?.draw(); // step 5
		else if (this.part === "settings") this.settingsPart?.draw(); // step 6: redrawn only if a setting changed elsewhere
		else if (this.part === "vocabulary") this.vocabularyPart?.draw(); // stage 5: the same list, brought up to date
	}

	// Stage 5 step 3 (spec §5): a Word changed somewhere (this list, the Word card, a Reader, Undo, Excel;
	// main.ts statusesChanged): its row follows at once, in its place. Only while you see the list: else it
	// follows when the part is drawn next, when you come back to this tab.
	statusesChanged(): void {
		if (this.partShown && this.part === "vocabulary" && this.contentEl.isShown()) this.vocabularyPart?.draw();
	}

	// Stage 5 step 5: a file or a folder was renamed or moved (main.ts followRename): the Vocabulary part's
	// chosen book follows, and its menu when the page is drawn next.
	textRenamed(oldPath: string, newPath: string): void {
		this.vocabularyPart?.textRenamed(oldPath, newPath);
		this.drawSoon();
	}

	// Stage 11.5 step 6: a setting changed (main.ts settingsChanged): the ⚙ part follows.
	settingsChanged(from: SettingsDrawer): void {
		this.settingsPart?.changed(from, this.partShown && this.part === "settings");
		this.vocabularyPart?.settingsChanged(); // release 1.15.0: Start review needs a kind of question
	}

	async onClose(): Promise<void> {
		this.stopTimer();
		closeNoteBox(this.containerEl); // stage 4.8: a Book note's box over the Shelf
		this.settingsPart?.close(); // stage 11.5 step 6: stop following Dictionary downloads
		this.vocabularyPart?.close(); // stage 5: its Status box may be open

		// Stop making covers, and free the pictures kept in memory.
		this.plugin.covers.forget();
		this.cards.clear();
		this.smallCovers.clear();
	}

	// Something changed: draw again in about a second (many changes at once → one drawing).
	drawSoon(): void {
		if (this.drawTimer === null) this.drawIn(DRAW_EVERY_MS);
	}

	private drawIn(ms: number): void {
		this.stopTimer();
		this.drawTimer = window.setTimeout(() => {
			this.drawTimer = null;
			if (this.partShown) this.drawPart();
		}, ms);
	}

	private stopTimer(): void {
		if (this.drawTimer !== null) window.clearTimeout(this.drawTimer);
		this.drawTimer = null;
	}

	// --- The Shelf's row (spec §3, §6), drawn once ---

	private drawTop(top: HTMLElement): void {
		this.top = top;
		top.addClass("ob-reader-page-toolbar");

		// The search box: the books are drawn again as you type.
		const search = top.createEl("input", {
			type: "search",
			cls: "ob-reader-shelf-search ob-reader-page-search",
			attr: { placeholder: TEXTS.shelfSearch, spellcheck: "false" },
		});
		search.addEventListener("input", () => {
			this.search = search.value;
			this.drawReset();
			this.draw();
		});
		this.searchBox = search;

		// The filters, one drop-down each, all drawn the same way from the list (FILTERS).
		for (const filter of FILTERS) {
			const select = top.createEl("select", { cls: "dropdown ob-reader-shelf-filter ob-reader-page-filter" });
			this.dropdowns.set(filter.id, select);
			select.addEventListener("change", () => {
				this.chosen[filter.id] = select.value;
				this.markChosen(select);
				this.remember();
				this.draw();
			});
		}

		// Reset (stage 4.6, step 3, the human's wish): every filter back to All, in one click. Stage 4.8
		// step 6 (the human's change): and the search box emptied. The sort (and a group you opened)
		// stay. Greyed out while there's nothing to reset.
		this.resetButton = top.createEl("button", { cls: "ob-reader-shelf-reset ob-reader-page-toggle", text: TEXTS.resetFilters });
		this.resetButton.addEventListener("click", () => this.clearSearchAndFilters());

		const viewGroup = top.createDiv({ cls: "ob-reader-page-row-group ob-reader-page-row-end" });
		// Sort, and ⇅ beside it.
		const sortGroup = viewGroup.createDiv({ cls: "ob-reader-shelf-sort-group" });
		const sortSelect = sortGroup.createEl("select", { cls: "dropdown ob-reader-shelf-sort" });
		for (const key of SORT_KEYS) sortSelect.createEl("option", { value: key });
		this.sortSelect = sortSelect;
		sortSelect.value = this.sort.key;
		sortSelect.addEventListener("change", () => {
			// Another sort starts in its own natural direction (spec §6.3).
			this.sort = naturalSort(sortSelect.value as SortKey);
			this.remember();
			this.drawDirection();
			this.draw();
		});
		this.directionButton = sortGroup.createEl("button", { cls: "clickable-icon ob-reader-shelf-direction ob-reader-page-toggle" });
		this.directionButton.addEventListener("click", () => {
			this.sort = { ...this.sort, descending: !this.sort.descending };
			this.remember();
			this.drawDirection();
			this.draw();
		});
		this.drawDirection();

		viewGroup.createSpan({ cls: "ob-reader-page-row-divider" });

		// "Show LWT progress" (stage 3): looks pressed while on; remembered in data.json.
		this.lwtButton = viewGroup.createEl("button", { cls: "ob-reader-shelf-lwt ob-reader-page-toggle", text: TEXTS.showLwtProgress });
		this.lwtButton.addEventListener("click", () => {
			const shelf = this.plugin.settings.shelf;
			shelf.showLwtProgress = !shelf.showLwtProgress;
			void this.plugin.saveSettings();
			this.drawLwt();
			this.drawDirection(); // ⇅'s hint too
			this.draw();
		});
		this.drawLwt();

		// Card size S · M · L (stage 3.5, spec §10): three small buttons in one group, the chosen one
		// looks pressed. A click changes the size at once (only the CSS: the cards aren't drawn again).
		const sizes = viewGroup.createDiv({ cls: "ob-reader-shelf-sizes ob-reader-page-seg" });
		for (const size of CARD_SIZES) {
			const button = sizes.createEl("button", { cls: "ob-reader-shelf-size ob-reader-page-seg-btn", text: TEXTS.cardSizes[size] });
			setTooltip(button, TEXTS.cardSizeHints[size], { delay: TOOLTIP_DELAY_MS });
			button.addEventListener("click", () => {
				if (this.plugin.settings.shelf.cardSize === size) return;
				this.plugin.settings.shelf.cardSize = size;
				void this.plugin.saveSettings();
				this.drawSize();
			});
			this.sizeButtons.set(size, button);
		}
		this.drawSize();
		// Stage 11.5: Import isn't here any more; it's the ⬇ icon in the top bar.
	}

	// The drop-downs' choices: "Language: All", then the filter's own choices. Only the Language
	// drop-down's choices can change (books with a new language); it's drawn again only then.
	private drawChoices(books: ShelfBook[]): void {
		for (const filter of FILTERS) {
			const select = this.dropdowns.get(filter.id);
			if (select === undefined) continue;
			const name = (value: string) => this.choiceName(filter.id, value);
			const values = [ALL, ...filter.choices(books, name)];
			const drawn = Array.from(select.options).map((option) => option.value);
			if (drawn.join("\n") === values.join("\n")) continue;
			select.empty();
			for (const value of values) {
				const text = value === ALL ? TEXTS.filterAll(TEXTS.filterNames[filter.id]) : name(value);
				select.createEl("option", { value, text });
			}
			// The language you chose has gone from the Shelf: back to All (and saved so).
			if (!values.includes(this.chosen[filter.id])) {
				this.chosen[filter.id] = ALL;
				this.remember();
			}
			select.value = this.chosen[filter.id];
			this.markChosen(select);
		}
	}

	// A choice as the drop-down shows it: "EPUB", "Deutsch", "Not set", "Reading".
	private choiceName(id: FilterId, value: string): string {
		if (id === "state") return TEXTS.readingStates[value as keyof typeof TEXTS.readingStates] ?? value;
		if (id === "place") return TEXTS.places[value as keyof typeof TEXTS.places] ?? value;
		if (value === NOT_SET) return TEXTS.languageNotSet;
		// Its own name (Deutsch, 日本語), as everywhere in Ob Reader; a name typed by hand as typed.
		return this.plugin.languages.find(value)?.ownName ?? value;
	}

	// A filter that isn't on All gets a coloured border (spec §6.2).
	private markChosen(select: HTMLSelectElement): void {
		select.toggleClass("is-chosen", select.value !== ALL);
		this.drawReset();
	}

	// Reset is greyed out while the search box is empty and every filter is on All.
	private drawReset(): void {
		if (this.resetButton !== null) this.resetButton.disabled = !isNarrowed(this.search, this.chosen);
	}

	// ⇅'s picture and hint follow the direction: "Newest first", "A → Z"…
	private drawDirection(): void {
		const button = this.directionButton;
		if (button === null) return;
		button.empty();
		setIcon(button, this.sort.descending ? ICONS.sortDescending : ICONS.sortAscending);
		setTooltip(button, TEXTS.sortDirection(this.sort.key, this.sort.descending, this.lwtOn()), { delay: TOOLTIP_DELAY_MS });
	}

	// The button's look and hint, and the Sort list's words, follow "Show LWT progress".
	private drawLwt(): void {
		const on = this.lwtOn();
		if (this.lwtButton !== null) {
			this.lwtButton.toggleClass("is-active", on);
			this.lwtButton.setAttr("aria-pressed", String(on));
			setTooltip(this.lwtButton, TEXTS.showLwtProgressHint(on), { delay: TOOLTIP_DELAY_MS });
		}
		for (const option of Array.from(this.sortSelect?.options ?? [])) {
			const key = option.value as SortKey;
			option.text = TEXTS.sortBy((on ? TEXTS.sortKeysLwt[key] : undefined) ?? TEXTS.sortKeys[key]);
		}
	}

	// The chosen size: its button pressed, and the cards' width and look (styles.css: the width as a
	// CSS variable, and a class for what scales with it).
	private drawSize(): void {
		const chosen = this.plugin.settings.shelf.cardSize;
		for (const [size, button] of this.sizeButtons) {
			button.toggleClass("is-active", size === chosen);
			button.setAttr("aria-pressed", String(size === chosen));
			this.contentEl.toggleClass(`ob-reader-shelf-size-${size}`, size === chosen);
		}
		this.contentEl.setCssProps({ "--ob-reader-card-width": `${CARD_WIDTHS[chosen]}px` });
	}

	// Stage 4.6 (spec §7): the filters and the sort go into data.json.
	private remember(): void {
		const shelf = this.plugin.settings.shelf;
		shelf.filters = { ...this.chosen };
		shelf.sort = { ...this.sort };
		void this.plugin.saveSettings();
	}

	private lwtOn(): boolean {
		return this.plugin.settings.shelf.showLwtProgress;
	}

	// "Clear search and filters" (and Reset, stage 4.8): the search box empty and every filter on All
	// (the sort stays).
	private clearSearchAndFilters(): void {
		this.search = "";
		if (this.searchBox !== null) this.searchBox.value = "";
		this.chosen = allChoices();
		for (const select of this.dropdowns.values()) {
			select.value = ALL;
			this.markChosen(select);
		}
		this.remember();
		this.draw();
	}

	// A click on a card's tag chip (stage 4.8 step 6): the search box gets "#tag".
	private searchTag(tag: string): void {
		this.search = `#${tag}`;
		if (this.searchBox !== null) this.searchBox.value = this.search;
		this.drawReset();
		this.draw();
	}

	// Open a group (a click on its card), or go back to the Shelf (null), where you were.
	private showGroup(name: string | null): void {
		if (name !== null && this.openGroup === null) this.shelfScroll = this.contentEl.scrollTop;
		this.openGroup = name;
		this.draw();
		this.contentEl.scrollTop = name === null ? this.shelfScroll : 0;
	}

	// A Group card's menu: Rename group…, Ungroup.
	private showGroupMenu(name: string, event: MouseEvent): void {
		const menu = new Menu();
		menu.setUseNativeMenu(false);
		menu.addItem((item) =>
			item
				.setTitle(TEXTS.renameGroup)
				.setIcon(ICONS.renameGroup)
				.onClick(() => openRenameGroup(this.app, this.plugin, name)),
		);
		menu.addItem((item) =>
			item
				.setTitle(TEXTS.ungroup)
				.setIcon(ICONS.ungroup)
				.onClick(() => {
					this.plugin.fileRecords.renameGroup(name, "");
					new Notice(TEXTS.ungrouped(name));
				}),
		);
		menu.showAtMouseEvent(event);
	}

	// --- Drawing the books ---

	private draw(): void {
		const body = this.body;
		if (body === null || this.part !== "shelf") return;
		const el = this.contentEl;
		const scrollTop = el.scrollTop; // kept, so a new drawing doesn't jump to the top
		body.empty();
		this.cards.clear();
		this.smallCovers.clear();
		const all = this.books();
		this.top?.toggleClass("is-empty-shelf", all.length === 0);
		body.toggleClass("is-empty-shelf", all.length === 0);
		if (all.length === 0) {
			this.drawEmpty(body);
			return;
		}
		this.drawChoices(all);
		const lwt = this.lwtOn();
		const books = shelfList(all, this.search, this.chosen, this.sort, lwt);
		const count = isNarrowed(this.search, this.chosen) ? TEXTS.shelfCountOf(books.length, all.length) : TEXTS.shelfCount(all.length);
		body.createDiv({ cls: "ob-reader-shelf-count ob-reader-page-count-pill", text: count });
		if (books.length === 0) {
			this.drawNoMatch(body);
			return;
		}
		// Stage 4.8 step 6: searching or filtering → one list; a group opened → its books; else the
		// Group cards, then the books in no group.
		let shown = books;
		let groups: { name: string; books: ShelfBook[] }[] = [];
		if (!isNarrowed(this.search, this.chosen)) {
			const inGroup = this.openGroup === null ? [] : booksInGroup(books, this.openGroup);
			if (inGroup.length === 0) this.openGroup = null; // its last book left it (or it was renamed)
			if (this.openGroup !== null) {
				shown = inGroup;
				this.drawGroupHeading(body, this.openGroup, inGroup.length);
			} else {
				const parts = groupCards(books);
				groups = parts.groups;
				shown = parts.loose;
			}
		}
		const grid = body.createDiv({ cls: "ob-reader-shelf-grid" });
		for (const group of groups) {
			const { card, places } = drawGroupCard(grid, group.name, group.books);
			for (const [path, place] of places) this.smallCovers.set(path, place);
			card.addEventListener("click", () => this.showGroup(group.name));
			card.addEventListener("contextmenu", (event) => {
				event.preventDefault();
				this.showGroupMenu(group.name, event);
			});
		}
		for (const book of shown) {
			const card = drawBookCard(grid, book, lwt, (tag) => this.searchTag(tag));
			this.cards.set(book.path, card);
			const file = book.file;
			if (file === null) {
				// A grey card (stage 4.6): every click opens its box; nothing opens a tab.
				card.addEventListener("click", () => openAwayModal(this.plugin, book.title, book.path));
				card.addEventListener("auxclick", (event) => {
					if (event.button === 1) openAwayModal(this.plugin, book.title, book.path);
				});
			} else {
				card.addEventListener("click", (event) => void this.openBook(file, event));
				// A middle click opens it in a new tab, as in Obsidian's file list.
				card.addEventListener("auxclick", (event) => {
					if (event.button === 1) void this.openBook(file, event, true);
				});
			}
			// Right-click: the card's menu (spec §8).
			card.addEventListener("contextmenu", (event) => {
				event.preventDefault();
				showCardMenu(this.plugin, book, event, this.containerEl, () => this.drawIn(0));
			});
		}
		el.scrollTop = scrollTop;
		// Covers not in memory yet: made or read one by one, in the order of the cards (a Group card's
		// first 4 books first).
		const missing: TFile[] = [];
		const wanted = [...groups.flatMap((group) => group.books.filter((book) => this.smallCovers.has(book.path))), ...shown];
		for (const book of wanted) {
			if (book.cover !== null) continue;
			if (book.file !== null) missing.push(book.file);
			// A grey card's cover is only read from .covers/ (it can't be made: no file).
			else void this.plugin.covers.awayCover(book.path).then((url) => this.coverArrived(book.path, url, false));
		}
		this.plugin.covers.want(missing, (path, url, titleChanged) => this.coverArrived(path, url, titleChanged));
	}

	// A cover is ready: put it on its card (if the card is still there). An EPUB's own title read for
	// the first time: the Shelf is drawn again soon, with that title.
	private coverArrived(path: string, url: string | null, titleChanged: boolean): void {
		const card = this.cards.get(path);
		if (url !== null && card?.isConnected === true) showCover(card, url);
		const place = this.smallCovers.get(path);
		if (url !== null && place?.isConnected === true) showSmallCover(place, url);
		if (titleChanged) this.drawSoon();
	}

	// An opened group's heading: ← and its name, and its number of books.
	private drawGroupHeading(body: HTMLElement, name: string, count: number): void {
		const heading = body.createDiv({ cls: "ob-reader-shelf-group-heading" });
		const back = heading.createEl("button", { cls: "clickable-icon ob-reader-shelf-back" });
		setIcon(back, ICONS.backToShelf);
		setTooltip(back, TEXTS.backToShelf, { delay: TOOLTIP_DELAY_MS });
		back.addEventListener("click", () => this.showGroup(null));
		heading.createSpan({ cls: "ob-reader-shelf-group-name", text: name });
		heading.createSpan({ cls: "ob-reader-shelf-group-count", text: String(count) });
	}

	// Search or filters hide every book (spec §2).
	private drawNoMatch(el: HTMLElement): void {
		const none = el.createDiv({ cls: "ob-reader-shelf-no-match" });
		none.createDiv({ cls: "ob-reader-shelf-empty-title", text: TEXTS.shelfNoMatch });
		const clear = none.createEl("button", { text: TEXTS.clearSearchAndFilters });
		clear.addEventListener("click", () => this.clearSearchAndFilters());
	}

	// The empty Shelf (spec §2). Import books shows the Import part (stage 11.5).
	private drawEmpty(el: HTMLElement): void {
		const empty = el.createDiv({ cls: "ob-reader-shelf-empty" });
		setIcon(empty.createDiv({ cls: "ob-reader-shelf-empty-icon" }), ICONS.shelf);
		empty.createDiv({ cls: "ob-reader-shelf-empty-title", text: TEXTS.shelfEmpty });
		empty.createDiv({ text: TEXTS.shelfEmptyTip(BOOK_TYPE_NAMES) });
		const importButton = empty.createEl("button", { cls: "mod-cta", text: TEXTS.importBooks });
		importButton.addEventListener("click", () => this.choosePart("import"));
	}

	// Every Shelf book that's in the vault, with its numbers (in no special order: shelfList sorts).
	// Stage 4.6: and every book Not in this vault, with file: null (a grey card).
	private books(): ShelfBook[] {
		const reading = this.plugin.shelfReading();
		const books: ShelfBook[] = [];
		for (const [path, record] of this.plugin.fileRecords.shelfBooks()) {
			const file = this.app.vault.getFileByPath(path);
			if (file === null || !BOOK_FILE_EXTENSIONS.includes(file.extension)) continue;
			books.push({
				file,
				path,
				record,
				reading: reading.get(path) ?? null,
				title: this.plugin.shownNameOf(path), // stage 4.8: the Shown name (card, Title sort, search)
				cover: this.plugin.covers.coverNow(file),
			});
		}
		for (const [path, record] of this.plugin.fileRecords.awayBooks()) {
			if (!BOOK_FILE_EXTENSIONS.includes(fileType(path))) continue;
			books.push({
				file: null,
				path,
				record,
				reading: reading.get(path) ?? null,
				title: this.plugin.shownNameOf(path),
				cover: this.plugin.covers.awayCoverNow(path),
			});
		}
		return books;
	}

	// A click opens the book in a new tab beside this one, so the Shelf stays open (the human's rule,
	// 2027-01-01; before: in this tab). Is the book open already: its tab comes to the front. Ctrl+click,
	// as everywhere in Obsidian, and a middle click always open another tab. Stage 3 (spec
	// §11.2): in the view used last (the patch in last-view-patch.ts chooses it, as for every way of opening).
	// Stage 4.7 (spec §4): a PDF opens in Obsidian's own PDF view at your page (its Bookmark).
	private async openBook(file: TFile, event: MouseEvent, newTab = false): Promise<void> {
		const { workspace } = this.app;
		const where = newTab ? "tab" : Keymap.isModEvent(event);
		const open = where === false ? tabOfBook(this.app, file.path) : null;
		if (open) {
			await workspace.revealLeaf(open);
			workspace.setActiveLeaf(open, { focus: true });
			return;
		}
		await workspace.getLeaf(where === false ? "tab" : where).openFile(file, shelfOpenState(this.plugin, file));
	}
}
