// The Settings part of the Ob Reader page (设置, stage 11.5 step 6, spec §8): Ob Reader's settings as
// folded groups (折叠分组). One card per group (settings-summary.ts SETTINGS_GROUPS): an icon, the
// group's name, its one-line summary in grey, and a ▾. A click (or Enter / Space) on the card's top
// opens or folds it; several can be open. All are folded each time the page's tab opens (the open
// ones are remembered only while the tab is open, also when the part is drawn again).
//
// What's inside a card is drawn by the same code as Obsidian's Settings → Ob Reader (settings.ts,
// SettingsDrawer, "card" place), the first time the card opens. So both places always have the same
// settings, and every button works in both (the Download buttons, Test, Export for Anki).
//
// Keeping the two places the same (spec §8, §13.2):
// - A change here: the drawer saves it and calls plugin.settingsChanged(); the summaries are
//   written again at once (changed()), nothing else is redrawn, so a box you're typing in keeps
//   its place. Obsidian's Settings window draws itself again each time you open it.
// - A change somewhere else (Obsidian's Settings window, a book's Aa panel): when the shown settings
//   (settings-summary.ts shownSettingsKey) differ from the ones drawn, the part draws itself again:
//   at once while it's shown (Obsidian's window is over it), or when it's shown next.
// - A Dictionary download: its lines follow by themselves (the drawer), and so does the summary.
// - Windows' voices arriving a moment after the start (stage 5): the same, through plugin.readAloud.

import { setIcon } from "obsidian";
import type ObReaderPlugin from "../main";
import { SettingsDrawer } from "../settings";
import { SETTINGS_GROUPS, type SettingsGroup, cardName, shownSettingsKey } from "../settings-summary";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";

// Each group's icon on its card (Lucide names, like icons.ts).
const GROUP_ICONS: Record<SettingsGroup, string> = {
	general: ICONS.settingsGeneral,
	reader: ICONS.reader,
	askAi: ICONS.settingsAskAi,
	comicReader: ICONS.pageText,
	plainView: ICONS.plainView,
	vocabulary: ICONS.settingsVocabulary,
	readAloud: ICONS.readAloud,
	dictionary: ICONS.wordCard,
};

export class SettingsPart {
	private readonly drawer: SettingsDrawer;
	private open = new Set<SettingsGroup>();
	private summaries = new Map<SettingsGroup, HTMLElement>();
	private drawnKey: string | null = null;
	private readonly stopVoices: () => void;
	private readonly showSummaries = () => {
		for (const [group, el] of this.summaries) el.setText(this.drawer.summary(group));
	};

	constructor(
		private readonly plugin: ObReaderPlugin,
		private readonly body: HTMLElement,
	) {
		this.drawer = new SettingsDrawer(plugin);
		plugin.dictionaryWatchers.add(this.showSummaries);
		this.stopVoices = plugin.readAloud.listenToVoices(this.showSummaries);
	}

	// Draw the cards, unless the settings drawn are still the ones in data.json (then only the
	// summaries are written again: Ask AI's key may have been made, a download may have ended).
	draw(): void {
		const key = shownSettingsKey(this.plugin.settings);
		if (key === this.drawnKey) {
			this.showSummaries();
			return;
		}
		this.drawnKey = key;
		this.drawer.clear();
		this.summaries.clear();
		this.body.empty();
		const list = this.body.createDiv({ cls: "ob-reader-settings-cards" });
		for (const group of SETTINGS_GROUPS) this.drawCard(list, group);
	}

	// A setting changed (plugin.settingsChanged). Here: only the summaries. In Obsidian's Settings
	// window: the part draws itself again (it's drawn only if it's shown; else when it's shown next).
	changed(from: SettingsDrawer, shown: boolean): void {
		if (from === this.drawer) {
			this.drawnKey = shownSettingsKey(this.plugin.settings);
			this.showSummaries();
		} else if (shown) this.draw();
	}

	// The tab closes.
	close(): void {
		this.drawer.clear();
		this.plugin.dictionaryWatchers.delete(this.showSummaries);
		this.stopVoices();
	}

	private drawCard(list: HTMLElement, group: SettingsGroup): void {
		const card = list.createDiv({ cls: "ob-reader-settings-card" });
		const head = card.createDiv({ cls: "ob-reader-settings-card-head", attr: { role: "button", tabindex: "0" } });
		setIcon(head.createSpan({ cls: "ob-reader-settings-card-icon" }), GROUP_ICONS[group]);
		const words = head.createDiv({ cls: "ob-reader-settings-card-words" });
		words.createDiv({ cls: "ob-reader-settings-card-name", text: cardName(group, TEXTS) });
		const summary = words.createDiv({ cls: "ob-reader-settings-card-summary", text: this.drawer.summary(group) });
		this.summaries.set(group, summary);
		setIcon(head.createSpan({ cls: "ob-reader-settings-card-fold" }), ICONS.settingsFold);
		const inside = card.createDiv({ cls: "ob-reader-settings-card-body" });

		let drawn = false;
		const show = (open: boolean) => {
			if (open && !drawn) {
				this.drawer.drawGroup(group, inside, "card");
				drawn = true;
			}
			card.toggleClass("is-open", open);
			head.setAttr("aria-expanded", String(open));
			if (open) this.open.add(group);
			else this.open.delete(group);
		};
		show(this.open.has(group));
		head.addEventListener("click", () => show(!card.hasClass("is-open")));
		head.addEventListener("keydown", (event) => {
			if (event.key !== "Enter" && event.key !== " ") return;
			event.preventDefault();
			show(!card.hasClass("is-open"));
		});
	}
}
