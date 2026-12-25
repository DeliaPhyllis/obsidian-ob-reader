// The 🔊 buttons of one place (stage 5 step 1, spec §2.1): the Word card, and (step 3) the Vocabulary
// page's rows. A place makes one SpeakButtons, adds a button for each thing that can be read, and
// calls clear() before it draws itself again and when it closes. Each button follows the one speaker
// (speech/read-aloud.ts) by itself: accent color while it speaks, grey without a voice.

import { Notice, setIcon, setTooltip } from "obsidian";
import type ObReaderPlugin from "../main";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";
import type { SpeakState } from "./read-aloud";
import type { Speech } from "./speech-rules";

interface SpeakButton {
	el: HTMLElement;
	speech: Speech;
	help: string;
	state: SpeakState | null; // how it looks now; null: not shown yet
}

export class SpeakButtons {
	private buttons: SpeakButton[] = [];
	private stopListening: (() => void) | null = null;

	constructor(private readonly plugin: ObReaderPlugin) {}

	// Draw a 🔊 in "parent". "help": its tooltip while it's ready ("Read the Word aloud").
	add(parent: HTMLElement, speech: Speech, help: string): void {
		const el = parent.createEl("button", { cls: "clickable-icon ob-reader-speak" });
		setIcon(el, ICONS.readAloud);
		const button: SpeakButton = { el, speech, help, state: null };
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

	private show(button: SpeakButton): void {
		const { el, speech, help } = button;
		const state = this.plugin.readAloud.stateOf(speech);
		if (state === button.state) return; // a long list has hundreds, and only one or two change
		button.state = state;
		el.toggleClass("is-speaking", state === "speaking");
		el.toggleClass("has-no-voice", state === "no-voice");
		el.setAttr("aria-disabled", String(state === "no-voice"));
		if (state === "no-voice") setTooltip(el, this.plugin.noVoiceHelp(speech.language));
		else setTooltip(el, state === "speaking" ? TEXTS.readAloudStop : help, { delay: 600 });
	}
}
