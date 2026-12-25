// The Word card (词卡): Ob Reader's second view, in the right sidebar (侧边栏).
// It shows the Word you clicked in the Reader (spec §5).
//
// The Reader and the card are two views. They talk like this:
//   1. You click a Word in the Reader.
//   2. The Reader tells the plugin: "this Word was clicked" (showWordCard in main.ts),
//      with the sentence and the Text you clicked it in (step 10).
//   3. The plugin finds the card (or makes a new one) and calls its showWord().
// Stage 5 step 4: a Word clicked in the Vocabulary page's list comes the same way (clicked.fromList). Its
// sentence is the row's saved Sentence, or "" without one.
// And back the other way (step 6):
//   4. You click a Status button or a meaning button on the card. The card tells the plugin
//      (setStatus, pickMeaning …).
//   5. The plugin saves it in the Vocabulary, repaints every open Reader, and redraws the card.

import { ItemView, Scope, WorkspaceLeaf, setTooltip } from "obsidian";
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
import { type MeaningSection, type WordForm, findWordForms, formKindsText, meaningSections } from "../words/word-forms";
import type { LanguageRecord } from "../language-records";
import { answerMeaning } from "../tools/ask-ai";
import { ASK_BY_ITSELF_WAIT_MS, Debounce, askKeyOf, shouldAskByItself } from "../tools/ask-ai-memory";
import { translateKey } from "../tools/translate";
import { phoneticShown } from "../words/dictionary";
import { STATUSES } from "../words/statuses";
import { SpeakButtons } from "../speech/speak-buttons";
import { sentenceSpeech, wordSpeech } from "../speech/speech-rules";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";
import { READER_EXTRA_KEYS, READER_KEYS } from "../reader/reader-moving";
import { isTypingIn } from "./plain-view";

