// Our look for a book in Plain view (spec §3, §6): the CSS (样式表) that Plain view puts into
// every page of the book, on top of the book's own CSS.
// It takes Obsidian's theme colors, so a book follows light and dark at once.
// The book's own styling (centered titles, small capitals, indents) and its own font stay.
// Step 5: the font size and the line spacing from the Aa panel (one look for all books).
// This file is pure (no Obsidian inside), so it has automatic tests (tests/book-css.test.ts).

// The colors of Obsidian's theme right now (read in plain-view.ts).
export interface BookColors {
	background: string; // Obsidian's --background-primary
	text: string; // --text-normal
	link: string; // --text-accent
	dark: boolean; // a dark theme?
}

// The Aa panel's two numbers (spec §6).
export interface BookLook {
	fontSize: number; // a percentage of the book's own size: 100 = as the book made it
	lineSpacing: number; // the line height: 1.4 = 1.4 times the font size
}

// The limits of a number you change with − and + (spec §6). One rule for both numbers.
export interface StepLimits {
	min: number;
	max: number;
	step: number; // one click of − or +
	start: number; // the default
}
export const FONT_SIZE: StepLimits = { min: 60, max: 200, step: 10, start: 100 };
export const LINE_SPACING: StepLimits = { min: 1, max: 2.4, step: 0.1, start: 1.4 };

// A number from data.json (or anywhere): inside the limits, on a step. Anything else: the default.
export function withinLimits(value: unknown, limits: StepLimits): number {
	if (typeof value !== "number" || !Number.isFinite(value)) return limits.start;
	const steps = Math.round((value - limits.min) / limits.step);
	return onStep(Math.min(limits.max, Math.max(limits.min, limits.min + steps * limits.step)));
}

// One click of − (direction -1) or + (direction 1). It stops at the limits.
export function stepped(value: number, direction: 1 | -1, limits: StepLimits): number {
	return withinLimits(value + direction * limits.step, limits);
}

// Every value between the limits, smallest first (for the drop-downs in Settings).
export function allSteps(limits: StepLimits): number[] {
	const values: number[] = [];
	for (let i = 0; limits.min + i * limits.step <= limits.max + 1e-9; i++) values.push(onStep(limits.min + i * limits.step));
	return values;
}

// 1.4 + 0.1 is 1.5000000000000002 for a computer (floating point, 浮点数); this rounds it to 1.5.
function onStep(value: number): number {
	return Math.round(value * 1000) / 1000;
}

export function bookCss(colors: BookColors, look: BookLook): string {
	// "!important" makes ours win over the book's own CSS.
	// "color-scheme" tells the browser light or dark, for the scroll bar.
	// The rule: text and background colors are always the theme's, on every part of the page
	// ("body *"), because many books color their text black, which can't be read in dark.
	// (Found in build step 1: Alice's own CSS says color:#000000.)
	// Font size: the whole page's size, as a percentage. A book's sizes in "em" and "%" follow it by
	// themselves; its fixed sizes (12pt, small) follow the variable --ob-reader-font-scale
	// (scaleFontSizes below). Line spacing: on every part of the page, because books set their own.
	return [
		`html { color-scheme: ${colors.dark ? "dark" : "light"}; font-size: ${look.fontSize}% !important; ${FONT_SCALE}: ${look.fontSize / 100}; }`,
		`html, body { background: ${colors.background} !important; color: ${colors.text} !important; }`,
		`body * { color: inherit !important; background-color: transparent !important; }`,
		`html, body, body * { line-height: ${look.lineSpacing} !important; }`,
		`a:link, a:visited { color: ${colors.link} !important; }`,
	].join("\n");
}

// The CSS variable that holds the Font size as a number (1.2 = 120%).
const FONT_SCALE = "--ob-reader-font-scale";

// The browser's sizes for the size words, in rem (1rem = the page's font size, which A+ changes).
const SIZE_WORDS: Record<string, string> = {
	"xx-small": "0.5625rem",
	"x-small": "0.625rem",
	small: "0.8125rem",
	medium: "1rem",
	large: "1.125rem",
	"x-large": "1.5rem",
	"xx-large": "2rem",
	"xxx-large": "3rem",
};

// A book's fixed text sizes made to follow the Font size (spec §6: "it wins over the book's own CSS").
// "font-size: 12pt" or "14px" doesn't change when the page's size changes, nor does "small", so:
//   font-size: 12pt   →  font-size: calc(12pt * var(--ob-reader-font-scale, 1))
//   font-size: small  →  font-size: 0.8125rem
// Sizes in em, %, rem, "smaller" and "larger" already follow; they stay as they are.
// Used on the book's CSS files, its <style> parts and style="…" attributes. Only in memory:
// the book file itself is never changed.
export function scaleFontSizes(css: string): string {
	// A pattern (正则表达式): "font-size", ":", then the value, up to ";", "}", "!" or a quote.
	return css.replace(/(font-size\s*:\s*)([^;}!"']+)/gi, (whole, start: string, value: string) => {
		const trimmed = value.trim();
		const after = value.slice(value.indexOf(trimmed) + trimmed.length); // spaces before "!important"
		const fixed = /^(\d*\.?\d+)(px|pt|pc|in|cm|mm|q)$/i.exec(trimmed);
		if (fixed) return `${start}calc(${trimmed} * var(${FONT_SCALE}, 1))${after}`;
		const word = SIZE_WORDS[trimmed.toLowerCase()];
		return word ? `${start}${word}${after}` : whole;
	});
}
