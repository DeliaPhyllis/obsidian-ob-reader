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
  own, not foliate's. Only `src/foliate.ts` (the facade, 门面) imports foliate.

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
