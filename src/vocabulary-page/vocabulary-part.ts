// The Vocabulary part of the Ob Reader page (生词本, stage 5 steps 2 to 5, spec §3–§7): your saved Words of one
// language, for going through your Learning Words.
//
//   [Search…] [Deutsch ▾] [Status: Learning ▾] [All books ▾] [All chapters ▾]  [Reset] [Sort: Status changed ▾] [⇅]  [👁] [Start review]
//   108 Words · 1 changed
//   ──────────────────────────────────────────────────────────────────────
//   die Welt 🔊   n. world                             [1] [2] [3] [Known]
//   Hier leben Menschen aus der ganzen Welt.
//   ──────────────────────────────────────────────────────────────────────
//
// The row of controls (under the page's top bar) is drawn ONCE, so typing in the search box never
// loses its place. The list under it is drawn from word-list.ts's rows. What you choose is saved in
// data.json ("vocabularyPage"); the search, the Book and the Chapter aren't.
//
// Book and Chapter (step 5): every saved Word that appears in that text. The rules are in book-words.ts, the
// reading in book-words-file.ts, the boxes you type in in menu-box.ts (release 1.14.1). A long book takes a moment, so newList() may have to wait for it (openBook):
// the old list stays, then "Opening the book…" shows, then the new list comes.
//
// A visit (step 5): a click on a number in Statistics opens this part with that language and those
// Statuses, for that visit only (startVisit … leave). What you choose yourself meanwhile is saved as always.
//
// IMPORTANT: the list keeps still while you read it (spec §5). There are two different things:
// - newList(): a new list, from the top. Only when you ask for one: another language, Status or order,
//   the search, or coming to this part from another part (startVisit).
// - bringUpToDate(): the same Words in the same order. A changed Status only changes its row's buttons,
//   and the row turns pale; only a row whose Meanings or Sentence changed is drawn again, in its place.
//   That's what draw() does, because the page calls draw() often: when a Word changes (also from the
//   Word card, a Reader, Undo or Excel), when the Reading log or a File record changes, and each time
//   you come back to its tab.
//
// 200 rows are drawn at first, and 200 more whenever you come near the end ("All" can be thousands).
//
// 👁 hides the Meanings, and the article button beside it ("der/die/das") hides the articles, each on its
// own (the human's change in step 3). Only a CSS class on the list, so nothing moves. A grey bar covers
// each; a click on a bar shows only what is under it, and another click there hides it again. So does its
// button, or a new list. The article button is there only for a language with articles (articlesOf).
//
// A click on a row opens its Word in the Word card (step 4). The part remembers it, as the Reader does with
// its outlined Word: its row stays marked, and the card shows it again when you come back here
// (getClickedWord; main.ts frontCard decides when the card is open).
//
// A click on an empty place unselects it (release 1.14.1): the row loses its color, and the card closes.
//
// Start review (release 1.15.0) puts a quick review (review/review-screen.ts) in the list's place. The list
// and the row of controls are only hidden (.is-reviewing), so they come back as they were, at the same place.
// While a review runs, draw() leaves everything alone. It waits while you look at another part of the page
// (the human's change); only a number clicked in Statistics ends it, because that asks for a list.
//
// The articles (articles.ts) need the Dictionary. Its first reading takes a moment, so the rows show at
// once and get their articles when it's there.

import { Notice, setIcon, setTooltip } from "obsidian";
import type ObReaderPlugin from "../main";
import { type LanguageRecord, languageRecordFor } from "../language-records";
import { chosenKinds, needsVoice, QUESTION_KINDS } from "../review/question-kinds";
import { type ReviewKey, ReviewScreen } from "../review/review-screen";
import { ReviewSession } from "../review/review-session";
import { pickWords, reviewWord } from "../review/review-words";
import { SpeakButtons } from "../speech/speak-buttons";
import { wordSpeech } from "../speech/speech-rules";
import type { ClickedWord } from "../words/sentences";
import type { Status } from "../words/statuses";
import type { VocabularyEntry } from "../words/vocabulary";
import { renamedPath } from "../words/sentence-list";
import { countStatuses } from "../stats/stats-words";
import { TOOLTIP_DELAY_MS } from "../views/tooltips";
import { articleOf, articlesOf, shownWord } from "./articles";
import { type ChapterLine, bookMenu, bookMenuLines, chapterMenuLines, entriesIn } from "./book-words";
import { BookWordsFiles, type TextWords } from "./book-words-file";
import { MenuBox } from "./menu-box";
import { StatusBox } from "./status-box";
import {
	LEARNING_STATUSES,
	ROW_STATUSES,
	type VocabularyPageSettings,
	WORD_ORDERS,
	naturalOrder,
	type WordOrder,
	type WordRow,
	changedCount,
	clickedRow,
	isExactly,
	rowNow,
	sameRowText,
	wordRows,
} from "./word-list";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";

