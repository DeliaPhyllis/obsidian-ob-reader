# foliate-js inside Ob Reader: what we copied and what we changed

**What this folder is:** a copy of [foliate-js](https://github.com/johnfactotum/foliate-js)
(MIT, "Copyright (c) 2022 John Factotum", see `LICENSE`), the code that draws EPUB books and
CBZ comics in Plain view. It is **vendored** (拷贝进插件): kept inside Ob Reader's code instead of
installed with npm, because foliate-js has no release and no official npm package
(research 05 in Ob Reader's planning notes).

- **Commit:** `78914aef4466eb960965702401634c2cb348e9b1` (2026-05-01), copied 2026-11-30.
- **The 13 files:** `view.js`, `epub.js`, `epubcfi.js`, `paginator.js`, `fixed-layout.js`,
  `comic-book.js`, `progress.js`, `overlayer.js`, `text-walker.js`, `search.js`, `tts.js`,
  `vendor/zip.js` and `LICENSE`. `search.js` and `tts.js` aren't used by Ob Reader; they are here
  only because `view.js` names them, and the build needs every file it names.
- **zip.js** (`vendor/zip.js`, version 2.8.22, by Gildas Lormeau) is under the BSD-3-Clause
  license. The file itself has no notice inside, so its license is next to it in
  `LICENSE-zip.js.txt`.

## Ob Reader's own files in this folder

- `FOLIATE-CHANGES.md`: this note.
- `view.d.ts`: TypeScript types for the parts of `view.js` that Ob Reader uses. They are our
  own, not foliate's. Only `src/books/foliate.ts` (the facade, 门面) imports foliate.
- `epubcfi.d.ts` (stage 4.8): TypeScript types for `collapse` and `compare` in `epubcfi.js`, which
  `src/books/foliate.ts` uses for page bookmarks. Our own, not foliate's.
- `overlayer.d.ts` (stage 4.9): TypeScript types for foliate's layer over a page (`overlayer.js`), into
  which `src/books/foliate.ts` paints the highlights. Our own, not foliate's.
- `vendor/zip.d.ts`: TypeScript types for the few parts of zip.js that Ob Reader's own CBZ loader
  (`src/books/cbz-loader.ts`, stage 2a step 9) uses. Our own, not zip.js's. That loader is the one other
  file that imports from this folder: it reads the zip, and hands foliate.ts the pages.

## Our edits to foliate's code

Every changed line says **"OB READER EDIT"** and its number. A later update of foliate-js must
make these edits again.

1. **`view.js`, `makeBook`:** only the EPUB and CBZ branches stay. The PDF branch goes because
   `pdf.js` uses top-level await, which breaks Ob Reader's `cjs` build. The FBZ, FB2 and MOBI
   branches go because their files (`fb2.js`, `mobi.js`, `vendor/fflate.js`) aren't copied, and
   esbuild fails on an `import()` of a missing file.
2. **`view.js`, `paginator.js`, `fixed-layout.js`:** "if not already defined"
   (`if (!customElements.get(name))`) before each of the 3 `customElements.define` calls.
   Without it, turning Ob Reader off and on again throws an error, and books don't open.
   Side effect: after a reload, the **old** foliate code stays in use until Obsidian restarts
   (this only matters while building Ob Reader).
3. **`fixed-layout.js` (comics), `#showSpread` and `goToSpread`:** keep the old page (comic) on
   screen until the new one has loaded, then swap them (Ob Reader spec §8.2, §14.2: no blink).
   foliate emptied the screen first and then waited for the new page. Each spread asked for gets
   a number; a spread that finishes loading after a newer one was asked for (fast turning) is
   thrown away and reports no place. A new page's frame stays hidden until it's drawn.
4. **`paginator.js` (EPUB and `.txt` books), `#createView` and `#display`:** the same for a turn
   (or jump) into another section (added by the human's choice on 2026-11-30). foliate took the
   old section's page away before the new section had loaded, so the page blinked (Alice: the
   cover ↔ page 2). Now the old section stays on screen; the new one loads out of sight, laid
   over the container (`position: absolute`, `visibility: hidden`), and the swap happens in the
   same moment the new section is scrolled to its page. A section still loading when another
   one is asked for is removed at once (it was never shown).
   Also in `#scrollNext` / `#scrollPrev`: foliate keeps an empty padding page before and after
   each section, only for its sideways slide (the `animated` attribute, which Ob Reader never
   turns on). A turn at a section's edge first scrolled onto that empty page, and the swap above
   then kept it on screen while the next section loaded (Alice's cover → page 2: its text is one
   huge section). Now, without `animated`, a turn at a section's edge goes straight to the next
   (or previous) section, and the old text page stays until the swap. With `animated` on,
   foliate's own behaviour comes back.
5. **`paginator.js`, `expand()` and `render()`** (found in Ob Reader's build step 12, a bug from
   step 5): after Move: Turn pages → Scroll, a book with many sections often showed a blank page.
   In `expand()`'s scrolled branch foliate set the overlayer's margin, left, top and height, but
   not its width, so it kept its Turn pages width (the whole section side by side, e.g. 36,000 px).
   That invisible wide box kept the book scrollable sideways, and the browser kept the sideways
   scroll from Turn pages: the screen looked at empty space beside the text. The mirror happened
   after Scroll → Turn pages (when you had scrolled far down): the column branch never set the
   overlayer's height, so the book stayed scrolled down, onto empty space below the text, with no
   scroll bar to get back. Now both branches give the overlayer `100%` on the other side, and
   `render()` puts the scroll across the book's way of moving back to 0 (sideways while
   scrolling, down while turning pages).
6. **`paginator.js`, `render()`** (found in stage 4.9 step 4; the bug was there from the start):
   hiding a book's tab makes its size 0, and foliate laid the whole book out again for a page with no
   height. Coming back to the tab then froze the window: 5 to 9 seconds for Alice (the whole book is
   one section). Now `render()` does nothing while the size is 0. When the tab is shown, foliate's own
   ResizeObserver calls `render()` with the real size, and the book is at its place again.
