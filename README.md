# Ob Reader

Ob Reader is a reader for learning English inside Obsidian. You open an English Text, and every Word is colored by how well you know it. Click a Word to see its Chinese meanings, then save it to your Vocabulary with one click.

Ob Reader works the way LingQ and LWT (Learning With Texts) do, two well-known reading tools for language learners:

> open a Text → each Word is colored by its Status → click a Word to look it up → save it to your Vocabulary.

Ob Reader also opens **books**: EPUB books, comics (`.cbz` files) and `.txt` files open in **Plain view**, a calm page just for reading, in any language (see [Reading books in Plain view](#reading-books-in-plain-view)). From a `.txt` book, **🎓** opens it in the Reader.

The **Shelf** (📚, 书架) shows the books you read as a gallery of covers, each with how far you are, how long you've read it and when you last read it (see [The Shelf](#the-shelf)).

> **The Reader (🎓, LWT mode) supports English only for now. Every language can be read in Plain view.**

Ob Reader is a personal project. It isn't connected to LingQ or LWT, and it uses none of their code.

- **Desktop only.** It works in Obsidian on Windows, Mac and Linux, not on phones or tablets.
- **It needs Obsidian 1.14.4 or newer.**
- **It never changes your Texts or books.** The colors are only painted on the screen. (It copies a book into your vault only when you ask, see [From your computer…](#from-your-computer).)
- **It works offline**, except the optional ✨ Ask AI button (see [Network use](#network-use)).

---

## ⚠️ Important: the `_Ob Reader` folder is where your words live

> **Ob Reader keeps your words in the `_Ob Reader` folder of your vault. Obsidian hides .csv and .json files, so the folder looks empty in the file list. Don't delete it: your Vocabulary, Bookmarks, backups, Reading log and the books you copied in are inside.**

- You **may** open the folder in Windows Explorer and open its files in Excel, to look at your words (see [Editing the Vocabulary in Excel](#editing-the-vocabulary-in-excel)).
- **Don't delete, move or rename** the folder or the files in it. Ob Reader always looks for them in exactly this place.
- If you deleted it by mistake, see [If you deleted the `_Ob Reader` folder](#if-you-deleted-the-_ob-reader-folder).

---

## Installation

Ob Reader isn't in Obsidian's list of community plugins. You can install it with BRAT (easier, and it brings updates) or by hand. Either way, you need the files from the [latest release](https://github.com/DeliaPhyllis/obsidian-ob-reader/releases/latest) on GitHub.

### Install with BRAT (recommended)

**What BRAT is:** [BRAT](https://community.obsidian.md/plugins/obsidian42-brat) is a community plugin that installs plugins straight from GitHub, plugins that aren't in Obsidian's list. It also checks for new versions and updates them for you.

1. **Install BRAT:** in Obsidian, **Settings → Community plugins → Browse**, search for **BRAT**, click **Install**, then **Enable**. (If it asks, click **Turn on community plugins** first.)
2. **Add Ob Reader:** Settings → **BRAT** → **Add beta plugin**. Paste `https://github.com/DeliaPhyllis/obsidian-ob-reader`, choose **Latest version**, keep **Enable after installing the plugin** ticked, and click **Add plugin**.
3. **Once, by hand: add the Dictionary.** BRAT downloads only three files (`main.js`, `manifest.json`, `styles.css`), so the Dictionary isn't there yet.
   1. From the [latest release](https://github.com/DeliaPhyllis/obsidian-ob-reader/releases/latest), download **`dictionary.tsv`** (about 25 MB) and **`ECDICT-LICENSE.txt`**.
   2. In Windows Explorer, open your vault's folder, then `.obsidian` → `plugins` → `ob-reader`. (`.obsidian` is hidden: in Explorer, click **View → Show → Hidden items**.)
   3. Put both files there, next to `main.js`.
   4. In Obsidian, **Settings → Community plugins**, switch Ob Reader off and on again (or restart Obsidian), so it loads the Dictionary.

**Updates:** BRAT updates Ob Reader for you (Settings → BRAT → **Auto-update plugins at startup**). An update changes only the three files, so your `dictionary.tsv` stays where it is. If a new version ever needs a new Dictionary, its release notes will say so.

### Install by hand

1. From the [latest release](https://github.com/DeliaPhyllis/obsidian-ob-reader/releases/latest), download these five files: **`manifest.json`**, **`main.js`**, **`styles.css`**, **`dictionary.tsv`** and **`ECDICT-LICENSE.txt`**.
2. In Windows Explorer, open your vault's folder, then `.obsidian` → `plugins`. (`.obsidian` is hidden: in Explorer, click **View → Show → Hidden items**.)
3. Make a folder called **`ob-reader`** there, and put the five files into it.
4. Start (or restart) Obsidian. Go to **Settings → Community plugins**. If it asks, click **Turn on community plugins**.
5. Find **Ob Reader** in the list of installed plugins and switch it on.

To update by hand, download the new `manifest.json`, `main.js` and `styles.css` and replace the old ones.

---

## Quick start

1. **Open a Text:** right-click a `.md` note or a `.txt` file in the file list → **🎓 Open in Ob Reader**. The first time, Ob Reader asks the Text's language: choose **English**.
2. **Click a blue Word.** The Word card opens in the right sidebar with its Chinese meanings.
3. **Click the meaning that fits.** The Word is saved as **Learning 1** and turns yellow, everywhere.
4. **Click a Status button** on the Word card when you know a Word better: Learning 2, Learning 3, Known.
5. **At the end of the Page, click "✓ … New → Known, next page".** Every blue Word you didn't click becomes Known, and the next Page opens. Clicked by mistake? Click **Undo** in the message.

Your words are saved by themselves; there's no Save button.

**To just read a book:** click an `.epub`, `.cbz` or `.txt` file in the file list. The first time, Ob Reader asks the book's language; then the book opens in Plain view, where you left it last time.

**To keep track of your books:** click **📚** on the left edge to open the Shelf, then **Import** to put books on it. Reading time is recorded only for books on the Shelf.

---

## Settings

Settings → **Ob Reader**:

| Setting | What it does |
|---|---|
| **Page size** | Short (about 180 words, the default), Long (about 320 words) or No pages (one long scroll). |
| **Message time** | How long Ob Reader's messages stay (5 seconds by default). Messages with **Undo** can be undone for this long. |
| **Exam labels** | Show grey labels such as CET4 or IELTS on the Word card. |
| **Books** | How every book (EPUB, `.txt`) looks in Plain view: Move, Font size, Line spacing, Pages. The same as a book's [Aa panel](#the-aa-panel-how-books-look). |
| **Comics** | How every comic shows in Plain view: Pages, Fit. The same as a comic's [Aa panel](#comics). |
| **✨ Ask AI** | Optional: see below. |
| **Export for Anki** | Writes your Learning Words into a file for Anki: see [Using Export for Anki](#using-export-for-anki). |

### Setting up ✨ Ask AI (optional)

The Dictionary can't know which meaning fits your sentence. ✨ Ask AI asks an AI company, and gives back one short Meaning for this sentence. It needs your own account with an AI company, such as DeepSeek, and each question costs a very small amount of money there.

1. Make an **API key** (密钥) on the AI company's website (for DeepSeek: its "API keys" page on platform.deepseek.com).
2. In Settings → Ob Reader, fill in the **API address**, for example `https://api.deepseek.com`.
3. Click the **API key** box. Obsidian opens its own window: type a name you choose (such as `deepseek`), then paste your API key into **"Secret"**.
4. Fill in the **Model name**, for example `deepseek-chat` (check the company's page for the current name).
5. Click **Test**. "✓ It works: run → vt. 经营" means you're ready.

Until all three are filled in, the ✨ button on the Word card is grey. Don't want it? Switch off **Show Ask AI** to hide it.

---

## Network use

**✨ Ask AI is Ob Reader's only use of the internet.** When you click ✨ Ask AI on the Word card (or the Test button in Settings), Ob Reader sends **only the Word and its sentence** to the AI company you set in Settings → Ob Reader (for example DeepSeek). It runs only when you click; nothing goes online by itself, and nothing else is sent: no file names, no Vocabulary, no Reading log.

Your API key is kept in **Obsidian's secret storage**, on this computer only, outside your vault. Ob Reader's settings file (`data.json`) keeps only the secret's name, so syncing or sharing your vault never carries the key. Other plugins that need the same key can pick the same secret. On another computer, you type the key once more.

The Dictionary (ECDICT) is built in and works offline.

**Plain view never goes online.** A book's pages may show only pictures, fonts and styles from inside the book itself. A web link in a book (`http:`, `https:` or `mailto:`) opens in your web browser only when you click it; other kinds of links in a book do nothing.

**Scripts in a book never run.** An EPUB can carry small programs (scripts). Inside Obsidian such a script could reach your files, so Plain view always removes them before a page shows.

---

## How reading works

### Three ways to open a Text

1. **Right-click** the file in the file list → **🎓 Open in Ob Reader**. This is the way in the first time.
2. In a note you've read in the Reader before, click the **🎓** icon at the top right. In the Reader, **✕** goes back to the normal note (see [Notes and 🎓](#notes-and-)).
3. **A `.txt` file** opens in Plain view when you click it. Click **🎓** at the top right to read it in the Reader; **✕** goes back to Plain view (see [🎓 on a `.txt` book](#-on-a-txt-book)).

### Notes and 🎓

- **The first time a note opens in the Reader**, a box asks **"What language is this note?"**. Choose its language and click **Open in the Reader**. The answer is saved in `_Ob Reader/Files.json`, so it's asked only once.
  - **English:** the Reader opens.
  - **Another language:** a message says the Reader supports only English for now, and you stay in the note. (So a German note never fills your English Vocabulary.)
- **A `language:` property** (属性) in the note, such as `language: de`, `German` or `Deutsch`, **fills in the box** for you; you still click to confirm. Ob Reader only reads the property; **it never writes into your note**.
- **🎓 shows only on notes you've read in the Reader before** (or given a language), and only if their language is English (or not chosen yet). A shopping list or a diary has no 🎓. For any other note, use right-click → **Open in Ob Reader**.
- **To change a note's language: right-click it in the file list → "Change language…".** Changing it to English brings its 🎓 back.
- Notes are never on the Shelf: the Shelf is for books.

### The Reader belongs to one file

If you leave a Text and later click it in the file list, it opens as a **normal note** (a `.txt`: in Plain view). Click 🎓 to read it again, or use Obsidian's **←** button to go back to the Reader.

### Colors and Statuses

Each Word has one of six **Statuses**:

| Status | In the Text |
|---|---|
| New (not saved yet) | light blue |
| Learning 1 | strong yellow |
| Learning 2 | pale yellow |
| Learning 3 | a dashed underline |
| Known | no color |
| Ignored (names, Words not worth learning) | no color |

Capitals don't matter: "Shop", "shop" and "SHOP" are one Word, with one color everywhere.

### The Word card

Click a Word, and the **Word card** in the right sidebar shows it: its phonetics, the six Status buttons, its Chinese meanings from the Dictionary, a box to type your own meaning, and its saved Sentences.

- **Click a meaning button on a blue Word**, and the Word is saved as Learning 1 with that Meaning, and with the sentence you clicked in.
- Click a Status button to change the Status. **New** takes the Word out of your Vocabulary (you can Undo it).
- A Word keeps up to 5 Sentences. **+ Add this sentence** adds the one you're reading.
- For a Word form such as "saw", the card also shows its Base form: "saw → see (past tense · 过去式)", with see's meanings.

### Pages and Finish page

A long Text is shown one Page at a time (Settings → **Page size**). **←** and **→** turn the Page.

**✓ 27 New → Known, next page** marks every blue Word left on the Page as Known, then turns the Page. A message with **Undo** appears (Settings → **Message time**).

### The Count bar: two kinds of %

The colored bar above the Text counts **the whole Text**, not only this Page. Its numbers use two kinds of counting:

- **The bar, its tooltips and "Known 80%" count each different Word once.** "New: 93%" means 93% of the different Words in this Text are New. A Known "the" counts once, not fifty times.
- **"Reading: 1 New word in every 5 (21%)" counts every word, repeats too.** It tells you how often you'll meet a New word while you read. A New "cat" that comes three times counts three times.

---

## Reading books in Plain view

**Plain view** is for reading, not for learning words: no colors, no Word card, just the book in Obsidian's light or dark colors. It works for every language.

| File | How it opens in Plain view |
|---|---|
| `.epub` | An e-book, with its own pictures, fonts and layout. The text and background always take Obsidian's colors. |
| `.txt` | As a book: the lines are joined into paragraphs, and the book is cut into chapters at heading lines such as "Chapter 3" or "第三章" (in English, Chinese, German, French, Spanish, Italian, Portuguese, Russian, Japanese and Korean). A `.txt` with no headings is cut into parts of about the same size. |
| `.cbz` | A comic: the pictures inside the `.cbz` (a zip file), in the order of their names. |

Click the file in the file list to open it. `.md` notes still open as normal notes, and PDF files in Obsidian's own PDF view.

### The first time: the book's language

The first time you open a book, a box asks **"What language is this book?"**. Type its name in your Obsidian language, its own name or its 2-letter code (`德语`, `Deutsch` or `de`), pick it from the list and click **Open book**. For most EPUBs, and comics with a `ComicInfo.xml` (see [Comics](#comics)), the box is already filled in from the book.

A book that isn't on the Shelf also has a line **"☐ Add to the Shelf"** in this box, unticked. Tick it to put the book on the [Shelf](#the-shelf) as it opens.

If you close the box without an answer, the tab says "Choose this book's language to open it." with a button to ask again.

Ob Reader uses the language for a `.txt`'s chapter headings and old encoding, for 🎓 (the Reader is English only), for counting words, and for the Reading log.

**To change a book's language later: right-click the file in the file list → "Change language…".**

### Moving through a book

- **← and →** under the book turn the page. They're grey at the very start and the very end.
- **The keys:** ← →, Page Up and Page Down, while the book's tab is in front (click the page first).
- **The mouse wheel:** one roll turns one page.
- **The Progress line** between ← and → names the chapter and how far you are: "Chapter III. A Caucus-Race · 31%". **Click or drag its bar** to go to any place in the book.
- **☰ (Contents)** at the top right lists the book's chapters. Click one to go there.
- **Links** inside the book jump to their place.
- **Scrolling:** with **Move: Scroll** (in the Aa panel), you scroll down through each chapter. At a chapter's end, one more roll of the wheel goes on to the next chapter.

### The Aa panel: how books look

Click **Aa** at the top right of a book's tab. A change shows at once, in every open book, and stays for all books.

| Setting | Choices |
|---|---|
| **Move** | Turn pages (the default) or Scroll |
| **Font size** | 60% … 200% of the book's own size (100% by default) |
| **Line spacing** | 1.0 (tight) … 2.4 (very open), 1.4 by default |
| **Pages** | One page, or Two pages side by side (the default). Two pages only show when you turn pages and the tab is wider than tall. |

The same four settings are in **Settings → Ob Reader → Books**.

### Comics

- **The cover shows alone**, then two pages side by side: "Pages 2–3 of 12" on the Progress line.
- ← →, the keys, the wheel and the bar move through a comic as through a book. A comic has no ☰.
- **Go to page:** click "Page 7 of 30" on the Progress line, type a page number and press **Enter**. Esc, or a click somewhere else, cancels.
- **A comic's Aa panel** has:
  - **Pages:** One page or Two pages (the default).
  - **Fit:** Whole page (the default) or Page width. With Page width, the page fills the tab's width: the wheel moves down the page first, and one more roll at the bottom turns to the next page.
  - Under **This comic**, **Direction:** Left to right, or Right to left (manga, 漫画). In Right to left, ← goes forward and the bar fills from the right.
- **Pages and Fit are for every comic**, and also in **Settings → Ob Reader → Comics**. **Direction belongs to this comic only**, so it's only in the comic's Aa panel.
- **`ComicInfo.xml`:** many `.cbz` files carry this small file inside. If it says `<Manga>YesAndRightToLeft</Manga>`, the comic reads right to left; its `<LanguageISO>` fills in the language box. A direction you choose in the Aa panel always wins.

### A `.txt` that isn't saved as UTF-8

Ob Reader reads a `.txt` as UTF-8 (today's usual way to save text). If that fails, it tries the old encoding (编码) of the book's language, such as GBK for Chinese or Windows-1252 for English. If that fails too, the tab says:

> This file isn't saved as UTF-8. Open it in Notepad → Save as → Encoding: UTF-8.

So: open the file in Windows **Notepad**, click **File → Save as**, choose **Encoding: UTF-8** at the bottom, and save it over the old file. The book's tab reads it again by itself.

### Where you were (Bookmarks)

Every book reopens where you left it, also after Obsidian restarts. Its **Bookmark** is saved after you move (not when you only resize the window), in `_Ob Reader/Files.json`. If a `.txt` changes while it's open (you edit it in another program), it reloads at about the same place.

### 🎓 on a `.txt` book

A `.txt` in Plain view has **🎓** at the top right (EPUB books and comics don't, for now).

- **An English book:** 🎓 opens it in the Reader, at the Reader's own page. **✕** in the Reader goes back to Plain view, at Plain view's own place. The two places never move each other.
- **Another language:** a message says the Reader supports only English for now, and you keep reading in Plain view.

### Popout windows

You can drag a book's tab into its own window (a popout window), but **the page you're on loses Ob Reader's look there**: it shows in the book's own colors (often black on white, also in a dark theme), with the book's own font size and line spacing, and it doesn't follow a theme change. Turning to the next chapter, or closing and opening the book again in that window, brings the look back. A book opened in the main window isn't affected.

---

## The Shelf

The **Shelf** (书架) is your list of the books you read: EPUB books, comics (`.cbz`) and `.txt` files. The **Shelf page** shows them as a gallery of **Book cards**.

**Reading time is recorded only for books on the Shelf.** A book that isn't on it still opens in Plain view as always, but its reading isn't written in the Reading log. (The Reader is different: its Learning time counts for every file.)

**To open the Shelf:** click **📚** on the left edge (the ribbon, 功能区), or press Ctrl+P and run **"Open the Shelf"**. It opens in its own tab; if it's already open, that tab comes to the front.

### A Book card

```
┌────────┐
│EPUB  ▼✓│ ← the type (EPUB, CBZ, TXT); a green flag with ✓ = Finished
│ cover  │
│55%·3 h │ ← how far you are · Reading time
│▬▬▬▬────│ ← the progress bar
└────────┘
Pride and Prejudice   ← the title
3 days ago            ← the Last read day
```

- **The cover:** an EPUB's own cover, or a comic's first page. A `.txt`, and an EPUB with no cover, get a **Title card**: the title on a dark color of its own.
- **The title:** an EPUB's own title from inside the book, else the file name.
- **"55% · 3 h 20 min":** the **Reading progress** (the same % as Plain view's Progress line) and the **Reading time** (all the minutes you read it in Plain view, from the Reading log). A book you've never moved in has no strip.
- **The Last read day:** "Today", "Yesterday", "3 days ago", "4 Dec"… The last day you read it, in Plain view or the Reader. Never read: nothing.
- **Finished:** a green flag with ✓ at the top. **Abandoned:** a pale cover with an "Abandoned" tag.
- **Hover** over a card to see its file name, the day you added it and its Reading state.
- **Click** a card to open the book in Plain view in this tab (Obsidian's **←** brings you back to the Shelf). **Ctrl+click** opens it in a new tab. **Right-click** opens [the card's menu](#the-cards-menu).

The page stays up to date while it's open: a new Reading time, a renamed book, a book you added, all show by themselves.

### Search, filters and sorting

The row at the top of the Shelf:

- **Search:** type words from the title or the folder, in any order. Capitals don't matter. "austen epub" finds `Books/Austen/Emma.epub`.
- **Three filters:** **File type** (EPUB, CBZ, .txt), **Language** ("Not set" for books whose language was never asked) and **Reading state** (Not started, Reading, Abandoned, Finished). A filter that isn't on "All" gets a colored border. The grey line says "5 of 23 books".
- **Sort** by Title, Reading progress, Last read or Date added. **⇅** turns the order round. Books with no % or never read always stay at the end.
- When nothing matches, **Clear search and filters** shows every book again.

The Shelf opens sorted by Last read, newest first. Search, filters and sort aren't saved when you close the tab.

### Import: putting books on the Shelf

Click **Import** (at the top right of the Shelf, or **Import books** on an empty Shelf). The **Import books** box lists every EPUB, CBZ and `.txt` file in your vault.

- **Search** the list by file name or folder, then **tick** the books you want. **Tick all shown** ticks every book the search shows. Your ticks stay when you search again, so you can collect books from several searches.
- Books already on the Shelf are ticked, greyed and say **"On the Shelf"**.
- Click **Import N books**. The box closes, and the new cards are on the Shelf.

There are two more ways a book joins the Shelf:

- The **"☐ Add to the Shelf"** line in the language box, the first time a book opens (see [The first time: the book's language](#the-first-time-the-books-language)).
- **Books you'd already started** joined the Shelf by themselves, once, when you first started this version of Ob Reader (a message said how many).

Opening a book never puts it on the Shelf by itself. Notes (`.md`) and PDF files can't go on the Shelf.

A new book's language is asked the first time you open it, as always. To set it earlier, right-click its card → **Change language…**.

#### From your computer…

**From your computer…** at the bottom of the Import box opens Windows' window for choosing files. Pick one book or several (only EPUB, CBZ and `.txt` files are shown).

- Each book is **copied into `_Ob Reader/Books/`** in your vault and put on the Shelf. **The original on your computer is never touched.**
- The Import box stays open, so the ticks you'd made aren't lost.
- **The same book again** (same name, same size): nothing is copied; "Already on the Shelf: Emma.epub".
- **A different book with the same name:** it's copied as `Emma (2).epub`, then `Emma (3).epub`…
- **A big file** (over 300 MB) shows "Copying a big file, this may take a moment" first: the whole file is in memory for a moment.

If you use Git for your vault, see [Git users](#git-users).

### The card's menu

Right-click a card:

| Line | What it does |
|---|---|
| **Open in new tab** | Opens the book in Plain view in a new tab. |
| **Open in the Reader** | Only on a `.txt`: the same as 🎓 (see [🎓 on a `.txt` book](#-on-a-txt-book)). |
| **Change language…** | Changes the book's language. New Reading log rows get the new language; old rows keep theirs. |
| **READING STATE** | Not started or Reading, Finished, Abandoned, with ✓ on the current one (see [Reading states](#reading-states)). |
| **Remove from Shelf** (red) | Takes the book off the Shelf (see below). |

### Reading states

Every book on the Shelf is in one of four **Reading states**:

| State | When |
|---|---|
| **Not started** | You haven't turned a page yet. |
| **Reading** | You've turned at least one page, in Plain view or the Reader. |
| **Finished** | You set it. |
| **Abandoned** | You set it. |

- **Finished and Abandoned are only ever set by you**, in the card's menu under READING STATE. Choose "Reading" (or "Not started") there to take them away again. Reaching the last page never makes a book Finished by itself.
- **At the very end of a Shelf book** in Plain view (100%, or a comic's last page), the Progress line shows a small **[✓ Mark as finished]** button. Click it to set Finished.
- **A Finished book's Progress line says so on every page:** "· ✓ Finished 4 Dec 2026".
- The Reader's Finish page ("✓ … New → Known, next page") is about Words: it never sets a Reading state.
- You can set any state on any Shelf book, for example Finished for a book you read on paper.

### Removing a book

**Remove from Shelf** asks first, and tells you what happens:

- **Only the book's place on the Shelf goes**: its Date added and its Finished or Abandoned mark (the box warns you if it has one).
- **Kept:** the book file, its Bookmarks, its language, and all its Reading log rows. It still opens in Plain view where you left it, but records no new Reading time.
- **A book you copied in** (it's in `_Ob Reader/Books/`) has one more line: **"☐ Also move Emma.epub to the trash"**. Tick it to delete the copy too (it goes to the trash your Obsidian setting uses). The original on your computer is never touched.
- **Import a removed book again:** its % and Reading time are all back; its Date added is new; Finished or Abandoned doesn't come back.

A book file you delete loses its card too. Put it back from the trash within 30 days and its card comes back with everything. Renaming or moving a book inside Obsidian: its card follows.

---

## The files Ob Reader writes

| File | What's in it |
|---|---|
| `_Ob Reader/English Vocabulary.csv` | Your **Vocabulary**: one row per saved Word, with its Status, dates, Sentences and Meanings. |
| `_Ob Reader/Reading log.csv` | The **Reading log**: one row per reading session (see below). |
| `_Ob Reader/Files.json` | The **File records**: for each Text and book you opened, its **Bookmarks** (where you were, in the Reader and in Plain view), its language, a comic's direction if you chose one, and for a Shelf book its `shelf` group (Date added, Finished or Abandoned). |
| `_Ob Reader/Books/` | **Only the books you copied in** with [From your computer…](#from-your-computer). Made the first time you copy a book. |
| `_Ob Reader/.covers/` | **Small cover pictures** for the Shelf (WebP files of about 300 px, and a list, `covers.json`). The folder is hidden: Obsidian's file list doesn't show it. If you delete it, the covers are simply made again. |
| `_Ob Reader/Backups/` | **Daily backups** of all three files, such as `English Vocabulary 2026-11-25.csv` and `Files 2026-11-25.json`. The first save of a day makes that day's copy, and later saves that day never change it. Each file keeps its copies from the 7 most recent days you read (older ones are deleted). |
| `Anki export.csv` in your **Downloads** folder | Written **only when you click Export for Anki**. Exporting again writes over it. If you have no Downloads folder, it goes into `_Ob Reader` instead. |

Ob Reader writes nothing else. Your settings are in the plugin's own `data.json`.

All the `.csv` files open in Excel, and Chinese shows correctly. `Files.json` is a text file for Ob Reader (in the JSON format); you don't need to open it.

To find the folder on your computer: in Obsidian, right-click `_Ob Reader` in the file list → **Show in system explorer**.

### Git users

If you keep your vault in Git (for example with the Obsidian Git plugin), **add these two lines to your vault's `.gitignore` file**:

```
_Ob Reader/Books/
_Ob Reader/.covers/
```

- `Books/`: a big comic can be over **GitHub's limit of 100 MB per file**, and then a push fails.
- `.covers/`: the covers are made again anyway, so there's no need to keep them.

Obsidian Sync never uploads `.covers/` (it skips hidden folders). It does upload `Books/`, like any other file.

### Rename and move files inside Obsidian

When you rename or move a Text, a book (or a folder) **inside Obsidian**, Ob Reader follows it: its Bookmarks and language in `Files.json`, the Text next to each Sentence in your Vocabulary, and the File column of the Reading log.

If you rename or move it **outside Obsidian** (in Windows Explorer), Ob Reader can't follow: the file opens like a new one, at its start, and a book asks its language again. The old record is kept for 30 days, then removed. The same for a file you delete: put it back from the trash within 30 days, and its Bookmark is back too.

### If `Files.json` is broken

If `Files.json` can't be read (for example after a hand edit with a mistake), Ob Reader keeps it as `Files (broken 2026-11-30).json` and loads the newest backup. A message says which day's backup it loaded; Bookmarks saved after that day are lost. (If Obsidian is open, Ob Reader writes the File records it still has in memory into `Files.json` again instead, and nothing is lost.)

### The Reading log

`Reading log.csv` has one row per reading session. **Plain view writes rows only for books on the Shelf**; the Reader writes rows for every Text.

```
Date,Start,Minutes,File,View,Language,Language code,Pages read,Words read
2026-11-30,20:15,23,Books/Alice.epub,Plain view,English,en,9,2140
2026-11-30,22:00,15,Comics/Batman 01.cbz,Plain view,English,en,12,
```

| Column | What's in it |
|---|---|
| **Date, Start, Minutes** | When you read, and for how long |
| **File** | The file's path in your vault |
| **View** | **Reader** (learning words) or **Plain view** (just reading) |
| **Language** | The language's own name: English, Deutsch, 中文 … |
| **Language code** | Its 2-letter code: en, de, zh … |
| **Pages read, Words read** | What you read in this session (see the next table) |

What "Pages read" and "Words read" count depends on the View and the file:

| View | File | "Pages read" counts | "Words read" counts |
|---|---|---|---|
| Reader | `.md`, `.txt` | the Reader's Pages | the Reader's Words |
| Plain view | `.epub`, `.txt` | screens of text you moved past | the words of the paragraphs you moved past |
| Plain view | `.cbz` | the comic's pages you turned forward from | empty |

- **An empty cell means "not counted"**; 0 means "counted, and there was nothing".
- In Plain view, only what you **moved past** counts, each part once per session: turning back, and chapters you skipped with ☰, the bar or a link, don't count. A book's last page counts as soon as it shows.
- In Plain view, words are counted by the browser's word cutter for every language, so Chinese and Japanese count words, not characters.

**How the minutes count:** only time with the Reader or Plain view in front counts, up to 2 minutes after your last click, key, wheel roll or page turn. 10 minutes without one ends the session; the next click starts a new row.

**Changed in version 1.1.0:** the column **Text** is now called **File**, and **Language code** is new, right after Language. Your old rows got `en`, and your own columns stay. **If you have your own Excel formula that looks for the column "Text", change it to "File".**

**Changed in version 1.2.0:** Plain view records reading only for books on the [Shelf](#the-shelf). The books you'd already started joined the Shelf by themselves, so their time keeps counting. The 🎓 "hello" icon on the left edge is gone; 📚 (the Shelf) is there instead.

The Shelf adds up each book's Reading time and Last read day from this file. Other reading statistics come in a later version.

### If you deleted the `_Ob Reader` folder

First, get it back: a folder deleted in Obsidian or in Windows Explorer goes to the **Recycle Bin** (回收站). Open the Recycle Bin, right-click `_Ob Reader` → **Restore**. It goes back to its old place. (If you set Obsidian to keep deleted files in its own `.trash` folder, it's there instead.) What else to do depends on when you notice:

- **Obsidian is still open:** your Words are still in Ob Reader's memory, so nothing is lost yet. **Restore the folder before you click anything in the Reader.** (If you click first, Ob Reader makes a new `English Vocabulary.csv` with all your Words, but without the backups and the old Reading log. Restoring then asks whether to replace files: choose **Skip** for `English Vocabulary.csv`, so the newer file stays, and **Replace** for `Reading log.csv`, so its old rows come back.)
- **Obsidian was closed or restarted:** Ob Reader finds no Vocabulary, so every Word is blue, and the safety stop asks "A lot of words are missing". Choose **Stop saving for now**, then restore the folder. Ob Reader notices it by itself and says "English Vocabulary.csv can be read again". **Don't choose "Use the file as it is (0 words)"** unless you really want to start again with no words.

Your settings are in `data.json`, not in `_Ob Reader`, so they aren't affected. Your Bookmarks are in `_Ob Reader/Files.json`: restoring the folder brings them back.

---

## Editing the Vocabulary in Excel

You can open `English Vocabulary.csv` in Excel to read it, sort it or change it, even while Obsidian is running.

- **Save with Ctrl+S, and keep the file type "CSV UTF-8 (Comma delimited)".** Plain "CSV" loses the Chinese, and Ob Reader then stops saving until the file is fixed.
- **Close Excel to let Ob Reader save.** While Excel has the file open, your clicks in Obsidian still work; Ob Reader shows "Close English Vocabulary.csv in Excel …" and saves them as soon as Excel closes. Nothing is lost.
- If you change the same Word in Excel and in Obsidian, **your Excel change wins**.
- Excel may change the dates into your computer's date style. Ob Reader writes them back as 2026-11-25.
- You can add your own columns. Ob Reader keeps them.
- Deleting a row makes that Word New (blue) again.

The Reading log follows the same rules.

---

## Restoring a backup by hand

If something goes wrong with your Vocabulary, you can put a backup back. There's no Restore button, so you do it in Windows Explorer:

1. In Obsidian, right-click `_Ob Reader` → **Show in system explorer**, so the folder is open in Windows Explorer.
2. **Close Obsidian.**
3. In `_Ob Reader`, **delete (or rename) `English Vocabulary.csv`**.
4. Open the `Backups` folder and **copy** the backup you want (such as `English Vocabulary 2026-11-25.csv`) into `_Ob Reader`.
5. **Rename the copy to `English Vocabulary.csv`.** If Windows hides the `.csv` ending, type only `English Vocabulary`.
6. **Start Obsidian.**

Clicks that Ob Reader couldn't save are added back. If the backup has a lot fewer Words than your last save, the **safety stop** asks what to do: choose **"Use the file as it is"**.

A backup is your file as it was **before the first save of that day**.

`Reading log.csv` and `Files.json` are put back the same way, from their own backups (such as `Reading log 2026-11-25.csv` and `Files 2026-11-25.json`).

---

## Using Export for Anki

**Export for Anki** (Settings → Ob Reader → Vocabulary) writes your **Learning 1, 2 and 3** Words into `Anki export.csv` in your Downloads folder, with the columns Word, Phonetics, Meanings, Sentences and Status. Known and Ignored Words are left out. The message has a **Show file** button. Ob Reader doesn't connect to Anki; it only writes the file.

It needs **Anki 2.1.66 or newer**.

### Once: make the "Ob Reader" note type

1. In Anki: **Tools → Manage Note Types → Add → "Add: Basic"**, and name it **Ob Reader**.
2. Select it and click **Fields**. Rename **Front → Word** and **Back → Meanings**, then **Add** the fields **Phonetics**, **Sentences** and **Status**.
   **Word must stay first:** Anki matches cards by the first field.
3. Click **Cards**. The **Front Template** is `{{Word}}` (Anki renamed it by itself; just check it). For the **Back Template**, paste this:

   ```
   {{FrontSide}}

   <hr id=answer>
   {{Phonetics}}<br>{{Meanings}}<br>{{Sentences}}
   ```

This is the default card. You're free to design your own cards: change the templates any way you like, as long as the five fields keep their names.

### Every time: export and import

1. In Obsidian: Settings → Ob Reader → **Export for Anki**.
2. In Anki: **File → Import**, and pick `Anki export.csv` from your Downloads folder.
3. Check that the note type is **Ob Reader** and that **Existing notes** says **Update**. (The deck "Ob Reader English" is picked for you; you can choose another one.)
4. Click **Import**.

Because of "Update", a Word you exported before **updates its card** (with its new Meanings or Sentences) instead of making a second card. Your review history stays.

- Several Meanings and Sentences show one per line. Each Sentence ends with its Text's name after 📖: "They run a small shop. 📖 BBC shops".
- A Word with no saved Meanings gets an **empty Meanings field**: the back of its card shows only the phonetics and the Sentences.

---

## For building the plugin

Ob Reader is written in TypeScript (`src/`). The build turns it into `main.js`.

- `npm install`: downloads the build tools (once).
- `npm run dev`: builds `main.js` and builds it again after every change (for working on the code).
- `npm run build`: the **release build** (发布构建): checks the types, then writes a smaller, final `main.js`. Stop `npm run dev` first (Ctrl+C in its terminal), because both write `main.js`. Start it again afterwards if you go on working on the code.
- `npm test`: runs the automatic tests. `npm run lint`: checks the code style.

**The files Obsidian needs to run Ob Reader** are the five in [Installation](#installation): `manifest.json`, `main.js`, `styles.css`, `dictionary.tsv` and `ECDICT-LICENSE.txt`. Everything else here is only for building.

**foliate-js**, the code that draws books and comics in Plain view, is copied into `src/vendor/foliate-js/` (at its commit `78914aef`), with 5 small edits. `src/vendor/foliate-js/FOLIATE-CHANGES.md` lists them; each changed line says "OB READER EDIT". Only `src/books/foliate.ts` (and `src/books/cbz-loader.ts`, for zip.js) talks to it.

### Making `dictionary.tsv` again

`dictionary.tsv` (about 25 MB) is made from ECDICT's `ecdict.csv`, which you can download from [ECDICT on GitHub](https://github.com/skywind3000/ECDICT). Git doesn't keep it, because this command makes it again. In the plugin folder, run:

```
npm run dictionary -- "<path to ecdict.csv>"
```

It keeps single words with Chinese meanings (about 400,000 words) and writes `dictionary.tsv` next to `main.js`. If `dictionary.tsv` is missing, Ob Reader says so; Words can still be clicked and saved.

---

## Licenses

**Ob Reader** is under the MIT License: see [`LICENSE`](LICENSE).

**The Dictionary** is made from [ECDICT](https://github.com/skywind3000/ECDICT), under the MIT License. Its notice is also in [`ECDICT-LICENSE.txt`](ECDICT-LICENSE.txt), next to `dictionary.tsv`:

```
MIT License

Copyright (c) 2025 Linwei

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

**Plain view** draws books and comics with [foliate-js](https://github.com/johnfactotum/foliate-js), "Copyright (c) 2022 John Factotum", under the **MIT License**. It's built into `main.js`. Its notice (also in [`src/vendor/foliate-js/LICENSE`](src/vendor/foliate-js/LICENSE)):

```
MIT License

Copyright (c) 2022 John Factotum

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

foliate-js reads EPUB and `.cbz` files with **zip.js** by Gildas Lormeau, "Copyright (c) 2023, Gildas Lormeau", under the **BSD 3-Clause License**. It's built into `main.js` too. Its notice (also in [`src/vendor/foliate-js/LICENSE-zip.js.txt`](src/vendor/foliate-js/LICENSE-zip.js.txt)):

```
BSD 3-Clause License

Copyright (c) 2023, Gildas Lormeau

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```
