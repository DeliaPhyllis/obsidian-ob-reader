// The Player bar (播放控制栏) and the 🎧 button of one tab (stage 4.5, spec §4, §4.1). The Reader and
// Plain view each keep one ViewAudio: it adds 🎧 to the tab header, and draws the bar from the
// plugin's one player (audio/book-player.ts). The bar only shows the player and sends it clicks, so
// 🎓 / ✕ (a new view in the same tab) don't stop the sound: the new view's bar finds it playing.
//
//  ⏮5s  ▶  ━━━━━━━●━━━━━━━━━━━  02 - The Open Road · 12:40 / 31:05   1×   ♫
//
// ♫ (step 3) opens the Playlist above the bar (views/playlist-panel.ts).
//
// Where it sits: its own row at the very bottom of the tab, under the view's whole page (Plain view's
// book and Progress line; the Reader's page, Count bar and page buttons; both comic sides). The page
// gets a little shorter; the bar never floats over anything. Obsidian's status bar ("0 backlinks", …) floats
// over the window's bottom-right corner: where it covers the bar, the bar leaves that much room on its
// right, so the name, time and speed stay clear of it.

import { type FileView, type TFile, setIcon, setTooltip } from "obsidian";
import type ObReaderPlugin from "../main";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";
import { openAudioModal } from "../modals/audio-modal";
import { SPEEDS, fileTitle, speedText, timeText } from "../audio/audio-moving";
import { leaveRoomForStatusBar } from "./status-bar-room";
import { HeaderPanel } from "./plain-panels";
import { drawPlaylist, playlistLook } from "./playlist-panel";

// The seek line's steps (a share of the file, 0–1000).
const SEEK_STEPS = 1000;

export class ViewAudio {
	private readonly view: FileView;
	private readonly plugin: ObReaderPlugin;
	private readonly icon: HTMLElement;
	private file: TFile | null = null;
	private bar: PlayerBar | null = null;
	private stopListening: (() => void) | null = null;

	// Made in the view's constructor or onload, after its other icons: addAction puts each new icon
	// to the LEFT of the ones before, so 🎧 sits left of ☰ (spec §4.1).
	constructor(view: FileView, plugin: ObReaderPlugin) {
		this.view = view;
		this.plugin = plugin;
		this.icon = view.addAction(ICONS.audio, TEXTS.audioAddButton, () => this.iconClicked());
		this.icon.hide();
		// The window's size changed: the status bar may cover the bar now, or not any more.
		view.registerEvent(plugin.app.workspace.on("resize", () => this.bar?.clearStatusBar()));
	}


	// A file came into the view: 🎧 on a Shelf book; its bar if it has Audio.
	attach(file: TFile): void {
		this.detach();
		this.file = file;
		this.stopListening = this.plugin.player.listen(() => this.draw());
		if (this.hasAudio()) this.plugin.player.offer(file.path); // its length known; never plays by itself
		this.draw();
	}

	// The file leaves the view (the tab closes, 🎓 / ✕, another file): the bar goes. The sound
	// doesn't stop here (main.ts pauses it when the book's last tab closes).
	detach(): void {
		this.stopListening?.();
		this.stopListening = null;
		this.bar?.remove();
		this.bar = null;
		this.file = null;
		this.icon.hide();
	}

	// Space (stage 4.5 step 3, the human's wish): play / pause on a book with Audio. Returns false on a
	// book without Audio: there Space does what it did before.
	spaceKey(): boolean {
		if (!this.file || !this.hasAudio()) return false;
		this.plugin.player.toggle(this.file.path);
		return true;
	}

	private hasAudio(): boolean {
		return this.file !== null && this.plugin.fileRecords.audioGroup(this.file.path) !== undefined;
	}

	// 🎧: no Audio → the Audio… box; with Audio → the bar hides or shows (one setting for all books).
	// Hiding doesn't stop the sound.
	private iconClicked(): void {
		if (!this.file) return;
		if (!this.hasAudio()) {
			openAudioModal(this.plugin, this.file);
			return;
		}
		this.plugin.settings.audio.showBar = !this.plugin.settings.audio.showBar;
		void this.plugin.saveSettings();
		this.plugin.player.redrawBars();
	}

	// Draw the icon and the bar as things are now (the player told us something changed).
	private draw(): void {
		const file = this.file;
		if (!file) return;
		this.icon.toggle(this.plugin.fileRecords.isShelfBook(file.path));
		const audio = this.hasAudio();
		const shown = this.plugin.settings.audio.showBar;
		setTooltip(this.icon, !audio ? TEXTS.audioAddButton : shown ? TEXTS.playerHide : TEXTS.playerShow);
		this.icon.toggleClass("is-active", audio && shown);
		if (!audio || !shown) {
			this.bar?.remove();
			this.bar = null;
			return;
		}
		this.bar ??= new PlayerBar(this.view.containerEl, this.plugin, file.path);
		this.bar.draw(file.path);
	}
}

// The bar itself: made once per tab and book, drawn again at every change.
class PlayerBar {
	private readonly plugin: ObReaderPlugin;
	private readonly el: HTMLElement;
	private readonly playButton: HTMLElement;
	private readonly seekEl: HTMLInputElement;
	private readonly nameEl: HTMLElement;
	private readonly timeEl: HTMLElement;
	private readonly speedEl: HTMLSelectElement;
	private readonly playlist: HeaderPanel;
	private bookPath: string;
	// The Playlist as last drawn (playlistLook), and where its list was scrolled (null: not drawn yet).
	private playlistShown = "";
	private playlistScroll: number | null = null;
	private dragging = false; // you hold the seek line: the player doesn't move it under you
	private shownPlaying: boolean | null = null;

