// Automatic tests for statuses.ts (release 1.15.0: "Move up" on a quick review's end page).

import { test } from "node:test";
import assert from "node:assert/strict";
import { STATUSES, nextStatus } from "../src/words/statuses.ts";

test("the next Status: Learning 1 → 2 → 3 → Known; New, Known and Ignored have none", () => {
	assert.deepEqual(STATUSES.map(nextStatus), [null, "learning-2", "learning-3", "known", null, null]);
});
