// Automatic tests for stats-periods.ts: the Statistics page's periods and days (stage 11.5 step 8,
// spec §9.1, §9.2).

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	addDays,
	comparisonRanges,
	daysBetween,
	inRange,
	ledgerRange,
	mondayOf,
	canStepLater,
	customFrom,
	customRange,
	periodAround,
	stepPeriod,
	unitFrom,
} from "../src/stats/stats-periods.ts";
import { EN } from "../src/texts/en.ts";
import { ZH } from "../src/texts/zh.ts";

const TODAY = "2026-12-22"; // a Tuesday

test("the period around a day: the day, its week (Monday–Sunday), month and year; All time", () => {
	assert.deepEqual(periodAround("all", TODAY), { from: null, to: TODAY });
	assert.deepEqual(periodAround("day", TODAY), { from: TODAY, to: TODAY });
	assert.deepEqual(periodAround("week", TODAY), { from: "2026-12-21", to: "2026-12-27" });
	assert.deepEqual(periodAround("month", TODAY), { from: "2026-12-01", to: "2026-12-31" });
	assert.deepEqual(periodAround("year", TODAY), { from: "2026-01-01", to: "2026-12-31" });
	// A day picked in a box: its period.
	assert.deepEqual(periodAround("month", "2026-03-17"), { from: "2026-03-01", to: "2026-03-31" });
	assert.deepEqual(periodAround("week", "2026-03-17"), { from: "2026-03-16", to: "2026-03-22" });
});

test("‹ › step one period, across months and years; Custom steps by its own length", () => {
	const week = periodAround("week", TODAY);
	assert.deepEqual(stepPeriod("week", week, -1), { from: "2026-12-14", to: "2026-12-20" });
	assert.deepEqual(stepPeriod("month", periodAround("month", "2026-03-17"), -1), { from: "2026-02-01", to: "2026-02-28" });
	assert.deepEqual(stepPeriod("month", periodAround("month", TODAY), 1), { from: "2027-01-01", to: "2027-01-31" });
	assert.deepEqual(stepPeriod("year", periodAround("year", TODAY), -1), { from: "2025-01-01", to: "2025-12-31" });
	assert.deepEqual(stepPeriod("day", { from: "2026-12-01", to: "2026-12-01" }, -1), { from: "2026-11-30", to: "2026-11-30" });
	assert.deepEqual(stepPeriod("custom", { from: "2026-03-17", to: "2026-03-26" }, 1), { from: "2026-03-27", to: "2026-04-05" });
	assert.deepEqual(stepPeriod("all", { from: null, to: TODAY }, -1), { from: null, to: TODAY });
});

test("› is off once the range reaches today; All time never steps", () => {
	assert.equal(canStepLater(periodAround("week", TODAY), TODAY), false);
	assert.equal(canStepLater({ from: "2026-12-14", to: "2026-12-20" }, TODAY), true);
	assert.equal(canStepLater({ from: null, to: TODAY }, TODAY), false);
});

test("a Custom range: the earlier day first; a saved one is read back, a broken one isn't", () => {
	assert.deepEqual(customRange("2026-11-19", "2026-03-17"), { from: "2026-03-17", to: "2026-11-19" });
	assert.deepEqual(customFrom({ from: "2026-11-19", to: "2026-03-17" }), { from: "2026-03-17", to: "2026-11-19" });
	assert.equal(customFrom({ from: "March", to: "2026-03-17" }), null);
	assert.equal(customFrom(undefined), null);
});

test("a saved unit: anything unknown is All time (the old \"7days\" too)", () => {
	assert.equal(unitFrom("week"), "week");
	assert.equal(unitFrom("custom"), "custom");
	assert.equal(unitFrom("7days"), "all");
	assert.equal(unitFrom(undefined), "all");
});

