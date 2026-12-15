// Groups' boxes (stage 4.8 step 6, the human's change: WeChat Read's folders).
//
// "Move to group…" (the card's menu, and Change… in Book details): Obsidian's own suggest box.
//
//   ┌──────────────────────────────────────────┐
//   │ [Type a new group name, or pick one…   ] │
//   │ 📁 Reading list                          │ ← the groups there are now, A–Z (✓ on the book's)
//   │ 📁 Writing                             ✓ │
//   │ ⊟ Take out of its group                  │ ← only when the book is in one
//   └──────────────────────────────────────────┘
//
// Typing shows the groups with those letters, and "New group “…”" when no group has that name.
//
// "Rename group…" (a Group card's menu): a small box with the name; Enter or OK saves. A name another
// group has already: the books join that group. Empty: nothing changes (Ungroup is its own line).

import { type App, Modal, SuggestModal, setIcon } from "obsidian";
import type ObReaderPlugin from "../main";
import { groupNameFrom, sameGroup } from "./shelf";
import { ICONS } from "../icons";
import { TEXTS } from "../texts";

type GroupChoice = { kind: "group"; name: string } | { kind: "new"; name: string } | { kind: "leave" };

// "done": called after a choice is saved (Book details draws its Group line again).
export function openMoveToGroup(plugin: ObReaderPlugin, path: string, done?: () => void): void {
	new MoveToGroupModal(plugin, path, done).open();
}

class MoveToGroupModal extends SuggestModal<GroupChoice> {
	private readonly current: string | null;

	constructor(
		private readonly plugin: ObReaderPlugin,
		private readonly path: string,
		private readonly done?: () => void,
	) {
		super(plugin.app);
		this.current = plugin.fileRecords.groupOf(path);
		this.setPlaceholder(TEXTS.groupPlaceholder);
		this.emptyStateText = "";
	}

	getSuggestions(query: string): GroupChoice[] {
		const typed = groupNameFrom(query);
		const wanted = typed.toLowerCase();
		const groups = this.plugin.fileRecords.shelfGroups();
		const choices: GroupChoice[] = groups
			.filter((name) => name.toLowerCase().includes(wanted))
			.map((name) => ({ kind: "group", name }));
		if (typed !== "" && !groups.some((name) => sameGroup(name, typed))) choices.push({ kind: "new", name: typed });
		if (typed === "" && this.current !== null) choices.push({ kind: "leave" });
		return choices;
	}

	renderSuggestion(choice: GroupChoice, el: HTMLElement): void {
		el.addClass("ob-reader-group-choice");
		const icon = el.createSpan({ cls: "ob-reader-group-choice-icon" });
		setIcon(icon, choice.kind === "group" ? ICONS.group : choice.kind === "new" ? ICONS.groupNew : ICONS.groupLeave);
		const text = choice.kind === "group" ? choice.name : choice.kind === "new" ? TEXTS.newGroup(choice.name) : TEXTS.leaveGroup;
		el.createSpan({ cls: "ob-reader-group-choice-name", text });
		if (choice.kind === "group" && this.current !== null && sameGroup(choice.name, this.current)) {
			setIcon(el.createSpan({ cls: "ob-reader-group-choice-check" }), ICONS.finished);
		}
	}

	onChooseSuggestion(choice: GroupChoice): void {
		this.plugin.fileRecords.setGroup(this.path, choice.kind === "leave" ? null : choice.name);
		this.done?.();
	}
}

// "Rename group…" on a Group card.
export function openRenameGroup(app: App, plugin: ObReaderPlugin, name: string): void {
	new RenameGroupModal(app, plugin, name).open();
}

class RenameGroupModal extends Modal {
	constructor(
		app: App,
		private readonly plugin: ObReaderPlugin,
		private readonly name: string,
	) {
		super(app);
	}

	onOpen(): void {
		this.setTitle(TEXTS.renameGroupTitle);
		const input = this.contentEl.createEl("input", { type: "text", cls: "ob-reader-group-rename", attr: { spellcheck: "false" } });
		input.value = this.name;
		const save = () => {
			const to = groupNameFrom(input.value);
			if (to !== "" && to !== this.name) this.plugin.fileRecords.renameGroup(this.name, to);
			this.close();
		};
		input.addEventListener("keydown", (event) => {
			if (event.key === "Enter" && !event.isComposing) {
				event.preventDefault();
				save();
			}
		});
		const buttons = this.contentEl.createDiv({ cls: "modal-button-container" });
		buttons.createEl("button", { cls: "mod-cta", text: TEXTS.ok }).addEventListener("click", save);
		window.setTimeout(() => input.select(), 0);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
