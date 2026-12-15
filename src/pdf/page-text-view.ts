// The Page text tab (页面文字标签页, stage 4.7 spec §7.4), and the door to it: the button in a Shelf
// PDF tab's top bar and the command "Read this PDF page" (spec §7.1).
//
// The button opens the Page text tab in the right sidebar (右侧边栏), like Outline: one for all PDFs
// (the human's choice in step 4, "A": the split tab "B" was built first and tried). It follows the
// Shelf PDF tab in front and its page (pdf-tab.ts): turn a page, and it shows that page's saved
// text, or "no Page text yet" with [Read this page]. When another kind of tab is in front, it keeps
// showing the last Shelf PDF. When the page number can't be read (a later Obsidian), or in a
// two-page layout, the tab has its own ← →.
//
// Nothing is sent unless you click: the button, the command, [Read this page], [Read this page
// again] or [Read it with AI anyway].
//
// Stage 4.8 step 3 (spec §3.3): select words in the Page text → 📝 → an Excerpt note, place "Page N",
// link `#page=N` (pdf-notes.ts).

import { ItemView, Notice, type FileView, TFile, type View, type ViewStateResult, type WorkspaceLeaf, setIcon } from "obsidian";
import type ObReaderPlugin from "../main";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";
import { renamedPath } from "../words/sentence-list";
import { PDF_VIEW_TYPE, onPdfPageChange, pdfViewIn, readPdfPage, whenPdfPageKnown } from "./pdf-tab";
import { isShelfPdf } from "./pdf-open";
import { type PageTextAsk, type PageTextReading, isPageTextBeingRead, readPdfPageText, savedPageTextOf } from "./page-text-reading";
import { pageTextForCopy } from "./page-text";
import { PageTextNotes } from "./pdf-notes";

export const VIEW_TYPE_PAGE_TEXT = "ob-reader-page-text";

// What the tab remembers (Obsidian keeps it in its layout, so after a restart it shows its PDF's
// page read last).
interface PageTextState {
	file?: unknown; // the PDF's path
	page?: unknown; // the page shown, from 1
}

// What happened to a page you asked for, when it isn't in the file (kept while the tab is open).
type PageNote = { kind: "has-text" } | { kind: "message"; text: string };

