// The Book details window (书籍详情窗口, stage 4.8 spec §8), a first version. It opens from
// "Book details…" at the top of a Book card's menu (card-menu.ts), for Shelf books with their file
// (a grey card opens its away box instead, stage 4.6).
//
//   ┌ Book details ─────────────────────────────── ✕ ┐
//   │ SHOWN NAME                                     │
//   │ [Alice's Adventures in Wonderland            ] │ ← empty it: back to the book's own name
//   │ Books/Alice.epub                               │ ← the file's path, small
//   │ LANGUAGE   English              [Change…]      │
//   │ GROUP      Writing              [Change…]      │ ← stage 4.8 step 6: the Move to group box
//   │ TAGS       (Fiction ✕) (2026-learning ✕)       │
//   │            The first 3 show on the card. …     │ ← only with more than 3; a click on a tag moves
//   │            [Add a tag…                      ↻] │   it to the front (release 1.14.1)
//   │                                                │ ← suggestions under it as you type; ↻: the
//   │                                                │   book's tags into its notes (only on a click)
//   │ Reading time 3 h 20 min   Reading progress 55% │
//   │ Learning time 40 min      Reader progress 12%  │ ← "—" when there are none
//   │ NOTES                                          │
//   │ This book links with 6 notes                ›  │ ← folded at first; a click unfolds:
//   │   Alice … – 2026-12-15 10.02   Chapter III …   │ ← every note that links to the book,
//   │   My reading list                              │   newest first; click → open it
//   │                               [New book note…] │
//   └────────────────────────────────────────────────┘
//
// Changes are saved as you make them (no Save button): the Shown name when you leave its field or
// press Enter (and when the window closes), a tag at once. The Shelf is drawn again by itself
// (shelfChanged). More parts can come in later stages (the human's word).

import { type App, Keymap, Modal, Notice, type TFile, getAllTags, getLinkpath, setIcon, setTooltip } from "obsidian";
import type ObReaderPlugin from "../main";
import { cardNumbers } from "./shelf-numbers";
import { addTag, allTags, removeTag, suggestTags, tagToFront, withBookTags } from "./tags";
import { CHIPS_SHOWN } from "./book-card";
import { startBookNote } from "../notes/note-file";
import { openMoveToGroup } from "./group-modal";
import { TOOLTIP_DELAY_MS } from "../views/tooltips";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";

// "shelfEl": the Shelf tab, where New book note…'s box floats (spec §4.4).
export function openBookDetails(plugin: ObReaderPlugin, file: TFile, shelfEl: HTMLElement): void {
	new BookDetailsModal(plugin, file, shelfEl).open();
}

class BookDetailsModal extends Modal {
	private readonly path: string;
	// What the card would show with no Shown name typed (an EPUB's own title, else the file name).
	private readonly byDefault: string;
	private saveName: (() => void) | null = null;

	constructor(
		private readonly plugin: ObReaderPlugin,
		private readonly file: TFile,
		private readonly shelfEl: HTMLElement,
	) {
		super(plugin.app);
		this.path = file.path;
		this.byDefault = plugin.bookDefaultName(file.path);
	}

	onOpen(): void {
		const { contentEl } = this;
		this.setTitle(TEXTS.bookDetailsTitle);
		this.modalEl.addClass("ob-reader-book-details-modal");
		contentEl.addClass("ob-reader-book-details");
		this.drawShownName(contentEl.createDiv({ cls: "ob-reader-details-part" }));
		this.drawLanguage(contentEl.createDiv({ cls: "ob-reader-details-part ob-reader-details-row" }));
		this.drawGroup(contentEl.createDiv({ cls: "ob-reader-details-part ob-reader-details-row" }));
		this.drawTags(contentEl.createDiv({ cls: "ob-reader-details-part" }));
		this.drawNumbers(contentEl.createDiv({ cls: "ob-reader-details-part ob-reader-details-numbers" }));
		this.drawNotes(contentEl.createDiv({ cls: "ob-reader-details-part" }));
		const bottom = contentEl.createDiv({ cls: "ob-reader-details-bottom" });
		const newNote = bottom.createEl("button", { text: TEXTS.newBookNote });
		newNote.addEventListener("click", () => {
			this.close();
			// After the window has gone, so the box keeps the cursor in its text area.
			window.setTimeout(() => void startBookNote(this.plugin, this.shelfEl, this.file), 0);
		});
	}

	onClose(): void {
		this.saveName?.(); // a Shown name being typed when you close the window is kept
		this.contentEl.empty();
	}

