// Settings (设置): what Ob Reader remembers, and its page in Obsidian's Settings.
//
// Obsidian saves a plugin's settings in its own file:
//   .obsidian/plugins/ob-reader/data.json
// saveData() writes that file and loadData() reads it. It's plain text (JSON),
// so you can open it in a text editor and look.

import {
	App,
	PluginSettingTab,
	SecretComponent,
	Setting,
	TextAreaComponent,
	type TextComponent,
	getLanguage,
	setIcon,
} from "obsidian";
import type ObReaderPlugin from "./main";
import { INTERFACE_LANGUAGE_NAMES, type InterfaceSetting, TEXTS, interfaceLanguageOf, interfaceSettingFrom } from "./texts";
import { DICTIONARIES, type DictionaryRecord, ENGLISH, READER_LANGUAGES } from "./language-records";
import { ankiExportLanguageFrom } from "./tools/anki-export";
import { type GoodCounts, type WaitingClick, goodCountsFrom, waitingClicksFrom } from "./records/vocabulary-data";
import { type ReadingLogData, readingLogDataFrom } from "./records/reading-log";
import { type WordChange, wordChangesFrom } from "./records/word-changes";
import { ASK_AI_BUTTONS, type AskAiSettings, TEST_SENTENCE, TEST_WORD, answerMeaning, askAiSettingsFrom, isSetUp } from "./tools/ask-ai";
import { DEFAULT_SENTENCE_PROMPT, DEFAULT_WORD_PROMPT, promptToSave } from "./tools/ai-prompts";
import { LanguageSuggest } from "./modals/language-modal";
import { FONT_SIZE, LINE_SPACING, allSteps, withinLimits } from "./books/book-css";
import { customFrom } from "./stats/stats-periods";
import { type BarChoice, barChoiceFrom } from "./stats/stats-chart";
import { type StatusPair, statusPairFrom } from "./stats/stats-words";
import {
	READ_ALOUD_SPEEDS,
	type ReadAloudSettings,
	readAloudSettingsFrom,
	trySpeech,
	voiceMenuName,
	voiceShortName,
} from "./speech/speech-rules";
import {
	QUESTION_KINDS,
	type QuickReviewSettings,
	chosenKinds,
	isLocked,
	quickReviewFrom,
	untickedAfter,
} from "./review/question-kinds";
import { tickAll } from "./shelf/tick-all";
import { TickAllButton } from "./shelf/tick-all-button";
import { type VocabularyPageSettings, vocabularyPageFrom } from "./vocabulary-page/word-list";
import { type CardSize, type FilterChoices, type Sort, cardSizeFrom, filtersFrom, sortFrom } from "./shelf/shelf-list";
import { dictionaryPlaces, lineWithSize, stateLine } from "./words/dictionary-download";
import { dictionaryFileBytes } from "./words/dictionary-file";
import { fileSize } from "./shelf/import-names";
import { ICONS } from "./icons";
import { contentsWidthFrom } from "./views/contents-rows";
import { type ComicReaderSettings, ENGINE_IDS, comicReaderFrom, withEngine } from "./comics/engines";
import { READ_WHEN_CHOICES, readWhenFrom } from "./comics/read-when";
import { pictureShareFrom } from "./comics/comic-layout";
import { type AudioSettings, audioSettingsFrom, speedText } from "./audio/audio-moving";
import { type HighlightColor, readHighlightColor, showHighlightsFrom } from "./notes/highlight-colors";
import { SETTINGS_GROUPS, type SettingsGroup, type SummaryFacts, groupName, groupSummary } from "./settings-summary";

// The three Page sizes (spec §3.1, §12), and about how many Words each one holds.
export type PageSize = "short" | "long" | "none";
export const WORDS_PER_PAGE: Record<PageSize, number | null> = {
	short: 180,
	long: 320,
	none: null, // No pages: one long scroll
};

// How long Ob Reader's messages stay, the ones with Undo too (spec §7, §12), in seconds. 5 is the default.
// (It's still called undoSeconds in data.json, so the time you picked in step 8 stays.)
export const UNDO_SECONDS_CHOICES = [3, 5, 8, 10, 15, 20, 30];
const DEFAULT_UNDO_SECONDS = 5;

// Stage 2a (spec §6, §13): how every book looks in Plain view. One look for all books, the same
// in the Aa panel and in Settings → Books. (Move came in step 2, the other three in step 5.)
// Move: "turn" = Turn pages (foliate's flow "paginated"), "scroll" = Scroll ("scrolled").
// Pages: "one" = One page, "two" = Two pages side by side (foliate's max-column-count 1 or 2).
export type BookMove = "turn" | "scroll";
export type BookPagesSetting = "one" | "two";
export interface BookSettings {
	move: BookMove;
	fontSize: number; // 60–200 (%), 10 a click; 100 = the book's own size
	lineSpacing: number; // 1.0–2.4, 0.1 a click
	pages: BookPagesSetting;
	showHighlights: boolean; // stage 4.9 (spec §10): paint the words of your Excerpt notes; on at first
}

function bookSettingsFrom(saved: unknown): BookSettings {
	const data = (saved ?? {}) as Partial<BookSettings>;
	const move: BookMove = data.move === "scroll" ? "scroll" : "turn";
	const fontSize = withinLimits(data.fontSize, FONT_SIZE);
	const lineSpacing = withinLimits(data.lineSpacing, LINE_SPACING);
	const pages: BookPagesSetting = data.pages === "one" ? "one" : "two";
	return { move, fontSize, lineSpacing, pages, showHighlights: showHighlightsFrom(data.showHighlights) };
}

// Stage 2a, step 10 (spec §8.3, §13): how every comic shows in Plain view. One setting for all
// comics, apart from the books' Pages (you may read books in one page and comics in two).
// Pages: "one" = One page, "two" = Two pages (the cover alone, then 2+3, 4+5 …).
// Fit: "page" = Whole page (foliate's zoom "fit-page"), "width" = Page width ("fit-width").
// A comic's direction isn't here: it belongs to each comic (its File record, or its ComicInfo.xml).
export type ComicFit = "page" | "width";
// Stage 4 (spec §4, §13): "reader" = Settings → Comics in the Reader (the engine that reads pages).
// "pictureWidth" = how wide the picture side of a comic page in the Reader is, as a share of the tab
// (spec §8.1: where you left the drag line, one value for all comics; 0.5 at first).
// "pictureZoomed" = the picture was clicked to its side's full width: the next page (and the next
// comic) opens zoomed too, until you click it back. Not zoomed at first.
export interface ComicSettings {
	pages: BookPagesSetting;
	fit: ComicFit;
	reader: ComicReaderSettings;
	pictureWidth: number;
	pictureZoomed: boolean;
}