export class PageTextView extends ItemView {
	pdfPath: string | null = null;
	private page = 1;
	private pages: number | null = null; // the PDF's page count, when known
	private following = false; // the page on screen in the PDF tab is followed
	private pdfLeaf: WorkspaceLeaf | null = null; // the PDF tab followed (or last used)
	private pdfView: View | null = null;
	private stopFollowing: (() => void) | null = null;
	private notes = new Map<number, PageNote>();
	// Stage 4.8: 📝 by words selected in the Page text, and the paragraphs' element it looks in.
	private excerpts: PageTextNotes | null = null;
	private textEl: HTMLElement | null = null;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly plugin: ObReaderPlugin,
	) {
		super(leaf);
		this.navigation = false;
	}

	getViewType(): string {
		return VIEW_TYPE_PAGE_TEXT;
	}

	getDisplayText(): string {
		return this.pdfPath === null ? TEXTS.pageTextTitle : TEXTS.pageTextTab(baseName(this.pdfPath));
	}

	getIcon(): string {
		return ICONS.pageText;
	}

	async onOpen(): Promise<void> {
		const { workspace, vault } = this.app;
		this.registerEvent(workspace.on("layout-change", () => this.followFront()));
		this.registerEvent(workspace.on("file-open", () => this.followFront()));
		this.registerEvent(workspace.on("active-leaf-change", () => this.followFront()));
		// The PDF (or its folder) was renamed or moved: this tab follows it (its file follows in main.ts).
		this.registerEvent(
			vault.on("rename", (file, oldPath) => {
				if (this.pdfPath === null) return;
				const moved = renamedPath(this.pdfPath, oldPath, file.path);
				if (moved === this.pdfPath) return;
				this.pdfPath = moved;
				this.draw();
			}),
		);
		this.excerpts = new PageTextNotes(this.plugin, this, () => {
			const file = this.pdfFile();
			return file ? { file, page: this.page, textEl: this.textEl } : null;
		});
		this.draw();
	}

	async onClose(): Promise<void> {
		this.unfollow();
		this.excerpts?.hide(true);
	}

	// Stage 4.8: the command "New excerpt note from the selection" while this tab is the active one.
	canMakeExcerpt(): boolean {
		return this.excerpts?.canMakeExcerpt() ?? false;
	}

	newExcerptNote(): void {
		this.excerpts?.newExcerptNote();
	}

	getState(): Record<string, unknown> {
		return { file: this.pdfPath, page: this.page };
	}

	async setState(state: PageTextState, result: ViewStateResult): Promise<void> {
		if (typeof state.file === "string" && state.file !== this.pdfPath) {
			this.unfollow();
			this.pdfPath = state.file;
			this.notes.clear();
		}
		if (typeof state.page === "number" && Number.isInteger(state.page) && state.page >= 1) this.page = state.page;
		await super.setState(state, result);
		this.follow();
		this.draw();
	}

	// The PDF file this tab is for, if it's still in the vault.
	private pdfFile(): TFile | null {
		const file = this.pdfPath === null ? null : this.app.vault.getAbstractFileByPath(this.pdfPath);
		return file instanceof TFile ? file : null;
	}

	// Called by the button and the command: show this PDF's page (the PDF tab it came from is followed).
	showPage(pdfLeaf: WorkspaceLeaf, file: TFile, page: number): void {
		this.usePdf(file);
		this.pdfLeaf = pdfLeaf;
		this.page = page;
		this.follow();
		this.draw();
	}

	// Another PDF from now on: what the tab noted about the old one's pages goes.
	private usePdf(file: TFile): void {
		if (file.path === this.pdfPath) return;
		this.unfollow();
		this.pdfPath = file.path;
		this.notes.clear();
		this.app.workspace.requestSaveLayout();
	}

	// The tab in front is a Shelf PDF: follow it (another PDF, or another tab of the same one).
	private followFront(): void {
		const front = this.app.workspace.getMostRecentLeaf();
		const file = front ? fileIn(front) : null;
		if (front && file && isShelfPdf(this.plugin, file) && (file.path !== this.pdfPath || front !== this.pdfLeaf)) {
			this.usePdf(file);
			this.pdfLeaf = front;
			this.unfollow();
		}
		this.follow();
	}

	// --- Following the page on screen in the PDF tab ---

	// Find the PDF's tab (the one used last, else any) and listen to its page changes.
	private follow(): void {
		const file = this.pdfFile();
		const leaves = file === null ? [] : this.app.workspace.getLeavesOfType(PDF_VIEW_TYPE).filter((leaf) => fileIn(leaf) === file);
		const leaf = leaves.find((one) => one === this.pdfLeaf) ?? leaves[0] ?? null;
		const view = pdfViewIn(leaf);
		if (view !== null && view === this.pdfView) return;
		this.unfollow();
		if (!leaf || !view) {
			this.draw();
			return;
		}
		this.pdfLeaf = leaf;
		this.pdfView = view;
		void this.listen(view);
	}

	private async listen(view: View): Promise<void> {
		// Stage 4.8 step 3: wait until the page number can be read (a PDF opened by a link loads after
		// it's "ready"; listening before that missed its page changes).
		const now = await whenPdfPageKnown(view);
		if (this.pdfView !== view) return;
		const stop = onPdfPageChange(view, (page) => this.pageTurned(page));
		this.stopFollowing = stop;
		this.following = now !== null && stop !== null;
		if (now) {
			this.page = now.page;
			this.pages = now.pages;
		}
		this.draw();
	}

	private unfollow(): void {
		this.stopFollowing?.();
		this.stopFollowing = null;
		this.pdfView = null;
		this.following = false;
	}

	private pageTurned(page: number): void {
		if (page === this.page) return;
		this.page = page;
		this.draw();
		this.app.workspace.requestSaveLayout();
	}

	// ← → in the tab, when the page number can't be followed (spec §7.4) or in a two-page layout.
	private step(by: -1 | 1): void {
		const next = this.page + by;
		if (next < 1 || (this.pages !== null && next > this.pages)) return;
		this.page = next;
		this.draw();
		this.app.workspace.requestSaveLayout();
	}

	// --- Reading ---

	// Read a page (the button, the command, or the tab's own buttons). Its result shows when it comes
	// (if the tab still shows that page); a Notice only when the tab can't be seen (spec §7.4).
	async readPage(page: number, ask: PageTextAsk = {}): Promise<void> {
		const file = this.pdfFile();
		if (!file) return;
		this.notes.delete(page);
		// Read before (and not "again"): shown from the file, nothing sent.
		if (!ask.again && savedPageTextOf(this.plugin, file, page)) {
			this.draw();
			return;
		}
		const reading = readPdfPageText(this.plugin, file, page, ask);
		this.draw();
		const result = await reading;
		const note = noteFor(result);
		if (note) this.notes.set(page, note);
		else this.notes.delete(page);
		if (this.pdfPath === file.path) this.draw();
		if (!this.containerEl.isShown()) {
			if (note?.kind === "message") new Notice(note.text);
			else if (result.kind === "read") new Notice(TEXTS.pageTextReadNotice(file.basename, page));
		}
	}

	// --- Drawing ---

	private draw(): void {
		const root = this.contentEl;
		root.empty();
		this.textEl = null;
		this.excerpts?.hide();
		root.addClass("ob-reader-page-text");
		const file = this.pdfFile();

		const header = root.createDiv({ cls: "ob-reader-page-text-header" });
		header.createDiv({ cls: "ob-reader-page-text-title", text: file?.basename ?? (this.pdfPath === null ? "" : baseName(this.pdfPath)) });
		const where = header.createDiv({ cls: "ob-reader-page-text-where" });
		// ← → when the page can't be followed, and in a two-page layout, where the PDF tab's page number
		// is the left page only: → reaches the right one (found in the human's check, step 4).
		const onScreen = this.pdfView ? readPdfPage(this.pdfView) : null;
		if (onScreen) this.pages = onScreen.pages;
		const arrows = !this.following || onScreen?.twoPages === true;
		if (arrows) this.arrow(where, ICONS.pageTextPrevious, TEXTS.pageTextPrevious, -1);
		where.createSpan({ text: TEXTS.pageTextPageName(this.page) });
		if (arrows) this.arrow(where, ICONS.pageTextNext, TEXTS.pageTextNext, 1);

		const body = root.createDiv({ cls: "ob-reader-page-text-body" });
		if (!file) {
			body.createDiv({ cls: "ob-reader-page-text-message", text: TEXTS.pageTextNoFile });
			return;
		}
		const page = this.page;
		if (isPageTextBeingRead(file, page)) {
			body.createDiv({ cls: "ob-reader-page-text-message", text: TEXTS.pageTextReading(page) });
			return;
		}
		const saved = savedPageTextOf(this.plugin, file, page);
		if (saved) {
			if (saved.paragraphs) {
				const text = body.createDiv({ cls: "ob-reader-page-text-paragraphs" });
				for (const paragraph of saved.paragraphs) text.createEl("p", { text: paragraph });
				this.textEl = text;
			} else body.createDiv({ cls: "ob-reader-page-text-message", text: TEXTS.pageTextEmpty(page) });
			const buttons = body.createDiv({ cls: "ob-reader-page-text-buttons" });
			if (saved.paragraphs) {
				const copy = buttons.createEl("button", { text: TEXTS.pageTextCopy, cls: "mod-cta" });
				copy.addEventListener("click", () => {
					void navigator.clipboard.writeText(pageTextForCopy(saved)).then(() => new Notice(TEXTS.pageTextCopied));
				});
			}
			this.button(buttons, TEXTS.pageTextReadAgain, () => void this.readPage(page, { again: true }));
			body.createDiv({ cls: "ob-reader-page-text-read-by", text: TEXTS.pageTextReadBy(saved.readBy, saved.at.replace("T", " ")) });
			return;
		}
		const note = this.notes.get(page);
		if (note?.kind === "has-text") {
			body.createDiv({ cls: "ob-reader-page-text-message", text: TEXTS.pageTextHasText });
			const buttons = body.createDiv({ cls: "ob-reader-page-text-buttons" });
			this.button(buttons, TEXTS.pageTextReadAnyway, () => void this.readPage(page, { anyway: true }));
			return;
		}
		if (note?.kind === "message") body.createDiv({ cls: "ob-reader-page-text-message mod-warning", text: note.text });
		else body.createDiv({ cls: "ob-reader-page-text-message", text: TEXTS.pageTextNotRead(page) });
		const buttons = body.createDiv({ cls: "ob-reader-page-text-buttons" });
		const read = buttons.createEl("button", { text: note ? TEXTS.pageTextTryAgain : TEXTS.pageTextReadThisPage, cls: "mod-cta" });
		read.addEventListener("click", () => void this.readPage(page));
	}

	private button(parent: HTMLElement, text: string, onClick: () => void): void {
		parent.createEl("button", { text }).addEventListener("click", onClick);
	}

	private arrow(parent: HTMLElement, icon: string, label: string, by: -1 | 1): void {
		const arrow = parent.createEl("button", { cls: "clickable-icon ob-reader-page-text-arrow", attr: { "aria-label": label } });
		setIcon(arrow, icon);
		arrow.addEventListener("click", () => this.step(by));
	}
}

