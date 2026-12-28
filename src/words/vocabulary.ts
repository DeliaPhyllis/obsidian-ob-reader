// The Vocabulary (词汇表): every Word you gave a Status, kept in memory (内存)
// while Obsidian runs (spec §9).
//
// This file only knows about Words and tables. It never touches a file on disk:
// vocabulary-file.ts reads and writes the real file. That way the automatic tests
// (tests/vocabulary.test.ts) can check everything here without Obsidian.

import type { Status } from "./statuses";
// The ".ts" at the end lets the tests (run by Node, not by the build) find these files.
import { formatCsv, readCsv } from "../csv.ts";
import { type DateOrder, dateOrderOf, laterDay, readDate } from "../dates.ts";
import { normalize } from "./tokenizer.ts";
import { type SavedSentence, withRenamedText, withSentence, withoutSentence } from "./sentence-list.ts";

// The Sentence rules live in sentence-list.ts (step 12). Other files may still find this here.
export type { SavedSentence } from "./sentence-list.ts";

// Every Status except New: New is never saved (a New Word has no row).
export type SavedStatus = Exclude<Status, "new">;

// How each Status is written in the file. These never change with the interface
// language, so the file always reads the same.
export const STATUS_IN_FILE: Record<SavedStatus, string> = {
	"learning-1": "Learning 1",
	"learning-2": "Learning 2",
	"learning-3": "Learning 3",
	known: "Known",
	ignored: "Ignored",
};

// The column names (列名) at the start of the file (spec §9.2).
const WORD = "Word";
const STATUS = "Status";
const ADDED = "Added";
const STATUS_CHANGED = "Status changed";
// Release 1.15.0 (spec §9): only in the file once a Word has a day in it.
const LAST_REVIEWED = "Last reviewed";

// The "replacement character" � (U+FFFD): what a letter turns into when a file isn't read in its own encoding.
const NOT_A_LETTER = String.fromCharCode(0xfffd);

// One row of the file: one Word.
export interface VocabularyEntry {
	word: string; // small letters, straight ' ("teacher", "don't")
	status: SavedStatus;
	added: string; // the day it was first saved: "2026-11-26"
	statusChanged: string; // the day its Status last changed
	lastReviewed: string; // the day of its last quick review (release 1.15.0); "" = never
	sentences: SavedSentence[]; // up to 5, oldest first (step 12)
	meanings: string[]; // in the order you picked them (step 10)
	ownCells: string[]; // the cells of your own columns, in the same order as ownColumns
}

// One Word's row, written so it can be compared with the same Word in another version of the
// file, and kept in data.json (step 13). Your own cells are listed by column name, in column
// order, and only the ones that aren't empty: so a column you add with nothing in it for this
// Word doesn't make the row look changed.
export interface WordRow {
	status: SavedStatus;
	added: string;
	statusChanged: string;
	lastReviewed: string; // "" = never
	sentences: SavedSentence[];
	meanings: string[];
	own: [column: string, cell: string][];
}

// Something in the file that Ob Reader can't read safely.
// "row" counts like Excel: the column names are row 1.
export type ReadProblem =
	| { kind: "not-utf8" } // step 13: saved in another text encoding, so Chinese is lost
	| { kind: "open-quote" } // step 13: a quote mark (") that's never closed
	| { kind: "missing-column"; column: string }
	| { kind: "unknown-status"; row: number; status: string }
	| { kind: "no-word"; row: number }
	| { kind: "twice"; row: number; word: string };

// A "before picture" (step 8, spec §7): how some Words looked before an action changed them,
// so Undo (撤销) can put them back exactly. For each Word: a copy of its row (or null when it
// was New, with no row), and its place in the file (0 = the first row), so a Word that comes
// back gets its old row number, and the CSV is the same as before.
export interface BeforePicture {
	rows: { word: string; entry: VocabularyEntry | null; place: number }[];
	// Stage 11.5: the day it was taken ("2026-12-20"), so Undo takes its Word changes counts back
	// from that day's row (VocabularyFile sets it).
	day?: string;
}