	// 1. The Shown name (spec §8.2): a text field, the file's path under it. Emptying the field sets it
	// back to the default (the human's change: no ↺ button; the default shows greyed in the empty field).
	private drawShownName(part: HTMLElement): void {
		const { fileRecords } = this.plugin;
		part.createDiv({ cls: "ob-reader-details-label", text: TEXTS.shownNameLabel });
		const row = part.createDiv({ cls: "ob-reader-details-name-row" });
		const input = row.createEl("input", {
			type: "text",
			cls: "ob-reader-details-name",
			attr: { placeholder: this.byDefault, spellcheck: "false" },
		});
		input.value = this.plugin.shownNameOf(this.path);

		// Saved only when it changed; an empty field (or the default typed again) = the default.
		this.saveName = () => {
			fileRecords.setShownName(this.path, input.value, this.byDefault);
			if (input.value.trim() === "") input.value = this.byDefault;
		};
		input.addEventListener("change", () => this.saveName?.());
		input.addEventListener("keydown", (event) => {
			if (event.key === "Enter" && !event.isComposing) {
				event.preventDefault();
				this.saveName?.();
			}
		});
		part.createDiv({ cls: "ob-reader-details-path", text: this.path });
	}

	// 2. Language: its name, and Change… (the language box every book has).
	private drawLanguage(part: HTMLElement): void {
		part.createDiv({ cls: "ob-reader-details-label", text: TEXTS.bookLanguageLabel });
		const name = part.createDiv({ cls: "ob-reader-details-value" });
		const drawName = () => {
			const language = this.plugin.fileRecords.languageOf(this.path)?.trim();
			name.setText(language ? (this.plugin.languages.find(language)?.ownName ?? language) : TEXTS.languageNotSet);
		};
		drawName();
		const change = part.createEl("button", { text: TEXTS.bookLanguageChange });
		change.addEventListener("click", () => void this.plugin.changeLanguage(this.file).then(drawName));
	}

	// Stage 4.8 step 6: the Group the book is in, and Change… (the Move to group box).
	private drawGroup(part: HTMLElement): void {
		part.createDiv({ cls: "ob-reader-details-label", text: TEXTS.groupLabel });
		const name = part.createDiv({ cls: "ob-reader-details-value" });
		const drawName = () => name.setText(this.plugin.fileRecords.groupOf(this.path) ?? TEXTS.noGroup);
		drawName();
		const change = part.createEl("button", { text: TEXTS.bookLanguageChange });
		change.addEventListener("click", () => openMoveToGroup(this.plugin, this.path, drawName));
	}

