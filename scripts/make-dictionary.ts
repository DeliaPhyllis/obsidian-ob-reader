// The Dictionary script (脚本): makes one of Ob Reader's Dictionary files (spec §13; stage 11 spec §3.2).
//
// You run it by hand, in the plugin folder, with the Dictionary pair and the place of the source:
//
//   npm run dictionary -- en-zh "<path to ecdict.csv>"
//   npm run dictionary -- de-en "<path to kaikki.org-dictionary-German.jsonl or .jsonl.gz>"
//   npm run dictionary -- da-en "<path to kaikki.org-dictionary-Danish.jsonl>"
//   npm run dictionary -- "<path to ecdict.csv>"          (no pair = en-zh, as before stage 11)
//
// en-zh: reads ECDICT's ecdict.csv (66 MB), keeps what the rules in ecdict-trim.ts say, and writes
// dictionaries/dictionary-en-zh.tsv (about 26 MB; before 1.4.0 it was dictionary.tsv next to main.js).
// de-en, da-en: reads kaikki.org's Wiktionary file for that language, line by line
// (逐行, a stream), so the 1 GB file never has to fit in memory. A ".gz" file is unpacked while
// it's read. The rules are in wiktionary-trim.ts. It writes dictionaries/dictionary-de-en.tsv
// (or dictionary-da-en.tsv).
// The file name comes from the pair (dictionaryFileName in src/language-records.ts).
//
// Obsidian never runs this file: it isn't part of main.js. The Dictionary files are left out of
// Git (.gitignore), because this script can always make them again. The source files are
// downloaded data: keep them outside the plugin folder and give the script their path.

import { createReadStream, mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname } from "path";
import { createInterface } from "readline";
import type { Readable } from "stream";
import { fileURLToPath } from "url";
import { createGunzip } from "zlib";
import { trimEcdict } from "./ecdict-trim.ts";
import { WIKTIONARY_LANGUAGES, WiktionaryTrim } from "./wiktionary-trim.ts";
import { dictionaryFileName } from "../src/language-records.ts";
import { inDictionaryFolder } from "../src/words/dictionary-download.ts";

const args = process.argv.slice(2);
// A pair is two language codes: "de-en". Without one, the script makes the English Dictionary.
const pair = /^[a-z]{2,3}-[a-z]{2,3}$/.test(args[0] ?? "") ? (args.shift() ?? "en-zh") : "en-zh";
const source = args[0];
const [learn = "", meaning = ""] = pair.split("-");
const wiktionaryLanguage = meaning === "en" ? WIKTIONARY_LANGUAGES[learn] : undefined;

if (pair !== "en-zh" && !wiktionaryLanguage) {
	const pairs = ["en-zh", ...Object.keys(WIKTIONARY_LANGUAGES).map((code) => `${code}-en`)].join(", ");
	console.error(`The script can't make the pair "${pair}". It knows: ${pairs}.`);
	process.exit(1);
}
if (!source) {
	console.error(
		pair === "en-zh"
			? 'Tell the script where ecdict.csv is:  npm run dictionary -- en-zh "C:\\…\\ecdict.csv"'
			: `Tell the script where the kaikki.org file is:  npm run dictionary -- ${pair} "C:\\…\\kaikki.org-dictionary-….jsonl.gz"`,
	);
	process.exit(1);
}

// dictionaries/dictionary-<pair>.tsv in the plugin folder, one folder up from this script.
const target = fileURLToPath(new URL(`../${inDictionaryFolder(dictionaryFileName(pair))}`, import.meta.url));
mkdirSync(dirname(target), { recursive: true });
const started = Date.now();

if (wiktionaryLanguage) {
	const trim = new WiktionaryTrim(wiktionaryLanguage);
	readLines(source, (line) => trim.addLine(line))
		.then(() => {
			const { text, report } = trim.finish();
			writeFileSync(target, text, "utf8");

			const n = (count: number) => count.toLocaleString("en");
			console.log(`Read ${n(report.linesRead)} lines from ${source}`);
			console.log(
				`Left out: ${n(report.phrases)} phrases, ${n(report.wordParts)} word parts and signs, ` +
					`${n(report.otherLanguage)} of another language, ${n(report.broken)} broken lines`,
			);
			console.log(
				`Left out: ${n(report.formsLost)} Word forms whose Base form isn't in the file, ` +
					`${n(report.namesHidden)} name lines (the key is a common word), ${n(report.meaningsCut)} meanings past the first 8`,
			);
			console.log(`Shortened: ${n(report.meaningsShortened)} long meanings`);
			console.log(`Word forms only when written so ("w:", haus → hausen but not Haus): ${n(report.formsBySpelling)}`);
			console.log(
				`Word forms of two or more Base forms (læste → læse, læst): ${n(report.rowsWithMoreBaseForms)}, ` +
					`with ${n(report.moreBaseForms)} Base forms after the first ("+:")`,
			);
			console.log(
				`Wrote ${n(report.rows)} words (${megabytes(text)} MB) to ${target}: ` +
					`${n(report.rowsWithMeanings)} with meanings, ${n(report.formOnlyRows)} Word forms only`,
			);
			tookTime();
		})
		.catch((error: unknown) => {
			console.error(`Couldn't read ${source}:`, error);
			process.exit(1);
		});
} else {
	const { text, report } = trimEcdict(readFileSync(source, "utf8"));
	writeFileSync(target, text, "utf8");
	console.log(`Read ${report.rowsRead.toLocaleString("en")} rows from ${source}`);
	console.log(`Left out: ${report.phrases.toLocaleString("en")} phrases, ${report.noChinese.toLocaleString("en")} without Chinese, ${report.twice} twice`);
	console.log(`Wrote ${report.kept.toLocaleString("en")} words (${megabytes(text)} MB) to ${target}`);
	tookTime();
}

// Read a file line by line (逐行, a stream): only a small piece of it is in memory at a time.
// A ".gz" file is unpacked on the way. Done when the last line has been handed over.
function readLines(path: string, onLine: (line: string) => void): Promise<void> {
	return new Promise((resolve, reject) => {
		const file = createReadStream(path);
		file.on("error", reject);
		let input: Readable = file;
		if (path.toLowerCase().endsWith(".gz")) {
			const unpack = createGunzip();
			unpack.on("error", reject);
			input = file.pipe(unpack);
		}
		const lines = createInterface({ input, crlfDelay: Infinity });
		lines.on("line", onLine);
		lines.on("close", () => resolve());
	});
}

function tookTime(): void {
	console.log(`Took ${((Date.now() - started) / 1000).toFixed(1)} seconds.`);
}

function megabytes(text: string): string {
	return (Buffer.byteLength(text, "utf8") / 1024 / 1024).toFixed(1);
}
