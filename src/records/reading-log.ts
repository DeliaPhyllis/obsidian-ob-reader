// The Reading log file's table: _Ob Reader/Reading log.csv (step 14, spec §11; stage 2a spec §12).
//
//   Date,Start,Minutes,Seconds,File,View,Language,Language code,Pages read,Words read,Words estimated
//   2026-11-26,20:15,23,1384,Reading/BBC shops.md,Reader,English,en,3,270,
//
// The file has been upgraded (文件升级) three times. Each upgrade happens when Ob Reader starts. An
// older file is upgraded, not called broken. No row is lost, and your own columns stay.
// - Step 15 (v1): View and Language go in after Text. The old rows say Reader and English.
// - Stage 2a step 11: Text is renamed File (a book file isn't a "Text"), and Language code goes in
//   after Language. The old rows say en (v1 read only English).
// - Stage 11.5 step 1: Seconds goes in after Minutes, Words estimated after Words read. Each old
//   row's Seconds is its own Minutes × 60 (5 → 300); its Words estimated stays empty.
// A file from step 14 gets all three upgrades at once.
//
// Ob Reader never keeps the whole log in memory. Each time it writes, it reads the file again,
// changes it, and writes it back (reading-log-file.ts). So anything you changed by hand is
// always kept. The six hand-edit rules of the Vocabulary (spec §9.5) work here like this:
// 1. Excel holds the file: the rows wait (in data.json too) until Excel lets go.
// 2. You save changes in Excel: they're kept, because Ob Reader always reads the file first.
// 3. Excel changes the dates and times: they're written back as 2026-11-26 and 20:15.
// 4. You add your own column: it's kept (new rows leave it empty).
// 5. You delete a row: it stays deleted. (Ob Reader only adds rows, never puts old ones back.)
// 6. A hand edit breaks the file: Ob Reader doesn't touch it, and keeps the rows until it's fixed.
//
// This file only works with text, never with real files, so the tests can check it
// (tests/reading-log.test.ts).

import { BOM, formatCsv, readCsv } from "../csv.ts";
import { type DateOrder, dateOrderOf, readDate } from "../dates.ts";
import { renamedPath } from "../words/sentence-list.ts";
import type { Languages } from "../languages";
import type { LogRow, SessionSnapshot } from "./reading-session";

// The eleven columns, in this order (stage 2a spec §12.1; Seconds and Words estimated: stage 11.5 spec §2.1).
export const LOG_COLUMNS = [
	"Date",
	"Start",
	"Minutes",
	"Seconds",
	"File",
	"View",
	"Language",
	"Language code",
	"Pages read",
	"Words read",
	"Words estimated",
] as const;

// The words in the View column (step 15). They're words in the file, like the column names, not
// words on a button: they stay the same when a later stage translates the buttons, so the
// statistics can always find old rows.
// - Reader: Learning time (LWT mode). Plain view: Reading time (stage 2a).
// - Audio: Listening time (stage 4.5, spec §8): Pages read 0, Words read empty.
export const VIEWS = { reader: "Reader", plainView: "Plain view", audio: "Audio" } as const;

// How a session was read: in which View, and the file's language, as its own name for you to
// read ("Deutsch") and as its code for the program ("de"). See readingKind().
export interface ReadingKind {
	view: string;
	language: string;
	languageCode: string;
}

// Every v1 row (in the file, or waiting in data.json) was read in the Reader, in English.
// Old rows get the cells they don't have yet from here.
export const V1_KIND: ReadingKind = { view: VIEWS.reader, language: "English", languageCode: "en" };

// The columns each upgrade puts in: where each one goes, and what the old rows get: the same text
// for every row, or worked out from each row's own cells ("cell" gives a cell by its column name).
interface NewColumn {
	column: string;
	after: string;
	oldRows: string | ((cell: (column: string) => string) => string);
}
const ADDED_IN_STEP_15: NewColumn[] = [
	{ column: "View", after: "Text", oldRows: V1_KIND.view },
	{ column: "Language", after: "View", oldRows: V1_KIND.language },
];
const ADDED_IN_2A: NewColumn[] = [{ column: "Language code", after: "Language", oldRows: V1_KIND.languageCode }];
const ADDED_IN_11_5: NewColumn[] = [
	{ column: "Seconds", after: "Minutes", oldRows: (cell) => secondsFromMinutes(cell("Minutes")) },
	{ column: "Words estimated", after: "Words read", oldRows: "" },
];

