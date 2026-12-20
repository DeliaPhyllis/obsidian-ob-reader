// The Dictionary Download button's rules (stage 3.5, spec §9): where the file comes from, the
// once-rename of the old name, why a download failed, and the line Settings shows.
//
// No Obsidian here, so the tests can check it (tests/dictionary-download.test.ts).
// dictionary-file.ts does the real downloading and writing.

// The Dictionary's name before 1.4.0. At start it's moved once to the new name (spec §9.4).
export const OLD_DICTIONARY_FILE = "dictionary.tsv";
// ECDICT's MIT notice (许可声明): downloaded with the Dictionary, from the same release. (Stage 11
// step 2: each pair's license is in its Dictionary record; this name is kept for the once-move.)
export const LICENSE_FILE = "ECDICT-LICENSE.txt";
// The folder in the plugin folder that holds the Dictionaries and their license (stage 3.5 step 7:
// one folder, ready for a Dictionary per Dictionary pair). Before 1.4.0 they were next to main.js.
export const DICTIONARY_FOLDER = "dictionaries";
// A download is first written under this ending, then swapped in when it's whole (spec §9.3).
export const DOWNLOAD_ENDING = ".download";

// Ob Reader's releases on GitHub (spec §9.2). Each release has the files of its own version.
const RELEASES = "https://github.com/DeliaPhyllis/obsidian-ob-reader/releases/download";

// The address of a file in the release of your version ("matching version", spec §9.2), such as
// .../releases/download/1.4.0/dictionary-en-zh.tsv
export function downloadUrl(version: string, file: string): string {
	return `${RELEASES}/${version}/${file}`;
}

// A file's place in the plugin folder, "dictionaries/dictionary-en-zh.tsv" (always with "/": it's
// only joined into a real path by dictionary-file.ts).
export function inDictionaryFolder(file: string): string {
	return `${DICTIONARY_FOLDER}/${file}`;
}

// The once-move (spec §9.4; the folder since step 7): the old places next to main.js and the new
// place each file moves to, in this order. The new name first (the TestVault had it there before
// step 7), then the name before 1.4.0 (NowWeOn), then the license.
export function oldPlaces(dictionaryFile: string): { from: string; to: string }[] {
	return [
		{ from: dictionaryFile, to: inDictionaryFolder(dictionaryFile) },
		{ from: OLD_DICTIONARY_FILE, to: inDictionaryFolder(dictionaryFile) },
		{ from: LICENSE_FILE, to: inDictionaryFolder(LICENSE_FILE) },
	];
}

// Stage 11 step 2: which old places a pair's Dictionary moves from. Only English → Chinese was ever
// next to main.js (before 1.4.0); every other pair came later, straight into dictionaries/.
export function oldPlacesOf(dictionary: { pair: string; file: string }): { from: string; to: string }[] {
	return dictionary.pair === "en-zh" ? oldPlaces(dictionary.file) : [];
}

// A file moves only when its new place is empty and the old place has it.
// (Both there: the new one is used, and the old one is left alone.)
export function shouldMove(hasNewPlace: boolean, hasOldPlace: boolean): boolean {
	return !hasNewPlace && hasOldPlace;
}

// Why a download failed: GitHub answered with another status than 200 (404 = no such file), no
// answer at all (no internet), a file with no words in it, or the file couldn't be saved.
export type DownloadFailure =
	| { kind: "status"; status: number }
	| { kind: "connection" }
	| { kind: "no-words" }
	| { kind: "not-saved" };

// A downloaded file's check (spec §9.5: "it can be read and has words", no checksum).
// null = it's fine.
export function failureOf(status: number, words: number): DownloadFailure | null {
	if (status !== 200) return { kind: "status", status };
	if (words === 0) return { kind: "no-words" };
	return null;
}

// What Settings → Dictionary shows (spec §9.1).
export type DictionaryState =
	| { kind: "ready"; words: number } // read at start: "✓ 400,000 words"
	| { kind: "missing" } // "✗ Not downloaded"
	// Stage 11 step 4 (spec §3.3): the file is there, but not read yet (German's, before you open a
	// German book): "✓ Downloaded", with no word count. The count shows once it's read.
	| { kind: "on-disk" }
	| { kind: "downloading"; megabytes: number } // "Downloading (about 25 MB)…", the button greyed out
	| { kind: "downloaded"; words: number } // "✓ Ready: 400,000 words"
	| { kind: "failed"; failure: DownloadFailure }; // "✗ Download failed: …"

// The state when Ob Reader has read (or couldn't read) its Dictionary.
export function stateOf(words: number): DictionaryState {
	return words > 0 ? { kind: "ready", words } : { kind: "missing" };
}

// The texts the line is made from (TEXTS gives them, in the interface language).
export interface DictionaryLineTexts {
	dictionaryWords: (words: number) => string;
	dictionaryNotDownloaded: string;
	dictionaryOnDisk: string;
	dictionaryDownloading: (megabytes: number) => string;
	dictionaryDownloaded: (words: number) => string;
	dictionaryFailed: (reason: string) => string;
	downloadNotFound: string;
	downloadStatus: (status: number) => string;
	downloadNoConnection: string;
	downloadNoWords: string;
	downloadNotSaved: string;
	dictionaryDownload: string;
	dictionaryDownloadAgain: string;
}

// The line next to the button.
export function stateLine(state: DictionaryState, texts: DictionaryLineTexts): string {
	switch (state.kind) {
		case "ready":
			return texts.dictionaryWords(state.words);
		case "missing":
			return texts.dictionaryNotDownloaded;
		case "on-disk":
			return texts.dictionaryOnDisk;
		case "downloading":
			return texts.dictionaryDownloading(state.megabytes);
		case "downloaded":
			return texts.dictionaryDownloaded(state.words);
		case "failed":
			return texts.dictionaryFailed(failureText(state.failure, texts));
	}
}

function failureText(failure: DownloadFailure, texts: DictionaryLineTexts): string {
	switch (failure.kind) {
		case "status":
			return failure.status === 404 ? texts.downloadNotFound : texts.downloadStatus(failure.status);
		case "connection":
			return texts.downloadNoConnection;
		case "no-words":
			return texts.downloadNoWords;
		case "not-saved":
			return texts.downloadNotSaved;
	}
}

// The state at start for a pair that isn't read yet (stage 11 step 4): its file is there or not.
export function stateBeforeReading(fileThere: boolean): DictionaryState {
	return fileThere ? { kind: "on-disk" } : { kind: "missing" };
}

// Stage 11.5 step 6 (the human's design): Settings → Dictionary lists only the Dictionaries you have
// (read, or the file on disk), each with its own ⟳ Download again; and the ones being downloaded, so
// a download's line is always there to see. The others are in the drop-down with Download. (After a
// failed "again" your old Dictionary still works, so it stays in the list.)
export function dictionaryPlaces<T>(
	records: readonly T[],
	has: (record: T) => boolean,
	stateOf: (record: T) => DictionaryState,
): { listed: T[]; toDownload: T[] } {
	const listed = records.filter((record) => has(record) || stateOf(record).kind === "downloading");
	return { listed, toDownload: records.filter((record) => !listed.includes(record)) };
}

// A listed Dictionary's line with its file's size, when there's a file and its size is known:
// "✓ Downloaded · 14.3 MB", "✓ 402,880 words · 30.1 MB". ("size" is written by fileSize.)
export function lineWithSize(state: DictionaryState, line: string, size: string | null): string {
	const hasFile = state.kind === "ready" || state.kind === "on-disk" || state.kind === "downloaded";
	return hasFile && size !== null ? `${line} · ${size}` : line;
}