export class Vocabulary {
	// Word → its row. A Map (映射) finds a Word fast, and keeps the rows in order:
	// the order of the file, then new Words at the end.
	private entries = new Map<string, VocabularyEntry>();
	// Columns you added by hand (spec §9.5 rule 4). They're kept, after the Meanings.
	private ownColumns: string[] = [];

	// How many Words are saved.
	get size(): number {
		return this.entries.size;
	}

	// The Status of a Word. A Word that isn't saved is New.
	statusOf(word: string): Status {
		return this.entries.get(normalize(word))?.status ?? "new";
	}

	// The saved row of a Word, or undefined for a New Word.
	entryOf(word: string): VocabularyEntry | undefined {
		return this.entries.get(normalize(word));
	}

	// Give a Word a Status. "today" is the date to write ("2026-11-26").
	// Returns true if anything changed (false: it already had that Status).
	// - New takes the Word out at once, with everything saved with it.
	//   (Undo for this: take a picture first, with takePicture, step 8.)
	// - A New Word gets a row; Added and Status changed are today.
	// - A saved Word keeps its Added date; Status changed becomes today.
	setStatus(word: string, status: Status, today: string): boolean {
		const key = normalize(word);
		const entry = this.entries.get(key);

		if (status === "new") return this.entries.delete(key);

		if (!entry) {
			this.entries.set(key, {
				word: key,
				status,
				added: today,
				statusChanged: today,
				lastReviewed: "",
				sentences: [],
				meanings: [],
				ownCells: this.ownColumns.map(() => ""),
			});
			return true;
		}
		if (entry.status === status) return false;
		entry.status = status;
		entry.statusChanged = today;
		return true;
	}

	// A Word was asked in a quick review (release 1.15.0, spec §9): only the day is kept.
	// Returns false (nothing changed) when the Word isn't saved, or has this day already.
	markReviewed(word: string, today: string): boolean {
		const entry = this.entries.get(normalize(word));
		if (!entry || entry.lastReviewed === today) return false;
		entry.lastReviewed = today;
		return true;
	}

	// --- Meanings and Sentences (step 10, spec §5.3) ---

	// Add a Meaning to a saved Word, after the ones it has ("vt. 经营", or a typed one).
	// Returns false (nothing changed) when the Word isn't saved, or already has this Meaning.
	addMeaning(word: string, meaning: string): boolean {
		const entry = this.entries.get(normalize(word));
		if (!entry || meaning === "" || entry.meanings.includes(meaning)) return false;
		entry.meanings.push(meaning);
		return true;
	}

	// Take a Meaning away. The Meanings after it move up, so there are no gaps (spec §9.2).
	// The Status doesn't change, even when it was the last Meaning (spec §5.3).
	removeMeaning(word: string, meaning: string): boolean {
		const entry = this.entries.get(normalize(word));
		const index = entry ? entry.meanings.indexOf(meaning) : -1;
		if (!entry || index < 0) return false;
		entry.meanings.splice(index, 1);
		return true;
	}

	// Add a Sentence to a saved Word, after the ones it has. Not when the Word already has
	// 5 Sentences (it never replaces one by itself, spec §5.4), or already has this same sentence
	// (from any Text). The rules are in sentence-list.ts (step 12).
	addSentence(word: string, saved: SavedSentence): boolean {
		const entry = this.entries.get(normalize(word));
		const list = entry ? withSentence(entry.sentences, saved) : null;
		if (!entry || !list) return false;
		entry.sentences = list;
		return true;
	}

	// The Sentences saved with a Word, oldest first. [] for a New Word, or one without any.
	sentencesOf(word: string): SavedSentence[] {
		return this.entries.get(normalize(word))?.sentences ?? [];
	}