function comicSettingsFrom(saved: unknown): ComicSettings {
	const data = (saved ?? {}) as Partial<Record<keyof ComicSettings, unknown>>;
	return {
		pages: data.pages === "one" ? "one" : "two",
		fit: data.fit === "width" ? "width" : "page",
		reader: comicReaderFrom(data.reader),
		pictureWidth: pictureShareFrom(data.pictureWidth),
		pictureZoomed: data.pictureZoomed === true,
	};
}

// Stage 3 (spec §11.1): the Shelf's "Show LWT progress" button, remembered.
// Stage 3.5 (spec §10, §14): the card size S · M · L, Medium at first.
// Stage 4.6 (spec §7): the filters and the sort, as you left them (not the search box).
export interface ShelfSettings {
	showLwtProgress: boolean;
	cardSize: CardSize;
	filters: FilterChoices;
	sort: Sort;
}

function shelfSettingsFrom(saved: unknown): ShelfSettings {
	const data = (saved ?? {}) as Partial<Record<keyof ShelfSettings, unknown>>;
	return {
		showLwtProgress: data.showLwtProgress === true,
		cardSize: cardSizeFrom(data.cardSize),
		filters: filtersFrom(data.filters),
		sort: sortFrom(data.sort),
	};
}

// Stage 11.5: what the Statistics page remembers. Not the period: the page always opens on This week
// (step 12); only Custom keeps its two days ("2026-03-17").
export interface StatsSettings {
	custom: { from: string; to: string } | null;
	bars: BarChoice; // the bars' drop-downs: Show, Kind, Language
	wordsLanguage: string; // step 11: last chosen Vocabulary language code ("en", "de", …)
	statusPair: StatusPair; // step 11: the From → To Status pair chosen last
}

function statsSettingsFrom(saved: unknown): StatsSettings {
	const data = (saved ?? {}) as Partial<Record<keyof StatsSettings, unknown>>;
	return {
		custom: customFrom(data.custom),
		bars: barChoiceFrom(data.bars),
		wordsLanguage: typeof data.wordsLanguage === "string" ? data.wordsLanguage : "",
		statusPair: statusPairFrom(data.statusPair),
	};
}

// Everything in data.json.
export interface ObReaderSettings {
	// Stage 3.5 (spec §2.1, §14): Settings → General → Interface language. "obsidian" = Follow
	// Obsidian (at first). Read once when Ob Reader starts (main.ts): a change shows after a restart.
	interfaceLanguage: InterfaceSetting;
	pageSize: PageSize;
	undoSeconds: number; // step 8: the "Message time" setting (step 13)
	examLabels: boolean; // step 9: grey exam labels on the Word card (spec §5.1, §12)
	// Stage 11 step 4: the language "Export for Anki" exports, chosen beside its button ("en", "de").
	ankiExportLanguage: string;
	// v1's Reader places: the file's path → the number of the first block (paragraph) on your Page.
	// Since stage 2a they live in _Ob Reader/Files.json (file-records-file.ts): they move there once,
	// and then this is gone from data.json. Only there until the move worked.
	readingPlaces?: Record<string, number>;
	// Step 13 (spec §9.4, §9.5), for keeping your words safe. You never set these yourself.
	// Stage 11 step 3 (stage 11 spec §4.3): one Vocabulary per language, so (records/vocabulary-data.ts):
	// - How many Words each language's Vocabulary file had when Ob Reader last saved it (for the
	//   safety stop when Obsidian starts): { "en": 1890 }. A language not in it = never saved yet.
	vocabularyWords: GoodCounts;
	// - Clicks that couldn't be saved yet, because Excel held the file or it was broken, each with
	//   its language. Kept here so they survive closing Obsidian. Usually empty.
	waitingClicks: WaitingClick[];
	// Step 14 (spec §11), for the Reading log. You never set this yourself: the reading sessions
	// going on now (in case Obsidian crashes), and rows and renamed Texts that couldn't be written
	// into Reading log.csv yet. Usually almost empty.
	readingLog: ReadingLogData;
	// Stage 11.5 (spec §3.3), for Word changes.csv. You never set this yourself: the counts of Status
	// changes not written into the file yet (Excel held it, or it was broken). Usually empty.
	wordChanges: WordChange[];
	// Step 16 (spec §6, §12): ✨ Ask AI. The address, the model name, the "✨ Ask AI button" and
	// "Send the book name" (stage 3, §13), and the NAME
	// of the secret that holds your key ("deepseek"). The key itself is never in data.json: it's in
	// Obsidian's secret storage, on this computer only, outside the vault.
	askAi: AskAiSettings;
	// Stage 2a: Settings → Books (Plain view).
	books: BookSettings;
	// Stage 4.9 (spec §7): the color of the last Excerpt note you made; the next box starts on it.
	highlightColor: HighlightColor;
	// Stage 2a, step 10: Settings → Comics (Plain view).
	comics: ComicSettings;
	// Stage 3: the Shelf page's "Show LWT progress" (off at first).
	shelf: ShelfSettings;
	// Stage 11.5: what the Statistics page remembers.
	stats: StatsSettings;
	// Stage 4.5 (spec §4, §9): the Player bar's speed (one for all books) and whether it shows (🎧).
	audio: AudioSettings;
	// Stage 5 (spec §2.5): Settings → Read aloud: each language's voice, the speed, and "Read a Word aloud
	// when you click it".
	readAloud: ReadAloudSettings;
	// Stage 5 step 2 (spec §9): what you chose last on the Vocabulary page: language, Statuses, order, 👁.
	vocabularyPage: VocabularyPageSettings;
	// Release 1.15.0: Settings → Vocabulary → the kinds of question in a quick review.
	quickReview: QuickReviewSettings;
	// Stage 5 step 5a: ☰ is open on the left in books (one choice for Plain view and the Reader).
	contentsOpen: boolean;
	contentsWidth: number | null; // how wide you dragged it, in pixels (null: never)
	// Stage 2b (spec §13): the day the upgrade put your started books on the Shelf, "2026-12-04".
	// With it here, the upgrade never runs again. You never set this yourself.
	shelfUpgraded?: string;
}