	// 3. Tags (spec §7.2): chips with ✕, and a field that suggests the Shelf's and the vault's tags.
	// Release 1.14.1: a click on a tag's name moves it to the front, so you choose the 3 on the card.
	private drawTags(part: HTMLElement): void {
		const { fileRecords } = this.plugin;
		part.createDiv({ cls: "ob-reader-details-label", text: TEXTS.tagsLabel });
		const chips = part.createDiv({ cls: "ob-reader-details-tags" });
		// Only when the card can't show them all.
		const onCard = part.createDiv({ cls: "ob-reader-details-tags-hint", text: TEXTS.tagsOnCard(CHIPS_SHOWN) });
		const field = part.createDiv({ cls: "ob-reader-details-tag-field" });
		const input = field.createEl("input", {
			type: "text",
			cls: "ob-reader-details-tag-input",
			attr: { placeholder: TEXTS.tagPlaceholder, spellcheck: "false" },
		});
		// ↻ at the field's end (the human's addition): the book's tags into its notes, on a click.
		const sync = field.createEl("button", { cls: "clickable-icon ob-reader-details-tag-sync" });
		setIcon(sync, ICONS.tagSync);
		setTooltip(sync, TEXTS.tagSync(ownNotes(this.app, this.path).length), { delay: TOOLTIP_DELAY_MS });
		sync.addEventListener("click", () => void syncTags(this.app, this.path, fileRecords.tags(this.path)));
		const list = field.createDiv({ cls: "ob-reader-tag-suggestions is-hidden" });
		const problem = part.createDiv({ cls: "ob-reader-details-problem" });
		// The Shelf's tags first, so their spelling wins over a note's (capitals don't matter).
		const known = allTags([fileRecords.shelfTags(), vaultTags(this.app)]);
		let shown: string[] = [];
		let picked = -1; // the suggestion ↑ ↓ chose; -1: none (Enter adds what you typed)

		const drawChips = () => {
			chips.empty();
			const tags = fileRecords.tags(this.path);
			onCard.toggleClass("is-hidden", tags.length <= CHIPS_SHOWN);
			for (const tag of tags) {
				const chip = chips.createDiv({ cls: "ob-reader-tag-chip" });
				const name = chip.createEl("button", { cls: "ob-reader-tag-chip-name", text: tag });
				name.addEventListener("click", () => {
					fileRecords.setTags(this.path, tagToFront(fileRecords.tags(this.path), tag));
					drawChips();
					// Drawn again: the keyboard stays on the tag you moved.
					chips.querySelector<HTMLElement>(".ob-reader-tag-chip-name")?.focus();
				});
				const remove = chip.createEl("button", { cls: "clickable-icon ob-reader-tag-chip-remove" });
				setIcon(remove, ICONS.tagRemove);
				setTooltip(remove, TEXTS.tagRemove, { delay: TOOLTIP_DELAY_MS });
				remove.addEventListener("click", () => {
					fileRecords.setTags(this.path, removeTag(fileRecords.tags(this.path), tag));
					drawChips();
				});
			}
		};
		const drawList = () => {
			list.empty();
			list.toggleClass("is-hidden", shown.length === 0);
			shown.forEach((tag, index) => {
				const row = list.createDiv({ cls: "ob-reader-tag-suggestion", text: tag });
				row.toggleClass("is-selected", index === picked);
				// mousedown, not click: the field keeps the cursor.
				row.addEventListener("mousedown", (event) => {
					event.preventDefault();
					add(tag);
				});
			});
		};
		const suggest = () => {
			shown = suggestTags(input.value, known, fileRecords.tags(this.path));
			picked = -1;
			drawList();
		};
		const add = (typed: string) => {
			const result = addTag(fileRecords.tags(this.path), typed, known);
			if ("problem" in result) {
				problem.setText(TEXTS.tagProblem(result.problem, typed.trim()));
				return;
			}
			fileRecords.setTags(this.path, result.tags);
			for (const tag of result.tags) if (!known.includes(tag)) known.push(tag);
			input.value = "";
			problem.setText("");
			suggest();
			drawChips();
		};

		input.addEventListener("input", () => {
			problem.setText("");
			suggest();
		});
		input.addEventListener("keydown", (event) => {
			if (event.isComposing) return; // a Chinese input method is still choosing letters
			if (event.key === "ArrowDown" || event.key === "ArrowUp") {
				if (shown.length === 0) return;
				event.preventDefault();
				// Round and round: none, the first, …, the last, none again.
				const step = event.key === "ArrowDown" ? 1 : -1;
				const places = shown.length + 1;
				picked = ((picked + 1 + step + places) % places) - 1;
				drawList();
			} else if (event.key === "Enter") {
				event.preventDefault();
				add(picked >= 0 ? (shown[picked] ?? input.value) : input.value);
			}
		});
		input.addEventListener("blur", () => {
			shown = [];
			drawList();
		});
		drawChips();
	}

	// 4. The numbers (spec §8.2): the card's, with "Show LWT progress" off and on.
	private drawNumbers(part: HTMLElement): void {
		const record = this.plugin.fileRecords.allRecords()[this.path] ?? {};
		const reading = this.plugin.shelfReading().get(this.path) ?? null;
		const plain = cardNumbers(record, reading, false);
		const reader = cardNumbers(record, reading, true);
		const time = (minutes: number | null) => (minutes === null ? TEXTS.noNumber : TEXTS.readingTime(minutes));
		const percent = (progress: { percent: number } | null) => (progress === null ? TEXTS.noNumber : `${progress.percent}%`);
		const cells: [string, string][] = [
			[TEXTS.readingTimeLabel, time(plain.minutes)],
			[TEXTS.readingProgressLabel, percent(plain.progress)],
			[TEXTS.learningTimeLabel, time(reader.minutes)],
			[TEXTS.learningProgressLabel, percent(reader.progress)],
		];
		for (const [label, value] of cells) {
			const cell = part.createDiv({ cls: "ob-reader-details-number" });
			cell.createDiv({ cls: "ob-reader-details-label", text: label });
			cell.createDiv({ cls: "ob-reader-details-value", text: value });
		}
	}