const ROWS_AT_A_TIME = 200;
// More rows are drawn when less than this is left under what you see.
const NEAR_THE_END_PX = 2000;
// "Opening the book…" shows only when it takes longer than this, as in the Reader.
const OPENING_MESSAGE_DELAY = 300;
// The mouse moved more than this between press and click: a drag.
const DRAG_PX = 5;
// On a row whose grey bar you clicked, one for each bar.
const MEANINGS_REVEALED = "is-meanings-revealed";
const ARTICLE_REVEALED = "is-article-revealed";
// On the part and its row of controls while a quick review runs.
const REVIEWING = "is-reviewing";
// The languages whose missing voice a review has told you about (once each, until Obsidian closes).
const toldNoVoice = new Set<string>();
// The row whose Word you clicked last (step 4).
const ON_CARD = "is-on-card";

// One language's Words: its code, its own name ("Deutsch"), and every saved Word in the file's order.
interface LanguageWords {
	code: string;
	name: string;
	entries: VocabularyEntry[];
}

// What a visit from Statistics chose for you.
export type VisitChoice = Pick<VocabularyPageSettings, "language" | "statuses">;

// The book you chose, in the menu of one language, and the number of its Chapter's line (null: All chapters).
interface ChosenBook {
	path: string;
	language: string;
	chapter: number | null;
}

// The list on the screen: whose Words; its rows in order, and each one's Status when the list was made;
// the elements of the rows drawn so far (the first ones); and the line "108 Words · 1 changed".
interface WordList {
	language: LanguageRecord;
	rows: WordRow[];
	first: readonly Status[];
	drawn: HTMLElement[];
	el: HTMLElement;
	count: HTMLElement;
	words: ReadonlySet<string> | null; // the chosen book's or Chapter's Words (null: All books)
	note: string; // "12 of 68 pages read", after the count
}

export class VocabularyPart {
	private search = "";
	private readonly searchBox: HTMLInputElement;
	private readonly languageSelect: HTMLSelectElement;
	private readonly statusBox: StatusBox;
	private readonly bookBox: MenuBox;
	private readonly chapterBox: MenuBox;
	private readonly resetButton: HTMLButtonElement;
	private readonly eyeButton: HTMLElement;
	private readonly articleButton: HTMLElement;
	private readonly reviewButton: HTMLButtonElement;
	private readonly reviewHold: HTMLElement; // around it: says why it's grey
	private readonly stopVoices: () => void;

	private readonly speakButtons: SpeakButtons; // the rows' 🔊s

	// The list now. null: the next draw() makes a new one.
	private list: WordList | null = null;

	// Step 4: the Word you clicked last, with its row as it was then. null: none yet.
	private clicked: { row: WordRow; language: LanguageRecord } | null = null;

	// Release 1.15.0: the quick review going on, and where the list was scrolled to before it.
	private review: { screen: ReviewScreen; scrollTop: number } | null = null;

	// Step 5: the book chosen (null: All books), the Texts read so far, and the one being read now.
	private book: ChosenBook | null = null;
	private readonly bookWords: BookWordsFiles;
	private opening: string | null = null;
	private visit: Partial<VisitChoice> | null = null; // a visit from Statistics

	// Release 1.14.1: the button went down on an empty place, and that press did nothing else.
	private emptyPress: PointerEvent | null = null;
	private selectedAtPress = ""; // the text that was selected then
	private selectOpened = false; // a normal drop-down (Language, Order) was opened, and may still be open

