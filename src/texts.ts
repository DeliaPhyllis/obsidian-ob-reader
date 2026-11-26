// Every button and message text lives here, in one place,
// so a later stage can translate them (spec §1, §17).
// "export" (导出) lets the other files use this list.
export const TEXTS = {
	ribbonTooltip: "Ob Reader",
	helloMessage: "Hello from Ob Reader!",
	loadedLog: "Ob Reader loaded",

	// Step 2: opening a Text
	openInReader: "Open in Ob Reader",
	backToNote: "Back to the note",
	readerTabNoFile: "Ob Reader",
	emptyText: "This Text has nothing to read.",
	txtTaken: "Ob Reader can't open .txt files, because another plugin already opens them.",

	// Step 3: clicking a Word. Shows "You clicked: Teacher's → teacher",
	// or just "You clicked: cat" when the text and the Word look the same.
	youClicked: (written: string, word: string) =>
		written.toLowerCase() === word ? `You clicked: ${written}` : `You clicked: ${written} → ${word}`,

	// Step 4: Pages and Settings
	pageOf: (page: number, pageCount: number) => `Page ${page} of ${pageCount}`,
	previousPage: "Previous page",
	nextPage: "Next page",
	settingsReading: "Reading",
	settingsPageSize: "Page size",
	settingsPageSizeHelp: "How much of a Text you see at one time. A Page always ends where a paragraph ends.",
	pageSizeShort: "Short (about 180 words)",
	pageSizeLong: "Long (about 320 words)",
	pageSizeNone: "No pages",
};
