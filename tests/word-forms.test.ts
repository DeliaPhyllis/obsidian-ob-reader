// Automatic tests for word-forms.ts: reading ECDICT's word-forms field and notes, and the
// Word card's layout C for a Word form (step 11, spec §5.2). Run with: npm test
//
// The rows here are copied from the real Dictionary file (the columns that matter).

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { Dictionary } from "../src/words/dictionary.ts";
import { type FormKind, findWordForm, formKindsText, meaningSections, readExchange, readNote } from "../src/words/word-forms.ts";
import { CHINESE_MEANINGS } from "../src/language-records.ts";
import { TEXTS } from "../src/texts.ts";

// word, translation (meaning lines parted by \n), exchange
const ROWS: [string, string, string][] = [
	["run", "n. 跑, 赛跑, 奔跑, 奔跑的路程, 趋向, 流出, 运转时间, 连续\\nvi. 跑, 奔跑, 跑步, 赛跑, 竞赛, 行驶, 运转, 进行, 蔓延\\nvt. 使跑, 参赛, 追究, 驾驶, 开动, 管理, 经营, 使流出, 运行\\na. 熔化的, 融化的, 浇铸的\\nrun的过去式和过去分词\\n[计] 运行", "p:ran/i:running/d:run/0:run/1:d/3:runs/s:runs"],
	["ran", "run的过去式", "0:run/1:p/s:rans"],
	["runs", "n. 顺串；泻肚子；流量（run的复数形式）", "0:run/1:3s"],
	["go", "vi. 去, 走, 达到\\nvt. 以...打赌, 对付\\nn. 去, 尝试, 进行", "i:going/p:went/d:gone/3:goes"],
	["went", "go的过去式", "0:go/1:p"],
	["see", "vt. 看见, 查看, 参观, 游览, 理解, 知道, 同意\\nvi. 看, 观看, 注意, 知道, 考虑\\nn. 主教的职位", "d:seen/p:saw/i:seeing/3:sees"],
	["saw", "n. 锯子, 谚语\\nvt. 锯, 锯开, 来回移动\\nvi. 拉锯, 移动\\nsee的过去式", "0:see/1:p/i:sawing/s:saws/d:sawn/p:sawed/3:saws"],
	["leave", "n. 许可, 告别, 请假, 休假\\nvt. 离开, 剩下, 遗忘, 委托, 丢弃\\nvi. 出发, 离开, 生叶", "d:left/p:left/i:leaving/3:leaves/s:leaves"],
	["left", "a. 左边的, 左倾的, 左侧的, 左派的\\nadv. 在左面\\nn. 左, 左面, 左派\\nleave的过去式和过去分词", "0:leave/1:dp/d:left/p:left"],
	["smoke", "n. 烟, 雾气, 烟熏剂, 抽烟, 烟色\\nvi. 吸烟, 冒烟, 弥漫\\nvt. 以烟熏, 抽烟而导致...", "i:smoking/p:smoked/d:smoked/3:smokes/s:smokes"],
	["smoked", "a. 熏制的", "0:smoke/1:pd/p:smoked/d:smoked"],
	["child", "n. 孩子, 产物, 追随者\\n[医] 儿童", "s:children"],
	["children", "pl. 孩子, 孩子们", "0:child/1:s/s:childrens"],
	["good", "n. 善行, 好处, 利益\\na. 好的, 优良的, 上等的, 愉快的, 有益的, 好心的, 慈善的, 虔诚的", "t:best/r:better"],
	["better", "a. 较好的\\nadv. 比较好", "0:good/1:r/d:bettered/s:betters/i:bettering/p:bettered/3:betters"],
	["keep", "n. 生计, 维持, 保持\\nvt. 保持, 保存, 遵守, 看守, 整理, 维持, 履行, 经营, 拘留, 记帐\\nvi. 保持, 继续不断", "p:kept/d:kept/i:keeping/3:keeps"],
	["kept", "keep的过去式和过去分词", "0:keep/1:pd/d:kept/p:kept"],
	["bite", "n. 咬, 一口\\nv. 咬, 刺痛, 穿透", "p:bit/i:biting/s:bites/3:bites/d:bit"],
	["bitten", "bite的过去分词", "d:bitten/0:bitten/1:d"],
	// ECDICT's small data errors (found by scanning the whole Dictionary in step 11):
	["be", "v. 是, 表示, 在\\n[计] 后端, 总线允许", "p:was/3:is/d:been/i:being"],
	["was", "be的过去式", ""], // no exchange field at all
	["are", "be的现在时复数或第二人称单数", "s:ares"],
	["do", "v. 做, 进行, 完成", "i:doing/p:did/3:does/d:done"],
	["doe", "n. 母鹿, 雌兔", "s:does"],
	["does", "v. 做；工作；有用（do的第三人称单数形式）", "0:doe/1:s"], // exchange says doe (母鹿)
	["asphyxiate", "vt. 使窒息", "p:asphyxiated/d:asphyxiated"],
	["aspirant", "n. 抱负者", "s:aspirants"],
	["asphyxiated", "a. 窒息的\\naspirant的过去式", "0:asphyxiate/1:pd"], // here the note is wrong
	["abacuses", "n. 算盘（abacus的复数）", "0:abacuse/1:s"], // abacuse isn't a word; abacus is missing too
	["cat", "n. 猫", "s:cats"],
];
const TSV = ["word\tphonetic\ttranslation\ttag\texchange\tbnc\tfrq", ...ROWS.map(([w, tr, ex]) => `${w}\t\t${tr}\t\t${ex}\t\t`)].join("\n");
const dictionary = new Dictionary(TSV);
const lookUp = (word: string) => dictionary.lookup(word);

