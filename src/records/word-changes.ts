// The Word changes file's table: _Ob Reader/Word changes.csv (stage 11.5 spec §3).
//
//   Date,Language,Language code,From,To,Count
//   2026-12-20,English,en,New,Known,312
//   2026-12-20,English,en,New,Learning 1,9
//   2026-12-20,Deutsch,de,Learning 1,Learning 2,2
//
// How many Words changed Status each day, per language and per from → to pair (way A, chosen
// 2026-12-19): counts only, not which Words. One row per day + language + pair: a new change adds to
// that row's Count (a Finish page of 312 Words adds 312 to one row). Undo takes its counts back
// ("-1"): never below 0, and a row that reaches 0 is removed.
//
// The Status words are the Vocabulary file's own (New, Learning 1 … Known, Ignored), and Language is
// the language's own name (English, Deutsch, Dansk), like the Reading log's View and Language: they
// never change with the interface language, so the statistics always find old rows.
//
// Ob Reader never keeps the table in memory. Each time it writes, it reads the file again, changes
// it, and writes it back (word-changes-file.ts). The six hand-edit rules of the Reading log
// (reading-log.ts) work here like this:
// 1. Excel holds the file: the counts wait (in data.json too) until Excel lets go.
// 2. You save changes in Excel: they're kept, because Ob Reader always reads the file first.
// 3. Excel changes the dates: they're written back as 2026-12-20.
// 4. You add your own column: it's kept (new rows leave it empty).
// 5. You delete a row: it stays deleted. (A later change that day makes a new row with only the new
//    count; Ob Reader never puts the old count back.)
// 6. A hand edit breaks the file (also a Count that isn't a whole number): Ob Reader doesn't touch it,
//    and keeps the counts until it's fixed.
//
// This file only works with text, never with real files, so the tests can check it
// (tests/word-changes.test.ts).

import { BOM, formatCsv, readCsv } from "../csv.ts";
import { type DateOrder, dateOrderOf, readDate } from "../dates.ts";
import type { Status } from "../words/statuses.ts";
import { STATUS_IN_FILE } from "../words/vocabulary.ts";

// The six columns, in this order (stage 11.5 spec §3.1).
export const CHANGES_COLUMNS = ["Date", "Language", "Language code", "From", "To", "Count"] as const;

// How each Status is written in the From and To columns: the Vocabulary file's own words, and "New"
// (a New Word has no row in the Vocabulary, so the Vocabulary never writes it).
export const STATUS_WORDS: Record<Status, string> = { new: "New", ...STATUS_IN_FILE };

// A count waiting to go into the file: "count" Words changed from → to on that day, in that
// language. A negative count is an Undo taking counts back.
export interface WordChange {
	date: string; // "2026-12-20"
	language: string; // "Deutsch": the language's own name
	languageCode: string; // "de"
	from: string; // "New"
	to: string; // "Learning 1"
	count: number;
}

// Something in the file that Ob Reader can't read safely (rule 6).
export type ChangesProblem =
	| { kind: "not-utf8" } // saved in another text encoding
	| { kind: "open-quote" } // a quote mark (") that's never closed
	| { kind: "missing-column"; column: string }
	| { kind: "not-a-count"; line: number; cell: string }; // a Count that isn't a whole number

// Add one change to the counts waiting. The same day, language and pair is one count: +1 and +1 make
// 2; +1 and -1 make nothing (taken out of the list). So a Finish page of 300 Words waits as one entry.
export function withChange(waiting: WordChange[], change: WordChange): WordChange[] {
	const key = keyOf(change);
	const index = waiting.findIndex((other) => keyOf(other) === key);
	if (index < 0) return change.count === 0 ? waiting : [...waiting, { ...change }];
	const list = [...waiting];
	const old = list[index] as WordChange;
	const count = old.count + change.count;
	if (count === 0) list.splice(index, 1);
	else list[index] = { ...old, count };
	return list;
}

