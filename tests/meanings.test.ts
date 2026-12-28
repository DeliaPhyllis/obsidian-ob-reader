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
	meaningParts,
	meaningText,
	switchState,
} from "../src/words/meanings.ts";
import { ECDICT_EN_ZH, WIKTIONARY_DA_EN, WIKTIONARY_DE_EN } from "../src/language-records.ts";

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

// --- Stage 11 step 4 (spec §6): the German Dictionary's lines (Wiktionary), copied from the real file ---

const WIKTIONARY = WIKTIONARY_DE_EN.meaningShape;

test("German: one button per meaning, cut only at ' | ': commas stay inside a meaning", () => {
	const haus = cardMeanings(["n. das | house, building | home (in various phrases) | theatre"], WIKTIONARY);
	assert.deepEqual(haus, {
		lines: [{ label: "n.", article: "das", pieces: ["house, building", "home (in various phrases)", "theatre"] }],
		more: [],
		notes: [],
	});
	const bzw = cardMeanings(["adv. | or; also | or rather; more precisely; i.e. | and…respectively"], WIKTIONARY);
	assert.deepEqual(bzw.lines, [{ label: "adv.", pieces: ["or; also", "or rather; more precisely; i.e.", "and…respectively"] }]);
});

test("German: Essen / essen shows the verb's line and the noun's line, in the file's order", () => {
	const essen = cardMeanings(["v. | to eat | to eat; to dine", "n. das | meal | food | groceries"], WIKTIONARY);
	assert.deepEqual(essen.lines, [
		{ label: "v.", pieces: ["to eat", "to eat; to dine"] },
		{ label: "n.", article: "das", pieces: ["meal", "food", "groceries"] },
	]);
});

test("German: See keeps 'n. der' and 'n. die' apart; two genders in one line stay together", () => {
	const see = cardMeanings(["n. der | lake", "n. die | sea, ocean | sea, sea condition, swell"], WIKTIONARY);
	assert.deepEqual(see.lines, [
		{ label: "n.", article: "der", pieces: ["lake"] },
		{ label: "n.", article: "die", pieces: ["sea, ocean", "sea, sea condition, swell"] },
	]);
	assert.deepEqual(cardMeanings(["n. der/die | abbreviation of Doktor"], WIKTIONARY).lines, [
		{ label: "n.", article: "der/die", pieces: ["abbreviation of Doktor"] },
	]);
});

test("German: a noun with no gender has no article; the same label and article are put together", () => {
	assert.deepEqual(cardMeanings(["n. | No., no. abbreviation of Nummer"], WIKTIONARY).lines, [
		{ label: "n.", pieces: ["No., no. abbreviation of Nummer"] },
	]);
	assert.deepEqual(cardMeanings(["n. das | red (the colour)", "n. das | red (the colour) | gules"], WIKTIONARY).lines, [
		{ label: "n.", article: "das", pieces: ["red (the colour)", "gules"] },
	]);
	// Only "n." lines have an article; brackets and […] inside a meaning are plain text.
	assert.deepEqual(cardMeanings(["adj. | [sic] red | of the SPD"], WIKTIONARY), {
		lines: [{ label: "adj.", pieces: ["[sic] red", "of the SPD"] }],
		more: [],
		notes: [],
	});
});

test("German: a Meaning is saved as label + meaning, without the article", () => {
	const [haus] = cardMeanings(["n. das | house, building | home"], WIKTIONARY).lines;
	assert.ok(haus);
	assert.equal(meaningText(haus.label, "house, building"), "n. house, building");
	assert.deepEqual([...dictionaryMeaningTexts(cardMeanings(["n. das | house | home"], WIKTIONARY))], ["n. house", "n. home"]);
});

// --- Stage 11.1 step 2 (spec §4): the Danish Dictionary's lines, copied from the real file ---

const DANISH_SHAPE = WIKTIONARY_DA_EN.meaningShape;

test("Danish: n. et / n. en, the article grey after n. and never a meaning", () => {
	assert.deepEqual(cardMeanings(["n. et | house | building | block of flats, cottage | shell"], DANISH_SHAPE).lines, [
		{ label: "n.", article: "et", pieces: ["house", "building", "block of flats, cottage", "shell"] },
	]);
	assert.deepEqual(cardMeanings(["n. en | car, automobile | axe, broadaxe"], DANISH_SHAPE).lines, [
		{ label: "n.", article: "en", pieces: ["car, automobile", "axe, broadaxe"] },
	]);
	assert.deepEqual(cardMeanings(["n. en/et | alabaster"], DANISH_SHAPE).lines, [{ label: "n.", article: "en/et", pieces: ["alabaster"] }]);
	// German's articles aren't Danish's: "n. das" in a Danish line would be a meaning, not an article.
	assert.deepEqual(cardMeanings(["n. das | x"], DANISH_SHAPE).lines, [{ label: "n.", pieces: ["das", "x"] }]);
});

test("Danish: øl keeps its et-line and its en-line apart; the article en (art.) is its own line", () => {
	assert.deepEqual(cardMeanings(["n. et | beer (liquid)", "n. en | beer (serving of ~)"], DANISH_SHAPE).lines, [
		{ label: "n.", article: "et", pieces: ["beer (liquid)"] },
		{ label: "n.", article: "en", pieces: ["beer (serving of ~)"] },
	]);
	assert.deepEqual(cardMeanings(["art. | a, an", "num. | one", "pron. | one"], DANISH_SHAPE).lines, [
		{ label: "art.", pieces: ["a, an"] },
		{ label: "num.", pieces: ["one"] },
		{ label: "pron.", pieces: ["one"] },
	]);
	// Saved without the article: "n. beer (liquid)".
	assert.deepEqual([...dictionaryMeaningTexts(cardMeanings(["n. et | beer (liquid)", "n. en | beer (serving of ~)"], DANISH_SHAPE))], [
		"n. beer (liquid)",
		"n. beer (serving of ~)",
	]);
});

test("English's lines are cut exactly as before, with or without its shape given", () => {
	assert.deepEqual(cardMeanings(RUN, ECDICT_EN_ZH.meaningShape), cardMeanings(RUN));
	// An ECDICT line is never cut at " | " and never gets an article.
	assert.deepEqual(cardMeanings(["n. 猫 | 狗"]).lines, [{ label: "n.", pieces: ["猫 | 狗"] }]);
});

test("meaningParts: a saved Meaning taken apart again (release 1.15.0)", () => {
	assert.deepEqual(meaningParts("vt. 经营"), { label: "vt.", pieces: ["经营"] });
	assert.deepEqual(meaningParts("n. house, building"), { label: "n.", pieces: ["house", "building"] });
	assert.deepEqual(meaningParts("v. to eat; to dine"), { label: "v.", pieces: ["to eat", "to dine"] });
	assert.deepEqual(meaningParts("a. & n. 红"), { label: "adj. & n.", pieces: ["红"] });
	assert.deepEqual(meaningParts("先生"), { label: "", pieces: ["先生"] });
});
