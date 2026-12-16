// Release 1.8.1 (spec §7): Ctrl + wheel zoom in Plain view's comics, the sums only, with no
// Obsidian and no foliate, so the tests can check them (tests/comic-zoom.test.ts).
// The zoom is a CSS transform on the book's own element: translate(x, y) scale(scale), from its
// top left corner. A point p of the book (in pixels from the box's top left, not zoomed) shows at
// x + p × scale. "The box": the place the book is shown in (Plain view's book area).

export interface ComicZoom {
	scale: number; // 1 = the fit (Whole page or Page width); up to MAX_ZOOM
	x: number; // pixels
	y: number;
}

export interface Size {
	width: number;
	height: number;
}

// Where the picture(s) on screen are, in the box's pixels, not zoomed.
export interface Rect {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

export const FIT: ComicZoom = { scale: 1, x: 0, y: 0 };
export const MAX_ZOOM = 4; // 400%
// One wheel click (about 100 pixels of deltaY) zooms about 10%.
const ZOOM_PER_CLICK = 1.1;
const PIXELS_PER_CLICK = 100;

// A wheel roll → how much bigger (> 1) or smaller (< 1). Rolling up (deltaY < 0) zooms in. A
// touchpad's pinch sends many small rolls; a fast wheel's big roll counts as one click at most.
export function wheelZoomFactor(deltaY: number): number {
	const clicks = Math.max(-1, Math.min(1, -deltaY / PIXELS_PER_CLICK));
	return Math.pow(ZOOM_PER_CLICK, clicks);
}

// The book's point that shows at "point" (in the box's pixels) with this zoom: the zoom undone.
// Example: zoomed 2× with x = −500, the box's point x = 300 shows the book's point (300 + 500) / 2 = 400.
export function unzoomedPoint(zoom: ComicZoom, point: { x: number; y: number }): { x: number; y: number } {
	return { x: (point.x - zoom.x) / zoom.scale, y: (point.y - zoom.y) / zoom.scale };
}

// Zoom by "factor" around "point" (the mouse, in the box's pixels): the picture under the mouse
// stays under it. Between the fit and MAX_ZOOM; at the fit it's exactly FIT again.
// "whole": see keepInside (release 1.9.1, the Reader only).
export function zoomAround(
	zoom: ComicZoom,
	factor: number,
	point: { x: number; y: number },
	box: Size,
	picture: Rect,
	whole = false,
): ComicZoom {
	const scale = Math.min(MAX_ZOOM, Math.max(1, zoom.scale * factor));
	if (scale <= 1) return FIT;
	// The book's point under the mouse, then where it must go so it stays under the mouse.
	const book = unzoomedPoint(zoom, point);
	return keepInside({ scale, x: point.x - book.x * scale, y: point.y - book.y * scale }, box, picture, whole);
}

// Move the zoomed page by dx, dy pixels (a drag, the wheel). "leftY": the part of dy that couldn't
// be used (the page's edge was reached), so a page taller than the box (Page width) can scroll on.
// "whole": see keepInside (release 1.9.1, the Reader only).
export function moveZoom(
	zoom: ComicZoom,
	dx: number,
	dy: number,
	box: Size,
	picture: Rect,
	whole = false,
): { zoom: ComicZoom; leftY: number } {
	if (zoom.scale <= 1) return { zoom: FIT, leftY: dy };
	const moved = keepInside({ scale: zoom.scale, x: zoom.x + dx, y: zoom.y + dy }, box, picture, whole);
	return { zoom: moved, leftY: dy - (moved.y - zoom.y) };
}

// The zoomed picture is kept where you can see it: wider than the box, it covers the box from
// side to side (no empty strip comes in from the side); narrower, it stays wholly inside the box.
// The same up and down. Only the part of the picture inside the box counts (with Page width the
// page is taller than the box, and the rest of it is out of sight): the picture is "clipped"
// (裁剪) to the box.
// Release 1.9.1 (spec §3): "whole" (an optional parameter, 可选参数: left out, it's false, as in
// 1.8.1) counts the whole picture, also the parts above and below the box. The Reader's
// click-zoomed comic page is taller than its side, so its zoomed picture can then be moved from the
// page's very top to its very bottom. Plain view leaves it out (its page scrolls on with "leftY").
export function keepInside(zoom: ComicZoom, box: Size, picture: Rect, whole = false): ComicZoom {
	if (zoom.scale <= 1) return FIT;
	const left = whole ? picture.left : Math.max(0, picture.left);
	const right = whole ? picture.right : Math.min(box.width, picture.right);
	const top = whole ? picture.top : Math.max(0, picture.top);
	const bottom = whole ? picture.bottom : Math.min(box.height, picture.bottom);
	if (right <= left || bottom <= top) return zoom; // no picture known yet: as it is
	return {
		scale: zoom.scale,
		x: between(zoom.x, box.width - right * zoom.scale, 0 - left * zoom.scale),
		y: between(zoom.y, box.height - bottom * zoom.scale, 0 - top * zoom.scale),
	};
}

// "value" kept between two limits, whichever of them is the smaller.
function between(value: number, a: number, b: number): number {
	return Math.min(Math.max(a, b), Math.max(Math.min(a, b), value));
}