// An old row's Seconds: its Minutes × 60 ("5" → "300"). A Minutes cell that isn't a number (changed
// by hand) gives an empty Seconds: the statistics then use Minutes × 60 themselves (readLogRows).
export function secondsFromMinutes(minutes: string): string {
	const number = Number(minutes.trim());
	if (minutes.trim() === "" || !Number.isFinite(number)) return "";
	return String(Math.round(number * 60));
}

// The Language and Language code cells for a file's saved language (stage 2a spec §12.1):
// "de" → Deutsch, de; "zh" → 中文, zh. The name is the language's own name, from the browser
// (languages.ts), not from a list in the code. A language Ob Reader doesn't know (a name saved as
// typed, spec §9.2) writes what was typed in both cells.
export function readingKind(view: string, savedLanguage: string, languages: Pick<Languages, "find">): ReadingKind {
	const known = languages.find(savedLanguage);
	if (known === null) return { view, language: savedLanguage, languageCode: savedLanguage };
	return { view, language: known.ownName, languageCode: known.code };
}

// A file (or folder) renamed or moved, waiting to be written into the log.
export interface Rename {
	oldPath: string;
	newPath: string;
}

// Something in the file that Ob Reader can't read safely (rule 6).
export type LogProblem =
	| { kind: "not-utf8" } // saved in another text encoding: a file name with Chinese in it would be lost
	| { kind: "open-quote" } // a quote mark (") that's never closed
	| { kind: "missing-column"; column: string };

// What Ob Reader keeps in data.json for the Reading log.
export interface ReadingLogData {
	open: SessionSnapshot[]; // sessions going on now (written as rows at the next start, after a crash)
	waiting: LogRow[]; // rows not written into the file yet (Excel held it, or it was broken)
	renames: Rename[]; // renamed files not written into the file yet
}

// The text of the file after adding these rows and following these renames.
// - "text": the file as it is now (null = there's no file yet).
// - Rows already in the file (the same Date, Start, File and View) aren't added twice. That can
//   happen after Obsidian quits: the row was written, but data.json still had the session.
// - "computerOrder": your computer's date style, for dates like 3/4/2026 (dates.ts).
// Returns the new text, or null when nothing changes, or the problem that stops it.
// "upgraded": the file had an older shape (then its backup is made first, reading-log-file.ts).
export function updateLog(
	text: string | null,
	rows: LogRow[],
	renames: Rename[],
	computerOrder: DateOrder,
): { text: string | null; upgraded: boolean } | { problem: LogProblem } {
	// No file and nothing to add (a rename): don't make a file just for the column names.
	if (text === null && rows.length === 0) return { text: null, upgraded: false };
	const read = readTable(text ?? "");
	if ("problem" in read) return read;
	const { table, header, columns, upgraded } = read;
	const before = BOM + formatCsv(table);

	// Rule 3: dates and times back in Ob Reader's style.
	const body = table.slice(header + 1);
	const order = dateOrderOf(
		body.map((row) => row[columns.date] ?? ""),
		computerOrder,
	);
	for (const row of body) {
		const date = row[columns.date];
		if (date !== undefined) row[columns.date] = readDate(date, order) ?? date;
		const start = row[columns.start];
		if (start !== undefined) row[columns.start] = readTime(start) ?? start;
	}

	// Renamed files: every row from that file (or from a file in that folder) follows.
	for (const row of body) {
		const fileCell = row[columns.file];
		if (fileCell === undefined) continue;
		let path = fileCell;
		for (const rename of renames) path = renamedPath(path, rename.oldPath, rename.newPath);
		row[columns.file] = path;
	}

	// The new rows, each cell in its own column. Your own columns stay empty (rule 4).
	const width = table[header]?.length ?? LOG_COLUMNS.length;
	const known = new Set(
		body.map((row) => sameKey(row[columns.date], row[columns.start], row[columns.file], row[columns.view])),
	);
	for (const row of rows) {
		const key = sameKey(row.date, row.start, row.file, row.view);
		if (known.has(key)) continue;
		known.add(key);
		const cells: string[] = new Array<string>(width).fill("");
		cells[columns.date] = row.date;
		cells[columns.start] = row.start;
		cells[columns.minutes] = String(row.minutes);
		cells[columns.seconds] = String(row.seconds);
		cells[columns.file] = row.file;
		cells[columns.view] = row.view;
		cells[columns.language] = row.language;
		cells[columns.languageCode] = row.languageCode;
		cells[columns.pages] = String(row.pages);
		// Empty = not counted (a comic), 0 = counted, and there was nothing (stage 2a spec §12.1).
		cells[columns.words] = row.words === null ? "" : String(row.words);
		// Empty = nothing guessed (stage 11.5 spec §2.1).
		cells[columns.wordsEstimated] = row.wordsEstimated === null ? "" : String(row.wordsEstimated);
		table.push(cells);
	}

	const after = BOM + formatCsv(table);
	// Nothing to change, and the file is already there and written Ob Reader's way.
	if (text !== null && after === before && text === before) return { text: null, upgraded };
	return { text: after, upgraded };
}

