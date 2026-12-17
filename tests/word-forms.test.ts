// Automatic tests for word-forms.ts: reading ECDICT's word-forms field and notes, and the
// Word card's layout C for a Word form (step 11, spec §5.2). Run with: npm test
//
// The rows here are copied from the real Dictionary file (the columns that matter).

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { Dictionary } from "../src/words/dictionary.ts";
import { normalize } from "../src/words/tokenizer.ts";
import { type FormKind, type WordForm, findWordForms, formKindsText, meaningSections, readExchange, readMoreBaseForms, readNote } from "../src/words/word-forms.ts";
import { CHINESE_MEANINGS, DANISH, ENGLISH, ENGLISH_MEANINGS, GERMAN } from "../src/language-records.ts";
import { TEXTS, TEXT_SETS } from "../src/texts.ts";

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
	const forms = findWordForms(word, entry, lookUp);
	assert.ok(forms.length <= 1, `${word}: ECDICT has one Base form at most`);
	const [form] = forms;
	return form ? `${word} → ${form.base} (${form.kinds.join(", ")})` : null;
}

test("readExchange: the Base form after 0:, the kinds after 1:", () => {
	assert.deepEqual(readExchange("0:run/1:p/s:rans"), { base: "run", kinds: ["past-tense"], written: null });
	assert.deepEqual(readExchange("0:keep/1:pd/d:kept/p:kept"), { base: "keep", kinds: ["past-tense", "past-participle"], written: null });
	// "1:3s" and "1:s3" are the same: -s form and plural, always named in one order.
	assert.deepEqual(readExchange("0:run/1:3s").kinds, ["s-form", "plural"]);
	assert.deepEqual(readExchange("0:cat/1:s3").kinds, ["s-form", "plural"]);
	assert.deepEqual(readExchange("0:good/1:r").kinds, ["comparative"]);
	// A Base form itself has no "0:".
	assert.deepEqual(readExchange("i:going/p:went/d:gone/3:goes"), { base: null, kinds: [], written: null });
	assert.deepEqual(readExchange(""), { base: null, kinds: [], written: null });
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
		return meaningSections(entry, findWordForms(word, entry, lookUp), lookUp);
	};

	// saw: see's buttons, then saw's own (锯子 …). The note "see的过去式" is gone.
	const saw = sections("saw");
	assert.deepEqual(saw.map((section) => section.key), ["base:see", "own"]);
	assert.deepEqual(saw[0]?.form, { base: "see", kinds: ["past-tense"] });
	assert.equal(saw[1]?.form, null);
	assert.deepEqual(saw[0]?.meanings.lines.map((line) => line.label), ["vt.", "vi.", "n."]);
	assert.deepEqual(saw[1]?.meanings.lines[0], { label: "n.", pieces: ["锯子", "谚语"] });
	assert.deepEqual(saw[1]?.meanings.notes, []);

	// ran: only a note of its own, so only run's buttons. run's own note
	// ("run的过去式和过去分词") isn't shown either; run's [计] line still goes under More.
	const ran = sections("ran");
	assert.deepEqual(ran.map((section) => section.key), ["base:run"]);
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
		return entry ? findWordForms(word, entry, realLookUp)[0]?.base : undefined;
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
	const chinese = CHINESE_MEANINGS.formKindNames ?? TEXTS.formKinds;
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
	// Stage 11 step 6: a Meaning language with no names (not Chinese or English): the interface's only.
	assert.equal(formKindsText(["past-tense"], TEXTS.formKinds, null), "past tense");
});

