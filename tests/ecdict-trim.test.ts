// Automatic tests for the Dictionary script's trimming rules (scripts/ecdict-trim.ts).
// Run them with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { trimEcdict } from "../scripts/ecdict-trim.ts";

// A tiny ecdict.csv, written like the real one (same columns, ECDICT's \n as two characters).
const ECDICT_HEADER = "word,phonetic,definition,translation,pos,collins,oxford,tag,bnc,frq,exchange,detail,audio";
function ecdict(...rows: string[]): string {
	return [ECDICT_HEADER, ...rows].join("\n") + "\n";
}
const RUN =
	'run,rʌn,"n. a run\\nv. move fast","n. 跑, 赛跑\\nvi. 跑, 奔跑",,5,1,zk gk,208,202,p:ran/i:running/0:run,,';

// The Dictionary file's rows after its header line, each split into its columns.
function rows(text: string): string[][] {
	return text
		.split("\n")
		.slice(1)
		.filter((line) => line !== "")
		.map((line) => line.split("\t"));
}

test("keeps the Word, phonetics, Chinese meanings, exam tags, Word forms and frequency", () => {
	const { text } = trimEcdict(ecdict(RUN));
	assert.equal(text.split("\n")[0], "word\tphonetic\ttranslation\ttag\texchange\tbnc\tfrq");
	assert.deepEqual(rows(text), [["run", "rʌn", "n. 跑, 赛跑\\nvi. 跑, 奔跑", "zk gk", "p:ran/i:running/0:run", "208", "202"]]);
});

test("drops the English definitions and the other columns", () => {
	const { text } = trimEcdict(ecdict(RUN));
	assert.ok(!text.includes("move fast"));
	assert.equal(rows(text)[0]?.length, 7);
});

test("drops phrases: a Word with a space in it", () => {
	const { text, report } = trimEcdict(ecdict(RUN, "give up,,,放弃,,,,,0,0,,,"));
	assert.deepEqual(
		rows(text).map((row) => row[0]),
		["run"],
	);
	assert.equal(report.phrases, 1);
});

test("drops Words without a Chinese meaning", () => {
	const { report, text } = trimEcdict(ecdict(RUN, "zzz,,a sound,,,,,,0,0,,,", "abc,,,abbr. ABC,,,,,0,0,,,"));
	assert.equal(report.noChinese, 2);
	assert.equal(rows(text).length, 1);
});

test("keeps short forms, hyphen words and dotted short forms, as Word keys", () => {
	const { text } = trimEcdict(
		ecdict("don't,dәunt,,(= do not)不要,,,,,0,0,,,", "Spider-Man,,,蜘蛛侠,,,,,0,0,,,", "U.S.,,,美国,,,,,0,0,,,"),
	);
	assert.deepEqual(
		rows(text).map((row) => row[0]),
		["don't", "spider-man", "u.s."],
	);
});

test("writes an empty cell instead of ECDICT's 0 (not ranked)", () => {
	const { text } = trimEcdict(ecdict("well-known,,,a. 众所周知的,,,,cet4 cet6,0,0,,,"));
	assert.deepEqual(rows(text)[0], ["well-known", "", "a. 众所周知的", "cet4 cet6", "", "", ""]);
});

test("a tab or a space at the edge of a cell can't break the file", () => {
	const { text } = trimEcdict(ecdict('won\'t,wəʊnt,," 将不,\t不会\\n ",,,,,0,0,,,'));
	assert.deepEqual(rows(text)[0]?.slice(0, 3), ["won't", "wəʊnt", "将不, 不会"]);
});

test("the same Word key twice: only the first row is kept", () => {
	const { text, report } = trimEcdict(ecdict("May,meɪ,,n. 五月,,,,,0,0,,,", "may,meɪ,,aux. 可以,,,,,0,0,,,"));
	assert.deepEqual(rows(text), [["may", "meɪ", "n. 五月", "", "", "", ""]]);
	assert.equal(report.twice, 1);
});

test("the report counts every row", () => {
	const { report } = trimEcdict(ecdict(RUN, "give up,,,放弃,,,,,0,0,,,"));
	assert.deepEqual(report, { rowsRead: 2, kept: 1, phrases: 1, noChinese: 0, twice: 0 });
});

test("a missing column is a clear error", () => {
	assert.throws(() => trimEcdict("word,phonetic\nrun,rʌn\n"), /no "translation" column/);
});
