// Automatic tests for stats-chart.ts: the time bars and the heatmap (stage 11.5 step 9, spec §9.2).

import { test } from "node:test";
import assert from "node:assert/strict";
import type { ReadRow } from "../src/records/reading-log.ts";
import {
	CALENDAR_CELLS,
	barChoiceFrom,
	barPieces,
	barTotal,
	barStepFor,
	dayBookValue,
	dayBooks,
	labelled,
	heatAnchor,
	heatColumns,
	heatDays,
	heatPlace,
	monthCalendar,
	scaleTop,
	shadeOf,
	timeBars,
} from "../src/stats/stats-chart.ts";
import { periodAround } from "../src/stats/stats-periods.ts";

const TODAY = "2026-12-22"; // a Tuesday

function row(date: string, seconds: number, more: Partial<ReadRow> = {}): ReadRow {
	return {
		date,
		start: "10:00",
		minutes: Math.round(seconds / 60),
		seconds,
		file: "Books/Alice.epub",
		view: "Reader",
		language: "English",
		languageCode: "en",
		pages: 1,
		words: 100,
		wordsEstimated: null,
		...more,
	};
}

const ALL: Parameters<typeof barPieces>[1] = { show: "time", kind: "all", language: "" };

test("bars per day up to 62 days, per month past that", () => {
	assert.equal(barStepFor(periodAround("week", TODAY), []), "day");
	assert.equal(barStepFor(periodAround("month", TODAY), []), "day");
	assert.equal(barStepFor({ from: "2026-07-01", to: "2026-08-31" }, []), "day"); // 62 days
	assert.equal(barStepFor({ from: "2026-07-01", to: "2026-09-01" }, []), "month"); // 63 days
	assert.equal(barStepFor(periodAround("year", TODAY), []), "month");
	// All time: from the first row.
	assert.equal(barStepFor(periodAround("all", TODAY), [row("2026-12-03", 60)]), "day");
	assert.equal(barStepFor(periodAround("all", TODAY), [row("2025-12-03", 60)]), "month");
});

test("a week's bars: seven days, empty ones too, each split by kind", () => {
	const rows = [
		row("2026-12-21", 600, { view: "Reader" }),
		row("2026-12-21", 300, { view: "Plain view" }),
		row("2026-12-23", 1200, { view: "Audio" }), // a day with only Audio
		row("2026-12-28", 999), // next week: not in it
	];
	const { step, bars } = timeBars(rows, periodAround("week", TODAY));
	assert.equal(step, "day");
	assert.equal(bars.length, 7);
	assert.deepEqual(
		bars.map((bar) => bar.from),
		["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"],
	);
	assert.deepEqual(bars[0]?.time, { learning: 600, reading: 300, listening: 0, total: 900 });
	assert.deepEqual(bars[2]?.time, { learning: 0, reading: 0, listening: 1200, total: 1200 });
	assert.equal(bars[1]?.time.total, 0);
});

test("a year's monthly bars: 12 calendar months Jan–Dec", () => {
	const rows = [row("2025-12-29", 500), row("2026-01-01", 60), row("2026-01-20", 60), row("2026-12-31", 120)];
	const { step, bars } = timeBars(rows, periodAround("year", TODAY));
	assert.equal(step, "month");
	assert.equal(bars.length, 12);
	assert.deepEqual(bars[0], {
		from: "2026-01-01",
		to: "2026-01-31",
		time: { learning: 120, reading: 0, listening: 0, total: 120 },
		words: 200,
		wordsEstimated: 0,
		pages: 2,
	});
	assert.equal(bars[1]?.from, "2026-02-01");
	assert.equal(bars[1]?.to, "2026-02-28");
	assert.equal(bars.at(-1)?.from, "2026-12-01");
	assert.equal(bars.at(-1)?.to, "2026-12-31");
	assert.equal(bars.at(-1)?.time.total, 120);
});

test("All time starts at the first row's month and clips its edges; no rows, no bars", () => {
	assert.deepEqual(timeBars([], periodAround("all", TODAY)).bars, []);
	const { step, bars } = timeBars([row("2025-06-04", 60), row(TODAY, 60)], periodAround("all", TODAY));
	assert.equal(step, "month");
	assert.equal(bars[0]?.from, "2025-06-04");
	assert.equal(bars[0]?.to, "2025-06-30");
	assert.equal(bars[1]?.from, "2025-07-01");
	assert.equal(bars.at(-1)?.from, "2026-12-01");
	assert.equal(bars.at(-1)?.to, TODAY);
	assert.equal(bars.length, 19);
});

