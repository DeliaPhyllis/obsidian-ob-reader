// The Playlist (播放列表, stage 4.5 step 3, spec §6): the panel the Player bar's ♫ opens, with the
// look of the Reader's ☰ Contents (HeaderPanel in plain-panels.ts, opening above the bar).
//
//   ▶ 01 - The River Bank        28:14
//     02 - The Open Road         31:05
//     03 - The Wild Wood         (missing)
//   ─────
//   ✎ Change audio…
//
// - Each file with its length (read once by the player, then kept in Files.json; "–:––" until then).
// - ▶ marks the file playing (or paused at the Audio place).
// - A click on a line: that file from its start, playing. A missing file is grey and can't be clicked.
// - ✎ Change audio… opens the Audio… box.

import type { TFile } from "obsidian";
import type ObReaderPlugin from "../main";
import { TEXTS } from "../texts";
import { openAudioModal } from "../modals/audio-modal";
import { fileTitle, timeText } from "../audio/audio-moving";

// Everything the Playlist shows, as one string: when it hasn't changed, the panel isn't drawn again
// (the player says "changed" several times a second while playing).
export function playlistLook(plugin: ObReaderPlugin, bookPath: string): string {
	const player = plugin.player;
	const files = plugin.fileRecords.audioGroup(bookPath)?.files ?? [];
	const lines = files.map((path) => `${path}|${player.fileExists(path) ? timeText(player.fileLength(bookPath, path)) : "-"}`);
	return [player.stateOf(bookPath).file ?? "", ...lines].join("\n");
}

// Draw the list into the open panel. "close" closes the panel (after a click). "scrollTop": where the
// list was scrolled before it was drawn again; null = the first time: the ▶ line in the middle.
export function drawPlaylist(
	panelEl: HTMLElement,
	plugin: ObReaderPlugin,
	book: TFile,
	close: () => void,
	scrollTop: number | null,
): HTMLElement {
	const player = plugin.player;
	panelEl.addClass("ob-reader-playlist-panel");
	const files = plugin.fileRecords.audioGroup(book.path)?.files ?? [];
	const current = player.stateOf(book.path).file;
	const listEl = panelEl.createDiv({ cls: "ob-reader-playlist-list" });
	for (const path of files) {
		const missing = !player.fileExists(path);
		const rowEl = listEl.createDiv({ cls: "ob-reader-playlist-item" });
		rowEl.createSpan({ cls: "ob-reader-playlist-mark", text: path === current ? "▶" : "" });
		const name = fileTitle(path);
		rowEl.createSpan({ cls: "ob-reader-playlist-name", text: name, attr: { title: name } });
		const length = missing ? TEXTS.playlistMissing : timeText(player.fileLength(book.path, path));
		rowEl.createSpan({ cls: "ob-reader-playlist-length", text: length });
		if (path === current) rowEl.addClass("is-current");
		if (missing) {
			rowEl.addClass("is-missing");
			continue;
		}
		rowEl.addEventListener("click", () => {
			close();
			player.playFile(book.path, path);
		});
	}
	panelEl.createDiv({ cls: "ob-reader-playlist-line" });
	const changeEl = panelEl.createDiv({ cls: "ob-reader-playlist-item ob-reader-playlist-change", text: TEXTS.playlistChange });
	changeEl.addEventListener("click", () => {
		close();
		openAudioModal(plugin, book);
	});
	if (scrollTop !== null) listEl.scrollTop = scrollTop;
	else {
		const shown = listEl.querySelector<HTMLElement>(".is-current");
		if (shown) listEl.scrollTop = Math.max(0, shown.offsetTop - (listEl.clientHeight - shown.offsetHeight) / 2);
	}
	return listEl;
}