// The text of the file after adding these counts.
// - "text": the file as it is now (null = there's no file yet).
// - "computerOrder": your computer's date style, for dates like 3/4/2026 (dates.ts).
// Returns the new text, or null when nothing changes, or the problem that stops it.
export function updateChanges(
	text: string | null,
	changes: WordChange[],
	computerOrder: DateOrder,
): { text: string | null } | { problem: ChangesProblem } {
	// No file and nothing to add (only Undo counts): don't make a file just for the column names.
	if (text === null && !changes.some((change) => change.count > 0)) return { text: null };
	const read = readTable(text ?? "");
	if ("problem" in read) return read;
	const { table, header, columns } = read;
	const before = BOM + formatCsv(table);

	// Rule 3: dates back in Ob Reader's style.
	const order = dateOrderOf(
		table.slice(header + 1).map((row) => row[columns.date] ?? ""),
		computerOrder,
	);
	for (const row of table.slice(header + 1)) {
		const date = row[columns.date];
		if (date !== undefined) row[columns.date] = readDate(date, order) ?? date;
	}

	const width = table[header]?.length ?? CHANGES_COLUMNS.length;
	for (const change of changes) {
		const key = keyOf(change);
		const at = table.findIndex(
			(row, index) =>
				index > header &&
				keyOf({
					date: row[columns.date] ?? "",
					languageCode: row[columns.languageCode] ?? "",
					from: row[columns.from] ?? "",
					to: row[columns.to] ?? "",
				}) === key,
		);
		const row = table[at];
		if (row === undefined) {
			// A new row (an Undo of a row you deleted adds nothing: never below 0).
			if (change.count <= 0) continue;
			const cells: string[] = new Array<string>(width).fill("");
			cells[columns.date] = change.date;
			cells[columns.language] = change.language;
			cells[columns.languageCode] = change.languageCode;
			cells[columns.from] = change.from;
			cells[columns.to] = change.to;
			cells[columns.count] = String(change.count);
			table.push(cells);
			continue;
		}
		const count = Math.max(0, Number((row[columns.count] ?? "").trim()) + change.count);
		if (count === 0) table.splice(at, 1);
		else row[columns.count] = String(count);
	}

	const after = BOM + formatCsv(table);
	// Nothing to change, and the file is already there and written Ob Reader's way.
	if (text !== null && after === before && text === before) return { text: null };
	return { text: after };
}

// Undo (stage 11.5 spec §3.2): which counts an Undo takes back. For each Word in the before picture:
// its Status in the picture → its Status now, if they differ (the action counted exactly that, +1).
// An Undo can only run when no newer change touched its Words (words/undo.ts), so "now" is still
// what the action made. An Undo that changes no Status (a Sentence put back) takes nothing back.
export function undoneChanges(
	picture: { rows: { word: string; entry: { status: Status } | null }[] },
	statusNow: (word: string) => Status,
): { from: Status; to: Status }[] {
	const changes: { from: Status; to: Status }[] = [];
	for (const row of picture.rows) {
		const from = row.entry?.status ?? "new";
		const to = statusNow(row.word);
		if (from !== to) changes.push({ from, to });
	}
	return changes;
}

// data.json → the counts waiting. Anything missing or broken is left out.
export function wordChangesFrom(saved: unknown): WordChange[] {
	return Array.isArray(saved) ? saved.filter(isChange).map((change) => ({ ...change })) : [];
}

// Read Word changes.csv into rows (stage 11.5 step 11, spec §9.4). A broken file gives [].
export function readChangeRows(text: string, computerOrder: DateOrder): WordChange[] {
	const read = readTable(text);
	if ("problem" in read) return [];
	const { table, header, columns } = read;
	const order = dateOrderOf(
		table.slice(header + 1).map((row) => row[columns.date] ?? ""),
		computerOrder,
	);
	const out: WordChange[] = [];
	for (const row of table.slice(header + 1)) {
		const rawDate = row[columns.date] ?? "";
		const date = readDate(rawDate, order) ?? rawDate.trim();
		const count = Number((row[columns.count] ?? "").trim());
		if (count <= 0) continue;
		out.push({
			date,
			language: (row[columns.language] ?? "").trim(),
			languageCode: (row[columns.languageCode] ?? "").trim(),
			from: (row[columns.from] ?? "").trim(),
			to: (row[columns.to] ?? "").trim(),
			count,
		});
	}
	return out;
}