// --- Stage 11 step 5: German Word forms (spec §7) ---
//
// Rows copied from the real German Dictionary (dictionary-de-en.tsv, made in step 1), shortened.
// Its lines are cut the Wiktionary way (GERMAN's meaningShape), and it has no Chinese notes.
const GERMAN_ROWS: [string, string, string][] = [
	["gehen", "v. | to go, to walk | to leave", ""],
	["ging", "", "0:gehen/1:p"],
	["gegangen", "", "0:gehen/1:d"],
	["gehst", "", "0:gehen/1:n"],
	["geht", "", "0:gehen/1:nm"],
	["geh", "", "0:gehen/1:m"],
	["ginge", "", "0:gehen/1:k"],
	["gehe", "", "0:gehen/1:nkm"],
	["gehend", "", "0:gehen"], // a form of no kind the card names
	["haus", "n. das | house, building | home", "0:hausen/1:nm/w:haus"], // "haus" (verb form) ≠ "Haus" (noun)
	["hausen", "v. | to dwell, to reside", ""],
	["häuser", "", "0:haus/1:s"],
	["hauses", "", "0:haus/1:c"],
	["häusern", "", "0:haus/1:sc"],
	["schön", "adj. | beautiful, lovely | good, great", ""],
	["schönen", "v. | to massage", "0:schön/1:f"], // its own meaning comes after schön's
	["schöner", "n. der | A native or resident of Schön", "0:schön/1:fr/w:schöner"],
	["schönsten", "", "0:schön/1:ft"],
	["fangen", "v. | to catch", ""],
	["fängt", "", "0:fangen/1:n"],
	["der", "art. | nominative masculine singular definite article, the", ""],
	["die", "", "0:der"], // articles get no kind (step 1)
	["er", "pron. | he | it", ""],
	["ihm", "", "0:er"], // pronouns get no kind either (step 1)
	// A made-up row: a "w:" with a German-style apostrophe.
	["geht's", "phr. | how are you", "0:gehen/w:geht's"],
];
const GERMAN_TSV = ["word\tphonetic\ttranslation\ttag\texchange\tbnc\tfrq", ...GERMAN_ROWS.map(([w, tr, ex]) => `${w}\t\t${tr.replace(/\n/g, "\\n")}\t\t${ex}\t\t`)].join(
	"\n",
);
const german = new Dictionary(GERMAN_TSV);
const germanLookUp = (word: string) => german.lookup(word);
const shape = GERMAN.dictionary.meaningShape;

// The "→" line for a German Word as written in the Text ("Haus", "ging"), with the English
// interface and Chinese Meanings, as the card draws it; or null.
function germanLine(written: string, texts = TEXTS): string | null {
	const word = normalize(written);
	const entry = germanLookUp(word);
	assert.ok(entry, `${word} is in the test German Dictionary`);
	const [form, ...more] = findWordForms(word, entry, germanLookUp, { written, shape });
	assert.equal(more.length, 0, `${written}: one Base form in these rows`);
	return form ? texts.formLine(word, form.base, formKindsText(form.kinds, texts.formKinds, CHINESE_MEANINGS.formKindNames)) : null;
}

test("readExchange: German's new letters n k m c f, and the w: spelling", () => {
	assert.deepEqual(readExchange("0:gehen/1:p"), { base: "gehen", kinds: ["past-tense"], written: null });
	assert.deepEqual(readExchange("0:gehen/1:nm").kinds, ["present-tense", "imperative"]);
	assert.deepEqual(readExchange("0:gehen/1:nkm").kinds, ["present-tense", "subjunctive", "imperative"]);
	assert.deepEqual(readExchange("0:haus/1:sc").kinds, ["plural", "case-form"]);
	// step 1 writes the letters in spec §7's order; FORM_KINDS order is the same.
	assert.deepEqual(readExchange("0:schön/1:fr").kinds, ["inflected-form", "comparative"]);
	assert.deepEqual(readExchange("0:schön/1:ft").kinds, ["inflected-form", "superlative"]);
	assert.deepEqual(readExchange("0:hausen/1:nm/w:haus"), { base: "hausen", kinds: ["present-tense", "imperative"], written: "haus" });
	assert.deepEqual(readExchange("0:der"), { base: "der", kinds: [], written: null });
});

test("the five new kinds have names in both text sets and in the Meaning language record", () => {
	const kinds: FormKind[] = ["present-tense", "subjunctive", "imperative", "case-form", "inflected-form"];
	assert.deepEqual(
		kinds.map((kind) => TEXT_SETS.en.formKinds[kind]),
		["present tense", "subjunctive", "imperative", "case form", "inflected form"],
	);
	assert.deepEqual(
		kinds.map((kind) => TEXT_SETS.zh.formKinds[kind]),
		["现在时", "虚拟式", "命令式", "变格形式", "词尾变化"],
	);
	assert.deepEqual(TEXT_SETS.zh.formKinds, CHINESE_MEANINGS.formKindNames);
});

