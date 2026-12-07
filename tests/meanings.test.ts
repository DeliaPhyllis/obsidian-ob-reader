// Automatic tests for meanings.ts: cutting ECDICT's meaning lines into buttons, and folding
// (spec §5.1, §5.3). The lines here are copied from the real Dictionary file. Run with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	FOLDED_COUNT,
	canFold,
	cardMeanings,
	dictionaryMeaningTexts,
	foldLine,
	meaningText,
	switchState,
} from "../src/words/meanings.ts";

// "run" in the real Dictionary.
const RUN = [
	"n. 跑, 赛跑, 奔跑, 奔跑的路程, 趋向, 流出, 运转时间, 连续",
	"vi. 跑, 奔跑, 跑步, 赛跑, 竞赛, 行驶, 运转, 进行, 蔓延",
	"vt. 使跑, 参赛, 追究, 驾驶, 开动, 管理, 经营, 使流出, 运行",
	"a. 熔化的, 融化的, 浇铸的",
	"run的过去式和过去分词",
	"[计] 运行",
];

test("run: one button per Chinese word, one line per part of speech (29 buttons)", () => {
	const meanings = cardMeanings(RUN);
	assert.deepEqual(
		meanings.lines.map((line) => line.label),
		["n.", "vi.", "vt.", "adj."],
	);
	assert.deepEqual(
		meanings.lines.map((line) => line.pieces.length),
		[8, 9, 9, 3],
	);
	const vt = meanings.lines[2];
	assert.equal(vt?.pieces.indexOf("经营"), 6); // 经营 is 7th in run's vt. line (spec §5.1)
});

test("ECDICT's a. becomes adj., ad. becomes adv.; vi. and vt. stay apart", () => {
	const meanings = cardMeanings(["a. 快速的, 紧的", "ad. 很快地", "vi. 绝食", "vt. 使绝食"]);
	assert.deepEqual(
		meanings.lines.map((line) => line.label),
		["adj.", "adv.", "vi.", "vt."],
	);
});

test("special subjects ([计], [医], [网络]) go under More", () => {
	const meanings = cardMeanings(RUN);
	assert.deepEqual(meanings.more, [{ label: "[计]", pieces: ["运行"] }]);
	const apple = cardMeanings(["n. 苹果, 家伙", "[医] 苹果", "[网络] 苹果公司"]);
	assert.deepEqual(
		apple.more.map((line) => line.label),
		["[医]", "[网络]"],
	);
	// A label before the subject stays with it: "a"'s "art. [计] 累加器, 加法器".
	assert.equal(cardMeanings(["art. [计] 累加器, 加法器"]).more[0]?.label, "art. [计]");
});

test("Word-form notes are not buttons", () => {
	assert.deepEqual(cardMeanings(RUN).notes, ["run的过去式和过去分词"]);
	assert.deepEqual(cardMeanings(["go的过去式"]), { lines: [], more: [], notes: ["go的过去式"] });
	// A note in brackets is taken out of the button text (spec §5.2).
	assert.deepEqual(cardMeanings(["n. 装饰品；化妆品（cosmetic的复数）"]).lines, [
		{ label: "n.", pieces: ["装饰品", "化妆品"] },
	]);
	// A note in brackets at the start of a line.
	assert.deepEqual(cardMeanings(["(bloop 的复数) vt. 做蠢事；发出剌耳杂音"]).lines, [
		{ label: "vt.", pieces: ["做蠢事", "发出剌耳杂音"] },
	]);
	assert.deepEqual(cardMeanings(["(been 的复数) be的过去分词"]).notes, ["be的过去分词"]);
});

test("lines with no label keep their buttons, with an empty label", () => {
	assert.deepEqual(cardMeanings(["阁下, 先生"]).lines, [{ label: "", pieces: ["阁下", "先生"] }]);
	// "(= do not)" only says what "don't" stands for: the button just says 不要.
	assert.deepEqual(cardMeanings(["(= do not)不要", "n. 禁忌"]).lines, [
		{ label: "", pieces: ["不要"] },
		{ label: "n.", pieces: ["禁忌"] },
	]);
});

test("commas inside brackets don't cut a button in two", () => {
	const meanings = cardMeanings(["n. 阿洛加氢精制法(加氢饱和芳烃组分, 改善喷气燃料质量), 加氢脱芳烃精制"]);
	assert.deepEqual(meanings.lines[0]?.pieces, ["阿洛加氢精制法(加氢饱和芳烃组分, 改善喷气燃料质量)", "加氢脱芳烃精制"]);
});

test("labels written together, and labels with no space after them", () => {
	assert.equal(cardMeanings(["vt., vi. 经营"]).lines[0]?.label, "vt. & vi.");
	assert.equal(cardMeanings(["a. & n. 公共的"]).lines[0]?.label, "adj. & n.");
	assert.deepEqual(cardMeanings(["n.棘头虫,棘头纲虫"]).lines, [{ label: "n.", pieces: ["棘头虫", "棘头纲虫"] }]);
});

test("the same label twice becomes one line, and a word twice becomes one button", () => {
	const meanings = cardMeanings(["a. 好的, 好的", "adj. 好的, 良好的"]);
	assert.deepEqual(meanings.lines, [{ label: "adj.", pieces: ["好的", "良好的"] }]);
});

test("a saved Meaning is the label + the Chinese word", () => {
	assert.equal(meaningText("vt.", "经营"), "vt. 经营");
	assert.equal(meaningText("", "先生"), "先生");
	const texts = dictionaryMeaningTexts(cardMeanings(RUN));
	assert.ok(texts.has("vt. 经营"));
	assert.ok(texts.has("[计] 运行"));
	assert.ok(!texts.has("我自己的意思"));
	assert.equal(texts.size, 30); // 29 + [计] 运行
});

test("a folded line shows its first 3 buttons and +N for the rest", () => {
	const vt = cardMeanings(RUN).lines[2];
	assert.ok(vt);
	const nothingPicked = () => false;
	assert.deepEqual(foldLine(vt, nothingPicked, false), { shown: ["使跑", "参赛", "追究"], hiddenCount: 6 });
	// "+6" opens it: all 9 buttons, and no "+N".
	assert.deepEqual(foldLine(vt, nothingPicked, true), { shown: vt.pieces, hiddenCount: 0 });
	assert.equal(FOLDED_COUNT, 3);
});

test("a picked Meaning always shows, even after the first 3", () => {
	const vt = cardMeanings(RUN).lines[2];
	assert.ok(vt);
	const picked = (piece: string) => piece === "经营";
	assert.deepEqual(foldLine(vt, picked, false), { shown: ["使跑", "参赛", "追究", "经营"], hiddenCount: 5 });
});

test("a line of 3 or fewer can't fold", () => {
	const [, , , adj] = cardMeanings(RUN).lines;
	assert.ok(adj);
	assert.equal(canFold(adj), false);
	assert.deepEqual(foldLine(adj, () => false, false), { shown: adj.pieces, hiddenCount: 0 });
});

test("the Show all / Show less switch", () => {
	assert.equal(switchState([], new Set()), "none"); // nothing can fold: no switch
	assert.equal(switchState(["n.", "vt."], new Set()), "show-all");
	assert.equal(switchState(["n.", "vt."], new Set(["vt."])), "show-all"); // one still folded
	assert.equal(switchState(["n.", "vt."], new Set(["n.", "vt."])), "show-less");
});
