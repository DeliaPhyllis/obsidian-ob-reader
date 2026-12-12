// Automatic tests for audio-list.ts: a book's Audio list (stage 4.5 spec §3, §9).

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	type AudioGroup,
	addFiles,
	audioGroupFrom,
	isSoundFile,
	knownLength,
	moveDown,
	moveUp,
	removeAt,
	setLength,
	renameAudio,
	renameInGroup,
	sortByName,
	soundFileName,
	withFiles,
} from "../src/audio/audio-list.ts";
import { readFilesJson } from "../src/records/file-records.ts";

const A = "Audio/Wind/01 - The River Bank.mp3";
const B = "Audio/Wind/02 - The Open Road.mp3";
const C = "Audio/Wind/10 - The Return of Ulysses.mp3";

test("the audio group from Files.json: missing or broken → no Audio", () => {
	assert.equal(audioGroupFrom(undefined), null);
	assert.equal(audioGroupFrom("x"), null);
	assert.equal(audioGroupFrom([A]), null);
	assert.equal(audioGroupFrom({}), null);
	assert.equal(audioGroupFrom({ files: "x" }), null);
	assert.equal(audioGroupFrom({ files: [] }), null);
	assert.equal(audioGroupFrom({ files: [3, null, ""] }), null);
});

test("the audio group: bad files and doubles left out, unknown values kept", () => {
	assert.deepEqual(audioGroupFrom({ files: [A, 3, B, A], volume: 0.5 }), { files: [A, B], volume: 0.5 });
});

test("the audio group: the place kept only when it's usable and its file is on the list", () => {
	assert.deepEqual(audioGroupFrom({ files: [A, B], place: { file: B, second: 760.4 } }), {
		files: [A, B],
		place: { file: B, second: 760.4 },
	});
	assert.deepEqual(audioGroupFrom({ files: [A], place: { file: B, second: 1 } }), { files: [A] });
	assert.deepEqual(audioGroupFrom({ files: [A], place: { file: A, second: -1 } }), { files: [A] });
	assert.deepEqual(audioGroupFrom({ files: [A], place: { file: A, second: "12" } }), { files: [A] });
	assert.deepEqual(audioGroupFrom({ files: [A], place: "x" }), { files: [A] });
});

test("the audio group: lengths Ob Reader can't use left out", () => {
	assert.deepEqual(
		audioGroupFrom({ files: [A], lengths: { [A]: { seconds: 1694.2, size: 27105280 }, [B]: { seconds: "x", size: 1 }, [C]: 4 } }),
		{ files: [A], lengths: { [A]: { seconds: 1694.2, size: 27105280 } } },
	);
	assert.deepEqual(audioGroupFrom({ files: [A], lengths: [] }), { files: [A] });
});

test("Files.json: a book's audio group is read, a broken one dropped, the rest of the record kept", () => {
	const text = JSON.stringify({
		files: {
			"Books/Wind.epub": { language: "en", audio: { files: [A, B], place: { file: B, second: 3 } } },
			"Books/Emma.epub": { language: "en", audio: { files: "x" } },
		},
	});
	const read = readFilesJson(text);
	assert.ok("records" in read);
	assert.deepEqual(read.records["Books/Wind.epub"], { language: "en", audio: { files: [A, B], place: { file: B, second: 3 } } });
	assert.deepEqual(read.records["Books/Emma.epub"], { language: "en" });
});

test("sound files: the ten types, any capitals", () => {
	for (const name of ["a.mp3", "a.m4a", "a.m4b", "a.wav", "a.ogg", "a.oga", "a.opus", "a.flac", "a.webm", "a.aac", "A.MP3"]) {
		assert.equal(isSoundFile(name), true, name);
	}
	for (const name of ["a.md", "a.epub", "mp3", ".mp3", "a.mp4"]) assert.equal(isSoundFile(name), false, name);
	assert.equal(soundFileName("01 Chapter.MP3"), "01 Chapter.mp3");
	assert.equal(soundFileName("notes.txt"), null);
});

test("sorting by name: numbers as numbers, capitals don't count, the folder doesn't count", () => {
	assert.deepEqual(sortByName(["x/Track 10.mp3", "x/Track 2.mp3", "x/track 1.mp3"]), ["x/track 1.mp3", "x/Track 2.mp3", "x/Track 10.mp3"]);
	assert.deepEqual(sortByName(["z/02.mp3", "a/03.mp3", "m/01.mp3"]), ["m/01.mp3", "z/02.mp3", "a/03.mp3"]);
	assert.deepEqual(sortByName(["CD 10/01.mp3", "CD 2/01.mp3"]), ["CD 2/01.mp3", "CD 10/01.mp3"]);
});

test("adding: new files at the end, sorted among themselves; no doubles", () => {
	assert.deepEqual(addFiles([], [C, A, B]), [A, B, C]);
	assert.deepEqual(addFiles([B], [C, A]), [B, A, C]);
	assert.deepEqual(addFiles([A, B], [B, A, C, C]), [A, B, C]);
});