test("German: the step 5 check list (spec §7's table)", () => {
	assert.equal(germanLine("ging"), "ging → gehen (past tense · 过去式)");
	assert.equal(germanLine("gegangen"), "gegangen → gehen (past participle · 过去分词)");
	assert.equal(germanLine("gehst"), "gehst → gehen (present tense · 现在时)");
	assert.equal(germanLine("geht"), "geht → gehen (present tense, imperative · 现在时, 命令式)");
	assert.equal(germanLine("geh"), "geh → gehen (imperative · 命令式)");
	assert.equal(germanLine("ginge"), "ginge → gehen (subjunctive · 虚拟式)");
	assert.equal(germanLine("Häuser"), "häuser → haus (plural · 复数)");
	assert.equal(germanLine("Hauses"), "hauses → haus (case form · 变格形式)");
	assert.equal(germanLine("Häusern"), "häusern → haus (plural, case form · 复数, 变格形式)");
	assert.equal(germanLine("schönen"), "schönen → schön (inflected form · 词尾变化)");
	assert.equal(germanLine("schöner"), "schöner → schön (inflected form, comparative · 词尾变化, 比较级)");
	assert.equal(germanLine("schönsten"), "schönsten → schön (inflected form, superlative · 词尾变化, 最高级)");
	assert.equal(germanLine("gehend"), "gehend → gehen"); // no kind the card names
	assert.equal(germanLine("fängt"), "fängt → fangen (present tense · 现在时)");
	// Articles: no "→ der" line (the human's choice in step 5); pronouns keep theirs.
	assert.equal(germanLine("die"), null);
	assert.equal(germanLine("Die"), null);
	assert.equal(germanLine("ihm"), "ihm → er");
});

test("German with the 简体中文 interface: only the Chinese names", () => {
	assert.equal(germanLine("ging", TEXT_SETS.zh), "ging → gehen (过去式)");
	assert.equal(germanLine("Häusern", TEXT_SETS.zh), "häusern → haus (复数, 变格形式)");
});

test("German w: the → line only for the spelling the Dictionary names", () => {
	// "Haus" (the noun): its own meanings, no "→ hausen"; "haus" (written small): the verb form.
	assert.equal(germanLine("Haus"), null);
	assert.equal(germanLine("haus"), "haus → hausen (present tense, imperative · 现在时, 命令式)");
	// "Schöner" (a person from Schön, or a sentence start: the known gap) / "schöner" (comparative).
	assert.equal(germanLine("Schöner"), null);
	assert.equal(germanLine("schöner"), "schöner → schön (inflected form, comparative · 词尾变化, 比较级)");
	// The curly apostrophe counts as the straight one, as in the key.
	assert.equal(germanLine("geht’s"), "geht's → gehen");
	// No written spelling given: a "w:" is never matched; a Word without "w:" still is.
	const haus = germanLookUp("haus");
	const ging = germanLookUp("ging");
	assert.ok(haus && ging);
	assert.deepEqual(findWordForms("haus", haus, germanLookUp, { shape }), []);
	assert.equal(findWordForms("ging", ging, germanLookUp, { shape })[0]?.base, "gehen");
});

test("German layout C: the Base form's buttons (cut the Wiktionary way), then the Word's own", () => {
	const sections = (written: string) => {
		const word = normalize(written);
		const entry = germanLookUp(word);
		assert.ok(entry);
		return meaningSections(entry, findWordForms(word, entry, germanLookUp, { written, shape }), germanLookUp, shape);
	};
	// ging (no meanings of its own): only gehen's buttons, one per meaning.
	const ging = sections("ging");
	assert.deepEqual(ging.map((section) => section.key), ["base:gehen"]);
	assert.deepEqual(ging[0]?.meanings.lines[0]?.pieces, ["to go, to walk", "to leave"]);
	// fängt: no longer an empty card.
	assert.deepEqual(sections("fängt")[0]?.meanings.lines[0]?.pieces, ["to catch"]);
	// schönen: schön's buttons, then its own "to massage".
	const schoenen = sections("schönen");
	assert.deepEqual(schoenen.map((section) => section.key), ["base:schön", "own"]);
	assert.equal(schoenen[0]?.meanings.lines[0]?.label, "adj.");
	assert.deepEqual(schoenen[1]?.meanings.lines[0]?.pieces, ["to massage"]);
	// Haus: its own buttons only, with the article.
	const haus = sections("Haus");
	assert.deepEqual(haus.map((section) => section.key), ["own"]);
	assert.equal(haus[0]?.meanings.lines[0]?.article, "das");
});

