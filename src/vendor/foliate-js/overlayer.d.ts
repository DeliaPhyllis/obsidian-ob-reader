// Ob Reader's own TypeScript types (类型) for foliate-js's overlayer.js (stage 4.9). Not part of
// foliate-js. The overlayer (覆盖层) is a see-through SVG layer over one section's page. foliate
// makes it, and draws everything in it again after a new layout (font size, width, Move).

export class Overlayer {
	readonly element: SVGSVGElement;
	// "range" is only asked for its rectangles, now and again after each new layout. The same key
	// again takes the old drawing's place.
	add(key: string, range: { getClientRects(): DOMRect[] }, draw: (rects: DOMRect[]) => SVGElement): void;
	remove(key: string): void;
}