// Turn whatever is in data.json into good settings. Anything missing or broken
// gets its default (默认值): Short pages, a 5-second Undo message, exam labels on,
// no reading places yet, and nothing about the Vocabulary file yet.
export function settingsFrom(saved: unknown): ObReaderSettings {
	const data = (saved ?? {}) as Partial<ObReaderSettings>;
	const pageSize = data.pageSize !== undefined && data.pageSize in WORDS_PER_PAGE ? data.pageSize : "short";
	const undoSeconds =
		typeof data.undoSeconds === "number" && data.undoSeconds > 0 ? data.undoSeconds : DEFAULT_UNDO_SECONDS;
	const examLabels = typeof data.examLabels === "boolean" ? data.examLabels : true;
	const readingPlaces =
		typeof data.readingPlaces === "object" && data.readingPlaces !== null ? data.readingPlaces : undefined;
	// Stage 11 step 3: the old shape (one number, clicks without a language) is English's (the upgrade).
	const vocabularyWords = goodCountsFrom(data.vocabularyWords);
	const waitingClicks = waitingClicksFrom(data.waitingClicks);
	const readingLog = readingLogDataFrom(data.readingLog);
	const wordChanges = wordChangesFrom(data.wordChanges);
	const askAi = askAiSettingsFrom(data.askAi);
	const books = bookSettingsFrom(data.books);
	const comics = comicSettingsFrom(data.comics);
	const shelf = shelfSettingsFrom(data.shelf);
	const settings: ObReaderSettings = {
		interfaceLanguage: interfaceSettingFrom(data.interfaceLanguage),
		pageSize,
		undoSeconds,
		examLabels,
		ankiExportLanguage: (ankiExportLanguageFrom(data.ankiExportLanguage, READER_LANGUAGES) ?? ENGLISH).code,
		vocabularyWords,
		waitingClicks,
		readingLog,
		wordChanges,
		askAi,
		books,
		highlightColor: readHighlightColor(data.highlightColor),
		comics,
		shelf,
		audio: audioSettingsFrom(data.audio),
		readAloud: readAloudSettingsFrom(data.readAloud),
		vocabularyPage: vocabularyPageFrom(data.vocabularyPage),
		quickReview: quickReviewFrom(data.quickReview),
		contentsOpen: data.contentsOpen === true,
		contentsWidth: contentsWidthFrom(data.contentsWidth),
		stats: statsSettingsFrom(data.stats),
	};
	if (readingPlaces) settings.readingPlaces = readingPlaces; // still to move into Files.json
	if (typeof data.shelfUpgraded === "string") settings.shelfUpgraded = data.shelfUpgraded;
	return settings;
}

// The Settings tab (设置选项卡): Settings → Ob Reader. A plain list: every group under its heading,
// one after another (stage 11.5: drawn by SettingsDrawer, the same code as the Ob Reader page's ⚙ part).
export class ObReaderSettingTab extends PluginSettingTab {
	private drawer: SettingsDrawer;

	constructor(app: App, plugin: ObReaderPlugin) {
		super(app, plugin);
		this.drawer = new SettingsDrawer(plugin);
	}

	// Obsidian calls display() each time you open the tab. It draws the settings.
	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		this.drawer.clear();
		for (const group of SETTINGS_GROUPS) this.drawer.drawGroup(group, containerEl, "list");
	}

	// Closing Settings: the Word card redraws, so its ✨ button shows whether Ask AI is set up now.
	hide(): void {
		this.drawer.clear();
		this.drawer.foldAll();
		this.drawer.plugin.refreshWordCards();
	}
}

// Stage 11.5 step 6 (spec §8): the drawer (绘制器) of Ob Reader's settings, one group at a time, into
// any element it's given. Two places use it, each with its own drawer:
// - "list": Obsidian's Settings → Ob Reader. Each group starts with its heading (and its help text
//   under the heading), as before stage 11.5.
// - "card": the ⚙ part of the Ob Reader page (shelf/settings-part.ts). The card shows the group's
//   name, so there's no heading: only the help text, in grey, over the settings.
// Every change is saved at once (save()), and then plugin.settingsChanged(this) tells the Ob Reader
// page: its ⚙ part updates the grey summaries, or draws itself again when the change came from the
// other place. The Dictionary lines follow the downloads through plugin.dictionaryWatchers; clear()
// stops that, when the place is closed or drawn again.
export type SettingsPlace = "list" | "card";

export class SettingsDrawer {
	private stops: (() => void)[] = [];
	private readonly openFolds = new Set<string>(); // kept while the place is drawn again

	constructor(readonly plugin: ObReaderPlugin) {}

	drawGroup(group: SettingsGroup, containerEl: HTMLElement, place: SettingsPlace): void {
		switch (group) {
			case "general":
				return this.displayGeneral(containerEl, place);
			case "reader":
				return this.displayReader(containerEl, place);
			case "plainView":
				return this.displayPlainView(containerEl, place);
			case "askAi":
				return this.displayAskAi(containerEl, place);
			case "comicReader":
				return this.displayComicReader(containerEl, place);
			case "vocabulary":
				return this.displayVocabulary(containerEl, place);
			case "readAloud":
				return this.displayReadAloud(containerEl, place);
			case "dictionary":
				return this.displayDictionary(containerEl, place);
		}
	}

	// A group's grey summary line (settings-summary.ts), with what the plugin knows now.
	summary(group: SettingsGroup): string {
		const plugin = this.plugin;
		const facts: SummaryFacts = {
			languageLabel: (code) => plugin.languages.labelOf(code),
			askAiReady: isSetUp(plugin.settings.askAi, plugin.app.secretStorage.listSecrets()),
			voices: READER_LANGUAGES.map(({ code }) => {
				const voice = plugin.readAloud.voiceOf(code);
				return {
					language: plugin.languages.find(code)?.ownName ?? code,
					voice: voice === null ? null : voiceShortName(voice.name),
				};
			}),
			dictionaries: {
				downloaded: DICTIONARIES.filter((dictionary) => plugin.hasDictionary(dictionary)).length,
				total: DICTIONARIES.length,
				downloading: DICTIONARIES.some((dictionary) => plugin.dictionaryStateOf(dictionary).kind === "downloading"),
			},
		};
		return groupSummary(group, plugin.settings, facts, TEXTS);
	}

	// Stop following the Dictionary downloads (the place closes, or is drawn again).
	clear(): void {
		for (const stop of this.stops) stop();
		this.stops = [];
	}

	// Tell the Ob Reader page (its ⚙ part's summaries, spec §8), and save data.json. Every caller has
	// already changed the setting, so the page is told first: it never sees a change not yet told.
	private async save(): Promise<void> {
		this.plugin.settingsChanged(this);
		await this.plugin.saveSettings();
	}

	// Every foldable line is folded again (Obsidian's Settings window closed).
	foldAll(): void {
		this.openFolds.clear();
	}

	// Release 1.15.0 (the human's rule): a long part you rarely change is one line with a ▾, folded at first.
	// A click on the line (or Enter / Space) opens it. What it holds goes into "inside", one level further in.
	private fold(containerEl: HTMLElement, id: string, name: string, help: string): { line: Setting; inside: HTMLElement } {
		const el = containerEl.createDiv({ cls: "ob-reader-settings-fold" });
		const line = new Setting(el).setName(name).setDesc(help);
		setIcon(line.controlEl.createSpan({ cls: "ob-reader-settings-fold-arrow" }), ICONS.settingsFold);
		const inside = this.sublevel(el);
		const head = line.settingEl;
		head.addClass("ob-reader-settings-fold-head");
		head.setAttrs({ role: "button", tabindex: "0" });
		const show = (open: boolean) => {
			el.toggleClass("is-open", open);
			head.setAttr("aria-expanded", String(open));
			if (open) this.openFolds.add(id);
			else this.openFolds.delete(id);
		};
		show(this.openFolds.has(id));
		head.addEventListener("click", (event) => {
			if ((event.target as HTMLElement).closest("button") === null) show(!el.hasClass("is-open"));
		});
		head.addEventListener("keydown", (event) => {
			if (event.target !== head || (event.key !== "Enter" && event.key !== " ")) return;
			event.preventDefault();
			show(!el.hasClass("is-open"));
		});
		return { line, inside };
	}

