// Automatic tests for safety-stop.ts: when a lot of Words suddenly go missing (spec §9.4).

import { test } from "node:test";
import assert from "node:assert/strict";
import { dropsTooMany } from "../src/records/safety-stop.ts";

test("more Words, the same, or a few less: no stop", () => {
	assert.equal(dropsTooMany(300, 450), false);
	assert.equal(dropsTooMany(300, 300), false);
	assert.equal(dropsTooMany(300, 299), false); // you deleted a row in Excel (rule 5)
	assert.equal(dropsTooMany(300, 281), false); // 19 Words
	assert.equal(dropsTooMany(0, 0), false);
});

test("20 Words or more at once: stop and ask", () => {
	assert.equal(dropsTooMany(300, 280), true);
	assert.equal(dropsTooMany(5000, 4980), true);
});

test("more than half of your Words: stop and ask, even when it's fewer than 20", () => {
	assert.equal(dropsTooMany(10, 4), true);
	assert.equal(dropsTooMany(1, 0), true); // the file is suddenly empty
	assert.equal(dropsTooMany(10, 5), false); // exactly half
	assert.equal(dropsTooMany(2, 1), false);
});

test("a whole file misread as empty: stop", () => {
	assert.equal(dropsTooMany(2480, 0), true);
});