test("a German-looking exchange in the English Dictionary changes nothing for English", () => {
	// English's card passes the ECDICT shape (or none): the Chinese notes are still read.
	const was = lookUp("was");
	assert.ok(was);
	assert.equal(findWordForms("was", was, lookUp, { written: "Was", shape: ENGLISH.dictionary.meaningShape })[0]?.base, "be");
	// "Saw" at a sentence start: ECDICT has no "w:", so the capital doesn't matter.
	const saw = lookUp("saw");
	assert.ok(saw);
	assert.equal(findWordForms("saw", saw, lookUp, { written: "Saw", shape: ENGLISH.dictionary.meaningShape })[0]?.base, "see");
	// The German shape reads no Chinese notes: "was" (only a note) has no "→" line then.
	assert.deepEqual(findWordForms("was", was, lookUp, { written: "was", shape }), []);
});

// The real German Dictionary isn't in Git either (step 1 makes it); skipped where it isn't there.
const REAL_GERMAN_FILE = new URL("../dictionaries/dictionary-de-en.tsv", import.meta.url);
test("the real German Dictionary: the step 5 check list", { skip: !existsSync(REAL_GERMAN_FILE) }, () => {
	const real = new Dictionary(readFileSync(REAL_GERMAN_FILE, "utf8"));
	const realLookUp = (word: string) => real.lookup(word);
	const arrowOf = (written: string) => {
		const word = normalize(written);
		const entry = real.lookup(word);
		assert.ok(entry, `${word} is in the German Dictionary`);
		const [form] = findWordForms(word, entry, realLookUp, { written, shape });
		return form ? `${form.base} (${form.kinds.join(", ")})` : null;
	};
	const expected: Record<string, string | null> = {
		ging: "gehen (past-tense)",
		gegangen: "gehen (past-participle)",
		gehst: "gehen (present-tense)",
		geh: "gehen (imperative)",
		ginge: "gehen (subjunctive)",
		gehend: "gehen ()",
		Häuser: "haus (plural)",
		Hauses: "haus (case-form)",
		Häusern: "haus (plural, case-form)",
		schöner: "schön (inflected-form, comparative)",
		schönsten: "schön (inflected-form, superlative)",
		schönen: "schön (inflected-form)",
		fängt: "fangen (present-tense)",
		Haus: null,
		die: null,
		dem: null,
		eine: null,
		ihm: "er ()",
		Schöner: null,
		gehen: null,
		schön: null,
	};
	for (const [written, line] of Object.entries(expected)) assert.equal(arrowOf(written), line, written);
});

