// The Reader: Ob Reader's own page, shown in a tab.
//
// In Obsidian, a "leaf" (叶子) is one tab or panel, like a picture frame.
// A "view" (视图) is the picture inside it: how that tab shows its content.
// The Reader is our own kind of view.

import { FileView, Notice, TFile, WorkspaceLeaf } from "obsidian";
import { readTextBlocks } from "./text-blocks";
import { tokenize } from "./tokenizer";
import { ICONS } from "./icons";
import { TEXTS } from "./texts";

// A unique name for our kind of view. Obsidian uses it to find the Reader.
export const VIEW_TYPE_READER = "ob-reader-view";

// FileView is a view tied to one file. Obsidian tells it which file to show,
// and keeps track when the file is renamed or moved.
export class ReaderView extends FileView {
	// The ✕ button at the top right of the Reader.
	private backButton: HTMLElement;

	constructor(leaf: WorkspaceLeaf) {
		super(leaf);
		// "navigation" means: this is a normal tab in the middle, with Back/Forward history.
		this.navigation = true;
		this.backButton = this.addAction(ICONS.backToNote, TEXTS.backToNote, () => {
			void this.backToNote();
		});
	}

	getViewType(): string {
		return VIEW_TYPE_READER;
	}

	// The icon on the tab.
	getIcon(): string {
		return ICONS.reader;
	}

	// The name on the tab: the file name without ".md" or ".txt".
	getDisplayText(): string {
		return this.file ? this.file.basename : TEXTS.readerTabNoFile;
	}

	// Which files may be opened in the Reader (for example by dragging one onto the tab).
	canAcceptExtension(extension: string): boolean {
		return extension === "md" || extension === "txt";
	}

	// onload runs when the view starts.
	onload(): void {
		super.onload();
		// An event (事件) is a message from Obsidian: "something happened".
		// "modify" means a file was changed. If it's our Text, draw it again.
		// registerEvent stops listening by itself when the Reader closes.
		this.registerEvent(
			this.app.vault.on("modify", (changed) => {
				if (changed === this.file) void this.draw();
			}),
		);
		// One listener for clicks on the whole page (instead of one per Word).
		this.registerDomEvent(this.contentEl, "click", (event) => this.onPageClick(event));
	}

	// Obsidian calls this when a file is put into the Reader.
	async onLoadFile(file: TFile): Promise<void> {
		await super.onLoadFile(file);
		// .txt files have no normal note view to go back to, so they get no ✕ button.
		this.backButton.toggle(file.extension === "md");
		await this.draw();
	}

	// Obsidian calls this when the file is taken out of the Reader.
	async onUnloadFile(file: TFile): Promise<void> {
		this.contentEl.empty();
		await super.onUnloadFile(file);
	}

	// The file was renamed or moved: draw again, so the title is right.
	async onRename(file: TFile): Promise<void> {
		await super.onRename(file);
		await this.draw();
	}

	// Read the Text and draw it on the page.
	private async draw(): Promise<void> {
		const file = this.file;
		if (!file) return;

		// cachedRead: read the file only to show it. The Reader never writes to your Texts.
		const content = await this.app.vault.cachedRead(file);
		// While we were reading, another file may have been opened. Then stop here.
		if (this.file !== file) return;

		const blocks = readTextBlocks(content, file.extension);

		// Start from an empty page, then add the title and one element (元素) per text block.
		// createEl only puts text into the page, never code, so a Text can't break anything.
		this.contentEl.empty();
		const page = this.contentEl.createDiv({ cls: "ob-reader-page" });
		page.createEl("h1", { text: file.basename, cls: "ob-reader-title" });

		if (blocks.length === 0) {
			page.createEl("p", { text: TEXTS.emptyText, cls: "ob-reader-empty" });
		}
		for (const block of blocks) {
			let blockEl: HTMLElement;
			if (block.kind === "heading") {
				blockEl = page.createDiv({ cls: `ob-reader-heading ob-reader-h${block.level}` });
			} else if (block.kind === "list-item") {
				blockEl = page.createEl("p", { text: "• ", cls: "ob-reader-list-item" });
			} else {
				blockEl = page.createEl("p", { cls: "ob-reader-paragraph" });
			}
			this.drawWords(blockEl, block.text);
		}
	}

	// Cut a block's text into Words (step 3) and put each Word in its own small box,
	// a <span> element with CSS classes (类). The classes decide its color in styles.css.
	// Plain text (numbers, links, spaces, Chinese) is added as it is.
	private drawWords(blockEl: HTMLElement, text: string): void {
		for (const token of tokenize(text)) {
			if (token.word === null) {
				blockEl.appendText(token.text);
			} else {
				const wordEl = blockEl.createSpan({ text: token.text, cls: "ob-reader-word ob-reader-new" });
				// Remember which Word this box belongs to ("Teacher's" → "teacher").
				wordEl.dataset.word = token.word;
			}
		}
	}

	// A click anywhere on the page. If it was on a Word, say which one.
	// (In step 5 this opens the Word card instead.)
	private onPageClick(event: MouseEvent): void {
		const target = event.target;
		if (!(target instanceof HTMLElement) || !target.hasClass("ob-reader-word")) return;
		const written = target.getText();
		const word = target.dataset.word ?? "";
		new Notice(TEXTS.youClicked(written, word));
	}

	// ✕: show the same file as a normal note again, in this same tab.
	private async backToNote(): Promise<void> {
		if (!this.file) return;
		await this.leaf.setViewState({ type: "markdown", state: { file: this.file.path }, active: true });
	}
}
