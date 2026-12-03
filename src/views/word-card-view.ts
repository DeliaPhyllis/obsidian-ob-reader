// The Word card (词卡): Ob Reader's second view, in the right sidebar (侧边栏).
// It shows the Word you clicked in the Reader (spec §5).
//
// The Reader and the card are two views. They talk like this:
//   1. You click a Word in the Reader.
//   2. The Reader tells the plugin: "this Word was clicked" (showWordCard in main.ts),
//      with the sentence and the Text you clicked it in (step 10).
//   3. The plugin finds the card (or makes a new one) and calls its showWord().
// And back the other way (step 6):
//   4. You click a Status button or a meaning button on the card. The card tells the plugin
//      (setStatus, pickMeaning …).
//   5. The plugin saves it in the Vocabulary, repaints every open Reader, and redraws the card.

import { ItemView, WorkspaceLeaf, setTooltip } from "obsidian";
import type ObReaderPlugin from "../main";
import {
	type MeaningLine,
	canFold,
	dictionaryMeaningTexts,
	foldLine,
	meaningText,
	switchState,
} from "../words/meanings";
import type { ClickedWord } from "../words/sentences";
import { addState, renamedPath, sameSentence, textName } from "../words/sentence-list";
import { type MeaningSection, type WordForm, findWordForm, meaningSections } from "../words/word-forms";
import { type AskAnswer, type AskProblem, answerMeaning } from "../tools/ask-ai";
import { phoneticShown } from "../words/dictionary";
import { STATUSES } from "../words/statuses";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";

// A unique name for our second kind of view.
export const VIEW_TYPE_WORD_CARD = "ob-reader-word-card";

// ✨ Ask AI on the card (step 16): asking now, its answer, or why it didn't work.
type AskState = { kind: "asking" } | { kind: "answer"; answer: AskAnswer } | { kind: "problem"; problem: AskProblem };
// The card remembers the answers for the last 50 Word + sentence pairs, so clicking a Word again
// shows its answer without asking (and paying) again. They're forgotten when the card closes.
const KEPT_ANSWERS = 50;

// ItemView is a view that isn't tied to a file (the Reader is a FileView; the card isn't).
export class WordCardView extends ItemView {
	// The plugin: the card asks it for a Word's Status, and tells it when you click a Status.
	private plugin: ObReaderPlugin;
	// The Word on the card ("peter"), with the sentence and Text you clicked it in,
	// or null before you click anything.
	private clicked: ClickedWord | null = null;

	// Showing and hiding parts of the card (step 10). Every new Word starts folded (spec §5.1).
	// A Word form's card has two sets of buttons (step 11): the Base form's ("base") and its own
	// ("own"). Each set folds on its own, so the keys start with the set: "base:line:vt.".
	private openLines = new Set<string>(); // the lines you opened with "+N" or "Show all"
	private moreOpen = new Set<string>(); // the sets whose "More" (the special subjects) is open
	private focusTypedBox = false; // after Enter: put the cursor back in the box, to type another
	// ✨ Ask AI (step 16): what happened for each Word + sentence you asked about.
	private asked = new Map<string, AskState>();

