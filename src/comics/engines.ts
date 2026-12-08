// Comics in the Reader (stage 4, spec §4, §13, §18): the engines that read a page, and the
// settings in data.json. No Obsidian here, so it can be tested (tests/comic-engines.test.ts).
//
// An engine (识别引擎) is who reads the page's text: Gemini at Google, or a small model on your own
// computer through Ollama (the human's decision, 2026-12-07), or any other OpenAI-style service you
// type in (stage 4.1). Everything that differs between them is one row in ENGINES. The request, the
// answer check and Settings read the row through engineFacts, so the rest of the code has no
// "if Gemini … else …", and another engine later is one more row.

import { type ReadWhen, readWhenFrom } from "./read-when.ts";

export type EngineId = "gemini" | "ollama" | "other";
export const ENGINE_IDS: readonly EngineId[] = ["gemini", "ollama", "other"];

// How a model writes a box: "y-x" = [ymin, xmin, ymax, xmax] (Gemini, and what the prompt asks for),
// "x-y" = [xmin, ymin, xmax, ymax] (Qwen's own trained order, step 1.5). Both on a 0–1000 scale.
export type BoxOrder = "y-x" | "x-y";
const BOX_ORDERS: readonly BoxOrder[] = ["y-x", "x-y"];

// How the answer's shape is asked for (stage 4.1 spec §5): "schema" = a JSON schema (JSON 结构定义,
// Gemini and Ollama); "object" = only "give a JSON object", with the shape shown in the prompt (for
// services such as DeepSeek that have no JSON schema).
export type AnswerShape = "schema" | "object";
const ANSWER_SHAPES: readonly AnswerShape[] = ["schema", "object"];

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
	// Stage 4.1: any other OpenAI-style service that reads pictures. You type its address and model;
	// the Key may stay empty. Its box order comes from Settings (engineFacts). Not tested or tuned
	// (the human's choice): no extra values in the request.
	other: {
		address: "",
		model: "",
		needsKey: false,
		runsHere: false,
		extra: {},
		boxOrder: "y-x",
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
	// Stage 4.1: used only by the Other engine, kept when you switch to another engine and back.
	boxOrder: BoxOrder; // "y-x" at first
	answerShape: AnswerShape; // "schema" at first
}

// The facts the request and the answer check use: the engine's row, with Other's two choices from
// Settings in place of the row's (stage 4.1 spec §5). Gemini and Ollama always get a JSON schema.
export function engineFacts(settings: ComicReaderSettings): Engine & { answerShape: AnswerShape } {
	const row = ENGINES[settings.engine];
	return settings.engine === "other"
		? { ...row, boxOrder: settings.boxOrder, answerShape: settings.answerShape }
		: { ...row, answerShape: "schema" };
}

// At first: Gemini, filled in, no key picked yet.
export function defaultComicReader(engine: EngineId = "gemini"): ComicReaderSettings {
	return {
		engine,
		apiAddress: ENGINES[engine].address,
		model: ENGINES[engine].model,
		secretName: "",
		readWhen: "click",
		boxOrder: "y-x",
		answerShape: "schema",
	};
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
		boxOrder: BOX_ORDERS.find((order) => order === data.boxOrder) ?? "y-x",
		answerShape: ANSWER_SHAPES.find((shape) => shape === data.answerShape) ?? "schema",
	};
}

// Picking another engine fills in its address and model (Other: empty, for you to type). When a
// page is read, and Other's Box order and Answer shape stay as they were. The Key stays too, except
// for Other: it is emptied, so a Gemini key is never sent to a service you typed in by mistake
// (the human's choice in stage 4.1 step 2).
export function withEngine(settings: ComicReaderSettings, engine: EngineId): ComicReaderSettings {
	const secretName = engine === "other" ? "" : settings.secretName;
	return { ...settings, engine, apiAddress: ENGINES[engine].address, model: ENGINES[engine].model, secretName };
}

// Is Comics in the Reader set up? Address and model filled in; for an engine that needs one, a key
// picked; and a picked key must exist in Obsidian's secret storage (only the NAMES are asked for).
// One rule for every engine (stage 4.1 spec §5: "if a Key is picked, it exists").
export function isComicReaderSetUp(settings: ComicReaderSettings, secretNames: readonly string[]): boolean {
	if (settings.apiAddress === "" || settings.model === "") return false;
	if (settings.secretName === "") return !engineFacts(settings).needsKey;
	return secretNames.includes(settings.secretName);
}
