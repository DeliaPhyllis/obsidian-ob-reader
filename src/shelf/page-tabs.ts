// The Ob Reader page's top bar (stage 11.5 step 4, spec §5.1, style A, chosen 2026-12-19):
//
//   [📚]  [📊]  [📓]                                              [⬇]  [⚙]
//   ─────────────────────────────────────────────────────────────────────
//
// - Left: three tabs, Shelf, Statistics and (stage 5 step 2) Vocabulary; the one shown is underlined.
//   Icons only, with a tooltip
//   (the human's change while checking step 4: the words looked heavy, and the tab's title already
//   says which part is shown).
// - Right: two icons, Import and Settings, each with a tooltip; the icon of the part shown is in
//   the accent colour.
// The page itself (shelf-view.ts) is one Obsidian view, VIEW_TYPE_SHELF, so a Shelf tab open before
// 1.12.0 keeps working. The part shown is saved in the tab's state ({ part: "stats" }), so Obsidian
// reopens the page where you were; the tab's title follows it (partTitle).
//
// How a part is added: into PAGE_PARTS, LEFT_TABS or RIGHT_ICONS, and PART_ICONS here; shelf-view.ts
// gives each part an element of its own (partEls) and draws it in drawPart().

import { setIcon, setTooltip } from "obsidian";
import { TOOLTIP_DELAY_MS } from "../views/tooltips";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";

// The five parts, in the bar's order: three tabs on the left, then two icons on the right.
export const PAGE_PARTS = ["shelf", "stats", "vocabulary", "import", "settings"] as const;
export type PagePart = (typeof PAGE_PARTS)[number];

const LEFT_TABS: readonly PagePart[] = ["shelf", "stats", "vocabulary"];
const RIGHT_ICONS: readonly PagePart[] = ["import", "settings"];

const PART_ICONS: Record<PagePart, string> = {
	shelf: ICONS.shelf,
	stats: ICONS.statistics,
	vocabulary: ICONS.vocabulary,
	import: ICONS.importBooks,
	settings: ICONS.settings,
};

// The part in a tab's saved state; anything else (an old Shelf tab saved no state) → null.
export function partInState(state: unknown): PagePart | null {
	if (typeof state !== "object" || state === null) return null;
	const part = (state as { part?: unknown }).part;
	return PAGE_PARTS.find((known) => known === part) ?? null;
}

// The tab's title: "Shelf", "Statistics", "Vocabulary", "Import", "Settings" (书架、统计、生词本、导入、设置).
export function partTitle(part: PagePart): string {
	return TEXTS.pageParts[part];
}

// Draws the bar into "el" once; show() marks the part shown. A click calls "choose".
export class PageTabs {
	private tabs = new Map<PagePart, HTMLElement>();

	constructor(el: HTMLElement, choose: (part: PagePart) => void) {
		el.addClass("ob-reader-page-bar");
		el.setAttr("role", "tablist");
		const add = (parent: HTMLElement, part: PagePart, cls: string): HTMLElement => {
			const tab = parent.createDiv({ cls, attr: { role: "tab", tabindex: "0", "aria-label": TEXTS.pageParts[part] } });
			tab.addEventListener("click", () => choose(part));
			tab.addEventListener("keydown", (event) => {
				if (event.key !== "Enter" && event.key !== " ") return;
				event.preventDefault();
				choose(part);
			});
			this.tabs.set(part, tab);
			return tab;
		};
		for (const part of LEFT_TABS) {
			const tab = add(el, part, "ob-reader-page-tab");
			setIcon(tab.createSpan({ cls: "ob-reader-page-tab-icon" }), PART_ICONS[part]);
			setTooltip(tab, TEXTS.pagePartHints[part], { delay: TOOLTIP_DELAY_MS });
		}
		el.createDiv({ cls: "ob-reader-page-bar-space" });
		for (const part of RIGHT_ICONS) {
			const tab = add(el, part, "clickable-icon ob-reader-page-icon");
			setIcon(tab, PART_ICONS[part]);
			setTooltip(tab, TEXTS.pagePartHints[part], { delay: TOOLTIP_DELAY_MS });
		}
	}

	show(part: PagePart): void {
		for (const [which, tab] of this.tabs) {
			tab.toggleClass("is-active", which === part);
			tab.setAttr("aria-selected", String(which === part));
		}
	}
}
