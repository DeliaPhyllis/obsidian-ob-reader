# Ob Reader: release notes

<p align="center"><b>English</b> · <a href="RELEASE_NOTES.zh.md">简体中文</a></p>

<p align="center"><a href="https://github.com/DeliaPhyllis/obsidian-ob-reader/releases/latest">Latest release</a> · <a href="https://github.com/DeliaPhyllis/obsidian-ob-reader/releases">All releases</a> · <a href="README.md">README</a></p>

What changed in each version, newest first. If a version needs something from you when you update, the README's [Installation](README.md#installation) part says so.

## 1.16.0

*2 January 2027 · Highlights*

**[Highlights](README.md#highlights):** the words of your Excerpt notes now have a color in the book, each time you open it. Before, a note had a link to its words, but the book showed nothing.

- **Where:** EPUB and `.txt` books in Plain view, and the PDFs on the Shelf, also a scan with a text layer. Not in the Reader, where colors show your Words' Statuses, and not in comics.
- **Four colors:** yellow, red, blue and purple. The box for a new Excerpt note has four dots to choose one.
- **Click a highlight** to see your thought in a small box. There you can change the color, open the note (⤢) or delete it (🗑, after a question).
- **Show highlights** turns the colors on or off for all books and PDFs: in a book's Aa panel, under the new **Aa** in a Shelf PDF's top bar, and in Settings → Ob Reader → Plain view.

**Opening books and notes** now leaves what you have open in its place:

- **A book's link in a note** goes to the book's tab. If the book is closed, it opens beside the note (see [Where a book's link opens](README.md#where-a-books-link-opens)).
- **A click on a Book card** opens the book in a new tab, and the Shelf stays open. If the book is open already, its tab comes to the front.
- **A note** opens in a new split on the right, from Book details and from the message "Excerpt note made" too.

**Also new:** the box for a new Excerpt note shows the quote on one line, its beginning and its end. The note still gets all of it.

**Fixed:**

- Coming back to the tab of a long EPUB no longer freezes Obsidian for some seconds.
- Selecting a line of a poem with a triple-click now gives a link that keeps its exact words. This is for new notes: an older note made this way may have no highlight.

**Not tested yet:** highlights in a PDF in a window of its own, and in a PDF with a password.

**Your files:** the notes you have aren't changed; their words are shown in yellow. A new Excerpt note has one more line, `HighlightColor`, and its link to a PDF ends with a short check value (`&w=`). A click on another color changes that line in the note; Obsidian may then also write other properties a little differently, for example without quotation marks. `data.json` gets two values: whether highlights show (`showHighlights`, in `books`) and the color used last (`highlightColor`).

## 1.15.2

*28 December 2026 · Fixing a Bubble is easier*

- **[Fixing a Bubble](README.md#fixing-a-bubble):** **a click outside the text box now saves it**, as Enter does. Before, only Enter saved. Esc still cancels, and Undo works as before.
- **What you typed isn't lost any more** when you turn the page or close the comic while the box is open: it's saved first.

Your files don't change.

## 1.15.1

*28 December 2026 · A tidier card in Statistics*

- **[Statistics](README.md#statistics):** Active days, Best day, Peak hours and Sessions now stand evenly on one line, with no blank below them. The small bar of Active days is beside its number, no longer under it. In a narrow tab, the four stand two and two.

Your files don't change.

## 1.15.0

*28 December 2026 · The quick review*

**[A quick review](README.md#quick-review)** asks you about 10 of your Learning Words, in about 20 short questions. It's for testing yourself on the Words you saved while reading. Before, the Vocabulary page was only a list to read.

- **Start review** is a new button on the Vocabulary page. The 10 Words come from the list you see, so you can review one book or one chapter. Words you've never reviewed come first, then the ones you reviewed longest ago.
- **Seven kinds of question:** cards (remember the answer, then say how it went) and choices (pick 1 of 4), with the Word, its Meaning, a Sentence with a gap, or its sound. A mistake adds one more question for that Word.
- **The end page** shows each Word's marks and your score. Tick the Words you know better now, and **Move up** gives each its next Status. No Status changes by itself, and one **Undo** takes them all back.
- **Keys:** 1 2 3 4, Space or Enter, and R to hear the Word again.
- **To choose the kinds of question:** Settings → Ob Reader → Vocabulary → **Quick review: kinds of question**. The two Sound kinds need a voice on your computer (see [Adding a voice in Windows](README.md#adding-a-voice-in-windows)).

**Also new:**

- **[Settings](README.md#settings)** are shorter. Click **Prompts** (✨ Ask AI) or **Voices** (Read aloud) to open them: they are folded now. In Plain view, the settings for Books and for Comics are indented under their names.
- **A calmer look:** Statistics, Vocabulary, Import, Settings, ☰ and the Player bar have no grey backgrounds any more, and some greens are quieter.
- **[Statistics](README.md#statistics):** Active days, Best day, Peak hours and Sessions stand in one line, each at a fixed place, and the period buttons don't move any more.

**Your files:** with your first review in a language, its Vocabulary file gets one new column, **Last reviewed**: the day you last reviewed each Word. Nothing else about a review is saved. Until then, the file stays as it is. `data.json` gets one value: the kinds of question you unticked (`quickReview`).

## 1.14.1

*28 December 2026 · Seven small fixes*

- **[The Vocabulary page](README.md#search-filters-and-order):** you can **type in the Book and Chapter menus** to find a book or a chapter quickly. **A click on an empty place** of the page unselects the Word and closes its card. In the Status list, a second click on **All** or **All Learning** unticks everything. **Reset** is new. The order now works as on the Shelf: **Sort: Status changed**, **Date added** or **Word**, with **⇅** to turn it round.
- **[Statistics](README.md#statistics):** **The number of idle books is now a button.** Idle books are books you're reading but haven't opened for 14 days or more. Click the button to see the list, and click a book to open it. **Your longest streak** stands beside your current streak. **The number of sessions** and their average length now have their own place, apart from Peak hours.
- **[Tags](README.md#tags):** in Book details, **a click on a tag moves it to the front**, so you choose which 3 show on the card.
- **[Import](README.md#import-putting-books-on-the-shelf) and [Audio…](README.md#giving-a-book-its-audio):** when everything shown is ticked, **Tick all shown** becomes **Untick all shown**.
- **[The Shelf](README.md#show-reader-progress):** with Show Reader progress on, ⇅'s hint for Reader progress now names the right order ("Most studied first").
- **The release notes are now a file of their own** (this one). Before, they were in the README.

Your files don't change. `data.json` gets one value: which way the Vocabulary page is sorted (`descending`, in `vocabularyPage`).

## 1.14.0

*27 December 2026 · The Vocabulary page and Read aloud*

**[The Vocabulary page](README.md#the-vocabulary-page)** (📓, a new tab on the Ob Reader page) lists your saved Words for going through the ones you're learning, with Status buttons in each row, filters for Language, Status, Book and Chapter, 👁 to hide the Meanings, der / die / das and en / et before nouns, and the Word card beside the list. New command: **"Open the Vocabulary page"**. In [Statistics](README.md#statistics), a click on Known, Learning or the bar opens those Words. **[Read aloud](README.md#read-aloud):** 🔊 on the Word card and in the list reads a Word or a saved Sentence with Windows' own voices, offline; its settings are in the new group Read aloud. **[☰ opens on the left](README.md#-on-the-left)** inside the book's tab, in Plain view and the Reader: it can stay open while you read, its lines fold, and you can drag its width. A comic's ☰ in Plain view lists its pages too. **A new look** for the Shelf, Import and Settings, in the same style as Statistics; they work as before. Your files don't change.

## 1.13.0

*24 December 2026 · The Statistics page*

**[Statistics](README.md#statistics)** is now a full page instead of six numbers. **A period** (Week, Month, Year, All time, Custom) with ‹ › and a calendar to jump to any day. **The summary** with Best day and Peak hours, and **Compared with before** (this week and month against the last ones). **Bars** per day or month for Time, Words or Pages, for one kind of time or one language if you like. **Two calendars,** a month and a year; click a day to see its books. **By language,** **Books** (click a title to open it) and **Vocabulary & Words:** your Vocabulary now, the Words saved, the Words that became Known, and any from → to change. **Idle books** (Reading, but not opened for 14 days or more) are counted at the top. The six numbers of 1.12.0 are all still there: Today and Streak at the top, Total time, Active days and Sessions · avg in the summary, Read / on Shelf when you point at Shelf. Your files don't change.

## 1.12.0

*21 December 2026 · Records and the new page*

**The Shelf's tab is now the [Ob Reader page](README.md#the-ob-reader-page-shelf-statistics-vocabulary-import-settings)**: 📚 Shelf and 📊 [Statistics](README.md#statistics) on the left of its top bar, ⬇ Import and ⚙ Settings on the right; the tab remembers its part, and the commands **"Open statistics"** and **"Import books"** are new. **Statistics** shows six numbers: Total time, Today, Active days, Streak, Sessions · avg, Read / on Shelf. **Import is a part of the page** (no more box and purple button), with **each file's size**; the big-file message and Find the file… show sizes too. **Settings are also in the page** (⚙), as folded cards with a one-line summary, and **the groups changed in both places**: General (with Message time), Reader (was "Reading"), ✨ Ask AI, Comics in the Reader, Plain view (Books and Comics together), Vocabulary, Dictionary. **Dictionary** lists only the Dictionaries you have, with their size and ⟳ (Download again); the others are in the "Download a Dictionary" drop-down. **The [Reading log](README.md#the-reading-log)** gets **Seconds** and **Words estimated** (old rows: Seconds = Minutes × 60; a backup first), and Book cards add up Seconds, so short sessions count. **Words read for Shelf PDFs and comics in Plain view:** counted where the words are known (a PDF page's text, Page text, a comic's Comic text file), else guessed in Words estimated. **The page stop:** a page you turn away from counts only after a 2-second stop; flipping doesn't count. **A session with nothing read** is written only from 30 seconds on. New file: **[`Word changes.csv`](README.md#word-changes)**, your Status changes counted per day. Also: a cover that took too long to make is tried again at the next start, and in Plain view **↑ ↓** scroll a zoomed or Page-width comic and a scrolling book also after a click on →. Your Vocabularies, `Files.json` and settings don't change.

## 1.11.1

*18 December 2026*

In [Comics in the Reader](README.md#comics-in-the-reader), **↑ ↓, Space, Shift + Space and Esc keep working after a click on the Word card** (a meaning, ✨, 🌐, adding a Sentence): they scroll the zoomed picture, play or pause Audio, and take a Ctrl-zoomed picture back to the fit, as after a click on a Word. Before, they stopped until you clicked the page again. Your files don't change.

## 1.11.0

*17 December 2026 · Danish*

**The Reader reads Danish** ([Reading German and Danish](README.md#reading-german-and-danish)): Danish books, comics and notes open in the Reader, with a **Danish → English Dictionary** from Wiktionary (Settings → Ob Reader → [Dictionary](README.md#the-dictionary) → Download), en / et for nouns, Danish Word forms with two new kinds, **definite form** (定指形式: "huset → hus") and **passive** (被动式: "spises → spise"), Danish short forms ("osv.", "f.eks."), and ✨ extras for verbs in two parts ("stå op"), compound words and nouns ("et hus: …"). Danish Words go into `Danish Vocabulary.csv`, with their own backups, Undo and `Anki export Danish.csv`. **Every Base form on the Word card:** a Word form that belongs to two words shows a "→" line for each ("læste → læse", "læste → læst"), in German too ("liebe → lieb", "liebe → lieben"): click **Download again** on German → English (Wiktionary) to get the new German file (a 1.10.0 German file keeps working, with one "→" line per Word). A Word with meanings of its own whose "→" lines are all weak (only an imperative, or no kind) shows its own meanings first ("hus": "house", then "hus → huse"). **Short forms with dots inside are one Word in every language** when the Dictionary has them: so English "Ph.D." is now one Word (it was "Ph" and "D"). Your files and `data.json` don't change.

## 1.10.0

*17 December 2026 · German*

**The Reader reads German** ([Reading German and Danish](README.md#reading-german-and-danish)): German books, comics and notes open in the Reader, with a **German → English Dictionary** from Wiktionary (Settings → Ob Reader → [Dictionary](README.md#the-dictionary) → Download), der / die / das, German Word forms, and ✨ extras for separable verbs, compound words and articles. New setting **[Meaning language](README.md#the-meaning-language)** (Settings → ✨ Ask AI): the language ✨ and 🌐 answer in, for every book, 中文 at first. **The default prompts changed on purpose:** they name no language by hand ("You help someone who speaks Simplified Chinese read English." instead of "a Chinese speaker"), and ✨ also asks for the word's language, so a word in another language gets its name ("这（英语）"); for English books the answers are the same kind as before. A long meaning button wraps. **What changes in your files, once, at the first start of 1.10.0:**

- **Your Vocabulary moves into the new folder `_Ob Reader/Vocabularies/`** (`_Ob Reader/English Vocabulary.csv` → `_Ob Reader/Vocabularies/English Vocabulary.csv`), by itself; nothing inside it changes. **Close it in Excel before you start Obsidian with 1.10.0:** if Excel holds it, it stays in its old place this time (nothing is lost) and moves at the next start. If both places have the file (you put a copy back by hand), nothing is moved: Ob Reader uses the one in `Vocabularies/` and says so in a message, until you delete the other one. **Backups stay in `_Ob Reader/Backups/`.** Each language now has its own Vocabulary, backups, safety stop, Undo and Anki file.
- **Anki:** English's file is now **`Anki export English.csv`** (it was `Anki export.csv`), and a **language drop-down** beside Export for Anki picks which language is exported. In Anki, pick the new file once; your cards update as before, because Anki matches them by the Word and the deck, not by the file name ([Using Export for Anki](README.md#using-export-for-anki)).
- **`data.json` (the settings file) is upgraded:** the safety stop's Word count (`vocabularyWords`) becomes one number per language, and clicks waiting to be saved (`waitingClicks`) get their language. Your old values become English's. **An older Ob Reader can't read the new shape, so don't go back to an older version** after updating.
- `Files.json`, the Reading log and what's inside your Vocabulary don't change.

## 1.9.1

*16 December 2026*

The [Count bar](README.md#the-count-bar-two-kinds-of-) has a new line under "Reading: …": **"With Learning: 1 in every 4 (25%)"** counts New and Learning 1–3 words together (repeats too); it isn't shown when the Text has no Learning Words. In [Comics in the Reader](README.md#comics-in-the-reader), **a Ctrl-zoomed picture can be moved over the whole page**, also after a click zoom, and **Esc** goes back to the part you were looking at. Plain view's zoom doesn't change. Your files don't change.

## 1.9.0

*16 December 2026 · Sentence translation*

The Word card has a **Sentence** part with **🌐 Translate**: the sentence you clicked in (in a comic, the whole Bubble) translated into Chinese by the ✨ Ask AI company, with the paragraph (or the page's Bubbles) as context, and the command **"Translate the sentence"** ([Translating the sentence](README.md#translating-the-sentence)). Settings → ✨ Ask AI has **two prompts you can edit**, Word meaning and Sentence translation ([The two prompts](README.md#the-two-prompts)). With "Send the book name to Ask AI" on, ✨'s book name is now one line in the prompt. Your files don't change; `data.json` gets `wordPrompt` and `sentencePrompt` (empty = the default).

## 1.8.1

*16 December 2026 · Comic tidy-ups*

**Big comics open quickly** and use little memory: a `.cbz` is read from the disk by pieces ([Comics](README.md#comics)). The next page is made ready while you read, in Plain view and the Reader. **Ctrl + wheel zooms** a comic page in Plain view and the picture in the Reader. In the Reader ([Fixing a Bubble](README.md#fixing-a-bubble)): **+↑ / +↓** add a missed Bubble above or below another, a new Bubble's box has ↑ ↓, **Shift + click** ↑ / ↓ moves a Bubble to the top or the bottom, and **"Bubble saved · Undo"** takes the last change back. **↑ ↓ and Space scroll the zoomed picture** ([Comics in the Reader](README.md#comics-in-the-reader)). Your files don't change.

## 1.8.0

*16 December 2026*

**[Notes, bookmarks and tags](README.md#notes-bookmarks-and-tags)**: select words in Plain view or a Shelf PDF → **📝** → an **Excerpt note** with the quote, a link to the exact place and your thought, in Obsidian's folder for new notes; **Book notes**; **🔖 page bookmarks** (☰ → Bookmarks; a comic now has ☰ too, with Bookmarks only); **tags** as chips on the cards, found by the search with `#tag`; **Groups** on the Shelf; the **Book details window**, with the **Shown name**. The Shelf's **File type filter is gone** (type `pdf`, `epub`… in the search), and **Reset filters is now Reset**: it empties the search too. `Files.json` gets `pageBookmarks` and, in a Shelf book's `shelf` group, `shownName`, `tags` and `group`. The Reading log doesn't change.

## 1.7.0

*13 December 2026*

**PDFs can be on the Shelf** ([PDFs on the Shelf](README.md#pdfs-on-the-shelf)): Import takes them, page 1 is the Cover, and they open in Obsidian's own PDF view, at your page. A Shelf PDF asks its language the first time, records Reading time (rows with View "Plain view", Pages read, Words read empty) and saves your page in `Files.json`. **Page text** reads a scanned PDF page with the engine of Comics in the Reader, only when you click, and saves it in the new folder `_Ob Reader/Page text/`. Your other files don't change.

## 1.6.2

*13 December 2026*

In [Comics in the Reader](README.md#comics-in-the-reader), **the picture's zoom is remembered**: click the picture to zoom in, and the next pages and every comic open zoomed too, until you click it back. Your files don't change.

## 1.6.1

*13 December 2026*

**A Shelf book whose file leaves the vault keeps its card**, grey, with everything, and comes back by itself when a file with the same name and size appears in any folder of the vault ([Books not in this vault](README.md#books-not-in-this-vault)). Before, its record was deleted after 30 days; now only books not on the Shelf are. New: **Find the file…**, the **Where-is-it note**, the **Place** filter and **Reset filters**; the Shelf **remembers its filters and sort**. `Files.json` gets each Shelf book's size (`size`) and Where-is-it note (`away`). The Reading log doesn't change.

## 1.6.0

*12 December 2026*

**Audiobooks** ([Audiobooks](README.md#audiobooks)): give a Shelf book its sound files with **Audio…** (the card's menu or 🎧) and listen while you read, with the Player bar, the Playlist, Space, three commands and media keys. Listening time goes into the [Reading log](README.md#the-reading-log) as rows with the View **Audio**; the Shelf doesn't count them. `Files.json` gets each book's Audio list and Audio place, and copied sound files go into the new folder `_Ob Reader/Audio/` (Git users: see [Git users](README.md#git-users)). Your other files don't change.

## 1.5.1

*8 December 2026*

The new setting **"When a page is read"** ([When pages are read](README.md#when-pages-are-read)) is **Only when I click** at first: an unread comic page waits for you to click **Read this page** or **Read all pages**, and nothing is sent before. Pick "This page and the next" for 1.5.0's way. New engine: **[Other OpenAI-style service](README.md#another-openai-style-service)**. Your files don't change.

## 1.5.0

*8 December 2026*

**English comics can be read in the Reader** ([Comics in the Reader](README.md#comics-in-the-reader)): 🎓 on a comic, the page picture beside its Bubbles, read by Gemini or by Ollama on your own computer (Settings → Ob Reader → [Comics in the Reader](README.md#setting-up-comics-in-the-reader-optional), off until you set it up). The Bubbles are saved in the new folder `_Ob Reader/Comic text/`. A comic's card menu on the Shelf now has "Open in the Reader", and ⟳ Sync works in comics. Your other files don't change.

## 1.4.0

*7 December 2026*

Ob Reader can show its buttons, menus and messages in 简体中文 ([Interface language](README.md#interface-language); Follow Obsidian at first, so a Chinese Obsidian gets 简体中文 after the update). **The Dictionary has a Download button** (Settings → Ob Reader → [Dictionary](README.md#the-dictionary)), and the file is now `dictionaries/dictionary-en-zh.tsv` in the plugin folder: an old `dictionary.tsv` and `ECDICT-LICENSE.txt` next to `main.js` move there by themselves, once. New: [card size S · M · L](README.md#card-size-s--m--l) on the Shelf, and ✓ in the Reader's ☰ for [Chapters you've finished](README.md#moving-through-a-book-1). Your files (Vocabulary, Reading log, `Files.json`) don't change.

## 1.3.0

*6 December 2026*

EPUB books can be read in the Reader, one Chapter at a time, with keys. Every book file reopens in the view you used last. The Settings switch **"Show Ask AI"** is replaced by the **"✨ Ask AI button"** drop-down; your old choice carries over by itself (on → Ask when I click, off → Hide). **A card's Last read day now counts Plain view only**; the Reader's day is "Last studied", shown with [Show Reader progress](README.md#show-reader-progress).

## 1.2.0

*4 December 2026*

Plain view records reading only for books on the [Shelf](README.md#the-shelf). The books you'd already started joined the Shelf by themselves, so their time keeps counting. The 🎓 "hello" icon on the left edge is gone; 📚 (the Shelf) is there instead.

## 1.1.0

*3 December 2026*

In the [Reading log](README.md#the-reading-log), the column **Text** is now called **File**, and **Language code** is new, right after Language. Your old rows got `en`, and your own columns stay. **If you have your own Excel formula that looks for the column "Text", change it to "File".**

## 1.0.0

*28 November 2026*

The first version.
