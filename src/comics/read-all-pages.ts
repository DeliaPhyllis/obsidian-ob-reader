// "Read all pages of this comic" (stage 4 spec §5.1, build step 7): every page not read yet, one
// after another (a queue, 队列), never several at once, so a failure stops it early and nothing
// runs up a bill by surprise. A message shows "Reading pages: 7 of 24" with a Stop button. Pages
// read so far are saved as they come, so Stop (or a failure) loses nothing; running it again
// carries on, because pages already in the Comic text file are skipped (and cost nothing).
// One comic at a time: with Ollama a page takes about 13 s and keeps the graphics card busy.

import { Notice, type TFile } from "obsidian";
import { type PageReading, readComicPages } from "./comic-reading";
import { pageOf } from "./comic-text";
import { readAllOrder } from "./read-when";
import { TEXTS } from "../texts";
import type ObReaderPlugin from "../main";

interface Run {
	comic: TFile;
	stop: boolean;
	pages: number; // the comic's number of pages (known once it's open)
}

// Stage 4.1, step 1 (spec §3, §4): how a reading is started.
export interface ReadAllOptions {
	first?: number; // this page (from 0) first: the one on screen, so it shows soonest
	// "The whole comic when I open it": only the unread pages are looked at; when none is left, no
	// message at all; and while another comic is being read, this one waits for it.
	quiet?: boolean;
	stillWanted?: () => boolean; // a waiting reading starts only if this says yes (the comic is still open)
	onPage?: (reading: PageReading) => void; // each page done (the Reader shows the page on screen)
}

export class ReadAllPages {
	private readonly plugin: ObReaderPlugin;
	private running: Run | null = null;
	// Stage 4.1: a quiet reading asked for while another comic is read; the newest one only.
	private waiting: { comic: TFile; options: ReadAllOptions } | null = null;

	constructor(plugin: ObReaderPlugin) {
		this.plugin = plugin;
	}

	async start(comic: TFile, options: ReadAllOptions = {}): Promise<void> {
		if (this.running) {
			if (options.quiet) this.waiting = { comic, options };
			else new Notice(TEXTS.comicReadAllBusy(this.running.comic.basename));
			return;
		}
		const run: Run = { comic, stop: false, pages: 0 };
		this.running = run;

		// The message stays (0 = no time limit) until the reading ends. Its Stop button. A quiet
		// reading shows it only when a page is really read.
		const shown: { notice?: Notice; message?: HTMLElement } = {};
		const showMessage = (text: string) => {
			if (!shown.notice) {
				const fragment = document.createDocumentFragment();
				const span = fragment.createSpan();
				const stopButton = fragment.createEl("button", { text: TEXTS.comicReadAllStop, cls: "ob-reader-undo-button" });
				stopButton.addEventListener("click", (event) => {
					// Obsidian closes a message you click on: keep this one, to show "Stopping…".
					event.stopPropagation();
					run.stop = true;
					stopButton.disabled = true;
					span.setText(TEXTS.comicReadAllStopping);
				});
				shown.notice = new Notice(fragment, 0);
				shown.notice.messageEl.addClass("ob-reader-undo-notice");
				shown.message = span;
			}
			if (!run.stop) shown.message?.setText(text);
		};
		if (!options.quiet) showMessage(TEXTS.comicReadAllStarting);

		// Which pages: all of them in reading order (the one on screen first); a quiet reading skips
		// the pages already in the Comic text file, so it says nothing about them.
		const choose = (names: readonly string[]) => {
			const order = readAllOrder(names.length, options.first);
			if (!options.quiet) return order;
			const saved = this.plugin.comicTexts.load(comic.path, comic.basename);
			return order.filter((index) => !pageOf(saved, names[index] ?? ""));
		};

		let results: PageReading[] | null = null;
		try {
			results = await readComicPages(this.plugin, comic, choose, {
				beforePage: (number, pages) => {
					run.pages = pages;
					showMessage(TEXTS.comicReadAllProgress(number, pages));
				},
				stopped: () => run.stop,
				afterPage: options.onPage,
			});
		} catch (error) {
			console.error("Ob Reader couldn't read all pages of the comic", error);
		} finally {
			this.running = null;
			shown.notice?.hide();
		}
		// Nothing was left to read in a quiet reading: no message (it would show every time).
		if (!(options.quiet && results?.length === 0)) new Notice(endMessage(results, run), 0);

		const next = this.waiting;
		this.waiting = null;
		if (next && (next.options.stillWanted?.() ?? true)) void this.start(next.comic, next.options);
	}

	// Ob Reader is stopping (turned off, or reloaded): no new page is started, nothing waits.
	stop(): void {
		this.waiting = null;
		if (this.running) this.running.stop = true;
	}
}

// The last message: how many pages were read, and why it ended.
function endMessage(results: PageReading[] | null, run: Run): string {
	if (results === null) return TEXTS.comicReadAllNotOpened;
	const read = results.filter((one) => one.kind === "read").length;
	const already = results.filter((one) => one.kind === "already").length;
	const last = results[results.length - 1];
	if (last?.kind === "failed") return TEXTS.comicReadAllFailed(read, TEXTS.comicProblem(last.problem));
	if (last?.kind === "not-saved") return TEXTS.comicPageNotSaved;
	// Every page is looked at in turn, so fewer results than pages = it stopped before the end.
	if (run.stop && (run.pages === 0 || results.length < run.pages)) return TEXTS.comicReadAllStopped(read, already);
	return TEXTS.comicReadAllDone(read, already);
}
