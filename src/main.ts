// Ob Reader: the main file. Obsidian starts the plugin from here.

// "import" (导入) borrows ready-made tools, from Obsidian and from our own files.
import { MarkdownView, Notice, Plugin, TAbstractFile, TFile, type ViewState, WorkspaceLeaf, getLanguage } from "obsidian";
import { ReaderView, VIEW_TYPE_READER } from "./views/reader-view";
import type { ReaderExtraKey, ReaderKey } from "./reader/reader-moving";
import { BOOK_FILE_EXTENSIONS, PLAIN_VIEW_EXTENSIONS, PlainView, VIEW_TYPE_PLAIN } from "./views/plain-view";
import { VIEW_TYPE_WORD_CARD, WordCardView } from "./views/word-card-view";
import { ObReaderSettings, ObReaderSettingTab, type SettingsDrawer, settingsFrom } from "./settings";
import { type ReviewVoices, reviewVoices } from "./review/question-kinds";
import { type Status, nextStatus } from "./words/statuses";
import { VocabularyFile } from "./words/vocabulary-file";
import type { BeforePicture, SavedSentence, VocabularyEntry } from "./words/vocabulary";
import { UndoList } from "./words/undo";
import { normalize, type HasWord } from "./words/tokenizer";
import { Dictionary, type DictionaryEntry } from "./words/dictionary";
import { dictionaryFileExists, downloadDictionary, loadDictionary } from "./words/dictionary-file";
import { type DictionaryState, stateBeforeReading, stateOf } from "./words/dictionary-download";
import type { ClickedWord } from "./words/sentences";
import { statusSavesSentence } from "./words/sentence-list";
import { ReadingLogFile } from "./records/reading-log-file";
import { WordChangesFile } from "./records/word-changes-file";
import type { WordChange } from "./records/word-changes";
import type { LogRow, SessionSnapshot } from "./records/reading-session";
import { VOCABULARY_FOLDER } from "./words/vocabulary-file";
import { type AskResult, needsAskAiUpgrade } from "./tools/ask-ai";
import { KeptAnswers, askKeyOf } from "./tools/ask-ai-memory";
import { askAi, askAiReady, translateSentence } from "./tools/ask-ai-request";
import { type TranslateState, translateKey } from "./tools/translate";
import { AnkiExportFile } from "./tools/anki-export-file";
import { needsVocabularyDataUpgrade } from "./records/vocabulary-data";
import { AUDIO_FOLDER, FileRecordsFile, SHELF_BOOKS_FOLDER } from "./records/file-records-file";
import { firstPlainViewTimes, shelfTime } from "./shelf/shelf";
import { type ReadRow, VIEWS, readingKind } from "./records/reading-log";
import { todayString } from "./words/vocabulary";
import { LANGUAGE_CODES, Languages, browserName, propertyLabel } from "./languages";
import { type LanguageBox, askLanguage } from "./modals/language-modal";
import { showReaderNotSupported } from "./modals/reader-language-modal";
import { bookLanguageLabel } from "./books/foliate";
import { comicLanguageLabel } from "./books/cbz-loader";
import { type DecodeResult, decodeText } from "./books/text-decode";
import { ShelfView, VIEW_TYPE_SHELF } from "./shelf/shelf-view";
import type { PagePart } from "./shelf/page-tabs";
import { CoversFile } from "./shelf/covers-file";
import { type BookReading, addUpReading, withOpenSessions } from "./shelf/shelf-numbers";
import { isBookPath } from "./records/last-view";
import {
	DICTIONARIES,
	type DictionaryPair,
	type DictionaryRecord,
	ENGLISH,
	type LanguageRecord,
	type MeaningLanguageRecord,
	READER_LANGUAGES,
	languageRecordFor,
	meaningLanguageOf,
} from "./language-records";
import { patchOpening } from "./views/last-view-patch";
import { patchBookLinks } from "./views/book-links";
import { askSync } from "./reader/sync-modal";
import { progressPercent } from "./books/plain-moving";
import { txtRule } from "./books/txt-book";
import { ICONS } from "./icons";
import { ComicTextFiles } from "./comics/comic-text-file";
import { PageTextFiles } from "./pdf/page-text-file";
import { OBSIDIAN_ENDINGS } from "./books/book-types";
import { PageTextDoor, PageTextView } from "./pdf/page-text-view";
import { PdfNotes } from "./pdf/pdf-notes";
import { PdfBookmarks } from "./pdf/pdf-bookmarks";
import { ReadAllPages } from "./comics/read-all-pages";
import { type PageResult, readPicture, testPicture } from "./comics/page-request";
import { type InterfaceLanguage, TEXTS, interfaceLanguageOf, useTextSet } from "./texts";
import { BookPlayer } from "./audio/book-player";
import { ListeningTracker } from "./audio/listening-session";
import { ReadAloud } from "./speech/read-aloud";
import { wordSpeech } from "./speech/speech-rules";
import { PdfOpen, isShelfPdf, pdfLanguageLabel } from "./pdf/pdf-open";
import { PdfReading } from "./pdf/pdf-reading";

// The Reading log's timer (计时器, step 14): every 15 seconds, each Reader checks for a
// 10-minute break, and the sessions going on are kept in data.json (in case of a crash).
const READING_TICK_MS = 15 * 1000;

// The Page Finish page was pressed on: its file, its first block, and in a book its Text (the
// Chapter or Part; stage 3, spec §12.4).
interface FinishedPage {
	path: string;
	block: number;
	text?: number;
}

// What Undo needs to put an action back (step 8, spec §7).
interface UndoAction {
	language: LanguageRecord; // stage 11 step 3: whose Vocabulary the Words are in
	picture: BeforePicture; // the before picture of the Words the action changed
	page: FinishedPage | null; // Finish page: the Page you were on
}

// Our plugin is a class (类): a blueprint for an object.
// "extends Plugin" means "Ob Reader is a kind of Obsidian plugin".
export default class ObReaderPlugin extends Plugin {
	// The settings from data.json (step 4). Loaded first, before anything else.
	settings: ObReaderSettings = settingsFrom(null);

	// The Vocabulary, in memory, and its file _Ob Reader/Vocabularies/English Vocabulary.csv (step 6;
	// the Vocabularies folder since stage 11 step 3a).
	// It gets the whole plugin (step 13): it keeps waiting clicks in the settings, and tells
	// the plugin when the file changed on disk.
	// Stage 11 step 3 (spec §4.2): one per language the Reader reads, by its code ("en"), each with its
	// own file ("German Vocabulary.csv"). All are read when Obsidian starts, as English's always was:
	// a Vocabulary not read yet would look empty, and its first save would write over the file.
	private vocabularies = new Map<string, VocabularyFile>(
		READER_LANGUAGES.map((language) => [language.code, new VocabularyFile(this, language)]),
	);
	// The Reading log, _Ob Reader/Reading log.csv (step 14).
	private readingLogFile = new ReadingLogFile(this);
	// Stage 11.5 (spec §3): Word changes, _Ob Reader/Word changes.csv. The Vocabularies tell it each
	// Status change and each Undo (words/vocabulary-file.ts).
	readonly wordChanges = new WordChangesFile(this);
	// Export for Anki, Anki export.csv in Downloads (step 17). Written only when you click the button.
	// Stage 11 step 3 (spec §4.2): one per language, by its code, each with its own file and deck.
	private ankiExportFiles = new Map<string, AnkiExportFile>(
		READER_LANGUAGES.map((language) => [language.code, new AnkiExportFile(this, language)]),
	);
	// Stage 2a: the File records and their Bookmarks, _Ob Reader/Files.json (spec §11).
	readonly fileRecords = new FileRecordsFile(this);
	// Stage 2b: the Shelf's cover pictures and EPUB titles, in the hidden _Ob Reader/.covers/ (spec §5).
	readonly covers = new CoversFile(this);
	// Stage 4: the Comic text files, _Ob Reader/Comic text/ (spec §7).
	readonly comicTexts = new ComicTextFiles(this);
	// Stage 4.7, step 4: the Page text files of Shelf PDFs, _Ob Reader/Page text/ (spec §7.3).
	readonly pageTexts = new PageTextFiles(this);
	// Stage 4, step 7: "Read all pages of this comic", one comic at a time.
	readonly readAllPages = new ReadAllPages(this); // stage 4.1: the Reader starts it too
	// Stage 4.5 (spec §2): the one player. It lives as long as Ob Reader, so 🎓 / ✕ don't stop it.
	readonly player = new BookPlayer(this);
	// Stage 5 (spec §2): the one speaker behind every 🔊. A playing book waits while it speaks.
	readonly readAloud = new ReadAloud({
		engine: window.speechSynthesis,
		newUtterance: (text) => new SpeechSynthesisUtterance(text),
		settings: () => this.settings.readAloud,
		player: this.player,
		failed: () => new Notice(TEXTS.readAloudFailed, this.settings.undoSeconds * 1000),
		later: (job, ms) => {
			const timer = window.setTimeout(job, ms);
			return () => window.clearTimeout(timer);
		},
	});
	// Stage 4.5, step 4 (spec §8): Listening time, fed by the player's "started / stopped playing".
	private listening = new ListeningTracker();
	// Stage 4.7, step 3 (spec §6): Reading time and your page in Shelf PDF tabs (pdf/pdf-reading.ts).
	private pdfReading: PdfReading | null = null;
	// Stage 4.7, step 4 (spec §7.1): the Page text button on Shelf PDF tabs, its command and its tab.
	private pageTextDoor: PageTextDoor | null = null;
	private pdfNotes: PdfNotes | null = null; // stage 4.8 step 3: 📝 in Shelf PDF tabs
	private pdfBookmarks: PdfBookmarks | null = null; // stage 4.8 step 4: 🔖 in Shelf PDF tabs
	// Stage 3.5 (spec §2): the interface language Ob Reader started with ("en" or "zh"): the text set
	// TEXTS points at. Chosen once in onload, right after data.json is read.
	interfaceLanguage: InterfaceLanguage = "en";
	// Stage 2a: every language, with its names on screen in the interface language (stage 3.5, spec
	// §2.2; before, Obsidian's language). Built from the browser's own knowledge (Intl) in onload,
	// after the interface language is chosen; never saved. (Made here at first, it would be made
	// before data.json is read.)
	languages: Languages = new Languages("en", browserName, []);

	// The Dictionaries (step 9; stage 11 step 2: one per Dictionary pair, by its pair, "en-zh"). A
	// pair is here once its file was read (or downloaded); until then it counts as empty.
	private dictionaries = new Map<DictionaryPair, Dictionary>();
	// For each pair: a promise (承诺) that's kept when its Dictionary is ready. Readers wait for it
	// (dictionaryReady) before they cut a Text into Words, because some Word rules ask the Dictionary.
	// A pair that isn't here was never asked for yet (loading only when needed, 按需加载).
	private dictionaryLoads = new Map<DictionaryPair, Promise<void>>();
	// Stage 3.5 (spec §9.1): what Settings → Dictionary shows for each pair (none = "missing"), and who
	// to tell when one changes. Stage 11.5 step 6: several can watch at once (Obsidian's Settings tab
	// and the Ob Reader page's ⚙ part: its Dictionary lines and its summary).
	private dictionaryStates = new Map<DictionaryPair, DictionaryState>();
	readonly dictionaryWatchers = new Set<() => void>();

	// Undo (step 8): every action you can still undo, and its message on screen
	// (the message, and its Undo button, so the button can turn grey).
	private undoList = new UndoList<UndoAction>();
	private undoMessages = new Map<number, { notice: Notice; button: HTMLButtonElement }>();

