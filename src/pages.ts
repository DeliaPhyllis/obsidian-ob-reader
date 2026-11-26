// Pages: cut a Text's blocks into Pages (spec §3.1).
//
// Rules:
// - A Page always ends where a paragraph (or heading, or list item) ends.
// - Each Page has about the chosen number of Words. A very long paragraph makes a longer Page.
// - A Page never ends right after a heading: the heading stays with the paragraph under it.
//
// Like tokenizer.ts, this file knows nothing about Obsidian, so it can be tested on its own.

// What the page cutter needs to know about each block.
export interface BlockSize {
	words: number; // how many Words the block has
	isHeading: boolean;
}

// Returns where each Page starts: the number of its first block (0 = the first block).
// Example: [0, 3, 7] means Page 1 is blocks 0–2, Page 2 is blocks 3–6, Page 3 is block 7 to the end.
// wordsPerPage = null means "No pages": everything on one Page.
export function splitIntoPages(blocks: BlockSize[], wordsPerPage: number | null): number[] {
	const starts = [0];
	if (wordsPerPage === null) return starts;

	let pageStart = 0; // the first block of the Page we're filling
	let wordsOnPage = 0;
	blocks.forEach((block, index) => {
		// Should a new Page start here? Only if this Page already has something on it,
		// and adding this block would take the Page further from the goal than stopping now.
		const ifAdded = wordsOnPage + block.words;
		const pageIsFull = wordsOnPage > 0 && ifAdded > wordsPerPage && ifAdded - wordsPerPage > wordsPerPage - wordsOnPage;
		if (pageIsFull) {
			const previous = blocks[index - 1];
			if (!previous?.isHeading) {
				// The normal case: the new Page starts with this block.
				pageStart = index;
				starts.push(pageStart);
				wordsOnPage = 0;
			} else if (index - 1 > pageStart) {
				// The block before is a heading: move the heading to the new Page too,
				// so it stays with this paragraph.
				pageStart = index - 1;
				starts.push(pageStart);
				wordsOnPage = previous.words;
			}
			// (If the heading is the first block of this Page, there's nowhere to cut: keep going.)
		}
		wordsOnPage += block.words;
	});
	return starts;
}

// Which Page (0 = the first) has this block on it?
export function pageWithBlock(starts: number[], blockIndex: number): number {
	let page = 0;
	starts.forEach((start, index) => {
		if (start <= blockIndex) page = index;
	});
	return page;
}
