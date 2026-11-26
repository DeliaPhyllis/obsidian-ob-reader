// The six Statuses (状态): how well you know a Word (spec §5.1, GLOSSARY).
// Step 5 only shows them as buttons. Step 6 saves them in the Vocabulary.

// "as const" tells TypeScript: this list never changes, so each name is its own type.
export const STATUSES = ["new", "learning-1", "learning-2", "learning-3", "known", "ignored"] as const;

// A Status is one of the six names above, such as "learning-1".
export type Status = (typeof STATUSES)[number];
