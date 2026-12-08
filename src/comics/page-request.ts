// Reading a page (stage 4 spec §5): the part that talks to Obsidian, the screen's picture tools and
// the engine. page-reading.ts builds the request and checks the answer (pure, tested).
//
// The key (Gemini) is read from Obsidian's secret storage only at the moment of sending, as Ask AI
// does, and handed straight to the request: never kept, logged or shown. Ollama needs none.

import { type App, arrayBufferToBase64 } from "obsidian";
import type { AskProblem } from "../tools/ask-ai";
import { readKey, sendRequest } from "../tools/ask-ai-request";
import { type ComicReaderSettings, ENGINES, isComicReaderSetUp } from "./engines";
import { type Bubble, buildPageRequest, readPageReply } from "./page-reading";

// Wait at most 60 s for a page (spec §5.3: slowest Gemini page 3.5 s; Ollama's first page, with the
// model loading, up to 31 s).
const TIME_LIMIT_MS = 60 * 1000;
// A picture is made smaller only if a side is over this (spec §5.3, step 1).
const LONGEST_SIDE = 4000;

export interface PictureSize {
	width: number;
	height: number;
}

export type PageResult =
	| { ok: true; bubbles: Bubble[]; size: PictureSize | null }
	| { ok: false; problem: AskProblem };

// Is Comics in the Reader set up? Obsidian gives only the NAMES of the secrets here, never a key.
export function comicReaderReady(app: App, settings: ComicReaderSettings): boolean {
	return isComicReaderSetUp(settings, app.secretStorage.listSecrets());
}

// Read one page's picture. Never throws: every failure comes back as a problem.
export async function readPicture(app: App, settings: ComicReaderSettings, picture: Blob): Promise<PageResult> {
	if (!comicReaderReady(app, settings)) return { ok: false, problem: { kind: "not-set-up" } };
	const key = readKey(app, settings.secretName);
	if (key === null && ENGINES[settings.engine].needsKey) return { ok: false, problem: { kind: "not-set-up" } };

	let prepared: { address: string; size: PictureSize | null };
	try {
		prepared = await preparePicture(picture);
	} catch (error) {
		console.warn("Ob Reader couldn't prepare the page's picture", error);
		return { ok: false, problem: { kind: "strange-reply" } };
	}
	const sent = await sendRequest(buildPageRequest(settings, key, prepared.address), TIME_LIMIT_MS);
	if ("problem" in sent) return { ok: false, problem: sent.problem };
	const reply = readPageReply(sent.status, sent.body, ENGINES[settings.engine].boxOrder);
	return reply.ok ? { ok: true, bubbles: reply.bubbles, size: prepared.size } : reply;
}

// The picture as a data: address (base64), made smaller first only when a side is over 4,000 px.
// "size": the picture's own size (null: the computer can't draw it, then it's sent as it is).
async function preparePicture(picture: Blob): Promise<{ address: string; size: PictureSize | null }> {
	let bitmap: ImageBitmap | null = null;
	try {
		bitmap = await createImageBitmap(picture);
	} catch {
		// An SVG page, or a kind of picture the computer can't draw: sent as it is.
	}
	if (!bitmap) return { address: await dataAddress(picture), size: null };
	const size = { width: bitmap.width, height: bitmap.height };
	const scale = LONGEST_SIDE / Math.max(size.width, size.height);
	if (scale >= 1) {
		bitmap.close();
		return { address: await dataAddress(picture), size };
	}
	const canvas = new OffscreenCanvas(Math.round(size.width * scale), Math.round(size.height * scale));
	canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	bitmap.close();
	const smaller = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.92 });
	return { address: await dataAddress(smaller), size };
}

async function dataAddress(picture: Blob): Promise<string> {
	const type = picture.type === "" ? "image/jpeg" : picture.type;
	return `data:${type};base64,${arrayBufferToBase64(await picture.arrayBuffer())}`;
}

// The Test button's picture (spec §4): two white speech bubbles with black capitals, drawn here,
// so Ob Reader needs no picture file. A good engine reads 2 Bubbles.
export async function testPicture(): Promise<Blob> {
	const canvas = new OffscreenCanvas(800, 600);
	const draw = canvas.getContext("2d");
	if (!draw) throw new Error("No 2D drawing");
	draw.fillStyle = "#e8c070";
	draw.fillRect(0, 0, 800, 600);
	const bubble = (x: number, y: number, lines: string[]) => {
		draw.fillStyle = "#ffffff";
		draw.strokeStyle = "#000000";
		draw.lineWidth = 4;
		draw.beginPath();
		draw.ellipse(x, y, 230, 90, 0, 0, Math.PI * 2);
		draw.fill();
		draw.stroke();
		draw.fillStyle = "#000000";
		draw.font = "bold 34px sans-serif";
		draw.textAlign = "center";
		lines.forEach((line, i) => draw.fillText(line, x, y - 8 + i * 40));
	};
	bubble(270, 140, ["WHERE ARE YOU", "GOING, PAL?"]);
	bubble(530, 430, ["HOME. IT'S", "LATE!"]);
	return canvas.convertToBlob({ type: "image/png" });
}
