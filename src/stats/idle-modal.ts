// The Idle books window (闲置书籍, release 1.14.1, spec §4): opened by "11 idle" at the top of the
// Statistics part.
//
//   ┌ Idle books ──────────────────────── ✕ ┐
//   │ [Sort: Days idle ▾] [⇅]               │ ← as on the Shelf; always opens with the longest
//   │                                       │   first (not remembered)
//   │ The Colour of Magic             never │ ← no Reading log row: idle for as long as we know
//   │ Narnia                        51 days │
//   │ Emma                          22 days │ ← a click opens the book; Ctrl + click: a new tab
//   └───────────────────────────────────────┘
//
// A window, not a panel on the page: Statistics draws itself again often, and would close a panel
// while you read it. The list is the one from when you clicked. Which books are idle, and both orders:
// stats-time.ts.

import { type App, Modal, setIcon, setTooltip } from "obsidian";
import { TOOLTIP_DELAY_MS } from "../views/tooltips";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";
import { IDLE_SORT_KEYS, type IdleBook, naturalIdleSort, sortIdle } from "./stats-time";

export class IdleModal extends Modal {
	private sort = naturalIdleSort("idle");

	constructor(
		app: App,
		private readonly books: readonly IdleBook[],
		private readonly nameOf: (path: string) => string,
		private readonly openBook: (path: string, event: MouseEvent) => void,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		this.setTitle(TEXTS.statsInsights.idleBooks);
		contentEl.addClass("ob-reader-idle");
		const row = contentEl.createDiv({ cls: "ob-reader-shelf-sort-group" });
		const keys = row.createEl("select", { cls: "dropdown ob-reader-shelf-sort" });
		for (const key of IDLE_SORT_KEYS) keys.createEl("option", { value: key, text: TEXTS.sortBy(TEXTS.statsIdleSortKeys[key]) });
		keys.value = this.sort.key;
		const direction = row.createEl("button", { cls: "clickable-icon ob-reader-idle-direction" });
		const list = contentEl.createDiv({ cls: "ob-reader-idle-list" });
		const draw = () => {
			const { key, descending } = this.sort;
			setIcon(direction, descending ? ICONS.sortDescending : ICONS.sortAscending);
			setTooltip(direction, TEXTS.sortDirection(key === "title" ? "title" : "lastRead", descending, false), { delay: TOOLTIP_DELAY_MS });
			this.drawList(list);
			list.scrollTop = 0;
		};
		keys.addEventListener("change", () => {
			this.sort = naturalIdleSort(IDLE_SORT_KEYS.find((key) => key === keys.value) ?? "idle");
			draw();
		});
		direction.addEventListener("click", () => {
			this.sort = { ...this.sort, descending: !this.sort.descending };
			draw();
		});
		draw();
	}

	onClose(): void {
		this.contentEl.empty();
	}

	private drawList(list: HTMLElement): void {
		list.empty();
		for (const book of sortIdle(this.books, this.sort, this.nameOf)) {
			// A button, so Tab reaches it and Enter opens it.
			const row = list.createEl("button", { cls: "ob-reader-idle-row" });
			row.createSpan({ cls: "ob-reader-idle-name", text: this.nameOf(book.path) });
			row.createSpan({ cls: "ob-reader-idle-days", text: TEXTS.statsIdleDays(book.days) });
			if (book.days === null) setTooltip(row, TEXTS.statsIdleNoRow, { delay: TOOLTIP_DELAY_MS });
			row.addEventListener("click", (event) => {
				this.close();
				this.openBook(book.path, event);
			});
		}
	}
}