// The "→" line for a Word, written out: "saw → see (past-tense)", or null.
function arrow(word: string): string | null {
	const entry = lookUp(word);
	assert.ok(entry, `${word} is in the test Dictionary`);
	const form = findWordForm(word, entry, lookUp);
	return form ? `${word} → ${form.base} (${form.kinds.join(", ")})` : null;
}

test("readExchange: the Base form after 0:, the kinds after 1:", () => {
	assert.deepEqual(readExchange("0:run/1:p/s:rans"), { base: "run", kinds: ["past-tense"] });
	assert.deepEqual(readExchange("0:keep/1:pd/d:kept/p:kept"), { base: "keep", kinds: ["past-tense", "past-participle"] });
	// "1:3s" and "1:s3" are the same: -s form and plural, always named in one order.
	assert.deepEqual(readExchange("0:run/1:3s").kinds, ["s-form", "plural"]);
	assert.deepEqual(readExchange("0:cat/1:s3").kinds, ["s-form", "plural"]);
	assert.deepEqual(readExchange("0:good/1:r").kinds, ["comparative"]);
	// A Base form itself has no "0:".
	assert.deepEqual(readExchange("i:going/p:went/d:gone/3:goes"), { base: null, kinds: [] });
	assert.deepEqual(readExchange(""), { base: null, kinds: [] });
});

test("readNote: the Base form and kinds from a note like 'bite的过去分词'", () => {
	assert.deepEqual(readNote(["bite的过去分词"]), { base: "bite", kinds: ["past-participle"] });
	assert.deepEqual(readNote(["run的过去式和过去分词"]), { base: "run", kinds: ["past-tense", "past-participle"] });
	assert.deepEqual(readNote(["v. 做；工作；有用（do的第三人称单数形式）"]), { base: "do", kinds: ["s-form"] });
	assert.deepEqual(readNote(["n. 算盘（abacus的复数）"]), { base: "abacus", kinds: ["plural"] });
	assert.deepEqual(readNote(["pl. man的复数"]), { base: "man", kinds: ["plural"] });
	assert.deepEqual(readNote(["(brutalise 的第三人称 -s形式)"]), { base: "brutalise", kinds: ["s-form"] });
	// "现在时复数" (present-tense plural) isn't a kind the card names: no bracket.
	assert.deepEqual(readNote(["be的现在时复数或第二人称单数"]), { base: "be", kinds: [] });
	assert.equal(readNote(["n. 猫", "a. 熔化的, 融化的"]), null);
	assert.equal(readNote(["it is的缩写, it has的缩写"]), null);
});

