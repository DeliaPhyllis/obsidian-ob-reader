// The quick review on the screen (快速复习, release 1.15.0 step 2, spec §3–§7): it draws the question of a
// ReviewSession and hears your clicks and keys. The rules (which question, the marks) are in
// review-session.ts; this file only shows them. After the last question: the end page, review-end.ts.
//
//   ✕ ━━━━━━━━──────────────────── 7 / 20
//                 stiff 🔊                      the question: always starts at the same top edge
//   ┌───────────────────────────────────┐
//   │ adj. 疲倦的                      1 │       the choices (a card has none: its answer stands here)
//   └───────────────────────────────────┘
//        His legs were stiff from …            the answer
//                  [ → ]                       Show answer, → or × ⍻ ✓: always at the same place
//
// The answer's place is kept free from the start (visibility: hidden), so nothing jumps when it shows.
// It shows only what isn't on the screen yet. A text that is too long for its area gets smaller letters
// (fit); only when that isn't enough, the area grows.
//
// It's always in one of two states (状态): the question is shown, or the answer ("answered"). Each click
// and key asks for that first.

import { setIcon, setTooltip } from "obsidian";
import type ObReaderPlugin from "../main";
import { ICONS } from "../icons";
import type { LanguageRecord } from "../language-records";
import { SpeakButtons } from "../speech/speak-buttons";
import { type Speech, wordSpeech } from "../speech/speech-rules";
import { TEXTS } from "../texts";
import { articleOf } from "../vocabulary-page/articles";
import { clickedRow } from "../vocabulary-page/word-list";
import { TOOLTIP_DELAY_MS } from "../views/tooltips";
import { ReviewEnd, drawMark } from "./review-end";
import { type Mark, type Question, type ReviewSession, markOfChoice } from "./review-session";
import { meaningsText } from "./review-words";

// The keys of a review (spec §6), by their names in Obsidian. "go": Show answer or →. (" " is the key's
// name; "Space" in case Obsidian uses that.)
export type ReviewKey = "go" | "sound" | 1 | 2 | 3 | 4;
export const REVIEW_KEYS: readonly (readonly [string, ReviewKey])[] = [
	[" ", "go"],
	["Space", "go"],
	["Enter", "go"],
	["r", "sound"],
	["1", 1],
	["2", 2],
	["3", 3],
	["4", 4],
];

// A card's three buttons, in the keys' order (1, 2, 3).
const CARD_MARKS: readonly Mark[] = ["wrong", "half", "right"];
// A click this soon after the end page came still belongs to the last question.
const DOUBLE_CLICK_MS = 500;
const NOT_YET = "is-not-yet"; // it's there and keeps its room, but you don't see it

export class ReviewScreen {
	private readonly el: HTMLElement;
	private readonly speakButtons: SpeakButtons;
	private answered = false;
	private speech: Speech | null = null; // the question's Word, for R
	private end: { page: ReviewEnd; since: number } | null = null; // the end page is on the screen

	// What the keys do now, set while a question is drawn. "go" and "choose" look at "answered" themselves.
	private go: () => void = () => undefined;
	private choose: (index: number) => void = () => undefined;

	// "closed": the review is over, and you want the list back.
	constructor(
		private readonly plugin: ObReaderPlugin,
		parent: HTMLElement,
		private readonly language: LanguageRecord,
		private readonly session: ReviewSession,
		private readonly closed: () => void,
	) {
		this.speakButtons = new SpeakButtons(plugin);
		this.el = parent.createDiv({ cls: "ob-reader-review" });
		this.el.addEventListener(
			"click",
			(event) => {
				// The second click of a double click does nothing: the first one has put another button there. (Also
				// the double click on Start review, where a choice may stand now.)
				// On the end page fast clicks are fine (tick, untick), once the last question's double click is over.
				const ticking = this.end !== null && event.timeStamp - this.end.since > DOUBLE_CLICK_MS;
				if (event.detail > 1 && !ticking) {
					event.stopPropagation();
					event.preventDefault();
				}
				// The button you clicked with the mouse doesn't keep the keyboard, so Space and Enter mean → next, not
				// this button again. (With Tab you can still choose a button and press it; a key's click has detail 0.)
				if (event.detail > 0) (this.el.ownerDocument.activeElement as HTMLElement | null)?.blur();
			},
			{ capture: true },
		);
		this.draw();
	}

	// The review goes away (its day is saved already): its sound stops.
	close(): void {
		this.clear();
		this.el.remove();
	}

	// Something changed in Ob Reader. A question stays as it was; the end page shows each Word's Status now.
	bringUpToDate(): void {
		this.end?.page.bringUpToDate();
	}

	// You look at another part of the page: the question waits.
	stopSound(): void {
		this.plugin.readAloud.stop();
	}

	// A key was pressed. false: it isn't for the review, and goes on as before.
	pressKey(key: ReviewKey, repeated: boolean): boolean {
		if (this.speech === null) return false;
		// You went to a button with Tab: Space and Enter press that one.
		const focused = this.el.ownerDocument.activeElement;
		if (key === "go" && focused?.matches("button, [tabindex='0'], input, select") === true) return false;
		if (repeated) return true; // a key held down counts once
		if (key === "go") this.go();
		else if (key !== "sound") this.choose(key - 1);
		else if (this.speech) this.plugin.readAloud.speak(this.speech);
		return true;
	}

