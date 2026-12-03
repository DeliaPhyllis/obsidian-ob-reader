// The six Statuses (状态): how well you know a Word (spec §5.1, GLOSSARY).
// Step 6 saves them in the Vocabulary (vocabulary.ts).

// "as const" tells TypeScript: this list never changes, so each name is its own type.
export const STATUSES = ["new", "learning-1", "learning-2", "learning-3", "known", "ignored"] as const;

// A Status is one of the six names above, such as "learning-1".
export type Status = (typeof STATUSES)[number];

// The CSS class (类) that paints a Word with this Status in styles.css:
// "learning-1" → "ob-reader-learning-1".
export function statusClass(status: Status): string {
	return `ob-reader-${status}`;
}

// All six classes, so a Word box can drop its old color before it gets the new one.
export const STATUS_CLASSES = STATUSES.map(statusClass);
