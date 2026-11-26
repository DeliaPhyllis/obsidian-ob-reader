// Ob Reader: the main file. Obsidian starts the plugin from here.

// "import" (导入) borrows ready-made tools, from Obsidian and from our own files.
import { MarkdownView, Notice, Plugin, TFile, WorkspaceLeaf } from "obsidian";
import { ReaderView, VIEW_TYPE_READER } from "./reader-view";
import { ICONS } from "./icons";
import { TEXTS } from "./texts";

// Our plugin is a class (类): a blueprint for an object.
// "extends Plugin" means "Ob Reader is a kind of Obsidian plugin".
export default class ObReaderPlugin extends Plugin {
	// The 🎓 buttons we added to normal notes, so we can remove them when the plugin stops.
	private noteButtons = new Map<MarkdownView, HTMLElement>();

	// onload runs once, when Obsidian turns the plugin on.
	async onload() {
		// The "hello" icon from step 1, in the left ribbon (功能区).
		this.addRibbonIcon(ICONS.reader, TEXTS.ribbonTooltip, () => {
			new Notice(TEXTS.helloMessage);
		});

		// 1. Tell Obsidian about our view: "when someone asks for an ob-reader-view,
		//    build a new ReaderView".
		this.registerView(VIEW_TYPE_READER, (leaf) => new ReaderView(leaf));

		// 2. Teach Obsidian the .txt file type: every .txt file opens in the Reader.
		try {
			this.registerExtensions(["txt"], VIEW_TYPE_READER);
		} catch (error) {
			// This only fails if another plugin already opens .txt files.
			new Notice(TEXTS.txtTaken);
			console.error(error);
		}

		// 3. Right-click a .md or .txt file → "Open in Ob Reader" (in a new tab).
		//    "file-menu" is the event Obsidian sends when it builds a file's right-click menu.
		this.registerEvent(
			this.app.workspace.on("file-menu", (menu, file) => {
				if (!(file instanceof TFile) || !isText(file)) return;
				menu.addItem((item) =>
					item
						.setTitle(TEXTS.openInReader)
						.setIcon(ICONS.reader)
						.onClick(() => void this.openInReader(file, this.app.workspace.getLeaf("tab"))),
				);
			}),
		);

		// 4. A 🎓 button at the top right of every normal note.
		//    "layout-change" is sent whenever tabs open, close or change.
		this.app.workspace.onLayoutReady(() => this.addNoteButtons());
		this.registerEvent(this.app.workspace.on("layout-change", () => this.addNoteButtons()));

		// Write a line in the developer console (控制台, Ctrl+Shift+I).
		// eslint-disable-next-line no-console -- we want to see this line (step 1 check)
		console.log(TEXTS.loadedLog);
	}

	// onunload runs when the plugin is turned off.
	// Obsidian removes most things by itself; the 🎓 buttons on notes we remove here.
	onunload() {
		this.noteButtons.forEach((button) => button.remove());
		this.noteButtons.clear();
	}

	// Show a file in the Reader, in the given tab (leaf).
	private async openInReader(file: TFile, leaf: WorkspaceLeaf): Promise<void> {
		await leaf.setViewState({ type: VIEW_TYPE_READER, state: { file: file.path }, active: true });
	}

	// Look at every open tab. Each normal note without a 🎓 button gets one.
	private addNoteButtons(): void {
		// Forget buttons whose note was closed.
		this.noteButtons.forEach((button, view) => {
			if (!button.isConnected) this.noteButtons.delete(view);
		});

		this.app.workspace.iterateAllLeaves((leaf) => {
			const view = leaf.view;
			if (!(view instanceof MarkdownView) || this.noteButtons.has(view)) return;
			const button = view.addAction(ICONS.reader, TEXTS.openInReader, () => {
				// Open the note in the Reader, in this same tab.
				if (view.file) void this.openInReader(view.file, view.leaf);
			});
			this.noteButtons.set(view, button);
		});
	}
}

// Is this file a Text the Reader can open?
function isText(file: TFile): boolean {
	return file.extension === "md" || file.extension === "txt";
}