test("the heatmaps follow the period's last day, but not past today while it's running", () => {
	assert.equal(heatAnchor(periodAround("week", "2026-12-29"), "2026-12-29"), "2026-12-29"); // ends 3 Jan 2027
	assert.equal(heatAnchor(periodAround("year", "2027-03-10"), "2027-03-10"), "2027-03-10"); // not December
	assert.equal(heatAnchor(periodAround("week", "2026-12-15"), TODAY), "2026-12-20"); // over: its last day
	assert.equal(heatAnchor(periodAround("all", TODAY), TODAY), TODAY);
	assert.equal(heatAnchor(periodAround("month", "2027-02-01"), TODAY), "2027-02-28"); // wholly after today
});

test("a day's books leave out a book with nothing of what's shown", () => {
	const rows = [row(TODAY, 60), row(TODAY, 90, { file: "Books/B.epub", view: "Audio", words: null, pages: null })];
	const files = (choice: typeof ALL) => dayBooks(rows, TODAY, choice).map((book) => book.file);
	assert.deepEqual(files(ALL), ["Books/B.epub", "Books/Alice.epub"]);
	assert.deepEqual(files({ ...ALL, kind: "listening" }), ["Books/B.epub"]);
	assert.deepEqual(files({ ...ALL, show: "words" }), ["Books/Alice.epub"]);
});

test("a day's books: time, words and pages, sorted by the active metric", () => {
	const rows = [
		row(TODAY, 60, { file: "Books/B.epub", words: 800, wordsEstimated: 200, pages: 5 }),
		row(TODAY, 300, { file: "Books/A.txt", view: "Plain view", words: 200, pages: 2 }),
		row(TODAY, 100, { file: "Books/B.epub", view: "Audio", words: null, pages: null }),
		row("2026-12-21", 999, { file: "Books/C.pdf" }),
	];
	assert.deepEqual(dayBooks(rows, TODAY), [
		{ file: "Books/A.txt", time: { learning: 0, reading: 300, listening: 0, total: 300 }, words: 200, wordsEstimated: 0, pages: 2 },
		{ file: "Books/B.epub", time: { learning: 60, reading: 0, listening: 100, total: 160 }, words: 800, wordsEstimated: 200, pages: 5 },
	]);
	// Switching to Words sorts B (1,000 words) ahead of A (200 words).
	const byWords = dayBooks(rows, TODAY, { show: "words", kind: "all", language: "" });
	assert.equal(byWords[0]?.file, "Books/B.epub");
	assert.equal(dayBookValue(byWords[0], { show: "words", kind: "all", language: "" }), 1000);
	assert.deepEqual(dayBooks(rows, "2026-12-01"), []);
});