	// The 🎓 buttons we added to normal notes, so we can remove them when the plugin stops.
	private noteButtons = new Map<MarkdownView, HTMLElement>();

	// onload runs once, when Obsidian turns the plugin on.
	async onload() {
		// 0. Read data.json (if it exists yet), and add Ob Reader's page to Obsidian's Settings.
		const saved = (await this.loadData()) as { askAi?: unknown; vocabularyWords?: unknown; waitingClicks?: unknown } | null;
		this.settings = settingsFrom(saved);
		//    Stage 3.5 (spec §2): choose the text set now, before any view, command, ribbon icon or
		//    message is made. The Language box still understands names typed in Obsidian's language.
		this.interfaceLanguage = interfaceLanguageOf(this.settings.interfaceLanguage, getLanguage());
		useTextSet(this.interfaceLanguage);
		this.languages = new Languages(this.interfaceLanguage, browserName, LANGUAGE_CODES, getLanguage());
		//    Stage 3 (spec §13.2): v1's "Show Ask AI" became the "✨ Ask AI button". Save once now,
		//    so the old "show" leaves data.json at the first start.
		//    Stage 11 step 3 (spec §4.3): the same for the Vocabulary's part of data.json: its old shape
		//    (one number, clicks without a language) was read as English's; saved once in the new shape.
		if (needsAskAiUpgrade(saved?.askAi) || needsVocabularyDataUpgrade(saved)) await this.saveSettings();
		this.addSettingTab(new ObReaderSettingTab(this.app, this));
		//    Stage 2a: read Files.json (the Bookmarks), before any Reader or book opens. v1's Reader
		//    places move into it from data.json, once (spec §11.2).
		this.fileRecords.load();
		//    Stage 3 (spec §9): every book file opens in the view used last. The patch goes on now,
		//    right after Files.json is read, so the tabs Obsidian brings back follow it too.
		//    this.register takes it off again when Ob Reader stops (Hot-Reload: never wrapped twice).
		this.register(
			patchOpening({ reader: VIEW_TYPE_READER, plain: VIEW_TYPE_PLAIN }, (path) => this.fileRecords.viewToOpen(path)),
		);
		//    Stage 4.9 step 4: a click on a book's link in a note goes to the book's tab, or opens it
		//    beside the note.
		this.register(patchBookLinks(this));
		await this.fileRecords.moveReadingPlaces();
		this.app.workspace.onLayoutReady(() => this.fileRecords.watch());
		//    Read the Vocabulary (step 6), so Readers are colored from their first drawing.
		//    Stage 11 step 3: every language's, one after the other (a missing file = no Words yet).
		for (const vocabulary of this.vocabularies.values()) await vocabulary.load();
		//    Step 13: notice when a file changes on disk (Excel, a backup put back).
		this.app.workspace.onLayoutReady(() => this.vocabularies.forEach((vocabulary) => vocabulary.watch()));
		//    The Reading log (step 14): sessions left over from last time (Obsidian quit or
		//    crashed in the middle) become rows now, before any Reader opens.
		await this.readingLogFile.start();
		this.app.workspace.onLayoutReady(() => this.readingLogFile.watch());
		//    Stage 11.5: Word changes counts still waiting in data.json (Excel held the file) go in now.
		this.wordChanges.start();
		this.app.workspace.onLayoutReady(() => this.wordChanges.watch());
		//    Stage 2b: the upgrade, once (spec §13): books you'd started join the Shelf. It needs
		//    Files.json and the Reading log (read above), and must come before Plain view is
		//    registered below: a Plain view tab Obsidian puts back can only start after that, so its
		//    session never starts without the shelf group.
		await this.upgradeToShelf();
		this.startReadingLog();
		this.startPlayer();
		//    Start reading the Dictionary (step 9). We don't wait for it here, so Obsidian
		//    can go on starting. A Reader that opens now waits for it (see dictionaryReady).
		//    Stage 11 step 2 (spec §4.2): English's loads at start, as always; another language's
		//    the first time a Text in it opens in the Reader.
		void this.dictionaryReady(ENGLISH);
		//    Stage 11 step 4 (spec §3.3): for the others, only look whether their file is there, so
		//    Settings → Dictionary can say "✓ Downloaded" before they're read.
		void this.lookForDictionaryFiles();

		// Stage 2b: the Shelf page (spec §2). A 📚 icon in the left ribbon (功能区) and a command
		// (Ctrl+P) open it, in its own tab. (v1's 🎓 "hello" icon is gone.)
		this.registerView(VIEW_TYPE_SHELF, (leaf) => new ShelfView(leaf, this));
		this.addRibbonIcon(ICONS.shelf, TEXTS.openShelf, () => void this.openShelf());
		this.addCommand({ id: "open-shelf", name: TEXTS.openShelf, callback: () => void this.openShelf() });
		// Stage 11.5 step 4 (spec §5.2): the Ob Reader page at its Statistics part, or at Import.
		this.addCommand({ id: "open-statistics", name: TEXTS.openStatistics, callback: () => void this.openShelf("stats") });
		this.addCommand({ id: "import-books", name: TEXTS.importBooks, callback: () => void this.openShelf("import") });
		// Stage 5 step 2 (spec §7): the Ob Reader page at its Vocabulary part.
		this.addCommand({ id: "open-vocabulary", name: TEXTS.openVocabulary, callback: () => void this.openShelf("vocabulary") });
		// Stage 3 (spec §10): "Sync reading progress", like ⟳ in the Reader. Only while a Reader with a
		// book is in front (on a note it isn't in the list, so it does nothing).
		this.addCommand({
			id: "sync-reading-progress",
			name: TEXTS.syncCommand,
			checkCallback: (checking) => {
				const reader = this.app.workspace.getActiveViewOfType(ReaderView);
				if (!reader?.syncTarget()) return false;
				if (!checking) void this.syncReadingProgress(reader);
				return true;
			},
		});

		// Stage 4, step 7 (spec §5.1): "Read all pages of this comic", while a Reader with a comic is
		// the tab you used last (a hotkey can be set for it). One page after another, with Stop.
		this.addCommand({
			id: "read-all-comic-pages",
			name: TEXTS.comicReadAllCommand,
			checkCallback: (checking) => {
				const front = this.app.workspace.getMostRecentLeaf();
				const reader = front?.view instanceof ReaderView ? front.view : null;
				if (!reader?.hasComicOpen()) return false;
				if (!checking) reader.readAllPages(); // stage 4.1: from the page on screen
				return true;
			},
		});

		// Stage 7, step 3 (spec §6): "Translate the sentence", what 🌐 does, for a hotkey. Only while the
		// tab you used last is a Reader with a clicked Word, and "✨ Ask AI button" isn't Hide.
		this.addCommand({
			id: "translate-sentence",
			name: TEXTS.translateCommand,
			checkCallback: (checking) => {
				const front = this.app.workspace.getMostRecentLeaf();
				const clicked = front?.view instanceof ReaderView ? front.view.getClickedWord() : null;
				if (!clicked?.translate || this.settings.askAi.button === "hide") return false;
				if (!checking) void this.translateByCommand(clicked);
				return true;
			},
		});

		// Stage 4.5, step 3 (spec §7): three audio commands, with no keys set (you set your own hotkeys).
		// They act on the book playing now, else the book in the tab in front; else a short message.
		this.addCommand({ id: "audio-play-pause", name: TEXTS.audioCommandPlayPause, callback: () => this.audioCommand((book) => this.player.toggle(book)) });
		this.addCommand({ id: "audio-back", name: TEXTS.audioCommandBack, callback: () => this.audioCommand((book) => this.player.back(book)) });
		this.addCommand({ id: "audio-forward", name: TEXTS.audioCommandForward, callback: () => this.audioCommand((book) => this.player.forward(book)) });

		// Stage 4.7, step 2 (spec §5): a Shelf PDF with no language gets the language box when it opens.
		new PdfOpen(this);
		// Stage 4.7, step 3 (spec §6): Reading time and your page in Shelf PDFs (Obsidian's own PDF view).
		this.pdfReading = new PdfReading(this);
		// Stage 4.7, step 4 (spec §7): Page text for scanned pages: the button, the command, the split tab.
		this.pageTextDoor = new PageTextDoor(this);
		// Stage 4.8, step 3 (spec §3.2): 📝 in Shelf PDF tabs.
		this.pdfNotes = new PdfNotes(this);
		// Stage 4.8, steps 2 and 3 (spec §3): "New excerpt note from the selection", while the tab you
		// used last is Plain view with a book that has text (not a comic) or a Shelf PDF, or while the
		// Page text tab is the active one. Not in the Reader (spec §1).
		this.addCommand({
			id: "new-excerpt-note",
			name: TEXTS.newExcerptNoteCommand,
			checkCallback: (checking) => {
				const { workspace } = this.app;
				const pageText = workspace.getActiveViewOfType(PageTextView);
				if (pageText?.canMakeExcerpt()) {
					if (!checking) pageText.newExcerptNote();
					return true;
				}
				const leaf = workspace.getMostRecentLeaf();
				const view = leaf?.view;
				if (view instanceof PlainView && view.canMakeExcerpt()) {
					if (!checking) view.newExcerptNote();
					return true;
				}
				if (leaf && this.pdfNotes?.canMakeExcerpt(leaf)) {
					if (!checking) this.pdfNotes.newExcerptNote(leaf);
					return true;
				}
				return false;
			},
		});
		// Stage 4.8, step 4 (spec §6.2): 🔖 in Shelf PDF tabs (made after the Page text button, so it sits
		// left of it).
		this.pdfBookmarks = new PdfBookmarks(this);
		// Stage 4.8, step 4 (spec §6): "Add or remove a page bookmark" and "Show page bookmarks", while the
		// tab you used last is Plain view with a book shown, or a Shelf PDF. Not in the Reader (spec §1).
		this.addCommand({
			id: "page-bookmark",
			name: TEXTS.pageBookmarkCommand,
			checkCallback: (checking) => this.pageBookmarkCommand(checking, (plain) => plain.togglePageBookmark(), (leaf) => this.pdfBookmarks?.toggle(leaf)),
		});
		this.addCommand({
			id: "show-page-bookmarks",
			name: TEXTS.showPageBookmarksCommand,
			checkCallback: (checking) => this.pageBookmarkCommand(checking, (plain) => plain.showPageBookmarks(), (leaf) => this.pdfBookmarks?.showList(leaf)),
		});

		// 1. Tell Obsidian about our view: "when someone asks for an ob-reader-view,
		//    build a new ReaderView".
		//    The Reader gets "this" (the plugin), so it can read the settings.
		this.registerView(VIEW_TYPE_READER, (leaf) => new ReaderView(leaf, this));
		//    The same for our second view, the Word card in the right sidebar (step 5).
		this.registerView(VIEW_TYPE_WORD_CARD, (leaf) => new WordCardView(leaf, this));

		//    Stage 2a: Plain view, for book files (spec §2). It gets the plugin for the Books settings.
		this.registerView(VIEW_TYPE_PLAIN, (leaf) => new PlainView(leaf, this));

		// 2. Teach Obsidian our file types: every .epub, .cbz and .txt file opens in Plain view (stage 2a,
		//    spec §2). (In v1 a .txt opened in the Reader; now the Reader opens one only when you ask.)
		this.openFileTypes(PLAIN_VIEW_EXTENSIONS, VIEW_TYPE_PLAIN);

		// 3. Right-click a .md or .txt file → "Open in Ob Reader" (in a new tab).
		//    "file-menu" is the event Obsidian sends when it builds a file's right-click menu.
		//    Stage 2a: on a .txt it does what 🎓 does in Plain view (spec §10): the language first.
		//    Stage 2b (spec §14): a note follows the same rule.
		this.registerEvent(
			this.app.workspace.on("file-menu", (menu, file) => {
				if (!(file instanceof TFile)) return;
				if (isText(file)) {
					menu.addItem((item) =>
						item
							.setTitle(TEXTS.openInReader)
							.setIcon(ICONS.reader)
							.onClick(() => void this.openTextInReader(file, null)),
					);
				}
				//    Stage 2a: right-click a book file → "Change language…" (spec §9.4). Stage 2b: a note too.
				//    Stage 4.7 (spec §1, §5): a PDF only when it's on the Shelf (other PDFs get nothing new).
				if (PLAIN_VIEW_EXTENSIONS.includes(file.extension) || isNote(file) || isShelfPdf(this, file)) {
					menu.addItem((item) =>
						item
							.setTitle(TEXTS.changeLanguage)
							.setIcon(ICONS.language)
							.onClick(() => void this.changeLanguage(file)),
					);
				}
			}),
		);

		// 4. A 🎓 button at the top right of a note, only if the note has a File record (stage 2b,
		//    spec §14). "layout-change" is sent whenever tabs open, close or change; "file-open" when
		//    a tab shows another note.
		this.app.workspace.onLayoutReady(() => this.addNoteButtons());
		this.registerEvent(this.app.workspace.on("layout-change", () => this.addNoteButtons()));
		this.registerEvent(this.app.workspace.on("file-open", () => this.showNoteButtons()));

		// 5. Keep reading places right when a Text is renamed, moved or deleted.
		this.registerEvent(this.app.vault.on("rename", (file, oldPath) => this.onFileRenamed(file, oldPath)));
		this.registerEvent(this.app.vault.on("delete", (file) => this.onFileDeleted(file)));
		//    Stage 2b: a Shelf book's file changed (a new version of the book): the Shelf is drawn
		//    again, and its cover made again (spec §5.4). Stage 4.6 (spec §2.1, §4): its size is
		//    written again; another book file may be a grey book's file still being copied in.
		this.registerEvent(
			this.app.vault.on("modify", (file) => {
				if (!(file instanceof TFile)) return;
				if (this.fileRecords.isShelfBook(file.path)) {
					this.fileRecords.noteSize(file.path);
					this.shelfChanged();
				} else this.bringBackIfAway(file);
			}),
		);
		//    A file that appears (put back from the trash) gets its File record back. Only after
		//    Obsidian has started: while starting, it sends "create" for every file in the vault.
		//    Stage 4.6: first, at start, books Not in this vault whose file is back come back. (Here,
		//    at the end of the start, so the Reading log, covers and Comic texts are ready.)
		this.app.workspace.onLayoutReady(() => {
			this.awayAtStart();
			this.registerEvent(this.app.vault.on("create", (file) => this.onFileCreated(file)));
		});

		// 6. The Word card follows the tab in front (your choice in step 5):
		//    a Reader in front → the card is there; anything else → the card closes.
		//    (Stage 5 step 4: the Vocabulary page, once you clicked a Word there, has the card too.)
		//    "active-leaf-change" is sent when you click into another tab;
		//    "layout-change" also catches ✕ (the same tab turns back into a normal note).
		//    Wait until Obsidian has finished starting, so the Reader tabs exist.
		this.app.workspace.onLayoutReady(() => {
			this.registerEvent(this.app.workspace.on("active-leaf-change", (leaf) => this.followFrontTab(leaf)));
			this.registerEvent(this.app.workspace.on("layout-change", () => this.closeWordCardIfNotNeeded()));
			// Obsidian was closed with the card beside the Vocabulary page: it comes back with no Word on it.
			if (this.app.workspace.getMostRecentLeaf()?.view instanceof ShelfView) this.closeWordCardIfNotNeeded();
		});

		// Write a line in the developer console (控制台, Ctrl+Shift+I).
		// eslint-disable-next-line no-console -- we want to see this line (step 1 check)
		console.log(TEXTS.loadedLog);
	}