// The rows in the file, as Ob Reader reads them (stage 2b: the upgrade's first Plain view rows; the
// Shelf's Reading time from step 2). Dates and times come back in Ob Reader's style, as updateLog
// would write them; a Minutes cell that isn't a number counts as 0. Rows you deleted are simply gone.
// Seconds (stage 11.5 spec §2.2): an empty cell, or one that isn't a number (a row you added by
// hand), counts as Minutes × 60.
// Stage 11.5 step 8 (the Statistics page): the Language, Pages read, Words read and Words estimated
// cells too. An empty cell, or one that isn't a number, is null ("not counted").
// "renames": renamed files not written into the file yet (their rows get the new path here).
export interface ReadRow {
	date: string;
	start: string;
	minutes: number;
	seconds: number;
	file: string;
	view: string;
	language: string; // "Deutsch": the language's own name
	languageCode: string; // "de"
	pages: number | null;
	words: number | null;
	wordsEstimated: number | null;
}

export function readLogRows(text: string, renames: Rename[], computerOrder: DateOrder): ReadRow[] | { problem: LogProblem } {
	const read = readTable(text);
	if ("problem" in read) return read;
	const { table, header, columns } = read;
	const body = table.slice(header + 1);
	const order = dateOrderOf(
		body.map((row) => row[columns.date] ?? ""),
		computerOrder,
	);
	return body.map((row) => {
		const date = row[columns.date] ?? "";
		const start = row[columns.start] ?? "";
		let file = row[columns.file] ?? "";
		for (const rename of renames) file = renamedPath(file, rename.oldPath, rename.newPath);
		const minutes = numberIn(row[columns.minutes]) ?? 0;
		return {
			date: readDate(date, order) ?? date,
			start: readTime(start) ?? start,
			minutes,
			seconds: numberIn(row[columns.seconds]) ?? minutes * 60,
			file,
			view: (row[columns.view] ?? "").trim(),
			language: (row[columns.language] ?? "").trim(),
			languageCode: (row[columns.languageCode] ?? "").trim(),
			pages: numberIn(row[columns.pages]),
			words: numberIn(row[columns.words]),
			wordsEstimated: numberIn(row[columns.wordsEstimated]),
		};
	});
}