test("↑ ↓ ✕: one place up, one place down, off the list; the ends stay", () => {
	assert.deepEqual(moveUp([A, B, C], 2), [A, C, B]);
	assert.deepEqual(moveUp([A, B, C], 0), [A, B, C]);
	assert.deepEqual(moveDown([A, B, C], 0), [B, A, C]);
	assert.deepEqual(moveDown([A, B, C], 2), [A, B, C]);
	assert.deepEqual(removeAt([A, B, C], 1), [A, C]);
	assert.deepEqual(removeAt([A, B, C], 5), [A, B, C]);
});

test("saving a new list: the place follows its file through a reorder", () => {
	const group: AudioGroup = { files: [A, B, C], place: { file: B, second: 9 }, extra: 1 };
	assert.deepEqual(withFiles(group, [C, B, A]), { files: [C, B, A], place: { file: B, second: 9 }, extra: 1 });
});

test("saving a new list: a place in a removed file is dropped (= start of file 1), its length too", () => {
	const group: AudioGroup = { files: [A, B], place: { file: B, second: 9 }, lengths: { [A]: { seconds: 1, size: 2 }, [B]: { seconds: 3, size: 4 } } };
	assert.deepEqual(withFiles(group, [A]), { files: [A], lengths: { [A]: { seconds: 1, size: 2 } } });
});

test("saving a new list: empty → no Audio; a first list; doubles left out", () => {
	assert.equal(withFiles({ files: [A], place: { file: A, second: 1 } }, []), undefined);
	assert.deepEqual(withFiles(undefined, [A, B, A]), { files: [A, B] });
});

test("a renamed file follows in files, place and lengths", () => {
	const group: AudioGroup = { files: [A, B], place: { file: B, second: 9 }, lengths: { [B]: { seconds: 3, size: 4 } } };
	assert.equal(renameInGroup(group, B, "Audio/Wind/02 Road.mp3"), true);
	assert.deepEqual(group, {
		files: [A, "Audio/Wind/02 Road.mp3"],
		place: { file: "Audio/Wind/02 Road.mp3", second: 9 },
		lengths: { "Audio/Wind/02 Road.mp3": { seconds: 3, size: 4 } },
	});
});

test("a renamed folder: every file inside follows; other names that only start the same don't", () => {
	const group: AudioGroup = { files: [A, "Audio/Wind 2/x.mp3"], place: { file: A, second: 1 } };
	assert.equal(renameInGroup(group, "Audio/Wind", "Audio/Willows"), true);
	assert.deepEqual(group.files, ["Audio/Willows/01 - The River Bank.mp3", "Audio/Wind 2/x.mp3"]);
	assert.equal(group.place?.file, "Audio/Willows/01 - The River Bank.mp3");
	assert.equal(renameInGroup(group, "Other.mp3", "Else.mp3"), false);
});

test("a rename follows in every book that lists the file; books without Audio unchanged", () => {
	const records: Record<string, { audio?: AudioGroup; language?: string }> = {
		"Wind.epub": { audio: { files: [A] } },
		"Wind 2.epub": { audio: { files: [B, A] } },
		"Emma.epub": { language: "en" },
	};
	assert.equal(renameAudio(records, A, "new.mp3"), true);
	assert.deepEqual(records["Wind.epub"]?.audio?.files, ["new.mp3"]);
	assert.deepEqual(records["Wind 2.epub"]?.audio?.files, [B, "new.mp3"]);
	assert.deepEqual(records["Emma.epub"], { language: "en" });
	assert.equal(renameAudio(records, "nothing.mp3", "x.mp3"), false);
});

test("lengths: kept with the file's size; a changed size means read it again", () => {
	const group: AudioGroup = { files: [A, B] };
	assert.equal(knownLength(group, A, 1000), null);
	assert.equal(setLength(group, A, 1694.24, 1000), true);
	assert.deepEqual(group.lengths?.[A], { seconds: 1694.2, size: 1000 });
	assert.equal(knownLength(group, A, 1000), 1694.2);
	assert.equal(knownLength(group, A, 2000), null);
	assert.equal(setLength(group, A, 1694.2, 1000), false);
	assert.equal(setLength(group, A, 1700, 2000), true);
	assert.equal(knownLength(group, A, 2000), 1700);
});

test("lengths: only for a file on the list, and only a real length", () => {
	const group: AudioGroup = { files: [A] };
	assert.equal(setLength(group, "other.mp3", 10, 1), false);
	assert.equal(setLength(group, A, Number.NaN, 1), false);
	assert.equal(setLength(group, A, Number.POSITIVE_INFINITY, 1), false);
	assert.equal(setLength(group, A, 0, 1), false);
	assert.equal(group.lengths, undefined);
});