	// onunload runs when the plugin is turned off.
	// Obsidian removes most things by itself; the 🎓 buttons on notes we remove here.
	onunload() {
		// Stage 4, step 7: "Read all pages" starts no new page.
		this.readAllPages.stop();
		// Stage 5: 🔊 stops (before the player: it would tell a waiting book to go on).
		this.readAloud.close();
		// Stage 4.5: the sound stops, and the Audio place is saved (before Files.json is written below).
		this.player.close();
		// Step 14: reading sessions end, and their rows are written now.
		this.endAllReading();
		this.readingLogFile.close();
		// Stage 2b: the covers list is written, and the pictures in memory freed.
		this.covers.saveNow();
		this.covers.forget();
		this.noteButtons.forEach((button) => button.remove());
		this.noteButtons.clear();
		// Undo messages still on screen can't work any more: take them away.
		this.undoMessages.forEach(({ notice }) => notice.hide());
		this.undoMessages.clear();
		// A save still waiting (you clicked less than a moment ago)? Do it now. (Each language's.)
		this.vocabularies.forEach((vocabulary) => vocabulary.flush());
		// Step 13: stop trying again for Excel, and take its messages away.
		this.vocabularies.forEach((vocabulary) => vocabulary.close());
		// Stage 11.5: Word changes counts still waiting are written now; then the same as above.
		this.wordChanges.flush();
		this.wordChanges.close();
		// Step 17: stop waiting for Excel to let go of Anki export.csv.
		this.ankiExportFiles.forEach((ankiExportFile) => ankiExportFile.close());
		// Stage 2a: Bookmarks still waiting are saved now.
		this.fileRecords.close();
	}

	// --- The Reading log (step 14, spec §11) ---
	// Each Reader and each Plain view (stage 2a) keeps its own reading session (reader-view.ts,
	// plain-view.ts, reading-session.ts).
	// The plugin tells the Readers when the front tab or window changes, runs the timer, and
	// writes the rows of ended sessions into Reading log.csv (reading-log-file.ts).

	private startReadingLog(): void {
		// The timer: registerInterval stops it by itself when the plugin stops.
		this.registerInterval(window.setInterval(() => this.readingTick(), READING_TICK_MS));
		// You switched to another tab (or back), or a tab closed.
		this.registerEvent(this.app.workspace.on("active-leaf-change", () => this.readingFrontChanged()));
		this.registerEvent(this.app.workspace.on("layout-change", () => this.readingFrontChanged()));
		// Obsidian's window came to the front, or another program did (Excel, your browser…).
		// (A moment later, so the window really has, or has lost, the focus when the Readers ask.)
		const soon = () => window.setTimeout(() => this.readingFrontChanged(), 0);
		this.registerDomEvent(window, "focus", soon);
		this.registerDomEvent(window, "blur", soon);
		// Obsidian is quitting: end the sessions and write their rows. (Obsidian doesn't always
		// get to do this; then the sessions in data.json become rows at the next start.)
		this.registerEvent(
			this.app.workspace.on("quit", () => {
				this.endAllReading();
				this.player.saveNow(); // stage 4.5: the Audio place
				this.fileRecords.flush(); // stage 2a: Bookmarks still waiting
			}),
		);
	}

	// --- The player (stage 4.5, spec §2, §5) ---

	private startPlayer(): void {
		// Every 15 seconds while playing, the Audio place is saved (the Reading log's beat).
		this.registerInterval(window.setInterval(() => this.player.tick(), READING_TICK_MS));
		// Listening time (step 4, spec §8): the player says when a book starts or stops playing, with
		// Obsidian in front or not (the reading timer above checks the 10-minute pause).
		this.register(this.player.onPlayState((book) => this.playStateChanged(book)));
		// Closing a book's LAST tab pauses it (spec §2). Looked at a moment after the tabs change:
		// 🎓 / ✕ put a new view into the same tab, and the book must be found in it by then.
		let timer: number | null = null;
		const look = () => {
			if (timer !== null) window.clearTimeout(timer);
			timer = window.setTimeout(() => {
				timer = null;
				const open = this.openBookPaths();
				this.player.tabsChanged(open);
				// The listened book's last tab closed: its listening session ends now (spec §8).
				const listened = this.listening.bookPath;
				if (listened !== null && !open.has(listened)) this.logReading(this.listening.end(Date.now()));
			}, 500);
		};
		this.registerEvent(this.app.workspace.on("layout-change", look));
		this.registerEvent(this.app.workspace.on("file-open", look));
		this.register(() => {
			if (timer !== null) window.clearTimeout(timer);
		});
	}

	// A book started playing (its path), or nothing plays now (null): Listening time (step 4).
	private playStateChanged(book: string | null): void {
		const now = Date.now();
		if (book === null) {
			this.listening.stopped(now);
			return;
		}
		const language = readingKind(VIEWS.audio, this.fileRecords.languageOf(book) ?? "", this.languages);
		this.logReading(this.listening.started(now, book, language));
	}

	// An audio command (spec §7): on the book playing now, else the book with Audio in the tab in front.
	private audioCommand(act: (book: string) => void): void {
		const book = this.player.isPlaying() ? this.player.loadedBook() : this.frontAudioBook();
		if (book === null) {
			new Notice(TEXTS.audioCommandNoBook);
			return;
		}
		act(book);
	}

	// The book in the tab in front (the tab you used last), if it is a Reader or Plain view with Audio.
	private frontAudioBook(): string | null {
		const view = this.app.workspace.getMostRecentLeaf()?.view;
		if (!(view instanceof ReaderView || view instanceof PlainView) || !view.file) return null;
		return this.fileRecords.audioGroup(view.file.path) ? view.file.path : null;
	}

	// The files open in a Reader or Plain view tab now.
	private openBookPaths(): Set<string> {
		const paths = new Set<string>();
		for (const type of [VIEW_TYPE_READER, VIEW_TYPE_PLAIN]) {
			this.app.workspace.getLeavesOfType(type).forEach((leaf) => {
				const view = leaf.view;
				if ((view instanceof ReaderView || view instanceof PlainView) && view.file) paths.add(view.file.path);
			});
		}
		return paths;
	}

	// Every open Reader.
	private readers(): ReaderView[] {
		const views: ReaderView[] = [];
		this.app.workspace.getLeavesOfType(VIEW_TYPE_READER).forEach((leaf) => {
			if (leaf.view instanceof ReaderView) views.push(leaf.view);
		});
		return views;
	}

	// Every open view that keeps a reading session: each Reader, and each Plain view (stage 2a,
	// spec §12.5). Both have the same reading methods.
	private readingViews(): (ReaderView | PlainView)[] {
		const views: (ReaderView | PlainView)[] = this.readers();
		this.app.workspace.getLeavesOfType(VIEW_TYPE_PLAIN).forEach((leaf) => {
			if (leaf.view instanceof PlainView) views.push(leaf.view);
		});
		return views;
	}

	// The sessions going on now, in every Reader and Plain view, and the listening session (stage 4.5).
	private openSessions(): SessionSnapshot[] {
		return [
			...this.readingViews().map((view) => view.readingSnapshot()),
			...(this.pdfReading?.snapshots() ?? []), // stage 4.7: Shelf PDF tabs
			this.listening.snapshot(Date.now()),
		].filter((snapshot): snapshot is SessionSnapshot => snapshot !== null);
	}

	private readingFrontChanged(): void {
		for (const view of this.readingViews()) view.frontChanged();
		this.pdfReading?.frontChanged(); // stage 4.7
	}

	private readingTick(): void {
		for (const view of this.readingViews()) view.readingTick();
		this.pdfReading?.readingTick(); // stage 4.7
		this.logReading(this.listening.tick(Date.now())); // a 10-minute pause ends a listening session
		this.readingLogFile.keepOpenSessions(this.openSessions());
	}

