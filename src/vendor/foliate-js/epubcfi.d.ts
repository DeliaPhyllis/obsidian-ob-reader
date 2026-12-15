// Ob Reader's own TypeScript types (类型) for the two parts of foliate-js's epubcfi.js it uses
// (stage 4.8 step 4: page bookmarks). Not part of foliate-js. Only src/books/foliate.ts imports it.

// A range CFI's start (toEnd: its end) as a CFI of one point. A CFI of one point stays as it is.
export function collapse(cfi: string, toEnd?: boolean): string;

// Below 0: a is before b in the book; 0: the same place; above 0: after. Throws on a CFI it can't read.
export function compare(a: string, b: string): number;