// Combine rows read from disk with counts still waiting in data.json (including negative Undo counts).
export function withWaitingChanges(rows: readonly WordChange[], waiting: readonly WordChange[]): WordChange[] {
	const combined: WordChange[] = rows.map((row) => ({ ...row }));
	for (const change of waiting) {
		const key = keyOf(change);
		const index = combined.findIndex((other) => keyOf(other) === key);
		if (index < 0) {
			if (change.count > 0) combined.push({ ...change });
			continue;
		}
		const old = combined[index] as WordChange;
		const next = Math.max(0, old.count + change.count);
		if (next === 0) combined.splice(index, 1);
		else combined[index] = { ...old, count: next };
	}
	return combined;
}

// --- Helpers ---

interface Columns {
	date: number;
	language: number;
	languageCode: number;
	from: number;
	to: number;
	count: number;
}

// Read the file into a table, and find the six columns by their names (rule 4: you may have added
// your own, or moved them). An empty file gets the column names. A missing column, or a Count that
// isn't a whole number, is a broken file (rule 6).
function readTable(text: string): { table: string[][]; header: number; columns: Columns } | { problem: ChangesProblem } {
	if (text.includes(String.fromCharCode(0xfffd))) return { problem: { kind: "not-utf8" } };
	const { rows, unclosedQuote } = readCsv(text);
	if (unclosedQuote) return { problem: { kind: "open-quote" } };

	let header = rows.findIndex((row) => row.some((cell) => cell.trim() !== ""));
	if (header < 0) {
		rows.length = 0;
		rows.push([...CHANGES_COLUMNS]);
		header = 0;
	}
	const names = (rows[header] ?? []).map((cell) => cell.trim());
	const missing = CHANGES_COLUMNS.find((column) => !names.includes(column));
	if (missing !== undefined) return { problem: { kind: "missing-column", column: missing } };
	const find = (column: (typeof CHANGES_COLUMNS)[number]) => names.indexOf(column);
	const columns: Columns = {
		date: find("Date"),
		language: find("Language"),
		languageCode: find("Language code"),
		from: find("From"),
		to: find("To"),
		count: find("Count"),
	};

	// Every Count must be a whole number (0 or more), so adding to it is safe. The line number is
	// the one Excel shows (1 = the column names, when they're on the first line).
	for (let index = header + 1; index < rows.length; index++) {
		const row = rows[index] ?? [];
		if (!row.some((cell) => cell.trim() !== "")) continue;
		const cell = (row[columns.count] ?? "").trim();
		if (!/^\d+$/.test(cell)) return { problem: { kind: "not-a-count", line: index + 1, cell } };
	}
	// Empty rows (Excel sometimes leaves some at the end) are dropped.
	const table = rows.filter((row, index) => index <= header || row.some((cell) => cell.trim() !== ""));
	return { table, header, columns };
}

// One row per day + language + pair. (The language's name isn't in the key: its code says it.)
function keyOf(change: Pick<WordChange, "date" | "languageCode" | "from" | "to">): string {
	return JSON.stringify([change.date, change.languageCode, change.from, change.to].map((cell) => cell.trim()));
}

function isChange(value: unknown): value is WordChange {
	const c = value as WordChange | null;
	return (
		typeof c === "object" &&
		c !== null &&
		typeof c.date === "string" &&
		typeof c.language === "string" &&
		typeof c.languageCode === "string" &&
		typeof c.from === "string" &&
		typeof c.to === "string" &&
		typeof c.count === "number" &&
		Number.isInteger(c.count)
	);
}
