// Every icon Ob Reader uses lives here, in one place.
// The names come from the Lucide icon set (lucide.dev), which Obsidian uses.
// Obsidian's own reading/editing switch uses "book-open" and "pencil",
// so Ob Reader uses different icons to avoid mixing them up.
export const ICONS = {
	reader: "graduation-cap", // 🎓 Ob Reader: the note button, the tab, the right-click item
	backToNote: "x", // ✕ in the Reader: back to the normal note
	wordCard: "book-a", // the Word card's tab in the right sidebar (a book with an "A")
	plainView: "book", // Plain view's tab (stage 2a): a closed book, not Obsidian's "book-open"
	language: "languages", // the right-click item "Change language…" (stage 2a, spec §9.4)
	contents: "menu", // ☰ in Plain view's tab header: the contents panel (spec §5)
	contentsOpen: "chevron-down", // ⌄ on a ☰ line: the lines under it show (stage 5 step 5a)
	contentsFolded: "chevron-right", // › on a ☰ line: the lines under it are folded
	contentsFoldAll: "chevrons-down-up", // ☰'s "Fold all"
	contentsUnfoldAll: "chevrons-up-down", // ☰'s "Unfold all"
	look: "a-large-small", // Aa in Plain view's tab header: the look panel (spec §6)
	shelf: "library", // 📚 the Shelf (stage 2b): the ribbon icon, its tab, the empty Shelf
	statistics: "chart-column", // 📊 the Ob Reader page's Statistics tab (stage 11.5 step 4)
	vocabulary: "notebook-text", // the Ob Reader page's Vocabulary tab (生词本, stage 5 step 2)
	meaningsShown: "eye", // 👁 on the Vocabulary page: the Meanings show; a click hides them
	meaningsHidden: "eye-off", // the Meanings are hidden; a click shows them
	reviewEnd: "x", // ✕ in a quick review (release 1.15.0): End review
	reviewNext: "arrow-right", // → in a quick review: the next question
	reviewRight: "check", // ✓ on a quick review's right answer, and the card button "Knew"
	reviewWrong: "x", // × on a quick review's wrong answer, and the card button "Didn't know"
	importBooks: "download", // ⬇ the Ob Reader page's Import icon (stage 11.5 step 4)
	settings: "settings", // ⚙ the Ob Reader page's Settings icon (stage 11.5 step 4)
	// Stage 11.5 step 6: the folded cards in the page's Settings part (the other groups use icons
	// from elsewhere here: Reader "graduation-cap", Plain view "book", Comics in the Reader
	// "scan-text", Dictionary "book-a").
	settingsGeneral: "sliders-horizontal", // General
	settingsAskAi: "sparkles", // ✨ Ask AI
	settingsVocabulary: "list", // Vocabulary
	readAloud: "volume-2", // 🔊 Read aloud (stage 5 step 1): by a Word and a Sentence, and its settings group
	settingsFold: "chevron-down", // ▾ at a card's right end (turned over while open)
	downloadAgain: "refresh-cw", // ⟳ on a downloaded Dictionary's line in Settings: Download again
	sortDescending: "arrow-down-wide-narrow", // ⇅ on the Shelf: Z → A, most first, newest first
	sortAscending: "arrow-up-narrow-wide", // ⇅ on the Shelf: A → Z, least first, oldest first
	newTab: "file-plus", // the card's menu: "Open in new tab" (Obsidian's own file menu uses it too)
	removeFromShelf: "book-x", // the card's menu: "Remove from Shelf" (a book with an ✕)
	sync: "refresh-cw", // ⟳ in the Reader's tab header, in a book: "Sync reading progress" (stage 3, spec §10)
	editBubble: "pen-line", // ✎ on a comic's Bubble in the Reader (stage 4, spec §10.1); not Obsidian's "pencil"
	moveUp: "arrow-up", // ↑ while fixing a Bubble: one place up in the reading order
	moveDown: "arrow-down", // ↓ while fixing a Bubble: one place down
	audio: "headphones", // 🎧 stage 4.5: the card menu's "Audio…" line (and the tab header's 🎧 from step 2)
	audioRemove: "x", // ✕ in the Audio… box: take a file off the list (the file stays in the vault)
	audioBack: "rotate-ccw", // ⏮5s on the Player bar (stage 4.5 step 2): back 5 seconds
	audioPlay: "play", // ▶ on the Player bar
	audioPause: "pause", // ⏸ on the Player bar
	playlist: "list-music", // ♫ on the Player bar (stage 4.5 step 3): opens the Playlist
	findFile: "file-search", // the grey card's menu: "Find the file…" (stage 4.6, spec §5)
	whereIsIt: "map-pin", // the grey card's menu: "Where is it?…" (stage 4.6, spec §6)
	pageText: "scan-text", // the Page text button in a Shelf PDF tab's top bar, and its tab (stage 4.7, spec §7.1)
	pageTextPrevious: "chevron-left", // ← in the Page text tab, when the PDF's page can't be followed (spec §7.4)
	pageTextNext: "chevron-right", // → in the Page text tab
	excerptNote: "notebook-pen", // 📝 by words you selected (stage 4.8, spec §3.1): a new Excerpt note
	bookNote: "notebook-pen", // the card's menu: "New book note…" (stage 4.8, spec §4.4)
	noteOpenFull: "maximize-2", // ⤢ in the floating box: make the note and open it in the right split; in the small box: open it there
	noteDelete: "trash-2", // 🗑 in the small box of a Painted highlight (stage 4.9): delete the note
	noteClose: "x", // ✕ in the floating box
	noteSend: "send", // ✈ in the floating box: make the note, stay in the book
	pageBookmark: "bookmark", // 🔖 in Plain view's and a Shelf PDF's top bar (stage 4.8, spec §6): filled when this page has one
	pageBookmarkRename: "pen-line", // ✎ on a page bookmark's row: rename it in place
	pageBookmarkRemove: "x", // ✕ on a page bookmark's row
	bookDetails: "info", // the card's menu: "Book details…" (stage 4.8, spec §8)
	tagRemove: "x", // ✕ on a tag chip in Book details
	notesUnfold: "chevron-right", // › at the end of Book details' Notes line: unfold the list
	notesFold: "chevron-down", // ⌄ the list is open: fold it back
	tagSync: "refresh-cw", // ↻ at the end of Book details' tag field: the book's tags into its notes (the Reader's ⟳ picture)
	backToShelf: "arrow-left", // ← before an opened group's name on the Shelf (stage 4.8 step 6)
	moveToGroup: "folder-input", // the card's menu: "Move to group…"
	renameGroup: "pencil", // a Group card's menu: "Rename group…"
	ungroup: "folder-x", // a Group card's menu: "Ungroup"
	groupNew: "folder-plus", // the Move to group box: a new group
	groupLeave: "folder-minus", // the Move to group box: take the book out of its group
	group: "folder", // the Move to group box: a group there is now
	finished: "check", // ✓ on a Finished book's green ribbon flag (stage 2b, spec §4)
};
