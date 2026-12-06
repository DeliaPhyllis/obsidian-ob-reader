// Every button and message text Ob Reader shows comes through here (spec §1, §17).
//
// Stage 3.5 (spec §2): there are two text sets (文本集), one per interface language (界面语言):
// texts/en.ts (English) and texts/zh.ts (简体中文). The rest of the code still writes
// TEXTS.something, as before: TEXTS points at the chosen set. It's chosen ONCE, when Ob Reader
// starts, right after data.json is read (main.ts, useTextSet), before any view, command or ribbon
// icon is made. A change in Settings shows after a restart.
//
// Load order (加载顺序): a file's top-level lines run when the file is first loaded, which is
// before onload reads data.json. So no file may copy a text at its top level (it would stay
// English); texts are read when they're used, inside functions.
//
// This file has no Obsidian in it, so the tests can check it (tests/texts.test.ts).
import { EN, type Texts } from "./texts/en.ts";
import { ZH } from "./texts/zh.ts";

export type { Texts };

// The interface languages Ob Reader has a text set for.
export type InterfaceLanguage = "en" | "zh";
// The setting in data.json (spec §14): "obsidian" = Follow Obsidian (at first).
export type InterfaceSetting = "obsidian" | InterfaceLanguage;

export const TEXT_SETS: Record<InterfaceLanguage, Texts> = { en: EN, zh: ZH };

// Each language's own name, the same in every text set (the drop-down's lines).
export const INTERFACE_LANGUAGE_NAMES: Record<InterfaceLanguage, string> = { en: "English", zh: "简体中文" };

// What data.json says → a good setting. Missing or unknown → Follow Obsidian (spec §14).
export function interfaceSettingFrom(saved: unknown): InterfaceSetting {
	return saved === "en" || saved === "zh" ? saved : "obsidian";
}

// The setting + Obsidian's own language (getLanguage(): "en", "zh", "zh-TW", "de" …) → the text set
// to use (spec §2.1). Follow Obsidian: a code starting with "zh" → 简体中文 (Traditional Chinese
// too: closer than English for its readers); every other code → English.
export function interfaceLanguageOf(setting: InterfaceSetting, obsidianLanguage: string): InterfaceLanguage {
	if (setting !== "obsidian") return setting;
	return /^zh\b/i.test(obsidianLanguage) ? "zh" : "en";
}

// The chosen text set. English until useTextSet runs (and in the tests).
export let TEXTS: Texts = EN;

// Choose the text set. Only main.ts's onload calls this, once, right after data.json is read.
export function useTextSet(language: InterfaceLanguage): void {
	TEXTS = TEXT_SETS[language];
}
