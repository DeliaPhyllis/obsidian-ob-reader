// Reading a page (stage 4 spec §5): the part that talks to Obsidian, the screen's picture tools and
// the engine. page-reading.ts builds the request and checks the answer (pure, tested).
//
// The key (Gemini) is read from Obsidian's secret storage only at the moment of sending, as Ask AI
// does, and handed straight to the request: never kept, logged or shown. Ollama needs none; for
// Other it is optional.

import { type App, arrayBufferToBase64 } from "obsidian";
import { readKey, sendRequest } from "../tools/ask-ai-request";
import type { AskProblem, AskRequest } from "../tools/ask-ai";
import { type ComicReaderSettings, engineFacts, isComicReaderSetUp } from "./engines";
import { type Bubble, type ComicProblem, buildPageRequest, engineProblem, readPageReply } from "./page-reading";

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
	| { ok: false; problem: ComicProblem };

// Is Comics in the Reader set up? Obsidian gives only the NAMES of the secrets here, never a key.
export function comicReaderReady(app: App, settings: ComicReaderSettings): boolean {
	return isComicReaderSetUp(settings, app.secretStorage.listSecrets());
}

// Read one page's picture. Never throws: every failure comes back as a problem.
// "languageName" (stage 11 step 6): the comic's language for the prompt ("English", "German").
export async function readPicture(app: App, settings: ComicReaderSettings, picture: Blob, languageName: string): Promise<PageResult> {
	const facts = engineFacts(settings);
	const sent = await sendPicture(
		app,
		settings,
		picture,
		(key, address) => buildPageRequest(settings, key, address, languageName),
		(status, body) => readPageReply(status, body, facts.boxOrder),
	);
	return sent.ok ? { ok: true, bubbles: sent.value.bubbles, size: sent.size } : sent;
}

// Send a picture to the engine in Settings → Comics in the Reader and read its answer (stage 4.7:
// shared by comics and Page text). "build" makes the request from the key and the picture's data:
// address; "read" checks the answer. Never throws: every failure comes back as a problem.
export async function sendPicture<T>(
	app: App,
	settings: ComicReaderSettings,
	picture: Blob,
	build: (key: string | null, address: string) => AskRequest,
	read: (status: number, body: string) => ({ ok: true } & T) | { ok: false; problem: AskProblem },
): Promise<{ ok: true; value: T; size: PictureSize | null } | { ok: false; problem: ComicProblem }> {
	if (!comicReaderReady(app, settings)) return { ok: false, problem: { kind: "not-set-up" } };
	const facts = engineFacts(settings);
	const key = readKey(app, settings.secretName);
	if (key === null && facts.needsKey) return { ok: false, problem: { kind: "not-set-up" } };

	let prepared: { address: string; size: PictureSize | null };
	try {
		prepared = await preparePicture(picture);
	} catch (error) {
		console.warn("Ob Reader couldn't prepare the page's picture", error);
		return { ok: false, problem: { kind: "strange-reply" } };
	}
	const sent = await sendRequest(build(key, prepared.address), TIME_LIMIT_MS);
	if ("problem" in sent) return { ok: false, problem: engineProblem(sent.problem, settings) };
	const reply = read(sent.status, sent.body);
	if (!reply.ok) return { ok: false, problem: engineProblem(reply.problem, settings) };
	return { ok: true, value: reply, size: prepared.size };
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
// It is as big as a comic page (2,000 × 3,000), so it costs a local model as much room as a real
// page (about 4,000 tokens; an 800 × 600 picture took only about 400). Then Test says "context too
// small" whenever real pages would (step 2.5, found on the human's PC).
export async function testPicture(): Promise<Blob> {
	const canvas = new OffscreenCanvas(2000, 3000);
	const draw = canvas.getContext("2d");
	if (!draw) throw new Error("No 2D drawing");
	draw.fillStyle = "#e8c070";
	draw.fillRect(0, 0, 2000, 3000);
	const bubble = (x: number, y: number, lines: string[]) => {
		draw.fillStyle = "#ffffff";
		draw.strokeStyle = "#000000";
		draw.lineWidth = 10;
		draw.beginPath();
		draw.ellipse(x, y, 575, 225, 0, 0, Math.PI * 2);
		draw.fill();
		draw.stroke();
		draw.fillStyle = "#000000";
		draw.font = "bold 85px sans-serif";
		draw.textAlign = "center";
		lines.forEach((line, i) => draw.fillText(line, x, y - 20 + i * 100));
	};
	bubble(700, 700, ["WHERE ARE YOU", "GOING, PAL?"]);
	bubble(1300, 2200, ["HOME. IT'S", "LATE!"]);
	return canvas.convertToBlob({ type: "image/png" });
}
