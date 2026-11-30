// Our look for a book in Plain view (spec §3, §6): the CSS (样式表) that Plain view puts into
// every page of the book, on top of the book's own CSS.
// It takes Obsidian's theme colors, so a book follows light and dark at once.
// The book's own styling (centered titles, small capitals, indents) and its own font stay.
// (Font size and line spacing come in step 5.)

// The colors of Obsidian's theme right now (read in plain-view.ts).
export interface BookColors {
	background: string; // Obsidian's --background-primary
	text: string; // --text-normal
	link: string; // --text-accent
	dark: boolean; // a dark theme?
}

export function bookCss(colors: BookColors): string {
	// "!important" makes our colors win over the book's own CSS.
	// "color-scheme" tells the browser light or dark, for the scroll bar.
	// The rule: text and background colors are always the theme's, on every part of the page
	// ("body *"), because many books color their text black, which can't be read in dark.
	// (Found in build step 1: Alice's own CSS says color:#000000.)
	return [
		`html { color-scheme: ${colors.dark ? "dark" : "light"}; }`,
		`html, body { background: ${colors.background} !important; color: ${colors.text} !important; }`,
		`body * { color: inherit !important; background-color: transparent !important; }`,
		`a:link, a:visited { color: ${colors.link} !important; }`,
	].join("\n");
}