	// × on a Sentence (step 12): delete Sentence number "index" (0 = the first). The ones after it
	// move up. The Word stays saved, even with no Sentences left (spec §5.4).
	// (Undo for this: take a picture first, with takePicture, as for New.)
	removeSentence(word: string, index: number): boolean {
		const entry = this.entries.get(normalize(word));
		const list = entry ? withoutSentence(entry.sentences, index) : null;
		if (!entry || !list) return false;
		entry.sentences = list;
		return true;
	}

	// A Text (or a folder) was renamed or moved: every Sentence from it gets the new path
	// (step 12, spec §5.4). Returns the Words that changed ([] = none had a Sentence from it).
	renameText(oldPath: string, newPath: string): string[] {
		const changed: string[] = [];
		for (const entry of this.entries.values()) {
			const list = withRenamedText(entry.sentences, oldPath, newPath);
			if (!list) continue;
			entry.sentences = list;
			changed.push(entry.word);
		}
		return changed;
	}

	// --- Rows, for comparing two versions of the file (step 13, spec §9.5 rule 2) ---

	// Every saved Word, in the order of the file.
	words(): string[] {
		return [...this.entries.keys()];
	}

	// Every saved entry, in the order of the file (stage 11.5 step 11: Statistics Words card).
	allEntries(): VocabularyEntry[] {
		return [...this.entries.values()];
	}

	// One Word's row, ready to compare (see WordRow). null = the Word isn't saved (New).
	rowOf(word: string): WordRow | null {
		const entry = this.entries.get(normalize(word));
		if (!entry) return null;
		const own: WordRow["own"] = [];
		this.ownColumns.forEach((column, i) => {
			const cell = entry.ownCells[i] ?? "";
			if (cell.trim() !== "") own.push([column, cell]);
		});
		return {
			status: entry.status,
			added: entry.added,
			statusChanged: entry.statusChanged,
			lastReviewed: entry.lastReviewed,
			sentences: entry.sentences.map((saved) => ({ ...saved })),
			meanings: [...entry.meanings],
			own,
		};
	}

	// Give a Word this row (null = make it New). A Word that's saved keeps its place in the file;
	// a Word that wasn't gets a new row at the end.
	// Your own cells: a saved Word keeps the cells it has here, because a click never changes
	// them (only a hand edit does). A Word that wasn't saved gets the row's own cells, in the
	// columns with the same names; a column that isn't here any more is dropped.
	setRow(word: string, row: WordRow | null): void {
		const key = normalize(word);
		if (row === null) {
			this.entries.delete(key);
			return;
		}
		const entry = this.entries.get(key);
		const ownCells = entry
			? entry.ownCells
			: this.ownColumns.map((column) => row.own.find(([name]) => name === column)?.[1] ?? "");
		this.entries.set(key, {
			word: key,
			status: row.status,
			added: row.added,
			statusChanged: row.statusChanged,
			lastReviewed: row.lastReviewed,
			sentences: row.sentences.map((saved) => ({ ...saved })),
			meanings: [...row.meanings],
			ownCells: [...ownCells],
		});
	}

	// A full copy: changing the copy never changes this one.
	clone(): Vocabulary {
		const copy = new Vocabulary();
		copy.ownColumns = [...this.ownColumns];
		for (const [key, entry] of this.entries) copy.entries.set(key, copyEntry(entry));
		return copy;
	}

	// --- Undo (step 8): the before picture ---

	// Take a before picture of these Words, just before an action changes them.
	// The rows are copied, so changing the Vocabulary later doesn't change the picture.
	takePicture(words: Iterable<string>): BeforePicture {
		const places = new Map<string, number>();
		[...this.entries.keys()].forEach((key, place) => places.set(key, place));
		const rows: BeforePicture["rows"] = [];
		const seen = new Set<string>();
		for (const word of words) {
			const key = normalize(word);
			if (seen.has(key)) continue; // "Shop" and "shop" are one Word: one picture is enough
			seen.add(key);
			const entry = this.entries.get(key);
			rows.push({ word: key, entry: entry ? copyEntry(entry) : null, place: places.get(key) ?? -1 });
		}
		return { rows };
	}