	// --- Drawing ---

	private clear(): void {
		this.speakButtons.clear();
		this.plugin.readAloud.stop();
		this.el.empty();
	}

	private draw(): void {
		this.clear();
		const question = this.session.current;
		if (question === null) this.drawEnd();
		else this.drawQuestion(question);
	}

	private drawQuestion(question: Question): void {
		const { word, kind } = question;
		const isCard = kind.style === "card";
		this.answered = false;
		this.speech = wordSpeech(clickedRow({ ...word, book: "" }, this.language), this.language.code);

		const showPlace = this.drawHead();
		const body = this.el.createDiv({ cls: "ob-reader-review-body" });
		const ask = body.createDiv({ cls: "ob-reader-review-question" });
		const choices = isCard ? null : body.createDiv({ cls: "ob-reader-review-choices" });
		const answer = body.createDiv({ cls: ["ob-reader-review-answer", NOT_YET] });
		answer.toggleClass("for-card", isCard);
		const actions = body.createDiv({ cls: "ob-reader-review-actions" });

		// The question.
		let openedMeaning = false;
		let fillGaps: () => void = () => undefined;
		if (kind.shows === "word") this.drawWord(ask, question, true);
		else if (kind.shows === "meanings") for (const meaning of word.meanings) ask.createDiv({ text: meaning });
		else if (kind.shows === "sound") this.speakButtons.add(ask.createSpan({ cls: "ob-reader-review-sound" }), this.speech, TEXTS.readWordAloud);
		else fillGaps = this.drawGapSentence(ask, question, () => (openedMeaning = true));

		// The answer: only what the question and the green choice don't say.
		if (isCard) {
			if (kind.asks === "word") this.drawWord(answer, question);
			else for (const meaning of word.meanings) answer.createDiv({ cls: "ob-reader-review-meaning", text: meaning });
		} else if (kind.shows !== "word") {
			this.drawWord(answer, question);
			if (kind.asks === "word" && kind.shows !== "meanings") {
				answer.createSpan({ cls: "ob-reader-review-beside", text: meaningsText(word) });
			}
		}
		if (kind.shows !== "sentence" && word.sentence !== "") {
			answer.createDiv({ cls: "ob-reader-review-sentence", text: word.sentence });
		}

		const showAnswer = () => {
			this.answered = true;
			// The article now, not earlier: the Dictionary may have been read meanwhile.
			const entry = this.plugin.lookUp(word.word, this.language);
			const article = articleOf(word.meanings, entry, this.language.dictionary.meaningShape);
			body.querySelectorAll(".ob-reader-review-article").forEach((el) => el.setText(article));
			answer.removeClass(NOT_YET);
			showPlace();
		};

		const goButton = actions.createEl("button", { cls: "mod-cta ob-reader-review-go" });
		if (choices === null) {
			goButton.setText(TEXTS.reviewShowAnswer);
			const marks = actions.createDiv({ cls: ["ob-reader-review-marks", NOT_YET] });
			CARD_MARKS.forEach((mark, index) => {
				const button = marks.createEl("button", { cls: `ob-reader-review-mark is-${mark}` });
				drawMark(button, mark);
				setTooltip(button, `${TEXTS.reviewCardMarks[mark]} (${index + 1})`, { delay: TOOLTIP_DELAY_MS });
				button.addEventListener("click", () => this.choose(index));
			});
			this.go = () => {
				if (this.answered) return; // so a quick double press can't count as "Knew"
				showAnswer();
				goButton.addClass(NOT_YET);
				marks.removeClass(NOT_YET);
			};
			this.choose = (index) => {
				const mark = CARD_MARKS[index];
				if (!this.answered || mark === undefined) return;
				this.mark(question, mark);
				this.next();
			};
		} else {
			setIcon(goButton, ICONS.reviewNext);
			setTooltip(goButton, TEXTS.reviewNext, { delay: TOOLTIP_DELAY_MS });
			goButton.addClass(NOT_YET);
			const buttons = question.choices.map((choice, index) => {
				const button = choices.createEl("button", { cls: "ob-reader-review-choice" });
				button.createSpan({ cls: "ob-reader-review-choice-text", text: choice.text });
				button.createSpan({ cls: "ob-reader-review-sign", text: String(index + 1) });
				button.addEventListener("click", () => this.choose(index));
				return button;
			});
			this.go = () => {
				if (this.answered) this.next();
			};
			this.choose = (chosen) => {
				const choice = question.choices[chosen];
				if (this.answered || choice === undefined) return;
				this.mark(question, markOfChoice(choice.right, openedMeaning));
				buttons.forEach((button, index) => {
					button.disabled = true;
					const right = question.choices[index]?.right === true;
					if (!right && index !== chosen) return;
					button.addClass(right ? "is-right" : "is-wrong");
					const sign = button.querySelector<HTMLElement>(".ob-reader-review-sign");
					if (sign) drawMark(sign, right ? "right" : "wrong");
				});
				keepHeight(ask, fillGaps);
				showAnswer();
				goButton.removeClass(NOT_YET);
			};
		}
		goButton.addEventListener("click", () => this.go());

		for (const area of [ask, choices, answer]) if (area) fit(area);
		if (kind.shows === "sound") this.plugin.readAloud.speak(this.speech);
	}

