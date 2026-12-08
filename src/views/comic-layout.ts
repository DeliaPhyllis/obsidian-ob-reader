// The comic page's layout in the Reader (stage 4 spec §8.1, §8.3): the sums for the picture side,
// with no Obsidian and no screen, so the tests can check them (tests/comic-layout.test.ts).
// comic-side.ts draws the picture side with them.

// The picture side's width, as a share of the tab (spec §13: 0.5 at first). The drag line stops
// at these limits, so neither side can disappear.
export const PICTURE_SHARE = { min: 0.2, max: 0.8, first: 0.5 } as const;

// Whatever is in data.json, or wherever the drag line is → a share the layout can use.
export function pictureShareFrom(value: unknown): number {
	if (typeof value !== "number" || !Number.isFinite(value)) return PICTURE_SHARE.first;
	return Math.min(PICTURE_SHARE.max, Math.max(PICTURE_SHARE.min, value));
}

// A rectangle in pixels: x and y from the top-left corner.
export interface Rect {
	x: number;
	y: number;
	width: number;
	height: number;
}

// Where a picture really shows inside its box when it "fits" (CSS object-fit: contain): as big as
// fits without cutting anything, in the middle. A tall page in a wide box has space left and right.
export function containRect(boxWidth: number, boxHeight: number, pictureWidth: number, pictureHeight: number): Rect {
	if (pictureWidth <= 0 || pictureHeight <= 0) return { x: 0, y: 0, width: boxWidth, height: boxHeight };
	const scale = Math.min(boxWidth / pictureWidth, boxHeight / pictureHeight);
	const width = pictureWidth * scale;
	const height = pictureHeight * scale;
	return { x: (boxWidth - width) / 2, y: (boxHeight - height) / 2, width, height };
}

// A Bubble's outline on the picture (spec §8.3): its saved box (x, y, width, height, each 0–1 of the
// page, spec §7) placed on the picture as it shows now.
export function outlineRect(box: readonly [number, number, number, number], picture: Rect): Rect {
	const [x, y, width, height] = box;
	return {
		x: picture.x + x * picture.width,
		y: picture.y + y * picture.height,
		width: width * picture.width,
		height: height * picture.height,
	};
}
