// The English text set (英文文本集, stage 3.5 spec §2.4): every button and message text Ob Reader
// shows, in English. Its shape is the type Texts (at the end): every other text set (zh.ts) must
// have exactly the same names, and each small function the same inputs, or TypeScript won't build.
// The rest of the code doesn't import this file: it writes TEXTS.something (src/texts.ts), and
// TEXTS points at the set chosen when Ob Reader starts.
import type { Status } from "../words/statuses";
import type { ReadProblem } from "../words/vocabulary";
import type { NewShare } from "../views/count-bar";
import type { ExamTag } from "../words/dictionary";
import type { FormKind } from "../words/word-forms";
import type { DictionaryPair } from "../language-records";
import type { LogProblem } from "../records/reading-log";
import type { ChangesProblem } from "../records/word-changes";
import type { AskAiButton, AskProblem } from "../tools/ask-ai";
import type { AnswerShape, BoxOrder, EngineId } from "../comics/engines";
import type { ReadWhen } from "../comics/read-when";
import type { ComicProblem } from "../comics/page-reading";
import type { BookProblem } from "../books/foliate";
import type { ShownPages } from "../books/comic-pages";
import type { DayAgo } from "../shelf/shelf-numbers";
import type { ReadingState } from "../shelf/shelf";
import type { FilterId, Place, SortKey } from "../shelf/shelf-list";
import type { TagProblem } from "../shelf/tags";
import type { PagePart } from "../shelf/page-tabs";
import type { StatsTile, TimeParts } from "../stats/stats-numbers";
import type { PeriodUnit } from "../stats/stats-periods";
import type { IdleSortKey, TimeKind } from "../stats/stats-time";
import type { BarShow, BarStep } from "../stats/stats-chart";
import type { Mark } from "../review/review-session";
import type { RowStatus, WordOrder } from "../vocabulary-page/word-list";
import type { HighlightColor } from "../notes/highlight-colors";
import type { PageSize } from "../settings";

// Short month names, for the Shelf's days ("4 Dec"). Each text set has its own (spec §2.2).
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_NAMES = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
];

// A list in words: ["EPUB", "CBZ", ".txt"] and "and" → "EPUB, CBZ and .txt" (stage 3.5: the book
// types' names come from books/book-types.ts).
function inWords(names: readonly string[], last: "and" | "or"): string {
	if (names.length <= 1) return names.join("");
	return `${names.slice(0, -1).join(", ")} ${last} ${names[names.length - 1]}`;
}

// "1 page", "20 pages" (stage 4, step 7: Read all pages).
function pageCount(count: number): string {
	return `${count} ${count === 1 ? "page" : "pages"}`;
}