	// "row": the row under the top bar; "body": the list's place; "scroller": the page, which scrolls;
	// "unselected": there's no Word for the Word card any more.
	constructor(
		private readonly plugin: ObReaderPlugin,
		private readonly row: HTMLElement,
		private readonly body: HTMLElement,
		private readonly scroller: HTMLElement,
		private readonly unselected: () => void,
	) {
		this.speakButtons = new SpeakButtons(plugin);
		this.bookWords = new BookWordsFiles(plugin);
		row.addClass("ob-reader-page-toolbar", "ob-reader-vocabulary-top");
		this.searchBox = row.createEl("input", {
			type: "search",
			cls: "ob-reader-shelf-search ob-reader-page-search",
			attr: { placeholder: TEXTS.vocabularySearch, spellcheck: "false" },
		});
		this.searchBox.addEventListener("input", () => {
			this.search = this.searchBox.value;
			this.newList();
		});

		this.languageSelect = row.createEl("select", { cls: "dropdown" });
		this.languageSelect.addEventListener("change", () => this.choose({ language: this.languageSelect.value }));

		this.statusBox = new StatusBox(row, {
			ticked: () => this.settings.statuses,
			counts: () => countStatuses(entriesIn(this.chosenWords()?.entries ?? [], this.list?.words ?? null)),
			choose: (statuses) => this.choose({ statuses }),
		});

		this.bookBox = new MenuBox(plugin.app, row, "ob-reader-vocabulary-book", (path) => {
			const language = this.chosenWords()?.code;
			this.book = path === "" || language === undefined ? null : { path, language, chapter: null };
			this.chapterBox.toggle(false); // until the book is read
			this.newList();
		});
		this.chapterBox = new MenuBox(plugin.app, row, "ob-reader-vocabulary-book ob-reader-vocabulary-chapter", (chapter) => {
			if (this.book === null) return;
			this.book.chapter = chapter === "" ? null : Number(chapter);
			this.newList();
		});
		this.chapterBox.toggle(false);

		const viewGroup = row.createDiv({ cls: "ob-reader-page-row-group ob-reader-page-row-end" });
		// Reset (release 1.14.1, the human's wish), as on the Shelf: the search emptied, All Learning, All books. The
		// language, the order, 👁 and the articles stay. It stands left of the order (the human's choice), so it
		// keeps its place when the Chapter box comes and goes.
		this.resetButton = viewGroup.createEl("button", { cls: "ob-reader-shelf-reset ob-reader-page-toggle", text: TEXTS.resetFilters });
		this.resetButton.addEventListener("click", () => {
			this.setSearch("");
			this.book = null;
			this.choose({ statuses: [...LEARNING_STATUSES] });
		});
		// Sort, and ⇅ beside it: the Shelf's look, words and behaviour (release 1.14.1, layout-spec.md part 11).
		const sortGroup = viewGroup.createDiv({ cls: "ob-reader-shelf-sort-group" });
		const orderSelect = sortGroup.createEl("select", { cls: "dropdown ob-reader-shelf-sort" });
		for (const order of WORD_ORDERS) orderSelect.createEl("option", { value: order, text: TEXTS.sortBy(TEXTS.vocabularySortKeys[order]) });
		orderSelect.value = this.settings.order;
		const direction = sortGroup.createEl("button", { cls: "clickable-icon ob-reader-shelf-direction ob-reader-page-toggle" });
		const drawDirection = () => {
			const { order, descending } = this.settings;
			setIcon(direction, descending ? ICONS.sortDescending : ICONS.sortAscending);
			setTooltip(direction, TEXTS.sortDirection(order === "a-z" ? "title" : "added", descending, false), { delay: TOOLTIP_DELAY_MS });
		};
		orderSelect.addEventListener("change", () => {
			this.choose(naturalOrder(orderSelect.value as WordOrder));
			drawDirection();
		});
		direction.addEventListener("click", () => {
			this.choose({ descending: !this.settings.descending });
			drawDirection();
		});
		drawDirection();

		this.eyeButton = viewGroup.createEl("button", { cls: "clickable-icon ob-reader-page-toggle ob-reader-vocabulary-eye-button" });
		this.eyeButton.addEventListener("click", () => {
			this.saved.showMeanings = !this.saved.showMeanings;
			void this.plugin.saveSettings();
			this.list?.drawn.forEach((rowEl) => rowEl.removeClass(MEANINGS_REVEALED));
			this.drawHiding();
		});
		this.articleButton = viewGroup.createEl("button", {
			cls: "clickable-icon ob-reader-page-toggle ob-reader-vocabulary-article-button",
		});
		this.articleButton.addEventListener("click", () => {
			this.saved.showArticles = !this.saved.showArticles;
			void this.plugin.saveSettings();
			this.list?.drawn.forEach((rowEl) => rowEl.removeClass(ARTICLE_REVEALED));
			this.drawHiding();
		});
		this.drawHiding();
		this.reviewHold = viewGroup.createSpan({ cls: "ob-reader-vocabulary-review-hold" });
		this.reviewButton = this.reviewHold.createEl("button", { cls: "mod-cta ob-reader-vocabulary-review", text: TEXTS.reviewStart });
		this.reviewButton.addEventListener("click", () => this.startReview());
		this.stopVoices = plugin.readAloud.listenToVoices(() => this.settingsChanged());

		body.addEventListener("click", (event) => {
			const target = event.target as HTMLElement;
			const rowEl = target.closest<HTMLElement>(".ob-reader-vocabulary-row");
			if (rowEl === null) return;
			// The parts of a row with their own job come first: a Status button (and the small gaps beside
			// it), 🔊, and, while they're hidden, the Meanings and the article: a click shows them in this row,
			// another hides them again (the human's change in step 4). A click anywhere else opens the Word card.
			const button = target.closest<HTMLElement>(".ob-reader-vocabulary-row-status");
			if (button !== null) {
				this.pickStatus(rowEl, button.dataset.status);
				return;
			}
			// (The label "New" or "Ignored" has no job: a click there opens the card too.)
			if (target.closest(".ob-reader-vocabulary-row-statuses:not(.is-only-mark), .ob-reader-speak") !== null) return;
			const { showMeanings, showArticles } = this.settings;
			const onMeanings = target.closest(".ob-reader-vocabulary-meanings") !== null;
			const onArticle = target.closest(".ob-reader-vocabulary-article") !== null;
			// You just selected some of the row's text, to copy it: that isn't a click.
			if (this.selectedText() !== "") return;
			if (onMeanings && !showMeanings) rowEl.toggleClass(MEANINGS_REVEALED, !rowEl.hasClass(MEANINGS_REVEALED));
			else if (onArticle && !showArticles) rowEl.toggleClass(ARTICLE_REVEALED, !rowEl.hasClass(ARTICLE_REVEALED));
			else this.openOnCard(rowEl);
		});
		// Release 1.14.1: a click on an empty place unselects the Word. A click is two events: the button goes
		// down (pointerdown), then the click is done (click). An open menu closes at the first, and a text
		// selection goes away then too, so what the click is for is noted at pointerdown.
		scroller.addEventListener("pointerdown", (event) => {
			this.emptyPress = this.isEmptyPlace(event.target) && !this.closesMenu(event) ? event : null;
			this.selectedAtPress = this.selectedText();
			this.selectOpened = isSelect(event.target);
		});
		// A normal drop-down's list is drawn by the system. The click that closes it reaches the page too, with
		// the list closed already. So: it was opened, and the mouse hasn't moved over the page since it closed.
		scroller.addEventListener("keydown", (event) => {
			if (isSelect(event.target)) this.selectOpened = true;
		});
		scroller.addEventListener("pointermove", () => {
			if (this.selectOpened && !hasOpenSelect(row)) this.selectOpened = false;
		}, { passive: true });
		scroller.addEventListener("click", (event) => {
			if (this.emptyPress === null || !this.isEmptyPlace(event.target)) return;
			// You moved the mouse with the button down: not a click.
			if (Math.hypot(event.x - this.emptyPress.x, event.y - this.emptyPress.y) > DRAG_PX) return;
			const selected = this.selectedText();
			if (selected === "") this.unselect();
			// This click ends the text selection: a click on the page beside the text doesn't do that by itself.
			else if (selected === this.selectedAtPress) this.body.ownerDocument.getSelection()?.removeAllRanges();
		});
		scroller.addEventListener("scroll", () => this.drawMoreIfNear(), { passive: true });
	}