// --- Stage 11.1 step 3: Danish Word forms, and every Base form on the card (spec §6) ---
//
// Rows copied from the real Danish Dictionary (dictionary-da-en.tsv, made in step 1), shortened.
// "b" = definite form, "v" = passive (new); "+:<Base form>:<letters>:<written>" = one more Base form.
const DANISH_ROWS: [string, string, string][] = [
	["hus", "n. et | house | building | shell", "0:huse/1:m"], // also the imperative of huse
	["huse", "v. | house, harbour", "0:hus/1:s"], // also the plural of hus
	["huset", "", "0:hus/1:b/+:huse:d"],
	["husene", "", "0:hus/1:sb"],
	["husets", "", "0:hus/1:bc"],
	["bil", "n. en | car, automobile | axe, broadaxe", ""],
	["bilen", "", "0:bil/1:b"],
	["spise", "n. en | food | dish\nv. | to eat", ""],
	["spises", "", "0:spise/1:vc"],
	["spistes", "", "0:spise/1:pv"],
	["smuk", "adj. | beautiful, handsome, good-looking | fine | noble", ""],
	["smukke", "", "0:smuk/1:f"],
	["stor", "adj. | large (of a great size) | great; magnificent; important", ""],
	["største", "", "0:stor/1:ft"],
	["læse", "v. | to read | to study formally", ""],
	["læst", "n. en | last (piece of wood used for shaping shoes)", "0:læse/1:d"],
	["læste", "", "0:læse/1:pd/+:læst:s"],
	["lave", "v. | to make, create, construct, produce | to cook, prepare | to do", "0:lag/1:c/+:lav:f"],
	["lag", "n. et | layer", ""],
	["lav", "adj. | low (all senses)\nn. et | guild", "0:lave/1:m"],
	["laver", "", "0:lave/1:n/+:lav:s"],
	["afgøre", "v. | to decide, determine, settle", ""],
	["afgørende", "adj. | decisive | critical, crucial, key", "0:afgøre"], // a present participle: no kind
	["en", "art. | a, an\nnum. | one\npron. | one", ""],
	["ene", "adj. | alone | lonely\nn. en | juniper", "0:en"],
	["ét", "", "0:en"],
	// Made up: a "+:" Base form that isn't in the Dictionary, one that is the Word itself, a repeat.
	["huslig", "adj. | domestic", "0:hus/+:huslig:f/+:husl:f/+:hus:s"],
];
const danish = new Dictionary(
	["word\tphonetic\ttranslation\ttag\texchange\tbnc\tfrq", ...DANISH_ROWS.map(([w, tr, ex]) => `${w}\t\t${tr.replace(/\n/g, "\\n")}\t\t${ex}\t\t`)].join("\n"),
);
const danishLookUp = (word: string) => danish.lookup(word);
const danishShape = DANISH.dictionary.meaningShape;

// Every "→" line of a Danish Word, as the card draws them (English interface, the given Meaning names).
function danishLines(written: string, texts = TEXTS, meaningNames = CHINESE_MEANINGS.formKindNames): string[] {
	const word = normalize(written);
	const entry = danishLookUp(word);
	assert.ok(entry, `${word} is in the test Danish Dictionary`);
	return findWordForms(word, entry, danishLookUp, { written, shape: danishShape }).map((form) =>
		texts.formLine(word, form.base, formKindsText(form.kinds, texts.formKinds, meaningNames)),
	);
}

test("readExchange: Danish's new letters b (definite form) and v (passive)", () => {
	assert.deepEqual(readExchange("0:hus/1:b"), { base: "hus", kinds: ["definite-form"], written: null });
	// The kinds in FORM_KINDS order: passive after imperative, definite form after plural.
	assert.deepEqual(readExchange("0:hus/1:sb").kinds, ["plural", "definite-form"]);
	assert.deepEqual(readExchange("0:hus/1:bc").kinds, ["definite-form", "case-form"]);
	assert.deepEqual(readExchange("0:spise/1:vc").kinds, ["passive", "case-form"]);
	assert.deepEqual(readExchange("0:spise/1:pv").kinds, ["past-tense", "passive"]);
	assert.deepEqual(readExchange("0:x/1:mv").kinds, ["imperative", "passive"]);
	// readExchange reads the first Base form only; the "+:" parts are readMoreBaseForms's.
	assert.deepEqual(readExchange("0:læse/1:pd/+:læst:s"), { base: "læse", kinds: ["past-tense", "past-participle"], written: null });
});