test("labels under the bars: every bar up to 12 (weekdays and 12 months), else about 8", () => {
	const shown = (count: number) => Array.from({ length: count }, (_, i) => i).filter((i) => labelled(i, count));
	assert.deepEqual(shown(7), [0, 1, 2, 3, 4, 5, 6]);
	assert.deepEqual(shown(12), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
	assert.deepEqual(shown(1), [0]);
	assert.deepEqual(shown(31), [0, 4, 8, 12, 16, 20, 24, 28]);
	assert.equal(shown(53).length, 8);
});


test("the chart's top: round, with a round half", () => {
	assert.equal(scaleTop(0, "time"), 1800);
	assert.equal(scaleTop(45, "time"), 600);
	assert.equal(scaleTop(14 * 60, "time"), 1200);
	assert.equal(scaleTop(37 * 60, "time"), 3600); // not 45 min: its half would be 22.5 min
	assert.equal(scaleTop(80 * 60, "time"), 5400);
	assert.equal(scaleTop(100 * 60, "time"), 2 * 3600);
	assert.equal(scaleTop(5 * 3600 + 1, "time"), 6 * 3600);
	assert.equal(scaleTop(0, "pages"), 10);
	assert.equal(scaleTop(3, "pages"), 4);
	assert.equal(scaleTop(7, "pages"), 8);
	assert.equal(scaleTop(43, "pages"), 60);
	assert.equal(scaleTop(95_507, "words"), 100_000);
	assert.equal(scaleTop(1_234, "words"), 2_000);
});

test("bar pieces stack bottom up: Learning, Reading, Listening", () => {
	const { bars } = timeBars(
		[row(TODAY, 900, { view: "Reader" }), row(TODAY, 450, { view: "Audio" }), row(TODAY, 999, { view: "Typed by hand" })],
		periodAround("week", TODAY),
	);
	assert.equal(barTotal(bars[1]!, ALL), 1350); // a hand-edited View is in no bar
	assert.deepEqual(barPieces(bars[1]!, ALL).map((piece) => piece.value), [900, 0, 450]);
});

test("the drop-downs: one kind, Words read (counted, then ≈), Pages read, one language", () => {
	const rows = [
		row(TODAY, 900, { view: "Reader", words: 300, pages: 2 }),
		row(TODAY, 600, { view: "Plain view", words: null, wordsEstimated: 250, pages: 1, file: "Books/Scan.pdf" }),
		row(TODAY, 120, { view: "Reader", language: "Deutsch", languageCode: "de", words: 50, pages: 1 }),
	];
	const week = periodAround("week", TODAY);
	const bar = timeBars(rows, week).bars[1]!;
	assert.deepEqual(barPieces(bar, { ...ALL, kind: "reading" }), [{ part: "reading", value: 600 }]);
	assert.deepEqual(barPieces(bar, { ...ALL, show: "words" }), [
		{ part: "words", value: 350 },
		{ part: "estimated", value: 250 },
	]);
	assert.deepEqual(barPieces(bar, { ...ALL, show: "pages" }), [{ part: "pages", value: 4 }]);
	const german = timeBars(rows, week, "de").bars[1]!;
	assert.equal(barTotal(german, ALL), 120);
	assert.equal(german.words, 50);
	// The same step with or without a language: from every row.
	assert.equal(timeBars([row("2025-01-01", 60, { languageCode: "en" }), row(TODAY, 60, { languageCode: "de" })], periodAround("all", TODAY), "de").step, "month");
});

test("the drop-downs' saved choice; anything else: Time, all kinds, all languages", () => {
	assert.deepEqual(barChoiceFrom(undefined), { show: "time", kind: "all", language: "" });
	assert.deepEqual(barChoiceFrom({ show: "pages", kind: "listening", language: "de" }), { show: "pages", kind: "listening", language: "de" });
	assert.deepEqual(barChoiceFrom({ show: "x", kind: 3, language: null }), { show: "time", kind: "all", language: "" });
});


test("shades: quarters of the top; nothing = 0", () => {
	assert.deepEqual([0, 1, 450, 451, 900, 1350, 1351, 1800, 5000].map((value) => shadeOf(value, 1800)), [0, 1, 1, 2, 2, 3, 4, 4, 4]);
});

test("the heatmap: every day of the Year in order, the bars' number for each, future days marked", () => {
	const rows = [
		row(TODAY, 1000, { view: "Plain view" }),
		row(TODAY, 1000),
		row("2025-12-31", 5000), // not in 2026
		row("2026-01-01", 60, { pages: 3 }),
		row("2026-01-02", 60, { languageCode: "de", language: "Deutsch" }),
	];
	const { days, top } = heatDays(rows, periodAround("year", TODAY), TODAY, ALL);
	assert.equal(days.length, 365);
	assert.equal(top, 3600); // over the busiest day, 2,000 s
	assert.deepEqual(days[0], { day: "2026-01-01", value: 60, shade: 1, future: false });
	assert.deepEqual(days[355], { day: TODAY, value: 2000, shade: 3, future: false });
	assert.equal(days[364]?.day, "2026-12-31");
	assert.equal(days[364]?.future, true);
	// It follows the drop-downs: one kind, Pages read, one language.
	assert.equal(heatDays(rows, periodAround("year", TODAY), TODAY, { ...ALL, kind: "reading" }).days[355]?.value, 1000);
	assert.equal(heatDays(rows, periodAround("year", TODAY), TODAY, { ...ALL, show: "pages" }).days[0]?.value, 3);
	const german = heatDays(rows, periodAround("year", TODAY), TODAY, { ...ALL, language: "de" }).days;
	assert.deepEqual([german[0]?.value, german[1]?.value, german[355]?.value], [0, 60, 0]);
});

test("monthCalendar: 42 fixed Monday-first slots, synced to sharedTop, plus Year 73×5 places", () => {
	// December 2026 starts on Tuesday (offset = 1).
	const rows = [row("2026-12-01", 900), row(TODAY, 1800)];
	const cal = monthCalendar(rows, TODAY, TODAY, ALL, 3600);
	assert.equal(cal.cells.length, CALENDAR_CELLS);
	assert.equal(cal.cells[0], null); // Monday before 1 Dec
	assert.equal(cal.cells[1]?.day, "2026-12-01");
	assert.equal(cal.cells[1]?.shade, 1); // 900 / 3600 = quarter 1
	assert.equal(cal.cells[22]?.day, TODAY);
	assert.equal(cal.cells[22]?.shade, 2); // 1800 / 3600 = quarter 2
	assert.equal(cal.cells[31]?.day, "2026-12-31");
	assert.equal(cal.cells[31]?.future, true);
	assert.equal(cal.cells[32], null);
	// Year grid stays 73 columns of 5 squares.
	assert.equal(heatColumns(365), 73);
	assert.deepEqual(heatPlace(0), { line: 0, column: 0 });
	assert.deepEqual(heatPlace(5), { line: 0, column: 1 });
	assert.deepEqual(heatPlace(364), { line: 4, column: 72 });
});