// A reading's result → what the tab keeps for that page (null: it's in the file, nothing to keep).
function noteFor(result: PageTextReading): PageNote | null {
	switch (result.kind) {
		case "already":
		case "read":
			return null;
		case "has-text":
			return { kind: "has-text" };
		case "failed":
			return { kind: "message", text: TEXTS.comicProblem(result.problem) };
		case "not-drawn":
			return { kind: "message", text: TEXTS.pageTextNotDrawn };
		case "not-saved":
			return { kind: "message", text: TEXTS.pageTextNotSaved };
	}
}

function fileIn(leaf: WorkspaceLeaf): TFile | null {
	return (pdfViewIn(leaf) as FileView | null)?.file ?? null;
}

function baseName(filePath: string): string {
	const name = filePath.slice(filePath.lastIndexOf("/") + 1);
	const dot = name.lastIndexOf(".");
	return dot > 0 ? name.slice(0, dot) : name;
}

// --- The door: the button on Shelf PDF tabs and the command (spec §7.1) ---

export class PageTextDoor {
	// The button in each PDF tab's top bar (shown only while it shows a Shelf PDF).
	private buttons = new Map<View, HTMLElement>();

	constructor(private readonly plugin: ObReaderPlugin) {
		plugin.registerView(VIEW_TYPE_PAGE_TEXT, (leaf) => new PageTextView(leaf, plugin));
		const { workspace } = plugin.app;
		workspace.onLayoutReady(() => this.addButtons());
		plugin.registerEvent(workspace.on("layout-change", () => this.addButtons()));
		plugin.registerEvent(workspace.on("file-open", () => this.addButtons()));
		// Ob Reader stops (Hot-Reload): its buttons leave Obsidian's PDF tabs.
		plugin.register(() => {
			this.buttons.forEach((button) => button.remove());
			this.buttons.clear();
		});
		plugin.addCommand({
			id: "read-pdf-page",
			name: TEXTS.pageTextCommand,
			checkCallback: (checking) => {
				const leaf = workspace.getMostRecentLeaf();
				const file = leaf ? fileIn(leaf) : null;
				if (!leaf || !file || !isShelfPdf(plugin, file)) return false;
				if (!checking) void this.open(leaf, file);
				return true;
			},
		});
	}

