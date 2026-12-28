// Reading dates written in any style (step 13, spec §9.5 rule 3).
//
// Ob Reader writes dates as 2026-11-25. But when you open the Vocabulary in Excel and save it,
// Excel writes them in your computer's date style (日期格式) instead:
//   11/25/2026 (the US style, yours), 25/11/2026 (the UK style), 2026/11/25 (the Chinese style),
//   25.11.2026, 2026年11月25日, 25-Nov-26, November 25, 2026 …
// This file turns all of those back into 2026-11-25.
//
// The hard case is "3/4/2026": is it March 4 (month first, US) or April 3 (day first, UK)?
// One date can't tell, but the whole file can: Excel writes every date in the same style,
// so if any date in the file is "11/25/2026", 25 can only be the day, and the file is month-first.
// Only when no date in the file settles it do we use your computer's own style.
//
// This file knows nothing about Obsidian, so the tests can check it on its own (tests/dates.test.ts).

// Which number comes first in dates like 3/4/2026: the month ("mdy") or the day ("dmy").
export type DateOrder = "mdy" | "dmy";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

// Read one date. Returns "2026-11-25", or null when it isn't a date we can read
// (then the cell is kept exactly as written).
export function readDate(written: string, order: DateOrder): string | null {
	const parts = dateParts(written);
	if (!parts) return null;
	if (parts.kind === "serial") return fromSerial(parts.serial);
	if (parts.kind === "year-first") return isoDate(parts.year, parts.month, parts.day);
	if (parts.kind === "named") return isoDate(parts.year, parts.month, parts.day);
	// Two numbers then the year: "3/4/2026".
	const [month, day] = order === "mdy" ? [parts.a, parts.b] : [parts.b, parts.a];
	return isoDate(parts.year, month, day);
}

// Look at every date in a file, and decide which number comes first in dates like 3/4/2026.
// "fallback" is your computer's own style, for a file where no date settles it.
export function dateOrderOf(cells: string[], fallback: DateOrder): DateOrder {
	for (const cell of cells) {
		const parts = dateParts(cell);
		if (!parts || parts.kind !== "two-numbers") continue;
		if (parts.a > 12 && parts.b <= 12) return "dmy"; // "25/11/2026": 25 can only be the day
		if (parts.b > 12 && parts.a <= 12) return "mdy"; // "11/25/2026"
	}
	return fallback;
}

// Is this a day as Ob Reader writes it, "2026-12-28"?
export function isDay(written: string): boolean {
	return /^\d{4}-\d{2}-\d{2}$/.test(written);
}

// The later of two days (release 1.15.0). One that isn't a day ("" or something typed by hand) loses
// to one that is; when neither is, the first stays.
export function laterDay(a: string, b: string): string {
	if (!isDay(b)) return a;
	return isDay(a) && a > b ? a : b;
}

// --- Helpers ---

type DateParts =
	| { kind: "year-first"; year: number; month: number; day: number } // 2026-11-25, 2026/11/25, 2026年11月25日
	| { kind: "two-numbers"; a: number; b: number; year: number } // 11/25/2026 or 25/11/2026
	| { kind: "named"; year: number; month: number; day: number } // 25-Nov-26, November 25, 2026
	| { kind: "serial"; serial: number }; // 46351: Excel's own day number

function dateParts(written: string): DateParts | null {
	let text = written.trim().toLowerCase();
	if (text === "") return null;
	// A time after the date ("2026/11/25 0:00", "2026-11-25T08:30") is dropped.
	text = text.replace(/[ t]\d{1,2}:\d{2}(:\d{2}(\.\d+)?)?\s*(am|pm)?z?$/, "").trim();
	// A weekday before or after the date ("Wednesday, November 25, 2026", "2026年11月25日星期三") is dropped.
	text = text
		.replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s*/, "")
		.replace(/\s*(星期|周)[一二三四五六日天]$/, "")
		.trim();

	// Excel's own day number: "46351" (when a date cell is shown as a plain number).
	if (/^\d{5}$/.test(text)) return { kind: "serial", serial: Number(text) };

	// The year first: 2026-11-25, 2026/11/25, 2026.11.25, 2026年11月25日.
	let match = /^(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*日?$/.exec(text);
	if (match) return { kind: "year-first", year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };

	// Two numbers, then the year: 11/25/2026, 25.11.2026, 25-11-26.
	match = /^(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{2}|\d{4})$/.exec(text);
	if (match) return { kind: "two-numbers", a: Number(match[1]), b: Number(match[2]), year: fullYear(match[3]) };

	// A month name, day first: 25-Nov-26, 25 November 2026, 25. Nov. 2026.
	match = /^(\d{1,2})\.?[\s-]*([a-z]+)\.?[\s,-]*(\d{2}|\d{4})$/.exec(text);
	if (match) return named(match[2], Number(match[1]), match[3]);

	// A month name first: Nov 25, 2026, November 25 2026, Nov-25-2026.
	match = /^([a-z]+)\.?[\s-]*(\d{1,2})(st|nd|rd|th)?[\s,-]+(\d{2}|\d{4})$/.exec(text);
	if (match) return named(match[1], Number(match[2]), match[4]);

	return null;
}

function named(monthName: string | undefined, day: number, year: string | undefined): DateParts | null {
	const month = MONTHS.indexOf((monthName ?? "").slice(0, 3)) + 1;
	if (month === 0 || (monthName ?? "").length < 3) return null;
	return { kind: "named", year: fullYear(year), month, day };
}

// "26" → 2026. (Excel's own rule: 00–29 are 2000–2029, 30–99 are 1930–1999.)
function fullYear(written: string | undefined): number {
	const year = Number(written);
	if ((written ?? "").length === 4) return year;
	return year < 30 ? 2000 + year : 1900 + year;
}

// Excel counts days from 1899-12-30: day 46351 is 2026-11-25.
// Only numbers between 1950 and 2150 are taken as dates.
function fromSerial(serial: number): string | null {
	if (serial < 18264 || serial > 91310) return null;
	const date = new Date(Date.UTC(1899, 11, 30) + serial * 24 * 60 * 60 * 1000);
	return isoDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

// "2026-11-25", or null for a day that doesn't exist (February 30, month 13).
function isoDate(year: number, month: number, day: number): string | null {
	if (month < 1 || month > 12 || day < 1 || year < 1000 || year > 9999) return null;
	const date = new Date(Date.UTC(year, month - 1, day));
	if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
	return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