	private endAllReading(): void {
		for (const view of this.readingViews()) view.endReading();
		this.pdfReading?.endAll(); // stage 4.7
		this.logReading(this.listening.end(Date.now())); // stage 4.5: quitting ends listening too
	}

	// A Reader says "these sessions ended": write their rows.
	logReading(rows: LogRow[]): void {
		this.readingLogFile.add(rows, this.openSessions());
	}

	// Stage 4, step 4: a Reader key pressed in the Word card goes to the Reader in front. false: no
	// Reader there, so the key does nothing here.
	pressReaderKey(key: ReaderKey): boolean {
		const front = this.app.workspace.getMostRecentLeaf();
		if (!(front?.view instanceof ReaderView)) return false;
		front.view.pressKey(key);
		return true;
	}

	// Release 1.11.1: ↑ ↓ Space Shift+Space Esc pressed in the Word card go to the Reader in front.
	// false: no Reader there, or nothing for the key to do in it (the key goes on as before).
	pressReaderExtraKey(key: ReaderExtraKey): boolean {
		const front = this.app.workspace.getMostRecentLeaf();
		if (!(front?.view instanceof ReaderView) || !front.view.pressExtraKey(key)) return false;
		front.view.noteActivity();
		return true;
	}

	// A click or scroll on the Word card counts for the Reader in front.
	noteReadingActivity(): void {
		const front = this.app.workspace.getMostRecentLeaf();
		if (front?.view instanceof ReaderView) front.view.noteActivity();
	}

	// --- The Shelf (stage 2b) ---

	// The upgrade, once (spec §13): every book file with a Plain view Bookmark joins the Shelf, with
	// its first Plain view row as its Date added. Its day goes into data.json, so it never runs again.
	private async upgradeToShelf(): Promise<void> {
		if (this.settings.shelfUpgraded !== undefined) return;
		const firstTimes = firstPlainViewTimes(this.readingLogFile.rows(), VIEWS.plainView);
		const joined = this.fileRecords.upgradeToShelf(firstTimes, shelfTime(new Date()));
		if (joined === null) return; // Files.json couldn't be read: the next start tries again
		this.settings.shelfUpgraded = todayString();
		await this.saveSettings();
		// It stays until you click it: it comes only once, while Obsidian is still starting.
		if (joined > 0) new Notice(TEXTS.shelfUpgraded(joined), 0);
	}

	// Open the Shelf page (spec §2). A Shelf tab that's already open is shown: never a second one.
	// Stage 11.5 step 4 (spec §5.2): the Ob Reader page, at one of its parts (the Shelf, unless a
	// command asks for Statistics or Import). An open page just switches to that part.
	async openShelf(part: PagePart = "shelf"): Promise<void> {
		const workspace = this.app.workspace;
		const leaf = workspace.getLeavesOfType(VIEW_TYPE_SHELF)[0] ?? workspace.getLeaf("tab");
		await leaf.setViewState({ type: VIEW_TYPE_SHELF, active: true, state: { part } });
		await workspace.revealLeaf(leaf);
	}

	// Each book's Reading time and Last read day, added up from the Reading log now: the rows in the
	// file, the rows waiting in data.json, and the sessions going on now (spec §11.2).
	shelfReading(): Map<string, BookReading> {
		return addUpReading(this.readingLogFile.rows(), this.openSessions());
	}

	// Stage 11.5 step 5: every Reading log row for the Statistics part, the same three kinds as the
	// Shelf's (the file, the rows waiting in data.json, the sessions going on now).
	statsRows(): ReadRow[] {
		return withOpenSessions(this.readingLogFile.rows(), this.openSessions());
	}

	// Stage 11.5 step 11 (spec §9.4): every language's saved Words, in the file's order, for the
	// Statistics Words card and (stage 5) the Vocabulary page.
	savedVocabularies(): { code: string; name: string; entries: VocabularyEntry[] }[] {
		return READER_LANGUAGES.map((language) => {
			const file = this.vocabularies.get(language.code);
			const entries = file ? file.vocabulary.allEntries() : [];
			const name = this.languages.find(language.code)?.ownName ?? language.code;
			return { code: language.code, name, entries };
		});
	}

	// The voices for a quick review's sound kinds (release 1.15.0, spec §10): of the languages you have Words
	// in, or, before your first Word, of every language the Reader reads.
	reviewVoices(): ReviewVoices {
		const all = this.savedVocabularies();
		const used = all.filter(({ entries }) => entries.length > 0);
		return reviewVoices(
			(used.length > 0 ? used : all).map(({ code, name }) => ({ name, hasVoice: this.readAloud.voiceOf(code) !== null })),
		);
	}

	// Stage 11.5 step 11 (spec §9.4): every Word changes row (disk + waiting counts in data.json).
	wordChangeRows(): WordChange[] {
		return this.wordChanges.rows();
	}

	// Stage 4.8 (spec §8.2): a book's default name, what the card always showed: an EPUB's own title
	// (read with its cover), else the file name without its ending.
	bookDefaultName(path: string): string {
		const name = path.slice(path.lastIndexOf("/") + 1);
		const dot = name.lastIndexOf(".");
		return this.covers.titleOf(path) ?? (dot > 0 ? name.slice(0, dot) : name);
	}

	// Stage 4.8 (spec §8.2): the name a book shows on its card, in the Title sort and search, and in
	// new notes: the Shown name you typed in Book details, else the default.
	shownNameOf(path: string): string {
		return this.fileRecords.shownName(path, this.bookDefaultName(path));
	}

	// Stage 11.5 step 6 (spec §8): a setting was changed in Obsidian's Settings tab or in the Ob Reader
	// page's ⚙ part ("from" = the drawer it was changed in). The page's ⚙ part updates its summaries,
	// or draws itself again if the change came from the other place.
	settingsChanged(from: SettingsDrawer): void {
		this.app.workspace.getLeavesOfType(VIEW_TYPE_SHELF).forEach((leaf) => {
			if (leaf.view instanceof ShelfView) leaf.view.settingsChanged(from);
		});
	}

	// Something the Shelf shows changed (a File record, a Reading log row): every Shelf tab is
	// drawn again, at most about once a second (shelf-view.ts).
	shelfChanged(): void {
		this.app.workspace.getLeavesOfType(VIEW_TYPE_SHELF).forEach((leaf) => {
			if (leaf.view instanceof ShelfView) leaf.view.drawSoon();
		});
		// Step 7: Plain view's Progress line shows a Finished day, or the button at the end (spec §10.3).
		this.app.workspace.getLeavesOfType(VIEW_TYPE_PLAIN).forEach((leaf) => {
			if (leaf.view instanceof PlainView) leaf.view.shelfChanged();
		});
		// Step 8: a File record changed, so a note may have one now (its 🎓 shows, spec §14).
		this.showNoteButtons();
		// Stage 4.7: a PDF open in a tab may have joined (or left) the Shelf.
		this.pdfReading?.look();
		this.pageTextDoor?.addButtons(); // stage 4.7 step 4: a PDF imported or removed
		this.pdfNotes?.look(); // stage 4.8 step 3
		this.pdfBookmarks?.look(); // stage 4.8 step 4: a PDF joined or left the Shelf, or its page bookmarks changed
	}

	// Stage 4.8 step 4: the two page bookmark commands act on the tab you used last: Plain view with a
	// book shown, or a Shelf PDF.
	private pageBookmarkCommand(checking: boolean, inPlain: (view: PlainView) => void, inPdf: (leaf: WorkspaceLeaf) => void): boolean {
		const leaf = this.app.workspace.getMostRecentLeaf();
		const view = leaf?.view;
		if (view instanceof PlainView && view.hasBookShown()) {
			if (!checking) inPlain(view);
			return true;
		}
		if (leaf && this.pdfBookmarks?.hasPdf(leaf)) {
			if (!checking) inPdf(leaf);
			return true;
		}
		return false;
	}

	// --- The Dictionary (step 9) ---

	// Stage 11 step 6: the Meaning language ✨ and 🌐 answer in (Settings → ✨ Ask AI), for every book.
	meaningLanguage(): MeaningLanguageRecord {
		return meaningLanguageOf(this.settings.askAi.meaningLanguage);
	}

	// Stage 11 step 2 (spec §4.1): the Language record of a Text in the Reader, from the language saved
	// in Files.json. The Reader opens only Texts in its languages; a Text with no language saved (or
	// one the Reader can't read, while it's still open) is read as English, as before stage 11.
	languageRecordOf(path: string): LanguageRecord {
		return languageRecordFor(this.fileRecords.languageOf(path)) ?? ENGLISH;
	}

	// Stage 5 step 4 (spec §6): the language of a clicked Word, the ONE place that decides it: the
	// Vocabulary page's Words bring their own; the Reader's have their Text's.
	languageOfClicked(clicked: ClickedWord): LanguageRecord {
		return languageRecordFor(clicked.fromList?.language) ?? this.languageRecordOf(clicked.textPath);
	}

	// A promise that's kept when this language's Dictionary is ready (stage 11 step 2: one per pair).
	// The first call starts reading the file; later calls wait for the same reading.
	dictionaryReady(language: LanguageRecord): Promise<void> {
		const record = language.dictionary;
		let loading = this.dictionaryLoads.get(record.pair);
		if (!loading) {
			loading = this.loadDictionary(record);
			this.dictionaryLoads.set(record.pair, loading);
		}
		return loading;
	}

	// Read a pair's file (dictionary-en-zh.tsv), and write in the console how long it took (for step 9's check).
	private async loadDictionary(record: DictionaryRecord): Promise<void> {
		const started = Date.now();
		const dictionary = await loadDictionary(this, record);
		this.dictionaries.set(record.pair, dictionary);
		this.setDictionaryState(record, stateOf(dictionary.size));
		// eslint-disable-next-line no-console -- we want to see this line (step 9 check)
		console.log(TEXTS.dictionaryReadyLog(TEXTS.dictionaryPairNames[record.pair], dictionary.size, Date.now() - started));
	}

	// Stage 11 step 4 (spec §3.3): at start, each pair that isn't being read gets "✓ Downloaded" when
	// its file is there (else it stays "✗ Not downloaded"). A pair read or downloaded meanwhile keeps
	// its own state.
	private async lookForDictionaryFiles(): Promise<void> {
		for (const record of DICTIONARIES) {
			if (this.dictionaryLoads.has(record.pair)) continue;
			const state = stateBeforeReading(await dictionaryFileExists(this, record));
			if (!this.dictionaryStates.has(record.pair)) this.setDictionaryState(record, state);
		}
	}

	// Stage 3.5 (spec §9.1): the Download button in Settings → Dictionary, for one pair. One download
	// at a time per pair. When it worked, the new Dictionary is used at once (no restart) and an open
	// Word card redraws; when it failed, the old Dictionary stays as it was.
	async downloadDictionary(record: DictionaryRecord): Promise<void> {
		if (this.dictionaryStateOf(record).kind === "downloading") return;
		// Never swap while a reading of the file is still going on. (A pair never read isn't read now:
		// the download brings it.)
		await this.dictionaryLoads.get(record.pair);
		this.setDictionaryState(record, { kind: "downloading", megabytes: record.megabytes });
		const result = await downloadDictionary(this, record);
		if ("failure" in result) {
			this.setDictionaryState(record, { kind: "failed", failure: result.failure });
			return;
		}
		this.dictionaries.set(record.pair, result.dictionary);
		this.dictionaryLoads.set(record.pair, Promise.resolve()); // it's ready: no reading of the file later
		this.setDictionaryState(record, { kind: "downloaded", words: result.dictionary.size });
		this.refreshWordCards();
	}

