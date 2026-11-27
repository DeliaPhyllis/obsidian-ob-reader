// Every button and message text lives here, in one place,
// so a later stage can translate them (spec §1, §17).
// "export" (导出) lets the other files use this list.
import type { Status } from "./statuses";
import type { ReadProblem } from "./vocabulary";
import type { NewShare } from "./count-bar";
import type { ExamTag } from "./dictionary";
import type { FormKind } from "./word-forms";

export const TEXTS = {
	ribbonTooltip: "Ob Reader",
	helloMessage: "Hello from Ob Reader!",
	loadedLog: "Ob Reader loaded",

	// Step 2: opening a Text
	openInReader: "Open in Ob Reader",
	backToNote: "Back to the note",
	readerTabNoFile: "Ob Reader",
	emptyText: "This Text has nothing to read.",
	txtTaken: "Ob Reader can't open .txt files, because another plugin already opens them.",

	// Step 4: Pages and Settings
	pageOf: (page: number, pageCount: number) => `Page ${page} of ${pageCount}`,
	previousPage: "Previous page",
	nextPage: "Next page",
	settingsReading: "Reading",
	settingsPageSize: "Page size",
	settingsPageSizeHelp: "How much of a Text you see at one time. A Page always ends where a paragraph ends.",
	pageSizeShort: "Short (about 180 words)",
	pageSizeLong: "Long (about 320 words)",
	pageSizeNone: "No pages",

	// Step 5: the Word card (spec §5)
	wordCardTab: "Word card",
	wordCardEmpty: "Click any word in the Text to look it up.",
	// The six Status buttons. "satisfies" makes TypeScript check that every Status has a name.
	statusNames: {
		new: "New",
		"learning-1": "Learning 1",
		"learning-2": "Learning 2",
		"learning-3": "Learning 3",
		known: "Known",
		ignored: "Ignored",
	} satisfies Record<Status, string>,

	// Step 7: the Count bar (spec §4)
	countPart: (statusName: string, share: string) => `${statusName}: ${share}`, // "New: 93%"
	countNumber: (count: number) => `(${count})`, // in the legend: "Learning 1 (3)"
	countSummary: (words: number, different: number, knownPercent: number) =>
		`Words ${words} · Different ${different} · Known ${knownPercent}%`, // name first, like the legend
	// "Reading: 1 New word in every 5 (21%)"
	newShare: (share: NewShare) => {
		const percent = share.lessThanOnePercent ? "<1%" : `${share.percent}%`;
		if (share.percent === 0 && !share.lessThanOnePercent) return "Reading: no New words (0%)";
		if (share.oneInEvery === null) {
			// "1 New word in every 1" would be silly.
			return share.percent === 100
				? "Reading: every word is New (100%)"
				: `Reading: almost every word is New (${percent})`;
		}
		return `Reading: 1 New word in every ${share.oneInEvery} (${percent})`;
	},

	// Step 8: Finish page and the Undo message (spec §3.4, §7)
	// The button. With no New Words left on a Page that isn't the last, it only turns the Page.
	// (On the last Page with no New Words, the button isn't shown: it would do nothing.)
	finishPage: (newCount: number, isLastPage: boolean) => {
		if (isLastPage) return `✓ Finish: ${newCount} New → Known`;
		return newCount === 0 ? "✓ Next page" : `✓ ${newCount} New → Known, next page`;
	},
	finishPageHelp: "Mark every blue word on this page as Known",
	undo: "Undo",
	// Shown when you hold the mouse over a grey Undo button (the safe rule, spec §7).
	undoBlocked: "Can't undo: a newer change touched the same words.",
	finishedMessage: (count: number) => (count === 1 ? "1 word marked Known." : `${count} words marked Known.`),
	removedMessage: (word: string) => `"${word}" is New again: removed from your Vocabulary.`,
	settingsUndoTime: "Undo message time",
	settingsUndoTimeHelp:
		"How long the message with Undo stays, after Finish page, deleting a sentence, or picking New on a saved word.",
	seconds: (count: number) => `${count} seconds`,

	// Step 9: the Dictionary (spec §5.1, §12, §13)
	notInDictionary: "Not in the Dictionary",
	// The grey exam labels, by ECDICT's short names. "satisfies" checks that every tag has a label.
	examLabels: {
		zk: "中考",
		gk: "高考",
		cet4: "CET4",
		cet6: "CET6",
		ky: "考研",
		ielts: "IELTS",
		toefl: "TOEFL",
		gre: "GRE",
	} satisfies Record<ExamTag, string>,
	settingsExamLabels: "Exam labels",
	settingsExamLabelsHelp: "Show grey labels such as CET4 or IELTS on the Word card, for Words on those exams' lists.",
	dictionaryMissing:
		"Ob Reader couldn't read its Dictionary (dictionary.tsv in the plugin folder). You can still click and save Words, but the Word card shows no meanings.",
	dictionaryReadyLog: (words: number, milliseconds: number) =>
		`Ob Reader: the Dictionary is ready (${words.toLocaleString("en")} words, ${milliseconds} ms)`,

	// Step 10: meaning buttons and saving Meanings (spec §5.1, §5.3)
	picked: "✓", // after a picked button's word: "经营 ✓"
	pickHelp: "Save this meaning (click again to remove it)",
	moreButtons: (count: number) => `+${count}`, // the rest of a folded line
	moreButtonsHelp: (count: number) => (count === 1 ? "Show 1 more meaning" : `Show ${count} more meanings`),
	foldLine: "−",
	foldLineHelp: "Fold this line again",
	showAll: "Show all",
	showLess: "Show less",
	more: "More ▸", // special subjects ([医], [计], [网络] …), folded
	moreOpen: "More ▾",
	typedMeaningBox: "Type your own meaning, then press Enter",
	removeMark: "×",
	removeMeaning: "Delete this meaning",

	// Step 11: the Word card for Word forms (spec §5.2)
	// The kinds of Word form, in plain English. "satisfies" checks that every kind has a name.
	formKinds: {
		"past-tense": "past tense",
		"past-participle": "past participle",
		"ing-form": "-ing form",
		"s-form": "-s form",
		plural: "plural",
		comparative: "comparative",
		superlative: "superlative",
	} satisfies Record<FormKind, string>,
	// The same kinds in the Meaning language (Chinese in v1), shown after the English ones,
	// so you learn the English names too (your choice in step 11, spec §5.2).
	formKindsMeaningLanguage: {
		"past-tense": "过去式",
		"past-participle": "过去分词",
		"ing-form": "现在分词",
		"s-form": "第三人称单数",
		plural: "复数",
		comparative: "比较级",
		superlative: "最高级",
	} satisfies Record<FormKind, string>,
	// The "→" line: "saw → see (past tense · 过去式)",
	// "left → leave (past tense, past participle · 过去式, 过去分词)". Without kinds: "are → be".
	// (Later, when the Meaning language is a setting and it's English, leave out " · 过去式".)
	formLine: (word: string, base: string, kinds: FormKind[]): string => {
		if (kinds.length === 0) return `${word} → ${base}`;
		const english = kinds.map((kind) => TEXTS.formKinds[kind]).join(", ");
		const meaningLanguage = kinds.map((kind) => TEXTS.formKindsMeaningLanguage[kind]).join(", ");
		return `${word} → ${base} (${english} · ${meaningLanguage})`;
	},
	// The grey line when the Base form is saved: "see: Learning 2 · vt. 看见; vi. 看".
	baseSaved: (base: string, statusName: string, meanings: string[]) =>
		meanings.length === 0 ? `${base}: ${statusName}` : `${base}: ${statusName} · ${meanings.join("; ")}`,
	baseSavedHelp: "Only information: what you saved for the Base form. The buttons save the word you clicked.",
	ownMeanings: (word: string) => `${word}'s own meanings`,

	// Step 12: Sentences in the Word card (spec §5.4)
	sentencesHeading: "Sentences",
	addSentence: "+ Add this sentence",
	addSentenceHelp: (sentence: string) => `Save the sentence you're reading: "${sentence}"`,
	sentencesFull: "5 sentences saved. Delete one to add this one.",
	removeSentence: "Delete this sentence",
	sentenceFrom: (path: string) => `From ${path}`, // the whole path, when you hold the mouse over the Text's name
	sentenceDeletedMessage: (word: string) => `Sentence deleted from "${word}".`,

	// Step 6: the Vocabulary file (spec §9)
	vocabularyProblem: (problem: ReadProblem) => {
		const file = "English Vocabulary.csv";
		const what =
			problem.kind === "missing-column"
				? `${file} has no "${problem.column}" column.`
				: problem.kind === "unknown-status"
					? `Row ${problem.row} of ${file} has a Status Ob Reader doesn't know: "${problem.status}".`
					: problem.kind === "no-word"
						? `Row ${problem.row} of ${file} has no Word.`
						: `"${problem.word}" is in ${file} twice (the second time in row ${problem.row}).`;
		return `${what} Ob Reader won't save your words until the file is fixed.`;
	},
	vocabularyUnreadable:
		"Ob Reader couldn't read English Vocabulary.csv. It won't save your words until the file can be read.",
	vocabularyNotSaved:
		"Ob Reader couldn't save English Vocabulary.csv. Your words are kept, and the next click tries again. (Is the file open in Excel?)",
};