export const EN = {
	loadedLog: "Ob Reader loaded",

	// Stage 3.5 (spec §2.1): Settings → General → Interface language. The setting's own name is in
	// both languages in every set, so someone who picked the wrong one can still find it. The two
	// language names ("English", "简体中文") are in src/texts.ts: they're the same in every set.
	settingsGeneral: "General",
	settingsInterfaceLanguage: "Interface language · 界面语言",
	interfaceFollowObsidian: "Follow Obsidian",
	interfaceRestart: "Restart Obsidian to see the new language.",
	interfaceRestartOther: "Turning Ob Reader off and on in Settings → Community plugins works too.",

	// Step 2: opening a Text
	openInReader: "Open in Ob Reader",
	backToNote: "Back to the note",
	readerTabNoFile: "Ob Reader",
	emptyText: "This Text has nothing to read.",
	// Since stage 2a: for every file type Ob Reader opens (.txt, .epub …).
	fileTypeTaken: (extensions: readonly string[]) =>
		`Ob Reader can't open ${extensions.map((extension) => "." + extension).join(" and ")} files, because another plugin already opens them.`,

	// Step 4: Pages and Settings
	pageOf: (page: number, pageCount: number) => `Page ${page} of ${pageCount}`,
	previousPage: "Previous page",
	nextPage: "Next page",
	// Stage 3 (spec §6.1): on the book's last Page, under the Text.
	endOfBook: "End of the book.",
	// Stage 11.5 step 6 (the human's change): the Reader's own settings group (until then "Reading").
	settingsReader: "Reader",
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
	// Release 1.9.1 (spec §2.2): the line under it counts New and Learning 1–3 words together.
	// Only shown when the Text has Learning Words, so it is never 0%.
	learningShare: (share: NewShare) => {
		const percent = share.lessThanOnePercent ? "<1%" : `${share.percent}%`;
		if (share.oneInEvery === null) {
			return share.percent === 100 ? "With Learning: every word (100%)" : `With Learning: almost every word (${percent})`;
		}
		return `With Learning: 1 in every ${share.oneInEvery} (${percent})`;
	},

	// Step 8: Finish page and the Undo message (spec §3.4, §7)
	// The button. With no New Words left on a Page that isn't the last, it only turns the Page.
	// (On the last Page with no New Words, the button isn't shown: it would do nothing.)
	// Stage 3 (spec §6.2): "then" is where the button goes after marking: the next Page, the next
	// Chapter (or Part) of a book, or nowhere ("end": a note's or the book's last Page).
	finishPage: (newCount: number, then: "page" | "chapter" | "end") => {
		if (then === "end") return `✓ Finish: ${newCount} New → Known`;
		if (newCount === 0) return then === "chapter" ? "✓ Next chapter" : "✓ Next page";
		return `✓ ${newCount} New → Known, next ${then}`;
	},
	// Stage 3 (spec §6.3): the tooltip names the key.
	finishPageHelp: "Mark every blue word on this page as Known (Enter)",
	undo: "Undo",
	// Shown when you hold the mouse over a grey Undo button (the safe rule, spec §7).
	undoBlocked: "Can't undo: a newer change touched the same words.",
	finishedMessage: (count: number) => (count === 1 ? "1 word marked Known." : `${count} words marked Known.`),
	removedMessage: (word: string) => `"${word}" is New again: removed from your Vocabulary.`,
	// Renamed in step 13: this time is for every short message now, not only the ones with Undo.
	settingsMessageTime: "Message time",
	settingsMessageTimeHelp:
		"How long Ob Reader's messages stay. Messages with Undo can be undone for this long. Warnings stay until the problem is solved.",
	seconds: (count: number) => `${count} seconds`,

	// Step 9: the Dictionary (spec §5.1, §12, §13)
	// Stage 3.5 step 4: with the ✨ button shown, the line points to it.
	notInDictionary: (askAiShown: boolean): string => (askAiShown ? "Not in the Dictionary. Try ✨ Ask AI." : "Not in the Dictionary"),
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
	dictionaryMissing: (file: string) =>
		`Ob Reader couldn't read its Dictionary (${file} in the plugin folder). You can still click and save Words, but the Word card shows no meanings. Download it in Settings → Ob Reader → Dictionary.`,
	// Stage 11 step 4: "pair" is the Dictionary pair's name (dictionaryPairNames), as there are two now.
	dictionaryReadyLog: (pair: string, words: number, milliseconds: number) =>
		`Ob Reader: the Dictionary ${pair} is ready (${words.toLocaleString("en")} words, ${milliseconds} ms)`,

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
		"present-tense": "present tense",
		subjunctive: "subjunctive",
		imperative: "imperative",
		passive: "passive",
		"ing-form": "-ing form",
		"s-form": "-s form",
		plural: "plural",
		"definite-form": "definite form",
		"case-form": "case form",
		"inflected-form": "inflected form",
		comparative: "comparative",
		superlative: "superlative",
	} satisfies Record<FormKind, string>,
	// (The same kinds in the Meaning language, 过去式…, are in its record: language-records.ts.)
	// The "→" line: "saw → see (past tense · 过去式)". "kinds" is already made by formKindsText
	// (words/word-forms.ts, stage 3.5 spec §8). Without kinds: "are → be".
	formLine: (word: string, base: string, kinds: string): string =>
		kinds === "" ? `${word} → ${base}` : `${word} → ${base} (${kinds})`,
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

	// Stage 5 step 1: 🔊 Read aloud (spec §2), on the Word card and in Settings
	readWordAloud: "Read the Word aloud",
	readSentenceAloud: "Read this sentence aloud",
	readAloudStop: "Stop",
	// On a grey 🔊 (its tooltip, and the message when you click it), and in Settings. "German".
	readAloudNoVoice: (language: string) =>
		`This computer has no ${language} voice. Add one in Windows: Settings → Time & language → Speech. Then restart Obsidian.`,
	readAloudFailed: "The voice couldn't read this aloud. Try another voice in Settings → Ob Reader → Read aloud.",
	settingsReadAloud: "Read aloud",
	settingsReadAloudHelp: "🔊 uses the voices installed in Windows. Nothing is sent to the internet.",
	settingsVoices: "Voices",
	settingsVoicesHelp: "One for each language.",
	settingsNoVoice: "No voice",
	settingsTryVoice: "🔊 Try",
	settingsReadAloudSpeed: "Speed",
	settingsReadAloudSpeedHelp: "For every language. 1× is the voice's own speed.",
	settingsReadOnClick: "Read a Word aloud when you click it",
	settingsReadOnClickHelp: "In the Reader. You can still click 🔊 to hear it again.",

	// Step 16: ✨ Ask AI (spec §6, §12)
	askAi: "✨ Ask AI",
	askAiHelp: "Ask the AI for the one meaning that fits this sentence",
	askAiAsking: "✨ Asking…",
	askAiNeedsSetUp: "Needs set-up: Settings → Ob Reader",
	// The message when you click the grey ✨ button.
	askAiSetUpHelp:
		'✨ Ask AI needs set-up: in Settings → Ob Reader, fill in the API address, your API key and the model name. Don\'t want it? Choose "Hide" under "✨ Ask AI button" there.',
	// The AI's answer, as one button: "✨ 经营", or "✨ 经营 ✓" once it's saved.
	askAiAnswer: (meaning: string, picked: boolean) => (picked ? `✨ ${meaning} ✓` : `✨ ${meaning}`),
	askAiAnswerHelp: "The AI's meaning for this sentence. Click to save it (click again to remove it)",
	// Stage 3 (spec §13.4): ↻ next to a kept answer.
	askAiAgain: "↻",
	askAiAgainHelp: "Ask again: one more request to the AI company. The new answer takes this one's place.",
	// Stage 7 (spec §3.1, §7): the Sentence part under ✨, with 🌐 Translate.
	translateHeading: "Sentence",
	translateSentenceOpen: "Click to show the whole sentence",
	translateSentenceFold: "Click to fold the sentence",
	translate: "🌐 Translate",
	translateHelp: "Ask the AI to translate this sentence",
	translating: "🌐 Translating…",
	translateAgainHelp: "Translate again: one more request to the AI company. The new translation takes this one's place.",
	// Stage 7, step 3 (spec §6): the command, for a hotkey.
	translateCommand: "Translate the sentence",
	// Why asking didn't work: short, and what to do about it.
	askAiProblem: (problem: AskProblem): string => {
		switch (problem.kind) {
			case "not-set-up":
				return "Ask AI isn't set up: fill in the API address, the API key and the model name in Settings → Ob Reader.";
			case "no-connection":
				return `Couldn't reach ${problem.host}. Check your internet connection and the API address.`;
			case "too-slow":
				return "The AI company didn't answer within 30 seconds. Try again later.";
			case "wrong-key":
				return `The AI company didn't accept your API key (${problem.status}). Check the key in Settings → Ob Reader.`;
			case "no-balance":
				return "Your account at the AI company has no money left (402). Top it up on the company's website.";
			case "not-found":
				return `The API address or the model name looks wrong (404${problem.detail === "" ? "" : `: ${problem.detail}`}).`;
			case "refused":
				return `The AI company refused the request (${problem.status}${problem.detail === "" ? "" : `: ${problem.detail}`}). Check the model name.`;
			case "too-many":
				return "Too many requests just now (429). Wait a moment, then try again.";
			case "server":
				return `The AI company's server has a problem (${problem.status}). Try again later.`;
			case "strange-reply":
				return "The AI's reply couldn't be read. Try again, or check the model name.";
		}
	},
	settingsAskAi: "✨ Ask AI",
	settingsAskAiHelp:
		"🌐 Translate sends the sentence and the paragraph around it (in a comic, the page's Bubbles) to the AI company you set here; ✨ Ask AI sends the Word and its sentence, and the paragraph too if its prompt uses {context}. The book name goes with them only if you turn that on below. Nothing else goes online. Until all three boxes are filled in, the ✨ and 🌐 buttons are grey.",
	settingsApiAddress: "API address",
	settingsApiAddressHelp:
		"The AI company's API address. Most companies accept the same kind of request, so you can switch company here.",
	settingsApiAddressExample: "https://api.deepseek.com",
	settingsApiKey: "API key",
	settingsApiKeyHelp:
		"Click the box, type a name you choose (such as deepseek), then paste your API key. The key stays on this computer, outside your vault.",
	settingsModel: "Model name",
	settingsModelHelp: "Check the company's page for the current name.",
	settingsModelExample: "deepseek-chat",
	settingsAskAiTest: "Test",
	settingsAskAiTestHelp: 'Asks about "run" in "They run a small shop." and shows the answer, so you know your key works.',
	askAiTestButton: "Test",
	askAiTesting: "Asking…",
	askAiTestAnswer: (word: string, meaning: string) => `✓ It works: ${word} → ${meaning}`,
	// Stage 3 (spec §13.1, §13.2)
	settingsAskAiButton: "✨ Ask AI button",
	settingsAskAiButtonHelp:
		"Asking by itself sends a request for almost every New Word you click. DeepSeek costs very little; bigger models can cost 10–50× more.",
	askAiButtonNames: { hide: "Hide", click: "Ask when I click", newWords: "Ask by itself for New Words" } as Record<AskAiButton, string>,
	settingsSendBookName: "Send the book name to Ask AI",
	settingsSendBookNameHelp: "For an EPUB, its title; for other files and notes, the file name.",
	// Stage 11 step 6: the one Meaning language setting
	settingsMeaningLanguage: "Meaning language",
	settingsMeaningLanguageHelp:
		"The language ✨ Ask AI and 🌐 Translate answer in, for every book. The local Dictionaries don't change: English → Chinese, German → English, Danish → English.",
	// Stage 7 (spec §5, §7): the two editable prompts
	settingsPrompts: "Prompts",
	settingsPromptsHelp: "What ✨ and 🌐 ask the AI. You rarely need to change them.",
	settingsWordPrompt: "Word meaning prompt",
	settingsWordPromptHelp:
		"What ✨ Ask AI asks. You can use {word} {sentence} {context} {book} {language} {text language} {text language tips} {name kinds}. {language} is the Meaning language above, {text language} the book's language, {text language tips} the book language's extra lines (German and Danish: verbs in two parts, compound words, articles), and {name kinds} how to name a name's kind in the Meaning language. A line with {book} is left out when the book name isn't sent; a line with {text language tips} is left out when the language has none (English).",
	settingsPromptJsonNote: "The line asking for a JSON reply is added at the end by itself.",
	settingsSentencePrompt: "Sentence translation prompt",
	settingsSentencePromptHelp:
		"What 🌐 Translate asks. You can use {word} {sentence} {context} {book} {language} {text language}. {language} is the Meaning language above, {text language} the book's language. A line with {book} is left out when the book name isn't sent.",
	settingsPromptReset: "Reset to default",

	// Step 17: Export for Anki (spec §10, §12)
	settingsVocabulary: "Vocabulary",

	// Stage 3.5 (spec §9): Settings → Dictionary, and its Download button
	settingsDictionary: "Dictionary",
	settingsDictionaryHelp: "Downloaded from Ob Reader's release on GitHub, only when you click.",
	// Stage 11 step 2 (spec §3.3): one line per Dictionary pair, each with its name. "satisfies"
	// checks that every pair has one.
	dictionaryPairNames: {
		"en-zh": "English → Chinese (ECDICT)",
		"de-en": "German → English (Wiktionary)",
		"da-en": "Danish → English (Wiktionary)",
	} satisfies Record<DictionaryPair, string>,
	dictionaryWords: (words: number) => `✓ ${words.toLocaleString("en")} words`,
	dictionaryNotDownloaded: "✗ Not downloaded",
	// Stage 11 step 4 (spec §3.3): the file is there but not read yet (it's read when you first open a book in its language).
	dictionaryOnDisk: "✓ Downloaded",
	dictionaryDownloading: (megabytes: number) => `Downloading (about ${megabytes} MB)…`,
	dictionaryDownloaded: (words: number) => `✓ Ready: ${words.toLocaleString("en")} words`,
	dictionaryFailed: (reason: string) => `✗ Download failed: ${reason}`,
	downloadNotFound: "GitHub has no such file (404).",
	downloadStatus: (status: number) => `GitHub answered ${status}.`,
	downloadNoConnection: "can't reach GitHub. Check your internet connection.",
	downloadNoWords: "the file has no words in it.",
	downloadNotSaved: "the file couldn't be saved in the plugin folder.",
	dictionaryDownload: "Download",
	dictionaryDownloadAgain: "Download again",
	// Stage 11.5 step 6: the drop-down line for the Dictionaries you don't have yet, and its size hint.
	dictionaryAddName: "Download a Dictionary",
	dictionaryAbout: (megabytes: number) => `About ${megabytes} MB`,
	settingsAnkiExport: "Export for Anki",
	settingsAnkiExportHelp:
		'Writes the Learning 1, 2 and 3 words of the language you choose into "Anki export <Language>.csv" ("Anki export English.csv", "Anki export German.csv") in your Downloads folder (into _Ob Reader if there\'s no Downloads folder), for Anki 2.1.66 or newer (File → Import). Importing it again updates the cards you already have. It doesn\'t change your Vocabulary.',
	ankiExportButton: "Export for Anki",
	// Stage 11 step 3: "file" is the language's Anki file ("Anki export.csv" for English).
	ankiExported: (file: string, count: number, folder: string) =>
		count === 0
			? `No Learning words to export yet: ${file} in ${folder} has no cards.`
			: `Exported ${count === 1 ? "1 word" : `${count} words`} to ${file} in ${folder}.`,
	ankiShowFile: "Show file",
	ankiShowFileFailed: (fullPath: string) => `Ob Reader couldn't open the folder. The file is here: ${fullPath}`,
	ankiExportCloseExcel: (file: string) => `Close ${file} in Excel to export your words. Ob Reader tries again by itself.`,
	ankiExportFailed: (file: string) => `Ob Reader couldn't write ${file}. Click Export for Anki to try again.`,

	// Step 6: the Vocabulary file (spec §9). "file" is its name, from the Language record
	// ("English Vocabulary.csv", stage 3.5).
	vocabularyProblem: (file: string, problem: ReadProblem) => {
		const what =
			problem.kind === "not-utf8"
				? `${file} isn't saved as UTF-8, so its Chinese can't be read. In Excel, use File → Save As → "CSV UTF-8 (Comma delimited)".`
				: problem.kind === "open-quote"
					? `${file} has a quote mark (") that's never closed.`
					: problem.kind === "missing-column"
						? `${file} has no "${problem.column}" column.`
						: problem.kind === "unknown-status"
							? `Row ${problem.row} of ${file} has a Status Ob Reader doesn't know: "${problem.status}".`
							: problem.kind === "no-word"
								? `Row ${problem.row} of ${file} has no Word.`
								: `"${problem.word}" is in ${file} twice (the second time in row ${problem.row}).`;
		// Rule 6 (step 13): nothing is lost while the file is broken.
		return `${what} Ob Reader stopped saving, and keeps your clicks until you fix the file or put a backup back.`;
	},
	vocabularyUnreadable: (file: string) =>
		`Ob Reader couldn't read ${file}. It stopped saving, and keeps your clicks until the file can be read.`,
	vocabularyNotSaved: (file: string) =>
		`Ob Reader couldn't save ${file}. Your words are kept, and the next click tries again.`,
	closeExcelToRead: (file: string) =>
		`Close ${file} in Excel: Ob Reader can't read your words while Excel has the file open. Your clicks are kept.`,

	// Step 13: keep your words safe (spec §9.4, §9.5)
	closeExcel: (file: string) => `Close ${file} in Excel to save your words`,
	savedAfterExcel: (file: string) => `Excel let go of ${file}: your words are saved.`,
	vocabularyFixed: (file: string) => `${file} can be read again: Ob Reader saves your words again.`,
	readAgain: (file: string, count: number) =>
		`${file} changed outside Obsidian, so Ob Reader read it again (${count === 1 ? "1 word" : `${count} words`} changed).`,
	handEditWon: (file: string, words: string[]) => {
		const shown = words
			.slice(0, 5)
			.map((word) => `"${word}"`)
			.join(", ");
		const more = words.length > 5 ? ` and ${words.length - 5} more` : "";
		const them = words.length === 1 ? "it" : "them";
		return `You also changed ${shown}${more} by hand in ${file}. The hand edit wins, so your click on ${them} wasn't saved.`;
	},
	waitingClicksBack: (count: number) =>
		`Ob Reader saved ${count === 1 ? "1 word" : `${count} words`} you clicked while the file couldn't be saved.`,
	// The safety stop (spec §9.4)
	dropTitle: "A lot of words are missing",
	dropText: (file: string, fileWords: number, goodWords: number) =>
		`${file} now has ${fileWords} words, but it had ${goodWords} when Ob Reader last saved it. The file may be cut short or misread, or you deleted many rows by hand. Ob Reader has stopped saving until you choose.`,
	dropKeepMine: (words: number) => `Keep Ob Reader's ${words} words`,
	dropUseFile: (words: number) => `Use the file as it is (${words} words)`,
	dropLater: "Stop saving for now",
	// Stage 11 step 3a: "place" is where the file is in the vault ("_Ob Reader/Vocabularies/English Vocabulary.csv").
	stoppedSaving: (file: string, place: string) =>
		`Ob Reader stopped saving ${file}, because a lot of words are missing from it. Your clicks are kept. To put a backup back: close Obsidian, copy a file from _Ob Reader/Backups over ${place}, then start Obsidian again.`,
	// Stage 11 step 3a: the file is in its old folder and in the new one, so nothing was moved.
	vocabularyInTwoPlaces: (file: string, oldFolder: string, newFolder: string) =>
		`There are two copies of ${file}: one in ${oldFolder} and one in ${newFolder}. Ob Reader uses the one in ${newFolder} and didn't touch the other. When you're sure you don't need the one in ${oldFolder}, delete it.`,

	// Step 14: the Reading log (spec §11)
	readingLogCloseExcel: "Close Reading log.csv in Excel to save your reading time",
	readingLogSavedAfterExcel: "Excel let go of Reading log.csv: your reading time is saved.",
	readingLogFixed: "Reading log.csv can be read again: Ob Reader writes your reading time to it again.",
	readingLogNotSaved: "Ob Reader couldn't save Reading log.csv. Your reading time is kept, and it tries again later.",
	readingLogProblem: (problem: LogProblem) => {
		const file = "Reading log.csv";
		const what =
			problem.kind === "not-utf8"
				? `${file} isn't saved as UTF-8. In Excel, use File → Save As → "CSV UTF-8 (Comma delimited)".`
				: problem.kind === "open-quote"
					? `${file} has a quote mark (") that's never closed.`
					: `${file} has no "${problem.column}" column.`;
		return `${what} Ob Reader stopped writing to it, and keeps your reading time until you fix the file or put a backup back.`;
	},

	// Stage 11.5, step 2: Word changes (spec §3)
	wordChangesCloseExcel: "Close Word changes.csv in Excel to save your Status changes",
	wordChangesSavedAfterExcel: "Excel let go of Word changes.csv: your Status changes are saved.",
	wordChangesFixed: "Word changes.csv can be read again: Ob Reader writes your Status changes to it again.",
	wordChangesNotSaved: "Ob Reader couldn't save Word changes.csv. Your Status changes are kept, and it tries again later.",
	wordChangesProblem: (problem: ChangesProblem) => {
		const file = "Word changes.csv";
		const what =
			problem.kind === "not-utf8"
				? `${file} isn't saved as UTF-8. In Excel, use File → Save As → "CSV UTF-8 (Comma delimited)".`
				: problem.kind === "open-quote"
					? `${file} has a quote mark (") that's never closed.`
					: problem.kind === "not-a-count"
						? `In ${file}, the Count on line ${problem.line} ("${problem.cell}") isn't a whole number.`
						: `${file} has no "${problem.column}" column.`;
		return `${what} Ob Reader stopped writing to it, and keeps your Status changes until you fix the file or put a backup back.`;
	},

	// Stage 2a, step 1: Plain view (spec §2)
	plainTabNoFile: "Plain view",
	bookOpenFailed: (problem: BookProblem) => {
		const reason =
			problem.kind === "empty"
				? "the file is empty."
				: problem.kind === "broken"
					? `the file is broken, or it isn't really a .${problem.extension} file.`
					: problem.kind === "time-limit"
						? `a part of it still hadn't loaded after ${problem.seconds} seconds.`
						: problem.kind === "no-pictures"
							? "the comic has no pictures in it."
							: problem.message;
		return `Ob Reader couldn't open this book: ${reason}`;
	},

	// Stage 2a, step 2: moving through a book (spec §4, §13). ← and → use previousPage / nextPage.
	// The Progress line: "Chapter III. A Caucus-Race · 31%", or "31%" before the first chapter.
	progressLine: (chapter: string | null, percent: number) => (chapter ? `${chapter} · ${percent}%` : `${percent}%`),
	progressBarHelp: "Click or drag to go to another place in the book",
	bookMoveFailed: (problem: BookProblem) =>
		problem.kind === "time-limit"
			? `Ob Reader couldn't go there: a part of the book still hadn't loaded after ${problem.seconds} seconds.`
			: `Ob Reader couldn't go there: ${problem.kind === "other" ? problem.message : problem.kind}`,
	// Stage 4.8 (spec §2.2): an `#obr=` link whose words aren't there any more.
	exactPlaceNear: "Couldn't find the exact words; opened near them.",
	exactPlaceNotFound: "Couldn't find the exact words.",
	// Stage 11.5 step 6 (the human's change): one Plain view group, with Books and Comics as its two parts.
	settingsPlainView: "Plain view",
	settingsBooks: "Books",
	settingsBooksHelp: "How every book looks in Plain view (EPUB and .txt files). The same as the Aa panel in a book's tab.",
	settingsMove: "Move",
	settingsMoveHelp:
		"Turn pages, or scroll down through each part of the book. At the end of a part, one more roll of the wheel goes on to the next part.",
	moveTurnPages: "Turn pages",
	moveScroll: "Scroll",

	// Stage 2a, step 3: Files.json, the File records and Bookmarks (spec §11.5).
	filesRestored: (backupDay: string, brokenName: string) =>
		`Files.json was broken. Ob Reader kept it as "${brokenName}" and loaded the backup from ${backupDay}. Bookmarks saved after that day are lost.`,
	filesRestoredNoBackup: (brokenName: string) =>
		`Files.json was broken. Ob Reader kept it as "${brokenName}" and started with no File records, because there was no backup.`,
	filesRepaired: (brokenName: string) =>
		`Files.json was broken. Ob Reader kept it as "${brokenName}" and wrote its File records into Files.json again.`,
	filesNotSaved:
		"Ob Reader couldn't save Files.json (your Bookmarks). They're kept, and it tries again in a moment. The console (Ctrl+Shift+I) says why.",
	filesUnreadable:
		"Ob Reader couldn't read Files.json (your Bookmarks), so books and Texts open at their start. It doesn't write the file until it can read it.",
	filesSavedAgain: "Files.json is saved again.",

	// Stage 2a, step 4: each book's language (spec §9). The language names themselves come from
	// the browser (languages.ts), not from this list.
	languageBoxTitle: "What language is this book?",
	languageLabel: "Language:",
	languageHelp: "Type a name in your Obsidian language, its own name, or its 2-letter code (e.g. 德语, Deutsch, de).",
	languageOpenBook: "Open book",
	languageCancel: "Cancel",
	languageSave: "Save",
	languageNotFound: (typed: string) => `⚠ "${typed}" isn't a language Ob Reader knows.`,
	languageFixIt: "Fix it",
	languageUseAnyway: (typed: string) => `Use "${typed}" anyway`,
	chooseLanguageLine: "Choose this book's language to open it.",
	chooseLanguageButton: "Choose language",
	changeLanguage: "Change language…",

	// Stage 2a, step 5: the ☰ and Aa panels (spec §5, §6, §13). The icons' tooltips first.
	contentsPanel: "Contents",
	lookPanel: "Font size, line spacing, pages and highlights",
	noContents: "This book has no contents list.",
	// Stage 5 step 5a: the arrows on ☰'s lines, and the button above them.
	contentsFold: "Fold",
	contentsUnfold: "Unfold",
	contentsFoldAll: "Fold all",
	contentsUnfoldAll: "Unfold all",
	// Stage 3.5 (spec §11): the hover text of ✓ on a Chapter in the Reader's ☰.
	contentsDone: "Read, with 0 New Words",
	lookMove: "Move:",
	lookFontSize: "Font size:",
	lookLineSpacing: "Line spacing:",
	lookPages: "Pages:",
	fontSmaller: "A−",
	fontSmallerHelp: "Smaller text",
	fontBigger: "A+",
	fontBiggerHelp: "Bigger text",
	spacingLess: "−",
	spacingLessHelp: "Less room between lines",
	spacingMore: "+",
	spacingMoreHelp: "More room between lines",
	pagesOne: "One page",
	pagesTwo: "Two pages",
	percent: (value: number) => `${value}%`,
	lineSpacing: (value: number) => value.toFixed(1),
	settingsFontSize: "Font size",
	settingsFontSizeHelp: "A percentage of the book's own size.",
	settingsLineSpacing: "Line spacing",
	settingsLineSpacingHelp: "The room between lines: 1.0 is tight, 2.4 is very open.",
	settingsPages: "Pages",
	settingsPagesHelp: "Two pages side by side when the tab is wider than tall. Only when turning pages.",
	// Stage 4.9 (spec §10, §11): the switch "Show highlights", in the Aa panel and in Settings.
	lookHighlights: "Show highlights:",
	choiceOn: "On",
	choiceOff: "Off",
	settingsHighlights: "Show highlights",
	settingsHighlightsHelp: "Paint the words of your Excerpt notes in books and in PDFs on the Shelf.",

	// Stage 2a, step 6: a .txt in Plain view (spec §5, §7.1). Also in the Reader for a .txt.
	txtNotUtf8: "This file isn't saved as UTF-8. Open it in Notepad → Save as → Encoding: UTF-8.",
	// A part of a .txt with no headings, in ☰ and on the Progress line: "Part 1: Alice was beginning…".
	txtPart: (number: number, firstWords: string) => `Part ${number}: ${firstWords}`,

	// Stage 3, step 2: a book in the Reader (spec §2, §3, §7).
	openingBook: "Opening the book…",
	// A Part of a long Chapter (spec §3.3): "THE LURE OF THE WYRM (part 2)".
	chapterPart: (chapterName: string, number: number) => `${chapterName} (part ${number})`,
	// A Part of a book with no Contents (spec §3.4, §3.5): "Part 2".
	bookPart: (number: number) => `Part ${number}`,
	// A Part's line in the Reader's ☰, pushed in under its Chapter (spec §7): "part 2".
	contentsPart: (number: number) => `part ${number}`,

	// Stage 3, step 5: "Sync reading progress" (spec §10). The icon's tooltip, the command, the box,
	// the message after it.
	syncHelp: "Sync reading progress: Plain view opens at this chapter",
	syncCommand: "Sync reading progress",
	syncBoxTitle: "Sync reading progress",
	syncTarget: (name: string, percent: number) => `Plain view will open at "${name}" (${percent}%).`,
	syncReplaces: (percent: number) => `Its place now (${percent}%) will be replaced.`,
	syncNoPlaceYet: "Plain view has no place yet.",
	syncButton: "Sync",
	syncDone: (name: string) => `Plain view now opens at ${name}.`,
	// Stage 4 (spec §11.2): the same Sync in a comic, with a page for a chapter.
	syncComicHelp: "Sync reading progress: Plain view opens at this page",
	syncComicTarget: (page: number, percent: number) => `Plain view will open at Page ${page} (${percent}%).`,
	syncComicDone: (page: number) => `Plain view now opens at Page ${page}.`,

	// Stage 2a, step 8: 🎓 and ✕ between Plain view and the Reader (spec §10). 🎓 uses openInReader.
	backToPlainView: "Back to Plain view",
	// Stage 11 step 2 (spec §4.1): "language" is the book's language by its own name ("中文", "Deutsch").
	readerNotSupported: (language: string) => `The Reader doesn't support ${language} yet. You can keep reading this book in Plain view.`,
	readerLanguageTip: (language: string) =>
		`Tip: if Ob Reader got this book's language (${language}) wrong, right-click the file in the file list and choose "Change language…".`,
	ok: "OK",
	// Stage 2b (spec §14): the same boxes for a note.
	noteLanguageBoxTitle: "What language is this note?",
	languageOpenInReader: "Open in the Reader",
	noteReaderNotSupported: (language: string) => `The Reader doesn't support ${language} yet. Your note stays as it is.`,
	noteReaderLanguageTip: (language: string) =>
		`Tip: if this note's language (${language}) is wrong, right-click the note in the file list and choose "Change language…".`,

	// Stage 2a, step 9: comics in Plain view (spec §8.2, §8.4). ← and → use previousPage / nextPage.
	// The Progress line: "Page 7 of 30", or "Pages 6–7 of 30" when two show. The numbers start at 1.
	comicProgress: (shown: ShownPages, total: number) =>
		shown.first === shown.last
			? `Page ${shown.first + 1} of ${total}`
			: `Pages ${shown.first + 1}–${shown.last + 1} of ${total}`,
	comicBarHelp: "Click or drag to go to another page",

	// Stage 2a, step 10: a comic's Aa panel, Settings → Comics and "go to page" (spec §8.3, §8.5, §13).
	// Pages uses lookPages, pagesOne and pagesTwo, like books.
	comicLookPanel: "Pages, fit and direction",
	lookFit: "Fit:",
	fitPage: "Whole page",
	fitWidth: "Page width",
	lookThisComic: "This comic",
	lookDirection: "Direction:",
	directionLtr: "Left to right",
	directionRtl: "Right to left",
	settingsComics: "Comics",
	settingsComicsHelp:
		"How every comic (.cbz file) shows in Plain view. The same as the Aa panel in a comic's tab. Each comic's direction is in its own Aa panel.",
	settingsComicPagesHelp: "Two pages side by side when the tab is wider than tall. The cover always shows alone.",
	settingsFit: "Fit",
	settingsFitHelp:
		"Whole page shows each page whole. Page width fills the tab's width: the wheel moves down the page first, and one more roll at the bottom turns to the next page.",
	// "Page [ 7 ] of 30": the words around the box, and the hover hint on "Page 7 of 30".
	goToPageHelp: "Click to go to a page",
	pageBoxBefore: "Page",
	pageBoxAfter: (total: number) => `of ${total}`,
	pageBoxHelp: "Type a page number, then press Enter",

	// Stage 2b, step 1: the upgrade, once (spec §13).
	shelfUpgraded: (count: number) =>
		count === 1 ? "1 book you'd started is now on the Shelf." : `${count} books you'd started are now on the Shelf.`,

	// Stage 2b, step 2: the Shelf page and its cards (spec §2, §3, §4).
	openShelf: "Open the Shelf", // the ribbon icon's hint and the command
	// Stage 11.5 step 4 (spec §5): the Ob Reader page's parts (five since stage 5): the top bar's words and the
	// tab's title; the hover texts of the two icons on the right; the two new commands.
	pageParts: { shelf: "Shelf", stats: "Statistics", vocabulary: "Vocabulary", import: "Import", settings: "Settings" } satisfies Record<PagePart, string>,
	pagePartHints: { shelf: "Shelf", stats: "Statistics", vocabulary: "Vocabulary", import: "Import books", settings: "Settings" } satisfies Record<PagePart, string>,
	openStatistics: "Open statistics",
	// Stage 5 step 2 (spec §3–§5): the Vocabulary page and its command. The Status box's words are
	// "Status: Learning", "Status: All", "Status: Known" (statusNames), "Status: 2 Statuses".
	openVocabulary: "Open the Vocabulary page",
	vocabularySearch: "Search Words and Meanings…",
	vocabularyStatusBox: (ticked: string) => `Status: ${ticked}`,
	vocabularyStatuses: (count: number) => `${count} Statuses`,
	vocabularyNoneTicked: "none",
	vocabularyLearning: "Learning",
	vocabularyAllLearning: "All Learning",
	vocabularyAll: "All",
	vocabularyNumber: (count: number) => count.toLocaleString("en"),
	// "Sort: Date added", as on the Shelf (sortBy; ⇅'s hint: sortDirection).
	vocabularySortKeys: {
		unchanged: "Status changed",
		added: "Date added",
		"a-z": "Word",
	} satisfies Record<WordOrder, string>,
	showMeanings: "Show Meanings",
	hideMeanings: "Hide Meanings",
	showArticles: "Show articles", // the "der/die/das" button (step 3)
	hideArticles: "Hide articles",
	// "108 Words · 12 changed" (step 3): 12 rows have another Status than when the list was made.
	vocabularyCount: (count: number, changed: number) =>
		(count === 1 ? "1 Word" : `${count.toLocaleString("en")} Words`) + (changed > 0 ? ` · ${changed.toLocaleString("en")} changed` : ""),
	// Step 3: a row's Status buttons, short ("1" has the tooltip "Learning 1").
	vocabularyStatusButtons: { "learning-1": "1", "learning-2": "2", "learning-3": "3", known: "Known" } satisfies Record<RowStatus, string>,
	vocabularyNoStatus: "Choose at least one Status",
	vocabularyNoMatch: "No Words match",
	vocabularyClearSearch: "Clear search",
	vocabularyClearSearchAndBook: "Clear search and book", // step 5: when a book is chosen
	// Step 5 (spec §4.3): the Book and Chapter menus, and the grey line's words about the chosen book.
	vocabularyAllBooks: "All books",
	vocabularyAllChapters: "All chapters",
	vocabularyOtherTexts: "Other Texts", // in the Book menu, beside a Text that isn't on the Shelf
	// A comic: "12 of 68 pages read"; without its file (Not in this vault): "12 pages read".
	vocabularyPagesRead: (read: number, pages: number | null) =>
		pages === null ? `${read} ${read === 1 ? "page" : "pages"} read` : `${read} of ${pages} ${pages === 1 ? "page" : "pages"} read`,
	vocabularyOnlySaved: "the file isn't in this vault: only Words you saved from it",
	vocabularyEmpty: "No saved Words yet",
	vocabularyEmptyTip: "Words you save in the Reader show here.",
	// Release 1.15.0 step 2 (spec §10): the quick review on the Vocabulary page.
	reviewStart: "Start review",
	reviewNoWords: "The Learning Words in this list have no Meaning yet. Add one on the Word card, then review them.",
	reviewEnd: "End review",
	reviewShowAnswer: "Show answer",
	reviewNext: "Next",
	reviewCardMarks: { wrong: "Didn't know", half: "Not sure", right: "Knew" } satisfies Record<Mark, string>,
	reviewFinished: "Review finished",
	reviewScore: (points: number, questions: number) => `Score ${points} / ${questions}`, // "Score 18.5 / 23"
	reviewBack: "Back to the list",
	// Step 3 (spec §8, §10): the end page, why Start review is grey, and the kinds of question.
	reviewMoveUp: (count: number) => (count === 1 ? "Move up 1 Word" : `Move up ${count} Words`),
	reviewMovedUp: (count: number) => (count === 1 ? "1 Word moved up a level." : `${count} Words moved up a level.`),
	reviewNoLearning: "No Learning Words in this list",
	reviewNoKind: "Choose at least one kind of question in Settings → Vocabulary",
	reviewKinds: "Quick review: kinds of question",
	reviewKindsHelp: (chosen: number, all: number) => `${chosen} of ${all} chosen. A review mixes them.`,
	reviewKindNames: {
		"card-word-meaning": "Card: Word → Meaning",
		"card-meaning-word": "Card: Meaning → Word",
		"choice-gap-word": "Choice: Sentence with a gap",
		"choice-word-meaning": "Choice: Word → Meaning",
		"choice-meaning-word": "Choice: Meaning → Word",
		"choice-sound-word": "Choice: Sound → Word",
		"choice-sound-meaning": "Choice: Sound → Meaning",
	} as Record<string, string>, // by their ids (question-kinds.ts); a test checks that each kind has a name
	reviewNoVoiceFor: (languages: string[]) => `No voice for ${languages.join(", ")}: left out there.`,
	reviewNoVoiceAtAll: "This computer has no voice for your languages. The Read aloud settings say how to add one.",
	// Stage 11.5 step 5 (spec §7): the Statistics part's number row, all time. Each number's label,
	// its hover text, and how its value is written.
	statsLabels: {
		total: "Total time",
		today: "Today",
		activeDays: "Active days",
		streak: "Streak",
		sessions: "Sessions",
		read: "Read / on Shelf",
	} satisfies Record<StatsTile, string>,
	statsHints: {
		total: "Learning, Reading and Listening time in this period, from the Reading log",
		today: "Time in sessions that started today",
		activeDays: "Days in this period with at least one Reading log row",
		streak: "Days in a row with reading or listening, up to today (or up to yesterday if you haven't read yet today)",
		sessions: "Reading log rows in this period, and their average length",
		read: "Shelf books with at least one Reading log row in this period, of all Shelf books (grey cards too)",
	} satisfies Record<StatsTile, string>,
	// "3 h 27 min", "3 h", "12 min", "45 s", "0 min".
	statsTime: (time: TimeParts) => {
		if (time.kind === "seconds") return `${time.seconds} s`;
		if (time.kind === "minutes") return `${time.minutes} min`;
		return time.minutes === 0 ? `${time.hours} h` : `${time.hours} h ${time.minutes} min`;
	},
	statsDays: (days: number) => (days === 1 ? "1 day" : `${days} days`),
	statsEmpty: "Your reading time shows here once you read a book from your Shelf.",
	// Stage 11.5 step 8 (spec §9.1, §9.2): the period chips, the insights, the time ledger, By language
	// and the comparison.
	// The period picker (the human's changes in step 8): a drop-down, then ‹ [from] [to] ›.
	statsUnits: {
		week: "Week",
		month: "Month",
		year: "Year",
		all: "All time",
		custom: "Custom",
	} satisfies Record<PeriodUnit, string>,
	statsFromHint: "First day (pick any day to jump to its period)",
	statsToHint: "Last day",
	statsJumpDateHint: "Click to jump to a date",
	// A period's name: "22 Dec 2026", "14–20 Dec 2026", "29 Dec 2025 – 4 Jan 2026", "December 2026",
	// "2026", "All time". "from"/"to": "2026-12-14" (from is null for All).
	statsPeriodName: (unit: PeriodUnit, from: string | null, to: string) => {
		if (unit === "all" || from === null) return "All time";
		const [y1, m1, d1] = from.split("-").map(Number);
		const [y2, m2, d2] = to.split("-").map(Number);
		const short = (m: number | undefined) => MONTHS[(m ?? 1) - 1] ?? "";
		if (from === to) return `${d1} ${short(m1)} ${y1}`;
		if (unit === "month") return `${MONTH_NAMES[(m1 ?? 1) - 1] ?? ""} ${y1}`;
		if (unit === "year") return String(y1);
		if (y1 !== y2) return `${d1} ${short(m1)} ${y1} – ${d2} ${short(m2)} ${y2}`;
		if (m1 !== m2) return `${d1} ${short(m1)} – ${d2} ${short(m2)} ${y2}`;
		return `${d1}–${d2} ${short(m2)} ${y2}`;
	},
	statsEarlier: "Earlier",
	statsLater: "Later",
	statsInsights: { bestDay: "Best day", peakHours: "Peak hours", idleBooks: "Idle books" },
	statsInsightHints: {
		bestDay: "The day with the most time in this period",
		peakHours: "The hour of the day in which this period's sessions with the most time started",
		idleBooks: "Books in the Reading state not opened for 14 days or more",
	},
	// Release 1.14.1: the Streak pill's longest streak, and its hover line with the first and last day.
	statsBestStreak: (days: number) => `· best ${days}`,
	statsLongestStreak: (days: number, from: string, to: string) =>
		days === 1 ? `Longest: 1 day, ${from}` : `Longest: ${days} days, ${from} – ${to}`,
	statsSessionsAverage: (time: string) => `(avg ${time})`, // after the number of sessions
	// The "11 idle" button and its window: a book's days ("never": no Reading log row).
	statsIdlePill: (books: number) => `${books} idle`,
	statsIdleDays: (days: number | null) => (days === null ? "never" : `${days} days`),
	statsIdleNoRow: "no Reading log row",
	// Its sort says "Sort: Title" like the Shelf's (sortBy, sortKeys, sortDirection).
	statsIdleSortKeys: { idle: "Days idle", title: "Title" } satisfies Record<IdleSortKey, string>,
	statsKinds: { learning: "Learning", reading: "Reading", listening: "Listening", total: "Total" } satisfies Record<
		TimeKind | "total",
		string
	>,
	statsKindHints: {
		learning: "Learning time: in the Reader",
		reading: "Reading time: in Plain view",
		listening: "Listening time: a book's Audio playing",
		total: "Learning, Reading and Listening time together",
	} satisfies Record<TimeKind | "total", string>,
	statsByLanguage: "By language",
	statsNoLanguage: "No language",
	statsWordsHint: "Counted words. ≈ = estimated: scanned PDF pages without Page text, comic pages no engine has read",
	// A Words read cell: "12,400 (≈ 3,100)", "≈ 3,100" when everything was guessed, "—" when nothing counted.
	statsWords: (counted: string | null, estimated: string | null) => {
		if (counted !== null && estimated !== null) return `${counted} (≈ ${estimated})`;
		if (estimated !== null) return `≈ ${estimated}`;
		return counted ?? "—";
	},
	statsPeriodEmpty: "No reading in this period.",
	statsComparison: "Compared with before",
	statsCompareHint: "Up to the same day: last week up to the same weekday, last month up to the same date",
	// Step 9, no tables (the human's wish): the bars' drop-downs, By language and the comparison as long bars.
	statsBarShows: { time: "Time", words: "Words read", pages: "Pages read" } satisfies Record<BarShow, string>,
	statsBarShowsShort: { time: "Time", words: "Words", pages: "Pages" } satisfies Record<BarShow, string>,
	// The bars' heading: "Time by weekday", "Time per day", "Words read per month".
	statsBarHeading: (show: BarShow, step: BarStep, week: boolean) => {
		const what = { time: "Time", words: "Words read", pages: "Pages read" }[show];
		return week ? `${what} by weekday` : `${what} per ${step}`;
	},
	statsAllLanguages: "All languages",
	statsSoloKindHint: "Click to show only this kind (click again to show all)",
	statsCounted: "Counted",
	statsEstimated: "≈ Estimated",
	statsNothing: "Nothing",
	// By language's line after its bar: "3 h 25 min · 95,507 words · 689 pages" (no words or pages: left out).
	statsLanguageLine: (time: string, words: string | null, pages: number | null) =>
		[time, words === null ? null : `${words} words`, pages === null ? null : pages === 1 ? "1 page" : `${pages.toLocaleString("en-US")} pages`].filter((part) => part !== null).join(" · "),
	statsCompareNames: { week: ["This week", "Last week"], month: ["This month", "Last month"] },
	statsToSameDay: "To same day",
	statsVs: (now: string, before: string) => `${now} vs ${before}`,
	statsShelfPill: (reading: number, finished: number) => `${reading} reading · ${finished} finished`,
	// Stage 11.5 step 9 & step 12: the time bars and the dual heatmaps.
	// One line of a hover text: "Learning: 30 min".
	statsTipLine: (label: string, value: string) => `${label}: ${value}`,
	// An axis day under the bars: "15 Dec".
	statsShortDay: (day: string) => {
		const [, month, date] = day.split("-").map(Number);
		return `${date ?? ""} ${MONTHS[(month ?? 1) - 1] ?? ""}`;
	},
	// An axis month under monthly bars: "Jan", or "Jan '26" across years.
	statsShortMonth: (day: string, withYear: boolean) => {
		const [year, month] = day.split("-").map(Number);
		const name = MONTHS[(month ?? 1) - 1] ?? "";
		return withYear ? `${name} '${String(year ?? "").slice(-2)}` : name;
	},
	statsMonthShort: (day: string) => {
		const [year, month] = day.split("-").map(Number);
		return `${MONTHS[(month ?? 1) - 1] ?? ""} ${year ?? ""}`;
	},
	statsHeatUnits: { month: "Month", year: "Year" },
	statsHeatmapHint: "Each square is a day; darker = more. Synced to your chosen period and metric (Time, Words or Pages). Click any day to see what you read.",
	// The weekdays, Monday first.
	statsWeekdays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
	statsWeekdayNarrow: ["M", "T", "W", "T", "F", "S", "S"],
	statsHeatSummary: (show: BarShow, value: string, activeDays: number) =>
		show === "time"
			? `${activeDays} active ${activeDays === 1 ? "day" : "days"}`
			: show === "words"
				? `${value} words`
				: `${value} pages`,
	statsOutlineNote: (kind: "week" | "custom"): string => (kind === "week" ? "Mon–Sun outlined" : "Range outlined"),
	statsClickDayHint: "Click any day to see books read",
	statsMoreCount: (count: number) => `+${count} more`,
	statsPagesShort: (pages: number) => `${pages.toLocaleString("en-US")} p`,
	statsWordsShort: (words: string) => `${words} w`,
	statsMoreLanguages: (count: number) => `+ ${count} other ${count === 1 ? "language" : "languages"}`,
	statsLanguagesCount: (count: number) => `${count} ${count === 1 ? "language" : "languages"} in period`,
	statsShowAll: "Show all ▸",
	statsBooksTitle: "Books",
	statsBooksRead: (count: number) => `${count} read`,
	statsMoreBooks: (count: number) => `+ ${count} other ${count === 1 ? "book" : "books"}`,
	statsBooksCount: (count: number) => `${count} ${count === 1 ? "book" : "books"} in period`,
	statsWordsTitle: "Vocabulary & Words",
	statsWordsLearning: "Learning",
	statsWordsSaved: "Saved in period",
	statsWordsBecameKnown: "Became Known",
	statsWordsMovedUp: (count: number) => `Moved up a level: ${count}`,
	statsWordsReadLine: (words: string) => `Words read in period: ${words}`,
	statsWordsCountedSince: (day: string) => `Status changes counted since ${day}`,
	statsWordsEmpty: "No Vocabulary words yet.",
	statsLess: "Less",
	statsMore: "More",
	statsDayEmpty: "Nothing to show for this day.",
	statsCloseDay: "Close",
	// Stage 11.5 step 6 (spec §8): the Settings part's folded cards. Each card's grey one-line summary
	// is made of these (settings-summary.ts), with the settings' own names (Turn pages, 100%, Whole
	// page, Gemini (Google) …) between " · ".
	summaryInterface: (language: string) => `Interface language: ${language}`,
	summaryPageSize: { short: "Short pages", long: "Long pages", none: "No pages" } satisfies Record<PageSize, string>,
	summaryMessageTime: (seconds: number) => `Messages ${seconds} s`,
	summaryExamLabels: (on: boolean): string => (on ? "Exam labels on" : "Exam labels off"),
	summaryPlainView: (books: string, comics: string) => `Books: ${books}; Comics: ${comics}`,
	summaryHighlightsOff: "Highlights off",
	summaryNotSetUp: "Not set up",
	summaryAnkiExport: (language: string) => `Anki export: ${language}`,
	summaryVoice: (language: string, voice: string | null) => `${language}: ${voice ?? "no voice"}`,
	summaryDictionaries: (downloaded: number, total: number) => `${downloaded} of ${total} downloaded`,
	summaryDictionaryDownloading: "Downloading…",
	shelfEmpty: "Your Shelf is empty",
	shelfEmptyTip: (types: readonly string[]) => `Tip: Import adds ${inWords(types, "and")} books from your vault or your computer.`,
	importBooks: "Import books",
	shelfCount: (count: number) => (count === 1 ? "1 book" : `${count} books`),
	// The type label in a cover's top-left corner.
	bookType: (extension: string) => (extension === "txt" ? "TXT" : extension.toUpperCase()),
	// Reading time (spec §4.1): "< 1 min", "45 min", "3 h", "3 h 20 min".
	readingTime: (minutes: number) => {
		const whole = Math.floor(minutes);
		if (whole < 1) return "< 1 min";
		const hours = Math.floor(whole / 60);
		const rest = whole % 60;
		if (hours === 0) return `${rest} min`;
		return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
	},
	// The Last read day (spec §4.1): "Today", "Yesterday", "3 days ago", "4 Dec", "4 Dec 2025".
	lastRead: (ago: DayAgo) => {
		if (ago.kind === "today") return "Today";
		if (ago.kind === "yesterday") return "Yesterday";
		if (ago.kind === "days") return `${ago.days} days ago`;
		const day = `${ago.day} ${MONTHS[ago.month] ?? ""}`;
		return ago.year === null ? day : `${day} ${ago.year}`;
	},
	// A day with its year, "4 Dec 2026" (the Date added on hover). "day": "2026-12-04".
	fullDay: (day: string) => {
		const [year, month, date] = day.split("-").map(Number);
		return `${date ?? ""} ${MONTHS[(month ?? 1) - 1] ?? ""} ${year ?? ""}`;
	},
	readingStates: {
		"not-started": "Not started",
		reading: "Reading",
		finished: "Finished",
		abandoned: "Abandoned",
	} satisfies Record<ReadingState, string>,
	// Hover on a card: "Pride and Prejudice.epub · Added 4 Dec 2026 · Reading".
	cardHover: (fileName: string, added: string | null, state: string) =>
		[fileName, added === null ? null : `Added ${added}`, state].filter((part) => part !== null).join(" · "),
	joined: (parts: string[]) => parts.join(" · "),

	// Stage 2b, step 4: the Shelf's top row, search, filters and sorting (spec §3, §6).
	shelfSearch: "Search title or folder…",
	filterNames: { language: "Language", state: "Reading state", place: "Place" } satisfies Record<FilterId, string>,
	// Stage 4.6 (spec §7): the Place filter's choices.
	places: { here: "In this vault", away: "Not in this vault" } satisfies Record<Place, string>,
	filterAll: (filterName: string) => `${filterName}: All`, // a drop-down's first choice
	languageNotSet: "Not set",
	sortKeys: { title: "Title", progress: "Reading progress", lastRead: "Last read", added: "Date added" } satisfies Record<
		SortKey,
		string
	>,
	// Stage 3 (spec §11.1): with "Show LWT progress" on, two sorts follow the Reader's numbers.
	sortKeysLwt: { progress: "Reader progress", lastRead: "Last studied" } as Partial<Record<SortKey, string>>,
	sortBy: (sortName: string) => `Sort: ${sortName}`,
	// ⇅'s hint: which way the books go now. "lwt": "Show Reader progress" is on (release 1.14.1).
	sortDirection: (key: SortKey, descending: boolean, lwt: boolean): string => {
		if (key === "title") return descending ? "Z → A" : "A → Z";
		if (key === "progress" && lwt) return descending ? "Most studied first" : "Least studied first";
		if (key === "progress") return descending ? "Most read first" : "Least read first";
		return descending ? "Newest first" : "Oldest first";
	},
	// Stage 3 (spec §11.1): the button after Sort, and a card with nothing for the Reader.
	showLwtProgress: "Show Reader progress", // the interface says "Reader", never "LWT" (spec §11.1)
	showLwtProgressHint: (on: boolean): string =>
		on ? "Cards show the Reader's numbers. Click to show Plain view's." : "Cards show Plain view's numbers. Click to show the Reader's.",
	// Stage 3.5 (spec §10): the card size buttons on the Shelf's top row, and their hover texts.
	cardSizes: { s: "S", m: "M", l: "L" },
	cardSizeHints: { s: "Card size: Small", m: "Card size: Medium", l: "Card size: Large" },
	noData: "No data",
	shelfCountOf: (shown: number, all: number) => `${shown} of ${all} ${all === 1 ? "book" : "books"}`,
	shelfNoMatch: "No books match",
	// Stage 4.6, step 3: the button after the filters, every filter back to All. Stage 4.8 step 6: and
	// the search box emptied, so it's "Reset".
	resetFilters: "Reset",
	clearSearchAndFilters: "Clear search and filters",
	// Stage 4.8 step 6: the card's tag chips ("+2": the tags not shown; a click searches for the tag).
	moreTags: (count: number) => `+${count}`,
	tagChipHint: (tag: string) => `Search for #${tag}`,
	// Stage 4.8 step 6 (the human's change): Groups, like WeChat Read's folders. A Group card, the
	// group opened ("← Writing"), its menu, and the Move to group box.
	backToShelf: "Back to the Shelf",
	renameGroup: "Rename group…",
	ungroup: "Ungroup",
	ungrouped: (name: string) => `Group “${name}” ungrouped. Its books are still on the Shelf.`,
	renameGroupTitle: "Rename group",
	moveToGroup: "Move to group…",
	groupPlaceholder: "Type a new group name, or pick one…",
	newGroup: (name: string) => `New group “${name}”`,
	leaveGroup: "Take out of its group",

	// Stage 2b, step 5: the Import box and copying books in (spec §7). Its title is importBooks.
	importSearch: "Search file name or folder…",
	importNoFiles: (types: readonly string[]) => `There are no ${inWords(types, "or")} files in this vault yet.`,
	importNoMatch: "No book files match",
	onTheShelf: "On the Shelf",
	tickAll: "Tick all", // release 1.15.0: where nothing is ever filtered out
	untickAll: "Untick all",
	tickAllShown: "Tick all shown",
	untickAllShown: "Untick all shown", // release 1.14.1: when all shown are ticked
	fromYourComputer: "From your computer…",
	importCount: (count: number) => (count === 1 ? "Import 1 book" : `Import ${count} books`),
	booksAdded: (count: number) => (count === 1 ? "1 book added to the Shelf" : `${count} books added to the Shelf`),
	booksCopied: (count: number) => (count === 1 ? "1 book copied to the Shelf" : `${count} books copied to the Shelf`),
	alreadyOnShelf: (fileName: string) => `Already on the Shelf: ${fileName}`,
	notABookFile: (types: readonly string[], fileName: string) => `Only ${inWords(types, "and")} files can be added: ${fileName}`,
	copyingBigFile: (fileName: string, size: string) => `Copying a big file (${size}), this may take a moment: ${fileName}`,
	couldntCopy: (fileName: string, reason: string) => `Ob Reader couldn't copy ${fileName}: ${reason}`,
	copiedLog: (fileName: string, size: string, seconds: number) =>
		`Ob Reader: copied ${fileName} (${size}) in ${seconds.toFixed(1)} s`,
	// The line in the first-open language box of a book not on the Shelf (spec §7.6).
	addToShelfLine: "Add to the Shelf",

	// Stage 2b, step 6: the card's menu (spec §8) and removing a book (spec §9).
	openInNewTab: "Open in new tab",
	openInTheReader: "Open in the Reader", // the card's menu (EPUB and .txt; comics since stage 4)
	openInPlainView: "Open in Plain view", // the card's menu, next to it (stage 3, spec §11.2: ✓ on the view used last)
	readingStateLabel: "READING STATE", // the menu's grey label
	removeFromShelf: "Remove from Shelf", // the menu's red line
	removeBoxTitle: "Remove from the Shelf",
	removeQuestion: (title: string) => `Remove "${title}" from the Shelf?`,
	removeKept: "Your Bookmarks and Reading time are kept.",
	// Only for a Finished or Abandoned book: "Its Finished mark (20 Dec 2026) will be removed too."
	removeStateMark: (state: string, day: string) => `Its ${state} mark (${day}) will be removed too.`,
	// Only for a book copied into _Ob Reader/Books/.
	removeTrash: (fileName: string) => `Also move ${fileName} to the trash`,
	removeButton: "Remove",
	removed: (title: string) => `${title} removed from the Shelf`,
	// Stage 4.6 (spec §8): the Remove box of a grey card, in place of the "kept" line (no trash line).
	removeAwayKept: "Its file isn't in this vault: its Bookmarks are kept 30 days, then deleted. Its Reading time is kept.",
	couldntTrash: (fileName: string, reason: string) => `Ob Reader couldn't move ${fileName} to the trash: ${reason}`,

	// Stage 4.6 (spec §3): books Not in this vault (a grey card, its box).
	notInThisVault: "Not in this vault", // the grey card's dark strip
	awayGone: "Not in this vault.", // the box's first line; the box's title is the card's title
	awayWas: (path: string) => `Was: ${path}`,
	awayHint: "Put the file back anywhere in the vault, or Import it, and this card comes back by itself.",

	// Stage 4.6, step 2 (spec §4, §5): coming back by itself, and "Find the file…".
	backOnShelf: (title: string) => `${title} is back on the Shelf`,
	findTheFile: "Find the file…", // the grey card's menu and its box
	findTheFileTitle: (title: string) => `Find the file of ${title}`,
	findTheFileNone: (type: string) => `No ${type} files in this vault to choose from.`,
	findSizeQuestion: "This file isn't the same size as before. Use it anyway?",
	useIt: "Use it",
	findCancel: "Cancel",

	// Stage 4.6, step 3 (spec §6): the Where-is-it note of a book Not in this vault.
	whereIsIt: "Where is it?…", // the grey card's menu and its box
	whereIsItQuestion: "Where did you put this file?",
	whereIsItExample: "For example: SSD, Comics 2026",
	whereIsItCancel: "Cancel",
	whereIsItSave: "Save",
	awayNote: (note: string) => `Where is it? ${note}`, // in the box, and on hover over the grey card

	// Stage 2b, step 7: Reading states (spec §10.3). At the very end of a Shelf book in Plain view.
	markAsFinished: "✓ Mark as finished",
	// After the Progress line's words: "Chapter XII · 100% · ✓ Finished 4 Dec 2026". "day": fullDay.
	finishedOn: (day: string) => `✓ Finished ${day}`,

	// Stage 4, step 2: Comics in the Reader (spec §4, §5). Settings, the Test button and the test command.
	settingsComicReader: "Comics in the Reader",
	// The help text changes with the Engine (spec §4, step 2.5).
	settingsComicReaderHelp: (engine: EngineId): string[] => [
		"Ob Reader reads the text of a comic page (speech bubbles, thought bubbles and captions) with an AI model, so you can read it in the Reader.",
		"Also used for Page text in scanned PDFs.", // stage 4.7 (spec §7.2)
		...{
			gemini: [
				"With Gemini, the page's picture is sent to Google, and nothing else. A page costs about a fifth of a US cent; a 25-page comic about $0.05. On Google's paid tier, your pages are not used to improve Google's products.",
				"Google ties a Gemini API key to a service account: in Google Cloud, Credentials → Create credentials → API key → Gemini API.",
			],
			ollama: [
				"With Ollama, a small AI model on this computer reads the page: nothing leaves your computer and nothing is paid. A page takes about 13 seconds (the first one longer, while the model loads), and the graphics card is busy meanwhile.",
				"You need Ollama (ollama.com), the model (in a terminal: ollama pull qwen3-vl:4b-instruct, about 3.3 GB) and a graphics card with about 6 GB of memory. qwen3.5:4b works too; never use qwen3-vl:4b (it thinks for minutes on every page).",
				"In Ollama's settings, set Context length to 8k or more: the default 4k is too small for a page.",
			],
			// Stage 4.1 (spec §5): the human's words about other services.
			other: [
				"With another OpenAI-style service, the page's picture is sent to the address you type, and nothing else. The price is the service's own: see its price list. The service and model must read pictures; the Test button tries them.",
				"Ob Reader is tuned and tested for Gemini 3.5 Flash-Lite. Other services and models may work, but their results haven't been checked: read a few pages and compare them with the picture. Some models change words into other real words (in a test, DeepSeek read SONS as SONGS).",
			],
		}[engine],
		"Each page is read once and saved in _Ob Reader/Comic text/, one file per comic. To delete a comic's saved text, delete its file there; to read one page again, use \"Read this page again\" under its text in the Reader. To read every page ahead (for example before going offline), open the comic in the Reader and click \"Read all pages\" on a page that hasn't been read, or run the command \"Read all pages of this comic\".",
	],
	settingsComicEngine: "Engine",
	settingsComicEngineHelp: "Who reads the pages. Picking one fills in its address and model (for another service, you type them, and pick its key again).",
	comicEngineNames: {
		gemini: "Gemini (Google)",
		ollama: "Ollama (this computer)",
		other: "Other OpenAI-style service",
	} as Record<EngineId, string>,
	// Stage 4.1, step 2: the Other engine's two lines (stage 4.1 spec §5).
	settingsComicBoxOrder: "Box order",
	settingsComicBoxOrderHelp: "How the model writes a Bubble's box. If the outline on the picture is in the wrong place, try the other one.",
	comicBoxOrderNames: {
		"y-x": "[ymin, xmin, ymax, xmax] (Gemini's)",
		"x-y": "[xmin, ymin, xmax, ymax] (Qwen's)",
	} as Record<BoxOrder, string>,
	settingsComicAnswerShape: "Answer shape",
	settingsComicAnswerShapeHelp:
		"JSON schema works with most services. If the service refuses the request, try JSON object (DeepSeek, for example, has no JSON schema).",
	comicAnswerShapeNames: { schema: "JSON schema", object: "JSON object" } as Record<AnswerShape, string>,
	// Stage 4.1, step 1: When a page is read (stage 4.1 spec §2).
	settingsComicReadWhen: "When a page is read",
	settingsComicReadWhenHelp:
		"Only when I click: nothing is sent until you click Read this page. The other two read ahead, so pages are ready when you turn to them, but they are sent (and, with a paid service, paid for) even if you stop reading. The whole comic: with Gemini about $0.05 for 25 pages; with Ollama about 5–6 minutes, the graphics card busy.",
	comicReadWhenNames: {
		click: "Only when I click",
		next: "This page and the next",
		whole: "The whole comic when I open it",
	} as Record<ReadWhen, string>,
	settingsComicAddressHelp: "The service's OpenAI-style address.",
	settingsComicModelHelp: "The model that reads the pages.",
	settingsComicKeyHelp:
		"Needed for Gemini, not for Ollama; for another service, only if it asks for one. Click the box, type a name of your own (for example gemini), then paste your API key. The key is kept on this computer, not in your vault.",
	settingsComicTestHelp: "Reads a small picture with two speech bubbles, so you know it works before you read.",
	comicReading: "Reading the text…",
	comicTestWorks: (texts: string[]) =>
		`✓ It works: read ${texts.length} ${texts.length === 1 ? "Bubble" : "Bubbles"}${texts.length === 0 ? "" : `: ${texts.map((text) => `“${text}”`).join(" · ")}`}`,
	comicProblem: (problem: ComicProblem): string => {
		switch (problem.kind) {
			case "local-not-running":
				return `Ollama isn't running (nothing answers at ${problem.host}). Start Ollama from the Start menu (the llama icon shows by the clock), then try again.`;
			case "context-too-small":
				return "Ollama's context length is too small for a comic page. In Ollama's settings, set Context length to 8k or more, then try again.";
			case "model-missing":
				return `Ollama doesn't have the model “${problem.model}”. Download it in a terminal: ollama pull ${problem.model}`;
			case "not-set-up":
				return "Comics in the Reader isn't set up: pick an engine and, for Gemini, your API key (for another service, its address and model) in Settings → Ob Reader → Comics in the Reader.";
			case "no-connection":
				return `Couldn't reach ${problem.host}. Check your internet connection and the address in Settings → Comics in the Reader.`;
			case "too-slow":
				return "The AI service didn't answer within 60 seconds. Try again later.";
			case "wrong-key":
				return `The AI service didn't accept your API key (${problem.status}). Check the key in Settings → Comics in the Reader.`;
			case "no-balance":
				return "Your account at the AI service has no money left (402).";
			case "not-found":
				return `The address or the model name looks wrong (404${problem.detail === "" ? "" : `: ${problem.detail}`}).`;
			case "refused":
				return `The AI service refused the request (${problem.status}${problem.detail === "" ? "" : `: ${problem.detail}`}). Check the model name.`;
			case "too-many":
				return "Too many requests just now (429). Wait a moment, then try again.";
			case "server":
				return `The AI service's server has a problem (${problem.status}). Try again later.`;
			case "strange-reply":
				return "The AI's answer couldn't be read. Try again, or check the model name.";
		}
	},
	// Stage 4, step 3: a comic page in the Reader (spec §2, §5.3, §8).
	comicPageName: (page: number) => `Page ${page}`,
	// Stage 4, step 4 (spec §9): under the last page's Bubbles, small and grey (a book says endOfBook).
	endOfComic: "End of the comic.",
	comicNoText: "No text on this page.",
	comicReaderTip: "Tip: set up Comics in the Reader in Settings to read this page's text.",
	comicTryAgain: "Try again",
	// Stage 4.1 (spec §3): a page not read yet, with "Only when I click".
	comicNotRead: "This page hasn't been read yet.",
	comicReadThisPage: "Read this page",
	comicReadAllButton: "Read all pages",
	comicPictureHelp: "Click to zoom in or out",
	comicDragHelp: "Drag to change the width",
	comicPageNotSaved:
		"The page was read, but Ob Reader couldn't write its file in _Ob Reader/Comic text/. Is the file open in another program?",
	comicTextUnreadable: (name: string, aside: string) =>
		`Ob Reader couldn't read _Ob Reader/Comic text/${name}. It was renamed “${aside}”, and a new file was started: pages are read again.`,
	// Stage 4, step 6: fixing a Bubble (spec §10).
	comicEditHelp: "Fix this Bubble",
	comicEditPlaceholder: "Enter or a click outside saves, Esc cancels. Empty deletes the Bubble.",
	comicMoveUp: "Move up (Shift: to the top)",
	comicMoveDown: "Move down (Shift: to the bottom)",
	comicAddAbove: "Add a Bubble above",
	comicAddBelow: "Add a Bubble below",
	comicAddBubble: "+ Add a Bubble",
	comicReadAgain: "Read this page again",
	comicReadAgainButton: "Read again",
	comicReadAgainWarning: (count: number) =>
		count === 1 ? "Your 1 fixed Bubble on this page will be replaced." : `Your ${count} fixed Bubbles on this page will be replaced.`,
	comicReadAgainFailed: (problem: string) => `Couldn't read the page again. The old text is kept. ${problem}`,
	comicFixNotSaved:
		"Ob Reader couldn't write the fix into _Ob Reader/Comic text/. Is the file open in another program? Nothing was changed.",
	// Release 1.8.1 (spec §5): the message after a Bubble change (with Undo), and Undo too late.
	comicBubbleSaved: "Bubble saved",
	comicBubbleUndoNothing: "This page changed since; nothing to undo.",
	// Stage 4, step 7: "Read all pages of this comic" (spec §5.1).
	comicReadAllCommand: "Read all pages of this comic",
	comicReadAllStarting: "Opening the comic…",
	comicReadAllProgress: (page: number, pages: number) => `Reading pages: ${page} of ${pages}`,
	comicReadAllStop: "Stop",
	comicReadAllStopping: "Stopping after this page…",
	comicReadAllDone: (read: number, already: number) =>
		read === 0
			? `All ${already} pages were already read.`
			: `Read ${pageCount(read)}${already === 0 ? "" : ` (${already} ${already === 1 ? "was" : "were"} already read)`}.`,
	comicReadAllStopped: (read: number, already: number) =>
		`Stopped. Read ${pageCount(read)}${already === 0 ? "" : ` (${already} ${already === 1 ? "was" : "were"} already read)`}. Click Read all pages, or run the command, again to carry on.`,
	comicReadAllFailed: (read: number, problem: string) =>
		`Stopped at a page that couldn't be read.${read === 0 ? "" : ` The ${pageCount(read)} read before it ${read === 1 ? "is" : "are"} saved.`} ${problem}`,
	comicReadAllBusy: (name: string) => `Ob Reader is already reading all pages of “${name}”. Wait for it, or press Stop.`,
	comicReadAllNotOpened: "Ob Reader couldn't open the comic's file to read its pages.",
	// Stage 4.5, step 1: the Audio… box (spec §3). "audio" is the card menu's line.
	audio: "Audio…",
	audioTitle: (book: string) => `Audio for ${book}`,
	audioEmpty: "No audio yet. Add sound files from the vault or from your computer.",
	audioMissing: "missing",
	audioMoveUp: "Move up",
	audioMoveDown: "Move down",
	audioRemove: "Take off the list (the file stays in the vault)",
	audioAddFromVault: "Add from the vault…",
	audioCopying: (number: number, total: number, fileName: string) => `Copying ${number} of ${total}: ${fileName}…`,
	audioCancel: "Cancel",
	audioSave: "Save",
	audioSaved: (count: number) => (count === 1 ? "Audio saved: 1 file" : `Audio saved: ${count} files`),
	audioCleared: "This book has no audio now.",
	audioCopied: (count: number, folder: string) =>
		count === 1 ? `1 sound file copied into ${folder}` : `${count} sound files copied into ${folder}`,
	notASoundFile: (types: readonly string[], fileName: string) => `Only sound files (${types.join(", ")}) can be added: ${fileName}`,
	// "Add from the vault…": the second box, like the Import box (its search text is importSearch).
	audioAddTitle: "Add sound files",
	audioNoFiles: (types: readonly string[]) => `There are no sound files (${types.join(", ")}) in this vault yet.`,
	audioNoMatch: "No sound files match",
	audioInTheList: "In the list",
	audioFolderCount: (count: number) => (count === 1 ? "1 file" : `${count} files`),
	audioAddCount: (count: number) => (count === 1 ? "Add 1 file" : `Add ${count} files`),
	// Stage 4.5, step 2: 🎧 in the tab header and the Player bar (spec §4).
	audioAddButton: "Give this book audio…",
	playerHide: "Hide the Player bar (the sound goes on)",
	playerShow: "Show the Player bar",
	playerBack: "Back 5 seconds",
	playerBackLabel: "5s",
	playerPlay: "Play",
	playerPause: "Pause",
	playerSeek: "Jump in this file",
	playerSpeed: "Speed (for all books)",
	playerNoFiles: "None of this book's sound files can be found.",
	playerCantPlay: (fileName: string) => `Ob Reader couldn't play ${fileName}.`,
	// Stage 4.5, step 3: the Playlist (spec §6) and the three commands (spec §7).
	playerPlaylist: "Playlist",
	playlistMissing: "(missing)",
	playlistChange: "✎ Change audio…",
	audioCommandPlayPause: "Play or pause the book's audio",
	audioCommandBack: "Audio: back 5 seconds",
	audioCommandForward: "Audio: forward 5 seconds",
	audioCommandNoBook: "No book with audio is playing or open in front.",
	// Stage 4.7, step 4: Page text for scanned PDF pages (spec §7). Problems from the engine use comicProblem.
	pageTextTitle: "Page text", // the button in a Shelf PDF tab's top bar, and the tab's name
	pageTextTab: (book: string) => `Page text: ${book}`,
	pageTextCommand: "Read this PDF page",
	pageTextPageName: (page: number) => `Page ${page}`,
	pageTextPrevious: "Previous page",
	pageTextNext: "Next page",
	pageTextReading: (page: number) => `Reading page ${page}…`,
	pageTextNotRead: (page: number) => `Page ${page} has no Page text yet.`,
	pageTextReadThisPage: "Read this page",
	pageTextReadAgain: "Read this page again",
	pageTextTryAgain: "Try again",
	pageTextCopy: "Copy",
	pageTextCopied: "The page's text is copied.",
	pageTextEmpty: (page: number) => `No text was found on page ${page}.`,
	pageTextHasText: "This page already has text inside the PDF. To select or copy it here, click “Read it with AI anyway”.",
	pageTextReadAnyway: "Read it with AI anyway",
	pageTextReadBy: (model: string, at: string) => `Read by ${model}, ${at}`,
	pageTextReadNotice: (book: string, page: number) => `Page text: page ${page} of “${book}” is read.`,
	pageTextNotDrawn: "Ob Reader couldn't draw this page as a picture: the PDF may be broken, or the page took longer than 10 seconds.",
	pageTextNotSaved: "The page was read, but Ob Reader couldn't write its file in _Ob Reader/Page text/. Is the file open in another program?",
	pageTextNoFile: "This PDF isn't in the vault any more.",
	pageTextUnreadable: (name: string, aside: string) =>
		`Ob Reader couldn't read _Ob Reader/Page text/${name}. It was renamed “${aside}”, and a new file was started: pages are read again.`,
	// Stage 4.8 step 2 (spec §3.1, §4, §5): Excerpt notes and Book notes.
	newExcerptNoteCommand: "New excerpt note from the selection",
	selectWordsFirst: "Select some words first.",
	excerptButton: "New excerpt note",
	newBookNote: "New book note…",
	// A note's name when the book's Shown name has no letters a file name can have.
	noteNameNoBook: "Book",
	noteBoxPlaceholder: "Your thought…",
	noteBoxSend: "Make the note (Ctrl+Enter)",
	noteBoxOpenFull: "Make the note and open it in the right split",
	noteBoxClose: "Close (Esc)",
	// Stage 4.9 (spec §7): the hovers of the four color dots.
	highlightColorNames: { yellow: "Yellow", red: "Red", blue: "Blue", purple: "Purple" } satisfies Record<HighlightColor, string>,
	// Stage 4.9 (spec §8): the small box of a Painted highlight.
	highlightNoThought: "No thought yet.",
	highlightOpenNote: "Open note",
	highlightDeleteNote: "Delete note",
	highlightDeleteQuestion: "Delete this note?",
	highlightDelete: "Delete",
	highlightCancel: "Cancel",
	highlightColorFailed: (note: string, problem: string) => `Ob Reader couldn't change the color of “${note}”: ${problem}`,
	noteDiscardQuestion: "Discard your note?",
	noteDiscard: "Discard",
	noteKeepWriting: "Keep writing",
	excerptNoteMade: (name: string) => `Excerpt note made: ${name}`,
	bookNoteMade: (name: string) => `Book note made: ${name}`,
	noteQuoteCut: "The quote was cut to its first 2,000 characters.",
	noteMakeFailed: (problem: string) => `Ob Reader couldn't make the note: ${problem}`,
	// Stage 4.8 step 4 (spec §6): page bookmarks, 🔖.
	pageBookmarkAdd: "Add a page bookmark",
	pageBookmarkRemove: "Remove this page's bookmark",
	pageBookmarkCommand: "Add or remove a page bookmark",
	showPageBookmarksCommand: "Show page bookmarks",
	// ☰'s tooltip and its two tabs (a comic's ☰ has only Bookmarks).
	contentsAndBookmarksPanel: "Contents and page bookmarks",
	bookmarksPanel: "Page bookmarks",
	contentsTab: "Contents",
	bookmarksTab: "Bookmarks",
	noPageBookmarks: "No page bookmarks yet. Click 🔖 to add one.",
	// A book's page bookmark: the Chapter and the page's first words.
	pageBookmarkLabel: (chapter: string | null, words: string) =>
		chapter && words ? `${chapter} · '${words}'` : chapter || (words ? `'${words}'` : "Page bookmark"),
	pageBookmarkRename: "Rename",
	pageBookmarkRemoveOne: "Remove",
	pageBookmarkNoPage: "Ob Reader can't tell which page is on screen yet.",
	// Stage 4.8 step 5 (spec §7, §8): the Book details window, the Shown name and tags.
	bookDetails: "Book details…",
	bookDetailsTitle: "Book details",
	shownNameLabel: "Shown name",
	bookLanguageLabel: "Language",
	bookLanguageChange: "Change…",
	tagsLabel: "Tags",
	groupLabel: "Group", // stage 4.8 step 6
	noGroup: "None",
	tagPlaceholder: "Add a tag…",
	tagRemove: "Remove this tag",
	// Release 1.14.1: under the tags, when the card can't show them all.
	tagsOnCard: (shown: number) => `The first ${shown} show on the card. Click a tag to move it to the front.`,
	tagProblem: (problem: TagProblem, typed: string): string => {
		if (problem.kind === "digits") return `“${typed}” isn't a tag: a tag can't be only digits.`;
		if (problem.kind === "bad") return `A tag can have letters, digits, _, - and / only, not: ${problem.letters}`;
		return "";
	},
	readingTimeLabel: "Reading time",
	readingProgressLabel: "Reading progress",
	learningTimeLabel: "Learning time",
	learningProgressLabel: "Reader progress",
	noNumber: "—",
	tagSync: (notes: number) => `Add this book's tags to its ${notes === 1 ? "note" : `${notes} notes`} (made by Ob Reader). Nothing is taken away.`,
	tagSyncNoNotes: "This book has no Excerpt notes or Book notes yet.",
	tagSyncNoTags: "This book has no tags yet.",
	tagSyncDone: (changed: number, notes: number) =>
		changed === 0 ? `All ${notes === 1 ? "the note has" : `${notes} notes have`} this book's tags already.` : `Tags added to ${changed === 1 ? "1 note" : `${changed} notes`}.`,
	tagSyncFailed: (note: string, problem: string) => `Ob Reader couldn't change the tags of “${note}”: ${problem}`,
	bookNotesLabel: "Notes",
	bookNotesCount: (notes: number) => `This book links with ${notes === 1 ? "1 note" : `${notes} notes`}`,
	noBookNotes: "No notes link to this book yet.",
};

// The shape every text set must have: the same names, and the same inputs for each small function.
export type Texts = typeof EN;
