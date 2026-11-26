// Ob Reader: the main file. Obsidian starts the plugin from here.

// "import" (导入) borrows ready-made tools from Obsidian:
//   Plugin = the blueprint every Obsidian plugin is built on
//   Notice = the small message box at the top right of the screen
import { Notice, Plugin } from "obsidian";

// Every button and message text lives here, in one place,
// so a later stage can translate them (spec §1).
const TEXTS = {
	ribbonTooltip: "Ob Reader",
	helloMessage: "Hello from Ob Reader!",
	loadedLog: "Ob Reader loaded",
};

// Our plugin is a class (类): a blueprint for an object.
// "extends Plugin" means "Ob Reader is a kind of Obsidian plugin".
export default class ObReaderPlugin extends Plugin {
	// onload runs once, when Obsidian turns the plugin on.
	async onload() {
		// Add an icon to the left ribbon (功能区).
		// "book-open" is the name of the 📖 picture in Obsidian's icon set.
		// The part after "=>" runs every time you click the icon.
		this.addRibbonIcon("book-open", TEXTS.ribbonTooltip, () => {
			new Notice(TEXTS.helloMessage);
		});

		// Write a line in the developer console (控制台, Ctrl+Shift+I).
		console.log(TEXTS.loadedLog);
	}

	// onunload runs when the plugin is turned off.
	// Obsidian removes the ribbon icon for us, so there is nothing to do yet.
	onunload() {}
}