	// Undo: put the Words in the picture back as they were. A Word that was New loses its row
	// again; a Word that had a row gets it back (dates, Meanings, Sentences, your own cells),
	// at its old place. Words that aren't in the picture aren't touched.
	// One thing isn't undone: a review day that came after the picture (release 1.15.0, spec §9).
	// You did review the Word that day, so the later day stays.
	putBack(picture: BeforePicture): void {
		const pictured = new Set(picture.rows.map((row) => row.word));
		// Every row now, without the Words in the picture…
		const rows = [...this.entries.values()].filter((entry) => !pictured.has(entry.word));
		// …then the pictured rows go back in, from the first place to the last, so each one
		// lands at its old row number. (If other rows went since, it lands as near as it can.)
		const comingBack = picture.rows
			.filter((row) => row.entry !== null)
			.sort((a, b) => a.place - b.place);
		for (const row of comingBack) {
			if (!row.entry) continue;
			const entry = copyEntry(row.entry);
			entry.lastReviewed = laterDay(entry.lastReviewed, this.entries.get(row.word)?.lastReviewed ?? "");
			rows.splice(Math.min(row.place, rows.length), 0, entry);
		}
		this.entries = new Map(rows.map((entry) => [entry.word, entry]));
	}

	// --- Reading and writing the file's text ---

	// Read the text of English Vocabulary.csv.
	// Rows with a problem are left out, and the problems are listed, so the plugin
	// knows not to save over the file (it would lose those rows).
	// "dateOrder" is your computer's date style, for dates like 3/4/2026 that the file itself
	// can't settle (step 13, see dates.ts).
	static fromCsv(text: string, dateOrder: DateOrder = "mdy"): { vocabulary: Vocabulary; problems: ReadProblem[] } {
		const vocabulary = new Vocabulary();
		const problems: ReadProblem[] = [];
		// "�" is what a letter becomes when a file isn't UTF-8 (for example, saved by Excel as
		// "CSV (Comma delimited)" instead of "CSV UTF-8"). Then every Chinese Meaning is lost.
		if (text.includes(NOT_A_LETTER)) return { vocabulary, problems: [{ kind: "not-utf8" }] };
		const { rows, unclosedQuote } = readCsv(text);
		if (unclosedQuote) return { vocabulary, problems: [{ kind: "open-quote" }] };

		// The first row that isn't empty has the column names.
		const headerIndex = rows.findIndex((row) => !isEmptyRow(row));
		const header = rows[headerIndex];
		if (!header) return { vocabulary, problems }; // an empty file: no Words yet

		// Find which column is which. The names don't care about capitals or spaces around.
		const columns = readHeader(header);
		if (columns.word < 0) problems.push({ kind: "missing-column", column: WORD });
		if (columns.status < 0) problems.push({ kind: "missing-column", column: STATUS });
		if (problems.length > 0) return { vocabulary, problems };
		vocabulary.ownColumns = columns.own.map((index) => header[index] ?? "");

		for (let index = headerIndex + 1; index < rows.length; index++) {
			const row = rows[index] ?? [];
			if (isEmptyRow(row)) continue; // Excel sometimes leaves empty rows: skip them
			const rowNumber = index + 1;
			const cell = (column: number) => (column < 0 ? "" : (row[column] ?? "").trim());

			const word = normalize(cell(columns.word));
			const status = statusFromFile(cell(columns.status));
			if (word === "") {
				problems.push({ kind: "no-word", row: rowNumber });
				continue;
			}
			if (status === null) {
				problems.push({ kind: "unknown-status", row: rowNumber, status: cell(columns.status) });
				continue;
			}
			if (vocabulary.entries.has(word)) {
				problems.push({ kind: "twice", row: rowNumber, word });
				continue;
			}

			// Sentences: each with its Text. An empty Sentence cell is skipped, so there are no gaps.
			const sentences: SavedSentence[] = [];
			for (const pair of columns.sentences) {
				const sentence = cell(pair.sentence);
				if (sentence !== "") sentences.push({ sentence, text: cell(pair.text) });
			}
			const meanings = columns.meanings.map(cell).filter((meaning) => meaning !== "");

			vocabulary.entries.set(word, {
				word,
				status,
				// Dates as written here; turned into 2026-11-25 just below.
				added: cell(columns.added),
				statusChanged: cell(columns.statusChanged),
				lastReviewed: cell(columns.lastReviewed),
				sentences,
				meanings,
				// Your own cells are kept exactly, spaces too.
				ownCells: columns.own.map((column) => row[column] ?? ""),
			});
		}

		// Dates in any style Excel writes ("11/25/2026", "2026/11/25" …) become 2026-11-25
		// (step 13, spec §9.5 rule 3). One date style for the whole file (see dates.ts).
		// A date that can't be read is kept exactly as written.
		const entries = [...vocabulary.entries.values()];
		const order = dateOrderOf(
			entries.flatMap((entry) => [entry.added, entry.statusChanged, entry.lastReviewed]),
			dateOrder,
		);
		for (const entry of entries) {
			entry.added = readDate(entry.added, order) ?? entry.added;
			entry.statusChanged = readDate(entry.statusChanged, order) ?? entry.statusChanged;
			entry.lastReviewed = readDate(entry.lastReviewed, order) ?? entry.lastReviewed;
		}
		return { vocabulary, problems };
	}