	// You came here from another part of the page: the next draw() makes a new list. With "visit" you clicked
	// a number in Statistics (step 5, spec §7): its language and Statuses count for this visit. All books and
	// no search then, so the list has as many Words as the number you clicked.
	startVisit(visit: VisitChoice | null = null): void {
		if (this.review !== null && visit === null) {
			// Back to the review. The button in the top bar you came with doesn't keep the keyboard, so Space means
			// Show answer or → again.
			(this.body.ownerDocument.activeElement as HTMLElement | null)?.blur();
			return;
		}
		this.stopReview();
		this.list = null;
		this.visit = visit === null ? null : { ...visit };
		if (visit !== null) {
			this.book = null;
			this.setSearch("");
		}
	}

	// You left for another part. A review stays as it is, with the list behind it; only its sound stops.
	leave(): void {
		if (this.review !== null) this.review.screen.stopSound();
		else this.stop();
	}

	// The tab closes.
	close(): void {
		this.stop();
		this.stopVoices();
	}

	private stop(): void {
		this.stopReview();
		this.statusBox.close();
		this.bookBox.close();
		this.chapterBox.close();
		this.speakButtons.clear();
		this.visit = null;
		this.opening = null; // a book still being read draws nothing here any more; its Words are kept
	}

	// A file or a folder was renamed or moved: the chosen book, and the rows' Sentences, follow it.
	textRenamed(oldPath: string, newPath: string): void {
		const moved = (path: string) => renamedPath(path, oldPath, newPath);
		const movedRow = (row: WordRow): WordRow => ({ ...row, textPath: moved(row.textPath), book: moved(row.book) });
		if (this.book) this.book.path = moved(this.book.path);
		if (this.clicked) this.clicked.row = movedRow(this.clicked.row);
		if (this.list) this.list.rows = this.list.rows.map(movedRow);
	}

	// The page draws its part again (often: see the top of this file).
	draw(): void {
		if (this.review !== null) {
			this.review.screen.bringUpToDate(); // the list follows when it comes back
			return;
		}
		if (this.list === null) this.newList();
		else this.bringUpToDate(this.list);
	}

	// --- The quick review (release 1.15.0) ---

	// Up to 10 Learning Words of the list you see. The Word card closes: it would show an answer.
	private startReview(): void {
		const list = this.list;
		const entries = this.chosenWords()?.entries;
		if (list === null || entries === undefined) return;
		const { code, nounsHaveCapital } = list.language;
		const pool = entries.map((entry) => reviewWord(entry, nounsHaveCapital, this.book?.path));
		const shown = new Set(list.rows.map((row) => row.word));
		const { quickReview, undoSeconds } = this.plugin.settings;
		const hasVoice = this.plugin.readAloud.voiceOf(code) !== null;
		const source = { kinds: chosenKinds(quickReview, this.plugin.reviewVoices()), pool, hasVoice };
		const words = pickWords(pool.filter(({ word }) => shown.has(word)), source, Math.random);
		if (words.length === 0) {
			new Notice(TEXTS.reviewNoWords, undoSeconds * 1000);
			return;
		}
		// You ticked a sound kind, and this language has no voice: other kinds take its place.
		const wantsSound = QUESTION_KINDS.some((kind) => needsVoice(kind) && !quickReview.untickedKinds.includes(kind.id));
		if (wantsSound && !hasVoice && !toldNoVoice.has(code)) {
			toldNoVoice.add(code);
			new Notice(this.plugin.noVoiceHelp(code), undoSeconds * 1000);
		}
		this.unselect();
		this.opening = null; // a book still being read: its list isn't wanted now
		const scrollTop = this.scroller.scrollTop;
		this.row.addClass(REVIEWING);
		this.body.addClass(REVIEWING);
		this.scroller.scrollTop = 0;
		const session = new ReviewSession(words, source, Math.random);
		const screen = new ReviewScreen(this.plugin, this.body, list.language, session, () => this.backToList());
		this.review = { screen, scrollTop };
	}