	// ✕, the progress line and "7 / 20". Returns what brings them up to date after an answer.
	private drawHead(): () => void {
		const head = this.el.createDiv({ cls: "ob-reader-review-head" });
		const end = head.createEl("button", { cls: "clickable-icon" });
		setIcon(end, ICONS.reviewEnd);
		setTooltip(end, TEXTS.reviewEnd, { delay: TOOLTIP_DELAY_MS });
		end.addEventListener("click", () => {
			// Nothing answered yet: back to the list at once.
			if (this.session.results().length === 0) this.closed();
			else {
				this.clear();
				this.drawEnd();
			}
		});
		const line = head.createDiv({ cls: "ob-reader-review-track" }).createDiv();
		const place = head.createSpan({ cls: "ob-reader-review-place" });
		const show = () => {
			const { number, total } = this.session.place;
			place.setText(`${number} / ${total}`);
			line.setCssProps({ width: `${((number - (this.answered ? 0 : 1)) / total) * 100}%` });
		};
		show();
		return show;
	}

	// "der Monat 🔊". The article comes with the answer. "isQuestion": it then stands left of
	// the Word without moving it (the Word is there already).
	private drawWord(parent: HTMLElement, { word }: Question, isQuestion = false): void {
		const el = parent.createDiv({ cls: "ob-reader-review-word" });
		el.toggleClass("is-question", isQuestion);
		el.createSpan({ cls: "ob-reader-review-article" });
		el.createSpan({ text: word.shown });
		if (this.speech) this.speakButtons.add(el.createSpan({ cls: "ob-reader-review-word-sound" }), this.speech, TEXTS.readWordAloud);
	}

	// The Sentence with ____ and 👁, which shows the Meanings under it (spec §3). "opened": you saw them.
	// Returns what writes the Word into the gaps.
	private drawGapSentence(parent: HTMLElement, { word, gap }: Question, opened: () => void): () => void {
		const line = parent.createDiv();
		const gaps: [HTMLElement, string][] = [];
		let at = 0; // where in the Sentence we are
		(gap ?? []).forEach((piece, index) => {
			if (index > 0) {
				gaps.push([line.createSpan({ cls: "ob-reader-review-gap" }), word.sentence.slice(at, at + word.word.length)]);
				at += word.word.length;
			}
			line.appendText(piece);
			at += piece.length;
		});
		if (word.meanings.length > 0) {
			const eye = line.createEl("button", { cls: "clickable-icon ob-reader-review-eye" });
			const meanings = parent.createDiv({ cls: ["ob-reader-review-hint", NOT_YET], text: meaningsText(word) });
			const show = (shown: boolean) => {
				meanings.toggleClass(NOT_YET, !shown);
				setIcon(eye, shown ? ICONS.meaningsShown : ICONS.meaningsHidden);
				setTooltip(eye, shown ? TEXTS.hideMeanings : TEXTS.showMeanings, { delay: TOOLTIP_DELAY_MS });
			};
			show(false);
			eye.addEventListener("click", () => {
				const shown = meanings.hasClass(NOT_YET);
				show(shown);
				if (shown) opened();
			});
		}
		return () => gaps.forEach(([el, text]) => el.setText(text));
	}

	// The end page. The review's keys do nothing any more.
	private drawEnd(): void {
		this.go = this.choose = () => undefined;
		this.speech = null;
		const page = new ReviewEnd(this.plugin, this.el, this.language, this.session, this.closed);
		this.end = { page, since: performance.now() };
	}

	// --- Answers ---

	// The first answer about a Word saves today as its day (Last reviewed); later ones change nothing.
	private mark({ word }: Question, mark: Mark): void {
		if (this.session.answer(mark)) this.plugin.markReviewed(word.word, this.language);
	}

	private next(): void {
		if (this.session.next()) this.draw();
	}
}

// A text too long for its area (its min-height in styles.css): smaller letters, in two steps.
function fit(area: HTMLElement): void {
	const room = Number.parseFloat(getComputedStyle(area).minHeight);
	for (const size of ["is-long", "is-longer"]) {
		if (area.offsetHeight <= Math.ceil(room)) return;
		area.removeClass("is-long");
		area.addClass(size);
	}
}

// The Word in its gap may need one more line than the gap did. The area keeps its height, so the choices
// stay where they are: smaller letters first; it grows only when the text wouldn't fit even then.
function keepHeight(area: HTMLElement, change: () => void): void {
	const height = area.offsetHeight;
	change();
	area.setCssStyles({ height: `${height}px` });
	const tooMuch = () => area.scrollHeight > height + 1;
	if (tooMuch()) {
		area.removeClass("is-long");
		area.addClass("is-longer");
	}
	if (tooMuch()) area.setCssStyles({ height: "" });
}