	// Every PDF tab gets the button once; it shows only on a Shelf PDF. (Also called when the Shelf
	// changes: a PDF imported or removed.)
	addButtons(): void {
		this.buttons.forEach((button, view) => {
			if (!button.isConnected) this.buttons.delete(view);
		});
		for (const leaf of this.plugin.app.workspace.getLeavesOfType(PDF_VIEW_TYPE)) {
			const view = pdfViewIn(leaf);
			if (!(view instanceof ItemView)) continue; // Obsidian's PDF view is a file view (an ItemView)
			let button = this.buttons.get(view);
			if (!button) {
				button = view.addAction(ICONS.pageText, TEXTS.pageTextTitle, () => {
					const file = fileIn(view.leaf);
					if (file && isShelfPdf(this.plugin, file)) void this.open(view.leaf, file);
				});
				this.buttons.set(view, button);
			}
			const file = fileIn(leaf);
			button.toggle(file !== null && isShelfPdf(this.plugin, file));
		}
	}

	// The button or the command: the Page text tab in the right sidebar (opened, or the one already
	// there), on this PDF's page on screen, and that page read if it hasn't been.
	async open(pdfLeaf: WorkspaceLeaf, file: TFile): Promise<void> {
		const { workspace } = this.plugin.app;
		const pdfView = pdfViewIn(pdfLeaf);
		const onScreen = pdfView ? readPdfPage(pdfView) : null;
		let leaf = workspace.getLeavesOfType(VIEW_TYPE_PAGE_TEXT)[0] ?? null;
		if (!leaf) {
			leaf = workspace.getRightLeaf(false);
			if (!leaf) return;
			await leaf.setViewState({ type: VIEW_TYPE_PAGE_TEXT, state: { file: file.path, page: onScreen?.page ?? 1 }, active: false });
		}
		await workspace.revealLeaf(leaf); // opens the right sidebar if it's closed
		const view = leaf.view instanceof PageTextView ? leaf.view : null;
		// The PDF stays the tab in front (its Reading time goes on).
		workspace.setActiveLeaf(pdfLeaf, { focus: true });
		if (!view) return;
		const saved = view.getState();
		const page = onScreen?.page ?? (saved.file === file.path ? saved.page : 1);
		const shown = typeof page === "number" ? page : 1;
		view.showPage(pdfLeaf, file, shown);
		await view.readPage(shown);
	}
}