	constructor(parent: HTMLElement, plugin: ObReaderPlugin, bookPath: string) {
		this.plugin = plugin;
		this.bookPath = bookPath;
		const player = plugin.player;
		this.el = parent.createDiv({ cls: "ob-reader-player-bar" });

		const back = this.el.createEl("button", { cls: "clickable-icon ob-reader-player-back" });
		setIcon(back.createSpan(), ICONS.audioBack);
		back.createSpan({ text: TEXTS.playerBackLabel, cls: "ob-reader-player-back-label" });
		setTooltip(back, TEXTS.playerBack);
		back.addEventListener("click", () => player.back(this.bookPath));

		this.playButton = this.el.createEl("button", { cls: "clickable-icon ob-reader-player-play" });
		this.playButton.addEventListener("click", () => player.toggle(this.bookPath));

		this.seekEl = this.el.createEl("input", { cls: "ob-reader-player-seek", type: "range" });
		this.seekEl.min = "0";
		this.seekEl.max = String(SEEK_STEPS);
		this.seekEl.step = "1";
		setTooltip(this.seekEl, TEXTS.playerSeek);
		this.seekEl.addEventListener("pointerdown", () => (this.dragging = true));
		this.seekEl.addEventListener("input", () => (this.dragging = true));
		// "change": you let go (or pressed an arrow key on it): jump there.
		this.seekEl.addEventListener("change", () => {
			this.dragging = false;
			player.seek(this.bookPath, Number(this.seekEl.value) / SEEK_STEPS);
		});

		const label = this.el.createDiv({ cls: "ob-reader-player-label" });
		this.nameEl = label.createSpan({ cls: "ob-reader-player-name" });
		this.timeEl = label.createSpan({ cls: "ob-reader-player-time" });

		this.speedEl = this.el.createEl("select", { cls: "dropdown ob-reader-player-speed" });
		for (const speed of SPEEDS) this.speedEl.createEl("option", { text: speedText(speed), value: String(speed) });
		setTooltip(this.speedEl, TEXTS.playerSpeed);
		this.speedEl.addEventListener("change", () => player.setSpeed(Number(this.speedEl.value)));

		const playlistButton = this.el.createEl("button", { cls: "clickable-icon ob-reader-player-playlist" });
		setIcon(playlistButton, ICONS.playlist);
		setTooltip(playlistButton, TEXTS.playerPlaylist);
		this.playlist = new HeaderPanel(parent, playlistButton, (panelEl) => this.drawPlaylist(panelEl), true);
		playlistButton.addEventListener("click", () => {
			if (!this.playlist.isOpen) {
				this.playlistScroll = null; // opened: the ▶ line in the middle
				player.readLengths(this.bookPath); // the lengths not known yet, one file after another
			}
			this.playlist.toggle();
		});
	}

	private drawPlaylist(panelEl: HTMLElement): void {
		const book = this.plugin.app.vault.getFileByPath(this.bookPath);
		if (!book) return;
		this.playlistShown = playlistLook(this.plugin, this.bookPath);
		const listEl = drawPlaylist(panelEl, this.plugin, book, () => this.playlist.close(), this.playlistScroll);
		this.playlistScroll = listEl.scrollTop;
		listEl.addEventListener("scroll", () => (this.playlistScroll = listEl.scrollTop));
	}

	draw(bookPath: string): void {
		this.bookPath = bookPath; // a renamed book
		const state = this.plugin.player.stateOf(bookPath);
		if (this.shownPlaying !== state.playing) {
			this.shownPlaying = state.playing;
			setIcon(this.playButton, state.playing ? ICONS.audioPause : ICONS.audioPlay);
			setTooltip(this.playButton, state.playing ? TEXTS.playerPause : TEXTS.playerPlay);
		}
		const name = state.file === null ? TEXTS.playerNoFiles : fileTitle(state.file);
		if (this.nameEl.textContent !== name) {
			this.nameEl.setText(name);
			this.nameEl.setAttr("title", name);
		}
		this.timeEl.setText(state.file === null ? "" : `\u00a0· ${timeText(state.second)} / ${timeText(state.length)}`);
		if (!this.dragging) {
			const fraction = state.length ? state.second / state.length : 0;
			this.seekEl.value = String(Math.round(Math.min(1, Math.max(0, fraction)) * SEEK_STEPS));
		}
		this.seekEl.disabled = state.file === null;
		if (this.speedEl.value !== String(state.speed)) this.speedEl.value = String(state.speed);
		// The open Playlist draws again only when something it shows changed (▶, a length, a file).
		if (this.playlist.isOpen && playlistLook(this.plugin, bookPath) !== this.playlistShown) this.playlist.redraw();
		this.clearStatusBar();
	}

	// Where Obsidian's floating status bar covers this bar: room on the right (views/status-bar-room.ts).
	clearStatusBar(): void {
		leaveRoomForStatusBar(this.el, "var(--size-4-2)");
	}

	remove(): void {
		this.playlist.close();
		this.el.remove();
	}
}