// A unique name for our second kind of view.
export const VIEW_TYPE_WORD_CARD = "ob-reader-word-card";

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
	private sentenceOpen = false; // stage 7: the Sentence part's sentence shown whole (a click), not folded
	// ✨ Ask AI by itself (stage 3, spec §13.3): the 0.5 s wait after you click a New Word.
	// (What happened for each Word + sentence is kept by the plugin since stage 3, not here,
	// so it lasts until Obsidian closes: plugin.askAnswers.)
	private askByItself = new Debounce(
		ASK_BY_ITSELF_WAIT_MS,
		(job, ms) => window.setTimeout(job, ms),
		(timer) => window.clearTimeout(timer),
	);

	private speakButtons: SpeakButtons; // stage 5: the 🔊s on the card now

	constructor(leaf: WorkspaceLeaf, plugin: ObReaderPlugin) {
		super(leaf);
		this.plugin = plugin;
		this.speakButtons = new SpeakButtons(plugin);
		// Stage 4, step 4 (the human's wish): after a click on the card, the Reader's keys
		// (← → Page Up Page Down Enter) still move the Reader. The card gets its own key list (Scope),
		// which hands each key to the Reader in front. Typing in a box (the meaning box, Ask AI): the
		// key is for the box. No Reader in front: the key goes on to Obsidian.
		this.scope = new Scope(this.app.scope);
		for (const [key, readerKey] of Object.entries(READER_KEYS)) {
			this.scope.register([], key, () => {
				if (isTypingIn(this.contentEl.ownerDocument.activeElement)) return true;
				return !this.plugin.pressReaderKey(readerKey);
			});
		}
		// Release 1.11.1: ↑ ↓ Space Shift+Space Esc (release 1.8.1) are handed on too, so after a click
		// on the card they still scroll a zoomed comic picture, play / pause Audio, or end a Ctrl zoom.
		// When the Reader has nothing to do with them, they go on as before (↑ ↓ scroll a long card).
		for (const { shift, key, extraKey } of READER_EXTRA_KEYS) {
			this.scope.register(shift ? ["Shift"] : [], key, () => {
				if (isTypingIn(this.contentEl.ownerDocument.activeElement)) return true;
				return !this.plugin.pressReaderExtraKey(extraKey);
			});
		}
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

	// The card closes (no Reader or Vocabulary page in front): a wait that hasn't ended yet asks nothing.
	async onClose(): Promise<void> {
		this.askByItself.cancel();
		this.speakButtons.clear();
	}

	// The Reader calls this (through the plugin) when you click a Word.
	// null = no Word yet. A different Word starts folded again; the same Word (clicked again,
	// or shown again when its Reader comes to the front) keeps its lines as you left them.
	// "byClick": a real click on the Word in the Text (only then may it ask by itself, §13.3).
	showWord(clicked: ClickedWord | null, byClick = false): void {
		if (clicked?.word !== this.clicked?.word) {
			this.openLines.clear();
			this.moreOpen.clear();
		}
		// Stage 7: another sentence starts folded again (the same one keeps how you left it).
		const sentenceNow = clicked?.translate?.sentence;
		if (sentenceNow !== this.clicked?.translate?.sentence) this.sentenceOpen = false;
		const key = clicked ? askKeyOf(clicked) : null;
		const sameAsBefore = key !== null && this.clicked !== null && askKeyOf(this.clicked) === key;
		this.clicked = clicked;
		this.draw();

		// Asking by itself (stage 3, spec §13.3). A click, or another Word on the card, throws away
		// the wait for the one before (debounce, 防抖), so of several quick clicks only the last is asked.
		if (byClick || !sameAsBefore) this.askByItself.cancel();
		if (clicked !== null && byClick && this.mayAskByItself(clicked)) {
			this.askByItself.run(() => {
				// Still the same Word + sentence on the card after 0.5 s, and still New?
				const now = this.clicked;
				if (now && askKeyOf(now) === key && this.mayAskByItself(now)) void this.plugin.askAboutWord(now);
			});
		}
	}

	private mayAskByItself(clicked: ClickedWord): boolean {
		return shouldAskByItself({
			button: this.plugin.settings.askAi.button,
			ready: this.plugin.askAiReady(),
			byClick: clicked.fromList === undefined, // beside the list ✨ never asks by itself (stage 5 spec §6)
			isNew: this.plugin.statusOf(clicked.word, this.languageOf(clicked)) === "new",
			asked: this.plugin.askAnswers.has(askKeyOf(clicked)),
		});
	}

	// The plugin calls this when an answer for this Word + sentence came in (or asking started).
	// Only the card that shows it redraws, so a box you're typing in elsewhere isn't emptied.
	askChanged(key: string): void {
		if (this.clicked && askKeyOf(this.clicked) === key) this.draw();
	}

	// Stage 7: the same for a 🌐 translation of this sentence + context.
	translationChanged(key: string): void {
		const translate = this.clicked?.translate;
		if (translate && translateKey(translate.sentence, translate.context) === key) this.draw();
	}

	// Stage 7, step 3: the "Translate the sentence" command, as a click on 🌐 (it opens the sentence).
	// The card shows this Word first if it doesn't yet (it was closed). Kept or asking → nothing.
	translateByCommand(clicked: ClickedWord): void {
		const translate = clicked.translate;
		if (!translate) return;
		const shown = this.clicked;
		const same =
			shown !== null &&
			askKeyOf(shown) === askKeyOf(clicked) &&
			shown.translate !== undefined &&
			translateKey(shown.translate.sentence, shown.translate.context) === translateKey(translate.sentence, translate.context);
		if (!same) this.showWord(clicked);
		const state = this.plugin.translations.get(translateKey(translate.sentence, translate.context));
		if (state?.kind === "asking" || state?.kind === "answer") return;
		this.sentenceOpen = true;
		void this.plugin.translateClicked(clicked);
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
		this.speakButtons.clear();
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
		// Stage 11 step 2 (spec §4.1): the language of the Text you clicked it in gives the Dictionary.
		const language = this.languageOf(clicked);
		const lookUp = (other: string) => this.plugin.lookUp(other, language);
		const entry = lookUp(word);

		// 1. The Word in small letters, on one line. A very long Word ends in "…"
		//    (so it can't push the buttons down); hold the mouse over it to see it whole.
		//    Stage 5: 🔊 right after it (never cut off), lower than the line, so the line keeps its height.
		const wordLine = card.createDiv({ cls: "ob-reader-card-word-line" });
		const title = wordLine.createEl("h2", { text: word, cls: "ob-reader-card-word" });
		setTooltip(title, word);
		this.speakButtons.add(wordLine, wordSpeech(clicked, language.code), TEXTS.readWordAloud);

		// 2. The phonetics (音标), on their own line. When there are none ("well-known"),
		//    the line stays, empty, with the same height. Shown between slashes: /rʌn/ (step 17).
		card.createDiv({ text: phoneticShown(entry?.phonetic ?? ""), cls: "ob-reader-card-phonetic" });

		// 3. The six Status buttons.
		this.drawStatusButtons(card.createDiv({ cls: "ob-reader-card-statuses" }), clicked);

		const saved = this.plugin.meaningsOf(word, language);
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
			// Stage 11 step 5: German too. The Word as written decides the "w:" mark ("haus → hausen",
			// but "Haus" has no "→" line), and the Dictionary's shape says whether to read Chinese notes.
			// Stage 11.1 step 3 (spec §6.3): a Word form can have more than one Base form ("læste": læse,
			// læst); each gets its own "→" line with its buttons under it.
			const forms = findWordForms(word, entry, lookUp, { written: clicked.written, shape: language.dictionary.meaningShape });

			// 6. The Dictionary's meaning buttons. For a Word form: see's "→" line and buttons, then
			//    "saw's own meanings" (layout C, spec §5.2). Every button saves "saw", the Word you clicked.
			// Stage 11 step 4: each Dictionary pair's lines are cut its own way (German: one button per meaning).
			// Stage 11.1 step 3: a Word whose "→" lines are weak shows its own buttons first, with no
			// heading ("hus", then "hus → huse (imperative)"): layout D, words/word-forms.ts.
			const sections = meaningSections(entry, forms, lookUp, language.dictionary.meaningShape);
			sections.forEach((section, index) => {
				if (section.form) this.drawFormLines(card, word, section.form, language);
				else if (index > 0) card.createDiv({ text: TEXTS.ownMeanings(word), cls: "ob-reader-card-own-heading" });
				for (const text of this.drawMeaningButtons(card, section, clicked, saved)) fromDictionary.add(text);
			});
		} else {
			// "cryptocurrency", a typo, a rare name. You can still type a Meaning.
			card.createEl("p", { text: TEXTS.notInDictionary(this.plugin.settings.askAi.button !== "hide"), cls: "ob-reader-card-not-found" });
		}

		// 7. Your typed Meanings: every saved Meaning that isn't one of the buttons above.
		this.drawTypedMeanings(card, clicked, saved.filter((meaning) => !fromDictionary.has(meaning)));

		// Stage 7: the Sentence part with 🌐 Translate. Changed while testing step 1 (the human's
		// wish): not under ✨ (spec §3.1's first place) but here, above the saved Sentences, so the
		// Dictionary's buttons stay near the top; the sentence folded to 2 lines.
		this.drawSentencePart(card, clicked);

		// 8. The Sentences saved with this Word, and "+ Add this sentence".
		this.drawSentences(card, clicked);

		card.scrollTop = scrolled;
	}

	// The six Status buttons. The Word's Status now is highlighted.
	// Clicking one saves it in the Vocabulary (step 6), through the plugin. A New Word's first
	// save also keeps the sentence you clicked it in (step 10), so the card hands it over.
	private drawStatusButtons(row: HTMLElement, clicked: ClickedWord): void {
		const language = this.languageOf(clicked);
		const current = this.plugin.statusOf(clicked.word, language);
		for (const status of STATUSES) {
			const button = row.createEl("button", { text: TEXTS.statusNames[status], cls: "ob-reader-status-button" });
			if (status === current) button.addClass("is-current");
			button.onClickEvent(() => this.plugin.setStatus(clicked.word, status, language, clicked));
		}
	}

	// Stage 11 step 3 (spec §4.2): the Word on the card is a Word of the Text you clicked it in, so its
	// Status, Meanings and Sentences are in that language's Vocabulary.
	// (Stage 5 step 4: a Word from the Vocabulary page brings its own language.)
	private languageOf(clicked: ClickedWord): LanguageRecord {
		return this.plugin.languageOfClicked(clicked);
	}

	// --- ✨ Ask AI (step 16, spec §6) ---
	//
	//   [✨ Ask AI]                     before you ask (grey until it's set up)
	//   [✨ Asking…]                    while it waits for the reply
	//   vt.   [✨ 经营]                  the answer: one button, like a Dictionary one
	//   [✨ Ask AI]  Couldn't reach …   when it didn't work (click to try again)
	//   vt.   [✨ 经营] ↻                stage 3 (spec §13.4): ↻ asks once more and replaces it
	//
	// Nothing is drawn with "✨ Ask AI button: Hide". Returns the answer's Meaning ("vt. 经营") when
	// its button is on the card, so the card doesn't list it again with your typed Meanings.
	private drawAskAi(card: HTMLElement, clicked: ClickedWord, saved: string[]): string | null {
		if (this.plugin.settings.askAi.button === "hide") return null;
		const box = card.createDiv({ cls: "ob-reader-card-ask" });
		const state = this.plugin.askAnswers.get(askKeyOf(clicked));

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
			// ↻ Ask again (stage 3, spec §13.4): one more request; the new answer takes this one's place.
			// Grey and not clickable when Ask AI isn't set up any more.
			const again = buttons.createEl("button", { text: TEXTS.askAiAgain, cls: "ob-reader-ask-again" });
			setTooltip(again, TEXTS.askAiAgainHelp, { delay: 600 });
			if (this.plugin.askAiReady()) again.onClickEvent(() => void this.plugin.askAboutWord(clicked));
			else again.disabled = true;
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
			// It runs when you click (spec §6), and by itself for a New Word if you chose that (stage 3).
			button.onClickEvent(() => void this.plugin.askAboutWord(clicked));
		}
		if (state?.kind === "problem") {
			box.createDiv({ text: TEXTS.askAiProblem(state.problem), cls: "ob-reader-ask-problem" });
		}
		return null;
	}

	// --- The Sentence part, 🌐 Translate (stage 7, spec §3.1) ---
	//
	//   Sentence                              the heading, small and grey
	//   They run a small shop in the town.    the sentence (in a comic: the whole Bubble), 2 lines, click: all
	//   [🌐 Translate]                         before you ask (grey until Ask AI is set up)
	//   [🌐 Translating…]                      while it waits for the reply
	//   他们在镇上经营着一家小店。 ↻            the translation (plain text you can select), ↻ asks again
	//   [🌐 Translate]  Couldn't reach …      when it didn't work (click to try again)
	//
	// Nothing with "✨ Ask AI button: Hide" (no AI on the card), and nothing when the Reader didn't
	// hand over a text to translate. It never asks by itself, not even for New Words.
	private drawSentencePart(card: HTMLElement, clicked: ClickedWord): void {
		const translate = clicked.translate;
		if (this.plugin.settings.askAi.button === "hide" || !translate) return;
		const part = card.createDiv({ cls: "ob-reader-card-translate" });
		part.createDiv({ text: TEXTS.translateHeading, cls: "ob-reader-card-translate-heading" });
		// The sentence, small and grey, folded to 2 lines ("…"); a click shows it whole, another folds it.
		const sentence = part.createDiv({ text: translate.sentence, cls: "ob-reader-card-translate-sentence" });
		sentence.toggleClass("is-open", this.sentenceOpen);
		setTooltip(sentence, this.sentenceOpen ? TEXTS.translateSentenceFold : TEXTS.translateSentenceOpen, { delay: 600 });
		sentence.onClickEvent(() => {
			this.sentenceOpen = !this.sentenceOpen;
			this.draw();
		});

		const state = this.plugin.translations.get(translateKey(translate.sentence, translate.context));
		const ready = this.plugin.askAiReady();
		if (state?.kind === "answer") {
			const line = part.createDiv({ cls: "ob-reader-card-translation" });
			line.createSpan({ text: state.text, cls: "ob-reader-card-translation-text" });
			const again = line.createEl("button", { text: TEXTS.askAiAgain, cls: "ob-reader-ask-again" });
			setTooltip(again, TEXTS.translateAgainHelp, { delay: 600 });
			if (ready) again.onClickEvent(() => void this.plugin.translateClicked(clicked));
			else again.disabled = true;
			return;
		}

		const asking = state?.kind === "asking";
		const button = part.createEl("button", {
			text: asking ? TEXTS.translating : TEXTS.translate,
			cls: "ob-reader-ask-button",
		});
		if (!ready) {
			// Grey but not disabled, as ✨: it still shows its tooltip and says how to set it up.
			button.addClass("is-not-set-up");
			button.setAttr("aria-disabled", "true");
			setTooltip(button, TEXTS.askAiNeedsSetUp);
			button.onClickEvent(() => this.plugin.showAskAiSetUpHelp());
		} else if (asking) {
			button.disabled = true;
		} else {
			setTooltip(button, TEXTS.translateHelp, { delay: 600 });
			button.onClickEvent(() => {
				// The human's wish while testing step 1: 🌐 opens the sentence, so you can read it
				// beside its translation. (The plugin's redraw comes right after and shows it open.)
				this.sentenceOpen = true;
				void this.plugin.translateClicked(clicked);
			});
		}
		if (state?.kind === "problem") {
			part.createDiv({ text: TEXTS.askAiProblem(state.problem), cls: "ob-reader-ask-problem" });
		}
	}

	// --- A Word form (step 11, spec §5.2) ---
	//
	//   saw → see (past tense · 过去式)
	//   see: Learning 2 · vt. 看见        (grey, only when you saved "see")
	// "language": the Text's Language record. The Meaning language setting gives the second names
	// (过去式; stage 11 step 6).
	private drawFormLines(card: HTMLElement, word: string, form: WordForm, language: LanguageRecord): void {
		const kinds = formKindsText(form.kinds, TEXTS.formKinds, this.plugin.meaningLanguage().formKindNames);
		card.createDiv({ text: TEXTS.formLine(word, form.base, kinds), cls: "ob-reader-card-form" });

		const status = this.plugin.statusOf(form.base, language);
		if (status === "new") return;
		const line = card.createDiv({
			text: TEXTS.baseSaved(form.base, TEXTS.statusNames[status], this.plugin.meaningsOf(form.base, language)),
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
		const set = section.key; // "base:see" or "own": keeps the sets' fold state apart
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
		// (Stage 11 step 4: German's "n. der" and "n. die" lines of "See" fold apart, so the article is in the key.)
		const shownLines: { line: MeaningLine; key: string }[] = meanings.lines.map((line) => ({
			line,
			key: line.article === undefined ? `${set}:line:${line.label}` : `${set}:line:${line.label}:${line.article}`,
		}));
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
		const label = row.createSpan({ text: line.label, cls: "ob-reader-meaning-label" });
		// Stage 11 step 4 (spec §6): a German noun's article in grey after "n.": "n. das". Not a button.
		if (line.article !== undefined) label.createSpan({ text: ` ${line.article}`, cls: "ob-reader-meaning-article" });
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
	//   They run a small shop in the town.         🔊 ×
	//   Short story
	//   + Add this sentence
	//
	// Only for a saved Word. A New Word has no Sentences yet: its first save stores the sentence
	// you clicked in, as Sentence 1, by itself (step 10).
	private drawSentences(card: HTMLElement, clicked: ClickedWord): void {
		const language = this.languageOf(clicked);
		if (this.plugin.statusOf(clicked.word, language) === "new") return;
		const sentences = this.plugin.sentencesOf(clicked.word, language);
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

			this.speakButtons.add(row, sentenceSpeech(saved.sentence, language.code), TEXTS.readSentenceAloud);
			const remove = row.createEl("button", { text: TEXTS.removeMark, cls: "ob-reader-own-remove" });
			setTooltip(remove, TEXTS.removeSentence);
			// Deleted at once; the Undo message brings it back (spec §7).
			remove.onClickEvent(() => this.plugin.removeSentence(clicked.word, index, language));
		});

		// "+ Add this sentence": only when the sentence you're reading isn't saved yet.
		// At 5 it turns grey (disabled, 禁用) and says why. It never replaces a Sentence by itself.
		// Stage 5 step 4: beside the Vocabulary page's list you aren't reading a sentence: no button.
		const state = clicked.fromList ? "none" : addState(sentences, clicked.sentence);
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
			remove.onClickEvent(() => this.plugin.removeMeaning(clicked.word, meaning, this.languageOf(clicked)));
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