test("readMoreBaseForms: every '+:' part, its kinds and its own w:", () => {
	assert.deepEqual(readMoreBaseForms("0:læse/1:pd/+:læst:s"), [{ base: "læst", kinds: ["plural"], written: null }]);
	assert.deepEqual(readMoreBaseForms("0:hus/1:b/+:huse:d"), [{ base: "huse", kinds: ["past-participle"], written: null }]);
	// The empty end left out: no kinds, no w:.
	assert.deepEqual(readMoreBaseForms("0:anfing/+:anfangen"), [{ base: "anfangen", kinds: [], written: null }]);
	assert.deepEqual(readMoreBaseForms("+:hausen::haus"), [{ base: "hausen", kinds: [], written: "haus" }]);
	// German liebe, and lieben with two more (the file keeps the Base forms' capitals small).
	assert.deepEqual(readMoreBaseForms("0:lieb/1:f/w:liebe/+:lieben:nkm:liebe"), [
		{ base: "lieben", kinds: ["present-tense", "subjunctive", "imperative"], written: "liebe" },
	]);
	assert.deepEqual(
		readMoreBaseForms("0:lieb/1:f/+:liebe:s:Lieben/+:lieber:s:Lieben").map((more) => more.base),
		["liebe", "lieber"],
	);
	// A row without "+:", and ECDICT's rows, have none.
	assert.deepEqual(readMoreBaseForms("0:hus/1:sb"), []);
	assert.deepEqual(readMoreBaseForms("0:see/1:p/i:sawing/s:saws/d:sawn/p:sawed/3:saws"), []);
	assert.deepEqual(readMoreBaseForms(""), []);
});

test("the two new kinds have names in both text sets and in both Meaning language records", () => {
	assert.equal(TEXT_SETS.en.formKinds["definite-form"], "definite form");
	assert.equal(TEXT_SETS.en.formKinds.passive, "passive");
	assert.equal(TEXT_SETS.zh.formKinds["definite-form"], "定指形式");
	assert.equal(TEXT_SETS.zh.formKinds.passive, "被动式");
	assert.deepEqual(TEXT_SETS.zh.formKinds, CHINESE_MEANINGS.formKindNames);
	assert.deepEqual(TEXT_SETS.en.formKinds, ENGLISH_MEANINGS.formKindNames);
});

test("Danish: the step 3 check list (spec §6.1)", () => {
	assert.deepEqual(danishLines("huset"), ["huset → hus (definite form · 定指形式)", "huset → huse (past participle · 过去分词)"]);
	assert.deepEqual(danishLines("husene"), ["husene → hus (plural, definite form · 复数, 定指形式)"]);
	assert.deepEqual(danishLines("husets"), ["husets → hus (definite form, case form · 定指形式, 变格形式)"]);
	assert.deepEqual(danishLines("bilen"), ["bilen → bil (definite form · 定指形式)"]);
	assert.deepEqual(danishLines("spises"), ["spises → spise (passive, case form · 被动式, 变格形式)"]);
	assert.deepEqual(danishLines("spistes"), ["spistes → spise (past tense, passive · 过去式, 被动式)"]);
	assert.deepEqual(danishLines("smukke"), ["smukke → smuk (inflected form · 词尾变化)"]);
	assert.deepEqual(danishLines("største"), ["største → stor (inflected form, superlative · 词尾变化, 最高级)"]);
	assert.deepEqual(danishLines("afgørende"), ["afgørende → afgøre"]);
	// A sentence start: Danish has no "w:", so the capital doesn't matter.
	assert.deepEqual(danishLines("Huset"), ["huset → hus (definite form · 定指形式)", "huset → huse (past participle · 过去分词)"]);
});

test("Danish: two Base forms, each its own → line, in the file's order", () => {
	assert.deepEqual(danishLines("læste"), ["læste → læse (past tense, past participle · 过去式, 过去分词)", "læste → læst (plural · 复数)"]);
	assert.deepEqual(danishLines("laver"), ["laver → lave (present tense · 现在时)", "laver → lav (plural · 复数)"]);
	// A Base form not in the Dictionary, the Word itself, or one already shown: no line.
	assert.deepEqual(danishLines("huslig"), ["huslig → hus"]);
});

test("Danish: the article rule is checked for each Base form (ene, ét)", () => {
	assert.deepEqual(danishLines("ene"), []);
	assert.deepEqual(danishLines("ét"), []);
});

test("Danish with the 简体中文 interface, and with English Meanings", () => {
	assert.deepEqual(danishLines("huset", TEXT_SETS.zh)[0], "huset → hus (定指形式)");
	assert.deepEqual(danishLines("spises", TEXT_SETS.zh), ["spises → spise (被动式, 变格形式)"]);
	assert.deepEqual(danishLines("huset", TEXT_SETS.en, ENGLISH_MEANINGS.formKindNames)[0], "huset → hus (definite form)");
});

