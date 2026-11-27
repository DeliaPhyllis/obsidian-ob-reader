// CSV (逗号分隔值文件, "comma-separated values"): a table saved as plain text.
// One line per row; a comma (逗号) between the cells.
//
//   Word,Status,Added,Status changed
//   shop,Learning 1,2026-11-26,2026-11-26
//
// A cell that has a comma, a quote mark (") or a line break inside is put between
// quote marks, and a quote mark inside it is written twice:
//   "He said ""hi"", then left."
// That's the rule Excel uses too (it's called RFC 4180).
//
// This file knows nothing about Obsidian or Words, only about tables,
// so the automatic tests can check it on its own (tests/csv.test.ts).

// The BOM (字节顺序标记, byte order mark): an invisible character at the very start
// of the file. It tells Excel "this file is UTF-8", so Excel shows Chinese correctly.
export const BOM = "\uFEFF";

// Read CSV text into rows of cells. A missing BOM is fine; a BOM is skipped.
export function parseCsv(text: string): string[][] {
	return readCsv(text).rows;
}

// The same, and also says if the text ends inside a quoted cell (step 13). That only happens
// when a quote mark (") was opened and never closed, for example by an edit in Notepad.
// Then everything after that quote mark became one cell, so the file can't be trusted.
export function readCsv(text: string): { rows: string[][]; unclosedQuote: boolean } {
	if (text.startsWith(BOM)) text = text.slice(1);

	const rows: string[][] = [];
	let row: string[] = [];
	let cell = "";
	let inQuotes = false; // are we between the quote marks of a cell?
	let cellStarted = false; // has the current cell got anything yet (even "")?

	for (let i = 0; i < text.length; i++) {
		const char = text.charAt(i);

		if (inQuotes) {
			if (char !== '"') {
				cell += char; // inside quotes, commas and line breaks are just text
			} else if (text.charAt(i + 1) === '"') {
				cell += '"'; // "" inside quotes means one quote mark
				i++;
			} else {
				inQuotes = false; // the closing quote mark
			}
			continue;
		}

		if (char === '"' && !cellStarted) {
			inQuotes = true; // a quote mark at the start of a cell opens it
			cellStarted = true;
		} else if (char === ",") {
			row.push(cell);
			cell = "";
			cellStarted = false;
		} else if (char === "\r" || char === "\n") {
			// The end of a row. Windows ends lines with \r\n: count that as one.
			if (char === "\r" && text.charAt(i + 1) === "\n") i++;
			row.push(cell);
			rows.push(row);
			row = [];
			cell = "";
			cellStarted = false;
		} else {
			cell += char;
			cellStarted = true;
		}
	}

	// The last row, if the file doesn't end with a line break.
	if (cellStarted || row.length > 0) {
		row.push(cell);
		rows.push(row);
	}
	return { rows, unclosedQuote: inQuotes };
}

// Write rows of cells as CSV text (without the BOM; the file writer adds it).
// Lines end with \r\n, like files Excel writes on Windows.
export function formatCsv(rows: string[][]): string {
	return rows.map((row) => row.map(formatCell).join(",") + "\r\n").join("");
}

function formatCell(cell: string): string {
	if (!/[",\r\n]/.test(cell)) return cell;
	return '"' + cell.replace(/"/g, '""') + '"';
}
