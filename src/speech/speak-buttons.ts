// The 🔊 buttons of one place (stage 5 step 1, spec §2.1): the Word card, and later the Vocabulary
// page's rows. A place makes one SpeakButtons, adds a button for each thing that can be read, and
// calls clear() before it draws itself again and when it closes. Each button follows the one speaker
// (speech/read-aloud.ts) by itself: accent color while it speaks, grey without a voice.

import { Notice, setIcon, setTooltip } from "obsidian";
import type ObReaderPlugin from "../main";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";
import type { Speech } from "./speech-rules";

export class SpeakButtons {
	private buttons: { el: HTMLElement; speech: Speech; help: string }[] = [];
	private stopListening: (() => void) | null = null;

	constructor(private readonly plugin: ObReaderPlugin) {}

	// Draw a 🔊 in "parent". "help": its tooltip while it's ready ("Read the Word aloud").
	add(parent: HTMLElement, speech: Speech, help: string): void {
		const el = parent.createEl("button", { cls: "clickable-icon ob-reader-speak" });
		setIcon(el, ICONS.readAloud);
		const button = { el, speech, help };
		this.buttons.push(button);
		this.show(button);
		el.addEventListener("click", () => {
			// Grey, but not "disabled" (as ✨): a click says how to add a voice.
			if (this.plugin.readAloud.stateOf(speech) === "no-voice") {
				new Notice(this.plugin.noVoiceHelp(speech.language), this.plugin.settings.undoSeconds * 1000);
			} else this.plugin.readAloud.toggle(speech);
		});
		this.stopListening ??= this.plugin.readAloud.listen(() => this.buttons.forEach((each) => this.show(each)));
	}

	// The place is drawn again, or closes: forget the buttons. (A sound goes on to its end.)
	clear(): void {
		this.buttons = [];
		this.stopListening?.();
		this.stopListening = null;
	}

	private show({ el, speech, help }: { el: HTMLElement; speech: Speech; help: string }): void {
		const state = this.plugin.readAloud.stateOf(speech);
		el.toggleClass("is-speaking", state === "speaking");
		el.toggleClass("has-no-voice", state === "no-voice");
		el.setAttr("aria-disabled", String(state === "no-voice"));
		if (state === "no-voice") setTooltip(el, this.plugin.noVoiceHelp(speech.language));
		else setTooltip(el, state === "speaking" ? TEXTS.readAloudStop : help, { delay: 600 });
	}
}