test("German: every Base form (liebe), each with its own w:", () => {
	const rows: [string, string, string][] = [
		["lieb", "adj. | dear | good", "0:lieben/1:nm"],
		["liebe", "n. die | love", "0:lieb/1:f/w:liebe/+:lieben:nkm:liebe"],
		["lieben", "v. | to love", "0:lieb/1:f/+:liebe:s:Lieben/+:lieber:s:Lieben"],
		["lieber", "adv. | rather", "0:lieb/1:fr"],
		["laufen", "v. | to run", ""],
		["lauf", "n. der | run, race", "0:laufen/1:nm/w:lauf"],
		["laufe", "", "0:laufen/1:nkm/+:lauf:c"],
		["ein", "num. | one\nart. | a, an", ""],
		["einer", "pron. | one | someone, somebody", "0:ein"],
		["eine", "", "0:ein/+:einer"],
		["er", "pron. | he | it", ""],
		["es", "pron. | it\nart. | alternative form of das", ""],
		["ihm", "", "0:er/+:es"],
	];
	const dictionary = new Dictionary(
		["word\tphonetic\ttranslation\ttag\texchange\tbnc\tfrq", ...rows.map(([w, tr, ex]) => `${w}\t\t${tr.replace(/\n/g, "\\n")}\t\t${ex}\t\t`)].join("\n"),
	);
	const look = (word: string) => dictionary.lookup(word);
	const bases = (written: string) => {
		const word = normalize(written);
		const entry = look(word);
		assert.ok(entry);
		return findWordForms(word, entry, look, { written, shape }).map((form) => `${form.base} (${form.kinds.join(", ")})`);
	};
	assert.deepEqual(bases("liebe"), ["lieb (inflected-form)", "lieben (present-tense, subjunctive, imperative)"]);
	assert.deepEqual(bases("Liebe"), []); // the noun: its own meanings only, as in 1.10.0
	assert.deepEqual(bases("lieben"), ["lieb (inflected-form)"]);
	// "Lieben": lieb has no w:, so it's shown for every spelling (as in 1.10.0); then the two nouns.
	assert.deepEqual(bases("Lieben"), ["lieb (inflected-form)", "liebe (plural)", "lieber (plural)"]);
	assert.deepEqual(bases("laufe"), ["laufen (present-tense, subjunctive, imperative)", "lauf (case-form)"]);
	// An article form: no "→" line at all, not even to its pronoun (as in 1.10.0).
	assert.deepEqual(bases("eine"), []);
	// The first Base form isn't an article: it stays; the article one ("+:es") is hidden.
	assert.deepEqual(bases("ihm"), ["er ()"]);
});

test("the meaning sections: each Base form's buttons under its own → line, then the Word's own", () => {
	const sections = (written: string) => {
		const word = normalize(written);
		const entry = danishLookUp(word);
		assert.ok(entry);
		return meaningSections(entry, findWordForms(word, entry, danishLookUp, { written, shape: danishShape }), danishLookUp, danishShape);
	};
	// læste: læse's buttons, then læst's; no own meanings.
	const laeste = sections("læste");
	assert.deepEqual(laeste.map((section) => section.key), ["base:læse", "base:læst"]);
	assert.deepEqual(laeste.map((section) => section.form?.base), ["læse", "læst"]);
	assert.deepEqual(laeste[0]?.meanings.lines[0]?.pieces, ["to read", "to study formally"]);
	assert.equal(laeste[1]?.meanings.lines[0]?.article, "en");
	// huset: hus's buttons, then huse's.
	assert.deepEqual(sections("huset").map((section) => section.key), ["base:hus", "base:huse"]);
	// A normal Word: its own buttons only.
	assert.deepEqual(sections("bil").map((section) => section.key), ["own"]);
});

