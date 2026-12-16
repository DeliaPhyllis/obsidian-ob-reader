// The picture side of a comic page in the Reader (stage 4 spec §8.1, §8.3): a split layout (分栏布局)
//
//   ┌──────────────┐┃┌──────────────┐
//   │ the picture  │┃│ the Bubbles  │   ┃ = the drag line
//   └──────────────┘┃└──────────────┘
//
// The picture on the left fits the tab's height; a click shows it at the full width of its side
// (scroll to read), another click goes back. The text side on the right is where the Reader draws
// its usual page (reader-view.ts). With the mouse on a Bubble, a soft outline shows on the picture.
//
// The picture comes out of the CBZ as bytes in memory (a Blob). A "blob:" address is a short-lived
// address for those bytes, so the picture shows without saving a file. It's given back
// (revokeObjectURL) when the page changes or the Reader closes, so memory doesn't fill up.

import { setTooltip } from "obsidian";
import { type Rect, containRect, outlineRect, pictureShareFrom } from "./comic-layout";
import { TEXTS } from "../texts";

export class ComicSide {
	readonly textPane: HTMLElement; // the right side: the Reader draws its page here
	private readonly root: HTMLElement; // the whole tab's content (the Reader's contentEl)
	private readonly split: HTMLElement;
	private readonly pictureSide: HTMLElement;
	private readonly image: HTMLImageElement;
	private readonly outline: HTMLElement;
	private address: string | null = null; // the picture's blob: address now
	private shown = 0; // counts pictures asked for, so an old one that arrives late isn't shown

	// "share": the picture side's width (0.2–0.8 of the tab). "saveShare": the drag line was let go.
	// "zoomed": the picture starts zoomed (the last choice). "saveZoomed": the picture was clicked.
	constructor(
		root: HTMLElement,
		share: number,
		zoomed: boolean,
		save: { saveShare: (share: number) => void; saveZoomed: (zoomed: boolean) => void },
	) {
		this.root = root;
		root.empty();
		root.addClass("ob-reader-comic-mode");
		this.split = root.createDiv({ cls: "ob-reader-comic" });
		this.pictureSide = this.split.createDiv({ cls: "ob-reader-comic-picture" });
		this.image = this.pictureSide.createEl("img", { cls: "ob-reader-comic-image" });
		this.image.alt = "";
		this.outline = this.pictureSide.createDiv({ cls: "ob-reader-comic-outline" });
		this.outline.hide();
		this.pictureSide.toggleClass("is-zoomed", zoomed);
		setTooltip(this.pictureSide, TEXTS.comicPictureHelp, { placement: "top" });
		this.pictureSide.addEventListener("click", () => save.saveZoomed(this.toggleZoom()));
		const handle = this.split.createDiv({ cls: "ob-reader-comic-handle" });
		setTooltip(handle, TEXTS.comicDragHelp);
		this.textPane = this.split.createDiv({ cls: "ob-reader-comic-text" });
		this.setShare(share);
		this.listenToDrag(handle, save.saveShare);
	}

	// Show a page's picture (a new page: zoomed as the last one was, at its top). "picture" is read
	// from the CBZ.
	async showPicture(picture: Promise<Blob>): Promise<void> {
		const ask = ++this.shown;
		this.pictureSide.scrollTop = 0;
		this.hideOutline();
		let blob: Blob;
		try {
			blob = await picture;
		} catch (error) {
			console.warn("Ob Reader couldn't take the page's picture out of the comic", error);
			return;
		}
		if (ask !== this.shown || !this.split.isConnected) return; // another page was asked for meanwhile
		this.forgetPicture();
		this.address = URL.createObjectURL(blob);
		this.image.src = this.address;
	}

	// The outline for a Bubble's saved box (x, y, width, height, each 0–1). No box: nothing.
	showOutline(box: readonly [number, number, number, number] | undefined): void {
		const picture = this.pictureRect();
		if (!box || !picture) return this.hideOutline();
		const rect = outlineRect(box, picture);
		this.outline.setCssStyles({
			left: `${rect.x}px`,
			top: `${rect.y}px`,
			width: `${rect.width}px`,
			height: `${rect.height}px`,
		});
		this.outline.show();
	}

	hideOutline(): void {
		this.outline.hide();
	}

	// Release 1.8.1 (spec §4): is the picture zoomed (shown at its side's full width, to scroll)?
	isZoomed(): boolean {
		return this.pictureSide.hasClass("is-zoomed");
	}

	// Scroll the picture side by "share" of its height: + down, − up (↑ ↓ a small step, Space a screen).
	scrollPicture(share: number): void {
		this.pictureSide.scrollBy({ top: share * this.pictureSide.clientHeight, behavior: "smooth" });
	}

	// The Reader shows something else (another file, or it closes): give the picture's memory back
	// and leave the tab's content as the Reader had it.
	close(): void {
		this.shown++;
		this.forgetPicture();
		this.root.removeClass("ob-reader-comic-mode");
		this.root.empty();
	}

	private forgetPicture(): void {
		if (this.address) URL.revokeObjectURL(this.address);
		this.address = null;
	}

	// Returns whether the picture is zoomed now.
	private toggleZoom(): boolean {
		this.hideOutline();
		const zoomed = !this.pictureSide.hasClass("is-zoomed");
		this.pictureSide.toggleClass("is-zoomed", zoomed);
		this.pictureSide.scrollTop = 0;
		return zoomed;
	}

	// Where the picture shows inside the picture side, in pixels from the side's top-left corner
	// (with the side's scroll, so the outline scrolls with a zoomed picture). null: no picture yet.
	private pictureRect(): Rect | null {
		const image = this.image;
		if (!this.address || image.naturalWidth === 0) return null;
		if (this.pictureSide.hasClass("is-zoomed")) {
			return { x: image.offsetLeft, y: image.offsetTop, width: image.offsetWidth, height: image.offsetHeight };
		}
		// Not zoomed, the picture's box fills the side and the picture "fits" inside it (object-fit).
		const inside = containRect(image.clientWidth, image.clientHeight, image.naturalWidth, image.naturalHeight);
		return { ...inside, x: inside.x + image.offsetLeft, y: inside.y + image.offsetTop };
	}

	private setShare(share: number): void {
		this.split.setCssProps({ "--ob-reader-comic-share": String(pictureShareFrom(share)) });
	}

	// The drag line: press on it, move, let go. "Pointer capture" keeps the moves coming to the line
	// even when the mouse runs over the picture or out of the tab.
	private listenToDrag(handle: HTMLElement, saveShare: (share: number) => void): void {
		let share: number | null = null;
		handle.addEventListener("pointerdown", (event) => {
			if (event.button !== 0) return;
			event.preventDefault();
			handle.setPointerCapture(event.pointerId);
			handle.addClass("is-dragging");
			this.hideOutline();
			share = null;
		});
		handle.addEventListener("pointermove", (event) => {
			if (!handle.hasPointerCapture(event.pointerId)) return;
			const box = this.split.getBoundingClientRect();
			if (box.width <= 0) return;
			share = pictureShareFrom((event.clientX - box.left) / box.width);
			this.setShare(share);
		});
		const letGo = (event: PointerEvent) => {
			if (!handle.hasPointerCapture(event.pointerId)) return;
			handle.releasePointerCapture(event.pointerId);
			handle.removeClass("is-dragging");
			if (share !== null) saveShare(share);
			share = null;
		};
		handle.addEventListener("pointerup", letGo);
		handle.addEventListener("pointercancel", letGo);
	}
}