	// Write the Vocabulary as CSV text (without the BOM; vocabulary-file.ts adds it).
	// Columns, in order (spec §9.2): Word, Status, Added, Status changed,
	// then Last reviewed, only when at least one Word has a day (release 1.15.0: a file from before
	// your first review stays letter for letter the same),
	// then Sentence 1, Text 1 … (as many as the Word with the most Sentences),
	// then Meaning 1, Meaning 2 … (as many as the Word with the most Meanings),
	// then your own columns.
	toCsv(): string {
		const entries = [...this.entries.values()];
		const sentenceCount = Math.max(0, ...entries.map((entry) => entry.sentences.length));
		const meaningCount = Math.max(0, ...entries.map((entry) => entry.meanings.length));

		const withReviews = entries.some((entry) => entry.lastReviewed !== "");

		const header = [WORD, STATUS, ADDED, STATUS_CHANGED];
		if (withReviews) header.push(LAST_REVIEWED);
		for (let i = 1; i <= sentenceCount; i++) header.push(`Sentence ${i}`, `Text ${i}`);
		for (let i = 1; i <= meaningCount; i++) header.push(`Meaning ${i}`);
		header.push(...this.ownColumns);

		const rows = entries.map((entry) => {
			const row = [entry.word, STATUS_IN_FILE[entry.status], entry.added, entry.statusChanged];
			if (withReviews) row.push(entry.lastReviewed);
			for (let i = 0; i < sentenceCount; i++) {
				const saved = entry.sentences[i];
				row.push(saved?.sentence ?? "", saved?.text ?? "");
			}
			for (let i = 0; i < meaningCount; i++) row.push(entry.meanings[i] ?? "");
			row.push(...this.ownColumns.map((_, i) => entry.ownCells[i] ?? ""));
			return row;
		});
		return formatCsv([header, ...rows]);
	}
}

// Today's date on this computer, written the way the file keeps dates: "2026-11-26".
export function todayString(now: Date = new Date()): string {
	const month = String(now.getMonth() + 1).padStart(2, "0");
	const day = String(now.getDate()).padStart(2, "0");
	return `${now.getFullYear()}-${month}-${day}`;
}

