// Settings (设置): what Ob Reader remembers, and its page in Obsidian's Settings.
//
// Obsidian saves a plugin's settings in its own file:
//   .obsidian/plugins/ob-reader/data.json
// saveData() writes that file and loadData() reads it. It's plain text (JSON),
// so you can open it in a text editor and look.

import { App, PluginSettingTab, Setting } from "obsidian";
import type ObReaderPlugin from "./main";
import { TEXTS } from "./texts";

// The three Page sizes (spec §3.1, §12), and about how many Words each one holds.
export type PageSize = "short" | "long" | "none";
export const WORDS_PER_PAGE: Record<PageSize, number | null> = {
	short: 180,
	long: 320,
	none: null, // No pages: one long scroll
};

// Everything in data.json.
export interface ObReaderSettings {
	pageSize: PageSize;
	// Where you stopped in each Text: the file's path → the number of the first block
	// (paragraph) on your Page. A block number, not a Page number, so you stay in the
	// same place even after you change the Page size.
	readingPlaces: Record<string, number>;
}

// Turn whatever is in data.json into good settings. Anything missing or broken
// gets its default (默认值): Short pages, and no reading places yet.
export function settingsFrom(saved: unknown): ObReaderSettings {
	const data = (saved ?? {}) as Partial<ObReaderSettings>;
	const pageSize = data.pageSize !== undefined && data.pageSize in WORDS_PER_PAGE ? data.pageSize : "short";
	const readingPlaces = typeof data.readingPlaces === "object" && data.readingPlaces !== null ? data.readingPlaces : {};
	return { pageSize, readingPlaces };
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
	}
}