	// What Settings → Dictionary shows for this pair.
	dictionaryStateOf(record: DictionaryRecord): DictionaryState {
		return this.dictionaryStates.get(record.pair) ?? { kind: "missing" };
	}

	// Is there a Dictionary with words for this pair (read, or downloaded, or its file there but not
	// read yet)? Settings names its button by it ("Download again").
	hasDictionary(record: DictionaryRecord): boolean {
		return this.dictionaryOf(record).size > 0 || this.dictionaryStateOf(record).kind === "on-disk";
	}

	private setDictionaryState(record: DictionaryRecord, state: DictionaryState): void {
		this.dictionaryStates.set(record.pair, state);
		this.dictionaryWatchers.forEach((watcher) => watcher());
	}

	// A pair's Dictionary in memory; empty while it isn't read yet.
	private dictionaryOf(record: DictionaryRecord): Dictionary {
		return this.dictionaries.get(record.pair) ?? EMPTY_DICTIONARY;
	}

	// "Is this Word in this language's Dictionary?" The Readers give this to the tokenizer (spec §8).
	// (It gives back an arrow function (箭头函数), so it still works when handed to another file.)
	hasWordIn(language: LanguageRecord): HasWord {
		return (word) => this.dictionaryOf(language.dictionary).has(word);
	}

	// Everything this language's Dictionary says about a Word, for the Word card. null = not in it.
	lookUp(word: string, language: LanguageRecord): DictionaryEntry | null {
		return this.dictionaryOf(language.dictionary).lookup(word);
	}

	// --- Export for Anki (step 17, spec §10) ---

	// The "Export for Anki" button in Settings comes here. The Words come from memory (with the
	// clicks not saved yet), and the phonetics from the Dictionary now, so it waits for it.
	// Stage 11 step 3 (spec §4.2): each language has its own file, from its own Vocabulary and
	// Dictionary. Step 4 (the human's choice): only the language chosen in the drop-down beside the
	// button is exported ("Anki export German.csv").
	async exportForAnki(language: LanguageRecord): Promise<void> {
		const ankiExportFile = this.ankiExportFiles.get(language.code);
		if (!ankiExportFile) return; // never: there's one for each language the Reader reads
		await this.dictionaryReady(language);
		ankiExportFile.export(
			() => {
				const vocabulary = this.vocabularyOf(language).vocabulary; // read again at each try
				return vocabulary.words().flatMap((word) => vocabulary.entryOf(word) ?? []);
			},
			(word) => this.lookUp(word, language)?.phonetic ?? "",
		);
	}

	// --- ✨ Ask AI (step 16, spec §6) ---
	// The card and the Test button in Settings come here. ask-ai-request.ts does the asking.

	// Is Ask AI set up (address, model name, and a secret that exists)? Not → the ✨ button is grey.
	askAiReady(): boolean {
		return askAiReady(this.app, this.settings.askAi);
	}

	// Ask for the one meaning of this Word that fits this sentence. Never throws.
	// The Test button in Settings comes here directly: it never sends a book name (spec §13.1), and
	// it uses your Word-meaning prompt too (stage 7 spec §5.4). "context": for {context}; none = the sentence.
	// "language" (stage 11 step 2): the Text's Language record.
	askAi(
		word: string,
		sentence: string,
		language: LanguageRecord,
		bookName: string | null = null,
		context: string = sentence,
	): Promise<AskResult> {
		return askAi(this.app, this.settings.askAi, language, word, sentence, bookName, context);
	}

	// Stage 4 (spec §4): Settings → Comics in the Reader → Test. Reads the small built-in picture.
	async testComicReader(): Promise<PageResult> {
		try {
			return await readPicture(this.app, this.settings.comics.reader, await testPicture(), ENGLISH.askAiName); // English bubbles
		} catch (error) {
			console.warn("Ob Reader couldn't draw the test picture", error);
			return { ok: false, problem: { kind: "strange-reply" } };
		}
	}

	// Stage 3 (spec §13.4): what happened for each Word + sentence asked about, kept until Obsidian
	// closes (in memory only), so the card shows it again after a tab switch without paying again.
	readonly askAnswers = new KeptAnswers();

	// Ask about the Word on the card (✨, ↻, or asking by itself), keep the answer, and tell the
	// cards. With "Send the book name to Ask AI" on, the book's name goes with it.
	async askAboutWord(clicked: ClickedWord): Promise<void> {
		const key = askKeyOf(clicked);
		this.askAnswers.set(key, { kind: "asking" });
		this.askChanged(key);
		// Stage 5 step 4 (spec §6): a Word of the Vocabulary page without a Sentence has no book, and it's
		// asked about alone, as its row writes it ("Haus").
		const hasText = clicked.textPath !== "";
		const bookName = hasText && this.settings.askAi.sendBookName ? this.bookNameOf(clicked.textPath) : null;
		const word = clicked.sentence === "" ? clicked.written : clicked.word;
		// Stage 7 (spec §5.4): {context} is the Reader's paragraph (a comic: the page's Bubbles), or the sentence.
		const context = clicked.translate?.context ?? clicked.sentence;
		const result = await this.askAi(word, clicked.sentence, this.languageOfClicked(clicked), bookName, context);
		this.askAnswers.set(key, result.ok ? { kind: "answer", answer: result.answer } : { kind: "problem", problem: result.problem });
		this.askChanged(key);
	}

	// Stage 7 (spec §3.3): the 🌐 translations, kept by sentence + context until Obsidian closes (in
	// memory only, up to 1,000), so another Word in the same sentence, or a tab switch, shows it again
	// without paying again.
	readonly translations = new KeptAnswers<TranslateState>();

	// Translate the card's sentence (🌐 or ↻), keep the translation, and tell the cards. With "Send
	// the book name to Ask AI" on, the book's name goes with it. Nothing without the Reader's text.
	async translateClicked(clicked: ClickedWord): Promise<void> {
		const translate = clicked.translate;
		if (!translate) return;
		const key = translateKey(translate.sentence, translate.context);
		this.translations.set(key, { kind: "asking" });
		this.translationChanged(key);
		const bookName = this.settings.askAi.sendBookName ? this.bookNameOf(clicked.textPath) : null;
		const result = await translateSentence(
			this.app,
			this.settings.askAi,
			this.languageOfClicked(clicked),
			clicked.word,
			translate.sentence,
			translate.context,
			bookName,
		);
		this.translations.set(key, result.ok ? { kind: "answer", text: result.text } : { kind: "problem", problem: result.problem });
		this.translationChanged(key);
	}

	// The "Translate the sentence" command (spec §6): the Word card opens if it's closed; not set up →
	// the set-up message; a translation kept or on its way → nothing (asking again is ↻ only).
	private async translateByCommand(clicked: ClickedWord): Promise<void> {
		const card = await this.openWordCard();
		if (!this.askAiReady()) {
			this.showAskAiSetUpHelp();
			return;
		}
		card?.translateByCommand(clicked);
	}

	// Redraw the card only if it shows this sentence + context (as askChanged).
	private translationChanged(key: string): void {
		this.app.workspace.getLeavesOfType(VIEW_TYPE_WORD_CARD).forEach((leaf) => {
			if (leaf.view instanceof WordCardView) leaf.view.translationChanged(key);
		});
	}