	// The review goes away; the list and its controls show again.
	private stopReview(): void {
		this.review?.screen.close();
		this.review = null;
		this.row.removeClass(REVIEWING);
		this.body.removeClass(REVIEWING);
	}

	// The same list, at the place where it was, with what changed meanwhile.
	private backToList(): void {
		const scrollTop = this.review?.scrollTop ?? 0;
		this.stopReview();
		this.draw();
		this.scroller.scrollTop = scrollTop;
	}

	// A key pressed in this tab (shelf-view.ts). false: no review, or the key isn't for it.
	pressReviewKey(key: ReviewKey, repeated: boolean): boolean {
		return this.body.isShown() && (this.review?.screen.pressKey(key, repeated) ?? false);
	}

	// Grey when no Word of the list is a Learning one, or no kind of question is ticked; the mouse over it
	// says why.
	private showReviewButton(list: WordList): void {
		const hasWord = list.rows.some((row) => LEARNING_STATUSES.some((status) => status === row.status));
		const hasKind = chosenKinds(this.plugin.settings.quickReview, this.plugin.reviewVoices()).length > 0;
		this.reviewButton.disabled = !hasWord || !hasKind;
		if (hasWord && hasKind) this.reviewHold.removeAttribute("aria-label");
		else setTooltip(this.reviewHold, hasWord ? TEXTS.reviewNoKind : TEXTS.reviewNoLearning, { delay: TOOLTIP_DELAY_MS });
	}

	// The kinds of question, or the voices, may be others now.
	settingsChanged(): void {
		if (this.list !== null) this.showReviewButton(this.list);
	}

	// --- The Word card (step 4, spec §6) ---

	// The Word you clicked last, as it's saved now (its Sentence may have changed since), or null before
	// your first click. The plugin asks when this part comes to the front, as it asks a Reader.
	getClickedWord(): ClickedWord | null {
		if (this.clicked === null) return null;
		const { row, language } = this.clicked;
		const entries = this.languages().find(({ code }) => code === language.code)?.entries;
		return clickedRow(rowNow(row, entries?.find((entry) => entry.word === row.word)), language);
	}

	private openOnCard(rowEl: HTMLElement): void {
		const list = this.list;
		const row = list?.rows[list.drawn.indexOf(rowEl)];
		if (!list || !row) return;
		this.clicked = { row, language: list.language };
		list.drawn.forEach((_, index) => this.showOnCard(list, index));
		void this.plugin.showWordCard(clickedRow(row, list.language), true);
	}

	// --- Unselect (release 1.14.1): no Word is on the Word card any more ---

	// The page beside and below the list, "108 Words", "No Words match". Not the page's head (the top bar, the
	// search box, the filters), not a row with the gaps in it, not a button. The page's other parts scroll in
	// the same place: only while this part is shown.
	private isEmptyPlace(target: EventTarget | null): boolean {
		if (!this.body.isShown()) return false;
		return (target as HTMLElement).closest(".ob-reader-page-head, .ob-reader-vocabulary-row, button") === null;
	}

	// This press only closes an open menu. (The Book and Chapter boxes close just after it: they're still open now.)
	private closesMenu(press: PointerEvent): boolean {
		return this.selectOpened || this.bookBox.isOpen || this.chapterBox.isOpen || this.statusBox.wasClosedBy(press);
	}

	private selectedText(): string {
		return this.body.ownerDocument.getSelection()?.toString() ?? "";
	}

	private unselect(): void {
		if (this.clicked === null) return;
		this.clicked = null;
		const list = this.list;
		list?.drawn.forEach((_, index) => this.showOnCard(list, index));
		this.unselected();
	}

	// Only a color, so the row keeps its height.
	private showOnCard(list: WordList, index: number): void {
		const isOnCard = this.clicked?.language.code === list.language.code && this.clicked.row.word === list.rows[index]?.word;
		list.drawn[index]?.toggleClass(ON_CARD, isOnCard);
	}

	// --- What you choose ---

	// What data.json remembers. Changed only by you: choose(), 👁 and the article button.
	private get saved(): VocabularyPageSettings {
		return this.plugin.settings.vocabularyPage;
	}

	// What counts now: a visit from Statistics goes before what is remembered.
	private get settings(): Readonly<VocabularyPageSettings> {
		return { ...this.saved, ...this.visit };
	}

