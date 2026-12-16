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
import { type ComicZoom, type Rect as ZoomRect, FIT, moveZoom, unzoomedPoint, wheelZoomFactor, zoomAround } from "../books/comic-zoom";
import { TEXTS } from "../texts";

// A press that moves more than this (pixels) is a drag, not a click.
const DRAG_PIXELS = 4;

export class ComicSide {
	readonly textPane: HTMLElement; // the right side: the Reader draws its page here
	private readonly root: HTMLElement; // the whole tab's content (the Reader's contentEl)
	private readonly split: HTMLElement;
	private readonly pictureSide: HTMLElement;
	private readonly image: HTMLImageElement;
	private readonly outline: HTMLElement;
	private address: string | null = null; // the picture's blob: address now
	private shown = 0; // counts pictures asked for, so an old one that arrives late isn't shown
	// Release 1.8.1 (spec §6): the next page's picture made ready early (its page number, and its
	// blob: address once it's out of the zip and decoded; null: it couldn't be). At most one.
	private early: { page: number; address: Promise<string | null> } | null = null;
	// Release 1.8.1 (the human's change, spec §7): Ctrl + wheel zoom on the picture, just for now
	// (comic-zoom.ts's sums, as in Plain view), on top of the click zoom. And whether the mouse moved
	// since it was pressed: then it was a drag, not a click (the click toggles the click zoom).
	private ctrlZoom: ComicZoom = FIT;
	private dragged = false;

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
		// Release 1.8.1: the browser's own picture drag (dragging it out like a file, ⦸) would take
		// over the drag of a Ctrl-zoomed picture.
		this.image.draggable = false;
		this.image.addEventListener("dragstart", (event) => event.preventDefault());
		this.outline = this.pictureSide.createDiv({ cls: "ob-reader-comic-outline" });
		this.outline.hide();
		this.pictureSide.toggleClass("is-zoomed", zoomed);
		setTooltip(this.pictureSide, TEXTS.comicPictureHelp, { placement: "top" });
		this.pictureSide.addEventListener("click", () => {
			if (this.dragged) return;
			save.saveZoomed(this.toggleZoom());
		});
		this.pictureSide.addEventListener("wheel", (event) => this.onWheel(event), { passive: false });
		this.listenToPictureDrag();
		const handle = this.split.createDiv({ cls: "ob-reader-comic-handle" });
		setTooltip(handle, TEXTS.comicDragHelp);
		this.textPane = this.split.createDiv({ cls: "ob-reader-comic-text" });
		this.setShare(share);
		this.listenToDrag(handle, save.saveShare);
	}

	// Show page "page"'s picture (a new page: zoomed as the last one was, at its top). "picture" reads
	// it from the CBZ, unless it was made ready early (prepare).
	async showPicture(page: number, picture: () => Promise<Blob>): Promise<void> {
		const ask = ++this.shown;
		this.resetCtrlZoom(); // a new page shows at the fit
		this.pictureSide.scrollTop = 0;
		this.hideOutline();
		const early = this.early?.page === page ? this.early.address : null;
		if (early) this.early = null;
		else this.dropEarly();
		let address = early ? await early : null;
		if (address === null) {
			try {
				address = URL.createObjectURL(await picture());
			} catch (error) {
				console.warn("Ob Reader couldn't take the page's picture out of the comic", error);
				return;
			}
		}
		if (ask !== this.shown || !this.split.isConnected) {
			URL.revokeObjectURL(address); // another page was asked for meanwhile
			return;
		}
		this.forgetPicture();
		this.address = address;
		this.image.src = address;
	}

	// Release 1.8.1 (spec §6): make page "page"'s picture ready (out of the zip, decoded by the browser),
	// so it shows at once when you turn to it. Only one page is kept ready; an older one is let go.
	prepare(page: number, picture: () => Promise<Blob>): void {
		if (this.early?.page === page) return;
		this.dropEarly();
		const address = picture()
			.then(async (blob) => {
				const ready = URL.createObjectURL(blob);
				const image = new Image();
				image.src = ready;
				await image.decode().catch(() => {}); // a picture the browser can't decode shows as before
				return ready;
			})
			.catch(() => null); // tried again when you turn to it
		this.early = { page, address };
	}

	private dropEarly(): void {
		const early = this.early;
		this.early = null;
		void early?.address.then((address) => {
			if (address) URL.revokeObjectURL(address);
		});
	}

	// The outline for a Bubble's saved box (x, y, width, height, each 0–1). No box: nothing.
	showOutline(box: readonly [number, number, number, number] | undefined): void {
		const picture = this.pictureRect();
		// Ctrl-zoomed: no outline (it would need the zoom's sums); it's back at the fit.
		if (!box || !picture || this.isCtrlZoomed()) return this.hideOutline();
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
	// The human's change: Ctrl-zoomed counts too (↑ ↓ Space move it).
	isZoomed(): boolean {
		return this.pictureSide.hasClass("is-zoomed") || this.isCtrlZoomed();
	}

	// Scroll the picture side by "share" of its height: + down, − up (↑ ↓ a small step, Space a screen).
	scrollPicture(share: number): void {
		if (this.isCtrlZoomed()) this.moveCtrlZoom(0, -share * this.pictureSide.clientHeight);
		else this.pictureSide.scrollBy({ top: share * this.pictureSide.clientHeight, behavior: "smooth" });
	}

	// --- Release 1.8.1 (the human's change, spec §7): Ctrl + wheel zoom on the picture ---
	// A CSS transform on the picture; the picture side doesn't scroll meanwhile (the wheel, a drag and
	// ↑ ↓ Space move the zoomed picture instead).

	isCtrlZoomed(): boolean {
		return this.ctrlZoom.scale > 1;
	}

	// Back to the fit (Esc, a page turn, a click). true: it was Ctrl-zoomed.
	// Release 1.9.1 (spec §3.2): click-zoomed, the side then scrolls to the part you were looking at
	// (the point in the middle of the box stays in the middle). A page turn and a click set the
	// side's scroll to the top right after this anyway.
	resetCtrlZoom(): boolean {
		if (!this.isCtrlZoomed()) return false;
		const height = this.pictureSide.clientHeight;
		const middle = unzoomedPoint(this.ctrlZoom, { x: 0, y: height / 2 }).y;
		// As a share of the picture's height, as the picture's width (so its height) can change a
		// little when the side's scroll bar comes back.
		const imageTop = this.image.offsetTop - this.pictureSide.scrollTop;
		const share = this.image.offsetHeight > 0 ? (middle - imageTop) / this.image.offsetHeight : 0;
		this.applyCtrlZoom(FIT);
		if (this.pictureSide.hasClass("is-zoomed")) {
			this.pictureSide.scrollTop = this.image.offsetTop + share * this.image.offsetHeight - height / 2;
		}
		return true;
	}

	private onWheel(event: WheelEvent): void {
		if (event.ctrlKey) {
			event.preventDefault();
			event.stopPropagation(); // not Obsidian's own zoom
			// Measured as it will be while zoomed (the side doesn't scroll then).
			this.pictureSide.addClass("is-ctrl-zoomed");
			const box = this.pictureSide.getBoundingClientRect();
			const size = { width: this.pictureSide.clientWidth, height: this.pictureSide.clientHeight };
			const factor = wheelZoomFactor(event.deltaMode === 0 ? event.deltaY : event.deltaY * 100);
			const at = { x: event.clientX - box.left, y: event.clientY - box.top };
			// "true": the whole picture counts, also above and below the side (release 1.9.1, spec §3).
			this.applyCtrlZoom(zoomAround(this.ctrlZoom, factor, at, size, this.zoomPicture(), true));
			return;
		}
		if (!this.isCtrlZoomed()) return; // the side scrolls as before
		event.preventDefault();
		const sideways = event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY);
		const pixels = event.shiftKey ? event.deltaY : sideways ? event.deltaX : event.deltaY;
		if (sideways) this.moveCtrlZoom(-pixels, 0);
		else this.moveCtrlZoom(0, -pixels);
	}

	private moveCtrlZoom(dx: number, dy: number): void {
		if (!this.isCtrlZoomed()) return;
		const size = { width: this.pictureSide.clientWidth, height: this.pictureSide.clientHeight };
		// "true": the zoomed picture can go to the page's very top and bottom (release 1.9.1, spec §3).
		this.applyCtrlZoom(moveZoom(this.ctrlZoom, dx, dy, size, this.zoomPicture(), true).zoom);
	}

	// The zoom on screen. The sums are in the picture side's pixels (what you see of it); the
	// transform is on the picture itself, which sits at (left, top) in them.
	private applyCtrlZoom(zoom: ComicZoom): void {
		this.ctrlZoom = zoom;
		const zoomed = zoom.scale > 1;
		this.pictureSide.toggleClass("is-ctrl-zoomed", zoomed);
		if (zoomed) this.hideOutline();
		const left = this.image.offsetLeft - this.pictureSide.scrollLeft;
		const top = this.image.offsetTop - this.pictureSide.scrollTop;
		const x = zoom.x + left * (zoom.scale - 1);
		const y = zoom.y + top * (zoom.scale - 1);
		this.image.setCssStyles(
			zoomed
				? { transform: `translate(${x}px, ${y}px) scale(${zoom.scale})`, transformOrigin: "0 0" }
				: { transform: "", transformOrigin: "" },
		);
	}

	// Where the picture shows, in the picture side's pixels (what you see of it), not Ctrl-zoomed.
	private zoomPicture(): ZoomRect {
		const picture = this.pictureRect();
		if (!picture) return { left: 0, top: 0, right: 0, bottom: 0 };
		const left = picture.x - this.pictureSide.scrollLeft;
		const top = picture.y - this.pictureSide.scrollTop;
		return { left, top, right: left + picture.width, bottom: top + picture.height };
	}

	// Drag the Ctrl-zoomed picture. A press that moves more than a few pixels is a drag, so the
	// click after it doesn't toggle the click zoom (zoomed or not).
	private listenToPictureDrag(): void {
		let start: { x: number; y: number } | null = null;
		let last: { x: number; y: number } | null = null;
		this.pictureSide.addEventListener("pointerdown", (event) => {
			if (event.button !== 0) return;
			this.dragged = false;
			start = { x: event.clientX, y: event.clientY };
			last = start;
			if (this.isCtrlZoomed()) {
				event.preventDefault(); // no text or picture selection while dragging
				this.pictureSide.setPointerCapture(event.pointerId);
				this.pictureSide.addClass("is-dragging");
			}
		});
		this.pictureSide.addEventListener("pointermove", (event) => {
			if (!start || !last) return;
			if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > DRAG_PIXELS) this.dragged = true;
			if (this.isCtrlZoomed() && this.pictureSide.hasPointerCapture(event.pointerId)) {
				this.moveCtrlZoom(event.clientX - last.x, event.clientY - last.y);
			}
			last = { x: event.clientX, y: event.clientY };
		});
		const letGo = (event: PointerEvent) => {
			start = null;
			last = null;
			if (this.pictureSide.hasPointerCapture(event.pointerId)) this.pictureSide.releasePointerCapture(event.pointerId);
			this.pictureSide.removeClass("is-dragging");
		};
		this.pictureSide.addEventListener("pointerup", letGo);
		this.pictureSide.addEventListener("pointercancel", letGo);
	}

	// The Reader shows something else (another file, or it closes): give the picture's memory back
	// and leave the tab's content as the Reader had it.
	close(): void {
		this.shown++;
		this.forgetPicture();
		this.dropEarly();
		this.resetCtrlZoom();
		this.root.removeClass("ob-reader-comic-mode");
		this.root.empty();
	}

	private forgetPicture(): void {
		if (this.address) URL.revokeObjectURL(this.address);
		this.address = null;
	}

	// Returns whether the picture is zoomed now.
	private toggleZoom(): boolean {
		this.resetCtrlZoom();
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
