// The Reading log file's table: _Ob Reader/Reading log.csv (step 14, spec §11).
//
//   Date,Start,Minutes,Text,View,Language,Pages read,Words read
//   2026-11-26,20:15,23,Reading/BBC shops.md,Reader,English,3,270
//
// View and Language came in step 15. A file written before (by step 14) doesn't have them: it's
// upgraded (文件升级), not called broken. They go in after Text, and the old rows say Reader and
// English, because v1 had nothing else. No row is lost, and your own columns stay.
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

import { BOM, formatCsv, readCsv } from "./csv.ts";
import { type DateOrder, dateOrderOf, readDate } from "./dates.ts";
import { renamedPath } from "./sentence-list.ts";
import type { LogRow, SessionSnapshot } from "./reading-session";

// The eight columns, in this order (spec §11).
export const LOG_COLUMNS = ["Date", "Start", "Minutes", "Text", "View", "Language", "Pages read", "Words read"] as const;

// The words in the View and Language columns (step 15). They're words in the file, like the
// column names, not words on a button: they stay the same when a later stage translates the
// buttons, so the statistics can always find old rows.
// - Stage 2a adds a second View here: plainView: "Plain view" (Reading time).
// - Stage 11 adds more languages here.
export const VIEWS = { reader: "Reader" } as const;
export const LANGUAGES = { english: "English" } as const;

// How a session was read: in which View, and the Text's language.
export interface ReadingKind {
	view: string;
	language: string;
}

// Rows from before step 15 (in the file, or waiting in data.json) say nothing about it.
// v1 had only the Reader and English, so that's what they were.
export const BEFORE_STEP_15: ReadingKind = { view: VIEWS.reader, language: LANGUAGES.english };

// The columns step 15 adds to a file from step 14: where each one goes, and what the old rows get.
const ADDED_IN_STEP_15 = [
	{ column: "View", after: "Text", oldRows: BEFORE_STEP_15.view },
	{ column: "Language", after: "View", oldRows: BEFORE_STEP_15.language },
] as const;

// A Text renamed or moved, waiting to be written into the log.
export interface Rename {
	oldPath: string;
	newPath: string;
}

// Something in the file that Ob Reader can't read safely (rule 6).
export type LogProblem =
	| { kind: "not-utf8" } // saved in another text encoding: a Text name with Chinese in it would be lost
	| { kind: "open-quote" } // a quote mark (") that's never closed
	| { kind: "missing-column"; column: string };

// What Ob Reader keeps in data.json for the Reading log.
export interface ReadingLogData {
	open: SessionSnapshot[]; // sessions going on now (written as rows at the next start, after a crash)
	waiting: LogRow[]; // rows not written into the file yet (Excel held it, or it was broken)
	renames: Rename[]; // renamed Texts not written into the file yet
}

