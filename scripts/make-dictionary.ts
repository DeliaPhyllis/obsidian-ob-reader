// The Dictionary script (脚本): makes Ob Reader's Dictionary file from ECDICT (spec §13).
//
// You run it by hand, in the plugin folder, with the place of ecdict.csv:
//
//   npm run dictionary -- "<path to ecdict.csv>"
//
// It reads ecdict.csv (66 MB), keeps what the rules in ecdict-trim.ts say, and writes
// dictionary.tsv next to main.js (about 26 MB). Obsidian never runs this file:
// it isn't part of main.js. dictionary.tsv is left out of Git (.gitignore), because
// this script can always make it again.

import { readFileSync, writeFileSync } from "fs";
import { fileURLToPath } from "url";
import { trimEcdict } from "./ecdict-trim.ts";

const source = process.argv[2];
if (!source) {
	console.error('Tell the script where ecdict.csv is:  npm run dictionary -- "C:\\…\\ecdict.csv"');
	process.exit(1);
}

// dictionary.tsv goes into the plugin folder, one folder up from this script.
const target = fileURLToPath(new URL("../dictionary.tsv", import.meta.url));

const started = Date.now();
const { text, report } = trimEcdict(readFileSync(source, "utf8"));
writeFileSync(target, text, "utf8");

const megabytes = (Buffer.byteLength(text, "utf8") / 1024 / 1024).toFixed(1);
console.log(`Read ${report.rowsRead.toLocaleString("en")} rows from ${source}`);
console.log(`Left out: ${report.phrases.toLocaleString("en")} phrases, ${report.noChinese.toLocaleString("en")} without Chinese, ${report.twice} twice`);
console.log(`Wrote ${report.kept.toLocaleString("en")} words (${megabytes} MB) to ${target}`);
console.log(`Took ${((Date.now() - started) / 1000).toFixed(1)} seconds.`);
