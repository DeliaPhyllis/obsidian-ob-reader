// Obsidian's status bar ("0 backlinks", Git's icons, …) floats over the window's bottom-right
// corner, on top of whatever is there. A row at the bottom of a tab (the Player bar in the Reader,
// Plain view's Progress line) calls this when it is drawn and when the window's size changes: where
// the status bar covers the row, the row leaves that much room on its right (plus its own edge), so
// its right end (the speed, the → button) sits left of the status bar. Where it covers nothing (a tab
// on the left, the right sidebar open, the status bar hidden): no extra room.

// "edge": the row's own right padding from styles.css, as a CSS length (e.g. "var(--size-4-2)").
export function leaveRoomForStatusBar(rowEl: HTMLElement, edge: string): void {
	let room = 0;
	const statusBar = rowEl.isConnected ? rowEl.doc.querySelector(".status-bar") : null;
	if (statusBar) {
		const covers = statusBar.getBoundingClientRect();
		const row = rowEl.getBoundingClientRect();
		const overlaps =
			covers.width > 0 &&
			covers.left < row.right &&
			covers.right > row.left &&
			covers.top < row.bottom &&
			covers.bottom > row.top;
		if (overlaps) room = Math.ceil(row.right - covers.left);
	}
	const paddingRight = room > 0 ? `calc(${room}px + ${edge})` : "";
	if (rowEl.style.paddingRight !== paddingRight) rowEl.style.paddingRight = paddingRight;
}