// Step 1 report §7, question 2: a Word with meanings of its own AND a "→" line. The human tried three
// layouts on real cards and chose D: own meanings first only when every → line is weak (an
// imperative only, or no kind); otherwise layout C, the → lines first. English always C.
test("layout D: own meanings first when every → line is an imperative only or has no kind", () => {
	const keys = (written: string) => {
		const word = normalize(written);
		const entry = danishLookUp(word);
		assert.ok(entry);
		const forms: WordForm[] = findWordForms(word, entry, danishLookUp, { written, shape: danishShape });
		return meaningSections(entry, forms, danishLookUp, danishShape).map((section) => section.key);
	};
	// hus: → huse (imperative only): hus's own "house" first.
	assert.deepEqual(keys("hus"), ["own", "base:huse"]);
	// afgørende: → afgøre (no kind): its own "decisive" first.
	assert.deepEqual(keys("afgørende"), ["own", "base:afgøre"]);
	// lave: → lag (case form), → lav (inflected form): the → lines first (layout C).
	assert.deepEqual(keys("lave"), ["base:lag", "base:lav", "own"]);
	// huse: → hus (plural): the → line first.
	assert.deepEqual(keys("huse"), ["base:hus", "own"]);
	// No own meanings (læste): only the → lines.
	assert.deepEqual(keys("læste"), ["base:læse", "base:læst"]);
});

test("English stays layout C (saw → see, then saw's own), even for a form with no kind", () => {
	const saw = lookUp("saw");
	assert.ok(saw);
	const sections = meaningSections(saw, findWordForms("saw", saw, lookUp), lookUp, ENGLISH.dictionary.meaningShape);
	assert.deepEqual(sections.map((section) => section.key), ["base:see", "own"]);
	// A made-up ECDICT form with no kind and own meanings: still the → line first.
	const sections2 = meaningSections(saw, [{ base: "see", kinds: [] }], lookUp, ENGLISH.dictionary.meaningShape);
	assert.deepEqual(sections2.map((section) => section.key), ["base:see", "own"]);
});

test("German with layout D: schönen keeps schön first; a present participle with its own meanings doesn't", () => {
	const sections = (written: string) => {
		const word = normalize(written);
		const entry = germanLookUp(word);
		assert.ok(entry);
		return meaningSections(entry, findWordForms(word, entry, germanLookUp, { written, shape }), germanLookUp, shape).map((section) => section.key);
	};
	assert.deepEqual(sections("schönen"), ["base:schön", "own"]);
	assert.deepEqual(sections("haus"), ["base:hausen", "own"]); // present tense + imperative: not weak
	assert.deepEqual(sections("Haus"), ["own"]);
});

// The real Danish Dictionary isn't in Git either (step 1 makes it); skipped where it isn't there.
const REAL_DANISH_FILE = new URL("../dictionaries/dictionary-da-en.tsv", import.meta.url);
test("the real Danish Dictionary: the step 3 check list", { skip: !existsSync(REAL_DANISH_FILE) }, () => {
	const real = new Dictionary(readFileSync(REAL_DANISH_FILE, "utf8"));
	const realLookUp = (word: string) => real.lookup(word);
	const arrowsOf = (word: string) => {
		const entry = real.lookup(word);
		assert.ok(entry, `${word} is in the Danish Dictionary`);
		return findWordForms(word, entry, realLookUp, { written: word, shape: danishShape }).map((form) => `${form.base} (${form.kinds.join(", ")})`);
	};
	const expected: Record<string, string[]> = {
		huset: ["hus (definite-form)", "huse (past-participle)"],
		husene: ["hus (plural, definite-form)"],
		husets: ["hus (definite-form, case-form)"],
		bilen: ["bil (definite-form)"],
		børn: ["barn (plural)"],
		gik: ["gå (past-tense)"],
		spises: ["spise (passive, case-form)"],
		smukke: ["smuk (inflected-form)"],
		største: ["stor (inflected-form, superlative)"],
		læste: ["læse (past-tense, past-participle)", "læst (plural)"],
		laver: ["lave (present-tense)", "lav (plural)"],
		taget: ["tag (definite-form)", "tage (past-participle)"],
		hus: ["huse (imperative)"],
		ene: [],
		ét: [],
		bil: [],
	};
	for (const [word, lines] of Object.entries(expected)) assert.deepEqual(arrowsOf(word), lines, word);
});
