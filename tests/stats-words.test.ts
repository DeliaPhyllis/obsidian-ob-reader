import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readChangeRows, withWaitingChanges } from "../src/records/word-changes.ts";
import {
	DEFAULT_PINNED_PAIR,
	needsCountedSinceNote,
	pairCount,
	statusPairFrom,
	wordStats,
} from "../src/stats/stats-words.ts";
import type { ReadRow } from "../src/records/reading-log.ts";

describe("readChangeRows & withWaitingChanges", () => {
	it("reads Word changes.csv and combines waiting counts (including Undo)", () => {
		const csv = [
			"Date,Language,Language code,From,To,Count",
			"2026-12-20,English,en,New,Known,10",
			"2026-12-20,English,en,Learning 1,Learning 2,3",
		].join("\n");
		const disk = readChangeRows(csv, "mdy");
		assert.equal(disk.length, 2);
		assert.equal(disk[0]?.count, 10);

		const merged = withWaitingChanges(disk, [
			{ date: "2026-12-20", language: "English", languageCode: "en", from: "New", to: "Known", count: 5 },
			{ date: "2026-12-20", language: "English", languageCode: "en", from: "Learning 1", to: "Learning 2", count: -3 },
		]);
		assert.equal(merged.length, 1);
		assert.equal(merged[0]?.count, 15);
	});
});

describe("stats-words", () => {
	const entries = [
		{ status: "known" as const, added: "2026-12-01" },
		{ status: "known" as const, added: "2026-12-18" },
		{ status: "learning-1" as const, added: "2026-12-19" },
		{ status: "learning-2" as const, added: "2026-12-20" },
		{ status: "ignored" as const, added: "2026-12-10" },
	];
	const changes = [
		{ date: "2026-12-15", language: "English", languageCode: "en", from: "New", to: "Known", count: 50 },
		{ date: "2026-12-18", language: "English", languageCode: "en", from: "Learning 1", to: "Known", count: 4 },
		{ date: "2026-12-19", language: "English", languageCode: "en", from: "Learning 1", to: "Learning 2", count: 7 },
		{ date: "2026-12-19", language: "English", languageCode: "en", from: "Known", to: "Learning 1", count: 2 },
		{ date: "2026-12-19", language: "Deutsch", languageCode: "de", from: "New", to: "Known", count: 9 },
	];
	const rows: ReadRow[] = [
		{ date: "2026-12-18", start: "10:00", minutes: 10, seconds: 600, file: "a.epub", view: "Reader", language: "English", languageCode: "en", pages: 2, words: 400, wordsEstimated: null },
		{ date: "2026-12-19", start: "11:00", minutes: 5, seconds: 300, file: "b.pdf", view: "Plain view", language: "English", languageCode: "en", pages: 1, words: null, wordsEstimated: 250 },
	];

	it("counts Now, Saved in period, Became Known, Moved up, and Words read", () => {
		const range = { from: "2026-12-14", to: "2026-12-20" };
		const stats = wordStats(entries, changes, rows, "en", range);

		assert.equal(stats.now.total, 5);
		assert.equal(stats.now.known, 2);
		assert.equal(stats.now.learning, 2);
		assert.equal(stats.now.ignored, 1);

		assert.equal(stats.saved.total, 3);
		assert.equal(stats.saved.known, 1);
		assert.equal(stats.saved["learning-1"], 1);
		assert.equal(stats.saved["learning-2"], 1);

		assert.equal(stats.becameKnown, 54); // 50 (New→Known) + 4 (L1→Known)
		assert.equal(stats.movedUp, 11); // 4 (L1→Known) + 7 (L1→L2); Known→L1 not counted
		assert.equal(stats.countedSince, "2026-12-15");
		assert.equal(stats.wordsRead, 400);
		assert.equal(stats.wordsEstimated, 250);

		assert.equal(pairCount(changes, "en", range, "new", "known"), 50);
		assert.equal(pairCount(changes, "en", range, "learning-1", "learning-2"), 7);
		assert.equal(needsCountedSinceNote(range, stats.countedSince), true);
		assert.equal(needsCountedSinceNote({ from: "2026-12-15", to: "2026-12-20" }, stats.countedSince), false);
	});

	it("sanitizes saved status pairs with fallback to New → Known", () => {
		assert.deepEqual(statusPairFrom(null), DEFAULT_PINNED_PAIR);
		assert.deepEqual(statusPairFrom({ from: "learning-1", to: "known" }), { from: "learning-1", to: "known" });
		assert.deepEqual(statusPairFrom({ from: "bogus", to: "ignored" }), { from: "new", to: "ignored" });
	});
});
