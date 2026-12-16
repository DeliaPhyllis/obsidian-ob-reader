// A CBZ file read by pieces (分块读取) from the disk (release 1.8.1, spec §2.2), with no Obsidian,
// so it can be tested (tests/cbz-file-reader.test.ts).
//
// Before 1.8.1 a comic was read whole into memory (about 3,000 MB for a 1.48 GB comic). Now the file
// stays open on the disk (a "file handle", 文件句柄, from Node's fs), and zip.js asks this reader for
// only the bytes it needs: the list of files at the end of the zip, then one picture at a time.
//
// zip.js takes any object with these three things (its own BlobReader has the same shape):
// - size: the file's size in bytes;
// - readUint8Array(offset, length): those bytes;
// - readable: a stream (流) of bytes, used to take one file out of the zip. zip.js sets the stream's
//   offset and size first, then reads it piece by piece (the same as zip.js's own readers do).

import * as fs from "fs";

// zip.js's piece size when it doesn't say one (64 KB).
const DEFAULT_CHUNK = 65536;

// The stream zip.js gets: zip.js sets where its part of the file starts, and how long it is.
type PartStream = ReadableStream<Uint8Array> & { offset?: number; size?: number };

export class CbzFileReader {
	readonly size: number;
	chunkSize = DEFAULT_CHUNK; // zip.js sets this after opening
	private readonly handle: fs.promises.FileHandle;
	private closed: Promise<void> | null = null;

	private constructor(handle: fs.promises.FileHandle, size: number) {
		this.handle = handle;
		this.size = size;
	}

	// Open a file by its full path on the disk (read only). Node opens it so that Windows still lets
	// you rename or move it while it's open.
	static async open(path: string): Promise<CbzFileReader> {
		const handle = await fs.promises.open(path, "r");
		try {
			const { size } = await handle.stat();
			return new CbzFileReader(handle, size);
		} catch (error) {
			await handle.close();
			throw error;
		}
	}

	// `length` bytes from `offset`; fewer at the end of the file, none after it.
	async readUint8Array(offset: number, length: number): Promise<Uint8Array> {
		const wanted = Math.max(0, Math.min(length, this.size - offset));
		const bytes = new Uint8Array(wanted);
		let done = 0;
		// One read may give fewer bytes than asked: read on until all are there or the file ends.
		while (done < wanted) {
			const { bytesRead } = await this.handle.read(bytes, done, wanted - done, offset + done);
			if (bytesRead === 0) break;
			done += bytesRead;
		}
		return done === wanted ? bytes : bytes.subarray(0, done);
	}

	// The stream zip.js reads one file out of the zip with (the same rules as zip.js's own readers).
	get readable(): ReadableStream<Uint8Array> {
		const chunk = this.chunkSize;
		let read = 0; // how far into its part the stream is
		const stream: PartStream = new ReadableStream<Uint8Array>({
			pull: async (controller) => {
				const { offset = 0, size } = stream;
				const length = size === undefined ? chunk : Math.min(chunk, size - read);
				const bytes = await this.readUint8Array(offset + read, length);
				controller.enqueue(bytes);
				const ended = size === undefined ? bytes.length === 0 && length > 0 : read + chunk > size;
				if (ended) controller.close();
				else read += chunk;
			},
		});
		return stream;
	}

	// Close the file. Twice is fine: it's closed once.
	close(): Promise<void> {
		this.closed ??= this.handle.close().catch((error) => console.warn("Ob Reader couldn't close a comic file", error));
		return this.closed;
	}
}