	// 5. Notes (spec §8.2): every note that links to the book, from Obsidian's own link records
	// (resolvedLinks, official), so a note you linked by hand is here too. Newest first, by the note's
	// created time. Click → the note opens (Ctrl+click: in a new tab), and the window closes.
	private drawNotes(part: HTMLElement): void {
		part.createDiv({ cls: "ob-reader-details-label", text: TEXTS.bookNotesLabel });
		const notes = notesLinkingTo(this.app, this.path);
		if (notes.length === 0) {
			part.createDiv({ cls: "ob-reader-details-empty", text: TEXTS.noBookNotes });
			return;
		}
		// Folded at first (the human's change): "This book links with 6 notes" and an arrow at the end;
		// a click on the line unfolds the list, another folds it back.
		const summary = part.createDiv({ cls: "ob-reader-details-notes-summary" });
		summary.createDiv({ cls: "ob-reader-details-notes-count", text: TEXTS.bookNotesCount(notes.length) });
		const arrow = summary.createDiv({ cls: "ob-reader-details-notes-arrow" });
		const list = part.createDiv({ cls: "ob-reader-details-notes is-hidden" });
		const drawFold = () => {
			const open = !list.hasClass("is-hidden");
			arrow.empty();
			setIcon(arrow, open ? ICONS.notesFold : ICONS.notesUnfold);
			summary.setAttr("aria-expanded", String(open));
		};
		summary.addEventListener("click", () => {
			list.toggleClass("is-hidden", !list.hasClass("is-hidden"));
			drawFold();
		});
		drawFold();
		for (const note of notes) {
			const row = list.createDiv({ cls: "ob-reader-details-note" });
			row.createDiv({ cls: "ob-reader-details-note-name", text: note.basename });
			const place = this.app.metadataCache.getFileCache(note)?.frontmatter?.ResourcePlace as unknown;
			if (typeof place === "string" && place.trim() !== "") row.createDiv({ cls: "ob-reader-details-note-place", text: place });
			setTooltip(row, note.path, { delay: TOOLTIP_DELAY_MS });
			row.addEventListener("click", (event) => {
				this.close();
				void this.app.workspace.getLeaf(Keymap.isModEvent(event)).openFile(note);
			});
		}
	}
}

// Every note (a file other than the book) with a link to "path", newest first.
function notesLinkingTo(app: App, path: string): TFile[] {
	const notes: TFile[] = [];
	for (const [source, targets] of Object.entries(app.metadataCache.resolvedLinks)) {
		if (source === path || targets[path] === undefined) continue;
		const note = app.vault.getFileByPath(source);
		if (note !== null) notes.push(note);
	}
	return notes.sort((a, b) => b.stat.ctime - a.stat.ctime || a.path.localeCompare(b.path));
}

// The vault's Obsidian tags, from every note's record (getAllTags, official), without their "#".
function vaultTags(app: App): string[] {
	return allTags(
		app.vault.getMarkdownFiles().map((note) => {
			const cache = app.metadataCache.getFileCache(note);
			return cache === null ? [] : (getAllTags(cache) ?? []).map((tag) => tag.replace(/^#/, ""));
		}),
	);
}

// Ob Reader's own notes for this book (Excerpt notes and Book notes): their ResourceLink property
// leads to it (Obsidian's own link records, official). Notes you linked by hand aren't changed.
function ownNotes(app: App, path: string): TFile[] {
	const notes: TFile[] = [];
	for (const note of notesLinkingTo(app, path)) {
		const links = app.metadataCache.getFileCache(note)?.frontmatterLinks ?? [];
		const ours = links.some(
			(link) => link.key === "ResourceLink" && app.metadataCache.getFirstLinkpathDest(getLinkpath(link.link), note.path)?.path === path,
		);
		if (ours) notes.push(note);
	}
	return notes;
}

// ↻ (stage 4.8 step 5, the human's addition): add the book's tags to each of its own notes' "tags"
// property, with Obsidian's own way of changing properties (processFrontMatter, official). Only adds;
// a note that has them all isn't written. The one time Ob Reader changes a note: only on your click.
async function syncTags(app: App, path: string, bookTags: readonly string[]): Promise<void> {
	if (bookTags.length === 0) {
		new Notice(TEXTS.tagSyncNoTags);
		return;
	}
	const notes = ownNotes(app, path);
	if (notes.length === 0) {
		new Notice(TEXTS.tagSyncNoNotes);
		return;
	}
	let changed = 0;
	for (const note of notes) {
		const tags = withBookTags(app.metadataCache.getFileCache(note)?.frontmatter?.tags, bookTags);
		if (tags === null) continue;
		try {
			await app.fileManager.processFrontMatter(note, (properties: Record<string, unknown>) => {
				// Read again inside: the file as it is now, not as Obsidian last indexed it.
				const now = withBookTags(properties.tags, bookTags);
				if (now !== null) properties.tags = now;
			});
			changed++;
		} catch (error) {
			console.error(error);
			new Notice(TEXTS.tagSyncFailed(note.basename, error instanceof Error ? error.message : String(error)));
		}
	}
	new Notice(TEXTS.tagSyncDone(changed, notes.length));
}
