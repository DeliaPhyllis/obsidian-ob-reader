// The safety stop (安全停止, step 13, spec §9.4).
//
// Ob Reader counts the Words in English Vocabulary.csv each time it reads the file: when
// Obsidian starts, and after the file changes on disk (you saved it in Excel, or put a
// backup back). If suddenly a lot of Words are missing compared with the last good version,
// something may be wrong: the file may be cut short, misread, or half-written by another
// program. Then Ob Reader stops and asks you, before it takes that version or saves over it.
//
// Words you remove yourself by clicking (New on the Word card, Undo after Finish page) never
// count: Ob Reader knows you did that.
//
// "A lot" (Claude's choice): 20 Words or more at once, or more than half of your Words.
// Deleting a row or two by hand in Excel (rule 5) never stops anything.
//
// This file knows nothing about Obsidian, so the tests can check it (tests/safety-stop.test.ts).

export const SAFETY_STOP_WORDS = 20;

// "before": how many Words the last good version had. "after": how many the new version has.
export function dropsTooMany(before: number, after: number): boolean {
	const lost = before - after;
	if (lost <= 0) return false;
	return lost >= SAFETY_STOP_WORDS || lost * 2 > before;
}
