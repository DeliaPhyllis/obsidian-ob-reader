// Automatic tests for stats-chart.ts: the time bars and the heatmap (stage 11.5 step 9, spec §9.2).

import { test } from "node:test";
import assert from "node:assert/strict";
import type { ReadRow } from "../src/records/reading-log.ts";
import {
	BAR_SLOT,
	CHART_HEIGHT,
	barChoiceFrom,
	barPieces,
	barShapes,
	barTotal,
	barStepFor,
	dayBooks,
	labelled,
	heatUnitFrom,
	heatColumns,
	heatDays,
	heatPlace,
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

test("bars per day up to 62 days, per week past that", () => {
	assert.equal(barStepFor(periodAround("day", TODAY), []), "day");
	assert.equal(barStepFor(periodAround("week", TODAY), []), "day");
	assert.equal(barStepFor(periodAround("month", TODAY), []), "day");
	assert.equal(barStepFor({ from: "2026-07-01", to: "2026-08-31" }, []), "day"); // 62 days
	assert.equal(barStepFor({ from: "2026-07-01", to: "2026-09-01" }, []), "week"); // 63 days
	assert.equal(barStepFor(periodAround("year", TODAY), []), "week");
	// All time: from the first row.
	assert.equal(barStepFor(periodAround("all", TODAY), [row("2026-12-03", 60)]), "day");
	assert.equal(barStepFor(periodAround("all", TODAY), [row("2025-12-03", 60)]), "week");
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

test("a year's week bars: the first and last weeks cut at the year's edges", () => {
	const rows = [row("2025-12-29", 500), row("2026-01-01", 60), row("2026-01-04", 60), row("2026-12-31", 120)];
	const { step, bars } = timeBars(rows, periodAround("year", TODAY));
	assert.equal(step, "week");
	assert.deepEqual(bars[0], {
		from: "2026-01-01",
		to: "2026-01-04",
		time: { learning: 120, reading: 0, listening: 0, total: 120 },
		words: 200,
		wordsEstimated: 0,
		pages: 2,
	});
	assert.equal(bars[1]?.from, "2026-01-05");
	assert.equal(bars.at(-1)?.from, "2026-12-28");
	assert.equal(bars.at(-1)?.to, "2026-12-31");
	assert.equal(bars.at(-1)?.time.total, 120);
	assert.equal(bars.length, 53);
});

test("All time starts at the first row's week; no rows, no bars", () => {
	assert.deepEqual(timeBars([], periodAround("all", TODAY)).bars, []);
	const { step, bars } = timeBars([row("2025-06-04", 60), row(TODAY, 60)], periodAround("all", TODAY));
	assert.equal(step, "week");
	assert.equal(bars[0]?.from, "2025-06-04"); // a Wednesday: its week cut at the first row
	assert.equal(bars[1]?.from, "2025-06-09");
	assert.equal(bars.at(-1)?.from, "2026-12-21");
	assert.equal(bars.at(-1)?.to, TODAY);
});

test("the heatmap's unit: Month or Year; anything else Year", () => {
	assert.equal(heatUnitFrom("month"), "month");
	assert.equal(heatUnitFrom("week"), "year");
	assert.equal(heatUnitFrom(undefined), "year");
});

test("a day's books, most time first", () => {
	const rows = [
		row(TODAY, 60, { file: "Books/B.epub" }),
		row(TODAY, 300, { file: "Books/A.txt", view: "Plain view" }),
		row(TODAY, 100, { file: "Books/B.epub", view: "Audio" }),
		row("2026-12-21", 999, { file: "Books/C.pdf" }),
	];
	assert.deepEqual(dayBooks(rows, TODAY), [
		{ file: "Books/A.txt", time: { learning: 0, reading: 300, listening: 0, total: 300 } },
		{ file: "Books/B.epub", time: { learning: 60, reading: 0, listening: 100, total: 160 } },
	]);
	assert.deepEqual(dayBooks(rows, "2026-12-01"), []);
});

test("day labels under the bars: every bar up to 8, else about 8", () => {
	const shown = (count: number) => Array.from({ length: count }, (_, i) => i).filter((i) => labelled(i, count));
	assert.deepEqual(shown(7), [0, 1, 2, 3, 4, 5, 6]);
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

test("bar pieces stack bottom up: Learning, Reading, Listening; none for no time", () => {
	const { bars } = timeBars(
		[row(TODAY, 900, { view: "Reader" }), row(TODAY, 450, { view: "Audio" }), row(TODAY, 999, { view: "Typed by hand" })],
		periodAround("week", TODAY),
	);
	assert.equal(barTotal(bars[1]!, ALL), 1350); // a hand-edited View is in no bar
	const shapes = barShapes(bars, ALL, 1800);
	assert.equal(shapes.length, 7);
	assert.equal(shapes[1]?.x, BAR_SLOT * 1 + 1.5);
	assert.deepEqual(shapes[1]?.pieces, [
		{ part: "learning", y: CHART_HEIGHT - 50, height: 50 },
		{ part: "listening", y: CHART_HEIGHT - 75, height: 25 },
	]);
	assert.deepEqual(shapes[0]?.pieces, []);
	// A Day's one bar sits in the middle of 7 slots.
	const day = barShapes(timeBars([], periodAround("day", TODAY)).bars, ALL, 1800);
	assert.equal(day.length, 1);
	assert.equal(day[0]?.x, 3 * BAR_SLOT + 1.5);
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
	assert.equal(timeBars([row("2025-01-01", 60, { languageCode: "en" }), row(TODAY, 60, { languageCode: "de" })], periodAround("all", TODAY), "de").step, "week");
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

test("the heatmap's places: a Month in 2 lines across, a Year in columns of 5 from the top", () => {
	assert.equal(heatColumns("month", 31), 16);
	assert.equal(heatColumns("month", 28), 14);
	assert.equal(heatColumns("year", 365), 73);
	assert.deepEqual(heatPlace("month", 0, 31), { line: 0, column: 0 });
	assert.deepEqual(heatPlace("month", 15, 31), { line: 0, column: 15 });
	assert.deepEqual(heatPlace("month", 16, 31), { line: 1, column: 0 }); // the 17th starts line 2
	assert.deepEqual(heatPlace("year", 0, 365), { line: 0, column: 0 });
	assert.deepEqual(heatPlace("year", 4, 365), { line: 4, column: 0 });
	assert.deepEqual(heatPlace("year", 5, 365), { line: 0, column: 1 });
	assert.deepEqual(heatPlace("year", 364, 365), { line: 4, column: 72 });
});