	// You chose something: it's remembered, and in a visit it takes the place of what the visit chose.
	private choose(choice: Partial<VocabularyPageSettings>): void {
		Object.assign(this.saved, choice);
		if (choice.language !== undefined) delete this.visit?.language;
		if (choice.statuses !== undefined) delete this.visit?.statuses;
		void this.plugin.saveSettings();
		this.newList();
	}

	// The languages whose Vocabulary has Words (spec §4.1).
	private languages(): LanguageWords[] {
		return this.plugin.savedVocabularies().filter((language) => language.entries.length > 0);
	}

	// The one you chose; the first one if you never chose, or if it has no Words (any more). Your
	// choice stays saved then.
	private chosenWords(languages = this.languages()): LanguageWords | undefined {
		return languages.find((language) => language.code === this.settings.language) ?? languages[0];
	}

	// The language menu's lines and the Status box. The menu is filled again only when it changed.
	private drawControls(languages: LanguageWords[], chosen: LanguageWords): void {
		const select = this.languageSelect;
		const drawn = Array.from(select.options, (option) => option.value);
		if (drawn.join() !== languages.map((language) => language.code).join()) {
			select.empty();
			for (const { code, name } of languages) select.createEl("option", { value: code, text: name });
		}
		select.value = chosen.code;
		const language = languageRecordFor(chosen.code);
		const articles = language ? articlesOf(language.dictionary.meaningShape) : [];
		this.articleButton.setText(articles.join("/"));
		this.articleButton.toggle(articles.length > 0);
		this.drawBookMenu(chosen);
		this.statusBox.refresh();
		// Greyed out while there's nothing to reset.
		const onlyLearning = isExactly(this.settings.statuses, LEARNING_STATUSES);
		this.resetButton.disabled = this.search.trim() === "" && onlyLearning && this.book === null;
	}

	// "All books", your Shelf books of this language, then the other Texts your saved Sentences come from.
	private drawBookMenu(chosen: LanguageWords): void {
		const { fileRecords, comicTexts } = this.plugin;
		const card = (path: string, away: boolean) => ({
			path,
			title: this.plugin.shownNameOf(path),
			language: languageRecordFor(fileRecords.languageOf(path))?.code,
			away,
		});
		const menu = bookMenu({
			language: chosen.code,
			entries: chosen.entries,
			cards: [...fileRecords.shelfBooks().map(([path]) => card(path, false)), ...fileRecords.awayBooks().map(([path]) => card(path, true))],
			comicTexts: comicTexts.books(),
			chosen: this.book?.path ?? "",
		});
		this.bookBox.show(bookMenuLines(menu, TEXTS.vocabularyAllBooks, TEXTS.vocabularyOtherTexts), this.book?.path ?? "");
	}

	// The chosen book's Chapters, or nothing. Drawn with each new list.
	private drawChapterMenu(lines: readonly ChapterLine[]): void {
		this.chapterBox.toggle(lines.length > 0);
		if (lines.length === 0) return;
		this.chapterBox.show(chapterMenuLines(lines, TEXTS.vocabularyAllChapters), String(this.book?.chapter ?? ""));
	}

	// The chosen book must be read before its list can be made. Then the list is made, unless you chose
	// something else (or left) meanwhile.
	private async openBook(path: string, language: LanguageRecord): Promise<void> {
		if (this.opening === path) return;
		this.opening = path;
		const timer = window.setTimeout(() => {
			if (this.opening !== path) return;
			this.clearList();
			this.message(TEXTS.openingBook);
		}, OPENING_MESSAGE_DELAY);
		await this.bookWords.read(path, language);
		window.clearTimeout(timer);
		if (this.opening !== path) return;
		this.opening = null;
		this.newList();
	}

	// 👁 and the article button, and what they hide.
	private drawHiding(): void {
		const shown = this.settings.showMeanings;
		this.body.toggleClass("is-hiding-meanings", !shown);
		this.eyeButton.toggleClass("is-off", !shown);
		setIcon(this.eyeButton, shown ? ICONS.meaningsShown : ICONS.meaningsHidden);
		setTooltip(this.eyeButton, shown ? TEXTS.hideMeanings : TEXTS.showMeanings, { delay: TOOLTIP_DELAY_MS });
		const articlesShown = this.settings.showArticles;
		this.body.toggleClass("is-hiding-articles", !articlesShown);
		this.articleButton.toggleClass("is-off", !articlesShown);
		setTooltip(this.articleButton, articlesShown ? TEXTS.hideArticles : TEXTS.showArticles, { delay: TOOLTIP_DELAY_MS });
	}

	// --- The list ---