// --- Helpers ---

// A full copy of a row: its lists are copied too, so the copy and the row never share anything.
function copyEntry(entry: VocabularyEntry): VocabularyEntry {
	return {
		...entry,
		sentences: entry.sentences.map((saved) => ({ ...saved })),
		meanings: [...entry.meanings],
		ownCells: [...entry.ownCells],
	};
}

// Which column is which, by its number (0 = the first column). -1 = not there.
interface Columns {
	word: number;
	status: number;
	added: number;
	statusChanged: number;
	lastReviewed: number;
	sentences: { sentence: number; text: number }[]; // Sentence 1 + Text 1, Sentence 2 + Text 2 …
	meanings: number[]; // Meaning 1, Meaning 2 …
	own: number[]; // every other column
}

// A column's name, ready to compare: capitals and spaces around it don't matter.
function columnName(written: string): string {
	return written.trim().toLowerCase().replace(/\s+/g, " ");
}

// Is this the "Last reviewed" column? (merge.ts asks too: 1.14.1 takes it for a column of your own.)
export function isLastReviewedColumn(written: string): boolean {
	return columnName(written) === LAST_REVIEWED.toLowerCase();
}

function readHeader(header: string[]): Columns {
	const columns: Columns = {
		word: -1,
		status: -1,
		added: -1,
		statusChanged: -1,
		lastReviewed: -1,
		sentences: [],
		meanings: [],
		own: [],
	};
	const sentenceAt = new Map<number, number>(); // Sentence number → column
	const textAt = new Map<number, number>(); // Text number → column
	const meaningAt = new Map<number, number>(); // Meaning number → column

	header.forEach((rawName, index) => {
		const name = columnName(rawName);
		const numbered = /^(sentence|text|meaning) (\d+)$/.exec(name);
		if (name === WORD.toLowerCase() && columns.word < 0) columns.word = index;
		else if (name === STATUS.toLowerCase() && columns.status < 0) columns.status = index;
		else if (name === ADDED.toLowerCase() && columns.added < 0) columns.added = index;
		else if (name === STATUS_CHANGED.toLowerCase() && columns.statusChanged < 0) columns.statusChanged = index;
		else if (isLastReviewedColumn(rawName) && columns.lastReviewed < 0) columns.lastReviewed = index;
		else if (numbered && numbered[1] && numbered[2]) {
			const number = Number(numbered[2]);
			const at = numbered[1] === "sentence" ? sentenceAt : numbered[1] === "text" ? textAt : meaningAt;
			if (at.has(number)) columns.own.push(index);
			else at.set(number, index);
		} else columns.own.push(index);
	});

	// Put the numbered columns in number order (Meaning 1 before Meaning 2), wherever they stand.
	const byNumber = (map: Map<number, number>) => [...map.entries()].sort((a, b) => a[0] - b[0]);
	for (const [number, sentence] of byNumber(sentenceAt)) {
		columns.sentences.push({ sentence, text: textAt.get(number) ?? -1 });
		textAt.delete(number);
	}
	// A "Text 3" without a "Sentence 3" isn't ours: keep it as your own column.
	columns.own.push(...textAt.values());
	columns.own.sort((a, b) => a - b);
	columns.meanings = byNumber(meaningAt).map(([, column]) => column);
	return columns;
}

// "Learning 1", "learning 1" or " LEARNING  1 " → "learning-1". null = not a Status we save.
function statusFromFile(written: string): SavedStatus | null {
	const name = written.trim().toLowerCase().replace(/\s+/g, " ");
	for (const [status, inFile] of Object.entries(STATUS_IN_FILE)) {
		if (inFile.toLowerCase() === name) return status as SavedStatus;
	}
	return null;
}

function isEmptyRow(row: string[]): boolean {
	return row.every((cell) => cell.trim() === "");
}
