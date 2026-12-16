// Automatic tests for books/comic-zoom.ts: Ctrl + wheel zoom in Plain view's comics (release 1.8.1
// spec §7). Run them with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { FIT, MAX_ZOOM, keepInside, moveZoom, wheelZoomFactor, zoomAround } from "../src/books/comic-zoom.ts";

const BOX = { width: 1000, height: 800 };
// A page in the middle of the box (Whole page): 400 wide, the box's full height.
const PAGE = { left: 300, top: 0, right: 700, bottom: 800 };

test("one wheel click zooms about 10%; up zooms in, down out; a big roll counts as one click", () => {
	assert.ok(Math.abs(wheelZoomFactor(-100) - 1.1) < 1e-9);
	assert.ok(Math.abs(wheelZoomFactor(100) - 1 / 1.1) < 1e-9);
	assert.equal(wheelZoomFactor(-500), wheelZoomFactor(-100));
	assert.ok(wheelZoomFactor(-10) > 1 && wheelZoomFactor(-10) < 1.1); // a touchpad's small roll
});

test("zooming keeps the point under the mouse where it is", () => {
	const mouse = { x: 500, y: 400 };
	const zoom = zoomAround(FIT, 2, mouse, BOX, PAGE);
	assert.equal(zoom.scale, 2);
	// The book's point (500, 400) still shows at (500, 400): x + 500 × 2 = 500.
	assert.equal(zoom.x + 500 * zoom.scale, 500);
	assert.equal(zoom.y + 400 * zoom.scale, 400);
});

test("the limits: up to 400%, and back down to the fit (exactly FIT again)", () => {
	const mouse = { x: 500, y: 400 };
	assert.equal(zoomAround(FIT, 10, mouse, BOX, PAGE).scale, MAX_ZOOM);
	assert.equal(zoomAround(FIT, 0.5, mouse, BOX, PAGE), FIT);
	const zoomed = zoomAround(FIT, 1.5, mouse, BOX, PAGE);
	assert.equal(zoomAround(zoomed, 0.5, mouse, BOX, PAGE), FIT);
});

test("the zoomed page stays in sight: a narrow page stays inside, a wide one covers the box", () => {
	// 2×: the page is 800 wide, narrower than the box: it can't leave the box.
	const narrow = keepInside({ scale: 2, x: 5000, y: 0 }, BOX, PAGE);
	assert.equal(narrow.x + PAGE.right * 2, BOX.width); // its right edge at the box's right edge
	// 4×: 1600 wide: no empty strip comes in from the side.
	const wide = keepInside({ scale: 4, x: 0, y: 0 }, BOX, PAGE);
	assert.equal(wide.x + PAGE.left * 4, 0);
	// Up and down: the page is the box's height, so at 4× it covers it.
	const low = keepInside({ scale: 4, x: -1200, y: 100 }, BOX, PAGE);
	assert.equal(low.y, 0);
});

test("a move: the part that couldn't be used comes back (for Page width's own scroll)", () => {
	const zoom = { scale: 2, x: -400, y: -400 };
	const down = moveZoom(zoom, 0, -300, BOX, PAGE); // 300 up the screen: only 400 more is there
	assert.equal(down.zoom.y, -700);
	assert.equal(down.leftY, 0);
	const past = moveZoom(down.zoom, 0, -300, BOX, PAGE);
	assert.equal(past.zoom.y, -800);
	assert.equal(past.leftY, -200);
	assert.deepEqual(moveZoom(FIT, 10, 10, BOX, PAGE), { zoom: FIT, leftY: 10 });
});

test("Page width: only the part of the page inside the box counts", () => {
	const tall = { left: 0, top: -500, right: 1000, bottom: 2500 };
	const zoom = keepInside({ scale: 2, x: 0, y: 500 }, BOX, tall);
	assert.equal(zoom.y, 0);
});