	constructor(leaf: WorkspaceLeaf, plugin: ObReaderPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType(): string {
		return VIEW_TYPE_WORD_CARD;
	}

	// The name and icon on the card's tab in the sidebar.
	getDisplayText(): string {
		return TEXTS.wordCardTab;
	}

	getIcon(): string {
		return ICONS.wordCard;
	}

	// onOpen runs when the card is first shown.
	async onOpen(): Promise<void> {
		this.draw();
		// Step 14: a click or scroll on the card is reading too (you're learning a Word of the
		// Text), so it keeps the Reading log's minutes counting (spec §11).
		this.registerDomEvent(this.containerEl, "pointerdown", () => this.plugin.noteReadingActivity());
		this.registerDomEvent(this.containerEl, "wheel", () => this.plugin.noteReadingActivity(), { passive: true });
	}

	// The Reader calls this (through the plugin) when you click a Word.
	// null = no Word yet. A different Word starts folded again; the same Word (clicked again,
	// or shown again when its Reader comes to the front) keeps its lines as you left them.
	showWord(clicked: ClickedWord | null): void {
		if (clicked?.word !== this.clicked?.word) {
			this.openLines.clear();
			this.moreOpen.clear();
		}
		this.clicked = clicked;
		this.draw();
	}

	// The plugin calls this after a Word changed, so the card shows its Status and Meanings now.
	refresh(): void {
		this.draw();
	}

	// A Text was renamed or moved (step 12). The Word on the card remembers the Text you clicked
	// it in, so "+ Add this sentence" must save the new path, not the old one.
	textRenamed(oldPath: string, newPath: string): void {
		if (!this.clicked) return;
		const textPath = renamedPath(this.clicked.textPath, oldPath, newPath);
		if (textPath !== this.clicked.textPath) this.clicked = { ...this.clicked, textPath };
	}

	// Draw the card from the start. The card stays scrolled where it was, so clicking a
	// button near the bottom of a long card doesn't jump back to the top.
	private draw(): void {
		const card = this.contentEl;
		const scrolled = card.scrollTop;
		card.empty();
		card.addClass("ob-reader-card");

		// Before you click anything: one short help line, and nothing else.
		const clicked = this.clicked;
		if (clicked === null) {
			card.createEl("p", { text: TEXTS.wordCardEmpty, cls: "ob-reader-card-empty" });
			return;
		}
		const word = clicked.word;

		// The card, top to bottom (your order, decided while testing step 9, spec §5.1):
		//   1. the Word, 2. its phonetics, 3. the six Status buttons,
		//   4. exam labels, then ✨ Ask AI (step 16), 5. for a Word form: the "→" line, 6. the meaning buttons,
		//   7. your typed Meanings and the box to type one, 8. the saved Sentences (step 12).
		// Lines 1 and 2 always keep the same height, so the Status buttons are always in
		// exactly the same place, for every Word. Everything new goes below them.
		const entry = this.plugin.lookUp(word);

		// 1. The Word in small letters, on one line. A very long Word ends in "…"
		//    (so it can't push the buttons down); hold the mouse over it to see it whole.
		const title = card.createEl("h2", { text: word, cls: "ob-reader-card-word" });
		setTooltip(title, word);

		// 2. The phonetics (音标), on their own line. When there are none ("well-known"),
		//    the line stays, empty, with the same height. Shown between slashes: /rʌn/ (step 17).
		card.createDiv({ text: phoneticShown(entry?.phonetic ?? ""), cls: "ob-reader-card-phonetic" });

		// 3. The six Status buttons.
		this.drawStatusButtons(card.createDiv({ cls: "ob-reader-card-statuses" }), clicked);

		const saved = this.plugin.meaningsOf(word);
		const fromDictionary = new Set<string>();

		// 4. The grey exam labels (考试标签): only when the Word has some and Settings has them on.
		if (entry && this.plugin.settings.examLabels && entry.examTags.length > 0) {
			const labels = card.createDiv({ cls: "ob-reader-card-exams" });
			for (const tag of entry.examTags) {
				labels.createSpan({ text: TEXTS.examLabels[tag], cls: "ob-reader-card-exam" });
			}
		}

		// ✨ Ask AI (step 16): under the exam labels, above the "→" line, in the same place on every
		// card, also for a Word that isn't in the Dictionary (spec §5.1, §5.2). Its answer is a
		// button here, so it isn't listed again with your typed Meanings below.
		const aiMeaning = this.drawAskAi(card, clicked, saved);
		if (aiMeaning !== null) fromDictionary.add(aiMeaning);

		if (entry) {
			// 5. A Word form ("saw"): the "→" line, and see's saved Status and Meanings (step 11).
			const form = findWordForm(word, entry, (other) => this.plugin.lookUp(other));
			if (form) this.drawFormLines(card, word, form);

			// 6. The Dictionary's meaning buttons. For a Word form: see's buttons, then
			//    "saw's own meanings" (layout C, spec §5.2). Every button saves "saw", the Word you clicked.
			for (const section of meaningSections(entry, form, (other) => this.plugin.lookUp(other))) {
				if (form && section.key === "own") {
					card.createDiv({ text: TEXTS.ownMeanings(word), cls: "ob-reader-card-own-heading" });
				}
				for (const text of this.drawMeaningButtons(card, section, clicked, saved)) fromDictionary.add(text);
			}
		} else {
			// "cryptocurrency", a typo, a rare name. You can still type a Meaning.
			card.createEl("p", { text: TEXTS.notInDictionary, cls: "ob-reader-card-not-found" });
		}

		// 7. Your typed Meanings: every saved Meaning that isn't one of the buttons above.
		this.drawTypedMeanings(card, clicked, saved.filter((meaning) => !fromDictionary.has(meaning)));

		// 8. The Sentences saved with this Word, and "+ Add this sentence".
		this.drawSentences(card, clicked);

		card.scrollTop = scrolled;
	}

	// The six Status buttons. The Word's Status now is highlighted.
	// Clicking one saves it in the Vocabulary (step 6), through the plugin. A New Word's first
	// save also keeps the sentence you clicked it in (step 10), so the card hands it over.
	private drawStatusButtons(row: HTMLElement, clicked: ClickedWord): void {
		const current = this.plugin.statusOf(clicked.word);
		for (const status of STATUSES) {
			const button = row.createEl("button", { text: TEXTS.statusNames[status], cls: "ob-reader-status-button" });
			if (status === current) button.addClass("is-current");
			button.onClickEvent(() => this.plugin.setStatus(clicked.word, status, clicked));
		}
	}

	// --- ✨ Ask AI (step 16, spec §6) ---
	//
	//   [✨ Ask AI]                     before you ask (grey until it's set up)
	//   [✨ Asking…]                    while it waits for the reply
	//   vt.   [✨ 经营]                  the answer: one button, like a Dictionary one
	//   [✨ Ask AI]  Couldn't reach …   when it didn't work (click to try again)
	//
	// Nothing is drawn when "Show Ask AI" is off. Returns the answer's Meaning ("vt. 经营") when its
	// button is on the card, so the card doesn't list it again with your typed Meanings.
	private drawAskAi(card: HTMLElement, clicked: ClickedWord, saved: string[]): string | null {
		if (!this.plugin.settings.askAi.show) return null;
		const box = card.createDiv({ cls: "ob-reader-card-ask" });
		const state = this.asked.get(askKey(clicked));

		// The answer: one ✨ button. Clicking it saves the Meaning like any other (a New Word becomes
		// Learning 1, with this sentence); clicking it again (✓) removes it.
		if (state?.kind === "answer") {
			const meaning = answerMeaning(state.answer);
			const picked = saved.includes(meaning);
			const row = box.createDiv({ cls: "ob-reader-meaning-line" });
			row.createSpan({ text: state.answer.pos, cls: "ob-reader-meaning-label" });
			const buttons = row.createDiv({ cls: "ob-reader-meaning-buttons" });
			const button = buttons.createEl("button", {
				text: TEXTS.askAiAnswer(state.answer.meaning, picked),
				cls: ["ob-reader-meaning-button", "ob-reader-ask-answer"],
			});
			if (picked) button.addClass("is-picked");
			setTooltip(button, TEXTS.askAiAnswerHelp, { delay: 600 });
			button.onClickEvent(() => this.plugin.pickMeaning(clicked, meaning));
			return meaning;
		}

		const asking = state?.kind === "asking";
		const button = box.createEl("button", {
			text: asking ? TEXTS.askAiAsking : TEXTS.askAi,
			cls: "ob-reader-ask-button",
		});
		if (!this.plugin.askAiReady()) {
			// Grey, but not "disabled" (禁用): a disabled button can't show its tooltip or say
			// how to set it up when you click it.
			button.addClass("is-not-set-up");
			button.setAttr("aria-disabled", "true");
			setTooltip(button, TEXTS.askAiNeedsSetUp);
			button.onClickEvent(() => this.plugin.showAskAiSetUpHelp());
		} else if (asking) {
			button.disabled = true;
		} else {
			setTooltip(button, TEXTS.askAiHelp, { delay: 600 });
			// It runs only now, when you click (spec §6).
			button.onClickEvent(() => void this.ask(clicked));
		}
		if (state?.kind === "problem") {
			box.createDiv({ text: TEXTS.askAiProblem(state.problem), cls: "ob-reader-ask-problem" });
		}
		return null;
	}

	// Ask, show "Asking…", then the answer or the problem. You may click another Word while it
	// waits: the answer is kept for its Word + sentence, and the card only redraws if it still
	// shows that one.
	private async ask(clicked: ClickedWord): Promise<void> {
		const key = askKey(clicked);
		this.asked.set(key, { kind: "asking" });
		this.draw();
		const result = await this.plugin.askAi(clicked.word, clicked.sentence);
		this.asked.delete(key); // put back at the end, as the newest
		this.asked.set(key, result.ok ? { kind: "answer", answer: result.answer } : { kind: "problem", problem: result.problem });
		// Forget the oldest when more than 50 are kept.
		for (const old of this.asked.keys()) {
			if (this.asked.size <= KEPT_ANSWERS) break;
			this.asked.delete(old);
		}
		if (this.clicked && askKey(this.clicked) === key) this.draw();
	}

	// --- A Word form (step 11, spec §5.2) ---
	//
	//   saw → see (past tense · 过去式)
	//   see: Learning 2 · vt. 看见        (grey, only when you saved "see")
	private drawFormLines(card: HTMLElement, word: string, form: WordForm): void {
		card.createDiv({ text: TEXTS.formLine(word, form.base, form.kinds), cls: "ob-reader-card-form" });

		const status = this.plugin.statusOf(form.base);
		if (status === "new") return;
		const line = card.createDiv({
			text: TEXTS.baseSaved(form.base, TEXTS.statusNames[status], this.plugin.meaningsOf(form.base)),
			cls: "ob-reader-card-base-saved",
		});
		setTooltip(line, TEXTS.baseSavedHelp, { delay: 600 });
	}

	// --- The meaning buttons (step 10, spec §5.1) ---
	//
	//   n.    跑 · 赛跑 · 奔跑                  +5
	//   vi.   跑 · 奔跑 · 跑步                  +6
	//   vt.   使跑 · 参赛 · 追究                +6
	//   adj.  熔化的 · 融化的 · 浇铸的
	//   More ▸                         Show all
	//
	// A Word form's card draws two sets like this, one after the other (step 11), each with its
	// own "+N", "More" and "Show all".
	//
	// Returns every Meaning text the buttons stand for ("vt. 经营" …), so the card knows which
	// saved Meanings are your own typed ones.
	private drawMeaningButtons(
		card: HTMLElement,
		section: MeaningSection,
		clicked: ClickedWord,
		saved: string[],
	): Set<string> {
		const meanings = section.meanings;
		const set = section.key; // "base" or "own": keeps the two sets' fold state apart
		const moreOpen = this.moreOpen.has(set);
		const box = card.createDiv({ cls: "ob-reader-card-meanings" });
		const hasPick = (line: MeaningLine) => line.pieces.some((piece) => saved.includes(meaningText(line.label, piece)));

		// Word-form notes ("go的过去式"): when the Word has no buttons at all, they show right here,
		// in grey. Otherwise they wait under "More". (Since step 11, a Word form's card shows the
		// "→" line instead, so its sets have no notes: these are left for the rare Word whose note
		// names no Base form in the Dictionary.)
		const notesHere = meanings.lines.length === 0 && meanings.more.length === 0;
		if (notesHere) this.drawNotes(box, meanings.notes);

		// The normal lines (n., vi., vt., adj. …).
		const shownLines: { line: MeaningLine; key: string }[] = meanings.lines.map((line) => ({ line, key: `${set}:line:${line.label}` }));
		// The special-subject lines: all of them when "More" is open. When it's folded, only
		// the ones with a Meaning you picked, because a picked Meaning always shows (spec §5.1).
		const moreLines = meanings.more
			.filter((line) => moreOpen || hasPick(line))
			.map((line) => ({ line, key: `${set}:more:${line.label}` }));
		const hasMore = meanings.more.length > 0 || (!notesHere && meanings.notes.length > 0);

		for (const { line, key } of shownLines) this.drawLine(box, line, key, clicked, saved);

		// The row with "More ▸" on the left and "Show all" / "Show less" on the right.
		const foldable = [...shownLines, ...moreLines].filter(({ line }) => canFold(line)).map(({ key }) => key);
		const state = switchState(foldable, this.openLines);
		if (hasMore || state !== "none") {
			const row = box.createDiv({ cls: "ob-reader-meaning-footer" });
			if (hasMore) {
				const more = row.createEl("button", {
					text: moreOpen ? TEXTS.moreOpen : TEXTS.more,
					cls: "ob-reader-card-link",
				});
				more.onClickEvent(() => {
					if (moreOpen) this.moreOpen.delete(set);
					else this.moreOpen.add(set);
					this.draw();
				});
			}
			if (state !== "none") {
				const toggle = row.createEl("button", {
					text: state === "show-all" ? TEXTS.showAll : TEXTS.showLess,
					cls: ["ob-reader-card-link", "ob-reader-show-all"],
				});
				toggle.onClickEvent(() => {
					// "Show all" opens every line of this set; "Show less" folds them all.
					if (state === "show-all") foldable.forEach((key) => this.openLines.add(key));
					else [...this.openLines].filter((key) => key.startsWith(`${set}:`)).forEach((key) => this.openLines.delete(key));
					this.draw();
				});
			}
		}

		for (const { line, key } of moreLines) this.drawLine(box, line, key, clicked, saved);
		if (moreOpen && !notesHere) this.drawNotes(box, meanings.notes);

		return dictionaryMeaningTexts(meanings);
	}

	// One line: its label, its buttons, and "+N" (folded) or "−" (open) at the end.
	private drawLine(box: HTMLElement, line: MeaningLine, key: string, clicked: ClickedWord, saved: string[]): void {
		const row = box.createDiv({ cls: "ob-reader-meaning-line" });
		row.createSpan({ text: line.label, cls: "ob-reader-meaning-label" });
		const buttons = row.createDiv({ cls: "ob-reader-meaning-buttons" });

		const isPicked = (piece: string) => saved.includes(meaningText(line.label, piece));
		const open = this.openLines.has(key);
		const { shown, hiddenCount } = foldLine(line, isPicked, open);

		for (const piece of shown) {
			const picked = isPicked(piece);
			const button = buttons.createEl("button", {
				text: picked ? `${piece} ${TEXTS.picked}` : piece,
				cls: "ob-reader-meaning-button",
			});
			if (picked) button.addClass("is-picked");
			setTooltip(button, TEXTS.pickHelp, { delay: 600 });
			// Click: save "vt. 经营" (a New Word becomes Learning 1). Click a picked one: un-pick it.
			button.onClickEvent(() => this.plugin.pickMeaning(clicked, meaningText(line.label, piece)));
		}

		if (hiddenCount > 0) {
			const more = buttons.createEl("button", { text: TEXTS.moreButtons(hiddenCount), cls: "ob-reader-meaning-fold" });
			setTooltip(more, TEXTS.moreButtonsHelp(hiddenCount));
			more.onClickEvent(() => {
				this.openLines.add(key);
				this.draw();
			});
		} else if (open && canFold(line)) {
			const fold = buttons.createEl("button", { text: TEXTS.foldLine, cls: "ob-reader-meaning-fold" });
			setTooltip(fold, TEXTS.foldLineHelp);
			fold.onClickEvent(() => {
				this.openLines.delete(key);
				this.draw();
			});
		}
	}

	// Grey Word-form notes, such as "go的过去式". They are information, not buttons.
	private drawNotes(box: HTMLElement, notes: string[]): void {
		for (const note of notes) box.createDiv({ text: note, cls: "ob-reader-meaning-note" });
	}

	// --- Sentences (step 12, spec §5.4) ---
	//
	//   Sentences
	//   They run a small shop in the town.            ×
	//   Short story
	//   + Add this sentence
	//
	// Only for a saved Word. A New Word has no Sentences yet: its first save stores the sentence
	// you clicked in, as Sentence 1, by itself (step 10).
	private drawSentences(card: HTMLElement, clicked: ClickedWord): void {
		if (this.plugin.statusOf(clicked.word) === "new") return;
		const sentences = this.plugin.sentencesOf(clicked.word);
		const box = card.createDiv({ cls: "ob-reader-card-sentences" });
		box.createDiv({ text: TEXTS.sentencesHeading, cls: "ob-reader-card-sentences-heading" });

		sentences.forEach((saved, index) => {
			const row = box.createDiv({ cls: "ob-reader-sentence" });
			// The sentence you're reading now has a thin line on its left, so you can see why
			// there's no "+ Add this sentence".
			if (sameSentence(saved.sentence, clicked.sentence)) row.addClass("is-current");
			const body = row.createDiv({ cls: "ob-reader-sentence-body" });
			body.createDiv({ text: saved.sentence, cls: "ob-reader-sentence-text" });
			// The Text's name, in grey ("Short story"). Hold the mouse over it for the whole path.
			const from = body.createDiv({ text: textName(saved.text), cls: "ob-reader-sentence-from" });
			setTooltip(from, TEXTS.sentenceFrom(saved.text), { delay: 600 });

			const remove = row.createEl("button", { text: TEXTS.removeMark, cls: "ob-reader-own-remove" });
			setTooltip(remove, TEXTS.removeSentence);
			// Deleted at once; the Undo message brings it back (spec §7).
			remove.onClickEvent(() => this.plugin.removeSentence(clicked.word, index));
		});

		// "+ Add this sentence": only when the sentence you're reading isn't saved yet.
		// At 5 it turns grey (disabled, 禁用) and says why. It never replaces a Sentence by itself.
		const state = addState(sentences, clicked.sentence);
		if (state === "can-add") {
			const add = box.createEl("button", { text: TEXTS.addSentence, cls: "ob-reader-add-sentence" });
			setTooltip(add, TEXTS.addSentenceHelp(clicked.sentence), { delay: 600 });
			add.onClickEvent(() => this.plugin.addThisSentence(clicked));
		} else if (state === "full") {
			const full = box.createEl("button", { text: TEXTS.sentencesFull, cls: "ob-reader-add-sentence" });
			full.disabled = true;
		}
	}

	// --- Your own Meanings (step 10, spec §5.1 item 7) ---

	// Each typed Meaning with a ×, then the box: "Type your own meaning, then press Enter".
	private drawTypedMeanings(card: HTMLElement, clicked: ClickedWord, typed: string[]): void {
		const own = card.createDiv({ cls: "ob-reader-card-own" });
		for (const meaning of typed) {
			const chip = own.createDiv({ cls: "ob-reader-own-meaning" });
			chip.createSpan({ text: meaning });
			const remove = chip.createEl("button", { text: TEXTS.removeMark, cls: "ob-reader-own-remove" });
			setTooltip(remove, TEXTS.removeMeaning);
			remove.onClickEvent(() => this.plugin.removeMeaning(clicked.word, meaning));
		}

		const input = own.createEl("input", {
			type: "text",
			placeholder: TEXTS.typedMeaningBox,
			cls: "ob-reader-own-input",
		});
		input.addEventListener("keydown", (event) => {
			// "isComposing": the Chinese input method (输入法) also uses Enter, to put the
			// characters you picked into the box. That Enter must not save yet.
			if (event.key !== "Enter" || event.isComposing) return;
			event.preventDefault();
			if (input.value.trim() === "") return;
			// Saving redraws the card, with a new empty box: the cursor goes back into it.
			this.focusTypedBox = true;
			if (!this.plugin.addTypedMeaning(clicked, input.value)) {
				// The Word already has this Meaning: nothing to save, so just empty the box.
				this.focusTypedBox = false;
				input.value = "";
			}
		});
		if (this.focusTypedBox) {
			this.focusTypedBox = false;
			input.focus();
		}
	}
}

// One Word in one sentence: the same Word in another sentence may need another meaning, so it's
// asked about again ("run" in "They run a shop" and in "I run every day").
function askKey(clicked: ClickedWord): string {
	return `${clicked.word}\n${clicked.sentence}`;
}
