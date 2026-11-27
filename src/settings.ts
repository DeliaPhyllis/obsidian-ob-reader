// Settings (设置): what Ob Reader remembers, and its page in Obsidian's Settings.
//
// Obsidian saves a plugin's settings in its own file:
//   .obsidian/plugins/ob-reader/data.json
// saveData() writes that file and loadData() reads it. It's plain text (JSON),
// so you can open it in a text editor and look.

import { App, PluginSettingTab, Setting } from "obsidian";
import type ObReaderPlugin from "./main";
import { TEXTS } from "./texts";
import { type Change, changesFrom } from "./merge";
import { type ReadingLogData, readingLogDataFrom } from "./reading-log";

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

// Everything in data.json.
export interface ObReaderSettings {
	pageSize: PageSize;
	undoSeconds: number; // step 8: the "Message time" setting (step 13)
	examLabels: boolean; // step 9: grey exam labels on the Word card (spec §5.1, §12)
	// Where you stopped in each Text: the file's path → the number of the first block
	// (paragraph) on your Page. A block number, not a Page number, so you stay in the
	// same place even after you change the Page size.
	readingPlaces: Record<string, number>;
	// Step 13 (spec §9.4, §9.5), for keeping your words safe. You never set these yourself:
	// - How many Words English Vocabulary.csv had when Ob Reader last saved it (for the safety
	//   stop when Obsidian starts). null = never saved yet.
	vocabularyWords: number | null;
	// - Clicks that couldn't be saved yet, because Excel held the file or it was broken.
	//   Kept here so they survive closing Obsidian. Usually empty.
	waitingClicks: Change[];
	// Step 14 (spec §11), for the Reading log. You never set this yourself: the reading sessions
	// going on now (in case Obsidian crashes), and rows and renamed Texts that couldn't be written
	// into Reading log.csv yet. Usually almost empty.
	readingLog: ReadingLogData;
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
	const readingPlaces = typeof data.readingPlaces === "object" && data.readingPlaces !== null ? data.readingPlaces : {};
	const vocabularyWords =
		typeof data.vocabularyWords === "number" && data.vocabularyWords >= 0 ? data.vocabularyWords : null;
	const waitingClicks = changesFrom(data.waitingClicks);
	const readingLog = readingLogDataFrom(data.readingLog);
	return { pageSize, undoSeconds, examLabels, readingPlaces, vocabularyWords, waitingClicks, readingLog };
}

// The Settings tab (设置选项卡): Settings → Ob Reader.
export class ObReaderSettingTab extends PluginSettingTab {
	private plugin: ObReaderPlugin;

	constructor(app: App, plugin: ObReaderPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	// Obsidian calls display() each time you open the tab. It draws the settings.
	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl).setName(TEXTS.settingsReading).setHeading();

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
						await this.plugin.saveSettings();
						// Open Texts cut themselves into Pages again, at once.
						this.plugin.redrawReaders();
					}),
			);

		// Step 8 (renamed in step 13): how long Ob Reader's messages stay, the ones with Undo too (spec §7).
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
					await this.plugin.saveSettings();
				});
			});

		// Step 9: the grey exam labels on the Word card, on or off (spec §12). The card redraws at once.
		new Setting(containerEl)
			.setName(TEXTS.settingsExamLabels)
			.setDesc(TEXTS.settingsExamLabelsHelp)
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.examLabels).onChange(async (value) => {
					this.plugin.settings.examLabels = value;
					await this.plugin.saveSettings();
					this.plugin.refreshWordCards();
				}),
			);
	}
}