test("weeks start on Monday; a Monday is its own, a Sunday belongs to the week before", () => {
	assert.equal(mondayOf("2026-12-22"), "2026-12-21");
	assert.equal(mondayOf("2026-12-21"), "2026-12-21");
	assert.equal(mondayOf("2026-12-27"), "2026-12-21");
	assert.equal(mondayOf("2027-01-01"), "2026-12-28"); // across the year
});

test("the ledger's rows: This week from Monday, This month from the 1st, This year from 1 January", () => {
	assert.deepEqual(ledgerRange("today", TODAY), { from: TODAY, to: TODAY });
	assert.deepEqual(ledgerRange("week", TODAY), { from: "2026-12-21", to: TODAY });
	assert.deepEqual(ledgerRange("month", TODAY), { from: "2026-12-01", to: TODAY });
	assert.deepEqual(ledgerRange("year", TODAY), { from: "2026-01-01", to: TODAY });
	assert.deepEqual(ledgerRange("all", TODAY), { from: null, to: TODAY });
});

test("the comparison: last week and last month up to the same day", () => {
	const ranges = comparisonRanges(TODAY);
	assert.deepEqual(ranges.week, [
		{ from: "2026-12-21", to: TODAY },
		{ from: "2026-12-14", to: "2026-12-15" },
	]);
	assert.deepEqual(ranges.month, [
		{ from: "2026-12-01", to: TODAY },
		{ from: "2026-11-01", to: "2026-11-22" },
	]);
	// The 31st compares with the last day of a shorter month; January with last December.
	assert.deepEqual(comparisonRanges("2027-03-31").month[1], { from: "2027-02-01", to: "2027-02-28" });
	assert.deepEqual(comparisonRanges("2027-01-10").month[1], { from: "2026-12-01", to: "2026-12-10" });
});

test("in a range: both ends count; a Date that isn't a day is only in All time", () => {
	const week = { from: "2026-12-21", to: TODAY };
	assert.equal(inRange("2026-12-21", week), true);
	assert.equal(inRange(TODAY, week), true);
	assert.equal(inRange("2026-12-20", week), false);
	assert.equal(inRange("someday", week), false);
	assert.equal(inRange("someday", { from: null, to: TODAY }), true);
});

test("adding days and counting them, across months, years and 29 February", () => {
	assert.equal(addDays("2026-12-31", 1), "2027-01-01");
	assert.equal(addDays("2028-03-01", -1), "2028-02-29");
	assert.equal(daysBetween("2026-12-08", TODAY), 14);
	assert.equal(daysBetween("2025-12-22", TODAY), 365);
});

test("period names in English and 简体中文", () => {
	const names = (texts: typeof EN) => [
		texts.statsPeriodName("day", TODAY, TODAY),
		texts.statsPeriodName("week", "2026-12-15", "2026-12-21"),
		texts.statsPeriodName("week", "2026-11-30", "2026-12-06"),
		texts.statsPeriodName("week", "2025-12-29", "2026-01-04"),
		texts.statsPeriodName("month", "2026-12-01", "2026-12-31"),
		texts.statsPeriodName("year", "2026-01-01", "2026-12-31"),
		texts.statsPeriodName("all", null, TODAY),
		texts.statsPeriodName("custom", "2026-03-17", "2026-11-19"),
		texts.statsPeriodName("custom", TODAY, TODAY),
	];
	assert.deepEqual(names(EN), [
		"22 Dec 2026",
		"15–21 Dec 2026",
		"30 Nov – 6 Dec 2026",
		"29 Dec 2025 – 4 Jan 2026",
		"December 2026",
		"2026",
		"All time",
		"17 Mar – 19 Nov 2026",
		"22 Dec 2026",
	]);
	assert.deepEqual(names(ZH), [
		"2026年12月22日",
		"2026年12月15日–21日",
		"2026年11月30日–12月6日",
		"2025年12月29日–2026年1月4日",
		"2026年12月",
		"2026年",
		"全部时间",
		"2026年3月17日–11月19日",
		"2026年12月22日",
	]);
});
