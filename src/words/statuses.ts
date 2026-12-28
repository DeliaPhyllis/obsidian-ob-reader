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

// The next Status (release 1.15.0, a quick review's "Move up"): Learning 1 → 2 → 3 → Known.
// null: New, Known and Ignored have none.
export function nextStatus(status: Status): Status | null {
	switch (status) {
		case "learning-1":
			return "learning-2";
		case "learning-2":
			return "learning-3";
		case "learning-3":
			return "known";
		default:
			return null;
	}
}