	private newList(): void {
		const languages = this.languages();
		const chosen = this.chosenWords(languages);
		const language = languageRecordFor(chosen?.code);
		this.row.toggleClass("is-empty-vocabulary", chosen === undefined);
		if (this.book?.language !== chosen?.code) this.book = null; // another language: All books again
		const book = this.book;
		let text: TextWords | null = null;
		if (book !== null && chosen !== undefined && language !== undefined) {
			text = this.bookWords.now(book.path, language, chosen.entries);
			if (text === null) {
				this.drawControls(languages, chosen);
				void this.openBook(book.path, language);
				return;
			}
		}
		this.opening = null;
		this.clearList();
		if (chosen === undefined || language === undefined) {
			const empty = this.message(TEXTS.vocabularyEmpty);
			empty.createDiv({ text: TEXTS.vocabularyEmptyTip });
			return;
		}
		// The book changed since you chose the Chapter, and has fewer lines now: All chapters.
		const chapter = text?.chapters[book?.chapter ?? -1] ?? null;
		if (book !== null && chapter === null) book.chapter = null;
		const words = text?.words(chapter) ?? null;

		const { statuses, order, descending } = this.settings;
		const choice = { language: chosen.code, statuses, order, descending, search: this.search, book: book?.path };
		const rows = wordRows(entriesIn(chosen.entries, words), choice);
		const card = this.body.createDiv({ cls: "ob-reader-vocabulary-card ob-reader-page-card" });
		const count = card.createDiv({ cls: "ob-reader-shelf-count ob-reader-page-card-head" });
		const el = card.createDiv({ cls: "ob-reader-vocabulary-list" });
		const list: WordList = { language, rows, first: rows.map((row) => row.status), drawn: [], el, count, words, note: text?.note ?? "" };
		this.list = list;
		this.drawControls(languages, chosen); // after the list: the Status box counts its book's Words
		this.drawChapterMenu(text?.chapters ?? []);
		this.showCount(list);
		if (text !== null && text.problem !== null) this.message(text.problem);
		else if (statuses.length === 0) this.message(TEXTS.vocabularyNoStatus);
		else if (rows.length === 0) this.drawNoMatch();
		this.drawMore();
		this.scroller.scrollTop = 0;
		// Only a Dictionary with articles is read for this (English has none).
		if (articlesOf(language.dictionary.meaningShape).length > 0) {
			void this.plugin.dictionaryReady(language).then(() => {
				if (this.list === list) list.drawn.forEach((_, index) => this.showArticle(list, index));
			});
		}
	}

	// The list goes from the screen.
	private clearList(): void {
		this.list = null;
		this.speakButtons.clear();
		this.body.empty();
	}

	private showCount(list: WordList): void {
		this.showReviewButton(list);
		const count = TEXTS.vocabularyCount(list.rows.length, changedCount(list.rows, list.first));
		list.count.setText(list.note === "" ? count : `${count} · ${list.note}`);
	}

	// A click on 1, 2, 3 or Known (spec §5): saved as on the Word card, but with no Sentence: a Word
	// without one stays so. The plugin then tells this page too (statusesChanged), and the row follows.
	private pickStatus(rowEl: HTMLElement, picked: string | undefined): void {
		const row = this.list?.rows[this.list.drawn.indexOf(rowEl)];
		const status = ROW_STATUSES.find((one) => one === picked);
		if (this.list && row && status) this.plugin.setStatus(row.word, status, this.list.language);
	}

	private bringUpToDate(list: WordList): void {
		const languages = this.languages();
		const chosen = this.chosenWords(languages);
		// Its last Word is gone, or a language you chose earlier has Words again.
		if (chosen?.code !== list.language.code) {
			this.newList();
			return;
		}
		this.drawControls(languages, chosen);
		const entries = new Map(chosen.entries.map((entry) => [entry.word, entry]));
		list.rows.forEach((before, index) => {
			const now = rowNow(before, entries.get(before.word));
			list.rows[index] = now;
			const sameText = sameRowText(before, now);
			if (sameText && before.status === now.status) return;
			const old = list.drawn[index];
			if (old === undefined) return; // not drawn yet: it will be, as it is now
			if (sameText) {
				this.showStatus(list, index);
				return;
			}
			const fresh = this.drawRow(list, index);
			for (const revealed of [MEANINGS_REVEALED, ARTICLE_REVEALED]) fresh.toggleClass(revealed, old.hasClass(revealed));
			old.replaceWith(fresh);
		});
		this.showCount(list);
	}

	// The next 200 rows.
	private drawMore(): void {
		const list = this.list;
		if (list === null) return;
		const end = Math.min(list.rows.length, list.drawn.length + ROWS_AT_A_TIME);
		for (let index = list.drawn.length; index < end; index++) this.drawRow(list, index);
	}

	private drawMoreIfNear(): void {
		// The other parts of the page scroll in the same place.
		if (this.review !== null || this.list === null || this.list.drawn.length === this.list.rows.length || !this.body.isShown()) return;
		const { scrollTop, clientHeight, scrollHeight } = this.scroller;
		if (scrollHeight - scrollTop - clientHeight < NEAR_THE_END_PX) this.drawMore();
	}