	// What belongs to a heading stands further in (release 1.15.0, the human's rule).
	private sublevel(containerEl: HTMLElement): HTMLElement {
		return containerEl.createDiv({ cls: "ob-reader-settings-sub" });
	}

	// Stage 11.5 step 6: a part inside a group (Plain view's Books and Comics): its name, and
	// its help text in grey under it. The same in both places.
	private subheading(containerEl: HTMLElement, name: string, help: string): void {
		const el = containerEl.createDiv({ cls: "ob-reader-settings-subheading" });
		el.createDiv({ cls: "ob-reader-settings-subheading-name", text: name });
		el.createDiv({ cls: "setting-item-description", text: help });
	}

	// Stage 11.5 step 6 (the human's change): Plain view's settings together, books then comics.
	private displayPlainView(containerEl: HTMLElement, place: SettingsPlace): void {
		this.heading(containerEl, place, "plainView");
		this.displayBooks(containerEl);
		this.displayComics(containerEl);
	}

	// The start of a group. In the list: its heading, with the help text under it. In a card: only
	// the help text (the card shows the name). Returns the help text's element, for groups whose help
	// is drawn line by line (Comics in the Reader).
	private heading(containerEl: HTMLElement, place: SettingsPlace, group: SettingsGroup, help?: string): HTMLElement {
		if (place === "list") {
			const heading = new Setting(containerEl).setName(groupName(group, TEXTS)).setHeading();
			if (help !== undefined) heading.setDesc(help);
			return heading.descEl;
		}
		return containerEl.createDiv({ cls: "setting-item-description ob-reader-settings-card-help", text: help ?? "" });
	}

	// Stage 3.5 (spec §2.1): General → Interface language, at the very top.
	private displayGeneral(containerEl: HTMLElement, place: SettingsPlace): void {
		this.heading(containerEl, place, "general");
		const language = new Setting(containerEl).setName(TEXTS.settingsInterfaceLanguage);
		// "Restart Obsidian to see the new language.": only while the setting asks for another text set
		// than the one Ob Reader started with (so changing it back hides the line again).
		const restart = language.descEl.createDiv({ text: TEXTS.interfaceRestart, cls: "ob-reader-setting-restart" });
		restart.createDiv({ text: TEXTS.interfaceRestartOther, cls: "ob-reader-setting-small" });
		const showRestart = () =>
			restart.toggle(interfaceLanguageOf(this.plugin.settings.interfaceLanguage, getLanguage()) !== this.plugin.interfaceLanguage);
		showRestart();
		language.addDropdown((dropdown) =>
			dropdown
				.addOption("obsidian", TEXTS.interfaceFollowObsidian)
				.addOption("en", INTERFACE_LANGUAGE_NAMES.en)
				.addOption("zh", INTERFACE_LANGUAGE_NAMES.zh)
				.setValue(this.plugin.settings.interfaceLanguage)
				.onChange(async (value) => {
					this.plugin.settings.interfaceLanguage = interfaceSettingFrom(value);
					showRestart();
					await this.save();
				}),
		);

		// Step 8 (renamed in step 13): how long Ob Reader's messages stay, the ones with Undo too (spec §7).
		// Stage 11.5 step 6: in General (until then in "Reading"), as it's for every view.
		new Setting(containerEl)
			.setName(TEXTS.settingsMessageTime)
			.setDesc(TEXTS.settingsMessageTimeHelp)
			.addDropdown((dropdown) => {
				const choices = new Set([...UNDO_SECONDS_CHOICES, this.plugin.settings.undoSeconds]);
				for (const seconds of [...choices].sort((a, b) => a - b)) {
					dropdown.addOption(String(seconds), TEXTS.seconds(seconds));
				}
				dropdown.setValue(String(this.plugin.settings.undoSeconds)).onChange(async (value) => {
					this.plugin.settings.undoSeconds = Number(value);
					await this.save();
				});
			});
	}

