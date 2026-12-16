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

// Zoom by "factor" around "point" (the mouse, in the box's pixels): the picture under the mouse
// stays under it. Between the fit and MAX_ZOOM; at the fit it's exactly FIT again.
export function zoomAround(zoom: ComicZoom, factor: number, point: { x: number; y: number }, box: Size, picture: Rect): ComicZoom {
	const scale = Math.min(MAX_ZOOM, Math.max(1, zoom.scale * factor));
	if (scale <= 1) return FIT;
	// The book's point under the mouse, then where it must go so it stays under the mouse.
	const bookX = (point.x - zoom.x) / zoom.scale;
	const bookY = (point.y - zoom.y) / zoom.scale;
	return keepInside({ scale, x: point.x - bookX * scale, y: point.y - bookY * scale }, box, picture);
}

// Move the zoomed page by dx, dy pixels (a drag, the wheel). "leftY": the part of dy that couldn't
// be used (the page's edge was reached), so a page taller than the box (Page width) can scroll on.
export function moveZoom(zoom: ComicZoom, dx: number, dy: number, box: Size, picture: Rect): { zoom: ComicZoom; leftY: number } {
	if (zoom.scale <= 1) return { zoom: FIT, leftY: dy };
	const moved = keepInside({ scale: zoom.scale, x: zoom.x + dx, y: zoom.y + dy }, box, picture);
	return { zoom: moved, leftY: dy - (moved.y - zoom.y) };
}

// The zoomed picture is kept where you can see it: wider than the box, it covers the box from
// side to side (no empty strip comes in from the side); narrower, it stays wholly inside the box.
// The same up and down. Only the part of the picture inside the box counts (with Page width the
// page is taller than the box, and the rest of it is out of sight).
export function keepInside(zoom: ComicZoom, box: Size, picture: Rect): ComicZoom {
	if (zoom.scale <= 1) return FIT;
	const left = Math.max(0, picture.left);
	const right = Math.min(box.width, picture.right);
	const top = Math.max(0, picture.top);
	const bottom = Math.min(box.height, picture.bottom);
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