	// The name sent with "Send the book name to Ask AI" (spec §13.1): the name the Reader shows,
	// the book's title (the Shelf's rule) or the file's or note's name. Never the folder path.
	private bookNameOf(path: string): string {
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_READER)) {
			if (leaf.view instanceof ReaderView && leaf.view.file?.path === path) return leaf.view.bookName();
		}
		return this.bookDefaultName(path); // no Reader open on it (a Word of the Vocabulary page): the same name
	}

	// Redraw the card only if it shows this Word + sentence (a redraw would empty a box you type in).
	private askChanged(key: string): void {
		this.app.workspace.getLeavesOfType(VIEW_TYPE_WORD_CARD).forEach((leaf) => {
			if (leaf.view instanceof WordCardView) leaf.view.askChanged(key);
		});
	}

	// You clicked the grey ✨ button: say how to set it up, and that it can be hidden.
	showAskAiSetUpHelp(): void {
		new Notice(TEXTS.askAiSetUpHelp, this.settings.undoSeconds * 1000);
	}

	// Stage 5: what a grey 🔊 says: "This computer has no German voice. Add one in Windows: …".
	noVoiceHelp(code: string): string {
		return TEXTS.readAloudNoVoice(browserName(code, this.interfaceLanguage) ?? code);
	}

	// Redraw the Word card (after the exam labels or ✨ Ask AI settings changed).
	refreshWordCards(): void {
		this.app.workspace.getLeavesOfType(VIEW_TYPE_WORD_CARD).forEach((leaf) => {
			if (leaf.view instanceof WordCardView) leaf.view.refresh();
		});
	}

	// --- Statuses and the Vocabulary (step 6) ---
	// Stage 11 step 3 (spec §4.2): every question about a Word names its language, the open Text's
	// (the Reader: its own "language"; the Word card: languageOfClicked(clicked)), because the
	// same spelling can be two Words ("die" in English and in German). Each language has its own
	// Vocabulary file.

	// This language's Vocabulary. There's one for every language the Reader reads (made with the
	// plugin, read in onload); languageRecordOf only gives those.
	private vocabularyOf(language: LanguageRecord): VocabularyFile {
		const vocabulary = this.vocabularies.get(language.code);
		if (!vocabulary) throw new Error(`Ob Reader has no Vocabulary for "${language.code}"`);
		return vocabulary;
	}

	// The Status of a Word: from its language's Vocabulary, or New if it isn't saved.
	statusOf(word: string, language: LanguageRecord): Status {
		return this.vocabularyOf(language).statusOf(word);
	}

	// A Word was asked in a quick review (release 1.15.0): today is its "Last reviewed" day.
	markReviewed(word: string, language: LanguageRecord): void {
		this.vocabularyOf(language).markReviewed(word);
	}

	// The Word card says "this Word now has this Status". Save it (the file follows a moment
	// later), then repaint the Word and the Count bar in every open Reader, and redraw the card.
	// Picking New on a saved Word removes it at once, and shows the Undo message (step 8).
	// "clicked" is the Word on the card and where you met it: the first save of a New Word
	// also saves that sentence, as Sentence 1 (step 10, spec §5.3).
	// Since step 12 (your choice C), a saved Word with no Sentences that you move to Learning 1–3
	// also gets that sentence (see statusSavesSentence in sentence-list.ts).
	setStatus(word: string, status: Status, language: LanguageRecord, clicked: ClickedWord | null = null): void {
		const vocabulary = this.vocabularyOf(language);
		// Read these BEFORE the Status changes.
		const sentenceCount = vocabulary.sentencesOf(word).length;
		const savesSentence = statusSavesSentence(vocabulary.statusOf(word), status, sentenceCount, clicked?.fromList !== undefined);
		// Before a saved Word is removed, take its before picture: its whole row and its place.
		const picture = status === "new" ? vocabulary.takePicture([word]) : null;
		if (!vocabulary.setStatus(word, status)) return;
		if (savesSentence) this.saveSentence(word, clicked, language);
		this.wordChanged(word, language);
		if (picture) this.offerUndo(TEXTS.removedMessage(word), { language, picture, page: null });
	}

	// --- Meanings (step 10, spec §5.3) ---

	// The Meanings saved with a Word, in the order you picked them. [] for a New Word.
	meaningsOf(word: string, language: LanguageRecord): string[] {
		return this.vocabularyOf(language).meaningsOf(word);
	}

	// A meaning button was clicked ("vt. 经营"). Not picked yet → save it; picked (✓) → un-pick it.
	// (The card's Word is in the language of the Text you clicked it in.)
	pickMeaning(clicked: ClickedWord, meaning: string): void {
		const language = this.languageOfClicked(clicked);
		if (this.meaningsOf(clicked.word, language).includes(meaning)) {
			this.removeMeaning(clicked.word, meaning, language);
			return;
		}
		this.saveMeaning(clicked, meaning);
	}

	// You typed a Meaning and pressed Enter. It's saved exactly as typed (only the spaces
	// around it are taken away).
	// Returns false when nothing was saved (an empty box, or the Word already has it).
	addTypedMeaning(clicked: ClickedWord, typed: string): boolean {
		const meaning = typed.trim();
		return meaning !== "" && this.saveMeaning(clicked, meaning);
	}

	// × next to a typed Meaning.
	removeMeaning(word: string, meaning: string, language: LanguageRecord): void {
		if (this.vocabularyOf(language).removeMeaning(word, meaning)) this.wordChanged(word, language);
	}

	// Save a Meaning. A New Word is saved first, as Learning 1, with the sentence you clicked it
	// in. A saved Word keeps its Status. No message: the yellow Word, the ✓ and the lit
	// Learning 1 button already say it was saved (your choice in step 10).
	// Returns false when nothing changed (the Word already had this Meaning).
	private saveMeaning(clicked: ClickedWord, meaning: string): boolean {
		const word = clicked.word;
		const language = this.languageOfClicked(clicked);
		const vocabulary = this.vocabularyOf(language);
		const wasNew = vocabulary.statusOf(word) === "new";
		if (wasNew) {
			vocabulary.setStatus(word, "learning-1");
			this.saveSentence(word, clicked, language);
		}
		const added = vocabulary.addMeaning(word, meaning);
		if (!wasNew && !added) return false;
		this.wordChanged(word, language);
		return true;
	}

	// The first save of a Word from the card: the sentence you clicked it in becomes Sentence 1,
	// next to its Text (spec §5.3). Finish page doesn't come here, so its Words get no Sentence.
	// (addSentence never saves an empty one: a Word of the Vocabulary page may have none.)
	private saveSentence(word: string, clicked: ClickedWord | null, language: LanguageRecord): void {
		if (!clicked || clicked.word !== normalize(word)) return;
		this.vocabularyOf(language).addSentence(word, { sentence: clicked.sentence, text: clicked.textPath });
	}

	// --- Sentences (step 12, spec §5.4) ---

	// The Sentences saved with a Word, oldest first. [] for a New Word.
	sentencesOf(word: string, language: LanguageRecord): SavedSentence[] {
		return this.vocabularyOf(language).sentencesOf(word);
	}

	// "+ Add this sentence": save the sentence you're reading now, with its Text.
	// (The card only shows the button when it can be added: not saved yet, fewer than 5.)
	addThisSentence(clicked: ClickedWord): void {
		const saved = { sentence: clicked.sentence, text: clicked.textPath };
		const language = this.languageOfClicked(clicked);
		if (this.vocabularyOf(language).addSentence(clicked.word, saved)) this.wordChanged(clicked.word, language);
	}

	// × on a Sentence: delete it at once, then the Undo message (spec §7). Undo puts the
	// Word's row back as it was, so the Sentence comes back in its own place.
	removeSentence(word: string, index: number, language: LanguageRecord): void {
		const vocabulary = this.vocabularyOf(language);
		const picture = vocabulary.takePicture([word]);
		if (!vocabulary.removeSentence(word, index)) return;
		this.wordChanged(word, language);
		this.offerUndo(TEXTS.sentenceDeletedMessage(normalize(word)), { language, picture, page: null });
	}

	// A Word changed (its Status, Meanings or Sentences).
	// - The safe rule (step 8): an older Undo that covers this Word turns grey, because it
	//   would bring the Word back wrong (and lose the new Meaning).
	// - Every open Reader repaints its Words, Count bar and Finish button, and the card redraws.
	// (Stage 11 step 3: only Undo buttons of the same language; English "die" isn't German "die".)
	private wordChanged(word: string, language: LanguageRecord): void {
		this.greyOut(this.undoList.touch(language.code, [normalize(word)]));
		this.statusesChanged();
	}

	// A language's file changed on disk (step 13: you saved it in Excel, or put a backup back), and
	// these Words look different now. Like wordChanged: older Undo buttons for them turn grey
	// (they'd bring back an old row), and everything repaints.
	vocabularyChangedOnDisk(language: LanguageRecord, words: string[]): void {
		this.greyOut(this.undoList.touch(language.code, words));
		this.statusesChanged();
	}

	// Finish page (step 8, spec §3.4): the Reader says "mark these New Words Known".
	// "page" is where you were, so Undo can bring you back to it. "language": the Reader's Text's.
	// (The Reader turns the Page itself, after this.)
	finishPage(words: string[], page: FinishedPage, language: LanguageRecord): void {
		this.setStatuses(words.map((word) => [word, "known"]), language, TEXTS.finishedMessage(words.length), page);
	}

	// "Move up" on a quick review's end page (release 1.15.0, spec §8): each Word gets its next Status.
	moveWordsUp(words: readonly string[], language: LanguageRecord): void {
		const changes = words.flatMap((word): [string, Status][] => {
			const next = nextStatus(this.statusOf(word, language));
			return next === null ? [] : [[word, next]];
		});
		this.setStatuses(changes, language, TEXTS.reviewMovedUp(changes.length), null);
	}

	// Several Words get a new Status in ONE action: one before picture, one message, one Undo. Each change is
	// counted in Word changes. (Finish page, and a quick review's Move up.)
	private setStatuses(changes: [string, Status][], language: LanguageRecord, message: string, page: FinishedPage | null): void {
		if (changes.length === 0) return;
		const vocabulary = this.vocabularyOf(language);
		const picture = vocabulary.takePicture(changes.map(([word]) => word));
		for (const [word, status] of changes) vocabulary.setStatus(word, status);
		this.statusesChanged();
		this.offerUndo(message, { language, picture, page });
	}

	// Statuses changed: repaint every open Reader (Words, Count bar, Finish button), the card, and
	// (stage 5 step 3) the Vocabulary page's rows.
	private statusesChanged(): void {
		this.app.workspace.getLeavesOfType(VIEW_TYPE_READER).forEach((leaf) => {
			if (leaf.view instanceof ReaderView) leaf.view.repaintStatuses();
		});
		this.app.workspace.getLeavesOfType(VIEW_TYPE_WORD_CARD).forEach((leaf) => {
			if (leaf.view instanceof WordCardView) leaf.view.refresh();
		});
		this.app.workspace.getLeavesOfType(VIEW_TYPE_SHELF).forEach((leaf) => {
			if (leaf.view instanceof ShelfView) leaf.view.statusesChanged();
		});
	}

	// --- The Undo message (step 8, spec §7) ---

	// Show a message with an Undo button, for the time set in Settings (5 seconds at first).
	// Messages stack (your choice): Obsidian puts each new one under the others, and each
	// stays until its own time is up. Each Undo undoes its own action, but an older Undo
	// turns grey when a newer action changed one of its Words (see undo.ts).
	private offerUndo(message: string, action: UndoAction): void {
		const { id, blocked } = this.undoList.offer(
			action,
			action.language.code,
			action.picture.rows.map((row) => row.word),
		);
		this.greyOut(blocked);

		const time = this.settings.undoSeconds * 1000; // in milliseconds
		// A "fragment" (片段) is a few pieces of page put together: the text, then the button.
		const fragment = document.createDocumentFragment();
		fragment.createSpan({ text: message });
		const button = fragment.createEl("button", { text: TEXTS.undo, cls: "ob-reader-undo-button" });
		// The click also reaches the message itself, and Obsidian closes a clicked message.
		button.addEventListener("click", () => this.undo(id));
		const notice = new Notice(fragment, time);
		// A class (类) so styles.css can lay the message out: text on the left, Undo on the right.
		notice.messageEl.addClass("ob-reader-undo-notice");
		this.undoMessages.set(id, { notice, button });
		// When the time is up, the message goes away by itself, and its action can't be undone.
		window.setTimeout(() => {
			this.undoList.forget(id);
			this.undoMessages.delete(id);
		}, time);
	}

	// The safe rule: these messages' Undo buttons turn grey and stop working.
	// The message itself stays until its time is up, so you can still read it.
	private greyOut(ids: number[]): void {
		for (const id of ids) {
			const message = this.undoMessages.get(id);
			if (!message) continue;
			message.button.disabled = true;
			message.button.setAttr("aria-label", TEXTS.undoBlocked);
		}
	}

	// Undo was clicked: put the before picture back (the file is saved a moment later),
	// repaint everything, and after Finish page go back to the Page you were on.
	private undo(id: number): void {
		this.undoMessages.delete(id);
		const action = this.undoList.take(id);
		if (!action) return; // can't be undone: a newer change touched its Words, or its time was up
		this.vocabularyOf(action.language).putBack(action.picture);
		this.statusesChanged();
		if (action.page) this.goBackToPage(action.page);
	}

	// Show the Page with this block again in every Reader that has this Text open,
	// and remember it as your reading place (also when the Reader was closed).
	// Stage 3 (spec §12.4): in a book ("text" set) the Reader saves the book's Bookmark itself; a
	// block number alone would mean nothing there.
	private goBackToPage({ path, block, text }: FinishedPage): void {
		this.app.workspace.getLeavesOfType(VIEW_TYPE_READER).forEach((leaf) => {
			if (leaf.view instanceof ReaderView && leaf.view.file?.path === path) leaf.view.showPageWithBlock(block, text);
		});
		if (text === undefined) this.setReadingPlace(path, block);
	}

	// --- The Word card (step 5) ---
	// The plugin is the messenger between the two views: the Reader calls these,
	// and they find the card in the right sidebar.

	// Show the Word card in the right sidebar. If there is no card (you closed it),
	// make a new one. If the sidebar is folded away, open it.
	async openWordCard(): Promise<WordCardView | null> {
		const leaf = await this.app.workspace.ensureSideLeaf(VIEW_TYPE_WORD_CARD, "right", { reveal: true });
		// Obsidian waits to build a sidebar tab until it's needed ("deferred", 延迟). Build it now.
		await leaf.loadIfDeferred();
		return leaf.view instanceof WordCardView ? leaf.view : null;
	}

	// The Reader says "this Word was clicked": show it on the card.
	// (null = no Word yet: the card shows "Click any word in the Text to look it up.")
	// "clicked" also says which sentence and Text you clicked it in (step 10).
	// "byClick": you clicked the Word in the Text (true), or the card came back with the Word you
	// clicked last when its Reader came to the front (false). Only a click may ask by itself (§13.3).
	// Stage 5 step 4: the Vocabulary page says the same about a Word in its list.
	async showWordCard(clicked: ClickedWord | null, byClick = false): Promise<void> {
		// Stage 5 (spec §2.3): "Read a Word aloud when you click it". No voice for its language: silence.
		if (clicked && byClick && this.settings.readAloud.onClick) {
			this.readAloud.speak(wordSpeech(clicked, this.languageOfClicked(clicked).code));
		}
		// The Reader waits for its Dictionary before it shows a Text; the Vocabulary page's list doesn't,
		// so the card waits here (a moment, the first time only), else it would say "not in the Dictionary".
		if (clicked?.fromList) await this.dictionaryReady(this.languageOfClicked(clicked));
		const card = await this.openWordCard();
		card?.showWord(clicked, byClick);
	}

	// Does the tab in front (in the middle of the window, not a sidebar) have a Word card beside it, and
	// which Word is on it? null: no card there.
	// - A Reader: always (clicked: null = no Word yet, the card shows its help line).
	// - The Ob Reader page's Vocabulary part (stage 5 step 4, spec §6): once you clicked a Word there.
	// (Clicking inside a sidebar doesn't count: getMostRecentLeaf skips the sidebars.)
	private frontCard(): { clicked: ClickedWord | null } | null {
		const view = this.app.workspace.getMostRecentLeaf()?.view;
		if (view instanceof ReaderView) return { clicked: view.getClickedWord() };
		const clicked = view instanceof ShelfView ? view.getClickedWord() : null;
		return clicked ? { clicked } : null;
	}

	// You clicked into another tab. One with a Word card (frontCard)? Bring the card back, with the Word
	// you clicked last there. Anything else? Close the card.
	// "leaf" is the tab or panel you clicked into.
	private followFrontTab(leaf: WorkspaceLeaf | null): void {
		// A click into a sidebar (such as the Word card itself) doesn't change the tab in
		// front, so there's nothing to do. Redrawing the card here would replace the button
		// you are pressing, and the click would be lost (fixed in step 6).
		const root = leaf?.getRoot();
		if (root === this.app.workspace.leftSplit || root === this.app.workspace.rightSplit) return;

		this.followFront();
	}

	private followFront(): void {
		const card = this.frontCard();
		if (card) void this.showWordCard(card.clicked);
		else this.closeWordCard();
	}

	// Stage 5 step 4: the Ob Reader page shows another of its parts. The tab in front is the same one, so
	// Obsidian sends no event for the card. (Not in front? Then the card belongs to another tab.)
	pagePartChanged(leaf: WorkspaceLeaf): void {
		if (this.app.workspace.getMostRecentLeaf() === leaf) this.followFront();
	}

	// The tab in front has no card beside it: close the card. The sidebar itself stays as it is.
	private closeWordCardIfNotNeeded(): void {
		if (this.frontCard() === null) this.closeWordCard();
	}

	private closeWordCard(): void {
		this.app.workspace.detachLeavesOfType(VIEW_TYPE_WORD_CARD);
	}

	// --- Settings and reading places (step 4; stage 2a: the Reader's Bookmark, in Files.json) ---

	// Write the settings to data.json.
	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	// Where did you stop in this Text? (The number of the first block on your Page; 0 = the start.)
	getReadingPlace(path: string): number {
		return this.fileRecords.readerPlace(path);
	}

	// Saved in memory now, and in Files.json a few seconds later.
	setReadingPlace(path: string, blockIndex: number): void {
		this.fileRecords.setReaderPlace(path, blockIndex);
	}

	// Draw every open Reader again (after a setting changed).
	redrawReaders(): void {
		this.app.workspace.getLeavesOfType(VIEW_TYPE_READER).forEach((leaf) => {
			if (leaf.view instanceof ReaderView) void leaf.view.redraw();
		});
	}

	// Stage 5 step 5a: ☰ was opened or closed in a book, in a tab with room for it on the left: the
	// next book opens the same way (tabs already open stay as they are).
	async rememberContentsOpen(open: boolean): Promise<void> {
		if (this.settings.contentsOpen === open) return;
		this.settings.contentsOpen = open;
		await this.saveSettings();
	}

	// Its line was dragged: this width from now on (another open tab takes it when ☰ opens there again).
	async rememberContentsWidth(width: number): Promise<void> {
		this.settings.contentsWidth = width;
		await this.saveSettings();
	}

	// Stage 2a: every open book in Plain view takes the Books settings again (after a change).
	applyBookSettings(): void {
		this.app.workspace.getLeavesOfType(VIEW_TYPE_PLAIN).forEach((leaf) => {
			if (leaf.view instanceof PlainView) leaf.view.applyBookSettings();
		});
		this.pdfNotes?.applySettings(); // stage 4.9: "Show highlights" counts for PDFs too
		this.pdfBookmarks?.applySettings();
	}

	// Stage 2a, step 10: every open comic in Plain view takes the Comics settings again (after a change).
	applyComicSettings(): void {
		this.app.workspace.getLeavesOfType(VIEW_TYPE_PLAIN).forEach((leaf) => {
			if (leaf.view instanceof PlainView) leaf.view.applyComicSettings();
		});
	}

	// Stage 2a, step 10: you changed a comic's direction (spec §8.3). Saved in its File record at once;
	// every tab showing that comic opens it again in the new direction.
	setComicDirection(path: string, direction: "ltr" | "rtl"): void {
		this.fileRecords.setDirection(path, direction);
		this.app.workspace.getLeavesOfType(VIEW_TYPE_PLAIN).forEach((leaf) => {
			if (leaf.view instanceof PlainView) leaf.view.directionSaved(path);
		});
	}

	// Stage 2a: a .txt file's text, read in its encoding (spec §7.1): UTF-8, or the old encoding of
	// its language. Plain view and the Reader both read a .txt with this one function, so the Reader
	// reads an old GBK file too. The file itself is never changed.
	async readTxt(file: TFile): Promise<DecodeResult> {
		return decodeText(await this.app.vault.readBinary(file), this.fileRecords.languageOf(file.path));
	}

	// --- Each book's language (stage 2a, spec §9) ---

	// What the language box starts with: the saved language ("de" → "Deutsch (German)"), else the
	// file's own label (an EPUB's dc:language, a comic's ComicInfo.xml <LanguageISO>), else nothing.
	// (A .txt starts empty.)
	async languageToFill(file: TFile): Promise<string> {
		const saved = this.fileRecords.languageOf(file.path);
		if (saved !== undefined) return this.languages.labelOf(saved);
		// Stage 2b (spec §14): a note's "language:" property (属性), read from Obsidian's metadata
		// cache (元数据缓存). Ob Reader never writes into the note.
		if (isNote(file)) {
			const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
			return this.languages.fromLabel(propertyLabel(frontmatter?.language));
		}
		if (file.extension === "pdf") return this.languages.fromLabel(await pdfLanguageLabel(this, file));
		if (file.extension !== "epub" && file.extension !== "cbz") return "";
		try {
			// A comic: only its ComicInfo.xml is read from the disk (release 1.8.1, read by pieces).
			const label =
				file.extension === "cbz"
					? await comicLanguageLabel(this.app, file)
					: await bookLanguageLabel(await this.app.vault.readBinary(file), file.name);
			return this.languages.fromLabel(label);
		} catch (error) {
			console.warn("Ob Reader couldn't read the book's language label", error);
			return "";
		}
	}

	// Save a book file's language (its code, or a name not found, as typed). A Plain view that's
	// waiting for it ("Choose this book's language to open it.") opens the book now, and a .txt
	// that's open in Plain view is read again with it (spec §9.4).
	setLanguage(path: string, language: string): void {
		this.fileRecords.setLanguage(path, language);
		this.app.workspace.getLeavesOfType(VIEW_TYPE_PLAIN).forEach((leaf) => {
			if (leaf.view instanceof PlainView) leaf.view.languageSaved(path);
		});
		this.pdfReading?.languageSaved(path); // stage 4.7: a Shelf PDF's session, as Plain view's
	}

	// Right-click → "Change language…": the same box, filled in, with [Cancel] [Save] (spec §9.4).
	// On a file never opened, Save makes its File record, with just the language.
	// A Plain view session going on in that file ends, its row with the old language (spec §12.5).
	// Stage 2b: the Shelf card's menu uses it too (spec §8.1).
	async changeLanguage(file: TFile): Promise<void> {
		const filled = await this.languageToFill(file);
		const box = askLanguage(this.app, this.languages, { kind: "change", fileName: file.name, filled, note: isNote(file) });
		const answer = await box.answer;
		if (answer !== null) this.setLanguage(file.path, answer);
	}

	// The language box the first time a book file opens (Plain view, and 🎓 on a .txt, 2a spec §9.1).
	// Stage 2b (spec §7.6): a book file not on the Shelf gets the "☐ Add to the Shelf" line; ticked
	// and answered, the book joins the Shelf now (before its language is saved and it opens, so its
	// first Plain view session counts). A note (spec §14) never gets the line. Stage 4.7 (spec §5): nor
	// a PDF (only Shelf PDFs are asked; a PDF joins the Shelf only through Import).
	firstLanguageBox(file: TFile, filled: string): LanguageBox {
		const shelfLine = PLAIN_VIEW_EXTENSIONS.includes(file.extension) && !this.fileRecords.isShelfBook(file.path);
		const question = { kind: "open" as const, fileName: file.name, filled, shelfLine, note: isNote(file) };
		const box = askLanguage(this.app, this.languages, question);
		const answer = box.answer.then((language) => {
			if (language !== null && shelfLine && box.addToShelf()) {
				this.fileRecords.addToShelf([file.path], shelfTime(new Date()));
			}
			return language;
		});
		return { ...box, answer };
	}

	// A file (or a folder) was renamed or moved. "rename" is the event (事件) Obsidian sends for it.
	// - Sentences (step 12): the Text next to each Sentence from it follows, in the CSV.
	// - Its File record (its Bookmarks, stage 2a) moves with it.
	// - The Reading log (step 14): its File column, and the session going on in its Reader.
	// - Stage 4, step 7: a comic's Comic text file (the "comic" path inside it; spec §7).
	// (A deleted Text needs nothing: its Sentences stay in the CSV, because they're saved as text.)
	private onFileRenamed(file: TAbstractFile, oldPath: string): void {
		this.followRename(file, oldPath);
	}

	// Everything that follows a file from "oldPath" to its path now: a rename or move inside Obsidian,
	// and (stage 4.6, spec §4) a book Not in this vault whose file came back somewhere else.
	private followRename(file: TAbstractFile, oldPath: string): void {
		// Only Texts, book files and folders: not Ob Reader's own files (its safe saves rename a
		// .tmp file). Book files too, for Plain view's rows (stage 2a).
		const isOwnFile = isOwnPath(oldPath);
		const logged = (f: TFile) => isText(f) || BOOK_FILE_EXTENSIONS.includes(f.extension);
		if (!isOwnFile && (!(file instanceof TFile) || logged(file))) {
			this.readingLogFile.renameFile(oldPath, file.path);
			for (const view of this.readingViews()) view.readingTextRenamed(oldPath, file.path);
			this.pdfReading?.renamed(oldPath, file.path); // stage 4.7: a Shelf PDF's session
			this.listening.rename(oldPath, file.path); // stage 4.5: the listening session's book
		}

		// Stage 11 step 3: a Text's Sentences can be in any language's Vocabulary (its language may have
		// changed since), so each one follows the rename.
		let sentencesMoved = false;
		for (const vocabulary of this.vocabularies.values()) {
			if (vocabulary.renameText(oldPath, file.path).length > 0) sentencesMoved = true;
		}
		if (sentencesMoved) this.refreshWordCards();
		// The Word on the card remembers where you clicked it: that Text has a new path now too.
		this.app.workspace.getLeavesOfType(VIEW_TYPE_WORD_CARD).forEach((leaf) => {
			if (leaf.view instanceof WordCardView) leaf.view.textRenamed(oldPath, file.path);
		});
		// The book chosen on the Vocabulary page too (stage 5 step 5).
		this.app.workspace.getLeavesOfType(VIEW_TYPE_SHELF).forEach((leaf) => {
			if (leaf.view instanceof ShelfView) leaf.view.textRenamed(oldPath, file.path);
		});

		if (!isOwnFile) {
			this.fileRecords.renamed(oldPath, file.path);
			this.player.renamed(oldPath, file.path); // stage 4.5: the book or file playing
			// Stage 2b: its cover and EPUB title follow (spec §5.3).
			void this.covers.renamed(oldPath, file.path);
			// Stage 4, step 7 (spec §7): a comic's Comic text file follows (the path inside it).
			if (!(file instanceof TFile) || file.extension.toLowerCase() === "cbz") this.comicTexts.renamed(oldPath, file.path);
			// Stage 4.7, step 4 (spec §7.3): a PDF's Page text file follows (the "book" path inside it).
			if (!(file instanceof TFile) || OBSIDIAN_ENDINGS.includes(file.extension.toLowerCase())) this.pageTexts.renamed(oldPath, file.path);
		}
	}

	// A file (or a folder) was deleted: its File records are kept 30 days, with the day (spec §11.4).
	private onFileDeleted(file: TAbstractFile): void {
		if (!isOwnPath(file.path)) this.fileRecords.deleted(file.path);
	}

	// A file appeared: if it was deleted less than 30 days ago, its File record is back.
	// Stage 4.6 (spec §4): or a book Not in this vault comes back, found by its name and size.
	private onFileCreated(file: TAbstractFile): void {
		if (!(file instanceof TFile) || isOwnPath(file.path)) return;
		this.fileRecords.created(file.path);
		this.bringBackIfAway(file);
	}

	// --- Books Not in this vault coming back (stage 4.6, spec §4, §5) ---

	// Is this book file a grey book's file (the same name and size, shelf/away.ts)? Then the book is
	// back. Returns true when it came back. Used at start, on "create", on "modify" (a big file
	// still being copied in), and by Import → From your computer….
	bringBackIfAway(file: TFile): boolean {
		if (isOwnPath(file.path) || !BOOK_FILE_EXTENSIONS.includes(file.extension)) return false;
		const oldPath = this.fileRecords.awayMatch(file.path, file.stat.size);
		if (oldPath === null) return false;
		this.bringBack(file, oldPath);
		return true;
	}

	// The grey book at "oldPath" is back as "file" (found by itself, or picked with "Find the file…"):
	// handled like a rename (its record, Reading log rows, cover, Comic text, Audio, the player), then
	// its "deletedOn" and Where-is-it note go. A small record already at the new path (a quick look in
	// Plain view) is replaced by the grey book's (renameRecords writes over it).
	bringBack(file: TFile, oldPath: string): void {
		const title = this.shownNameOf(oldPath);
		this.followRename(file, oldPath);
		this.fileRecords.cameBack(file.path);
		new Notice(TEXTS.backOnShelf(title));
	}

	// At start, after the 30-day tidy (spec §2.1, §4): every Shelf book's size is written, and every
	// book file that isn't a Shelf book is matched against the grey books.
	private awayAtStart(): void {
		this.fileRecords.noteAllSizes();
		if (this.fileRecords.awayBooks().length === 0) return;
		for (const file of this.app.vault.getFiles()) {
			if (this.fileRecords.awayBooks().length === 0) return;
			this.bringBackIfAway(file);
		}
	}

	// Tell Obsidian: files with these endings open in this view.
	private openFileTypes(extensions: readonly string[], viewType: string): void {
		try {
			this.registerExtensions([...extensions], viewType);
		} catch (error) {
			// This only fails if another plugin already opens these files.
			new Notice(TEXTS.fileTypeTaken(extensions));
			console.error(error);
		}
	}

	// Show a file in the Reader, in the given tab (leaf). "swap": the tab already shows this book in
	// Plain view, and only the view changes (no new step in the tab's history, spec §9).
	private async openInReader(file: TFile, leaf: WorkspaceLeaf, swap: boolean): Promise<void> {
		const viewState = { type: VIEW_TYPE_READER, state: { file: file.path }, active: true };
		await leaf.setViewState(swap ? withoutHistoryStep(viewState) : viewState);
	}

	// Stage 3 (spec §9, §11.2): ✕ in the Reader on a book file, or the card menu's "Open in Plain view".
	// Plain view becomes the view used last (saved first, so the patch agrees), then the book opens in
	// Plain view, at its own Bookmark: in "leaf" (✕: the same tab, swapped without a history step), or
	// in a new tab (null).
	async openInPlainView(file: TFile, leaf: WorkspaceLeaf | null): Promise<void> {
		this.fileRecords.setLastView(file.path, "plain");
		const viewState = { type: VIEW_TYPE_PLAIN, state: { file: file.path }, active: true };
		if (leaf) await leaf.setViewState(withoutHistoryStep(viewState));
		else await this.app.workspace.getLeaf("tab").setViewState(viewState);
	}

	// Stage 3 (spec §10): "Sync reading progress" in this Reader: the box asks first; Sync moves Plain
	// view's Bookmark to the start of the Reader's Chapter (a .txt with its stamps as it is now), says
	// so, and a Plain view tab of the same book opens there at once. You stay in the Reader. No
	// Reading log rows.
	// Stage 4 (spec §11.2): in a comic, Plain view's comic Bookmark gets the Reader's page itself.
	async syncReadingProgress(reader: ReaderView): Promise<void> {
		const sync = reader.syncTarget();
		if (!sync) return;
		const { file } = sync;
		const now = this.fileRecords.plainViewBookmark(file.path);
		const nowFraction = now?.fraction;
		const targetLine =
			sync.kind === "comic"
				? TEXTS.syncComicTarget(sync.place.page, progressPercent(sync.place.fraction, sync.place.atEnd))
				: TEXTS.syncTarget(sync.target.name, progressPercent(sync.target.start.fraction, false));
		const yes = await askSync(this.app, {
			targetLine,
			nowPercent: nowFraction === undefined ? null : progressPercent(nowFraction, now?.atEnd === true),
		});
		if (!yes) return;
		if (sync.kind === "comic") {
			this.fileRecords.syncComicPlace(file.path, sync.place);
			new Notice(TEXTS.syncComicDone(sync.place.page));
		} else {
			const stamps =
				file.extension === "txt"
					? { rule: txtRule(this.fileRecords.languageOf(file.path) ?? ""), size: file.stat.size, changed: file.stat.mtime }
					: undefined;
			this.fileRecords.setPlainViewStart(file.path, { ...sync.target.start, ...(stamps ? { stamps } : {}) });
			new Notice(TEXTS.syncDone(sync.target.name));
		}
		this.app.workspace.getLeavesOfType(VIEW_TYPE_PLAIN).forEach((leaf) => {
			if (leaf.view instanceof PlainView && leaf.view.file === file) leaf.view.openAtBookmark();
		});
		this.shelfChanged();
	}

	// 🎓 on a .txt (stage 2a, spec §10): in Plain view's tab header, or right-click → "Open in Ob Reader".
	// Stage 2b (spec §14): a note follows the same rule, from its own 🎓 or right-click.
	// One rule for all:
	// - the language box first, if the file's language was never asked (closed without an answer:
	//   nothing happens);
	// - a language the Reader reads (stage 11 step 2: it has a Language record; before, English) → the
	//   Reader, at the Reader's own Bookmark (Plain view's Bookmark doesn't move);
	//   stage 3 (spec §9): a book file saves the Reader as its view used last first;
	// - any other language → the "not supported" box, and the file stays (or opens) in Plain view;
	//   a note stays (or opens) as a note.
	// "leaf": the tab to use (Plain view's or the note's own tab), or null for a new tab (right-click).
	async openTextInReader(file: TFile, leaf: WorkspaceLeaf | null): Promise<void> {
		let language = this.fileRecords.languageOf(file.path);
		if (language === undefined) {
			const filled = await this.languageToFill(file);
			const answer = await this.firstLanguageBox(file, filled).answer;
			if (answer === null) return;
			this.setLanguage(file.path, answer);
			language = answer;
		}
		// The language by its own name ("Deutsch"); a name not found, as it was typed.
		const languageName = this.languages.find(language)?.ownName ?? language;
		const readable = languageRecordFor(language) !== undefined;
		if (isNote(file) && !readable) {
			// Right-click on a note that isn't the one in front: it opens, as a note, in a new tab.
			const inFront = this.app.workspace.getActiveViewOfType(MarkdownView)?.file === file;
			if (leaf === null && !inFront) await this.app.workspace.getLeaf("tab").openFile(file);
			showReaderNotSupported(this.app, languageName, true);
			return;
		}
		const tab = leaf ?? this.app.workspace.getLeaf("tab");
		if (readable) {
			const book = isBookPath(file.path);
			if (book) this.fileRecords.setLastView(file.path, "reader");
			// 🎓 in Plain view swaps the view in its own tab; a note keeps v1's history step (✕ = Back).
			await this.openInReader(file, tab, book && tab.view instanceof PlainView && tab.view.file === file);
			return;
		}
		if (!(tab.view instanceof PlainView && tab.view.file === file)) {
			await tab.setViewState({ type: VIEW_TYPE_PLAIN, state: { file: file.path }, active: true });
		}
		showReaderNotSupported(this.app, languageName);
	}

	// Look at every open tab. Each normal note without a 🎓 button gets one (shown or hidden below).
	private addNoteButtons(): void {
		// Forget buttons whose note was closed.
		this.noteButtons.forEach((button, view) => {
			if (!button.isConnected) this.noteButtons.delete(view);
		});

		this.app.workspace.iterateAllLeaves((leaf) => {
			const view = leaf.view;
			if (!(view instanceof MarkdownView) || this.noteButtons.has(view)) return;
			const button = view.addAction(ICONS.reader, TEXTS.openInReader, () => {
				// Open the note in the Reader, in this same tab (its language first, stage 2b).
				if (view.file) void this.openTextInReader(view.file, view.leaf);
			});
			this.noteButtons.set(view, button);
		});
		this.showNoteButtons();
	}

	// Stage 2b (spec §14): 🎓 shows only on a note that has a File record (opened in the Reader
	// before, or given a language). A shopping list or a diary has none. A note in a language the
	// Reader can't read (stage 11 step 2: no Language record; before, not English) has none either (the
	// human's choice in step 8), and right-click → "Change language…" → English brings 🎓 back.
	private showNoteButtons(): void {
		this.noteButtons.forEach((button, view) => {
			const path = view.file?.path;
			const language = path === undefined ? undefined : this.fileRecords.languageOf(path);
			const readable = language === undefined || languageRecordFor(language) !== undefined;
			button.toggle(path !== undefined && this.fileRecords.hasRecord(path) && readable);
		});
	}
}