	// The Reader's own settings (stage 11.5 step 6: "Reader", until then "Reading").
	private displayReader(containerEl: HTMLElement, place: SettingsPlace): void {
		this.heading(containerEl, place, "reader");

		new Setting(containerEl)
			.setName(TEXTS.settingsPageSize)
			.setDesc(TEXTS.settingsPageSizeHelp)
			.addDropdown((dropdown) =>
				dropdown
					.addOption("short", TEXTS.pageSizeShort)
					.addOption("long", TEXTS.pageSizeLong)
					.addOption("none", TEXTS.pageSizeNone)
					.setValue(this.plugin.settings.pageSize)
					.onChange(async (value) => {
						this.plugin.settings.pageSize = value as PageSize;
						await this.save();
						// Open Texts cut themselves into Pages again, at once.
						this.plugin.redrawReaders();
					}),
			);

		// Step 9: the grey exam labels on the Word card, on or off (spec §12). The card redraws at once.
		new Setting(containerEl)
			.setName(TEXTS.settingsExamLabels)
			.setDesc(TEXTS.settingsExamLabelsHelp)
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.examLabels).onChange(async (value) => {
					this.plugin.settings.examLabels = value;
					await this.save();
					this.plugin.refreshWordCards();
				}),
			);
	}

	// Step 17: Export for Anki (spec §10, §12). There's no setting for where the Vocabulary is.
	private displayVocabulary(containerEl: HTMLElement, place: SettingsPlace): void {
		this.heading(containerEl, place, "vocabulary");
		// Stage 11 step 4 (the human's choice): a language drop-down beside the button; only that
		// language is exported, into "Anki export <Language>.csv". The choice is kept in data.json.
		new Setting(containerEl)
			.setName(TEXTS.settingsAnkiExport)
			.setDesc(TEXTS.settingsAnkiExportHelp)
			.addDropdown((dropdown) => {
				for (const language of READER_LANGUAGES) dropdown.addOption(language.code, this.plugin.languages.labelOf(language.code));
				dropdown.setValue(this.plugin.settings.ankiExportLanguage).onChange(async (code) => {
					this.plugin.settings.ankiExportLanguage = code;
					await this.save();
				});
			})
			.addButton((button) =>
				button.setButtonText(TEXTS.ankiExportButton).onClick(async () => {
					const language = ankiExportLanguageFrom(this.plugin.settings.ankiExportLanguage, READER_LANGUAGES) ?? ENGLISH;
					button.setDisabled(true); // one export at a time
					await this.plugin.exportForAnki(language);
					button.setDisabled(false);
				}),
			);
		this.displayQuestionKinds(containerEl);
	}

	// Release 1.15.0 (spec §10): which kinds of question a quick review asks, from the list in
	// question-kinds.ts, so a new kind shows up by itself. Without any voice the sound kinds are grey and
	// empty; your saved choice stays, and comes back with a voice (also while Settings is open).
	private displayQuestionKinds(containerEl: HTMLElement): void {
		const { plugin } = this;
		const { quickReview } = plugin.settings;
		const { line, inside } = this.fold(containerEl, "question-kinds", TEXTS.reviewKinds, "");
		let ticked = new Set<string>();
		const ticksNow = () => {
			const voices = plugin.reviewVoices();
			const open = QUESTION_KINDS.filter((kind) => !isLocked(kind, voices)).map((kind) => kind.id);
			return tickAll(open, ticked);
		};
		const showCount = () => {
			line.setDesc(TEXTS.reviewKindsHelp(ticked.size, QUESTION_KINDS.length));
			tickAllButton.show(ticksNow().kind);
		};
		const changed = async () => {
			quickReview.untickedKinds = untickedAfter(quickReview, ticked, plugin.reviewVoices());
			showCount();
			await this.save();
		};
		const tickAllButton = new TickAllButton(
			line.controlEl,
			"ob-reader-page-toggle",
			() => {
				ticked = ticksNow().ticks;
				void changed().then(draw);
			},
			{ tick: TEXTS.tickAll, untick: TEXTS.untickAll },
		);
		const draw = () => {
			const voices = plugin.reviewVoices();
			ticked = new Set(chosenKinds(quickReview, voices).map((kind) => kind.id));
			inside.empty();
			for (const kind of QUESTION_KINDS) {
				const locked = isLocked(kind, voices);
				const label = inside.createEl("label", { cls: "ob-reader-review-kind" });
				label.toggleClass("is-locked", locked);
				const tick = label.createEl("input", { type: "checkbox" });
				tick.checked = ticked.has(kind.id);
				tick.disabled = locked;
				label.appendText(TEXTS.reviewKindNames[kind.id] ?? kind.id);
				tick.addEventListener("change", () => {
					if (tick.checked) ticked.add(kind.id);
					else ticked.delete(kind.id);
					void changed();
				});
			}
			// Under the last two, the sound kinds.
			if (voices.missing.length > 0) {
				const text = voices.none ? TEXTS.reviewNoVoiceAtAll : TEXTS.reviewNoVoiceFor(voices.missing);
				inside.createDiv({ cls: "ob-reader-review-kind-note", text });
			}
			showCount();
		};
		this.stops.push(plugin.readAloud.listenToVoices(draw));
		draw();
	}

	// Stage 5 step 1 (spec §2.5): Read aloud: a voice for each language the Reader reads, with 🔊 Try;
	// one speed; "Read a Word aloud when you click it". The voice lines are drawn again when Windows'
	// voices arrive (a moment after Obsidian's start). Release 1.15.0: they are behind one foldable line.
	private displayReadAloud(containerEl: HTMLElement, place: SettingsPlace): void {
		this.heading(containerEl, place, "readAloud", TEXTS.settingsReadAloudHelp);
		const { readAloud: speaker, languages } = this.plugin;
		const readAloud = this.plugin.settings.readAloud;

		const box = this.fold(containerEl, "voices", TEXTS.settingsVoices, TEXTS.settingsVoicesHelp).inside;
		const drawVoices = () => {
			box.empty();
			for (const language of READER_LANGUAGES) {
				const { code } = language;
				const voices = speaker.voicesOf(code);
				const line = new Setting(box).setName(languages.labelOf(code));
				if (voices.length === 0) line.setDesc(this.plugin.noVoiceHelp(code));
				line.addDropdown((dropdown) => {
					if (voices.length === 0) dropdown.addOption("", TEXTS.settingsNoVoice).setDisabled(true);
					for (const voice of voices) dropdown.addOption(voice.name, voiceMenuName(voice.name));
					// The voice used now. (Yours isn't on this computer: the first one shows, yours stays saved.)
					dropdown.setValue(speaker.voiceOf(code)?.name ?? "").onChange(async (name) => {
						readAloud.voices[code] = name;
						await this.save();
					});
				});
				line.addButton((button) =>
					button
						.setButtonText(TEXTS.settingsTryVoice)
						.setDisabled(voices.length === 0)
						.onClick(() => speaker.toggle(trySpeech(language))),
				);
			}
		};
		this.stops.push(speaker.listenToVoices(drawVoices));
		drawVoices();

		new Setting(containerEl)
			.setName(TEXTS.settingsReadAloudSpeed)
			.setDesc(TEXTS.settingsReadAloudSpeedHelp)
			.addDropdown((dropdown) => {
				for (const speed of READ_ALOUD_SPEEDS) dropdown.addOption(String(speed), speedText(speed));
				dropdown.setValue(String(readAloud.speed)).onChange(async (value) => {
					readAloud.speed = Number(value);
					await this.save();
				});
			});

		new Setting(containerEl)
			.setName(TEXTS.settingsReadOnClick)
			.setDesc(TEXTS.settingsReadOnClickHelp)
			.addToggle((toggle) =>
				toggle.setValue(readAloud.onClick).onChange(async (value) => {
					readAloud.onClick = value;
					await this.save();
				}),
			);
	}

	// Stage 3.5 (spec §9.1): Dictionary, what Ob Reader has, and downloading. Stage 11 step 2 (spec
	// §3.3): drawn from the list of pairs (DICTIONARIES). Stage 11.5 step 6 (the human's design, so the
	// group stays short as languages come): only the Dictionaries you have are listed, each with its
	// line ("✓ Downloaded · 14.3 MB") and a small ⟳ Download again; the others are in a drop-down
	// with Download (hidden when you have them all). A Dictionary being downloaded is listed, with
	// its "Downloading…" line. Everything follows the plugin's Dictionary states: the group's lines
	// are drawn again at each change, also when a download ends after you closed and opened Settings.
	private displayDictionary(containerEl: HTMLElement, place: SettingsPlace): void {
		this.heading(containerEl, place, "dictionary", TEXTS.settingsDictionaryHelp);
		const box = containerEl.createDiv();
		let chosen: DictionaryRecord | null = null; // the drop-down's choice, kept while the group is drawn again
		const draw = () => {
			box.empty();
			const plugin = this.plugin;
			const { listed, toDownload } = dictionaryPlaces(
				DICTIONARIES,
				(dictionary) => plugin.hasDictionary(dictionary),
				(dictionary) => plugin.dictionaryStateOf(dictionary),
			);
			if (chosen === null || !toDownload.includes(chosen)) chosen = toDownload[0] ?? null;

			// "Download a Dictionary": the drop-down and Download. Its line: the chosen one's size, or
			// why its last download failed.
			if (chosen !== null) {
				const add = new Setting(box).setName(TEXTS.dictionaryAddName);
				const showLine = () => {
					if (chosen === null) return;
					const state = plugin.dictionaryStateOf(chosen);
					add.setDesc(state.kind === "failed" ? stateLine(state, TEXTS) : TEXTS.dictionaryAbout(chosen.megabytes));
					add.descEl.toggleClass("ob-reader-setting-failed", state.kind === "failed");
				};
				showLine();
				add.addDropdown((dropdown) => {
					for (const dictionary of toDownload) dropdown.addOption(dictionary.pair, TEXTS.dictionaryPairNames[dictionary.pair]);
					dropdown.setValue(chosen?.pair ?? "").onChange((pair) => {
						chosen = toDownload.find((dictionary) => dictionary.pair === pair) ?? null;
						showLine();
					});
				});
				add.addButton((button) =>
					button.setButtonText(TEXTS.dictionaryDownload).onClick(() => {
						if (chosen !== null) void plugin.downloadDictionary(chosen);
					}),
				);
			}

			// The Dictionaries you have, and those downloading.
			for (const dictionary of listed) {
				const state = plugin.dictionaryStateOf(dictionary);
				const line = new Setting(box).setName(TEXTS.dictionaryPairNames[dictionary.pair]).setDesc(stateLine(state, TEXTS));
				line.descEl.toggleClass("ob-reader-setting-failed", state.kind === "failed");
				line.addExtraButton((button) =>
					button
						.setIcon(ICONS.downloadAgain)
						.setTooltip(TEXTS.dictionaryDownloadAgain)
						.setDisabled(state.kind === "downloading")
						.onClick(() => void plugin.downloadDictionary(dictionary)),
				);
				// The file's size, looked up a moment later (a look at the file, not a reading).
				void dictionaryFileBytes(plugin, dictionary).then((bytes) => {
					if (!line.settingEl.isConnected) return;
					line.setDesc(lineWithSize(state, stateLine(state, TEXTS), bytes === null ? null : fileSize(bytes)));
				});
			}
		};
		this.plugin.dictionaryWatchers.add(draw);
		this.stops.push(() => this.plugin.dictionaryWatchers.delete(draw));
		draw();
	}

	// Stage 2a: Books, how every book looks in Plain view (spec §6, §13). The same five as the Aa
	// panel; open books change at once.
	private displayBooks(containerEl: HTMLElement): void {
		const books = this.plugin.settings.books;
		const changed = async () => {
			await this.save();
			this.plugin.applyBookSettings();
		};
		this.subheading(containerEl, TEXTS.settingsBooks, TEXTS.settingsBooksHelp);
		const inside = this.sublevel(containerEl);

		new Setting(inside)
			.setName(TEXTS.settingsMove)
			.setDesc(TEXTS.settingsMoveHelp)
			.addDropdown((dropdown) =>
				dropdown
					.addOption("turn", TEXTS.moveTurnPages)
					.addOption("scroll", TEXTS.moveScroll)
					.setValue(books.move)
					.onChange(async (value) => {
						books.move = value === "scroll" ? "scroll" : "turn";
						pages.setDisabled(books.move === "scroll");
						await changed();
					}),
			);

		new Setting(inside)
			.setName(TEXTS.settingsFontSize)
			.setDesc(TEXTS.settingsFontSizeHelp)
			.addDropdown((dropdown) => {
				for (const size of allSteps(FONT_SIZE)) dropdown.addOption(String(size), TEXTS.percent(size));
				dropdown.setValue(String(books.fontSize)).onChange(async (value) => {
					books.fontSize = withinLimits(Number(value), FONT_SIZE);
					await changed();
				});
			});

		new Setting(inside)
			.setName(TEXTS.settingsLineSpacing)
			.setDesc(TEXTS.settingsLineSpacingHelp)
			.addDropdown((dropdown) => {
				for (const spacing of allSteps(LINE_SPACING)) dropdown.addOption(String(spacing), TEXTS.lineSpacing(spacing));
				dropdown.setValue(String(books.lineSpacing)).onChange(async (value) => {
					books.lineSpacing = withinLimits(Number(value), LINE_SPACING);
					await changed();
				});
			});

		// Pages: grey while Move is on Scroll, like in the Aa panel (spec §6).
		const pages = new Setting(inside)
			.setName(TEXTS.settingsPages)
			.setDesc(TEXTS.settingsPagesHelp)
			.addDropdown((dropdown) =>
				dropdown
					.addOption("one", TEXTS.pagesOne)
					.addOption("two", TEXTS.pagesTwo)
					.setValue(books.pages)
					.onChange(async (value) => {
						books.pages = value === "one" ? "one" : "two";
						await changed();
					}),
			);
		pages.setDisabled(books.move === "scroll");

		// Stage 4.9 (spec §10): the colors on the words of your Excerpt notes, on or off.
		new Setting(inside)
			.setName(TEXTS.settingsHighlights)
			.setDesc(TEXTS.settingsHighlightsHelp)
			.addToggle((toggle) =>
				toggle.setValue(books.showHighlights).onChange(async (value) => {
					books.showHighlights = value;
					await changed();
				}),
			);
	}

	// Stage 2a, step 10: Comics, how every comic shows in Plain view (spec §8.3, §13). The same two
	// as a comic's Aa panel; open comics change at once. Direction isn't here: it belongs to each comic.
	private displayComics(containerEl: HTMLElement): void {
		const comics = this.plugin.settings.comics;
		const changed = async () => {
			await this.save();
			this.plugin.applyComicSettings();
		};
		this.subheading(containerEl, TEXTS.settingsComics, TEXTS.settingsComicsHelp);
		const inside = this.sublevel(containerEl);

		new Setting(inside)
			.setName(TEXTS.settingsPages)
			.setDesc(TEXTS.settingsComicPagesHelp)
			.addDropdown((dropdown) =>
				dropdown
					.addOption("one", TEXTS.pagesOne)
					.addOption("two", TEXTS.pagesTwo)
					.setValue(comics.pages)
					.onChange(async (value) => {
						comics.pages = value === "one" ? "one" : "two";
						await changed();
					}),
			);

		new Setting(inside)
			.setName(TEXTS.settingsFit)
			.setDesc(TEXTS.settingsFitHelp)
			.addDropdown((dropdown) =>
				dropdown
					.addOption("page", TEXTS.fitPage)
					.addOption("width", TEXTS.fitWidth)
					.setValue(comics.fit)
					.onChange(async (value) => {
						comics.fit = value === "width" ? "width" : "page";
						await changed();
					}),
			);
	}

	// Stage 4 (spec §4): Comics in the Reader, after ✨ Ask AI. The Engine fills in its Address and
	// Model (Other: empties them, for you to type); the Key may stay empty (Ollama needs none, Other
	// may). Box order and Answer shape show only for Other (stage 4.1). Every change is saved at once.
	private displayComicReader(containerEl: HTMLElement, place: SettingsPlace): void {
		const comics = this.plugin.settings.comics;
		const changed = () => this.save();

		// The help text: what is sent, to whom, the cost, where it's saved, how to delete it. It
		// changes with the Engine (step 2.5), so it is drawn again when you pick another one.
		const help = this.heading(containerEl, place, "comicReader");
		const showHelp = () => {
			help.empty();
			for (const line of TEXTS.settingsComicReaderHelp(comics.reader.engine)) {
				help.createDiv({ text: line, cls: "ob-reader-setting-paragraph" });
			}
		};
		showHelp();

		let address: TextComponent | null = null;
		let model: TextComponent | null = null;
		let key: SecretComponent | null = null;
		const otherLines: Setting[] = [];
		const showOtherLines = () => {
			for (const line of otherLines) line.settingEl.toggle(comics.reader.engine === "other");
		};
		new Setting(containerEl)
			.setName(TEXTS.settingsComicEngine)
			.setDesc(TEXTS.settingsComicEngineHelp)
			.addDropdown((dropdown) => {
				for (const id of ENGINE_IDS) dropdown.addOption(id, TEXTS.comicEngineNames[id]);
				dropdown.setValue(comics.reader.engine).onChange(async (value) => {
					const engine = ENGINE_IDS.find((id) => id === value) ?? "gemini";
					comics.reader = withEngine(comics.reader, engine);
					address?.setValue(comics.reader.apiAddress);
					model?.setValue(comics.reader.model);
					key?.setValue(comics.reader.secretName); // emptied for Other
					showHelp();
					showOtherLines();
					await changed();
				});
			});

		new Setting(containerEl)
			.setName(TEXTS.settingsApiAddress)
			.setDesc(TEXTS.settingsComicAddressHelp)
			.addText((text) => {
				address = text;
				text.setValue(comics.reader.apiAddress).onChange(async (value) => {
					comics.reader.apiAddress = value.trim();
					await changed();
				});
			});

		new Setting(containerEl)
			.setName(TEXTS.settingsModel)
			.setDesc(TEXTS.settingsComicModelHelp)
			.addText((text) => {
				model = text;
				text.setValue(comics.reader.model).onChange(async (value) => {
					comics.reader.model = value.trim();
					await changed();
				});
			});

		// Obsidian's own secret picker, as for Ask AI: only the secret's name is kept in data.json.
		new Setting(containerEl)
			.setName(TEXTS.settingsApiKey)
			.setDesc(TEXTS.settingsComicKeyHelp)
			.addComponent((el) => {
				key = new SecretComponent(this.plugin.app, el).setValue(comics.reader.secretName).onChange(async (name) => {
					comics.reader.secretName = (name ?? "").trim();
					await changed();
				});
				return key;
			});

		// Stage 4.1 (spec §5): Other's two choices, kept in data.json even while another engine is picked.
		otherLines.push(
			new Setting(containerEl)
				.setName(TEXTS.settingsComicBoxOrder)
				.setDesc(TEXTS.settingsComicBoxOrderHelp)
				.addDropdown((dropdown) =>
					dropdown
						.addOption("y-x", TEXTS.comicBoxOrderNames["y-x"])
						.addOption("x-y", TEXTS.comicBoxOrderNames["x-y"])
						.setValue(comics.reader.boxOrder)
						.onChange(async (value) => {
							comics.reader.boxOrder = value === "x-y" ? "x-y" : "y-x";
							await changed();
						}),
				),
			new Setting(containerEl)
				.setName(TEXTS.settingsComicAnswerShape)
				.setDesc(TEXTS.settingsComicAnswerShapeHelp)
				.addDropdown((dropdown) =>
					dropdown
						.addOption("schema", TEXTS.comicAnswerShapeNames.schema)
						.addOption("object", TEXTS.comicAnswerShapeNames.object)
						.setValue(comics.reader.answerShape)
						.onChange(async (value) => {
							comics.reader.answerShape = value === "object" ? "object" : "schema";
							await changed();
						}),
				),
		);
		showOtherLines();

		// "Test": reads a small picture with two Bubbles, drawn by Ob Reader (spec §4).
		const test = new Setting(containerEl).setName(TEXTS.settingsAskAiTest).setDesc(TEXTS.settingsComicTestHelp);
		const result = test.descEl.createDiv({ cls: "ob-reader-ask-test-result" });
		test.addButton((button) =>
			button.setButtonText(TEXTS.askAiTestButton).onClick(async () => {
				button.setDisabled(true);
				result.removeClass("is-problem", "is-ok");
				result.setText(TEXTS.comicReading);
				const answer = await this.plugin.testComicReader();
				button.setDisabled(false);
				if (answer.ok) {
					result.setText(TEXTS.comicTestWorks(answer.bubbles.map((bubble) => bubble.text)));
					result.addClass("is-ok");
				} else {
					result.setText(TEXTS.comicProblem(answer.problem));
					result.addClass("is-problem");
				}
			}),
		);

		// Stage 4.1 (spec §2): When a page is read. After Test, so the engine's own lines stay together.
		// It counts from the next page you open (the Reader looks at it each time).
		new Setting(containerEl)
			.setName(TEXTS.settingsComicReadWhen)
			.setDesc(TEXTS.settingsComicReadWhenHelp)
			.addDropdown((dropdown) => {
				for (const choice of READ_WHEN_CHOICES) dropdown.addOption(choice, TEXTS.comicReadWhenNames[choice]);
				dropdown.setValue(comics.reader.readWhen).onChange(async (value) => {
					comics.reader.readWhen = readWhenFrom(value);
					await changed();
				});
			});
	}

	// Step 16: the ✨ Ask AI settings (spec §6, §12).
	private displayAskAi(containerEl: HTMLElement, place: SettingsPlace): void {
		const askAi = this.plugin.settings.askAi;
		// Every change is saved at once, and the card redraws (the ✨ button may turn grey or not).
		const changed = async () => {
			await this.save();
			this.plugin.refreshWordCards();
		};

		this.heading(containerEl, place, "askAi", TEXTS.settingsAskAiHelp);

		new Setting(containerEl)
			.setName(TEXTS.settingsApiAddress)
			.setDesc(TEXTS.settingsApiAddressHelp)
			.addText((text) =>
				text
					.setPlaceholder(TEXTS.settingsApiAddressExample)
					.setValue(askAi.apiAddress)
					.onChange(async (value) => {
						askAi.apiAddress = value.trim();
						await changed();
					}),
			);

		// The key box is Obsidian's own secret picker (SecretComponent). You pick a secret or make a
		// new one, and type the key into Obsidian's box. Ob Reader only gets the secret's name
		// ("deepseek") and keeps only that in data.json. It reads the key when you click ✨ Ask AI.
		new Setting(containerEl)
			.setName(TEXTS.settingsApiKey)
			.setDesc(TEXTS.settingsApiKeyHelp)
			.addComponent((el) =>
				new SecretComponent(this.plugin.app, el).setValue(askAi.secretName).onChange(async (name) => {
					askAi.secretName = (name ?? "").trim();
					await changed();
				}),
			);

		new Setting(containerEl)
			.setName(TEXTS.settingsModel)
			.setDesc(TEXTS.settingsModelHelp)
			.addText((text) =>
				text
					.setPlaceholder(TEXTS.settingsModelExample)
					.setValue(askAi.model)
					.onChange(async (value) => {
						askAi.model = value.trim();
						await changed();
					}),
			);

		// "Test": asks about "run" in "They run a small shop." and shows the answer or the problem,
		// under the button's description, so you know your key works before you read.
		const test = new Setting(containerEl).setName(TEXTS.settingsAskAiTest).setDesc(TEXTS.settingsAskAiTestHelp);
		const result = test.descEl.createDiv({ cls: "ob-reader-ask-test-result" });
		test.addButton((button) =>
			button.setButtonText(TEXTS.askAiTestButton).onClick(async () => {
				button.setDisabled(true);
				result.removeClass("is-problem", "is-ok");
				result.setText(TEXTS.askAiTesting);
				// Stage 11 step 2: the test Word and sentence are English, so English's record goes with them.
				const answer = await this.plugin.askAi(TEST_WORD, TEST_SENTENCE, ENGLISH);
				button.setDisabled(false);
				if (answer.ok) {
					result.setText(TEXTS.askAiTestAnswer(TEST_WORD, answerMeaning(answer.answer)));
					result.addClass("is-ok"); // green: it works (red for a problem)
				} else {
					result.setText(TEXTS.askAiProblem(answer.problem));
					result.addClass("is-problem");
				}
			}),
		);
		// Stage 3 (spec §13.2): the "✨ Ask AI button" drop-down, after Test. It replaced v1's
		// "Show Ask AI" switch. Its description is the cost warning.
		new Setting(containerEl)
			.setName(TEXTS.settingsAskAiButton)
			.setDesc(TEXTS.settingsAskAiButtonHelp)
			.addDropdown((dropdown) => {
				for (const choice of ASK_AI_BUTTONS) dropdown.addOption(choice, TEXTS.askAiButtonNames[choice]);
				dropdown.setValue(askAi.button).onChange(async (value) => {
					askAi.button = ASK_AI_BUTTONS.find((choice) => choice === value) ?? "click";
					await changed();
				});
			});

		// Stage 3 (spec §13.1): "Send the book name to Ask AI", off at first (a privacy question).
		new Setting(containerEl)
			.setName(TEXTS.settingsSendBookName)
			.setDesc(TEXTS.settingsSendBookNameHelp)
			.addToggle((toggle) =>
				toggle.setValue(askAi.sendBookName).onChange(async (value) => {
					askAi.sendBookName = value;
					await changed();
				}),
			);

		// Stage 11 step 6 (the human's decision): ONE Meaning language for every book, any language of
		// the list. The kept answers are forgotten when it changes, so no answer in the old language shows.
		// A typing box with the list under it, as in the box that asks a book's language
		// (modals/language-modal.ts): pick a line, or type a whole name and leave the box.
		new Setting(containerEl)
			.setName(TEXTS.settingsMeaningLanguage)
			.setDesc(TEXTS.settingsMeaningLanguageHelp)
			.addText((text) => {
				const languages = this.plugin.languages;
				const shown = () => languages.labelOf(askAi.meaningLanguage);
				const choose = async (code: string) => {
					if (code === askAi.meaningLanguage) return;
					askAi.meaningLanguage = code;
					this.plugin.askAnswers.clear();
					this.plugin.translations.clear();
					await changed();
				};
				text.setValue(shown());
				// A click selects the name, so typing starts a new search.
				text.inputEl.addEventListener("focus", () => text.inputEl.select());
				new LanguageSuggest(this.plugin.app, text.inputEl, languages, (language) => void choose(language.code));
				// Leaving the box: a whole name typed counts; anything else goes back to the saved language.
				text.inputEl.addEventListener("blur", () => {
					const typed = languages.find(text.getValue());
					if (typed) void choose(typed.code);
					text.setValue(shown());
				});
			});

		// Stage 7 (spec §5): the two editable prompts, after "Send the book name". The JSON line isn't
		// in the Word-meaning box: Ob Reader adds it at the end by itself. Release 1.15.0: behind one foldable line.
		const prompts = this.fold(containerEl, "prompts", TEXTS.settingsPrompts, TEXTS.settingsPromptsHelp).inside;
		this.addPromptSetting(prompts, {
			name: TEXTS.settingsWordPrompt,
			help: [TEXTS.settingsWordPromptHelp, TEXTS.settingsPromptJsonNote],
			// Stage 11 step 6: the default has only placeholders, so it serves every book and Meaning language.
			defaultText: DEFAULT_WORD_PROMPT,
			saved: () => askAi.wordPrompt,
			save: (text) => (askAi.wordPrompt = text),
		});
		this.addPromptSetting(prompts, {
			name: TEXTS.settingsSentencePrompt,
			help: [TEXTS.settingsSentencePromptHelp],
			defaultText: DEFAULT_SENTENCE_PROMPT,
			saved: () => askAi.sentencePrompt,
			save: (text) => (askAi.sentencePrompt = text),
		});
	}

	// Stage 7 (spec §5.1, §5.4): one prompt: its name, help lines and "Reset to default" (恢复默认), then
	// a big box under them, the full width. The box shows your prompt, or the default when you saved
	// none. It's saved as you type; the default text, or an empty box, saves "" (empty = default), so
	// a better default in a later release reaches you. A change counts from the next ✨ or 🌐 click.
	private addPromptSetting(
		containerEl: HTMLElement,
		prompt: { name: string; help: string[]; defaultText: string; saved: () => string; save: (text: string) => void },
	): void {
		const shown = () => (prompt.saved() === "" ? prompt.defaultText : prompt.saved());
		const setting = new Setting(containerEl).setName(prompt.name);
		for (const line of prompt.help) setting.descEl.createDiv({ text: line });
		setting.settingEl.addClass("ob-reader-prompt-setting");
		const box = new TextAreaComponent(containerEl.createDiv({ cls: "ob-reader-prompt-box" }));
		box.inputEl.rows = 10;
		box.inputEl.spellcheck = false;
		box.setValue(shown()).onChange(async (value) => {
			prompt.save(promptToSave(value, prompt.defaultText));
			await this.save();
		});
		setting.addButton((button) =>
			button
				.setButtonText(TEXTS.settingsPromptReset)
				.onClick(async () => {
					prompt.save("");
					box.setValue(prompt.defaultText);
					await this.save();
				}),
		);
	}
}
