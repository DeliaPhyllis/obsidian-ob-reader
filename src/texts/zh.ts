// The 简体中文 text set (简体中文文本集, stage 3.5 spec §2.4, §3). It's declared ": Texts", so
// TypeScript refuses to build if a text is missing or extra, or a small function has other inputs.
// Translated in stage 3.5 step 4 with the words in spec §3.2 (Reader = 学习视图, Known = 已掌握 …),
// reviewed by the human. Full-width punctuation （，。：“”） inside Chinese sentences, half-width
// around numbers and file names, a space between Chinese and English or numbers. Keys keep their
// English names (Enter). tests/texts.test.ts lists the few texts allowed to stay as in English.
import type { Texts } from "./en.ts";
import type { Status } from "../words/statuses";
import type { ReadProblem } from "../words/vocabulary";
import type { NewShare } from "../views/count-bar";
import type { ExamTag } from "../words/dictionary";
import type { FormKind } from "../words/word-forms";
import type { LogProblem } from "../records/reading-log";
import type { ChangesProblem } from "../records/word-changes";
import type { AskAiButton, AskProblem } from "../tools/ask-ai";
import type { AnswerShape, BoxOrder, EngineId } from "../comics/engines";
import type { ReadWhen } from "../comics/read-when";
import type { ComicProblem } from "../comics/page-reading";
import type { BookProblem } from "../books/foliate";
import type { ShownPages } from "../books/comic-pages";
import type { DayAgo } from "../shelf/shelf-numbers";
import type { ReadingState } from "../shelf/shelf";
import type { FilterId, Place, SortKey } from "../shelf/shelf-list";
import type { TagProblem } from "../shelf/tags";
import type { TimeParts } from "../stats/stats-numbers";
import type { PeriodUnit } from "../stats/stats-periods";
import type { BarShow, BarStep } from "../stats/stats-chart";

// Month names, for the Shelf's days ("12月4日"). Each text set has its own (spec §2.2).
const MONTHS = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"];

// A list in words: ["EPUB", "CBZ", ".txt"] and "and" → "EPUB、CBZ 和 .txt" ("or" → "或"). The names
// come from books/book-types.ts.
function inWords(names: readonly string[], last: "and" | "or"): string {
	if (names.length <= 1) return names.join("");
	return `${names.slice(0, -1).join("、")} ${last === "and" ? "和" : "或"} ${names[names.length - 1]}`;
}

