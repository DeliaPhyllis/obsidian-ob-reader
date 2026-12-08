// "Read all pages of this comic" (stage 4 spec §5.1, build step 7): every page not read yet, one
// after another (a queue, 队列), never several at once, so a failure stops it early and nothing
// runs up a bill by surprise. A message shows "Reading pages: 7 of 24" with a Stop button. Pages
// read so far are saved as they come, so Stop (or a failure) loses nothing; running it again
// carries on, because pages already in the Comic text file are skipped (and cost nothing).
// One comic at a time: with Ollama a page takes about 13 s and keeps the graphics card busy.

import { Notice, type TFile } from "obsidian";
import { type PageReading, readComicPages } from "./comic-reading";
import { TEXTS } from "../texts";
import type ObReaderPlugin from "../main";

interface Run {
	comic: TFile;
	stop: boolean;
	pages: number; // the comic's number of pages (known once it's open)
}

export class ReadAllPages {
	private readonly plugin: ObReaderPlugin;
	private running: Run | null = null;

	constructor(plugin: ObReaderPlugin) {
		this.plugin = plugin;
	}

	async start(comic: TFile): Promise<void> {
		if (this.running) {
			new Notice(TEXTS.comicReadAllBusy(this.running.comic.basename));
			return;
		}
		const run: Run = { comic, stop: false, pages: 0 };
		this.running = run;

		// The message stays (0 = no time limit) until the reading ends. Its Stop button:
		const fragment = document.createDocumentFragment();
		const message = fragment.createSpan({ text: TEXTS.comicReadAllStarting });
		const stopButton = fragment.createEl("button", { text: TEXTS.comicReadAllStop, cls: "ob-reader-undo-button" });
		stopButton.addEventListener("click", (event) => {
			// Obsidian closes a message you click on: keep this one, to show "Stopping…".
			event.stopPropagation();
			run.stop = true;
			stopButton.disabled = true;
			message.setText(TEXTS.comicReadAllStopping);
		});
		const notice = new Notice(fragment, 0);
		notice.messageEl.addClass("ob-reader-undo-notice");

		let results: PageReading[] | null = null;
		try {
			results = await readComicPages(this.plugin, comic, (names) => names.map((_, index) => index), {
				beforePage: (number, pages) => {
					run.pages = pages;
					if (!run.stop) message.setText(TEXTS.comicReadAllProgress(number, pages));
				},
				stopped: () => run.stop,
			});
		} catch (error) {
			console.error("Ob Reader couldn't read all pages of the comic", error);
		} finally {
			this.running = null;
			notice.hide();
		}
		new Notice(endMessage(results, run), 0);
	}

	// Ob Reader is stopping (turned off, or reloaded): no new page is started.
	stop(): void {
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