test("the step 11 test list", () => {
	assert.equal(arrow("ran"), "ran → run (past-tense)");
	assert.equal(arrow("went"), "went → go (past-tense)");
	assert.equal(arrow("saw"), "saw → see (past-tense)");
	assert.equal(arrow("left"), "left → leave (past-tense, past-participle)");
	assert.equal(arrow("smoked"), "smoked → smoke (past-tense, past-participle)");
	assert.equal(arrow("children"), "children → child (plural)");
	assert.equal(arrow("better"), "better → good (comparative)");
	assert.equal(arrow("kept"), "kept → keep (past-tense, past-participle)");
	assert.equal(arrow("runs"), "runs → run (s-form, plural)");
});

test("bitten: ECDICT gives bitten as its own Base form, so the note is read (bite)", () => {
	assert.equal(arrow("bitten"), "bitten → bite (past-participle)");
});

test("a Base form has no → line, even when ECDICT names itself (run: 0:run)", () => {
	assert.equal(arrow("run"), null);
	assert.equal(arrow("go"), null);
	assert.equal(arrow("cat"), null);
});

test("ECDICT's data errors: no exchange, a wrong exchange, a wrong note, a missing Base form", () => {
	assert.equal(arrow("was"), "was → be (past-tense)"); // only the note says it
	assert.equal(arrow("are"), "are → be ()"); // only the note, and no kind we name
	assert.equal(arrow("does"), "does → do (s-form)"); // not doe 母鹿: do lists "3:does"
	assert.equal(arrow("asphyxiated"), "asphyxiated → asphyxiate (past-tense, past-participle)"); // aspirant doesn't list it
	assert.equal(arrow("abacuses"), null); // neither abacuse nor abacus is in this Dictionary
});

test("layout C: the Base form's buttons, then the Word's own meanings", () => {
	const sections = (word: string) => {
		const entry = lookUp(word);
		assert.ok(entry);
		return meaningSections(entry, findWordForm(word, entry, lookUp), lookUp);
	};

	// saw: see's buttons, then saw's own (锯子 …). The note "see的过去式" is gone.
	const saw = sections("saw");
	assert.deepEqual(saw.map((section) => section.key), ["base", "own"]);
	assert.deepEqual(saw[0]?.meanings.lines.map((line) => line.label), ["vt.", "vi.", "n."]);
	assert.deepEqual(saw[1]?.meanings.lines[0], { label: "n.", pieces: ["锯子", "谚语"] });
	assert.deepEqual(saw[1]?.meanings.notes, []);

	// ran: only a note of its own, so only run's buttons. run's own note
	// ("run的过去式和过去分词") isn't shown either; run's [计] line still goes under More.
	const ran = sections("ran");
	assert.deepEqual(ran.map((section) => section.key), ["base"]);
	assert.deepEqual(ran[0]?.meanings.notes, []);
	assert.deepEqual(ran[0]?.meanings.more, [{ label: "[计]", pieces: ["运行"] }]);

	// runs: run's vi. 跑 comes first (spec §5.2), runs's own 顺串 … at the bottom, without the
	// "（run的复数形式）" note in the button text.
	const runs = sections("runs");
	assert.deepEqual(runs[0]?.meanings.lines[1]?.pieces.slice(0, 1), ["跑"]);
	assert.equal(runs[0]?.meanings.lines[1]?.label, "vi.");
	assert.deepEqual(runs[1]?.meanings.lines, [{ label: "n.", pieces: ["顺串", "泻肚子", "流量"] }]);

	// smoked: smoke's 抽烟, then its own 熏制的.
	const smoked = sections("smoked");
	assert.ok(smoked[0]?.meanings.lines[0]?.pieces.includes("抽烟"));
	assert.deepEqual(smoked[1]?.meanings.lines, [{ label: "adj.", pieces: ["熏制的"] }]);

	// A normal Word: one set, exactly as in step 10 (its notes kept).
	const run = sections("run");
	assert.deepEqual(run.map((section) => section.key), ["own"]);
	assert.deepEqual(run[0]?.meanings.notes, ["run的过去式和过去分词"]);
});