// The text of the file after adding these rows and following these renames.
// - "text": the file as it is now (null = there's no file yet).
// - Rows already in the file (the same Date, Start and Text) aren't added twice. That can happen
//   after Obsidian quits: the row was written, but data.json still had the session.
// - "computerOrder": your computer's date style, for dates like 3/4/2026 (dates.ts).
// Returns the new text, or null when nothing changes, or the problem that stops it.
export function updateLog(
	text: string | null,
	rows: LogRow[],
	renames: Rename[],
	computerOrder: DateOrder,
): { text: string | null } | { problem: LogProblem } {
	// No file and nothing to add (a rename): don't make a file just for the column names.
	if (text === null && rows.length === 0) return { text: null };
	const read = readTable(text ?? "");
	if ("problem" in read) return read;
	const { table, header, columns } = read;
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

	// Renamed Texts: every row from that Text (or from a Text in that folder) follows.
	for (const row of body) {
		const textCell = row[columns.text];
		if (textCell === undefined) continue;
		let path = textCell;
		for (const rename of renames) path = renamedPath(path, rename.oldPath, rename.newPath);
		row[columns.text] = path;
	}

	// The new rows, each cell in its own column. Your own columns stay empty (rule 4).
	const width = table[header]?.length ?? LOG_COLUMNS.length;
	const known = new Set(
		body.map((row) => sameKey(row[columns.date], row[columns.start], row[columns.text], row[columns.view])),
	);
	for (const row of rows) {
		const key = sameKey(row.date, row.start, row.text, row.view);
		if (known.has(key)) continue;
		known.add(key);
		const cells: string[] = new Array<string>(width).fill("");
		cells[columns.date] = row.date;
		cells[columns.start] = row.start;
		cells[columns.minutes] = String(row.minutes);
		cells[columns.text] = row.text;
		cells[columns.view] = row.view;
		cells[columns.language] = row.language;
		cells[columns.pages] = String(row.pages);
		cells[columns.words] = String(row.words);
		table.push(cells);
	}

	const after = BOM + formatCsv(table);
	// Nothing to change, and the file is already there and written Ob Reader's way.
	if (text !== null && after === before && text === before) return { text: null };
	return { text: after };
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
// Rows and sessions saved before step 15 have no View or Language: they get Reader and English.
export function readingLogDataFrom(saved: unknown): ReadingLogData {
	const data = (typeof saved === "object" && saved !== null ? saved : {}) as Partial<ReadingLogData>;
	const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
	return {
		open: list(data.open).filter(isSnapshot).map(withKind),
		waiting: list(data.waiting).filter(isRow).map(withKind),
		renames: list(data.renames).filter(isRename),
	};
}

// --- Helpers ---

interface Columns {
	date: number;
	start: number;
	minutes: number;
	text: number;
	view: number;
	language: number;
	pages: number;
	words: number;
}

// Read the file into a table, and find the eight columns by their names (rule 4: you may have
// added your own, or moved them). An empty file gets the column names. A file from step 14
// gets View and Language (the upgrade); any other missing column is a broken file (rule 6).
function readTable(
	text: string,
): { table: string[][]; header: number; columns: Columns } | { problem: LogProblem } {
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
	// Empty rows (Excel sometimes leaves some at the end) are dropped.
	const table = rows.filter((row, index) => index <= header || row.some((cell) => cell.trim() !== ""));

	// The upgrade: only a file that has Text, but neither View nor Language, is from step 14.
	// (A file that has one of them but not the other was changed by hand: that's broken, below.
	// So Ob Reader never guesses "Reader" for a row that might have said "Plain view".)
	const fromStep14 = find("Text") >= 0 && ADDED_IN_STEP_15.every(({ column }) => find(column) < 0);
	if (fromStep14) {
		for (const { column, after, oldRows } of ADDED_IN_STEP_15) {
			const at = find(after) + 1; // just after Text (View), then just after View (Language)
			for (let index = header; index < table.length; index++) {
				const row = table[index];
				if (row === undefined) continue;
				while (row.length < at) row.push(""); // a short row: fill it up to there first
				row.splice(at, 0, index === header ? column : oldRows);
			}
			names.splice(at, 0, column);
		}
	}

	const columns: Columns = {
		date: find("Date"),
		start: find("Start"),
		minutes: find("Minutes"),
		text: find("Text"),
		view: find("View"),
		language: find("Language"),
		pages: find("Pages read"),
		words: find("Words read"),
	};
	const missing = LOG_COLUMNS.find((column) => find(column) < 0);
	if (missing !== undefined) return { problem: { kind: "missing-column", column: missing } };
	return { table, header, columns };
}

// Two rows are the same session when they have the same Date, Start, Text and View.
function sameKey(...cells: (string | undefined)[]): string {
	return JSON.stringify(cells.map((cell) => cell ?? ""));
}

// A row or session saved before step 15 gets Reader and English (see BEFORE_STEP_15).
function withKind<T extends Partial<ReadingKind>>(saved: T): T & ReadingKind {
	return { ...saved, view: saved.view ?? BEFORE_STEP_15.view, language: saved.language ?? BEFORE_STEP_15.language };
}

// Missing (saved before step 15) or a string.
function isMaybeString(value: unknown): boolean {
	return value === undefined || typeof value === "string";
}

// (View and Language may be missing: saved before step 15. withKind fills them in.)
function isSnapshot(value: unknown): value is SessionSnapshot {
	const s = value as SessionSnapshot | null;
	return (
		typeof s === "object" &&
		s !== null &&
		typeof s.text === "string" &&
		isMaybeString(s.view) &&
		isMaybeString(s.language) &&
		typeof s.startMs === "number" &&
		typeof s.activeMs === "number" &&
		typeof s.pages === "number" &&
		typeof s.words === "number"
	);
}

function isRow(value: unknown): value is LogRow {
	const r = value as LogRow | null;
	return (
		typeof r === "object" &&
		r !== null &&
		typeof r.date === "string" &&
		typeof r.start === "string" &&
		typeof r.minutes === "number" &&
		typeof r.text === "string" &&
		isMaybeString(r.view) &&
		isMaybeString(r.language) &&
		typeof r.pages === "number" &&
		typeof r.words === "number"
	);
}

function isRename(value: unknown): value is Rename {
	const r = value as Rename | null;
	return typeof r === "object" && r !== null && typeof r.oldPath === "string" && typeof r.newPath === "string";
}