// "20:15", "8:15 PM", "20:15:00" → "20:15". Anything else → null (then it's kept as written).
export function readTime(written: string): string | null {
	const match = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*(am|pm)?$/i.exec(written.trim());
	if (!match) return null;
	let hours = Number(match[1]);
	const minutes = Number(match[2]);
	const half = match[3]?.toLowerCase();
	if (half !== undefined) {
		if (hours < 1 || hours > 12) return null;
		if (half === "am" && hours === 12) hours = 0;
		if (half === "pm" && hours !== 12) hours += 12;
	}
	if (hours > 23 || minutes > 59) return null;
	return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

// data.json → what's kept for the Reading log. Anything missing or broken is left out.
// Rows and sessions saved by v1 get the new shape: "file" instead of v1's "text", and the View,
// Language and Language code they don't have yet (Reader, English, en: see V1_KIND).
// Rows saved before stage 11.5 (still waiting, Excel held the file) get Seconds = Minutes × 60 and
// an empty Words estimated. (Sessions already keep their time in milliseconds: nothing to add.)
export function readingLogDataFrom(saved: unknown): ReadingLogData {
	const data = (typeof saved === "object" && saved !== null ? saved : {}) as Partial<ReadingLogData>;
	const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
	return {
		open: list(data.open).filter(isSnapshot).map((saved) => upgraded<SessionSnapshot>(saved)),
		waiting: list(data.waiting).filter(isRow).map((saved) => upgraded<LogRow>(saved)),
		renames: list(data.renames).filter(isRename),
	};
}

// --- Helpers ---

interface Columns {
	date: number;
	start: number;
	minutes: number;
	seconds: number;
	file: number;
	view: number;
	language: number;
	languageCode: number;
	pages: number;
	words: number;
	wordsEstimated: number;
}

// Read the file into a table, and find the eleven columns by their names (rule 4: you may have
// added your own, or moved them). An empty file gets the column names. A file from step 14, step 15
// or stage 2a is upgraded; any other missing column is a broken file (rule 6).
function readTable(
	text: string,
): { table: string[][]; header: number; columns: Columns; upgraded: boolean } | { problem: LogProblem } {
	if (text.includes(String.fromCharCode(0xfffd))) return { problem: { kind: "not-utf8" } };
	const { rows, unclosedQuote } = readCsv(text);
	if (unclosedQuote) return { problem: { kind: "open-quote" } };

	let header = rows.findIndex((row) => row.some((cell) => cell.trim() !== ""));
	if (header < 0) {
		rows.length = 0;
		rows.push([...LOG_COLUMNS]);
		header = 0;
	}
	const names = (rows[header] ?? []).map((cell) => cell.trim());
	const find = (column: string) => names.indexOf(column);
	const has = (column: string) => find(column) >= 0;
	// Empty rows (Excel sometimes leaves some at the end) are dropped.
	const table = rows.filter((row, index) => index <= header || row.some((cell) => cell.trim() !== ""));

	// One new column goes in just after "after": its name in the header, "oldRows" in every row.
	const addColumn = ({ column, after, oldRows }: NewColumn) => {
		const at = find(after) + 1;
		for (let index = header; index < table.length; index++) {
			const row = table[index];
			if (row === undefined) continue;
			// Worked out before the row changes, while "find" still gives this row's places.
			const value = typeof oldRows === "string" ? oldRows : oldRows((name) => row[find(name)] ?? "");
			while (row.length < at) row.push(""); // a short row: fill it up to there first
			row.splice(at, 0, index === header ? column : value);
		}
		names.splice(at, 0, column);
	};

	// The upgrades. Only a file with Text, and neither File nor Language code, is an old file:
	// - from step 14: neither View nor Language either → all of it at once;
	// - from step 15: both View and Language → only Language code, and Text becomes File.
	// Anything in between (File without Language code, Language code with Text, View without
	// Language …) was changed by hand: that's broken, below. So Ob Reader never guesses "Reader"
	// or "en" for a row that might have said something else.
	const old = has("Text") && !has("File") && !has("Language code");
	const fromStep14 = old && !has("View") && !has("Language");
	const fromStep15 = old && has("View") && has("Language");
	if (fromStep14) ADDED_IN_STEP_15.forEach(addColumn);
	if (fromStep14 || fromStep15) {
		ADDED_IN_2A.forEach(addColumn);
		const textAt = find("Text");
		const headerRow = table[header];
		if (headerRow !== undefined) headerRow[textAt] = "File";
		names[textAt] = "File";
	}
	// Stage 11.5: a file with neither Seconds nor Words estimated (every file from before 1.12.0,
	// and a step 14 or 15 file just upgraded above) gets both. Only one of them there was changed by
	// hand: that's broken, below (so Ob Reader never adds a second Seconds column, or guesses).
	// Minutes and Words read must be there to put them after; if not, the file is broken anyway.
	const from2a = !has("Seconds") && !has("Words estimated") && has("Minutes") && has("Words read");
	if (from2a) ADDED_IN_11_5.forEach(addColumn);

	const columns: Columns = {
		date: find("Date"),
		start: find("Start"),
		minutes: find("Minutes"),
		seconds: find("Seconds"),
		file: find("File"),
		view: find("View"),
		language: find("Language"),
		languageCode: find("Language code"),
		pages: find("Pages read"),
		words: find("Words read"),
		wordsEstimated: find("Words estimated"),
	};
	// The column the message names. A column an upgrade puts in is only "missing" because the file
	// couldn't be upgraded (File while Text is still there; Seconds and Words estimated), so a column
	// that's really gone is named first.
	const upgradeColumns: readonly string[] = has("Text") ? ["File", "Seconds", "Words estimated"] : ["Seconds", "Words estimated"];
	const checkOrder: readonly string[] = [
		...LOG_COLUMNS.filter((column) => !upgradeColumns.includes(column)),
		...upgradeColumns,
	];
	const missing = checkOrder.find((column) => !has(column));
	if (missing !== undefined) return { problem: { kind: "missing-column", column: missing } };
	return { table, header, columns, upgraded: fromStep14 || fromStep15 || from2a };
}

// A cell's number, or null when it's empty or not a number ("x", a cell you typed text into).
function numberIn(cell: string | undefined): number | null {
	if (cell === undefined || cell.trim() === "") return null;
	const number = Number(cell.trim());
	return Number.isFinite(number) ? number : null;
}

// Two rows are the same session when they have the same Date, Start, File and View.
function sameKey(...cells: (string | undefined)[]): string {
	return JSON.stringify(cells.map((cell) => cell ?? ""));
}

// What data.json may still have from v1: "text" instead of "file", and no View, Language or
// Language code; and from before stage 11.5, a row with no seconds or wordsEstimated.
type NewInRows = "seconds" | "wordsEstimated";
type Saved<T> = Omit<T, "file" | keyof ReadingKind | NewInRows> & { file?: string; text?: string } & Partial<ReadingKind> &
	Partial<Pick<LogRow, NewInRows>>;

// A row or session saved by v1 gets the new shape (see V1_KIND). A row saved before stage 11.5
// gets seconds = minutes × 60 and no estimate. One saved by 11.5 stays as it is.
function upgraded<T extends LogRow | SessionSnapshot>(saved: Saved<T>): T {
	const { text, ...rest } = saved;
	const shaped: Record<string, unknown> = {
		...rest,
		file: saved.file ?? text ?? "",
		view: saved.view ?? V1_KIND.view,
		language: saved.language ?? V1_KIND.language,
		languageCode: saved.languageCode ?? V1_KIND.languageCode,
	};
	if (typeof shaped.minutes === "number") {
		// A row (sessions have no minutes: their time is activeMs).
		shaped.seconds ??= shaped.minutes * 60;
	}
	shaped.wordsEstimated ??= null; // rows and sessions (stage 11.5 step 3: a session's guess)
	return shaped as unknown as T;
}

// Missing (saved by v1) or a string.
function isMaybeString(value: unknown): boolean {
	return value === undefined || typeof value === "string";
}

// Its path: "file", or v1's "text".
function hasPath(saved: { file?: unknown; text?: unknown }): boolean {
	return typeof saved.file === "string" || (saved.file === undefined && typeof saved.text === "string");
}

// (View, Language and Language code may be missing: saved by v1. upgraded() fills them in.)
function isSnapshot(value: unknown): value is Saved<SessionSnapshot> {
	const s = value as Saved<SessionSnapshot> | null;
	return (
		typeof s === "object" &&
		s !== null &&
		hasPath(s) &&
		isMaybeString(s.view) &&
		isMaybeString(s.language) &&
		isMaybeString(s.languageCode) &&
		typeof s.startMs === "number" &&
		typeof s.activeMs === "number" &&
		typeof s.pages === "number" &&
		(typeof s.words === "number" || s.words === null) &&
		(s.wordsEstimated === undefined || typeof s.wordsEstimated === "number" || s.wordsEstimated === null)
	);
}

function isRow(value: unknown): value is Saved<LogRow> {
	const r = value as Saved<LogRow> | null;
	return (
		typeof r === "object" &&
		r !== null &&
		typeof r.date === "string" &&
		typeof r.start === "string" &&
		typeof r.minutes === "number" &&
		(r.seconds === undefined || typeof r.seconds === "number") && // missing: saved before stage 11.5
		hasPath(r) &&
		isMaybeString(r.view) &&
		isMaybeString(r.language) &&
		isMaybeString(r.languageCode) &&
		typeof r.pages === "number" &&
		(typeof r.words === "number" || r.words === null) &&
		(r.wordsEstimated === undefined || typeof r.wordsEstimated === "number" || r.wordsEstimated === null)
	);
}

function isRename(value: unknown): value is Rename {
	const r = value as Rename | null;
	return typeof r === "object" && r !== null && typeof r.oldPath === "string" && typeof r.newPath === "string";
}