// The real Dictionary isn't in Git (it's 24.6 MB; "npm run dictionary" makes it),
// so this test is skipped where the file isn't there.
const REAL_FILE = new URL("../dictionaries/dictionary-en-zh.tsv", import.meta.url);
test("the real Dictionary: the step 11 test list", { skip: !existsSync(REAL_FILE) }, () => {
	const real = new Dictionary(readFileSync(REAL_FILE, "utf8"));
	const realLookUp = (word: string) => real.lookup(word);
	const base = (word: string) => {
		const entry = real.lookup(word);
		return entry ? findWordForm(word, entry, realLookUp)?.base : undefined;
	};
	const expected: Record<string, string> = {
		ran: "run",
		went: "go",
		saw: "see",
		left: "leave",
		smoked: "smoke",
		children: "child",
		better: "good",
		kept: "keep",
		bitten: "bite",
		runs: "run",
		was: "be",
		does: "do",
		aches: "ache",
	};
	for (const [word, baseForm] of Object.entries(expected)) assert.equal(base(word), baseForm, word);
	assert.equal(base("run"), undefined);
	assert.equal(base("see"), undefined);
});

// The → line with today's names: the English interface and Chinese Meanings.
function line(word: string, base: string, kinds: FormKind[]): string {
	return TEXTS.formLine(word, base, formKindsText(kinds, TEXTS.formKinds, CHINESE_MEANINGS.formKindNames));
}

test("the → line names the kinds in English, then in the Meaning language (Chinese), as before 3.5", () => {
	assert.equal(line("saw", "see", ["past-tense"]), "saw → see (past tense · 过去式)");
	assert.equal(line("left", "leave", ["past-tense", "past-participle"]), "left → leave (past tense, past participle · 过去式, 过去分词)");
	assert.equal(line("runs", "run", ["s-form", "plural"]), "runs → run (-s form, plural · 第三人称单数, 复数)");
	assert.equal(line("are", "be", []), "are → be");
});

test("the → line names a kind only once when both names are the same (stage 3.5 spec §8)", () => {
	const chinese = CHINESE_MEANINGS.formKindNames;
	// 简体中文 interface (its names are the same as the Meaning language's), Chinese Meanings.
	assert.equal(formKindsText(["past-tense"], chinese, chinese), "过去式");
	assert.equal(formKindsText(["past-tense", "past-participle"], chinese, chinese), "过去式, 过去分词");
	// English interface, English Meanings (stage 11).
	assert.equal(formKindsText(["past-tense"], TEXTS.formKinds, TEXTS.formKinds), "past tense");
	// English interface, Chinese Meanings: both.
	assert.equal(formKindsText(["past-tense"], TEXTS.formKinds, chinese), "past tense · 过去式");
	// The whole lists are compared: one kind the same is not enough.
	const halfSame = { ...chinese, "past-tense": "past tense" };
	assert.equal(
		formKindsText(["past-tense", "past-participle"], TEXTS.formKinds, halfSame),
		"past tense, past participle · past tense, 过去分词",
	);
	assert.equal(formKindsText([], TEXTS.formKinds, chinese), "");
});