	// One row, at the end of the list; it becomes the list's drawn[index]. Two lines (layout B, spec §3.2):
	// the article, the Word, 🔊 and the Meanings; then the whole Sentence. The Status buttons on the right.
	private drawRow(list: WordList, index: number): HTMLElement {
		const rowEl = list.el.createDiv({ cls: "ob-reader-vocabulary-row" });
		list.drawn[index] = rowEl;
		const row = list.rows[index];
		if (row === undefined) return rowEl; // never: the callers stay inside the list
		const { word, meanings, sentence } = row;
		const { code, nounsHaveCapital } = list.language;

		const text = rowEl.createDiv({ cls: "ob-reader-vocabulary-text" });
		const line = text.createDiv({ cls: "ob-reader-vocabulary-line" });
		const name = line.createSpan({ cls: "ob-reader-vocabulary-name" });
		name.createSpan({ cls: "ob-reader-vocabulary-article" });
		name.createSpan({ cls: "ob-reader-vocabulary-word", text: shownWord(word, meanings, nounsHaveCapital) });
		// The voice gets the Word as it's written in its Sentence ("Monat"), like on the Word card.
		this.speakButtons.add(name, wordSpeech(clickedRow(row, list.language), code), TEXTS.readWordAloud);
		if (meanings.length > 0) {
			line.createSpan({ cls: "ob-reader-vocabulary-meanings", text: meanings.join(" · ") });
		}
		if (sentence !== "") text.createDiv({ cls: "ob-reader-vocabulary-sentence", text: sentence });

		const statuses = rowEl.createDiv({ cls: "ob-reader-vocabulary-row-statuses" });
		statuses.createSpan({ cls: "ob-reader-vocabulary-row-mark" });
		const seg = statuses.createDiv({ cls: "ob-reader-vocabulary-row-seg" });
		for (const status of ROW_STATUSES) {
			const button = seg.createEl("button", {
				cls: "ob-reader-status-button ob-reader-vocabulary-row-status",
				text: TEXTS.vocabularyStatusButtons[status],
				attr: { "data-status": status },
			});
			if (status !== "known") setTooltip(button, TEXTS.statusNames[status], { delay: TOOLTIP_DELAY_MS });
		}
		this.showArticle(list, index);
		this.showStatus(list, index);
		this.showOnCard(list, index);
		return rowEl;
	}

	// The article, from the Dictionary; nothing while it isn't read yet. (The empty element takes no room.)
	private showArticle(list: WordList, index: number): void {
		const row = list.rows[index];
		if (row === undefined) return;
		const entry = this.plugin.lookUp(row.word, list.language);
		const article = articleOf(row.meanings, entry, list.language.dictionary.meaningShape);
		list.drawn[index]?.querySelector(".ob-reader-vocabulary-article")?.setText(article);
	}

	// The row's Status now: its button lit, and the row pale when it isn't the Status it had when the list
	// was made. New and Ignored have no button here: one small label then says only that word (the human's
	// change after the layout), and you change it on the Word card.
	// A New Word's buttons are off as well: its row is only a picture, and a click would save the Word again
	// without its Meanings and Sentences. Undo brings back all of it.
	private showStatus(list: WordList, index: number): void {
		const rowEl = list.drawn[index];
		const status = list.rows[index]?.status;
		if (rowEl === undefined || status === undefined) return;
		rowEl.toggleClass("is-changed", status !== list.first[index]);
		const onlyMark = status === "new" || status === "ignored";
		const statuses = rowEl.querySelector<HTMLElement>(".ob-reader-vocabulary-row-statuses");
		statuses?.toggleClass("is-only-mark", onlyMark);
		statuses?.setAttr("data-status", status);
		rowEl.querySelector(".ob-reader-vocabulary-row-mark")?.setText(onlyMark ? TEXTS.statusNames[status] : "");
		rowEl.querySelectorAll<HTMLButtonElement>(".ob-reader-vocabulary-row-status").forEach((button) => {
			const isCurrent = button.dataset.status === status;
			button.toggleClass("is-current", isCurrent);
			button.setAttr("aria-pressed", String(isCurrent));
			button.disabled = status === "new";
		});
	}

	private message(title: string): HTMLElement {
		const el = this.body.createDiv({ cls: "ob-reader-shelf-no-match" });
		el.createDiv({ cls: "ob-reader-shelf-empty-title", text: title });
		return el;
	}

	private drawNoMatch(): void {
		const el = this.message(TEXTS.vocabularyNoMatch);
		if (this.search.trim() === "" && this.book === null) return; // nothing to clear: no Word has these Statuses
		const text = this.book === null ? TEXTS.vocabularyClearSearch : TEXTS.vocabularyClearSearchAndBook;
		el.createEl("button", { text }).addEventListener("click", () => {
			this.setSearch("");
			this.book = null;
			this.newList();
		});
	}

	private setSearch(search: string): void {
		this.search = search;
		this.searchBox.value = search;
	}
}

function isSelect(target: EventTarget | null): boolean {
	return (target as HTMLElement).tagName === "SELECT";
}

// (An older Obsidian installer doesn't know ":open". Then a drop-down counts as open until the next press:
// one more click may be needed to unselect.)
function hasOpenSelect(parent: HTMLElement): boolean {
	return !CSS.supports("selector(:open)") || parent.querySelector("select:open") !== null;
}