export const ZH: Texts = {
	loadedLog: "Ob Reader 已加载",

	// Stage 3.5 (spec §2.1): Settings → General → Interface language. The setting's own name is in
	// both languages in every set, so someone who picked the wrong one can still find it. The two
	// language names ("English", "简体中文") are in src/texts.ts: they're the same in every set.
	settingsGeneral: "常规",
	settingsInterfaceLanguage: "Interface language · 界面语言",
	interfaceFollowObsidian: "跟随 Obsidian",
	interfaceRestart: "重启 Obsidian 后显示新的语言。",
	interfaceRestartOther: "也可以在 设置 → 第三方插件 里把 Ob Reader 关掉再打开。",

	// Step 2: opening a Text
	openInReader: "在学习视图中打开",
	backToNote: "回到笔记",
	readerTabNoFile: "Ob Reader",
	emptyText: "这个文本里没有可读的内容。",
	// Since stage 2a: for every file type Ob Reader opens (.txt, .epub …).
	fileTypeTaken: (extensions: readonly string[]) =>
		`Ob Reader 无法打开 ${extensions.map((extension) => "." + extension).join(" 和 ")} 文件，因为另一个插件已经在打开它们。`,

	// Step 4: Pages and Settings
	pageOf: (page: number, pageCount: number) => `第 ${page} 页，共 ${pageCount} 页`,
	previousPage: "上一页",
	nextPage: "下一页",
	// Stage 3 (spec §6.1): on the book's last Page, under the Text.
	endOfBook: "全书完。",
	settingsReader: "学习视图",
	settingsPageSize: "每页长度",
	settingsPageSizeHelp: "一页显示多少文本。每页总在一个段落的结尾处结束。",
	pageSizeShort: "短（约 180 词）",
	pageSizeLong: "长（约 320 词）",
	pageSizeNone: "不分页",

	// Step 5: the Word card (spec §5)
	wordCardTab: "词卡",
	wordCardEmpty: "点击文本中的任意一个词来查询。",
	// The six Status buttons. "satisfies" makes TypeScript check that every Status has a name.
	statusNames: {
		new: "新词",
		"learning-1": "学习中 1",
		"learning-2": "学习中 2",
		"learning-3": "学习中 3",
		known: "已掌握",
		ignored: "忽略",
	} satisfies Record<Status, string>,

	// Step 7: the Count bar (spec §4)
	countPart: (statusName: string, share: string) => `${statusName}：${share}`, // "新词：93%"
	countNumber: (count: number) => `(${count})`, // in the legend: "学习中 1 (3)"
	countSummary: (words: number, different: number, knownPercent: number) =>
		`词数 ${words} · 不同的词 ${different} · 已掌握 ${knownPercent}%`, // name first, like the legend
	// "阅读：每 5 个词有 1 个新词（21%）"
	newShare: (share: NewShare) => {
		const percent = share.lessThanOnePercent ? "<1%" : `${share.percent}%`;
		if (share.percent === 0 && !share.lessThanOnePercent) return "阅读：没有新词（0%）";
		if (share.oneInEvery === null) {
			// "每 1 个词有 1 个新词" would be silly.
			return share.percent === 100 ? "阅读：每个词都是新词（100%）" : `阅读：几乎每个词都是新词（${percent}）`;
		}
		return `阅读：每 ${share.oneInEvery} 个词有 1 个新词（${percent}）`;
	},
	// Release 1.9.1 (spec §2.2): the line under it counts New and Learning 1–3 words together.
	// Only shown when the Text has Learning Words, so it is never 0%.
	learningShare: (share: NewShare) => {
		const percent = share.lessThanOnePercent ? "<1%" : `${share.percent}%`;
		if (share.oneInEvery === null) {
			return share.percent === 100 ? "计入“学习中”词汇：每个词都是（100%）" : `计入“学习中”词汇：几乎每个词都是（${percent}）`;
		}
		return `计入“学习中”词汇：每 ${share.oneInEvery} 个词有 1 个（${percent}）`;
	},

	// Step 8: Finish page and the Undo message (spec §3.4, §7)
	// The button. With no New Words left on a Page that isn't the last, it only turns the Page.
	// (On the last Page with no New Words, the button isn't shown: it would do nothing.)
	// Stage 3 (spec §6.2): "then" is where the button goes after marking: the next Page, the next
	// Chapter (or Part) of a book, or nowhere ("end": a note's or the book's last Page).
	finishPage: (newCount: number, then: "page" | "chapter" | "end") => {
		if (then === "end") return `✓ 完成：${newCount} 个新词 → 已掌握`;
		if (newCount === 0) return then === "chapter" ? "✓ 下一章" : "✓ 下一页";
		return `✓ ${newCount} 个新词 → 已掌握，${then === "chapter" ? "下一章" : "下一页"}`;
	},
	// Stage 3 (spec §6.3): the tooltip names the key.
	finishPageHelp: "把本页所有显示为蓝色的词标为“已掌握”（Enter）",
	undo: "撤销",
	// Shown when you hold the mouse over a grey Undo button (the safe rule, spec §7).
	undoBlocked: "无法撤销：后续的一次操作更改了相同的词。",
	finishedMessage: (count: number) => `${count} 个词已标为“已掌握”。`,
	removedMessage: (word: string) => `重新将“${word}”设置为“新词”：已从生词本中删除。`,
	// Renamed in step 13: this time is for every short message now, not only the ones with Undo.
	settingsMessageTime: "消息显示时长",
	settingsMessageTimeHelp:
		"Ob Reader 的消息停留多久。带“撤销”按钮的消息在显示时可以点击按钮撤销操作。警告会一直显示，直到问题解决。",
	seconds: (count: number) => `${count} 秒`,

	// Step 9: the Dictionary (spec §5.1, §12, §13)
	// With the ✨ button shown, the line points to it.
	notInDictionary: (askAiShown: boolean): string =>
		askAiShown ? "本地词典中没有这个词，请使用“✨ 问 AI”按钮。" : "本地词典中没有这个词。",
	// The grey exam labels, by ECDICT's short names. "satisfies" checks that every tag has a label.
	examLabels: {
		zk: "中考",
		gk: "高考",
		cet4: "CET4",
		cet6: "CET6",
		ky: "考研",
		ielts: "IELTS",
		toefl: "TOEFL",
		gre: "GRE",
	} satisfies Record<ExamTag, string>,
	settingsExamLabels: "考试标签",
	settingsExamLabelsHelp: "在词卡上，为这些考试词表里的词显示灰色标签，比如 CET4 或 IELTS。",
	dictionaryMissing: (file: string) =>
		`Ob Reader 无法读取本地词典（插件文件夹里的 ${file}）。你仍然可以点击和保存词汇，但词卡不会显示释义。请在“设置 → Ob Reader → 词典”中下载。`,
	dictionaryReadyLog: (pair: string, words: number, milliseconds: number) =>
		`Ob Reader：词典 ${pair} 已就绪（${words.toLocaleString("zh")} 个词，${milliseconds} ms）`,

	// Step 10: meaning buttons and saving Meanings (spec §5.1, §5.3)
	picked: "✓", // after a picked button's word: "经营 ✓"
	pickHelp: "保存这个释义（再点一次取消保存）",
	moreButtons: (count: number) => `+${count}`, // the rest of a folded line
	moreButtonsHelp: (count: number) => `显示更多 ${count} 个释义`,
	foldLine: "−",
	foldLineHelp: "收起这一行",
	showAll: "显示全部",
	showLess: "收起",
	more: "更多 ▸", // special subjects ([医], [计], [网络] …), folded
	moreOpen: "更多 ▾",
	typedMeaningBox: "输入释义，按 Enter 保存",
	removeMark: "×",
	removeMeaning: "删除这个释义",

	// Step 11: the Word card for Word forms (spec §5.2)
	// The kinds of Word form. "satisfies" checks that every kind has a name. The same names as the
	// Chinese Meaning language record's (language-records.ts), so the "→" line names each kind once:
	// "saw → see (过去式)" (spec §8).
	formKinds: {
		"past-tense": "过去式",
		"past-participle": "过去分词",
		"present-tense": "现在时",
		subjunctive: "虚拟式",
		imperative: "命令式",
		passive: "被动式",
		"ing-form": "现在分词",
		"s-form": "第三人称单数",
		plural: "复数",
		"definite-form": "定指形式",
		"case-form": "变格形式",
		"inflected-form": "词尾变化",
		comparative: "比较级",
		superlative: "最高级",
	} satisfies Record<FormKind, string>,
	// The "→" line: "saw → see (过去式)", half-width brackets as in spec §8's table. "kinds" is
	// already made by formKindsText (words/word-forms.ts). Without kinds: "are → be".
	formLine: (word: string, base: string, kinds: string): string =>
		kinds === "" ? `${word} → ${base}` : `${word} → ${base} (${kinds})`,
	// The grey line when the Base form is saved: "see：学习中 2 · vt. 看见；vi. 看".
	baseSaved: (base: string, statusName: string, meanings: string[]) =>
		meanings.length === 0 ? `${base}：${statusName}` : `${base}：${statusName} · ${meanings.join("；")}`,
	baseSavedHelp: "仅供参考：你为原形保存的内容。按钮保存的是你点击的那个词。",
	ownMeanings: (word: string) => `${word} 本身的释义`,

	// Step 12: Sentences in the Word card (spec §5.4)
	sentencesHeading: "例句",
	addSentence: "+ 添加这个例句",
	addSentenceHelp: (sentence: string) => `保存你正在读的句子：“${sentence}”`,
	sentencesFull: "已保存 5 个例句。请删除一个例句以添加本句。",
	removeSentence: "删除这个例句",
	sentenceFrom: (path: string) => `来自 ${path}`, // the whole path, when you hold the mouse over the Text's name
	sentenceDeletedMessage: (word: string) => `已为“${word}”删除一个例句。`,

	// Stage 5 step 1: 🔊 Read aloud (spec §2), on the Word card and in Settings
	readWordAloud: "朗读单词",
	readSentenceAloud: "朗读例句",
	readAloudStop: "停止",
	readAloudNoVoice: (language: string) =>
		`这台电脑没有${language}语音。请在 Windows 中添加：设置 → 时间和语言 → 语音，然后重启 Obsidian。`,
	readAloudFailed: "该语音无法朗读此内容。请在 设置 → Ob Reader → 朗读 中选择其他语音。",
	settingsReadAloud: "朗读",
	settingsReadAloudHelp: "🔊 使用 Windows 中已安装的语音，不会向互联网发送任何内容。",
	settingsVoices: "语音",
	settingsVoicesHelp: "每种语言一个。",
	settingsNoVoice: "无语音",
	settingsTryVoice: "🔊 试听",
	settingsReadAloudSpeed: "语速",
	settingsReadAloudSpeedHelp: "适用于所有语言。1× 为语音本身的速度。",
	settingsReadOnClick: "点击单词时自动朗读",
	settingsReadOnClickHelp: "适用于学习视图。仍可点击 🔊 再听一遍。",

	// Step 16: ✨ Ask AI (spec §6, §12)
	askAi: "✨ 问 AI",
	askAiHelp: "让 AI 给出一个最符合这个句子的释义",
	askAiAsking: "✨ 正在查询…",
	askAiNeedsSetUp: "需要设置：设置 → Ob Reader",
	// The message when you click the grey ✨ button.
	askAiSetUpHelp:
		"“✨ 问 AI”需要设置：请在 设置 → Ob Reader 里填写 API 地址、你的 API 密钥和模型名称。不想用本功能？在设置的“✨ 问 AI 按钮”中选择“隐藏”。",
	// The AI's answer, as one button: "✨ 经营", or "✨ 经营 ✓" once it's saved.
	askAiAnswer: (meaning: string, picked: boolean) => (picked ? `✨ ${meaning} ✓` : `✨ ${meaning}`),
	askAiAnswerHelp: "AI 根据这个句子给出的释义。点击保存（再点一次取消保存）",
	// Stage 3 (spec §13.4): ↻ next to a kept answer.
	askAiAgain: "↻",
	askAiAgainHelp: "再问一次：向 AI 服务商发一次新的请求。新的回答会替换这一个。",
	// Stage 7 (spec §3.1, §7): the Sentence part under ✨, with 🌐 Translate.
	translateHeading: "句子",
	translateSentenceOpen: "点击展开整个句子",
	translateSentenceFold: "点击折叠句子",
	translate: "🌐 翻译",
	translateHelp: "让 AI 翻译这个句子",
	translating: "🌐 正在翻译…",
	translateAgainHelp: "重新翻译：向 AI 服务商发一次新的请求。新的译文会替换这一条。",
	// Stage 7, step 3 (spec §6): the command, for a hotkey.
	translateCommand: "翻译句子",
	// Why asking didn't work: short, and what to do about it.
	askAiProblem: (problem: AskProblem): string => {
		switch (problem.kind) {
			case "not-set-up":
				return "“问 AI”还没有设置完成：请在 设置 → Ob Reader 里填写 API 地址、API 密钥和模型名称。";
			case "no-connection":
				return `无法连接 ${problem.host}。请检查网络连接和 API 地址。`;
			case "too-slow":
				return "AI 服务商没有在 30 秒内回复。请稍后再试。";
			case "wrong-key":
				return `AI 服务商拒绝了你的 API 密钥（${problem.status}）。请在 设置 → Ob Reader 里检查密钥。`;
			case "no-balance":
				return "与 API 关联的账户余额不足（402）。请到该服务商的网站充值。";
			case "not-found":
				return `API 地址或模型名称有误（404${problem.detail === "" ? "" : `：${problem.detail}`}）。`;
			case "refused":
				return `AI 服务商拒绝了这次请求（${problem.status}${problem.detail === "" ? "" : `：${problem.detail}`}）。请检查模型名称。`;
			case "too-many":
				return "短期内请求过于频繁（429）。请稍后重试。";
			case "server":
				return `AI 服务商的服务器出了问题（${problem.status}）。请稍后再试。`;
			case "strange-reply":
				return "无法阅读 AI 的回复。请重试，或检查模型名称。";
		}
	},
	settingsAskAi: "✨ 问 AI",
	settingsAskAiHelp:
		"“🌐 翻译”会把句子及其所在段落（漫画中为整页的气泡）发给你在这里设置的 AI 服务商；“✨ 问 AI”发送词和它所在的句子，如果提示词中使用了 {context}，还会发送段落。只有在下面打开了发送书名，才会发送书名。其他内容都不会联网。三个框都填好之前，✨ 和 🌐 按钮是灰色的。",
	settingsApiAddress: "API 地址",
	settingsApiAddressHelp: "AI 服务商的 API 地址。大多数服务商接受同一种请求，所以你可以在这里换服务商。",
	settingsApiAddressExample: "https://api.deepseek.com",
	settingsApiKey: "API 密钥",
	settingsApiKeyHelp:
		"点击输入框，输入一个你自己取的名字（比如 deepseek），然后粘贴你的 API 密钥。密钥保存在这台电脑上，不在你的仓库里。",
	settingsModel: "模型名称",
	settingsModelHelp: "请查看该服务商的网页以获取当前模型的名称。",
	settingsModelExample: "deepseek-chat",
	settingsAskAiTest: "测试",
	settingsAskAiTestHelp: "查询 “They run a small shop.” 中的 “run”，并显示回答，以测试模型是否可用。",
	askAiTestButton: "测试",
	askAiTesting: "正在查询…",
	askAiTestAnswer: (word: string, meaning: string) => `✓ 可以用：${word} → ${meaning}`,
	// Stage 3 (spec §13.1, §13.2)
	settingsAskAiButton: "✨ 问 AI 按钮",
	settingsAskAiButtonHelp:
		"“新词自动查询”会在你点击每个新词时发送一次请求。DeepSeek 很便宜；更大的模型可能贵 10–50 倍。",
	askAiButtonNames: {
		hide: "隐藏",
		click: "点击时查询",
		newWords: "新词自动查询",
	} as Record<AskAiButton, string>,
	settingsSendBookName: "问 AI 时发送书名",
	settingsSendBookNameHelp: "对于 EPUB 格式的文件发送其书名；其他文件格式和笔记则发送文件名。",
	settingsMeaningLanguage: "释义语言",
	settingsMeaningLanguageHelp: "“✨ 问 AI”和“🌐 翻译”回答所用的语言，适用于所有书籍。本地词典不受影响：英语 → 中文，德语 → 英语，丹麦语 → 英语。",
	// Stage 7 (spec §5, §7): the two editable prompts
	settingsPrompts: "提示词",
	settingsPromptsHelp: "✨ 和 🌐 向 AI 发送的提示词。通常无需修改。",
	settingsWordPrompt: "释义提示词",
	settingsWordPromptHelp:
		"“✨ 问 AI”发送的提问。可以使用 {word} {sentence} {context} {book} {language} {text language} {text language tips} {name kinds}。{language} 是上面选择的释义语言，{text language} 是书的语言，{text language tips} 是该语言的附加说明（德语和丹麦语：分成两部分的动词、复合词、冠词），{name kinds} 是用释义语言标注专名类别的方式。不发送书名时，含 {book} 的那一行会被省略；该语言没有附加说明时（英语），含 {text language tips} 的那一行会被省略。",
	settingsPromptJsonNote: "要求以 JSON 格式回复的那一行会自动加在末尾。",
	settingsSentencePrompt: "句子翻译提示词",
	settingsSentencePromptHelp:
		"“🌐 翻译”发送的提问。可以使用 {word} {sentence} {context} {book} {language} {text language}。{language} 是上面选择的释义语言，{text language} 是书的语言。不发送书名时，含 {book} 的那一行会被省略。",
	settingsPromptReset: "恢复默认",

	// Step 17: Export for Anki (spec §10, §12)
	settingsVocabulary: "生词本",

	// Stage 3.5 (spec §9): Settings → Dictionary, and its Download button
	settingsDictionary: "词典",
	settingsDictionaryHelp: "仅在点击按钮时，从 GitHub 上 Ob Reader 的发布页下载。",
	dictionaryPairNames: {
		"en-zh": "英语 → 中文（ECDICT）",
		"de-en": "德语 → 英语（Wiktionary）",
		"da-en": "丹麦语 → 英语（Wiktionary）",
	},
	dictionaryWords: (words: number) => `✓ ${words.toLocaleString("zh")} 个词`,
	dictionaryNotDownloaded: "✗ 未下载",
	dictionaryOnDisk: "✓ 已下载",
	dictionaryDownloading: (megabytes: number) => `正在下载（约 ${megabytes} MB）…`,
	dictionaryDownloaded: (words: number) => `✓ 已就绪：${words.toLocaleString("zh")} 个词`,
	dictionaryFailed: (reason: string) => `✗ 下载失败：${reason}`,
	downloadNotFound: "GitHub 上没有该文件（404）。",
	downloadStatus: (status: number) => `GitHub 返回状态码 ${status}。`,
	downloadNoConnection: "无法连接 GitHub，请检查网络连接。",
	downloadNoWords: "文件中没有词条。",
	downloadNotSaved: "无法将文件保存到插件文件夹。",
	dictionaryDownload: "下载",
	dictionaryDownloadAgain: "重新下载",
	dictionaryAddName: "下载词典",
	dictionaryAbout: (megabytes: number) => `约 ${megabytes} MB`,
	settingsAnkiExport: "导出到 Anki",
	settingsAnkiExportHelp:
		"把所选语言中处于“学习中 1、2、3”状态的词写入 “Anki export <Language>.csv”（如 “Anki export English.csv”、“Anki export German.csv”），保存在你的“下载”文件夹（没有“下载”文件夹时写入 _Ob Reader），本功能适用于 Anki 2.1.66 或更新版本（文件 → 导入）。重复导入会更新你已有的卡片。本功能不会更改你在 Ob Reader 中的生词本。",
	ankiExportButton: "导出到 Anki",
	ankiExported: (file: string, count: number, folder: string) =>
		count === 0
			? `没有状态为“学习中”的词可以导出：${folder} 文件夹里的 ${file} 文件中没有卡片。`
			: `已导出 ${count} 个词到 ${folder} 文件夹里的 ${file} 文件。`,
	ankiShowFile: "显示文件",
	ankiShowFileFailed: (fullPath: string) => `Ob Reader 无法打开文件夹。文件地址：${fullPath}`,
	ankiExportCloseExcel: (file: string) => `请在 Excel 中关闭 ${file} 以导出你的词汇。Ob Reader 将自行重试。`,
	ankiExportFailed: (file: string) => `Ob Reader 无法写入 ${file}。点击“导出到 Anki”重试。`,

	// Step 6: the Vocabulary file (spec §9). "file" is its name, from the Language record
	// ("English Vocabulary.csv", stage 3.5).
	vocabularyProblem: (file: string, problem: ReadProblem) => {
		const what =
			problem.kind === "not-utf8"
				? `${file} 不是以 UTF-8 保存的，所以里面的中文无法读取。在 Excel 中使用 文件 → 另存为 → “CSV UTF-8(逗号分隔)”。`
				: problem.kind === "open-quote"
					? `${file} 里有一个没有闭合的引号（"）。`
					: problem.kind === "missing-column"
						? `${file} 没有 “${problem.column}” 列。`
						: problem.kind === "unknown-status"
							? `${file} 的第 ${problem.row} 行有一个 Ob Reader 不认识的状态：“${problem.status}”。`
							: problem.kind === "no-word"
								? `${file} 的第 ${problem.row} 行没有词。`
								: `“${problem.word}” 在 ${file} 里出现了两次（第二次在第 ${problem.row} 行）。`;
		// Rule 6 (step 13): nothing is lost while the file is broken.
		return `${what}Ob Reader 已停止保存，并会保留你的点击，直到你修好文件或使用备份。`;
	},
	vocabularyUnreadable: (file: string) =>
		`Ob Reader 无法读取 ${file}。它已停止保存，并会保留你的点击，直到文件可以读取。`,
	vocabularyNotSaved: (file: string) => `Ob Reader 无法保存 ${file}。你的词汇已暂存，插件将在下次点击时重试保存。`,
	closeExcelToRead: (file: string) =>
		`请在 Excel 中关闭 ${file}：Excel 打开着这个文件时，Ob Reader 无法读取你的词。你的点击会保留。`,

	// Step 13: keep your words safe (spec §9.4, §9.5)
	closeExcel: (file: string) => `请在 Excel 中关闭 ${file} 以保存你的词汇`,
	savedAfterExcel: (file: string) => `${file} 已从 Excel 中关闭：你的词汇已保存。`,
	vocabularyFixed: (file: string) => `${file} 又可以读取了：Ob Reader 已重新开始保存你的词汇。`,
	readAgain: (file: string, count: number) =>
		`${file} 在 Obsidian 之外被改过，Ob Reader 已将其重新读取（${count} 个词有变化）。`,
	handEditWon: (file: string, words: string[]) => {
		const shown = words
			.slice(0, 5)
			.map((word) => `“${word}”`)
			.join("、");
		const more = words.length > 5 ? ` 和另外 ${words.length - 5} 个词` : "";
		const them = words.length === 1 ? "它" : "它们";
		return `你也在 ${file} 里手动修改了 ${shown}${more}。以手动修改为准，你对${them}的点击没有保存。`;
	},
	waitingClicksBack: (count: number) => `Ob Reader 已保存文件无法保存时你点击的 ${count} 个词汇。`,
	// The safety stop (spec §9.4)
	dropTitle: "大量词汇缺失",
	dropText: (file: string, fileWords: number, goodWords: number) =>
		`${file} 现在有 ${fileWords} 个词，但 Ob Reader 上次保存时它有 ${goodWords} 个。文件可能被截短或出错，也可能是你手动删除了很多行。在你做出选择之前，Ob Reader 已停止保存。`,
	dropKeepMine: (words: number) => `保留 Ob Reader 的 ${words} 个词`,
	dropUseFile: (words: number) => `按现在的文件继续（${words} 个词）`,
	dropLater: "暂停保存",
	stoppedSaving: (file: string, place: string) =>
		`Ob Reader 已停止保存 ${file}，因为里面少了很多词。你的点击会保留。使用备份：关闭 Obsidian，从 _Ob Reader/Backups 复制一个文件覆盖 ${place}，然后重新打开 Obsidian。`,
	vocabularyInTwoPlaces: (file: string, oldFolder: string, newFolder: string) =>
		`存在两份 ${file}：一份在 ${oldFolder} 中，一份在 ${newFolder} 中。Ob Reader 使用 ${newFolder} 中的那份，未改动另一份。确认不再需要 ${oldFolder} 中的那份后，可将其删除。`,

	// Step 14: the Reading log (spec §11)
	readingLogCloseExcel: "请在 Excel 中关闭 Reading log.csv 以保存你的阅读时长",
	readingLogSavedAfterExcel: "Reading log.csv 已从 Excel 中关闭：你的阅读时长已保存。",
	readingLogFixed: "Reading log.csv 又可以读取了：Ob Reader 已重新开始记录阅读时长。",
	readingLogNotSaved: "Ob Reader 无法保存 Reading log.csv。你的阅读时长会保留，插件将稍后重试保存。",
	readingLogProblem: (problem: LogProblem) => {
		const file = "Reading log.csv";
		const what =
			problem.kind === "not-utf8"
				? `${file} 不是以 UTF-8 保存的。在 Excel 中使用 文件 → 另存为 → “CSV UTF-8(逗号分隔)”。`
				: problem.kind === "open-quote"
					? `${file} 里有一个没有闭合的引号（"）。`
					: `${file} 没有 “${problem.column}” 列。`;
		return `${what}Ob Reader 已停止写入，并会保留你的阅读时长，直到你修好文件或使用备份。`;
	},

	// Stage 11.5, step 2: Word changes (spec §3)
	wordChangesCloseExcel: "请在 Excel 中关闭 Word changes.csv 以保存你的词汇状态变化",
	wordChangesSavedAfterExcel: "Word changes.csv 已从 Excel 中关闭：你的词汇状态变化已保存。",
	wordChangesFixed: "Word changes.csv 又可以读取了：Ob Reader 已重新开始记录词汇状态变化。",
	wordChangesNotSaved: "Ob Reader 无法保存 Word changes.csv。你的词汇状态变化会保留，插件将稍后重试保存。",
	wordChangesProblem: (problem: ChangesProblem) => {
		const file = "Word changes.csv";
		const what =
			problem.kind === "not-utf8"
				? `${file} 不是以 UTF-8 保存的。在 Excel 中使用 文件 → 另存为 → “CSV UTF-8(逗号分隔)”。`
				: problem.kind === "open-quote"
					? `${file} 里有一个没有闭合的引号（"）。`
					: problem.kind === "not-a-count"
						? `${file} 第 ${problem.line} 行的 Count（“${problem.cell}”）不是整数。`
						: `${file} 没有 “${problem.column}” 列。`;
		return `${what}Ob Reader 已停止写入，并会保留你的词汇状态变化，直到你修好文件或使用备份。`;
	},

	// Stage 2a, step 1: Plain view (spec §2)
	plainTabNoFile: "阅读视图",
	bookOpenFailed: (problem: BookProblem) => {
		const reason =
			problem.kind === "empty"
				? "文件是空的。"
				: problem.kind === "broken"
					? `文件已损坏，或者它其实不是 .${problem.extension} 文件。`
					: problem.kind === "time-limit"
						? `书的一部分在 ${problem.seconds} 秒后仍未加载完成。`
						: problem.kind === "no-pictures"
							? "这本漫画里没有图片。"
							: problem.message;
		return `Ob Reader 无法打开这本书：${reason}`;
	},

	// Stage 2a, step 2: moving through a book (spec §4, §13). ← and → use previousPage / nextPage.
	// The Progress line: "Chapter III. A Caucus-Race · 31%", or "31%" before the first chapter.
	progressLine: (chapter: string | null, percent: number) => (chapter ? `${chapter} · ${percent}%` : `${percent}%`),
	progressBarHelp: "点击或拖动以跳转到书中的其他位置",
	bookMoveFailed: (problem: BookProblem) =>
		problem.kind === "time-limit"
			? `Ob Reader 无法跳转到所指定的位置：书的一部分在 ${problem.seconds} 秒后仍未加载完成。`
			: `Ob Reader 无法跳转到所指定的位置：${problem.kind === "other" ? problem.message : problem.kind}`,
	// Stage 4.8 (spec §2.2): an `#obr=` link whose words aren't there any more.
	exactPlaceNear: "未找到原文的确切位置，已打开到其附近。",
	exactPlaceNotFound: "未找到原文的确切位置。",
	settingsPlainView: "阅读视图",
	settingsBooks: "书籍",
	settingsBooksHelp: "每本书在阅读视图中的样子（EPUB 和 .txt 文件）。和书的标签页里的 Aa 面板功能相同。",
	settingsMove: "翻页方式",
	settingsMoveHelp: "翻页，或在书的每个部分中向下滚动。滚到一个部分的结尾后，再滚一下鼠标滚轮就进入下一部分。",
	moveTurnPages: "翻页",
	moveScroll: "滚动",

	// Stage 2a, step 3: Files.json, the File records and Bookmarks (spec §11.5).
	filesRestored: (backupDay: string, brokenName: string) =>
		`Files.json 已损坏。Ob Reader 已将其重命名为“${brokenName}”，并加载了 ${backupDay} 的备份。该日期之后保存的书签已丢失。`,
	filesRestoredNoBackup: (brokenName: string) =>
		`Files.json 已损坏。Ob Reader 已将其重命名为“${brokenName}”，由于备份缺失，已从空文件记录重新开始。`,
	filesRepaired: (brokenName: string) =>
		`Files.json 已损坏。Ob Reader 已将其重命名为“${brokenName}”，并将文件记录重新写入了 Files.json。`,
	filesNotSaved:
		"Ob Reader 无法保存 Files.json（你的书签）。书签已暂时保留，插件将在稍后重试。请打开控制台（Ctrl+Shift+I）以查询具体原因。",
	filesUnreadable:
		"Ob Reader 无法读取 Files.json（你的书签），现有书籍和文本都将从第一页打开。在能读取之前，插件不会写入暂存的记录。",
	filesSavedAgain: "Files.json 已重新保存。",

	// Stage 2a, step 4: each book's language (spec §9). The language names themselves come from
	// the browser (languages.ts), not from this list.
	languageBoxTitle: "这本书是什么语言？",
	languageLabel: "语言：",
	languageHelp: "输入它在 Obsidian 显示语言中的名称、源语言中的名称，或两字母代码（例如 德语、Deutsch、de）。",
	languageOpenBook: "打开书籍",
	languageCancel: "取消",
	languageSave: "保存",
	languageNotFound: (typed: string) => `⚠ Ob Reader 无法识别语言“${typed}”。`,
	languageFixIt: "修改",
	languageUseAnyway: (typed: string) => `仍然使用“${typed}”`,
	chooseLanguageLine: "请选定语言以打开书籍。",
	chooseLanguageButton: "选择语言",
	changeLanguage: "更改语言…",

	// Stage 2a, step 5: the ☰ and Aa panels (spec §5, §6, §13). The icons' tooltips first.
	contentsPanel: "目录",
	lookPanel: "字号、行距、页面布局和高亮",
	noContents: "这本书没有目录。",
	// Stage 5 step 5a: the arrows on ☰'s lines, and the button above them.
	contentsFold: "折叠",
	contentsUnfold: "展开",
	contentsFoldAll: "全部折叠",
	contentsUnfoldAll: "全部展开",
	// Stage 3.5 (spec §11): the hover text of ✓ on a Chapter in the Reader's ☰.
	contentsDone: "已读完，“新词”为 0",
	lookMove: "翻页方式：",
	lookFontSize: "字号：",
	lookLineSpacing: "行距：",
	lookPages: "页面布局：",
	fontSmaller: "A−",
	fontSmallerHelp: "缩小",
	fontBigger: "A+",
	fontBiggerHelp: "增大",
	spacingLess: "−",
	spacingLessHelp: "缩小",
	spacingMore: "+",
	spacingMoreHelp: "增大",
	pagesOne: "单页",
	pagesTwo: "双页",
	percent: (value: number) => `${value}%`,
	lineSpacing: (value: number) => value.toFixed(1),
	settingsFontSize: "字号",
	settingsFontSizeHelp: "书本身字号的百分比。",
	settingsLineSpacing: "行距",
	settingsLineSpacingHelp: "行与行之间的距离：1.0 间隔最紧密，2.4 间隔最宽松。",
	settingsPages: "页面布局",
	settingsPagesHelp: "标签页宽大于高时，两页并排显示。该选项只在翻页时有效。",
	// Stage 4.9 (spec §10, §11): the switch "Show highlights", in the Aa panel and in Settings.
	lookHighlights: "显示高亮：",
	choiceOn: "开启",
	choiceOff: "关闭",
	settingsHighlights: "显示高亮",
	settingsHighlightsHelp: "在书籍和书架上的 PDF 中，为摘录笔记对应的文字标上颜色。",

	// Stage 2a, step 6: a .txt in Plain view (spec §5, §7.1). Also in the Reader for a .txt.
	txtNotUtf8: "该文件不是以 UTF-8 格式保存的。请使用记事本打开 → 另存为 → 编码：UTF-8。",
	// A part of a .txt with no headings, in ☰ and on the Progress line: "第 1 部分：Alice was beginning…".
	txtPart: (number: number, firstWords: string) => `第 ${number} 部分：${firstWords}`,

	// Stage 3, step 2: a book in the Reader (spec §2, §3, §7).
	openingBook: "正在打开书…",
	// A Part of a long Chapter (spec §3.3): "THE LURE OF THE WYRM（第 2 部分）".
	chapterPart: (chapterName: string, number: number) => `${chapterName}（第 ${number} 部分）`,
	// A Part of a book with no Contents (spec §3.4, §3.5): "第 2 部分".
	bookPart: (number: number) => `第 ${number} 部分`,
	// A Part's line in the Reader's ☰, pushed in under its Chapter (spec §7): "第 2 部分".
	contentsPart: (number: number) => `第 ${number} 部分`,

	// Stage 3, step 5: "Sync reading progress" (spec §10). The icon's tooltip, the command, the box,
	// the message after it.
	syncHelp: "同步阅读进度：阅读视图将从这一章打开",
	syncCommand: "同步阅读进度",
	syncBoxTitle: "同步阅读进度",
	syncTarget: (name: string, percent: number) => `阅读视图将从“${name}”（${percent}%）打开。`,
	syncReplaces: (percent: number) => `它现在的位置（${percent}%）会被替换。`,
	syncNoPlaceYet: "阅读视图还没有书签。",
	syncButton: "同步",
	syncDone: (name: string) => `已同步 · 阅读视图现在会从“${name}”打开。`,
	syncComicHelp: "同步阅读进度：阅读视图将从这一页打开",
	syncComicTarget: (page: number, percent: number) => `阅读视图将从第 ${page} 页（${percent}%）打开。`,
	syncComicDone: (page: number) => `已同步 · 阅读视图现在会从第 ${page} 页打开。`,

	// Stage 2a, step 8: 🎓 and ✕ between Plain view and the Reader (spec §10). 🎓 uses openInReader.
	backToPlainView: "回到阅读视图",
	readerNotSupported: (language: string) => `学习视图暂不支持“${language}”。你可以继续在阅读视图中读这本书。`,
	readerLanguageTip: (language: string) =>
		`提示：如果此书语言（${language}）设置有误，请右键点击此书籍文件，选择“更改语言…”。`,
	ok: "确定",
	// Stage 2b (spec §14): the same boxes for a note.
	noteLanguageBoxTitle: "这篇笔记是什么语言？",
	languageOpenInReader: "在学习视图中打开",
	noteReaderNotSupported: (language: string) => `学习视图暂不支持“${language}”。你的笔记将保持现有视图。`,
	noteReaderLanguageTip: (language: string) =>
		`提示：如果此笔记语言（${language}）设置有误，请右键点击此笔记文件，选择“更改语言…”。`,

	// Stage 2a, step 9: comics in Plain view (spec §8.2, §8.4). ← and → use previousPage / nextPage.
	// The Progress line: "第 7 页，共 30 页", or "第 6–7 页，共 30 页" when two show. The numbers start at 1.
	comicProgress: (shown: ShownPages, total: number) =>
		shown.first === shown.last
			? `第 ${shown.first + 1} 页，共 ${total} 页`
			: `第 ${shown.first + 1}–${shown.last + 1} 页，共 ${total} 页`,
	comicBarHelp: "点击或拖动以跳转到另一页",

	// Stage 2a, step 10: a comic's Aa panel, Settings → Comics and "go to page" (spec §8.3, §8.5, §13).
	// Pages uses lookPages, pagesOne and pagesTwo, like books.
	comicLookPanel: "页面布局、适应方式和翻页方向",
	lookFit: "适应方式：",
	fitPage: "整页",
	fitWidth: "页宽",
	lookThisComic: "这本漫画",
	lookDirection: "翻页方向：",
	directionLtr: "从左到右",
	directionRtl: "从右到左",
	settingsComics: "漫画",
	settingsComicsHelp:
		"每本漫画（.cbz 文件）在阅读视图中的样子。和漫画标签页里的 Aa 面板功能相同。每本漫画的翻页方向在其 Aa 面板里更改。",
	settingsComicPagesHelp: "标签页宽大于高时，两页并排显示。封面总是单独显示。",
	settingsFit: "适应方式",
	settingsFitHelp:
		"“整页”完整显示每一页。“页宽”将每一页放大至与标签页等宽：滚轮先在页面里向下移动，到底部后再滚一下就翻到下一页。",
	// "第 [ 7 ] 页，共 30 页": the words around the box, and the hover hint on "第 7 页，共 30 页".
	goToPageHelp: "点击跳转到某一页",
	pageBoxBefore: "第",
	pageBoxAfter: (total: number) => `页，共 ${total} 页`,
	pageBoxHelp: "输入页码，按 Enter 跳转",

	// Stage 2b, step 1: the upgrade, once (spec §13).
	shelfUpgraded: (count: number) => `${count} 本你开始读的书现在已加入书架。`,

	// Stage 2b, step 2: the Shelf page and its cards (spec §2, §3, §4).
	openShelf: "打开书架", // the ribbon icon's hint and the command
	// Stage 11.5 step 4 (spec §5): the Ob Reader page's four parts, their icons' hover texts, the new command.
	pageParts: { shelf: "书架", stats: "统计", vocabulary: "生词本", import: "导入", settings: "设置" },
	pagePartHints: { shelf: "书架", stats: "统计", vocabulary: "生词本", import: "导入书籍", settings: "设置" },
	openStatistics: "打开统计",
	// Stage 5 step 2: the Vocabulary page.
	openVocabulary: "打开生词本",
	vocabularySearch: "搜索单词或释义…",
	vocabularyStatusBox: (ticked: string) => `状态：${ticked}`,
	vocabularyStatuses: (count: number) => `${count} 个状态`,
	vocabularyNoneTicked: "未选择",
	vocabularyLearning: "学习中",
	vocabularyAllLearning: "全部“学习中”",
	vocabularyAll: "全部",
	vocabularyNumber: (count: number) => count.toLocaleString("zh"),
	vocabularySortKeys: { unchanged: "状态变化", added: "添加日期", "a-z": "单词" },
	showMeanings: "显示释义",
	hideMeanings: "隐藏释义",
	showArticles: "显示冠词",
	hideArticles: "隐藏冠词",
	vocabularyCount: (count: number, changed: number) =>
		`${count.toLocaleString("zh")} 个词` + (changed > 0 ? ` · ${changed.toLocaleString("zh")} 个已更改` : ""),
	vocabularyStatusButtons: { "learning-1": "1", "learning-2": "2", "learning-3": "3", known: "已掌握" },
	vocabularyNoStatus: "请至少选择一个状态",
	vocabularyNoMatch: "没有符合条件的单词",
	vocabularyClearSearch: "清除搜索",
	vocabularyClearSearchAndBook: "清除搜索和书籍",
	vocabularyAllBooks: "全部书籍",
	vocabularyAllChapters: "全部章节",
	vocabularyOtherTexts: "其他文本",
	vocabularyPagesRead: (read: number, pages: number | null) => (pages === null ? `已识别 ${read} 页` : `已识别 ${read} / ${pages} 页`),
	vocabularyOnlySaved: "文件不在仓库中：仅显示从中保存的单词",
	vocabularyEmpty: "生词本中还没有单词",
	vocabularyEmptyTip: "在学习视图中保存的单词会显示在这里。",
	reviewStart: "开始复习",
	reviewNoWords: "列表中“学习中”的词汇还没有释义。请先在词卡上添加释义，再开始复习。",
	reviewEnd: "结束复习",
	reviewShowAnswer: "显示答案",
	reviewNext: "下一题",
	reviewCardMarks: { wrong: "不认识", half: "模糊", right: "认识" },
	reviewFinished: "复习完成",
	reviewScore: (points: number, questions: number) => `得分 ${points} / ${questions}`,
	reviewBack: "返回列表",
	reviewMoveUp: (count: number) => `提升 ${count} 个单词`,
	reviewMovedUp: (count: number) => `${count} 个单词提升了等级。`,
	reviewNoLearning: "列表中没有“学习中”的词汇",
	reviewNoKind: "请先在 设置 → 生词本 中至少选择一种题型",
	reviewKinds: "快速复习：题型",
	reviewKindsHelp: (chosen: number, all: number) => `已选 ${chosen}/${all} 种，每次复习会混合使用。`,
	reviewKindNames: {
		"card-word-meaning": "卡片：单词 → 释义",
		"card-meaning-word": "卡片：释义 → 单词",
		"choice-gap-word": "选择：句子填空",
		"choice-word-meaning": "选择：单词 → 释义",
		"choice-meaning-word": "选择：释义 → 单词",
		"choice-sound-word": "选择：发音 → 单词",
		"choice-sound-meaning": "选择：发音 → 释义",
	},
	reviewNoVoiceFor: (languages: string[]) => `没有 ${languages.join("、")} 语音：该语言不出这两种题。`,
	reviewNoVoiceAtAll: "这台电脑没有你所学语言的语音。添加方法见“朗读”设置。",
	// Stage 11.5 step 5 (spec §7): the Statistics part's number row, all time.
	statsLabels: {
		total: "总时长",
		today: "今天",
		activeDays: "活跃天数",
		streak: "连续天数",
		sessions: "阅读次数",
		read: "已读 / 书架",
	},
	statsHints: {
		total: "该时间段内学习时长、阅读时长和听力时长之和，来自阅读记录",
		today: "今天开始的阅读的时长",
		activeDays: "该时间段内至少有一行阅读记录的天数",
		streak: "连续有阅读或收听的天数，算到今天（今天还没读时算到昨天）",
		sessions: "该时间段内阅读记录的行数，以及每次的平均时长",
		read: "书架上在该时间段内至少有一行阅读记录的书 / 书架上全部的书（包括不在仓库中的书）",
	},
	// "3 小时 27 分", "3 小时", "12 分钟", "45 秒", "0 分钟".
	statsTime: (time: TimeParts) => {
		if (time.kind === "seconds") return `${time.seconds} 秒`;
		if (time.kind === "minutes") return `${time.minutes} 分钟`;
		return time.minutes === 0 ? `${time.hours} 小时` : `${time.hours} 小时 ${time.minutes} 分`;
	},
	statsDays: (days: number) => `${days} 天`,
	statsEmpty: "从书架上读一本书后，你的阅读时长会显示在这里。",
	// Stage 11.5 step 8 (spec §9.1, §9.2): 时间段按钮、洞察、时间账本、按语言、对比。
	// 时间段选择：下拉框，然后是 ‹ [开始日期] [结束日期] ›。
	statsUnits: { week: "周", month: "月", year: "年", all: "全部时间", custom: "自定义" },
	statsFromHint: "开始日期（选择任意一天即跳转到它所在的时间段）",
	statsToHint: "结束日期",
	statsJumpDateHint: "点击跳转到指定日期",
	// "2026年12月22日"、"2026年12月14日–20日"、"2025年12月29日–2026年1月4日"、"2026年12月"、"2026年"、"全部时间"。
	statsPeriodName: (unit: PeriodUnit, from: string | null, to: string) => {
		if (unit === "all" || from === null) return "全部时间";
		const [y1, m1, d1] = from.split("-").map(Number);
		const [y2, m2, d2] = to.split("-").map(Number);
		if (from === to) return `${y1}年${m1}月${d1}日`;
		if (unit === "month") return `${y1}年${m1}月`;
		if (unit === "year") return `${y1}年`;
		if (y1 !== y2) return `${y1}年${m1}月${d1}日–${y2}年${m2}月${d2}日`;
		if (m1 !== m2) return `${y1}年${m1}月${d1}日–${m2}月${d2}日`;
		return `${y1}年${m1}月${d1}日–${d2}日`;
	},
	statsEarlier: "更早",
	statsLater: "更晚",
	statsInsights: { bestDay: "最佳单日", peakHours: "高峰时段", idleBooks: "闲置书籍" },
	statsInsightHints: {
		bestDay: "该时间段内时长最多的一天",
		peakHours: "该时间段内，开始阅读的时长最多的整点时段",
		idleBooks: "状态为“在读”、14 天或更久没有打开的书",
	},
	// Release 1.14.1.
	statsBestStreak: (days: number) => `· 最长 ${days} 天`,
	statsLongestStreak: (days: number, from: string, to: string) =>
		days === 1 ? `最长：1 天，${from}` : `最长：${days} 天，${from} – ${to}`,
	statsSessionsAverage: (time: string) => `（平均 ${time}）`,
	statsIdlePill: (books: number) => `${books} 闲置`,
	statsIdleDays: (days: number | null) => (days === null ? "从未" : `${days} 天`),
	statsIdleNoRow: "无阅读记录",
	statsIdleSortKeys: { idle: "闲置天数", title: "书名" },
	statsKinds: { learning: "学习时长", reading: "阅读时长", listening: "听力时长", total: "合计" },
	statsKindHints: {
		learning: "学习时长：在学习视图中",
		reading: "阅读时长：在阅读视图中",
		listening: "听力时长：播放书的音频",
		total: "学习时长、阅读时长和听力时长之和",
	},
	statsByLanguage: "按语言",
	statsNoLanguage: "无语言",
	statsWordsHint: "统计的词数。≈ 为估算值：没有页面文字的扫描版 PDF 页、尚未被识别引擎识别的漫画页",
	statsWords: (counted: string | null, estimated: string | null) => {
		if (counted !== null && estimated !== null) return `${counted}（≈ ${estimated}）`;
		if (estimated !== null) return `≈ ${estimated}`;
		return counted ?? "—";
	},
	statsPeriodEmpty: "该时间段内没有阅读记录。",
	statsComparison: "与之前对比",
	statsCompareHint: "截至同一天：上周截至同一个星期几，上月截至同一日期",
	statsBarShows: { time: "时长", words: "阅读词数", pages: "阅读页数" },
	statsBarShowsShort: { time: "时长", words: "词数", pages: "页数" },
	statsBarHeading: (show: BarShow, step: BarStep, week: boolean) => {
		const what = { time: "时长", words: "阅读词数", pages: "阅读页数" }[show];
		return week ? `按星期统计${what}` : `${step === "day" ? "每日" : "每月"}${what}`;
	},
	statsAllLanguages: "全部语言",
	statsSoloKindHint: "点击只显示这一类（再次点击显示全部）",
	statsCounted: "已统计",
	statsEstimated: "≈ 估算",
	statsNothing: "无记录",
	statsLanguageLine: (time: string, words: string | null, pages: number | null) =>
		[time, words === null ? null : `${words} 词`, pages === null ? null : `${pages.toLocaleString("en-US")} 页`].filter((part) => part !== null).join(" · "),
	statsCompareNames: { week: ["本周", "上周"], month: ["本月", "上月"] },
	statsToSameDay: "截至同一天",
	statsVs: (now: string, before: string) => `${now} 对比 ${before}`,
	statsShelfPill: (reading: number, finished: number) => `${reading} 在读 · ${finished} 读完`,
	statsTipLine: (label: string, value: string) => `${label}：${value}`,
	statsShortDay: (day: string) => {
		const [, month, date] = day.split("-").map(Number);
		return `${MONTHS[(month ?? 1) - 1] ?? ""}${date ?? ""}日`;
	},
	statsShortMonth: (day: string, withYear: boolean) => {
		const [year, month] = day.split("-").map(Number);
		const name = MONTHS[(month ?? 1) - 1] ?? "";
		return withYear ? `${String(year ?? "").slice(-2)}年${name}` : name;
	},
	statsMonthShort: (day: string) => {
		const [year, month] = day.split("-").map(Number);
		return `${year ?? ""}年${MONTHS[(month ?? 1) - 1] ?? ""}`;
	},
	statsHeatUnits: { month: "月", year: "年" },
	statsHeatmapHint: "每个方块代表一天，颜色越深数值越大。随所选时间段和指标（时长、词数或页数）同步切换。点击任意一天查看当天读过的书。",
	// The weekdays, Monday first.
	statsWeekdays: ["周一", "周二", "周三", "周四", "周五", "周六", "周日"],
	statsWeekdayNarrow: ["一", "二", "三", "四", "五", "六", "日"],
	statsHeatSummary: (show: BarShow, value: string, activeDays: number) =>
		show === "time" ? `${activeDays} 个活跃天` : show === "words" ? `${value} 词` : `${value} 页`,
	statsOutlineNote: (kind: "week" | "custom") => (kind === "week" ? "已标出所选周" : "已标出所选范围"),
	statsClickDayHint: "点击任意一天查看当天读过的书",
	statsMoreCount: (count: number) => `另 ${count} 本`,
	statsPagesShort: (pages: number) => `${pages.toLocaleString("en-US")} 页`,
	statsWordsShort: (words: string) => `${words} 词`,
	statsMoreLanguages: (count: number) => `另有 ${count} 种语言`,
	statsLanguagesCount: (count: number) => `该时间段共 ${count} 种语言`,
	statsShowAll: "显示全部 ▸",
	statsBooksTitle: "书籍",
	statsBooksRead: (count: number) => `已读 ${count} 本`,
	statsMoreBooks: (count: number) => `另有 ${count} 本书`,
	statsBooksCount: (count: number) => `该时间段共 ${count} 本书`,
	statsWordsTitle: "生词本",
	statsWordsLearning: "学习中",
	statsWordsSaved: "该时间段收录",
	statsWordsBecameKnown: "变为“已掌握”",
	statsWordsMovedUp: (count: number) => `提升等级：${count}`,
	statsWordsReadLine: (words: string) => `该时间段阅读词数：${words}`,
	statsWordsCountedSince: (day: string) => `状态变化自 ${day} 起统计`,
	statsWordsEmpty: "生词本中还没有词。",
	statsLess: "少",
	statsMore: "多",
	statsDayEmpty: "这一天没有可显示的记录。",
	statsCloseDay: "关闭",
	// Stage 11.5 step 6 (spec §8): the Settings part's folded cards' grey summaries.
	summaryInterface: (language: string) => `界面语言：${language}`,
	summaryPageSize: { short: "短页", long: "长页", none: "不分页" },
	summaryMessageTime: (seconds: number) => `消息 ${seconds} 秒`,
	summaryExamLabels: (on: boolean) => (on ? "显示考试标签" : "隐藏考试标签"),
	summaryPlainView: (books: string, comics: string) => `书籍：${books}；漫画：${comics}`,
	summaryHighlightsOff: "高亮已关闭",
	summaryNotSetUp: "未设置",
	summaryAnkiExport: (language: string) => `Anki 导出：${language}`,
	summaryVoice: (language: string, voice: string | null) => `${language}：${voice ?? "无语音"}`,
	summaryDictionaries: (downloaded: number, total: number) => `已下载 ${downloaded}/${total}`,
	summaryDictionaryDownloading: "正在下载…",
	shelfEmpty: "你的书架是空的",
	shelfEmptyTip: (types: readonly string[]) =>
		`提示：“导入”可以从你的仓库或电脑添加 ${inWords(types, "and")} 格式的书。`,
	importBooks: "导入书籍",
	shelfCount: (count: number) => `${count} 本书`,
	// The type label in a cover's top-left corner.
	bookType: (extension: string) => (extension === "txt" ? "TXT" : extension.toUpperCase()),
	// Reading time (spec §4.1): "< 1 分钟", "45 分钟", "3 小时", "3 小时 20 分钟".
	readingTime: (minutes: number) => {
		const whole = Math.floor(minutes);
		if (whole < 1) return "< 1 分钟";
		const hours = Math.floor(whole / 60);
		const rest = whole % 60;
		if (hours === 0) return `${rest} 分钟`;
		return rest === 0 ? `${hours} 小时` : `${hours} 小时 ${rest} 分钟`;
	},
	// The Last read day (spec §4.1): "今天", "昨天", "3 天前", "12月4日", "2025年12月4日".
	lastRead: (ago: DayAgo) => {
		if (ago.kind === "today") return "今天";
		if (ago.kind === "yesterday") return "昨天";
		if (ago.kind === "days") return `${ago.days} 天前`;
		const day = `${MONTHS[ago.month] ?? ""}${ago.day}日`;
		return ago.year === null ? day : `${ago.year}年${day}`;
	},
	// A day with its year, "2026年12月4日" (the Date added on hover). "day": "2026-12-04".
	fullDay: (day: string) => {
		const [year, month, date] = day.split("-").map(Number);
		return `${year ?? ""}年${MONTHS[(month ?? 1) - 1] ?? ""}${date ?? ""}日`;
	},
	readingStates: {
		"not-started": "未开始",
		reading: "在读",
		finished: "读完",
		abandoned: "弃读",
	} satisfies Record<ReadingState, string>,
	// Hover on a card: "Pride and Prejudice.epub · 添加于 2026年12月4日 · 在读".
	cardHover: (fileName: string, added: string | null, state: string) =>
		[fileName, added === null ? null : `添加于 ${added}`, state].filter((part) => part !== null).join(" · "),
	joined: (parts: string[]) => parts.join(" · "),

	// Stage 2b, step 4: the Shelf's top row, search, filters and sorting (spec §3, §6).
	shelfSearch: "搜索书名或文件夹…",
	filterNames: {
		language: "语言",
		state: "阅读状态",
		place: "位置",
	} satisfies Record<FilterId, string>,
	// Stage 4.6 (spec §7): the Place filter's choices.
	places: { here: "在仓库中", away: "不在仓库中" } satisfies Record<Place, string>,
	filterAll: (filterName: string) => `${filterName}：全部`, // a drop-down's first choice
	languageNotSet: "未设置",
	sortKeys: {
		title: "书名",
		progress: "阅读进度",
		lastRead: "最近阅读",
		added: "添加日期",
	} satisfies Record<SortKey, string>,
	// Stage 3 (spec §11.1): with "Show LWT progress" on, two sorts follow the Reader's numbers.
	sortKeysLwt: { progress: "学习进度", lastRead: "最近学习" } as Partial<Record<SortKey, string>>,
	sortBy: (sortName: string) => `排序：${sortName}`,
	// ⇅'s hint: which way the books go now.
	sortDirection: (key: SortKey, descending: boolean, lwt: boolean): string => {
		if (key === "title") return descending ? "Z → A" : "A → Z";
		if (key === "progress" && lwt) return descending ? "学习进度降序" : "学习进度升序";
		if (key === "progress") return descending ? "阅读进度降序" : "阅读进度升序";
		return descending ? "最新的在前" : "最早的在前";
	},
	// Stage 3 (spec §11.1): the button after Sort, and a card with nothing for the Reader.
	showLwtProgress: "显示学习进度", // the interface says 学习视图 / 学习进度, never "LWT" (spec §3.2)
	showLwtProgressHint: (on: boolean): string =>
		on ? "书籍卡片显示学习视图的数据。点击改为阅读视图。" : "书籍卡片显示阅读视图的数据。点击显示学习视图。",
	// Stage 3.5 (spec §10): the card size buttons on the Shelf's top row, and their hover texts.
	cardSizes: { s: "S", m: "M", l: "L" },
	cardSizeHints: { s: "书籍卡片尺寸：小", m: "书籍卡片尺寸：中", l: "书籍卡片尺寸：大" },
	noData: "没有数据",
	shelfCountOf: (shown: number, all: number) => `${shown} / ${all} 本书`,
	shelfNoMatch: "没有符合条件的书籍",
	// Stage 4.6, step 3: the button after the filters, every filter back to All. Stage 4.8 step 6: and
	// the search box emptied, so it's "Reset".
	resetFilters: "重置",
	clearSearchAndFilters: "清除搜索和筛选",
	// Stage 4.8 step 6: the card's tag chips ("+2": the tags not shown; a click searches for the tag).
	moreTags: (count: number) => `+${count}`,
	tagChipHint: (tag: string) => `搜索 #${tag}`,
	// Stage 4.8 step 6 (the human's change): Groups, like WeChat Read's folders. A Group card, the
	// group opened ("← Writing"), its menu, and the Move to group box.
	backToShelf: "返回书架",
	renameGroup: "重命名分组…",
	ungroup: "解散分组",
	ungrouped: (name: string) => `已解散分组“${name}”。其中的书籍仍在书架上。`,
	renameGroupTitle: "重命名分组",
	moveToGroup: "移动到分组…",
	groupPlaceholder: "输入新分组名称，或选择已有分组…",
	newGroup: (name: string) => `新建分组“${name}”`,
	leaveGroup: "移出分组",

	// Stage 2b, step 5: the Import box and copying books in (spec §7). Its title is importBooks.
	importSearch: "搜索文件名或文件夹…",
	importNoFiles: (types: readonly string[]) => `这个仓库里还没有 ${inWords(types, "or")} 文件。`,
	importNoMatch: "没有符合的书籍文件",
	onTheShelf: "已在书架上",
	tickAll: "勾选全部",
	untickAll: "取消全选",
	tickAllShown: "勾选全部",
	untickAllShown: "取消全选",
	fromYourComputer: "从电脑导入…",
	importCount: (count: number) => `导入 ${count} 本书`,
	booksAdded: (count: number) => `已把 ${count} 本书添加到书架`,
	booksCopied: (count: number) => `已把 ${count} 本书复制到书架`,
	alreadyOnShelf: (fileName: string) => `已在书架上：${fileName}`,
	notABookFile: (types: readonly string[], fileName: string) => `只能添加 ${inWords(types, "and")} 文件：${fileName}`,
	copyingBigFile: (fileName: string, size: string) => `正在复制一个大文件（${size}），可能需要一点时间：${fileName}`,
	couldntCopy: (fileName: string, reason: string) => `Ob Reader 无法复制 ${fileName}：${reason}`,
	copiedLog: (fileName: string, size: string, seconds: number) =>
		`Ob Reader：已复制 ${fileName}（${size}），用时 ${seconds.toFixed(1)} 秒`,
	// The line in the first-open language box of a book not on the Shelf (spec §7.6).
	addToShelfLine: "添加到书架",

	// Stage 2b, step 6: the card's menu (spec §8) and removing a book (spec §9).
	openInNewTab: "在新标签页中打开",
	openInTheReader: "在学习视图中打开", // the card's menu (stage 3: EPUB and .txt, not comics)
	openInPlainView: "在阅读视图中打开", // the card's menu, next to it (stage 3, spec §11.2: ✓ on the view used last)
	readingStateLabel: "阅读状态", // the menu's grey label
	removeFromShelf: "从书架移除", // the menu's red line
	removeBoxTitle: "从书架移除",
	removeQuestion: (title: string) => `要把“${title}”从书架移除吗？`,
	removeKept: "你的书签和阅读时长会保留。",
	// Only for a Finished or Abandoned book: "它的“读完”标记（2026年12月20日）也会被移除。"
	removeStateMark: (state: string, day: string) => `该书的“${state}”标记（${day}）也会被移除。`,
	// Only for a book copied into _Ob Reader/Books/.
	removeTrash: (fileName: string) => `同时把 ${fileName} 移到回收站`,
	removeButton: "移除",
	removed: (title: string) => `已把“${title}”从书架移除`,
	// Stage 4.6 (spec §8): the Remove box of a grey card, in place of the "kept" line (no trash line).
	removeAwayKept: "该文件不在仓库中：其书签将保留 30 天，其阅读时长会保留。",
	couldntTrash: (fileName: string, reason: string) => `Ob Reader 无法把 ${fileName} 移到回收站：${reason}`,

	// Stage 4.6 (spec §3): books Not in this vault (a grey card, its box).
	notInThisVault: "不在仓库中", // the grey card's dark strip
	awayGone: "不在仓库中。", // the box's first line; the box's title is the card's title
	awayWas: (path: string) => `原位置：${path}`,
	awayHint: "把文件放回仓库中的任意位置，或者导入它，此卡片会自动恢复。",

	// Stage 4.6, step 2 (spec §4, §5): coming back by itself, and "Find the file…".
	backOnShelf: (title: string) => `《${title}》已回到书架`,
	findTheFile: "找到文件…", // the grey card's menu and its box
	findTheFileTitle: (title: string) => `找到《${title}》的文件`,
	findTheFileNone: (type: string) => `仓库中没有可选的 ${type} 文件。`,
	findSizeQuestion: "此文件的大小与之前不同。仍然使用？",
	useIt: "使用",
	findCancel: "取消",

	// Stage 4.6, step 3 (spec §6): the Where-is-it note of a book Not in this vault.
	whereIsIt: "在哪里？…", // the grey card's menu and its box
	whereIsItQuestion: "此文件存放在哪里？",
	whereIsItExample: "例如：SSD，Comics 2026",
	whereIsItCancel: "取消",
	whereIsItSave: "保存",
	awayNote: (note: string) => `位置备注：${note}`, // in the box, and on hover over the grey card

	// Stage 2b, step 7: Reading states (spec §10.3). At the very end of a Shelf book in Plain view.
	markAsFinished: "✓ 标为读完",
	// After the Progress line's words: "Chapter XII · 100% · ✓ 2026年12月4日读完". "day": fullDay.
	finishedOn: (day: string) => `✓ ${day}读完`,

	// Stage 4, step 2: Comics in the Reader (spec §4, §5). Settings, the Test button and the test command.
	settingsComicReader: "学习视图中的漫画",
	settingsComicReaderHelp: (engine: EngineId): string[] => [
		"Ob Reader 用 AI 模型识别漫画页上的文字（对话气泡、思考气泡和旁白框），让你在学习视图中阅读。",
		"此设置也适用于识别不含 OCR 的扫描版 PDF。", // stage 4.7 (spec §7.2)
		...{
			gemini: [
				"使用 Gemini 时，只有页面的图片会发送给 Google，不发送其他内容。每页约 0.2 美分；一本 25 页的漫画约 0.05 美元。使用 Google 付费层级时，你的页面不会被用于改进 Google 的产品。",
				"Google 要求 Gemini API 密钥绑定一个服务账号：在 Google Cloud 中依次点击 凭据 → 创建凭据 → API 密钥 → Gemini API。",
			],
			ollama: [
				"使用 Ollama 时，由这台电脑上的一个小型 AI 模型识别页面：任何内容都不会离开你的电脑，也不产生费用。每页约需 13 秒（第一页更久，因为要先加载模型），识别期间显卡处于繁忙状态。",
				"需要安装 Ollama（ollama.com）和模型（在终端中运行：ollama pull qwen3-vl:4b-instruct，约 3.3 GB），并需要一块约 6 GB 显存的显卡。也可以使用 qwen3.5:4b；不要使用 qwen3-vl:4b（它每页都要思考好几分钟）。",
				"在 Ollama 的设置中，把 Context length（上下文长度）设为 8k 或更大：默认的 4k 放不下一页。",
			],
			// Stage 4.1 (spec §5): the human's words about other services.
			other: [
				"使用其他 OpenAI 兼容服务时，只有页面的图片会发送到你填写的地址，不发送其他内容。费用按该服务自己的价格计算，请查看其价目表。该服务和模型必须能识别图片；可以用“测试”按钮确认。",
				"Ob Reader 针对 Gemini 3.5 Flash-Lite 做过调校和测试。其他服务和模型也许可以使用，但识别结果未经检查：请先识别几页，并与图片对照。有些模型会把单词改成另一个真实存在的单词（在一次测试中，DeepSeek 把 SONS 识别成了 SONGS）。",
			],
		}[engine],
		"每页只识别一次，保存在 _Ob Reader/Comic text/ 中，每本漫画一个文件。要删除某本漫画已保存的文字，删除那里的对应文件即可；要重新识别某一页，在学习视图中点击该页文字下方的“重新识别这一页”。要提前识别所有页面（比如在断网之前），在学习视图中打开这本漫画，在尚未识别的页面上点击“识别所有页面”，或者运行命令“识别这本漫画的所有页面”。",
	],
	settingsComicEngine: "识别引擎",
	settingsComicEngineHelp: "由谁来识别页面。选择后会自动填入对应的地址和模型（选择其他服务时需要自己填写，并重新选择密钥）。",
	comicEngineNames: {
		gemini: "Gemini（Google）",
		ollama: "Ollama（本机）",
		other: "其他 OpenAI 兼容服务",
	} as Record<EngineId, string>,
	// Stage 4.1, step 2: the Other engine's two lines (stage 4.1 spec §5).
	settingsComicBoxOrder: "方框顺序",
	settingsComicBoxOrderHelp: "模型写出气泡方框坐标的顺序。如果图片上的气泡轮廓位置不对，请换另一种。",
	comicBoxOrderNames: {
		"y-x": "[ymin, xmin, ymax, xmax]（Gemini 的顺序）",
		"x-y": "[xmin, ymin, xmax, ymax]（Qwen 的顺序）",
	} as Record<BoxOrder, string>,
	settingsComicAnswerShape: "回答格式",
	settingsComicAnswerShapeHelp:
		"JSON schema（JSON 结构定义）适用于大多数服务。如果该服务拒绝请求，请改用 JSON object（JSON 对象）（比如 DeepSeek 不支持 JSON schema）。",
	comicAnswerShapeNames: { schema: "JSON schema（JSON 结构定义）", object: "JSON object（JSON 对象）" } as Record<AnswerShape, string>,
	// Stage 4.1, step 1: When a page is read (stage 4.1 spec §2).
	settingsComicReadWhen: "何时识别页面",
	settingsComicReadWhenHelp:
		"仅在点击时：点击“识别这一页”之前，不会发送任何内容。另外两个选项会提前识别，翻页时文字已经准备好；但即使你中途不再阅读，这些页面也已经发送（使用付费服务时也已计费）。整本漫画：使用 Gemini 时 25 页约 0.05 美元；使用 Ollama 时约需 5–6 分钟，期间显卡处于繁忙状态。",
	comicReadWhenNames: {
		click: "仅在点击时",
		next: "当前页和下一页",
		whole: "打开时识别整本漫画",
	} as Record<ReadWhen, string>,
	settingsComicAddressHelp: "该服务的 OpenAI 兼容地址。",
	settingsComicModelHelp: "识别页面所用的模型。",
	settingsComicKeyHelp:
		"Gemini 需要密钥，Ollama 不需要；其他服务只在其要求时才需要。点击输入框，输入一个你自己取的名字（比如 gemini），然后粘贴你的 API 密钥。密钥保存在这台电脑上，不在你的仓库里。",
	settingsComicTestHelp: "识别一张带两个对话气泡的小图片，让你在阅读前确认可以使用。",
	comicReading: "正在识别文字…",
	comicTestWorks: (texts: string[]) =>
		`✓ 可以用：识别出 ${texts.length} 个气泡${texts.length === 0 ? "" : `：${texts.map((text) => `“${text}”`).join(" · ")}`}`,
	comicProblem: (problem: ComicProblem): string => {
		switch (problem.kind) {
			case "local-not-running":
				return `Ollama 没有运行（${problem.host} 没有回应）。请从开始菜单启动 Ollama（时钟旁会出现羊驼图标），然后重试。`;
			case "context-too-small":
				return "Ollama 的上下文长度太小，放不下一页漫画。请在 Ollama 的设置中把 Context length（上下文长度）设为 8k 或更大，然后重试。";
			case "model-missing":
				return `Ollama 里没有模型“${problem.model}”。请在终端中下载：ollama pull ${problem.model}`;
			case "not-set-up":
				return "“学习视图中的漫画”还没有设置完成：请在 设置 → Ob Reader → 学习视图中的漫画 里选择识别引擎；使用 Gemini 时还要选择 API 密钥，使用其他服务时还要填写地址和模型。";
			case "no-connection":
				return `无法连接 ${problem.host}。请检查网络连接，以及 设置 → 学习视图中的漫画 里的地址。`;
			case "too-slow":
				return "AI 服务没有在 60 秒内回复。请稍后再试。";
			case "wrong-key":
				return `AI 服务拒绝了你的 API 密钥（${problem.status}）。请在 设置 → 学习视图中的漫画 里检查密钥。`;
			case "no-balance":
				return "与 API 关联的账户余额不足（402）。";
			case "not-found":
				return `地址或模型名称有误（404${problem.detail === "" ? "" : `：${problem.detail}`}）。`;
			case "refused":
				return `AI 服务拒绝了这次请求（${problem.status}${problem.detail === "" ? "" : `：${problem.detail}`}）。请检查模型名称。`;
			case "too-many":
				return "短期内请求过于频繁（429）。请稍后重试。";
			case "server":
				return `AI 服务的服务器出了问题（${problem.status}）。请稍后再试。`;
			case "strange-reply":
				return "无法读取 AI 的回复。请重试，或检查模型名称。";
		}
	},
	// Stage 4, step 3: a comic page in the Reader (spec §2, §5.3, §8).
	comicPageName: (page: number) => `第 ${page} 页`,
	endOfComic: "漫画完。",
	comicNoText: "这一页没有文字。",
	comicReaderTip: "提示：在 设置 → Ob Reader → 学习视图中的漫画 里完成设置后，即可识别这一页的文字。",
	comicTryAgain: "重试",
	// Stage 4.1 (spec §3): a page not read yet, with "Only when I click".
	comicNotRead: "这一页尚未识别。",
	comicReadThisPage: "识别这一页",
	comicReadAllButton: "识别所有页面",
	comicPictureHelp: "点击放大或还原",
	comicDragHelp: "拖动以调整宽度",
	comicPageNotSaved: "页面已识别，但 Ob Reader 无法写入 _Ob Reader/Comic text/ 中的文件。该文件是否在其他程序中打开？",
	comicTextUnreadable: (name: string, aside: string) =>
		`Ob Reader 无法读取 _Ob Reader/Comic text/${name}。已把它改名为“${aside}”，并新建了一个文件：页面会重新识别。`,
	// Stage 4, step 6: fixing a Bubble (spec §10).
	comicEditHelp: "修改这个气泡",
	comicEditPlaceholder: "按 Enter 或点击输入框外保存，Esc 取消。清空即删除这个气泡。",
	comicMoveUp: "上移（Shift：移到最前）",
	comicMoveDown: "下移（Shift：移到最后）",
	comicAddAbove: "在上方添加气泡",
	comicAddBelow: "在下方添加气泡",
	comicAddBubble: "+ 添加气泡",
	comicReadAgain: "重新识别这一页",
	comicReadAgainButton: "重新识别",
	comicReadAgainWarning: (count: number) => `这一页上你修改过的 ${count} 个气泡将被替换。`,
	comicReadAgainFailed: (problem: string) => `无法重新识别这一页，原来的文字已保留。${problem}`,
	comicFixNotSaved: "Ob Reader 无法把修改写入 _Ob Reader/Comic text/。该文件是否在其他程序中打开？没有做任何更改。",
	// Release 1.8.1 (spec §5): the message after a Bubble change (with Undo), and Undo too late.
	comicBubbleSaved: "气泡已保存",
	comicBubbleUndoNothing: "此页面之后已被更改，没有可撤销的内容。",
	// Stage 4, step 7: "Read all pages of this comic" (spec §5.1).
	comicReadAllCommand: "识别这本漫画的所有页面",
	comicReadAllStarting: "正在打开漫画…",
	comicReadAllProgress: (page: number, pages: number) => `正在识别页面：第 ${page} 页，共 ${pages} 页`,
	comicReadAllStop: "停止",
	comicReadAllStopping: "识别完这一页后停止…",
	comicReadAllDone: (read: number, already: number) =>
		read === 0 ? `所有 ${already} 页都已识别过。` : `已识别 ${read} 页${already === 0 ? "" : `（另有 ${already} 页之前已识别）`}。`,
	comicReadAllStopped: (read: number, already: number) =>
		`已停止。本次识别了 ${read} 页${already === 0 ? "" : `（另有 ${already} 页之前已识别）`}。再次点击“识别所有页面”或运行这个命令即可继续。`,
	comicReadAllFailed: (read: number, problem: string) =>
		`有一页无法识别，已停止。${read === 0 ? "" : `之前识别的 ${read} 页已保存。`}${problem}`,
	comicReadAllBusy: (name: string) => `Ob Reader 正在识别“${name}”的所有页面。请等它完成，或点击“停止”。`,
	comicReadAllNotOpened: "Ob Reader 无法打开这本漫画的文件来识别页面。",
	// Stage 4.5, step 1: the Audio… box (spec §3). "audio" is the card menu's line.
	audio: "音频…",
	audioTitle: (book: string) => `${book} 的音频`,
	audioEmpty: "还没有音频。可以从仓库或电脑添加音频文件。",
	audioMissing: "缺失",
	audioMoveUp: "上移",
	audioMoveDown: "下移",
	audioRemove: "从列表中移除（文件仍保留在仓库中）",
	audioAddFromVault: "从仓库添加…",
	audioCopying: (number: number, total: number, fileName: string) => `正在复制第 ${number} 个，共 ${total} 个：${fileName}…`,
	audioCancel: "取消",
	audioSave: "保存",
	audioSaved: (count: number) => `音频已保存：${count} 个文件`,
	audioCleared: "这本书现在没有音频。",
	audioCopied: (count: number, folder: string) => `已将 ${count} 个音频文件复制到 ${folder}`,
	notASoundFile: (types: readonly string[], fileName: string) => `只能添加音频文件（${types.join("、")}）：${fileName}`,
	// "Add from the vault…": the second box, like the Import box (its search text is importSearch).
	audioAddTitle: "添加音频文件",
	audioNoFiles: (types: readonly string[]) => `这个仓库里还没有音频文件（${types.join("、")}）。`,
	audioNoMatch: "没有匹配的音频文件",
	audioInTheList: "已在列表中",
	audioFolderCount: (count: number) => `${count} 个文件`,
	audioAddCount: (count: number) => `添加 ${count} 个文件`,
	// Stage 4.5, step 2: 🎧 in the tab header and the Player bar (spec §4).
	audioAddButton: "为本书添加音频…",
	playerHide: "隐藏播放控制栏（声音继续）",
	playerShow: "显示播放控制栏",
	playerBack: "后退 5 秒",
	playerBackLabel: "5秒",
	playerPlay: "播放",
	playerPause: "暂停",
	playerSeek: "在本文件中跳转",
	playerSpeed: "播放速度（所有书通用）",
	playerNoFiles: "找不到本书的任何音频文件。",
	playerCantPlay: (fileName: string) => `Ob Reader 无法播放 ${fileName}。`,
	// Stage 4.5, step 3: the Playlist (spec §6) and the three commands (spec §7).
	playerPlaylist: "播放列表",
	playlistMissing: "（缺失）",
	playlistChange: "✎ 更改音频…",
	audioCommandPlayPause: "播放或暂停本书音频",
	audioCommandBack: "音频：后退 5 秒",
	audioCommandForward: "音频：前进 5 秒",
	audioCommandNoBook: "没有正在播放的有声书，前台也没有打开有音频的书。",
	// Stage 4.7, step 4: Page text for scanned PDF pages (spec §7).
	pageTextTitle: "页面文字",
	pageTextTab: (book: string) => `页面文字：${book}`,
	pageTextCommand: "识别此 PDF 页面",
	pageTextPageName: (page: number) => `第 ${page} 页`,
	pageTextPrevious: "上一页",
	pageTextNext: "下一页",
	pageTextReading: (page: number) => `正在识别第 ${page} 页…`,
	pageTextNotRead: (page: number) => `第 ${page} 页还没有文字。`,
	pageTextReadThisPage: "识别此页",
	pageTextReadAgain: "再次识别此页",
	pageTextTryAgain: "重试",
	pageTextCopy: "复制",
	pageTextCopied: "已复制本页文字。",
	pageTextEmpty: (page: number) => `第 ${page} 页没有找到文字。`,
	pageTextHasText: "此页的 PDF 中已含文字。如需在这里选中或复制文字，请点击“仍用 AI 识别”。",
	pageTextReadAnyway: "仍用 AI 识别",
	pageTextReadBy: (model: string, at: string) => `由 ${model} 识别，${at}`,
	pageTextReadNotice: (book: string, page: number) => `页面文字：已识别《${book}》第 ${page} 页。`,
	pageTextNotDrawn: "Ob Reader 无法把此页绘制成图片：PDF 可能已损坏，或此页绘制超过了 10 秒。",
	pageTextNotSaved: "页面已识别，但 Ob Reader 无法写入 _Ob Reader/Page text/ 中的文件。该文件是否在其他程序中打开？",
	pageTextNoFile: "这个 PDF 已不在仓库中。",
	pageTextUnreadable: (name: string, aside: string) =>
		`Ob Reader 无法读取 _Ob Reader/Page text/${name}。已把它改名为“${aside}”，并新建了一个文件：页面会重新识别。`,
	// Stage 4.8 step 2 (spec §3.1, §4, §5): Excerpt notes and Book notes.
	newExcerptNoteCommand: "从所选文字新建摘录笔记",
	selectWordsFirst: "请先选择文字。",
	excerptButton: "新建摘录笔记",
	newBookNote: "新建读书笔记…",
	// A note's name when the book's Shown name has no letters a file name can have.
	noteNameNoBook: "书籍",
	noteBoxPlaceholder: "输入你的想法…",
	noteBoxSend: "创建笔记（Ctrl+Enter）",
	noteBoxOpenFull: "创建笔记并在右侧分屏中打开",
	noteBoxClose: "关闭（Esc）",
	// Stage 4.9 (spec §7): the hovers of the four color dots.
	highlightColorNames: { yellow: "黄色", red: "红色", blue: "蓝色", purple: "紫色" },
	// Stage 4.9 (spec §8): the small box of a Painted highlight.
	highlightNoThought: "尚未填写想法。",
	highlightOpenNote: "打开笔记",
	highlightDeleteNote: "删除笔记",
	highlightDeleteQuestion: "删除这条笔记？",
	highlightDelete: "删除",
	highlightCancel: "取消",
	highlightColorFailed: (note: string, problem: string) => `Ob Reader 无法更改“${note}”的颜色：${problem}`,
	noteDiscardQuestion: "放弃这条笔记？",
	noteDiscard: "放弃",
	noteKeepWriting: "继续编辑",
	excerptNoteMade: (name: string) => `已创建摘录笔记：${name}`,
	bookNoteMade: (name: string) => `已创建读书笔记：${name}`,
	noteQuoteCut: "摘录内容过长，只保留了前 2,000 个字符。",
	noteMakeFailed: (problem: string) => `Ob Reader 无法创建笔记：${problem}`,
	// Stage 4.8 step 4 (spec §6): page bookmarks, 🔖.
	pageBookmarkAdd: "添加页面书签",
	pageBookmarkRemove: "移除本页的书签",
	pageBookmarkCommand: "添加或移除页面书签",
	showPageBookmarksCommand: "显示页面书签",
	contentsAndBookmarksPanel: "目录和页面书签",
	bookmarksPanel: "页面书签",
	contentsTab: "目录",
	bookmarksTab: "书签",
	noPageBookmarks: "还没有页面书签。点击 🔖 添加。",
	pageBookmarkLabel: (chapter: string | null, words: string) =>
		chapter && words ? `${chapter} · “${words}”` : chapter || (words ? `“${words}”` : "页面书签"),
	pageBookmarkRename: "重命名",
	pageBookmarkRemoveOne: "移除",
	pageBookmarkNoPage: "Ob Reader 暂时无法确定当前显示的页面。",
	// Stage 4.8 step 5 (spec §7, §8): the Book details window, the Shown name and tags.
	bookDetails: "书籍详情…",
	bookDetailsTitle: "书籍详情",
	shownNameLabel: "显示名称",
	bookLanguageLabel: "语言",
	bookLanguageChange: "更改…",
	tagsLabel: "标签",
	groupLabel: "分组", // stage 4.8 step 6
	noGroup: "无",
	tagPlaceholder: "添加标签…",
	tagRemove: "移除此标签",
	tagsOnCard: (shown: number) => `卡片上显示前 ${shown} 个标签。点击标签可将其移到最前。`,
	tagProblem: (problem: TagProblem, typed: string): string => {
		if (problem.kind === "digits") return `“${typed}” 不是有效的标签：标签不能只包含数字。`;
		if (problem.kind === "bad") return `标签只能包含字母、数字、_、- 和 /，不能包含：${problem.letters}`;
		return "";
	},
	readingTimeLabel: "阅读时长",
	readingProgressLabel: "阅读进度",
	learningTimeLabel: "学习时长",
	learningProgressLabel: "学习进度",
	noNumber: "—",
	tagSync: (notes: number) => `将这本书的标签添加到它的 ${notes} 条笔记中（由 Ob Reader 创建的笔记）。不会移除任何标签。`,
	tagSyncNoNotes: "这本书还没有摘录笔记或读书笔记。",
	tagSyncNoTags: "这本书还没有标签。",
	tagSyncDone: (changed: number, notes: number) => (changed === 0 ? `${notes} 条笔记都已包含这本书的标签。` : `已为 ${changed} 条笔记添加标签。`),
	tagSyncFailed: (note: string, problem: string) => `Ob Reader 无法更改“${note}”的标签：${problem}`,
	bookNotesLabel: "笔记",
	bookNotesCount: (notes: number) => `这本书关联了 ${notes} 条笔记`,
	noBookNotes: "还没有笔记链接到这本书。",
};
