// Ob Reader's own TypeScript types (类型) for the few parts of zip.js that Ob Reader uses
// (src/books/cbz-loader.ts). Not part of zip.js or foliate-js. zip.js is plain (minified) JavaScript,
// so this file tells TypeScript what those parts look like; esbuild still builds zip.js itself.

export function configure(options: { useWebWorkers?: boolean }): void;

export class BlobReader {
	constructor(blob: Blob);
}

// (The two "private" lines only tell TypeScript the two writers apart, so getData's answer is a
// Blob for one and a string for the other.)
export class BlobWriter {
	private readonly writesBlob: true;
	constructor(mimeType?: string);
}

export class TextWriter {
	private readonly writesText: true;
	constructor(encoding?: string);
}

// One file (or folder) inside the zip.
export interface ZipEntry {
	filename: string; // its path inside the zip, "Comic/page07.PNG"
	directory: boolean;
	getData(writer: BlobWriter): Promise<Blob>;
	getData(writer: TextWriter): Promise<string>;
}

export class ZipReader {
	constructor(reader: BlobReader);
	getEntries(): Promise<ZipEntry[]>;
	close(): Promise<void>;
}