// Is this one of Ob Reader's own files (the _Ob Reader folder)? Their safe saves rename .tmp files.
// Stage 2b (spec §9.1): books copied into _Ob Reader/Books/ are your books, not Ob Reader's own
// files, so they're followed like any other. Stage 4.5: so are sound files copied into _Ob Reader/Audio/.
function isOwnPath(path: string): boolean {
	if (isInside(path, SHELF_BOOKS_FOLDER) || isInside(path, AUDIO_FOLDER)) return false;
	return isInside(path, VOCABULARY_FOLDER);
}

// A pair's Dictionary before its file is read: no words (stage 11 step 2).
const EMPTY_DICTIONARY = new Dictionary();

// Is "path" this file or folder, or inside it?
function isInside(path: string, folder: string): boolean {
	return path === folder || path.startsWith(folder + "/");
}

// Stage 3 (spec §9): 🎓 and ✕ swap a book's view inside its tab without a new step in the tab's
// history, so ← Back goes to what you had before the book. "popstate" is a private Obsidian flag
// (not in its documented API); Kanban and Excalidraw use it for their own switch. If Obsidian ever
// stops reading it, the only change is one extra history step.
function withoutHistoryStep(viewState: ViewState): ViewState {
	return Object.assign({ popstate: true }, viewState);
}

// Is this file a note (a Markdown file)?
function isNote(file: TFile): boolean {
	return file.extension === "md";
}

// Is this file a Text the Reader can open?
function isText(file: TFile): boolean {
	return file.extension === "md" || file.extension === "txt";
}
