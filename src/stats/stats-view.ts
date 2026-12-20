// The Statistics part of the Ob Reader page (统计, stage 11.5 step 5, spec §7). For now only the
// number row, all time: six tiles, each a small grey label over a big value, with a hover text
// saying what it counts. The rules are in stats-numbers.ts (no Obsidian, tested).
//
// It reads the Reading log and the Shelf each time it's drawn (nothing saved ahead). shelf-view.ts
// draws it when the part is shown, when you come back to the page's tab, and about a second after
// something changes (plugin.shelfChanged(): a new Reading log row, a book imported or removed).
// The sessions going on now count too, as on the Shelf's cards.

import { setTooltip } from "obsidian";
import type ObReaderPlugin from "../main";
import { BOOK_FILE_EXTENSIONS } from "../views/plain-view";
import { fileType } from "../shelf/shelf-list";
import { todayString } from "../words/vocabulary";
import { TOOLTIP_DELAY_MS } from "../views/tooltips";
import { TEXTS } from "../texts";
import { STATS_TILES, type StatsNumbers, type StatsTile, statsNumbers, timeParts } from "./stats-numbers";

export class StatsPart {
	constructor(
		private readonly plugin: ObReaderPlugin,
		private readonly body: HTMLElement,
	) {}

	draw(): void {
		const numbers = statsNumbers(this.plugin.statsRows(), this.shelfPaths(), todayString());
		this.body.empty();
		const row = this.body.createDiv({ cls: "ob-reader-stats-numbers" });
		for (const tile of STATS_TILES) {
			const el = row.createDiv({ cls: "ob-reader-stats-tile" });
			el.createDiv({ cls: "ob-reader-stats-label", text: TEXTS.statsLabels[tile] });
			el.createDiv({ cls: "ob-reader-stats-value", text: valueOf(tile, numbers) });
			setTooltip(el, TEXTS.statsHints[tile], { delay: TOOLTIP_DELAY_MS });
		}
		if (numbers.empty) this.body.createDiv({ cls: "ob-reader-stats-empty", text: TEXTS.statsEmpty });
	}

	// Every book the Shelf shows a card for, as its "23 books" line counts them: the Shelf books in
	// the vault, and (the human's choice in step 5) the grey cards, books Not in this vault. Their
	// Reading log rows are still there, under the same path.
	private shelfPaths(): string[] {
		const records = this.plugin.fileRecords;
		const inVault = records
			.shelfBooks()
			.map(([path]) => path)
			.filter((path) => {
				const file = this.plugin.app.vault.getFileByPath(path);
				return file !== null && BOOK_FILE_EXTENSIONS.includes(file.extension);
			});
		const away = records
			.awayBooks()
			.map(([path]) => path)
			.filter((path) => BOOK_FILE_EXTENSIONS.includes(fileType(path)));
		return [...inVault, ...away];
	}
}

// A tile's value as it shows: "3 h 27 min", "11", "4 days", "34 · 6 min", "12 / 30".
function valueOf(tile: StatsTile, numbers: StatsNumbers): string {
	const time = (seconds: number) => TEXTS.statsTime(timeParts(seconds));
	switch (tile) {
		case "total":
			return time(numbers.totalSeconds);
		case "today":
			return time(numbers.todaySeconds);
		case "activeDays":
			return String(numbers.activeDays);
		case "streak":
			return TEXTS.statsDays(numbers.streak);
		case "sessions":
			return `${numbers.sessions} · ${time(numbers.averageSeconds)}`;
		case "read":
			return `${numbers.readBooks} / ${numbers.shelfBooks}`;
	}
}
