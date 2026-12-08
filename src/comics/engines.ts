// Comics in the Reader (stage 4, spec §4, §13, §18): the engines that read a page, and the
// settings in data.json. No Obsidian here, so it can be tested (tests/comic-engines.test.ts).
//
// An engine (识别引擎) is who reads the page's text: Gemini at Google, or a small model on your own
// computer through Ollama (the human's decision, 2026-12-07). Everything that differs between them
// is one row in ENGINES. The request, the answer check and Settings read the row, so the rest of
// the code has no "if Gemini … else …", and another engine later is one more row.

import { type ReadWhen, readWhenFrom } from "./read-when.ts";

export type EngineId = "gemini" | "ollama";
export const ENGINE_IDS: readonly EngineId[] = ["gemini", "ollama"];

// How a model writes a box: "y-x" = [ymin, xmin, ymax, xmax] (Gemini, and what the prompt asks for),
// "x-y" = [xmin, ymin, xmax, ymax] (Qwen's own trained order, step 1.5). Both on a 0–1000 scale.
export type BoxOrder = "y-x" | "x-y";

export interface Engine {
	address: string; // filled in when you pick the engine
	model: string; // filled in when you pick the engine
	needsKey: boolean; // false: the Key may stay empty (and no key is sent)
	// true: the engine is a program on this computer (Ollama, at a localhost address = 本机地址), so
	// "no answer" means it isn't running, and a missing model is fetched with "ollama pull".
	runsHere: boolean;
	extra: Readonly<Record<string, unknown>>; // extra values in the request
	boxOrder: BoxOrder;
}

export const ENGINES: Readonly<Record<EngineId, Engine>> = {
	// Step 1's winner: "low" thinking ("minimal" mixed up the Bubble order).
	gemini: {
		address: "https://generativelanguage.googleapis.com/v1beta/openai/",
		model: "gemini-3.5-flash-lite",
		needsKey: true,
		runsHere: false,
		extra: { reasoning_effort: "low" },
		boxOrder: "y-x",
	},
	// Step 1.5: the instruct model (never "qwen3-vl:4b", the thinking one: minutes a page).
	// reasoning_effort "none" switches Qwen3.5's thinking off. Ollama's OpenAI-style address ignores
	// its own "think: false" (checked in step 2.5: Qwen3.5 still thought, 10+ minutes on a page);
	// step 1.5's script sent both, so both are sent here. temperature 0 = always the most likely answer.
	ollama: {
		address: "http://localhost:11434/v1/",
		model: "qwen3-vl:4b-instruct",
		needsKey: false,
		runsHere: true,
		extra: { reasoning_effort: "none", think: false, temperature: 0 },
		boxOrder: "x-y",
	},
};

// Settings → Comics in the Reader, as kept in data.json ("comics.reader"). Only the secret's NAME
// is kept here ("gemini"); the key itself is in Obsidian's secret storage, outside the vault.
export interface ComicReaderSettings {
	engine: EngineId;
	apiAddress: string;
	model: string;
	secretName: string; // may be empty (always fine for Ollama)
	readWhen: ReadWhen; // stage 4.1: when a page is read (read-when.ts); "click" at first
}

// At first: Gemini, filled in, no key picked yet.
export function defaultComicReader(engine: EngineId = "gemini"): ComicReaderSettings {
	return { engine, apiAddress: ENGINES[engine].address, model: ENGINES[engine].model, secretName: "", readWhen: "click" };
}

// Whatever is in data.json → good settings. Missing or broken → the default. An empty address or
// model stays empty (you emptied the box); only a missing one gets the engine's.
export function comicReaderFrom(saved: unknown): ComicReaderSettings {
	if (typeof saved !== "object" || saved === null) return defaultComicReader();
	const data = saved as Partial<Record<keyof ComicReaderSettings, unknown>>;
	const engine = ENGINE_IDS.find((id) => id === data.engine) ?? "gemini";
	const text = (value: unknown, otherwise: string) => (typeof value === "string" ? value.trim() : otherwise);
	return {
		engine,
		apiAddress: text(data.apiAddress, ENGINES[engine].address),
		model: text(data.model, ENGINES[engine].model),
		secretName: text(data.secretName, ""),
		readWhen: readWhenFrom(data.readWhen),
	};
}

// Picking another engine fills in its address and model; the Key (and When a page is read) stays as it was.
export function withEngine(settings: ComicReaderSettings, engine: EngineId): ComicReaderSettings {
	return { ...settings, engine, apiAddress: ENGINES[engine].address, model: ENGINES[engine].model };
}

// Is Comics in the Reader set up? Address and model filled in, and, for an engine that needs one,
// a key picked that exists in Obsidian's secret storage (only the NAMES are asked for).
export function isComicReaderSetUp(settings: ComicReaderSettings, secretNames: readonly string[]): boolean {
	if (settings.apiAddress === "" || settings.model === "") return false;
	if (!ENGINES[settings.engine].needsKey) return true;
	return settings.secretName !== "" && secretNames.includes(settings.secretName);
}
