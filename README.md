# Ob Reader

<p align="center"><b>English</b> · <a href="README.zh.md">简体中文</a></p>

<p align="center"><a href="https://github.com/DeliaPhyllis/obsidian-ob-reader/releases/latest">Latest release</a> · <a href="RELEASE_NOTES.md">Release notes</a> · <a href="https://github.com/DeliaPhyllis/obsidian-ob-reader/releases">All releases</a></p>

Ob Reader is a reader for learning English, German and Danish inside Obsidian. You open an English, German or Danish Text, and every Word is colored by how well you know it. Click a Word to see its meanings (Chinese meanings for an English Word, English meanings for a German or Danish one), then save it to your Vocabulary with one click.

Ob Reader works the way LingQ and LWT (Learning With Texts) do, two well-known reading tools for language learners:

> open a Text → each Word is colored by its Status → click a Word to look it up → save it to your Vocabulary.

Ob Reader also opens **books**: EPUB books, comics (`.cbz` files) and `.txt` files open in **Plain view**, a calm page just for reading, in any language (see [Reading books in Plain view](#reading-books-in-plain-view)). From an English, German or Danish EPUB or `.txt` book, **🎓** opens it in the Reader, **one Chapter at a time**, with colors and the Word card (see [Books in the Reader](#books-in-the-reader)). From an English, German or Danish comic, **🎓** opens it in the Reader **one page at a time**: the page picture on one side, its speech bubbles as colored Words on the other, read for you by an AI model (see [Comics in the Reader](#comics-in-the-reader)).

The **Shelf** (📚, 书架) shows the books you read as a gallery of covers, each with how far you are, how long you've read it and when you last read it (see [The Shelf](#the-shelf)). It's one part of the **Ob Reader page**, beside **Statistics** (📊: your reading time day by day, your books, your languages and how your Words grow), the **[Vocabulary page](#the-vocabulary-page)** (📓: your saved Words, for going through the ones you're learning, with a [quick review](#quick-review) of 10 Words), **Import** (⬇) and **Settings** (⚙) (see [The Ob Reader page](#the-ob-reader-page-shelf-statistics-vocabulary-import-settings)). A Shelf book can also have **Audio**: its audiobook, played while you read it (see [Audiobooks](#audiobooks)). **PDF books** can be on the Shelf too: they open in Obsidian's own PDF view, with their Reading time and your page kept, and the text of a scanned page can be read for you by an AI model (see [PDFs on the Shelf](#pdfs-on-the-shelf)).

**🔊** reads a Word or a saved Sentence aloud, with the voices of your own computer (see [Read aloud](#read-aloud)).

While you read, select words and click **📝** to keep them in an **Excerpt note** with your thought and a link back to the exact place. From then on those words are **highlighted** in the book, in one of four colors, and a click on them shows your thought. Mark a page with **🔖**; give your books **tags** and put them in **Groups** on the Shelf (see [Notes, bookmarks and tags](#notes-bookmarks-and-tags)).

> **The Reader (🎓, LWT mode) supports English, German and Danish for now (German since version 1.10.0, Danish since 1.11.0, see [Reading German and Danish](#reading-german-and-danish)). Every language can be read in Plain view.**

<p align="center"><img src="docs/images/reader-en.png" alt="The Reader: an English book page with colored Words, and the Word card for one Word on the right" width="100%"></p>
<p align="center"><b>The Reader (🎓):</b> every Word is colored by its Status. Click a Word to see its Chinese meanings on the Word card. Top right: 🎧 the book's Audio, ☰ the book's Chapters (open here, ✓ on the ones you've finished), ⟳ Sync reading progress, ✕ back to Plain view. At the bottom, the Player bar plays the audiobook. <i>The picture is from before 1.14.0: ☰ now opens on the left, beside the page.</i></p>

<p align="center"><img src="docs/images/comic-reader-en.jpg" alt="A comic in the Reader: the page picture on the left, its speech bubbles as colored Words on the right, and the Word card" width="100%"></p>
<p align="center"><b>A comic in the Reader (🎓):</b> the page picture beside its Bubbles, read by AI and colored Word by Word. Click a Word to look it up, as in any Text (see <a href="#comics-in-the-reader">Comics in the Reader</a>).</p>

<table>
<tr>
<td width="50%"><img src="docs/images/plain-view-en.png" alt="Plain view: two pages of a book, selected words with the Excerpt note box, and the Page text tab on the right"></td>
<td width="50%"><img src="docs/images/shelf-en.png" alt="The Ob Reader page on the Shelf: Group cards with covers, and the top bar"></td>
</tr>
<tr>
<td><b>Plain view:</b> a calm page for any book, in any language. Select words → 📝 → an Excerpt note with your thought. Top right: 🔖 page bookmark, 🎧 Audio, ☰ contents, Aa how the book looks, 🎓 open it in the Reader. <i>The picture is from before 1.16.0: no highlights and no color dots yet.</i></td>
<td><b>The Shelf:</b> your books as covers (here in Groups), with how far you are, how long you've read and when you last read. 📚 on the left edge (red box) opens it. Its top bar: 📚 Shelf, 📊 Statistics and 📓 Vocabulary on the left, ⬇ Import and ⚙ Settings on the right. <i>The picture is from version 1.12.0, before 📓 and the new look.</i></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/statistics-en.png" alt="Statistics in version 1.12.0: six numbers about your reading"></td>
<td width="50%"><img src="docs/images/settings-en.png" alt="Settings in version 1.12.0: seven folded groups with a summary each"></td>
</tr>
<tr>
<td><b>Statistics (📊):</b> your Learning, Reading and Listening time for a week, a month, a year or any days you pick: bars, two calendars, your languages, your books, and how your Vocabulary grows (see <a href="#statistics">Statistics</a>). <i>The picture is from version 1.12.0, which had only six numbers.</i></td>
<td><b>Settings (⚙, red box):</b> Ob Reader's settings in eight folded groups, each with a one-line summary; click one to open it (see <a href="#settings">Settings</a>). <i>The picture is from version 1.12.0, before Read aloud and the new look.</i></td>
</tr>
</table>

Ob Reader is a personal project. It isn't connected to LingQ or LWT, and it uses none of their code.

- **Desktop only.** It works in Obsidian on Windows, Mac and Linux, not on phones or tablets.
- **It needs Obsidian 1.14.4 or newer.**
- **It never changes your Texts or books.** The colors are only painted on the screen. (It copies a book into your vault only when you ask, see [From your computer…](#from-your-computer).) **It makes a note only when you ask**, and changes or deletes one only on your click (see [When Ob Reader changes a note](#when-ob-reader-changes-a-note)).
- **Its buttons, menus and messages are in English or 简体中文** (Simplified Chinese), as you choose (see [Interface language](#interface-language)).
- **It works offline**, except the optional ✨ Ask AI and 🌐 Translate buttons, the optional Comics in the Reader and Page text for scanned PDFs (with Gemini or another online service; with Ollama it stays on your computer) and the Dictionary's Download button (see [Network use](#network-use)).

---

## ⚠️ Important: the `_Ob Reader` folder is where your words live

> **Ob Reader keeps your words in the `_Ob Reader` folder of your vault. Obsidian hides .csv and .json files, so the folder looks empty in the file list. Don't delete it: your Vocabularies (in `_Ob Reader/Vocabularies/`), Bookmarks, backups, Reading log, Word changes, the books you copied in and the saved text of your comics and scanned PDFs are inside.**

- You **may** open the folder in Windows Explorer and open its files in Excel, to look at your words (see [Editing the Vocabulary in Excel](#editing-the-vocabulary-in-excel)).
- **Don't delete, move or rename** the folder or the files in it. Ob Reader always looks for them in exactly this place.
- If you deleted it by mistake, see [If you deleted the `_Ob Reader` folder](#if-you-deleted-the-_ob-reader-folder).

---

## Installation

Ob Reader isn't in Obsidian's list of community plugins. You can install it with BRAT (easier, and it brings updates) or by hand. Either way, you need the files from the [latest release](https://github.com/DeliaPhyllis/obsidian-ob-reader/releases/latest) on GitHub.

### Install with BRAT (recommended)

**What BRAT is:** [BRAT](https://community.obsidian.md/plugins/obsidian42-brat) is a community plugin that installs plugins straight from GitHub, plugins that aren't in Obsidian's list. It also checks for new versions and updates them for you.

1. **Install BRAT:** in Obsidian, go to **Settings → Community plugins**. If it shows **Exit Restricted mode**, click it first. Then click **Browse** next to "Community plugins", search for **BRAT**, click **Install**, then **Enable**.
2. **Add Ob Reader:** Settings → **BRAT** → **Add beta plugin**. Paste `https://github.com/DeliaPhyllis/obsidian-ob-reader`, choose **Latest version**, keep **Enable after installing the plugin** ticked, and click **Add plugin**.
3. **Once: download the Dictionary.** BRAT downloads only three files (`main.js`, `manifest.json`, `styles.css`), so the Dictionary isn't there yet, and Ob Reader says "Ob Reader couldn't read its Dictionary…". Go to **Settings → Ob Reader → Dictionary**: under **Download a Dictionary**, pick **English → Chinese (ECDICT)** in the drop-down and click **Download**. After a few seconds its line says "✓ Ready" with the number of words (about 400,000), and Words show their Chinese meanings at once, without a restart. **To read German or Danish too**, pick **German → English (Wiktionary)** or **Danish → English (Wiktionary)** in the same drop-down and click **Download** again (see [The Dictionary](#the-dictionary)). (If a download fails, you can install it by hand from the GitHub release: see [The Dictionary by hand](#the-dictionary-by-hand).)

**Updates:** BRAT updates Ob Reader for you (Settings → BRAT → **Auto-update plugins at startup**). An update changes only the three files, so your Dictionaries stay where they are. If a new version ever needs a new Dictionary, its [release notes](RELEASE_NOTES.md) will say so; then click **⟳** (Download again) on its line in Settings → Ob Reader → Dictionary.

> **Updating to 1.16.0:** nothing to do; the Dictionaries don't change. The words of your Excerpt notes are now [highlighted](#highlights) in your books and Shelf PDFs; older notes are shown in yellow, and nothing in them is changed. A click on a Book card now opens the book in a new tab. See [Release notes for 1.16.0](RELEASE_NOTES.md#1160).

> **Updating to 1.15.2:** nothing to do; the Dictionaries don't change. With your first [quick review](#quick-review), your Vocabulary file gets one new column, **Last reviewed**; what's in it stays. See [Release notes for 1.15.2](RELEASE_NOTES.md#1152).

> **Updating to 1.14.1:** nothing to do; your files and the Dictionaries don't change. See [Release notes for 1.14.1](RELEASE_NOTES.md#1141).

> **Updating to 1.14.0:** nothing to do; your files and the Dictionaries don't change. Click **📓** on the Ob Reader page to see your Words (see [The Vocabulary page](#the-vocabulary-page)). If a 🔊 is grey, add a voice in Windows (see [Adding a voice in Windows](#adding-a-voice-in-windows)). See [Release notes for 1.14.0](RELEASE_NOTES.md#1140).

> **Updating to 1.13.0:** nothing to do; your files don't change. Open **📊** to see the new page (see [Statistics](#statistics) and [Release notes for 1.13.0](RELEASE_NOTES.md#1130)). If you come from a version before 1.12.0, read the next box too.

> **Updating to 1.12.0:** nothing to do. At its first start, 1.12.0 adds two columns to `Reading log.csv`, **Seconds** and **Words estimated**, after a backup in `_Ob Reader/Backups/` (see [The Reading log](#the-reading-log)); no row is lost, and your own columns stay. If Excel holds the file then, it waits until Excel closes. From then on, `_Ob Reader/Word changes.csv` counts your Status changes (see [Word changes](#word-changes)). See [Release notes for 1.12.0](RELEASE_NOTES.md#1120).

> **Updating to 1.11.0:** nothing to do; your files don't change. If you read German, click **Download again** (since 1.12.0: **⟳**) on **German → English (Wiktionary)** once, to get its new file with every Base form (see [Release notes for 1.11.0](RELEASE_NOTES.md#1110)); the old one keeps working until then.

> **Updating to 1.10.0 from an older version:** close `English Vocabulary.csv` in Excel before Obsidian starts with 1.10.0. At its first start, 1.10.0 moves the file into the new folder `_Ob Reader/Vocabularies/` and upgrades its settings file `data.json` (see [Release notes for 1.10.0](RELEASE_NOTES.md#1100)). If Excel holds the file, nothing is lost: it stays where it was and moves at the next start.

### Install by hand

1. From the [latest release](https://github.com/DeliaPhyllis/obsidian-ob-reader/releases/latest), download these three files: **`manifest.json`**, **`main.js`** and **`styles.css`**.
2. In Windows Explorer, open your vault's folder, then `.obsidian` → `plugins`. (`.obsidian` is hidden: in Explorer, click **View → Show → Hidden items**.)
3. Make a folder called **`ob-reader`** there, and put the three files into it.
4. Start (or restart) Obsidian. Go to **Settings → Community plugins**. If it shows **Exit Restricted mode**, click it.
5. Find **Ob Reader** under **Installed plugins** and switch it on.
6. **Download the Dictionary:** Settings → Ob Reader → **Dictionary** → **Download a Dictionary** → pick it → **Download** (for German or Danish too, one after the other; or by hand, see below).

To update by hand, download the new `manifest.json`, `main.js` and `styles.css` and replace the old ones.

### The Dictionary by hand

The Download button does exactly this for you. If the download fails (for example, Obsidian can't reach GitHub), do it yourself:

1. From the [latest release](https://github.com/DeliaPhyllis/obsidian-ob-reader/releases/latest), download **`dictionary-en-zh.tsv`** (about 25 MB) and **`ECDICT-LICENSE.txt`**. For German: **`dictionary-de-en.tsv`** (about 15 MB) and **`WIKTIONARY-LICENSE.txt`**. For Danish: **`dictionary-da-en.tsv`** (about 2 MB) and the same **`WIKTIONARY-LICENSE.txt`**.
2. In Windows Explorer, open your vault's folder, then `.obsidian` → `plugins` → `ob-reader`, and make a folder called **`dictionaries`** there (if it isn't there yet).
3. Put the files into `dictionaries`.
4. In Obsidian, **Settings → Community plugins**, switch Ob Reader off and on again (or restart Obsidian), so it loads the Dictionary.

**Older versions** kept the Dictionary as `dictionary.tsv` next to `main.js`. Version 1.4.0 moves it into `dictionaries/` and renames it `dictionary-en-zh.tsv` by itself, once, the first time it starts: you don't need to do anything.

---

## Quick start

1. **Open a Text:** right-click a `.md` note or a `.txt` file in the file list → **🎓 Open in Ob Reader**. The first time, Ob Reader asks the Text's language: choose **English** (or **Deutsch** or **Dansk**, for German or Danish: see [Reading German and Danish](#reading-german-and-danish)).
2. **Click a blue Word.** The Word card opens in the right sidebar with its meanings (Chinese for an English Word).
3. **Click the meaning that fits.** The Word is saved as **Learning 1** and turns yellow, everywhere.
4. **Click a Status button** on the Word card when you know a Word better: Learning 2, Learning 3, Known.
5. **At the end of the Page, click "✓ … New → Known, next page".** Every blue Word you didn't click becomes Known, and the next Page opens. Clicked by mistake? Click **Undo** in the message.

Your words are saved by themselves; there's no Save button.

**To just read a book:** click an `.epub`, `.cbz` or `.txt` file in the file list. The first time, Ob Reader asks the book's language; then the book opens in Plain view, where you left it last time. **To learn words from an English, German or Danish book:** click **🎓** at the top right of its tab. From then on the book opens in the Reader, until you press **✕** (see [A book reopens in the view you used last](#a-book-reopens-in-the-view-you-used-last)). For a comic, set up [Comics in the Reader](#setting-up-comics-in-the-reader-optional) first.

**To keep track of your books:** click **📚** on the left edge to open the Shelf, then **⬇** (Import) at its top right to put books on it (PDFs too). Reading time is recorded only for books on the Shelf. **📊** beside 📚 at the top left shows your [Statistics](#statistics).

**To go through the Words you're learning:** click **📓** beside 📊 (see [The Vocabulary page](#the-vocabulary-page)). **To test yourself on 10 of them:** click **Start review** there (see [Quick review](#quick-review)). **To hear a Word:** click **🔊** beside it (see [Read aloud](#read-aloud)).

**To listen while you read:** right-click a book's card → **Audio…**, add its sound files, and press ▶ on the Player bar at the bottom of its tab (see [Audiobooks](#audiobooks)).

**To keep a thought:** in Plain view or a Shelf PDF, select some words → **📝** → pick a color and type your thought → **✈** (see [Excerpt notes](#excerpt-notes)). The words are highlighted from then on; click them to see your thought (see [Highlights](#highlights)).

---

## Settings

Ob Reader's settings are in **two places**, drawn by the same code, so a change in one shows in the other:

- **Obsidian's Settings → Ob Reader:** a plain list, one heading per group.
- **⚙ at the top right of the [Ob Reader page](#the-ob-reader-page-shelf-statistics-vocabulary-import-settings)** (since 1.12.0): the same groups as **folded cards**. Each card shows its icon, its name and **a grey one-line summary** of its main settings, such as "Short pages · Exam labels on". Click a card to open or fold it; several can be open. A summary changes as soon as you change a setting in its card.

**A line with ▾ at its right end holds more settings** (since 1.15.0): **Prompts** under ✨ Ask AI, **Quick review: kinds of question** under Vocabulary, and **Voices** under Read aloud. Click the line to open or fold it.

There are **eight groups**, the settings of each view together:

| Group | What's in it |
|---|---|
| **General** | **Interface language · 界面语言**: the language of Ob Reader's buttons, menus and messages (see [Interface language](#interface-language)). **Message time**: how long Ob Reader's messages stay (5 seconds by default); messages with **Undo** can be undone for this long. |
| **Reader** | **Page size**: Short (about 180 words, the default), Long (about 320 words) or No pages (one long scroll). **Exam labels**: grey labels such as CET4 or IELTS on the Word card (English Words only). |
| **✨ Ask AI** | Optional: see below. Also the **Meaning language**, the language ✨ and 🌐 answer in (see [The Meaning language](#the-meaning-language)), and the [two prompts](#the-two-prompts). |
| **Comics in the Reader** | Optional: who reads a comic page's text for the Reader, Gemini, Ollama or another OpenAI-style service (see [Setting up Comics in the Reader](#setting-up-comics-in-the-reader-optional)). Also used for [Page text in scanned PDFs](#page-text-for-scanned-pdfs). |
| **Plain view** | Two parts. **Books:** how every book (EPUB, `.txt`) looks in Plain view: Move, Font size, Line spacing, Pages, and **Show highlights** (for Shelf PDFs too); the same as a book's [Aa panel](#the-aa-panel-how-books-look). **Comics:** how every comic shows in Plain view: Pages, Fit; the same as a comic's [Aa panel](#comics). |
| **Vocabulary** | **Export for Anki**: writes the Learning Words of the language you pick into a file for Anki (see [Using Export for Anki](#using-export-for-anki)). **Quick review: kinds of question**: what a [quick review](#quick-review) asks. |
| **Read aloud** | Since 1.14.0: the **Voices**, one for each language, the **Speed**, and **Read a Word aloud when you click it** (see [Read aloud](#read-aloud)). |
| **Dictionary** | At the end: the Dictionaries you have (English → Chinese, German → English, Danish → English), each with its size and ⟳, and **Download a Dictionary** for the others (see [The Dictionary](#the-dictionary)). |

(Before 1.12.0 the headings were General, Reading, Books, Comics, ✨ Ask AI, Comics in the Reader, Vocabulary and Dictionary. Nothing in your settings changed: only where each one is shown.)

### Interface language

**Settings → Ob Reader → General → Interface language · 界面语言** has three choices:

- **Follow Obsidian** (the default): 简体中文 if Obsidian itself is in Chinese, else English.
- **English**
- **简体中文**

**A change shows after a restart:** the line "Restart Obsidian to see the new language." appears under it. (Switching Ob Reader off and on in Settings → Community plugins works too.) The setting's own name is always in both languages, so you can find it again whichever you chose.

What follows the interface language: everything Ob Reader **shows**: Settings, buttons, menus, boxes, messages, command names, the Status names, the kinds on the Word card's "→" line, days such as "4 Dec" (12月4日), and language names in the language box.

What **never** changes with it:

- **Your files:** their names (`English Vocabulary.csv`, `Files.json`…) and what's inside them (the column names, "Reader" / "Plain view" in the Reading log). So Excel formulas and Anki keep working.
- **Your Meanings and the Dictionaries:** English Words get Chinese meanings, German and Danish Words English meanings, whatever the interface language.
- **What ✨ Ask AI and 🌐 Translate ask, and the language they answer in:** the two prompts in Settings → ✨ Ask AI → **Prompts** (in English) and the [Meaning language](#the-meaning-language) (中文 at first), whatever the interface language.
- **The books themselves**, their Contents and Chapter names, and Obsidian's own menus and buttons (they follow Obsidian).

### The Dictionary

A **Dictionary** gives each Word its phonetics and meanings. It lives on your computer: looking up a Word never goes online. Each language the Reader reads has its own Dictionary, a **Dictionary pair** (词典语言对: the Words' language → the meanings' language):

| Dictionary | Words | Meanings | Made from | Size |
|---|---|---|---|---|
| **English → Chinese (ECDICT)** | English, about 400,000 | Chinese, with exam labels (CET4, IELTS…) | ECDICT (MIT License) | about 25 MB |
| **German → English (Wiktionary)** (since 1.10.0) | German, about 317,000 | English, with der / die / das for nouns | Wiktionary (CC BY-SA 4.0) | about 15 MB |
| **Danish → English (Wiktionary)** (since 1.11.0) | Danish, about 53,000 | English, with en / et for nouns | Wiktionary (CC BY-SA 4.0) | about 2 MB |

(See [Licenses](#licenses).) There's no German → Chinese or Danish → Chinese Dictionary: for a Chinese meaning of a German or Danish Word, use ✨ Ask AI with the [Meaning language](#the-meaning-language) 中文.

**Settings → Ob Reader → Dictionary** (since 1.12.0) has two parts:

- **Download a Dictionary:** a drop-down with the Dictionaries you don't have yet, its size under it ("About 14 MB"), and **Download**. It's gone once you have them all. Without a Dictionary, Words can still be clicked and saved, but the Word card shows no meanings.
- **The Dictionaries you have**, one line each, with its state, **the file's size**, and a small **⟳** (Download again) to download it once more:

| The line says | What it means |
|---|---|
| **✓ 402,880 words · 24.6 MB** | The Dictionary is there and loaded. |
| **✓ Downloaded · 14.3 MB** | The file is there, but not loaded yet: the German and Danish Dictionaries load only the first time you open a Text in their language in the Reader (so they cost no memory until then). Then the line shows its number of words. |
| **Downloading (about 25 MB)…** | It's downloading (German: about 15 MB; Danish: about 3 MB); ⟳ is grey. |
| **✓ Ready: 402,880 words · 24.6 MB** | Downloaded and loaded: the next Word you click shows its meanings, no restart needed. |
| **✗ Download failed: …** | The reason follows, for example "can't reach GitHub. Check your internet connection." **Your old Dictionary stays as it was.** A first download that failed goes back into the drop-down, with its reason in red. |

**The German and Danish Dictionaries are downloaded only when you click Download.** If you open a German or Danish Text without its Dictionary, a message says so and points here; Words can still be clicked and saved.

Download (and ⟳) downloads the Dictionary and its license file (`dictionary-en-zh.tsv` and `ECDICT-LICENSE.txt`, or `dictionary-de-en.tsv` or `dictionary-da-en.tsv` and `WIKTIONARY-LICENSE.txt`) from **this plugin's own GitHub release, of the same version as your Ob Reader**, so the Dictionary always fits the code. Both go into the `dictionaries` folder in the plugin's folder. The new file is written under another name first and swapped in only when it's whole, so a broken download never leaves half a file.

### Setting up ✨ Ask AI (optional)

The Dictionary can't know which meaning fits your sentence. ✨ Ask AI asks an AI company, and gives back one short Meaning for this sentence. It needs your own account with an AI company, such as DeepSeek, and each question costs a very small to small amount of money there (depending on the AI company you choose).

1. Make an **API key** (密钥) on the AI company's website (for DeepSeek: its "API keys" page on platform.deepseek.com).
2. In Settings → Ob Reader, fill in the **API address**, for example `https://api.deepseek.com`.
3. Click **Link…** next to **API key**. Obsidian opens its own **Select secret** window:
   1. Click **Add secret…**.
   2. In **ID**, type a name you choose (such as `deepseek`; lowercase letters, numbers and dashes only). In **Secret**, paste your API key. Click **Save**.
   3. Back in **Select secret**, click your secret so its circle is filled, then click **Save**.
4. Fill in the **Model name**, for example `deepseek-chat` (check the company's page for the current name).
5. Click **Test**. "✓ It works: run → vt. 经营" means you're ready (the meaning comes in your [Meaning language](#the-meaning-language)).

Until all three are filled in, the ✨ and 🌐 buttons on the Word card are grey. **🌐 Translate** ([Translating the sentence](#translating-the-sentence)) uses the same AI company, key and model: it needs no set-up of its own.

Two more settings under ✨ Ask AI:

- **✨ Ask AI button:**
  - **Hide:** no ✨ button on any Word card, and no Sentence part with 🌐 either (no AI on the card).
  - **Ask when I click** (the default): it asks only when you click ✨.
  - **Ask by itself for New Words:** the same, and also, when you click a **New** (blue) Word, it asks by itself after half a second. If you click several Words quickly, only the last one is asked. The same Word in the same sentence is never asked twice, and an answer is never saved by itself: click it to save it. **This sends a request for almost every New Word you click.** DeepSeek costs very little; bigger models can cost 10–50× more. It never translates by itself: 🌐 asks only when you click it.
- **Send the book name to Ask AI** (off at first): each request also sends the name of what you're reading, so the AI knows the story. For an EPUB that's its own title; for other files and notes, the file name. Never the folder. The Test button never sends it.

**Answers are kept until Obsidian closes:** go to another tab and back, and the Word card still shows the ✨ answer, without paying again. They're kept in memory only, never in a file. **↻** next to a kept answer asks once more (one more request); the new answer takes the old one's place.

#### The Meaning language

**Settings → Ob Reader → ✨ Ask AI → Meaning language** (after "Send the book name to Ask AI") is **the language ✨ Ask AI and 🌐 Translate answer in, for every book**. It's **中文 (Chinese) at first**, so English books work as before.

- **To change it,** click the box (the name is selected), type a language's name in your Obsidian language, its own name or its 2-letter code (`English`, `英语`, `en`), and pick it from the list, as in the box that asks a book's language. Typing a whole name and leaving the box works too; anything else goes back to the language you had.
- **One setting for every book:** it isn't saved per book or per language. Switch it when you change what you read, for example **中文 for English books and English for German and Danish books**.
- **Any language of the list works.** Chinese and English have their own words in the prompt (how to name a person or a place, the Word-form names on the "→" line); another language gets general ones.
- **The Dictionaries don't change with it:** English Words still get the Chinese Dictionary, German and Danish Words their English ones.
- **A change forgets the kept ✨ and 🌐 answers**, so no answer in the old language is shown. Your saved Meanings stay as they are.

**A word in another language** (an English word in a German book, such as the English page at the start of a Project Gutenberg book) gets its meaning in the Meaning language and **its language's name after it**: "这（英语）" with 中文, "this (English)" with English. The AI says which language the word is in; Ob Reader adds the name. If you save that answer, the Meaning keeps the name.

#### The two prompts

A **prompt** (提示词) is the text sent to the AI. Ob Reader has two, and you can change both. **To see them,** click the line **Prompts** at the end of Settings → ✨ Ask AI to open it:

- **Word meaning prompt:** what ✨ Ask AI asks.
- **Sentence translation prompt:** what 🌐 Translate asks.

In them, Ob Reader fills in these **placeholders** (占位符) just before sending:

| Placeholder | Becomes |
|---|---|
| `{word}` | the Word as written in the sentence ("Peter", not "peter") |
| `{sentence}` | the sentence you clicked in (for 🌐 in a comic: the whole Bubble) |
| `{context}` | the paragraph around the sentence (in a comic: all the page's Bubbles, one per line) |
| `{book}` | the book name. **A line with `{book}` is left out** when the book name isn't sent ("Send the book name to Ask AI" off, and always for the Test button) |
| `{language}` | the language of the answer, the [Meaning language](#the-meaning-language): "Simplified Chinese", "English" |
| `{text language}` | the book's language: "English", "German", "Danish" |
| `{text language tips}` | the book language's extra lines for ✨ (German and Danish: verbs in two parts, compound words, articles; see [Reading German and Danish](#reading-german-and-danish)). **A line with `{text language tips}` is left out** when the language has none (English) |
| `{name kinds}` | how to name a name's kind in the Meaning language: for 中文 "人名, 地名 or 机构名. Like this: 玛莎（人名）, 哥本哈根（地名）" |

- **The defaults name no language by hand:** they start "You help someone who speaks {language} read {text language}.", so one default serves every book and every Meaning language.
- **✨'s default doesn't use `{context}`:** it sends the Word and its sentence, as before 1.9.0. Add a line such as `Paragraph: {context}` to send the paragraph too.
- **The line asking for a JSON reply isn't in the box:** Ob Reader adds it at the end of the Word meaning prompt by itself, because the card can read only that kind of reply. Since 1.10.0 it also asks for the word's language (for the name after [a word in another language](#the-meaning-language)), so that works with a prompt you typed too.
- **Reset to default** brings the default text back. A box that's empty, or holds the default text, follows the default, so a better default in a later version reaches you.
- **A prompt you typed is kept as you typed it**, for every book and Meaning language. If it says "read English" or "in Chinese", German and Danish books get that too: click **Reset to default**, or write `{text language}` and `{language}` in its place.
- What you type is sent as it is: Ob Reader doesn't check that you kept `{sentence}`. Anything else in `{…}` stays as you typed it.
- **Test** asks about "run" with your Word meaning prompt, so it also checks that your prompt still gets a meaning back. It doesn't test the translation prompt.
- Changing a prompt keeps the answers you already have; **↻** asks again with the new prompt.

### Setting up Comics in the Reader (optional)

A comic's text is part of its pictures, so Ob Reader can't read it by itself. **Comics in the Reader** sends a page's picture to an AI model, which gives back the text of its speech bubbles, thought bubbles and captions (each one is a **Bubble**). Sound effects ("BLAM!") are left out. Each page is read **once**, then saved (see [When pages are read](#when-pages-are-read)).

**The same engine reads [Page text in scanned PDFs](#page-text-for-scanned-pdfs)**: there are no other settings for it.

Settings → Ob Reader → **Comics in the Reader** has an **Engine**, three ways to read pages:

| Engine | Where the page goes | Cost | Speed |
|---|---|---|---|
| **Gemini (Google)** (the default) | to Google | about a fifth of a US cent a page; a 25-page comic about $0.05 | about 2 seconds a page |
| **Ollama (this computer)** | nowhere: a small AI model on your own computer reads it | nothing | about 13 seconds a page, with a good graphics card |
| **Other OpenAI-style service** | to the address you type | the service's own price | depends on the service |

Picking Gemini or Ollama fills in its **API address** and **Model name** for you (for another service, you type them). The help text under the heading changes with the Engine.

#### Gemini

1. **Make a Gemini API key**, in [Google AI Studio](https://aistudio.google.com/) or in [Google Cloud](https://console.cloud.google.com/). In Google Cloud: **APIs & Services → Credentials → Create credentials → API key**, and limit it to the **Gemini API** (Generative Language API). Google ties a Gemini key to a **service account**: pick one when it asks (a project's existing one is fine).
2. Settings → Ob Reader → Comics in the Reader: **Engine: Gemini (Google)**. The address (`https://generativelanguage.googleapis.com/v1beta/openai/`) and the model (`gemini-3.5-flash-lite`) are filled in.
3. Click **Link…** next to **API key**, and save the key in Obsidian's secret storage as for [✨ Ask AI](#setting-up--ask-ai-optional): **Add secret…**, a name such as `gemini` in **ID**, the key in **Secret**, **Save**; then pick it and **Save**.
4. Click **Test**. Ob Reader reads a small picture with two speech bubbles. "✓ It works: read 2 Bubbles: …" means you're ready.

**Google's paid tier** (a billing account on the project): on the paid tier, Google doesn't use your pages to improve its products. A whole comic costs only a few cents there.

#### Ollama (on your own computer)

**Nothing leaves your computer, and nothing is paid.** It's slower, and it needs a graphics card with about **6 GB** of memory and about **3.3 GB** of disk for the model.

1. **Install Ollama** from [ollama.com](https://ollama.com). It starts with Windows; a llama icon shows by the clock.
2. **Download the model:** in a terminal (PowerShell), run:
   ```
   ollama pull qwen3-vl:4b-instruct
   ```
   (`qwen3.5:4b` works too. **Never use `qwen3-vl:4b`** without "-instruct": it thinks for minutes on every page.)
3. **Raise Ollama's context length to at least 8k:** open Ollama's settings (the llama icon → Settings) and set **Context length** to 8k or more. The default 4k is too small for a comic page.
4. Settings → Ob Reader → Comics in the Reader: **Engine: Ollama (this computer)**. The address (`http://localhost:11434/v1/`, "this computer") and the model (`qwen3-vl:4b-instruct`) are filled in. **API key stays empty.**
5. Click **Test**: "✓ It works: read 2 Bubbles: …".

A page takes about **13 seconds** (the first one longer, while the model loads), and the graphics card is busy meanwhile. If Test says something is wrong, it also says what to do:

| Test says | What to do |
|---|---|
| **Ollama isn't running** | Start Ollama from the Start menu, then Test again. |
| **Ollama's context length is too small** | Step 3: Context length 8k or more. |
| **Ollama doesn't have the model "…"** | Download it: `ollama pull` and the model's name. |

#### Another OpenAI-style service

Any online service that works the OpenAI way, with a model that reads pictures, can be tried. **Ob Reader is tuned and tested for Gemini 3.5 Flash-Lite; other services may work, but their results aren't checked.** Read a few pages and compare them with the picture: some models change words into other real words (in a test, DeepSeek read SONS as SONGS).

1. Settings → Ob Reader → Comics in the Reader: **Engine: Other OpenAI-style service**. **API address** and **Model name** are empty: type the service's own (see its guide). **Picking it empties the API key**, so a Gemini key is never sent to another service.
2. **API key:** only if the service asks for one. Save its key with **Link…** as for Gemini, then pick it.
3. **Box order:** how the model writes a Bubble's box, `[ymin, xmin, ymax, xmax] (Gemini's)` or `[xmin, ymin, xmax, ymax] (Qwen's)`. If the outline on the picture is in the wrong place, try the other one.
4. **Answer shape:** **JSON schema** works with most services. If the service refuses the request, try **JSON object** (DeepSeek, for example, has no JSON schema).
5. Click **Test**: "✓ It works: read 2 Bubbles: …".

The picture goes only to the address you type, and the price is the service's own: see its price list. Back to Gemini or Ollama, its address and model are filled in again.

**Keys never go into a terminal.** No engine needs one there. If a guide ever asks you to type a key into PowerShell, use `Read-Host -AsSecureString` (the key shows as `****`), never plain `Read-Host`, which shows it on screen.

---

## Network use

**Ob Reader uses the internet in four ways only, and only when you ask:** ✨ Ask AI, Comics in the Reader, Page text for scanned PDFs, and the Dictionary's Download button.

**The Download buttons** (Settings → Ob Reader → Dictionary) download `dictionary-en-zh.tsv` and `ECDICT-LICENSE.txt` (about 25 MB), or `dictionary-de-en.tsv` (about 15 MB) or `dictionary-da-en.tsv` (about 2 MB) and `WIKTIONARY-LICENSE.txt`, from this plugin's own release on GitHub, only when you click one. Nothing is sent but the request for the two files.

**✨ Ask AI** sends **the Word and its sentence** to the AI company you set in Settings → Ob Reader (for example DeepSeek), and **the book's name too, if you turn on "Send the book name to Ask AI"** (an EPUB's own title, or the file's or note's name; never its folder). It asks when you click ✨ Ask AI or the Test button, and **by itself when you click a New Word, if you choose "Ask by itself for New Words"** (each time costs a little money at the AI company). If you add `{context}` to its prompt, the paragraph goes too. Nothing else is sent: no Vocabulary, no Reading log.

**🌐 Translate** sends **the sentence and the paragraph around it** (in a comic, the Bubble and all the page's Bubbles) to the same AI company, with the book's name only if "Send the book name to Ask AI" is on. It asks only when you click 🌐 or ↻, or run "Translate the sentence"; never by itself.

**Comics in the Reader** sends **the page's picture**, and nothing else, to the address in Settings → Ob Reader → Comics in the Reader (Google, for Gemini; the service you typed, for Other OpenAI-style service). It sends pages only when you click **Read this page** or **Read all pages** (with the default "When a page is read: Only when I click"); with the other two choices, also when you open an unread page (and the next page, read ahead) or open a comic (every unread page; see [When pages are read](#when-pages-are-read)). It also sends one when you click **Read this page again**, when you run **"Read all pages of this comic"**, and when you click **Test** (a small picture Ob Reader draws). A page read once is saved and never sent again. Each page costs a little at Google (about a fifth of a US cent); another service has its own price. On Google's paid tier, your pages are not used to improve Google's products. **With the Ollama engine nothing leaves your computer:** the picture goes to `localhost`, "this computer".

**Page text for scanned PDFs** sends **one PDF page, drawn as a picture**, and the book's language (if it's set), to the same address as Comics in the Reader. It sends a page only when you click the **Page text** button in a Shelf PDF's tab, run **"Read this PDF page"**, or click **Read this page**, **Read this page again** or **Read it with AI anyway** in the Page text tab. Nothing is sent by itself, and a page read once is saved and never sent again. The PDF's name and the rest of the PDF are never sent. With Ollama, nothing leaves your computer.

Your API keys are kept in **Obsidian's secret storage**, on this computer only, outside your vault. Ob Reader's settings file (`data.json`) keeps only the secret's name, so syncing or sharing your vault never carries the key. Other plugins that need the same key can pick the same secret. On another computer, you type the key once more.

Once downloaded, the Dictionaries (ECDICT and Wiktionary) work offline.

**Plain view never goes online.** A book's pages may show only pictures, fonts and styles from inside the book itself. A web link in a book (`http:`, `https:` or `mailto:`) opens in your web browser only when you click it; other kinds of links in a book do nothing.

**Scripts in a book never run.** An EPUB can carry small programs (scripts). Inside Obsidian such a script could reach your files, so Plain view always removes them before a page shows.

**Read aloud never goes online.** 🔊 uses the voices on your computer, and only voices that work without the internet are offered (see [Read aloud](#read-aloud)).

**Audio never goes online.** A book's sound files play on your computer, and nothing about them is ever sent anywhere.

---

## How reading works

### Three ways to open a Text

1. **Right-click** the file in the file list → **🎓 Open in Ob Reader**. This is the way in the first time.
2. In a note you've read in the Reader before, click the **🎓** icon at the top right. In the Reader, **✕** goes back to the normal note (see [Notes and 🎓](#notes-and-)).
3. **An EPUB, a comic or a `.txt` book** opens in Plain view the first time you click it. Click **🎓** at the top right to read it in the Reader; **✕** goes back to Plain view (see [Books in the Reader](#books-in-the-reader) and [Comics in the Reader](#comics-in-the-reader)).

### Notes and 🎓

- **The first time a note opens in the Reader**, a box asks **"What language is this note?"**. Choose its language and click **Open in the Reader**. The answer is saved in `_Ob Reader/Files.json`, so it's asked only once.
  - **English, German or Danish:** the Reader opens.
  - **Another language:** a message says "The Reader doesn't support … yet", and you stay in the note.
  - **Each language has its own Vocabulary** (see [Reading German and Danish](#reading-german-and-danish)), so a German or Danish note never fills your English Vocabulary.
- **A `language:` property** (属性) in the note, such as `language: de`, `German` or `Deutsch`, **fills in the box** for you; you still click to confirm. Ob Reader only reads the property; **it never writes into your note**.
- **🎓 shows only on notes you've read in the Reader before** (or given a language), and only if their language is English, German or Danish (or not chosen yet). A shopping list or a diary has no 🎓. For any other note, use right-click → **Open in Ob Reader**.
- **To change a note's language: right-click it in the file list → "Change language…".** Changing it to English, German or Danish brings its 🎓 back.
- Notes are never on the Shelf: the Shelf is for books.

### The Reader belongs to one file

If you leave a **note** and later click it in the file list, it opens as a **normal note**. Click 🎓 to read it again, or use Obsidian's **←** button to go back to the Reader.

**A book file is different:** it opens in the view you used last, the Reader or Plain view (see [A book reopens in the view you used last](#a-book-reopens-in-the-view-you-used-last)).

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

Capitals don't matter: "Shop", "shop" and "SHOP" are one Word, with one color everywhere. In German too: "Essen" (food) and "essen" (to eat) are one Word, with one Status, and the Word card shows both.

**Each language has its own Statuses:** English "die" and German "die" are two different Words, in two Vocabularies.

### The Word card

Click a Word, and the **Word card** in the right sidebar shows it: **🔊** to hear it (see [Read aloud](#read-aloud)), its phonetics, the six Status buttons, its meanings from the Dictionary (Chinese for English Words, English for German and Danish Words), a box to type your own meaning, the **Sentence** part with 🌐 Translate (see [Translating the sentence](#translating-the-sentence)), and its saved Sentences, each with its own 🔊. It also opens beside the [Vocabulary page](#the-word-card-beside-the-list).

- **Click a meaning button on a blue Word**, and the Word is saved as Learning 1 with that Meaning, and with the sentence you clicked in.
- Click a Status button to change the Status. **New** takes the Word out of your Vocabulary (you can Undo it).
- A Word keeps up to 5 Sentences. **+ Add this sentence** adds the one you're reading.
- For a Word form such as "saw", the card also shows its Base form: "saw → see (past tense · 过去式)", with see's meanings. The kind is named in the interface language and then in the [Meaning language](#the-meaning-language) (if it's Chinese or English); when both are the same, it's named once: with the 简体中文 interface, "saw → see (过去式)". German and Danish Word forms, and a Word form with two Base forms (Danish "læste"): see [Reading German and Danish](#reading-german-and-danish).
- **A long meaning wraps** onto two or three lines inside its button, so it never runs past a narrow sidebar's edge.

### Translating the sentence

Under the box for your own meaning, the Word card has a **Sentence** part: the sentence you clicked the Word in, small and grey, folded to 2 lines (click it to see it whole, click again to fold it), and **🌐 Translate**. It needs [✨ Ask AI](#setting-up--ask-ai-optional) set up; it uses the same AI company.

- **Click 🌐 Translate:** "🌐 Translating…", then the translation of **only that sentence** into the [Meaning language](#the-meaning-language) (中文 at first), as plain text you can select and copy. The sentence opens, so you see both together.
- **The paragraph goes along as context** (上下文), so the translation fits the story (a "he" or "it" the paragraph explains). **In a comic, the whole Bubble is translated**, with all the page's Bubbles as context.
- **↻** next to a translation translates once more (one more request); the new translation takes the old one's place.
- **Translations are kept until Obsidian closes**, in memory only: another Word in the same sentence, or a tab switch and back, shows the same translation without paying again. They're never saved with the Word, in the Vocabulary or in the Anki export.
- **The command "Translate the sentence"** (Ctrl+P; no key at first, give it your own in Settings → Hotkeys) does what 🌐 does, for the Word you clicked last. It's in the list only while the tab you used last is a Reader with a clicked Word. Pressed again on a sentence that's translated (or being translated), it sends nothing: asking again is ↻.
- **Only in the Reader** (books, notes and comics). Not in Plain view, Shelf PDFs or Page text. With **"✨ Ask AI button: Hide"** there's no Sentence part, and the command isn't in the list.
- What 🌐 asks is the **Sentence translation prompt**; you can change it (see [The two prompts](#the-two-prompts)).

### Pages and Finish page

A long Text is shown one Page at a time (Settings → Reader → **Page size**). **←** and **→** turn the Page.

**✓ 27 New → Known, next page** marks every blue Word left on the Page as Known, then turns the Page. A message with **Undo** appears (Settings → General → **Message time**).

**The keys**, in every Text (notes and books), while the Reader is the tab in front and you're not typing in a box:

| Key | What it does |
|---|---|
| **←** or **Page Up** | back |
| **→** or **Page Down** | forward |
| **Enter** | the Finish page button ("✓ … New → Known, next page") |

On a Page taller than the window (Long pages, or No pages), the keys first scroll down one screen, and turn the Page only at the bottom (going back: at the top). The buttons on the screen always turn at once. Enter in the Word card's meaning box still just saves your meaning.

### The Count bar: two kinds of %

The colored bar above the Text counts **the whole Text**, not only this Page. Its numbers use two kinds of counting:

- **The bar, its tooltips and "Known 80%" count each different Word once.** "New: 93%" means 93% of the different Words in this Text are New. A Known "the" counts once, not fifty times.
- **"Reading: 1 New word in every 5 (21%)" counts every word, repeats too.** It tells you how often you'll meet a New word while you read. A New "cat" that comes three times counts three times.
- **"With Learning: 1 in every 4 (25%)", the line under it, counts New and Learning 1, 2 and 3 words together**, every word, repeats too. Learning Words are still unfamiliar, so this tells you how often you'll meet a word you don't know well yet. Known and Ignored words aren't counted. **When the Text has no Learning Words, this line isn't shown** (it would only say the same as the line above).

---

## Reading German and Danish

**The Reader reads German** (Deutsch, since version 1.10.0) **and Danish** (Dansk, since version 1.11.0) as well as English. A book, a comic or a `.md` note whose language is **Deutsch** (`de`) or **Dansk** (`da`) opens in the Reader with colors, Statuses, the Word card and the Count bar, as English ones do.

**Before your first German or Danish book:**

1. **Download its Dictionary:** Settings → Ob Reader → Dictionary → **German → English (Wiktionary)** (about 15 MB) or **Danish → English (Wiktionary)** (about 2 MB) → **Download** (see [The Dictionary](#the-dictionary)).
2. **Choose the Meaning language** for ✨ and 🌐 (Settings → Ob Reader → ✨ Ask AI → [Meaning language](#the-meaning-language)). It's 中文 at first; if you want English answers for German and Danish books, choose **English**, and switch back to 中文 for your English books.
3. **Open the book.** The first time, choose **Deutsch** or **Dansk** in the language box, then click **🎓**.

### The Word card for a German or Danish Word

```
 Haus                                           ← the Word
 /haʊ̯s/                                         ← IPA, from Wiktionary
 [the six Status buttons]
 n. das  [house] [building] [home] [household]  ← label, article (grey), one button per meaning
```

- **The meanings are English**, from Wiktionary. A noun's article shows in grey after its "n.": **der / die / das** in German, **en / et** in Danish ("hus": "n. et", "bil": "n. en"). A noun with two genders shows both: "der/das", "en/et". A spelling that is two nouns shows two lines (German "See": "n. der" lake, "n. die" sea; Danish "øl": "n. et" beer, the drink, "n. en" a beer, a serving).
- **One button per meaning.** A Wiktionary meaning can have commas inside ("to go, to walk" is one button). Long meanings wrap inside their button. "+5" shows the rest, as for English.
- **Clicking a meaning saves it as "n. house"** (the article isn't saved with it; ✨'s answer has it).
- **IPA** shows when Wiktionary has it: about 6 German Words in 10, about 3 Danish Words in 10. There are **no exam labels** for German or Danish.
- **"Essen" and "essen"** are one Word: the card shows the noun's line and the verb's line.

### German and Danish Word forms

Click "ging", and the card shows **"ging → gehen (past tense · 过去式)"**, then gehen's meanings, as "saw → see" does in English. German added five kinds to English's (in 1.10.0), and Danish two more (in 1.11.0): **definite form** (定指形式: Danish says "the house" with an ending, *huset*) and **passive** (被动式):

| Kind | 简体中文 | German | Danish |
|---|---|---|---|
| past tense | 过去式 | ging → gehen | gik → gå |
| past participle | 过去分词 | gegangen → gehen | gået → gå |
| present tense | 现在时 | gehst, geht → gehen | går → gå |
| subjunctive | 虚拟式 | ginge → gehen | |
| imperative | 命令式 | geh → gehen | spis → spise |
| **passive** (1.11.0) | 被动式 | | spises → spise |
| plural | 复数 | Häuser → Haus | huse → hus |
| **definite form** (1.11.0) | 定指形式 | | huset → hus, bilen → bil |
| case form | 变格形式 | Hauses → Haus | husets → hus |
| inflected form | 词尾变化 | schönen → schön | smukke → smuk |
| comparative | 比较级 | schöner → schön | større → stor |
| superlative | 最高级 | schönsten → schön | største → stor |

- **Several kinds at once:** "Häusern → Haus (plural, case form · 复数, 变格形式)", "husene → hus (plural, definite form · 复数, 定指形式)". A form whose kind isn't in the list shows only its Base form: "gehend → gehen".
- **Every Base form (since 1.11.0):** a Word form that belongs to two words shows a "→" line for each, each with its own meanings. Danish "læste" shows "læste → læse (past tense, past participle)" (to read), then "læste → læst (plural)" (a shoe last). The likelier one comes first (Danish: the one with more meanings; German: the Dictionary's order). German too: "liebe → lieb (inflected form)" and "liebe → lieben (present tense, subjunctive, imperative)". **For German, click ⟳ (Download again)** on German → English (Wiktionary) in Settings → Ob Reader → Dictionary to get the new file; a German Dictionary downloaded with 1.10.0 keeps working, with one "→" line per Word.
- **A Word with meanings of its own** usually shows its "→" lines first and then "…'s own meanings". When every "→" line is weak (only an imperative, or a form with no kind), its own meanings come first: Danish "hus" shows "house", then "hus → huse (imperative)".
- **Articles have no "→" line:** German "die", "dem", "den" are forms of "der" (Danish "ene", "ét" of "en"), but the article's meanings would mislead there, so their card shows only the Status buttons and ✨. Pronoun forms keep it ("ihm → er").
- **German, written small or with a capital:** "haus" is also a form of the verb "hausen", so **only "haus" written small** shows "haus → hausen"; "Haus" shows the noun. The same for "schöner" (comparative) and "Schöner". **Known small gap:** a form at a sentence start, written with a capital ("Schöner Tag!"), shows no "→" line.

### German and Danish Words in the text

- **Short forms with a dot are one Word** and don't end the sentence. German: "usw.", "bzw.", "z.B.", "d.h.", "Nr.", "Dr.", "ca.", "evtl.", "vgl." and more ("z. B." with a space is two Words, a known small gap). Danish: "osv.", "dvs.", "ca.", "nr.", "kr.", "kl.", "evt.", "pga.", "mht.", "jf." and more. Not "mia.": "Mia" is a name, so "… Mia." ends a sentence.
- **Short forms with dots inside** ("f.eks.", "bl.a.", "el.lign.") are one Word when the Dictionary has them. This rule is for every language since 1.11.0, so English "Ph.D." and "M.Sc." are one Word too.
- **German "geht's", "gibt's", "hab'"** are one Word when the Dictionary has them; else "geht" and a plain "'s". Danish has no owning "'s" ("Peters bog").
- „…“, »…« and ‚…‘ are plain text, as English quote marks are. ä ö ü ß and æ ø å are letters inside Words.
- **Compound words** (German "Donaudampfschiff", Danish "sommerhus") are one Word. Many aren't in the Dictionary: ✨ gives their parts.
- **Verbs in two parts** (German "fängt … an", Danish "står … op") are two Words: only ✨ joins them, because it sees the sentence.
- **Old Danish spelling:** books from before 1948 (as most free Danish books on Project Gutenberg) write nouns with a capital and "aa" for "å". Some of their Words aren't in the Dictionary and show no meanings; ✨ still helps.

### ✨ Ask AI and 🌐 Translate for German and Danish

With the default prompt, ✨ answers in the [Meaning language](#the-meaning-language), and for a German or Danish Word it also gives:

- **the whole verb in two parts:** on "fängt" in "Er fängt morgen an.": "to begin (anfangen)", or with 中文 "开始（anfangen）"; on "står" in "Han står tidligt op.": "… (stå op)";
- **a compound word's parts:** "… (Donau + Dampf + Schiff)", "… (sommer + hus)";
- **a noun with its article:** German "das Haus: house", or "das Haus：房子"; Danish the base form with *en* / *et*, since "the" is an ending there: on "huset", "et hus: the house".

They're all in the one meaning, so saving it saves them too. **🌐 Translate** translates a German or Danish sentence into the Meaning language, with its paragraph as context, as for English.

### Your German and Danish words

- **`German Vocabulary.csv`** and **`Danish Vocabulary.csv`**, in `_Ob Reader/Vocabularies/` beside `English Vocabulary.csv`, are made at your first save in that language. They have the same columns, and open in Excel the same way.
- **Each has its own backups** ("German Vocabulary 2026-12-17.csv", "Danish Vocabulary 2026-12-17.csv" in `_Ob Reader/Backups/`), its own **safety stop** and its own **Undo**: undoing German "die" never touches English "die".
- **Its own Anki file:** pick **Deutsch (German)** or **Dansk (Danish)** beside Export for Anki → `Anki export German.csv` (deck "Ob Reader German") or `Anki export Danish.csv` (deck "Ob Reader Danish"); see [Using Export for Anki](#using-export-for-anki).
- **Reading log** rows for a German book say Deutsch / de, for a Danish book Dansk / da.

### German and Danish comics

A German or Danish comic opens in the Reader like an English one, and the engine is told it's "a German comic" or "a Danish comic". **How well the engines read German and Danish comic pages hasn't been tested**: compare a few pages with the picture, and fix a Bubble if needed (see [Fixing a Bubble](#fixing-a-bubble)).

---

## Reading books in Plain view

**Plain view** is for reading, not for learning words: no colored Words, no Word card, just the book in Obsidian's light or dark colors. The only color on the text is your own [highlights](#highlights). It works for every language.

| File | How it opens in Plain view |
|---|---|
| `.epub` | An e-book, with its own pictures, fonts and layout. The text and background always take Obsidian's colors. |
| `.txt` | As a book: the lines are joined into paragraphs, and the book is cut into chapters at heading lines such as "Chapter 3" or "第三章" (in English, Chinese, German, Danish, French, Spanish, Italian, Portuguese, Russian, Japanese and Korean). A `.txt` with no headings is cut into parts of about the same size. |
| `.cbz` | A comic: the pictures inside the `.cbz` (a zip file), in the order of their names. |

Click the file in the file list to open it. `.md` notes still open as normal notes, and PDF files in Obsidian's own PDF view.

### The first time: the book's language

The first time you open a book, a box asks **"What language is this book?"**. Type its name in your Obsidian language, its own name or its 2-letter code (`德语`, `Deutsch` or `de`), pick it from the list and click **Open book**. For most EPUBs, and comics with a `ComicInfo.xml` (see [Comics](#comics)), the box is already filled in from the book.

A book that isn't on the Shelf also has a line **"☐ Add to the Shelf"** in this box, unticked. Tick it to put the book on the [Shelf](#the-shelf) as it opens.

If you close the box without an answer, the tab says "Choose this book's language to open it." with a button to ask again.

Ob Reader uses the language for a `.txt`'s chapter headings and old encoding, for 🎓 (the Reader reads English, German and Danish), for counting words, and for the Reading log.

**To change a book's language later: right-click the file in the file list → "Change language…".**

### Moving through a book

- **← and →** under the book turn the page. They're grey at the very start and the very end.
- **The keys:** ← →, Page Up and Page Down, while the book's tab is in front (click the page first).
- **The mouse wheel:** one roll turns one page.
- **The Progress line** between ← and → names the chapter and how far you are: "Chapter III. A Caucus-Race · 31%". **Click or drag its bar** to go to any place in the book.
- **☰** at the top right has two tabs: **Contents** lists the book's chapters (click one to go there), and **Bookmarks** lists your [page bookmarks](#page-bookmarks). See [☰ on the left](#-on-the-left).
- **Links** inside the book jump to their place.
- **Scrolling:** with **Move: Scroll** (in the Aa panel), you scroll down through each chapter. At a chapter's end, one more roll of the wheel goes on to the next chapter. **↑ ↓** scroll too, wherever you clicked in the tab (since 1.12.0: also after a click on → or the bar).

### ☰ on the left

Since 1.14.0, **☰ opens on the left, inside the book's tab**, in Plain view and in the Reader. It doesn't cover the page, so it can stay open while you read; click ☰ again to close it.

- **A line with lines under it folds:** click its arrow. **Fold all / Unfold all** at the top does it for every line. At first, only the part you're reading is unfolded.
- **Drag the line at its right edge** to make the list wider or narrower. The width is remembered.
- **A long name** is cut with "…"; point at it to see the whole name.
- **The next book opens with ☰ too,** if you left it open. A comic never does: its picture needs the room.
- **In a narrow tab** ☰ opens as a small panel over the page, as before.

A PDF's ☰ hasn't changed.

### The Aa panel: how books look

Click **Aa** at the top right of a book's tab. A change shows at once, in every open book, and stays for all books.

| Setting | Choices |
|---|---|
| **Move** | Turn pages (the default) or Scroll |
| **Font size** | 60% … 200% of the book's own size (100% by default) |
| **Line spacing** | 1.0 (tight) … 2.4 (very open), 1.4 by default |
| **Pages** | One page, or Two pages side by side (the default). Two pages only show when you turn pages and the tab is wider than tall. |
| **Show highlights** | On (the default) or Off: the colors on the words of your Excerpt notes (see [Highlights](#highlights)). Since 1.16.0; also for the PDFs on the Shelf. |

The same five settings are in **Settings → Ob Reader → Plain view → Books**.

### Comics

- **The cover shows alone**, then two pages side by side: "Pages 2–3 of 12" on the Progress line.
- ← →, the keys, the wheel and the bar move through a comic as through a book. A comic's ☰ lists its pages and its [page bookmarks](#page-bookmarks).
- **Go to page:** click "Page 7 of 30" on the Progress line, type a page number and press **Enter**. Esc, or a click somewhere else, cancels.
- **Big comics open quickly.** Ob Reader reads a `.cbz` from the disk **by pieces**, only the pages it shows, not the whole file at once. So a comic of 1.5 GB opens at once, and Obsidian stays quick: opening a comic adds about 100 MB of memory, whatever its size.
- **The next page is made ready while you read** (with Two pages: the next two), so → shows it almost at once.
- **Ctrl + wheel zooms in** on the page, around the mouse, up to 400%. With Two pages, both pages zoom together. While zoomed:
  - **drag** the page to move it (the mouse is a hand);
  - **the wheel** (without Ctrl) or **↑ ↓** move the page up and down, and **Shift + wheel** sideways; it never turns the page;
  - **Ctrl + wheel the other way** zooms out, down to the fit;
  - **a page turn, Esc or a double-click** goes back to the fit. The zoom is never saved.

  In an EPUB or a `.txt`, Ctrl + wheel does what it did before.
- **A comic's Aa panel** has:
  - **Pages:** One page or Two pages (the default).
  - **Fit:** Whole page (the default) or Page width. With Page width, the page fills the tab's width: the wheel moves down the page first (**↑ ↓** scroll it too), and one more roll at the bottom turns to the next page.
  - Under **This comic**, **Direction:** Left to right, or Right to left (manga, 漫画). In Right to left, ← goes forward and the bar fills from the right.
- **Pages and Fit are for every comic**, and also in **Settings → Ob Reader → Plain view → Comics**. **Direction belongs to this comic only**, so it's only in the comic's Aa panel.
- **`ComicInfo.xml`:** many `.cbz` files carry this small file inside. If it says `<Manga>YesAndRightToLeft</Manga>`, the comic reads right to left; its `<LanguageISO>` fills in the language box. A direction you choose in the Aa panel always wins.

### A `.txt` that isn't saved as UTF-8

Ob Reader reads a `.txt` as UTF-8 (today's usual way to save text). If that fails, it tries the old encoding (编码) of the book's language, such as GBK for Chinese or Windows-1252 for English. If that fails too, the tab says:

> This file isn't saved as UTF-8. Open it in Notepad → Save as → Encoding: UTF-8.

So: open the file in Windows **Notepad**, click **File → Save as**, choose **Encoding: UTF-8** at the bottom, and save it over the old file. The book's tab reads it again by itself.

### Where you were (Bookmarks)

Every book reopens where you left it, also after Obsidian restarts. Its **Bookmark** is saved after you move (not when you only resize the window), in `_Ob Reader/Files.json`. If a `.txt` changes while it's open (you edit it in another program), it reloads at about the same place.

Plain view and the Reader each keep **their own Bookmark** for a book (see [Your place in a book](#your-place-in-a-book)).

### 🎓 on a book

Every book in Plain view (an EPUB, a comic or a `.txt`) has **🎓** at the top right.

- **An English, German or Danish book:** 🎓 opens it in the Reader, in the same tab (see [Books in the Reader](#books-in-the-reader); for a comic, [Comics in the Reader](#comics-in-the-reader)).
- **Another language:** a message says "The Reader doesn't support … yet", and you keep reading in Plain view.

### Popout windows

You can move a book's tab into its own window (right-click the tab → **Move to new window**, or drag the tab out), but **the page you're on loses Ob Reader's look there**: it shows in the book's own colors (often black on white, also in a dark theme), with the book's own font size and line spacing, and it doesn't follow a theme change. Turning to the next chapter, or closing and opening the book again in that window, brings the look back. A book opened in the main window isn't affected.

---

## Books in the Reader

**🎓 on an English, German or Danish EPUB or `.txt` opens it in the Reader, one Chapter at a time**, with colors, the Word card and the Count bar, like a lesson in LingQ.

```
┌ V. DULCE DOMUM ──────────────────────────────── ☰  ⟳  ✕ ┐
│ The Wind in the Willows        ← small and grey: the book's title
│ V. DULCE DOMUM                 ← big: this Chapter's name
│ ███████▓▓▓░░░░░░░░             ← the Count bar: this Chapter only
│
│   The sheep ran huddling together against …
│
│              [✓ 27 New → Known, next page]
│ ←             Page 3 of 30            VI. MR. TOAD →
└─────────────────────────────────────────────────────────┘
```

While a big book is read, the tab may say "Opening the book…" for a moment.

### What one Chapter is

- **Each line of the book's Contents starts a Chapter** (every level: in a book of books, each chapter line too). A Chapter's name is its Contents line, exactly as the book writes it.
- **Tiny pieces join the next one:** a piece with fewer than 50 Words (a cover, a title page) joins the Chapter after it. Its name is then both lines, such as "CHAPTER I · The Wrong Door".
- **A long Chapter is cut into Parts:** over 6,500 Words, it's cut into Parts of about the same size, ending at a paragraph's end: "THE LURE OF THE WYRM (part 1)", "(part 2)"…
- **A book with no Contents** is cut into "Part 1, Part 2, …".
- **A `.txt`:** its chapter headings (the same ones Plain view finds) start the Chapters. A `.txt` with no headings uses Plain view's own parts, "Part 1, Part 2, …", so Part 3 is the same text in both views.
- Text before the first Contents line is a Chapter named after the book. Nothing is skipped.

The Count bar counts the open Chapter (or Part) only: "can I read this chapter?"

### What the Reader shows from a book

The same as for a note: **plain paragraphs, headings and "•" list items**, with Obsidian's font. Line breaks inside a paragraph (poems, addresses) stay.

- **Pictures are left out**, and so are **footnote marks** ("representation¹" reads "representation"). A footnote's own text stays where the book puts it.
- **Italic and bold show as normal text.** Each table cell is its own line.
- **The Chapter's heading is shown once:** it's the big title at the top, so the same words at the start of the text are hidden (and not counted).
- **It never changes your book file.**

### Moving through a book

- **☰** (at the top right) lists the book's Contents on the left of the page, the same list as in Plain view (see [☰ on the left](#-on-the-left)). The Chapter you're reading is marked. Click a line to open that Chapter at its first Page. A Chapter cut into Parts shows "part 1, part 2" under it.
- **✓ in ☰ marks the Chapters you've finished:** a Chapter gets a small ✓ on the right of its line when **every Word in it is in your Vocabulary** (0 New Words, the blue ones; any Status counts) **and** your place in the Reader is past it. The last Chapter gets ✓ when it has 0 New Words and you've reached the book's last Page. Hover over ✓: "Read, with 0 New Words".
  - A Chapter cut into Parts gets ✓ when all its Parts have 0 New Words; each "part n" line under it follows the same rule.
  - A Contents line that's only a heading (with Chapters under it) gets ✓ when every Chapter under it has one.
  - **Going back** to an earlier Chapter moves your place back, so the ✓ of the later Chapters hide until you move forward again.
  - Nothing is saved for ✓: it's worked out each time ☰ opens. Plain view's ☰ has no ✓.
- **On a Chapter's last Page, → names the next Chapter** ("VI. MR. TOAD →") and opens it. **On its first Page, ← names the one before** and opens it at its last Page.
- **Finish page on a Chapter's last Page** says "✓ 27 New → Known, next chapter": it marks the Words, then opens the next Chapter. **Undo** brings you back to that Page.
- **The keys** work as in every Text: ← / Page Up, → / Page Down, Enter (see [Pages and Finish page](#pages-and-finish-page)). They cross Chapters like the buttons.
- **The book's last Page:** → is grey, and a small line says "End of the book." Finish page there only marks the Words. (Ob Reader never marks a book Finished by itself: that's on the [Shelf](#reading-states).)

### Your place in a book

- **Plain view and the Reader each keep their own place** in a book. 🎓 and ✕ never move each other's place.
- **The Reader reopens a book at the same Page of the same Chapter**, also after Obsidian restarts. If the book file changed (a `.txt` you edited, for example), it opens at about the same distance into the book.
- **A Sentence saved from a book** shows the book's file name without `.epub` (or `.txt`) under it, on the Word card and in Anki.
- **Reading across several Chapters in one sitting** is one Reading log row, with the book's path in the File column.

### A book reopens in the view you used last

**An EPUB, a comic or a `.txt` opens in the view you used last**, from everywhere: the file list, a link, Ctrl-click, the Quick switcher, a Shelf card, and the tabs Obsidian brings back when it starts.

- **Only three things change it:** **🎓** (→ the Reader), **✕** in the Reader (→ Plain view), and the **"Open in …"** lines in a Shelf card's menu.
- **Nothing chosen yet = Plain view.** Books in a language the Reader doesn't read (not English, German or Danish) always open in Plain view.
- **🎓 and ✕ don't add a step to the tab's history:** Obsidian's **←** after 🎓 goes back to what you had before the book.
- `.md` notes and PDFs don't change: they open as before.

### Sync reading progress

**⟳** in the Reader's tab header (only in a book or a comic), or the command **"Sync reading progress"** (Ctrl+P; you can give it a hotkey), **moves Plain view's place to the start of the Chapter you're reading in the Reader**.

It asks first:

```
┌ Sync reading progress ────────────────────────────┐
│ Plain view will open at "V. DULCE DOMUM" (23%).    │
│ Its place now (41%) will be replaced.              │
│                               [Cancel]  [Sync]     │
└────────────────────────────────────────────────────┘
```

- **Sync** (or Enter) replaces Plain view's place; **Cancel** (or Esc) changes nothing. A message says "Plain view now opens at V. DULCE DOMUM.", and you stay in the Reader. A Plain view tab of the same book that's open somewhere else moves at once.
- It goes **one way only**: from the Reader to Plain view. There's no Undo. It writes no Reading log row.
- From Part 2 or 3 of a cut Chapter, Plain view goes to the Chapter's start.
- **In a comic,** Sync moves Plain view to the page you're on in the Reader: "Plain view will open at Page 7 (29%)." With Two pages, Plain view opens the pair that has that page.

---

## Comics in the Reader

**🎓 on an English, German or Danish comic (`.cbz`) opens it in the Reader, one page at a time:** the page's picture on the left, and its **Bubbles** (the text of its speech bubbles, thought bubbles and captions) on the right, as colored Words. Click a Word: the Word card, saving a Word, ✨ Ask AI and the Count bar all work as in any Text.

```
┌ Batman 01 ─────────────────────────────────── ☰  ⟳  ✕ ┐
│ ┌──────────────┐ ┃ Batman 01                           │
│ │              │ ┃ Page 7                              │
│ │  the page's  │ ┃ ███████▓▓▓░░░░░░░                   │
│ │   picture    │ ┃                                     │
│ │              │ ┃ WHERE DID HE GO?                    │
│ │              │ ┃ I DON'T KNOW. CHECK THE ROOF.       │
│ └──────────────┘ ┃      [✓ 4 New → Known, next page]   │
│                  ┃ ← Page 6     Page 7 of 24    Page 8 →│
└───────────────────────────────────────────────────────┘
```

The comic first needs **Comics in the Reader set up** in Settings (see [Setting up Comics in the Reader](#setting-up-comics-in-the-reader-optional)). Without it, the Reader shows the picture and the line "Tip: set up Comics in the Reader in Settings to read this page's text."

- **The drag line** (┃) between the picture and the text: drag it to make the picture wider or narrower. It stays where you left it, for every comic.
- **Click the picture** to zoom in: it fills the tab's width, and you scroll down it. Click again to go back. Your choice stays for the next pages and every comic.
- **While the picture is zoomed, ↑ ↓ and Space scroll the picture**, even after you clicked a Word or something on the Word card (since 1.11.1): ↑ ↓ a small step, **Space** one screen down, **Shift + Space** one screen up. On a comic with [Audio](#audiobooks), Space still plays or pauses (Shift + Space still scrolls). When the picture isn't zoomed, and while you type in a box, the keys work as before.
- **Ctrl + wheel on the picture zooms in** around the mouse, up to 400%, and back down to the fit. **Drag** to move the zoomed picture (a drag isn't a click); ↑ ↓ and Space move it too. **The zoomed picture can be moved over the whole page**, to its very top and bottom, also when you Ctrl-zoom after a click zoom (not only the part that was on screen). **Esc** goes back to the fit; after a click zoom it shows the part you were looking at. **A page turn** goes back to the fit, at the top of the new page. The Ctrl zoom is never saved. While Ctrl-zoomed, the Bubble outline isn't shown; it comes back at the fit.
- **The next page's picture is made ready while you read**, so → shows it almost at once, also in a big comic.
- **With the mouse on a Bubble**, an outline shows where it is on the picture. The outline is approximate: sometimes a little loose, or a little above the text.
- **One comic page is one Text:** the Count bar counts this page's Bubbles. A page has no Pages inside it.
- **English, German and Danish comics.** A comic in another language stays in Plain view, as other books do. German and Danish comic pages haven't been tested (see [German and Danish comics](#german-and-danish-comics)).

### When pages are read

**Settings → Ob Reader → Comics in the Reader → "When a page is read"** decides when a page is sent to be read:

| Choice | What happens |
|---|---|
| **Only when I click** (the default) | An unread page shows its picture and "This page hasn't been read yet.", with **Read this page** and **Read all pages**. Nothing is sent until you click. |
| **This page and the next** | A page is read when you open it ("Reading the text…" for a moment: about 2 seconds with Gemini, about 13 with Ollama), and the next page is read while you read this one, so turning the page is usually at once. |
| **The whole comic when I open it** | Opening a comic reads the open page, then every unread page ("Reading pages: 7 of 24", with **Stop**). |

**The last two read ahead: those pages are sent (and, with a paid service, paid for) even if you stop reading.**

- **Read once, then saved** in `_Ob Reader/Comic text/` (see [The files Ob Reader writes](#the-files-ob-reader-writes)). Opening the page again, also offline, costs nothing.
- **"No text on this page."** shows on a page with no Bubbles (a picture-only page).
- **If reading fails** (no internet, Ollama not running…), a message says why, with **Try again**.
- **To read every page ahead** (for example before going offline), click **Read all pages** on an unread page, or press **Ctrl+P** and run **"Read all pages of this comic"** (you can give it a hotkey). It starts from the page on screen. A message counts "Reading pages: 7 of 24", with **Stop**. At the end: "Read 20 pages (4 were already read)."
  - Pages already read are skipped, and your fixed Bubbles are never replaced.
  - **Stop** finishes the page being read, saves it and stops. Click **Read all pages**, or run the command, again to carry on where it stopped.
  - If a page fails, it stops with the reason; the pages read before it stay saved.
  - **The cost:** with Gemini, about $0.05 for a 25-page comic. With Ollama, nothing, but a 25-page comic takes 5–6 minutes, and the graphics card is busy meanwhile.

### Moving through a comic

- **← "Page 6"** and **"Page 8" →** under the Bubbles turn the page, and so do the keys: ← / Page Up, → / Page Down (see [Pages and Finish page](#pages-and-finish-page)).
- **Finish page** ("✓ 4 New → Known, next page", or **Enter**) marks the page's blue Words Known and opens the next page. **Undo** brings you back.
- **The last page:** → is grey, and a small line says "End of the comic."
- **☰** lists every page ("Page 1 … Page 24"); the one on screen is marked. Click a line to open that page. **✓ marks the pages you've finished:** a page you've moved past, with 0 New Words (on the last page: every page with 0 New Words). A page not read yet never has ✓.

### Your place in a comic

- **The Reader reopens a comic at the page you left**, also after Obsidian restarts. Plain view keeps its own place, as for books (see [Your place in a book](#your-place-in-a-book)). **⟳ Sync** moves Plain view to the Reader's page (see [Sync reading progress](#sync-reading-progress)).
- **An English, German or Danish comic reopens in the view you used last**: the Reader after 🎓, Plain view after ✕ (see [A book reopens in the view you used last](#a-book-reopens-in-the-view-you-used-last)).
- **A Sentence saved from a comic** shows the comic's file name without `.cbz` under it.
- **The Shelf:** a comic's card menu has "Open in Plain view" and "Open in the Reader", and **Show Reader progress** shows the comic's Reader progress, Learning time and Last studied day (see [The Shelf](#the-shelf)).

### Fixing a Bubble

The AI sometimes misreads a word, or keeps a sound effect. For learning, the text should be right, so you can fix it:

- **With the mouse on a Bubble, ✎** (Fix this Bubble) shows next to it. Click it: the Bubble becomes a text box.
  - **Enter or a click outside the box** saves, **Esc** cancels. (Shift+Enter starts a new line.) Your click still does its own work: a click on a Word saves the Bubble and opens the Word card. Scrolling and dragging the picture keep the box open.
  - **Turning the page or closing the comic** saves too.
  - **Empty the box, then press Enter or click outside,** to delete the Bubble.
  - **↑ ↓** (Move up, Move down) next to the box move the Bubble before or after the one next to it, when the order is wrong. **Shift + click** ↑ moves it to the top, Shift + click ↓ to the bottom. ↑ is grey on the first Bubble, ↓ on the last.
- **A missed Bubble:** with the mouse on a Bubble, **+↑** and **+↓** show next to ✎. **+↑** opens an empty box **above** that Bubble, **+↓** one **below** it. Type the text, then press **Enter** or click outside: the new Bubble is saved there. Esc, or an empty box, adds nothing. A new Bubble has no outline.
- **"+ Add a Bubble"** under the Bubbles opens an empty box at the end.
- **A new Bubble's box has ↑ ↓ too:** they move the box among the Bubbles before you save it (Shift + click: to the top or the bottom). Moving it saves nothing yet.
- The colors and the Count bar change at once, and the fix is saved in the comic's Comic text file.
- **Undo:** after each change, a message says **"Bubble saved"** with **Undo**. Undo puts the page's Bubbles back as they were before that change, in the Comic text file too, also after you turned the page. One change = everything you did in one box, from ✎ (or +↑, +↓, + Add a Bubble) until the box closes: five ↑ clicks and a fixed word give one message. **Only the last change** can be undone, while its message shows (Settings → General → **Message time**). If the page was read again since, Undo says "This page changed since; nothing to undo."
- **"Read this page again"** under the Bubbles reads the page once more (one more request with Gemini). If you've fixed Bubbles on this page, a box warns first: "Your 2 fixed Bubbles on this page will be replaced." **Read again** or **Cancel**. If reading fails, the old text stays.
- A Word you saved before fixing its Bubble keeps its Sentence as it was.

---

## Audiobooks

**A book on the Shelf can have Audio:** its sound files (an audiobook), played in order like one long tape while you read the book in Plain view or the Reader. EPUB books, comics and `.txt` books can have Audio; notes (`.md`) and PDFs can't.

**The Audio belongs to the whole book, not to a Chapter:** turning pages never moves the sound, and the sound never turns pages.

```
 ⟲5s  ▶  ━━━━━━━●━━━━━━━━━━━  02 - The Open Road · 12:40 / 31:05   1×  ♫
```

### Giving a book its Audio

The **Audio…** box opens in three ways:

- Right-click the book's card on the Shelf → **Audio…** (under "Change language…").
- Click **🎧** at the top right of the book's tab, on a book with no Audio yet.
- Click **✎ Change audio…** at the bottom of the [Playlist](#the-playlist).

```
Audio for The Wind in the Willows
  1  01 - The River Bank.mp3          ↑ ↓ ✕
  2  02 - The Open Road.mp3           ↑ ↓ ✕
  …
[ Add from the vault… ]  [ From your computer… ]
                                  [ Cancel ]  [ Save ]
```

- **Add from the vault…** lists the sound files in your vault, grouped by folder, with a search box. Tick a folder to take all its files, or tick single files. **Tick all shown** ticks every file the search finds, and then becomes **Untick all shown**, as in [Import](#import-putting-books-on-the-shelf).
- **From your computer…** copies the files you pick into **`_Ob Reader/Audio/<book name>/`** (for example `_Ob Reader/Audio/The Wind in the Willows/`), one after another, with a line "Copying 2 of 6: …". **The originals on your computer are never touched.** The same file again (same name, same size) isn't copied twice; a different file with the same name is copied as "… (2)". A file over 300 MB shows "Copying a big file (1.2 GB), this may take a moment" first.
- **New files are sorted by name**, with numbers as numbers: "2" comes before "10". **↑ ↓** change the order by hand.
- **✕ only takes a file off the list.** The file itself stays in your vault.
- **Save** keeps the list. **Cancel**, or closing the box, keeps nothing. Saving an empty list takes the book's Audio away.
- The same file can't be in one list twice.

**Which sound files play:** mp3, m4a, m4b, wav, ogg, oga, opus, flac, webm and aac. Checked: mp3, m4a and m4b (the usual audiobook file), also an hour-long CD file, where a jump lands on the right second.

### The Player bar

A book with Audio shows the **Player bar** at the bottom of its tab, in Plain view and in the Reader. It has its own row, so it never covers the page: in Plain view it's under the Progress line; in the Reader it's under the page, the Count bar and the page buttons, and under both sides of a comic.

| Part | What it does |
|---|---|
| **⟲ 5s** | Back 5 seconds (at a file's start: into the end of the file before) |
| **▶ / ⏸** | Play / pause |
| **The seek line** | The file playing now, from its start to its end. Click or drag it to jump. |
| **File · time** | The file's name and "time / length", such as "02 - The Open Road · 12:40 / 31:05" |
| **Speed** | 0.5× to 2×. One speed for all books, remembered. |
| **♫** | Opens the [Playlist](#the-playlist) |

- **One long tape:** when a file ends, the next one starts by itself. After the last file it stops; ▶ starts again at the first file.
- **The Audio place:** each book remembers where you are in its Audio (which file, which second), apart from its Bookmarks. Plain view and the Reader share it. It's saved when you pause, when a file changes, when you close the tab or quit Obsidian, and every 15 seconds while playing. ⟳ Sync, Finish page and Undo never move it.
- **Opening a book never starts the sound:** the bar shows the Audio place, paused.
- **🎓 and ✕ keep playing:** the sound goes on, and the other view's bar shows the same place.
- **Closing the book's last tab pauses.** A book open in two tabs: closing one changes nothing.
- **One book at a time:** ▶ in another book's tab pauses the first one (its Audio place is saved).
- **🎧 hides or shows the bar** on a book with Audio. The sound goes on while the bar is hidden. Hidden or shown counts for all books.
- **A narrow tab:** the file's name is cut short with "…"; the bar stays one row.
- **The sound goes on with Obsidian in the back**, behind another window.

### The Playlist

**♫** on the bar opens the Playlist above it, like ☰ Contents:

```
  ▶ 01 - The River Bank        28:14
    02 - The Open Road         31:05
    03 - The Wild Wood         (missing)
  ─────
  ✎ Change audio…
```

- **Each file with its length.** The first time, the lengths take a moment (Ob Reader reads them from the files, one after another); then they're kept and show at once.
- **▶ marks the file playing** (or paused at the Audio place).
- **Click a line** to play that file from its start.
- **A missing file** (deleted, or moved outside Obsidian) is grey, says "(missing)" and can't be clicked. Playing skips it.
- **✎ Change audio…** opens the Audio… box.

### Space, commands and media keys

- **Space plays and pauses a book with Audio**, in Plain view and the Reader. On a book without Audio, Space does what it did before; in a text box, Space is a space. The arrows, Page Up / Page Down and Enter stay as they are.
- **Three commands** in Ctrl+P: **"Play or pause the book's audio"**, **"Audio: back 5 seconds"** and **"Audio: forward 5 seconds"**. They have no keys at first: give them your own in Settings → Hotkeys. They act on the book playing now, else on the book with Audio in the tab in front; with neither, a short message says so. (Forward 5 seconds has no button on the bar.)
- **Media keys** (媒体键) work: the play/pause key on your keyboard and the button on your headphones play and pause the book. Windows' media box shows the file's name and the book's name. The keys act on the book loaded last, so after you close its tab the play key can start it again.

### Listening time

The time you listen goes into the [Reading log](#the-reading-log), as rows with the View **Audio**:

```
2026-12-12,21:05,34,Books/The Wind in the Willows.epub,Audio,English,en,0,
```

- **Only the time the sound really plays counts**, in your own time: 30 minutes at 1.5× is 30 minutes. Paused time doesn't count.
- **It counts with Obsidian in the back too**, or with another tab in front: listening while doing something else is still listening.
- **A row ends** after a 10-minute pause, when you close the book's last tab, when you quit Obsidian, or when another book starts playing. Under half a minute gives no row.
- **Pages read is 0 and Words read is empty.** The row has the book's language.
- **Reading while listening counts in both:** a Plain view (or Reader) row and an Audio row.
- **The Shelf doesn't count Audio rows:** a card's Reading time and Learning time stay reading only. Listening time isn't shown on the card.

### Sound files that move, and deleting copied audio

- **Sound files you rename or move inside Obsidian follow**, in every book's list and Audio place. Outside Obsidian (in Windows Explorer) Ob Reader can't follow: the file shows "(missing)" in the Playlist; take it off the list with ✕ and add it again.
- **Removing a book from the Shelf keeps its Audio list** in `Files.json`: import the book again, and its Audio is back.

**Copied sound files stay in `_Ob Reader/Audio/<book name>/`** when you take them off a list, remove the book from the Shelf or delete the book. An audiobook is often several hundred MB, so delete the files you don't need any more:

1. Open the book's Audio… box, take the files off with ✕ (or all of them), and click **Save**.
2. Delete the book's folder in `_Ob Reader/Audio/`: right-click it in Obsidian's file list → **Delete**, or in Windows Explorer (right-click `_Ob Reader` in Obsidian's file list → **Show in system explorer**, then open `Audio`).

If you delete the files first, they show "(missing)" in the list until you take them off.

---

## The Shelf

The **Shelf** (书架) is your list of the books you read: EPUB books, comics (`.cbz`), `.txt` files and PDFs (see [PDFs on the Shelf](#pdfs-on-the-shelf)). The **Shelf page** shows them as a gallery of **Book cards**.

**Reading time is recorded only for books on the Shelf.** A book that isn't on it still opens in Plain view as always, but its reading isn't written in the Reading log. (The Reader is different: its Learning time counts for every file.)

**To open the Shelf:** click **📚** on the left edge (the ribbon, 功能区), or press Ctrl+P and run **"Open the Shelf"**. It opens in its own tab; if it's already open, that tab comes to the front.

### The Ob Reader page: Shelf, Statistics, Vocabulary, Import, Settings

Since 1.12.0 the Shelf's tab is the **Ob Reader page** (Ob Reader 页面), now with five parts. A bar at the top switches between them:

```
 [📚] [📊] [📓]                                               [⬇] [⚙]
 ─────────────────────────────────────────────────────────────────────
 (only on the Shelf:) Search… | Language | Reading state | Place | Reset | Sort | ⇅ | Show Reader progress | S M L
```

- **Left, three tabs:** **📚 Shelf**, **📊 [Statistics](#statistics)** and **📓 [Vocabulary](#the-vocabulary-page)**. The one shown is underlined in purple. Point at an icon to see its name.
- **Right, two icons:** **⬇ [Import](#import-putting-books-on-the-shelf)** and **⚙ [Settings](#settings)**. The icon of the part shown is in the accent color.
- **The Shelf's own row** (search, filters, sort, card size) shows only on the Shelf.
- **The tab's title** says the part shown: Shelf, Statistics, Vocabulary, Import or Settings.
- **The page remembers its part**: after a restart, Obsidian opens it where you were.
- **Ways in:** 📚 and "Open the Shelf" open the Shelf; the commands **"Open statistics"**, **"Open the Vocabulary page"** and **"Import books"** (Ctrl+P) open those parts. Settings are also in Obsidian's own Settings → Ob Reader, as before.

Switching parts isn't a step in Obsidian's ← → history: ← doesn't go from Statistics back to the Shelf.

### Statistics

**📊 Statistics** shows how much you read, study and listen, and how your Words grow. Everything comes from two files: the [Reading log](#the-reading-log) and [Word changes](#word-changes), plus your Vocabularies. The full page is new in 1.13.0 (1.12.0 had only six numbers).

**Point at anything** to see more: a bar, a day, a language, a book, a number.

**The colors** mean the same everywhere: **blue = Learning** (the Reader), **green = Reading** (Plain view), **orange = Listening** ([Audio](#audiobooks)), **purple = words and pages**. In the calendars, darker = more.

**The top row, left: right now.** These don't follow the period.

| | What it shows |
|---|---|
| **Today** | The time of the sessions that started today |
| **Streak** | Days in a row with reading or listening, up to today (or up to yesterday, if you haven't read yet today), and beside it your **longest streak** (best). Point at it for the longest one's first and last day |
| **Shelf** | How many books are Reading and Finished. Point at it for **Read / on Shelf** |
| **Idle** (a button) | How many books are in the Reading state, but not opened for 14 days or more. **Click it for the list** (see below). With no idle book, there is no button |

**The Idle books window** has one line per book: its title, and the days since you last opened it ("never" = it has no row in the Reading log). The book you left longest ago comes first; **Sort: Days idle** or **Title**, and **⇅** turns the order round, as on the Shelf. **Click a line to open the book** in a new tab (or to go to its tab, if it's open).

**The top row, right: the period** (时间段). Choose **Week, Month, Year, All time** or **Custom**.

- **‹ ›** go one period back or forward. **Click the date between them** to pick any day in a calendar and jump to its week, month or year.
- **Custom** has two date boxes, the first and the last day. Ob Reader remembers them for the next time you click Custom.
- A week runs from Monday to Sunday. Statistics always opens on **this week**.

**The parts of the page,** from top to bottom:

| Part | What it shows |
|---|---|
| **The summary** | The period's total time, split into Learning, Reading and Listening; **Active days** (days with at least one Reading log row); **Best day** (the day with the most time); **Peak hours** (the hour in which the sessions with the most time started); **Sessions** (how many times you read or listened, and the average length) |
| **Compared with before** | This week and last week, this month and last month, each **up to the same day**, so a Monday is compared with a Monday. It doesn't follow the period |
| **The bars** | One bar per day, or per month when the period is longer than 62 days. **Time \| Words \| Pages** chooses what they count. Click **Learning**, **Reading** or **Listening** to show only that kind (click again for all). With more than one language, a drop-down shows one language |
| **Month and Year** | Two calendars with a square per day. They show what the bars show, for the end of the period (or today, while the period is still going on). **Click a day** to see its books below; click a book to open it |
| **By language** | Time, words or pages per language |
| **Books** | The books and notes with the most time, each with its time and its share of the period. **Click a title to open it.** A gray title is [not in this vault](#books-not-in-this-vault) |
| **Vocabulary & Words** | One language's Vocabulary: see below |

By language and Books show five lines; **Show all ▸** opens the whole list inside the card.

**Vocabulary & Words** (choose the language at its top right):

- **The bar, Known and Learning:** your Vocabulary as it is **now**. Point at it to see Learning 1, 2, 3 and Ignored apart. **Click Known, Learning or a piece of the bar** to see those Words on the [Vocabulary page](#from-statistics-to-the-words).
- **Saved in period:** Words added to the Vocabulary in the period, also those Finish page set to Known.
- **Became Known:** how many times a Word changed to Known in the period. Point at it for **Moved up a level** (Learning 1 → 2, 2 → 3, any Learning → Known) and the words you read. [Undo](#word-changes) takes its count back.
- **From → to,** at the bottom: choose two Statuses, such as New → Known, to see how many changes there were. The last pair is remembered.
- Status changes are counted **only since you installed 1.12.0**. When the period starts before that, the date shows when you point at the number.

**Good to know:**

- **≈ means estimated:** words on pages Ob Reader couldn't read (scanned PDF pages without Page text, comic pages no engine has read). In the bars they are the pale purple part.
- If you read while listening, both times count.
- Times show as "3 h 27 min", "12 min" or "45 s".
- **The numbers stay up to date:** a session going on now counts too.
- **No result is saved.** The numbers are added up from your files each time they're shown, so a row you change or delete in Excel shows next time.

### A Book card

```
┌────────┐
│EPUB  ▼✓│ ← the type (EPUB, CBZ, TXT, PDF); a green flag with ✓ = Finished
│ cover  │
│55%·3 h │ ← how far you are · Reading time
│▬▬▬▬────│ ← the progress bar
└────────┘
Pride and Prejudice   ← the title (its Shown name)
[Fiction] [Classic] +2 ← its tags
3 days ago            ← the Last read day
```

- **The cover:** an EPUB's own cover, or the first page of a comic or a PDF. A `.txt`, and an EPUB with no cover, get a **Title card**: the title on a dark color of its own.
- **The title** is the book's **Shown name**: at first an EPUB's own title from inside the book, else the file name (always the file name for a PDF). You can change it in [Book details](#the-book-details-window); the file isn't renamed.
- **Its tags** show as small chips under the title: the first 3, then "+2" for the rest. You choose which 3 come first in [Book details](#tags). **Click a chip** to search the Shelf for that tag (see [Tags](#tags)).
- **"55% · 3 h 20 min":** the **Reading progress** (the same % as Plain view's Progress line) and the **Reading time** (all the time you read it in Plain view, added up from the Reading log's Seconds, so it matches [Statistics](#statistics)). A book you've never moved in has no strip.
- **The Last read day:** "Today", "Yesterday", "3 days ago", "4 Dec"… The last day you read it in Plain view. Never read: nothing.
- **Finished:** a green flag with ✓ at the top. **Abandoned:** a pale cover with an "Abandoned" tag.
- **Not in this vault:** a paler card with "Not in this vault" in the dark strip: its file isn't in your vault now (see [Books not in this vault](#books-not-in-this-vault)).
- **Hover** over a card to see its file name, the day you added it and its Reading state.
- **Click** a card to open the book **in a new tab**, in [the view you used last](#a-book-reopens-in-the-view-you-used-last) (a PDF: in Obsidian's PDF view, at your page). The Shelf stays open in its own tab. If the book is open already, its tab comes to the front. (Before 1.16.0, the book opened in the Shelf's tab.) **Ctrl+click** always opens one more tab. **Right-click** opens [the card's menu](#the-cards-menu).

The page stays up to date while it's open: a new Reading time, a renamed book, a book you added, all show by themselves.

**Group cards:** books you put in a [Group](#groups) show as one **Group card** (four small covers, the Group's name and how many books), before the books in no Group. Click it to see its books. See [Groups](#groups).

### Search, filters and sorting

The Shelf's row, under the page's top bar:

- **Search:** type words from the title, the file's path or its tags, in any order. Capitals don't matter. "austen epub" finds `Books/Austen/Emma.epub`. To see one kind of file, type its ending: `pdf`, `cbz`… `#history` finds only the books with a tag that starts with `history` (such as `history` or `history/europe`), not a book with "history" in its title.
- **Three filters:** **Language** ("Not set" for books whose language was never asked), **Reading state** (Not started, Reading, Abandoned, Finished) and **Place** (In this vault, [Not in this vault](#books-not-in-this-vault)). A filter that isn't on "All" gets a colored border. The line above the covers says "5 of 23 books".
- **Reset** (after the filters) empties the search box and puts every filter back to "All" in one click. The sort stays. It's greyed out while there's nothing to reset.
- **While you search or filter, the Shelf shows one list of books**, with no Group cards, so a book in a Group is found too.
- **Sort** by Title, Reading progress, Last read or Date added. **⇅** turns the order round. Books with no % or never read always stay at the end.
- When nothing matches, **Clear search and filters** shows every book again.

**The Shelf remembers its filters and sort**, also after a restart. The search box isn't saved: it's empty each time the Shelf opens. A Language filter that no book has any more goes back to "All". The first time, the Shelf is sorted by Last read, newest first.

### Card size: S · M · L

**S · M · L** at the end of the Shelf's row makes every Book card Small (about 110 px wide), Medium (about 150 px, the default) or Large (about 200 px). The cards change at once; the chosen size is highlighted and **stays**, also after a restart. The cards still fill the row, so their real width stretches a little with the tab. The cover, the title, the dark strip and the green flag all grow or shrink with the card.

### Show Reader progress

**Show Reader progress** (the button after Sort) switches every card from Plain view's numbers to **the Reader's numbers**:

| | Button off (the default) | Button on |
|---|---|---|
| **The %** | Reading progress: Plain view's place | Reader progress: the Reader's place in the book (100% only on its last Page) |
| **The time** | Reading time: minutes in Plain view | Learning time: minutes in the Reader |
| **The day** | Last read: the last day in Plain view | Last studied: the last day in the Reader |

- A book with nothing for the Reader (never opened there, not English, a PDF) says **"No data"**.
- With the button on, **Sort** offers "Reader progress" and "Last studied" instead of "Reading progress" and "Last read".
- The button stays as you left it, also after a restart. It only changes what the cards show; a click still opens the view you used last.

### Import: putting books on the Shelf

Click **⬇** at the top right of the Ob Reader page (or **Import books** on an empty Shelf, or run the command **"Import books"**). The **Import** part lists every EPUB, CBZ, `.txt` and PDF file in your vault, each with **its size** on the right (`884 KB`, `4.0 MB`, `1.2 GB`). (Before 1.12.0 this was a box, opened with a purple Import button.)

- **Search** the list by file name or folder (the box in the row at the top), then **tick** the books you want. **Tick all shown** ticks every book the search shows; when all of them are ticked, the button says **Untick all shown** and unticks them again. Your ticks stay when you search again, so you can collect books from several searches.
- Books already on the Shelf are ticked, greyed and say **"On the Shelf"**.
- Click **Import N books**. The page goes back to the Shelf, with the new cards.

There are two more ways a book joins the Shelf:

- The **"☐ Add to the Shelf"** line in the language box, the first time a book opens (see [The first time: the book's language](#the-first-time-the-books-language)).
- **Books you'd already started** joined the Shelf by themselves, once, when you first started this version of Ob Reader (a message said how many).

Opening a book never puts it on the Shelf by itself. Notes (`.md`) can't go on the Shelf. A PDF joins only through Import (its language box has no "Add to the Shelf" line).

A new book's language is asked the first time you open it, as always. To set it earlier, right-click its card → **Change language…**.

#### From your computer…

**From your computer…** in the Import part's row opens Windows' window for choosing files. Pick one book or several (only EPUB, CBZ, `.txt` and PDF files are shown).

- Each book is **copied into `_Ob Reader/Books/`** in your vault and put on the Shelf. **The original on your computer is never touched.**
- The Import part stays, so the ticks you'd made aren't lost.
- **The same book again** (same name, same size): nothing is copied; "Already on the Shelf: Emma.epub".
- **A different book with the same name:** it's copied as `Emma (2).epub`, then `Emma (3).epub`…
- **A big file** (over 300 MB) shows "Copying a big file (1.2 GB), this may take a moment" first: the whole file is in memory for a moment.

If you use Git for your vault, see [Git users](#git-users).

### The card's menu

Right-click a card:

| Line | What it does |
|---|---|
| **Book details…** | Opens the [Book details window](#the-book-details-window): the Shown name, language, Group, tags, numbers and notes. |
| **Open in new tab** | Opens the book in a new tab, in the view you used last. |
| **Open in Plain view** / **Open in the Reader** | On an EPUB, a comic or a `.txt` (not a PDF). **✓ marks the view you used last** (the one a click opens). Either line opens the book in a new tab in that view, and that view becomes the one used last. The Reader is for English, German and Danish books only. |
| **Change language…** | Changes the book's language. New Reading log rows get the new language; old rows keep theirs. |
| **New book note…** | A note about the whole book (see [Book notes](#book-notes)). |
| **Audio…** | Gives the book its sound files (see [Giving a book its Audio](#giving-a-book-its-audio)). Not on a PDF. |
| **Move to group…** | Puts the book in a [Group](#groups), or takes it out. |
| **READING STATE** | Not started or Reading, Finished, Abandoned, with ✓ on the current one (see [Reading states](#reading-states)). |
| **Remove from Shelf** (red) | Takes the book off the Shelf (see below). |

A grey card's menu is shorter, because its file isn't there: **Where is it?…**, **Find the file…**, **Move to group…**, READING STATE and Remove from Shelf (see [Books not in this vault](#books-not-in-this-vault)).

### Reading states

Every book on the Shelf is in one of four **Reading states**:

| State | When |
|---|---|
| **Not started** | You haven't turned a page yet. |
| **Reading** | You've turned at least one page, in Plain view or the Reader (a PDF: in Obsidian's PDF view). |
| **Finished** | You set it. |
| **Abandoned** | You set it. |

- **Finished and Abandoned are only ever set by you**, in the card's menu under READING STATE. Choose "Reading" (or "Not started") there to take them away again. Reaching the last page never makes a book Finished by itself.
- **At the very end of a Shelf book** in Plain view (100%, or a comic's last page), the Progress line shows a small **[✓ Mark as finished]** button. Click it to set Finished.
- **A Finished book's Progress line says so on every page:** "· ✓ Finished 4 Dec 2026".
- The Reader's Finish page ("✓ … New → Known, next page") is about Words: it never sets a Reading state.
- You can set any state on any Shelf book, for example Finished for a book you read on paper.

### Books not in this vault

Comics are big (a collected volume is often 500 MB to 3 GB), so you may move the ones you've finished off your laptop, for example to an SSD or the cloud. **Do it by hand, in Windows Explorer**: Ob Reader never copies, moves or deletes your book files, and you don't need to tell it first.

**The card stays, grey.** When a Shelf book's file leaves the vault, its card stays on the Shelf, paler, with **"Not in this vault"** in the dark strip:

```
┌──────────────────┐
│  (cover, paler)  │
│Not in this vault │ ← in place of the progress bar
│   3 h 20 min     │
└──────────────────┘
Batman: Year One
```

- **Everything about the book is kept**, for as long as the card is on the Shelf: its cover, Reading time, Reading state, Bookmarks, language, Audio list, its Reading log rows and a comic's Comic text file.
- Obsidian can't tell a file moved out from one renamed outside Obsidian or deleted: **all three turn the card grey.** Only [Remove from Shelf](#removing-a-book) takes a grey card away.
- A grey book can't be opened, so it records no Reading time. Search, filters and sorting treat it like any other card; **Place → Not in this vault** shows only the grey cards.
- **Click** a grey card (Ctrl+click too) for a small box: "Not in this vault.", **"Was: Comics/Batman - Year One.cbz"** (where the file was), your Where-is-it note, and the buttons **Where is it?…**, **Find the file…** and **OK**.
- **Right-click** a grey card: **Where is it?…**, **Find the file…**, READING STATE (you can still mark it Finished) and **Remove from Shelf**.

**It comes back by itself.** Put the file back into the vault, **in any folder**, and the card is normal again, with everything. A message says "Batman: Year One is back on the Shelf".

- Ob Reader knows the file by **its name and size**: the same file name with its ending (`Batman - Year One.cbz`; capitals don't count) and the same size, to the byte. The folder doesn't matter.
- It notices **at once** while Obsidian is open (also a big file you're still copying in with Windows Explorer), or **at the next start** if Obsidian was closed.
- **Import → [From your computer…](#from-your-computer)** with the file brings it back too (it's then in `_Ob Reader/Books/`).
- A book that went missing before version 1.6.1 has no saved size, so its name alone is enough.
- Two grey books with the same name and size: the one that went missing last comes back.

**Find the file…** If you renamed the file while it was away, its name no longer matches. Put it in the vault, then right-click the grey card → **Find the file…**: a list of the files of the same type in your vault that aren't on the Shelf, with their sizes and a search. Click one, and the book comes back with that file (the file keeps its new name). If its size is different, Ob Reader asks once: "This file isn't the same size as before. Use it anyway?"

**The Where-is-it note.** To remember where you put a file, right-click the grey card (or click it) → **Where is it?…** → "Where did you put this file?" → type, for example, `SSD, Comics 2026` → **Save** (or Enter). The note shows in the grey card's box and on a second line when you hover over the card. It's one line, at most 200 characters. Save with the box empty to delete the note. It goes by itself when the book comes back.

### Removing a book

**Remove from Shelf** asks first, and tells you what happens:

- **Only the book's place on the Shelf goes**: its Date added and its Finished or Abandoned mark (the box warns you if it has one).
- **Kept:** the book file, its Bookmarks, its language, its Audio list, and all its Reading log rows. It still opens in Plain view where you left it, but records no new Reading time.
- **A book you copied in** (it's in `_Ob Reader/Books/`) has one more line: **"☐ Also move Emma.epub to the trash"**. Tick it to delete the copy too (it goes to the trash your Obsidian setting uses). The original on your computer is never touched.
- **Import a removed book again:** its % and Reading time are all back; its Date added is new; Finished or Abandoned doesn't come back.
- **A grey card** ([Not in this vault](#books-not-in-this-vault)) has no trash line. Its box says instead: **"Its file isn't in this vault: its Bookmarks are kept 30 days, then deleted. Its Reading time is kept."** After that, the book is forgotten like any other file: if its file comes back later, it doesn't come back to the Shelf (only a file put back at its old place within the 30 days finds its Bookmarks again).

**Don't remove a book you may read again: let it go grey.** A grey card waits for its file for as long as you like; a removed one doesn't.

A Shelf book's file you delete turns its card grey. Put it back from the trash and the card is normal again, with everything. Renaming or moving a book inside Obsidian: its card follows.

---

## The Vocabulary page

**📓 Vocabulary** (since 1.14.0), the third tab of the [Ob Reader page](#the-ob-reader-page-shelf-statistics-vocabulary-import-settings), lists the Words you saved, one language at a time. It's made for **going through your Learning Words**, so it opens on Learning 1, 2 and 3. You read down the list, and move a Word up when you know it better. To test yourself, start a [quick review](#quick-review) of 10 Words.

**To open it:** click 📓 at the top left of the Ob Reader page, press Ctrl+P and run **"Open the Vocabulary page"**, or [click a number in Statistics](#from-statistics-to-the-words).

```
 [Search…] [Deutsch ▾] [Status: Learning ▾] [All books ▾] [All chapters ▾]    [Reset] [Sort: Status changed ▾] [⇅] [👁] [der/die/das] [Start review]
 108 Words · 1 changed
 ─────────────────────────────────────────────────────────────────────
 der Monat 🔊   n. month                            [1 | 2 | 3 | Known]
 Seit einem Monat wohne ich in Berlin.
 ─────────────────────────────────────────────────────────────────────
 die Welt 🔊    n. world                            [1 | 2 | 3 | Known]
 Hier leben Menschen aus der ganzen Welt.
```

### A row

- **First line:** the Word, **🔊** (see [Read aloud](#read-aloud)) and all its saved Meanings. **Second line:** one saved Sentence, always whole. A Word with no saved Sentence has no second line.
- **A German or Danish noun** has its article before it, "die Welt", "et hus", and a German noun has its capital letter. Both only show here: the article comes from the Dictionary, and your Vocabulary file doesn't change. "der/das" means the Dictionary gives both. A plural form has no article.
- **On the right,** the Status buttons **1, 2, 3** (Learning 1, 2, 3) and **Known**. Click one to change the Status; it's saved at once, and [Statistics](#statistics) counts it.
- **An Ignored Word** has only the small label "Ignored". To change it, click the row and use the Word card.

**A changed row stays in its place.** It only turns pale, also when it doesn't fit the list any more (a Word you set to Known, for example). So nothing jumps while you read, and a wrong click is easy to correct: click the old Status. The line above the list counts them: "108 Words · 12 changed". The changed rows leave or move when a new list is made: when you choose another filter or sort, search, or come back from another part of the page. Going to another tab and back doesn't make a new list.

### The Word card beside the list

**Click a row** to open its Word in the [Word card](#the-word-card) in the right sidebar, with everything you know from the Reader: the Dictionary's meanings, ✨ Ask AI, your own Meanings, the saved Sentences and all six Statuses. The row follows each change. **A click on an empty place of the page** (beside or below the list) unselects the Word and closes its card. Three things are different here:

- **✨ asks only when you click it,** also with "Ask by itself for New Words" on. It gets the Word's saved Sentence; for a Word without one, it asks for the most usual meaning.
- **There's no 🌐 Translate and no "+ Add this sentence":** you aren't reading a sentence here.
- **New** takes the Word out of your Vocabulary, as always. Its row stays, with the label "New", until a new list is made. **Undo** brings the Word back.

### Search, filters and order

| | What it does |
|---|---|
| **Search** | Looks in the Words and their Meanings, as you type. It isn't remembered. |
| **Language** | Every language you have saved Words in. |
| **Status** | A list with checkboxes: tick any mix of Learning 1, 2, 3, Known and Ignored. **All Learning** and **All** are shortcuts: one click ticks exactly that group, a second click unticks everything. The number beside each Status counts its Words in the chosen language, book and chapter. |
| **Book** | Click it and **type a part of the title** to find a book, or pick one from the list (↑ ↓ and Enter work too). Esc, or a click elsewhere, keeps the book you had. What it shows: see below. |
| **Chapter** | Shows only for a book with chapters. You can type here too. The names are the ones in the Reader's ☰. |
| **Reset** | Empties the search and goes back to All Learning and All books. The language, the sort and the two buttons below stay. Greyed out while there's nothing to reset. |
| **Sort** | **Status changed** (the default: the Words that have waited longest are on top), **Date added** (newest first) or **Word** (A → Z). **⇅** turns the order round, as on the Shelf. |

**Book and Chapter show every saved Word that appears in that text, wherever you saved it.** So you can go through one chapter's Words before or after you read it.

- The Book menu has your Shelf books in that language that the Reader can open (EPUB, `.txt`, comics), and then the other Texts your Sentences come from, such as notes, marked **Other Texts**. PDFs aren't there.
- **A comic** gives the Words of the pages already read for the Reader; the line above the list says "12 of 68 pages read".
- **A book [not in this vault](#books-not-in-this-vault)** can't be read, so it shows only the Words you saved from it.
- A long book may say "Opening the book…" for a moment the first time.
- If a Word has a Sentence from the chosen book, its row shows that one.

The language, the Statuses, the sort with its direction, and the two buttons below are remembered. The Book and Chapter aren't, once the tab closes.

### Hide the Meanings, or the articles

- **👁** hides the Meanings, so you can test yourself. The Sentences stay. **Click a grey bar** to see one Meaning, and click it again to hide it.
- **der/die/das** (Danish: **en/et**) beside it does the same for the articles, on its own. The English Dictionary gives no articles, so for English the button isn't there.

### From Statistics to the Words

In the [Statistics](#statistics) page's **Vocabulary & Words** card, click **Known**, **Learning** or a piece of the bar: the Vocabulary page opens with exactly those Words. This is for one visit only: next time, your own choice of Statuses and language is back. (If you tick something yourself during the visit, that is remembered.)

### Quick review

**A quick review** (since 1.15.0) asks you about **10 of your Learning Words**, about 20 short questions in all. At the end, you choose which Words move up to their next Status.

**To start:** choose the Words you want with the filters (a language, a book, a chapter…), then click **Start review** at the right end of the row. The questions take the list's place.

- **Which Words come:** only Learning 1, 2 and 3 from the list you see. Words you've never reviewed come first, then the ones you reviewed longest ago. With fewer than 10, the review takes the ones there are.
- **Start review is grey** when the list has no Learning Word, or when no kind of question is ticked. Point at it to see which.

**The kinds of question.** On a **card**, you try to remember the answer, click **Show answer**, and say how it went. In a **choice**, you pick 1 of 4 answers.

| Kind | You see or hear | You remember or choose |
|---|---|---|
| **Card: Word → Meaning** | the Word | its Meanings |
| **Card: Meaning → Word** | its Meanings | the Word |
| **Choice: Sentence with a gap** | a saved Sentence with ____ in the Word's place | the Word. **👁** shows the Meaning as a hint |
| **Choice: Word → Meaning** | the Word | its Meanings |
| **Choice: Meaning → Word** | its Meanings | the Word |
| **Choice: Sound → Word** | the Word read aloud | the Word |
| **Choice: Sound → Meaning** | the Word read aloud | its Meanings |

- **To choose the kinds:** Settings → Ob Reader → **Vocabulary** → click the line **Quick review: kinds of question** to open it. All are ticked at first.
- **Each Word gets 2 questions** of different kinds, the second one after every Word had its first. **A mistake adds one more** at the end, up to 4 for one Word, so "7 / 20" at the top can become "7 / 21". (With only one kind ticked, each Word gets 1 question, and 2 at most.)
- **A Word that can't have a kind** gets another one: a Word without a saved Sentence can't have a gap, for example. A choice needs at least 4 Learning Words in that language, with different Meanings. A Word nothing can be asked about is passed over.
- **The two Sound kinds** use the same voices as [Read aloud](#read-aloud). When a language has no voice, they are left out for it, and a message says so. When none of your languages has one, they are grey in Settings.

**The marks:**

| Mark | Points | On a card | In a choice |
|---|---|---|---|
| **✓** | 1 | Knew | right |
| **⍻** | 0.5 | Not sure | right, but you opened 👁 first |
| **×** | 0 | Didn't know | wrong |

⍻ and × both count as a mistake: the Word gets one more question.

**The keys:**

| Key | What it does |
|---|---|
| **1 2 3 4** | Choose an answer |
| **Space** or **Enter** | Show answer (a card), or go on (after a choice) |
| **1 2 3** | After a card's answer: Didn't know, Not sure, Knew |
| **R** | Read the Word aloud |

**The end page** lists each Word with its marks, and your score.

```
 Review finished                                              Score 20.5 / 23
 ────────────────────────────────────────────────────────────────────────────
 ☐ tired     ✓ ✓      adj. 疲倦的                  Learning 1 → Learning 2
 ☑ stiff     × ✓ ✓    adj. 坚硬的                  Learning 2 → Learning 3
 …
 [Tick all]                            [Back to the list] [Move up 1 Word]
```

- **No Status changes by itself.** Tick the Words you know better now (or **Tick all**), then click **Move up**. A Learning 3 Word becomes Known. One **Undo** in the message takes them all back.
- **Back to the list** changes no Status.

**Stopping early:** **✕** (End review) at the top left opens the end page with the Words you've answered so far. You can also look at another tab or another part of the page: the review waits for you. (Only a click on a number of Words in Statistics ends it, because that opens a new list.) If you close the Ob Reader page, the review ends without an end page.

**Only the day is saved.** Your Vocabulary file gets one new column, **Last reviewed**, with the day you last reviewed each Word. The questions, the marks, the score and how often you reviewed a Word are never saved. A review isn't counted as reading or learning time, and nothing is sent to the internet.

---

## Read aloud

**🔊** (since 1.14.0) reads a Word or a Sentence aloud, **with the voices installed in Windows. Nothing is sent to the internet**, and it costs nothing.

**Where 🔊 is:** on the [Word card](#the-word-card), beside the Word and beside each saved Sentence, in each row of the [Vocabulary page](#the-vocabulary-page), and in a [quick review](#quick-review). Click it again to stop.

- **With an audiobook playing,** the book pauses while 🔊 speaks, then goes on. 🔊 isn't Listening time.
- **A Sentence written all in capitals,** as in many comics, is read as normal words, not letter by letter.

**Settings → Ob Reader → Read aloud:**

| Setting | What it does |
|---|---|
| **Voices** | Click this line to open it. It has one voice for each language (English, Deutsch, Dansk), from the ones on your computer. **🔊 Try** reads a short sentence with it. |
| **Speed** | 0.5× to 1.5×, for every language. |
| **Read a Word aloud when you click it** | Off at first. On: a click on a Word in the Reader, or on a row of the Vocabulary page, reads the Word too. |

### Adding a voice in Windows

**A grey 🔊 means this computer has no voice for that language.** To add one (German, for example):

1. In Windows, open **Settings → Time & language → Speech**. Under **Manage voices**, click **Add voices**, pick **German (Germany)** and click **Add**.
2. **Restart Obsidian.** 🔊 isn't grey any more, and the voice is in Settings → Ob Reader → Read aloud → **Voices**.

**Still grey?** Sometimes Windows doesn't finish adding it. Then try the other way: **Settings → Time & language → Language & region**, add **German (Germany)** if it isn't there, click its **⋯ → Language options**, and under **Text-to-speech** click **Download**. Restart Obsidian again.

On Mac and Linux, 🔊 uses the voices that system gives Obsidian. This hasn't been tested.

---

## PDFs on the Shelf

**PDF books can be on the Shelf too.** They open in **Obsidian's own PDF view**, as every PDF does (never in Plain view), and Ob Reader adds what the Shelf gives every book: a Cover, Reading time, your page and a Reading state. **A PDF can't be opened in the Reader (🎓) yet.**

**Only PDFs on the Shelf.** A PDF that isn't on the Shelf (a ticket, an article in your attachments) is never asked anything and records nothing, as before. **Ob Reader never changes a PDF file.**

### Putting a PDF on the Shelf

- **Import** lists your vault's PDFs with the other books, and **From your computer…** takes `.pdf` files (copied into `_Ob Reader/Books/`, as other books are). See [Import](#import-putting-books-on-the-shelf).
- **Its Cover is page 1**, drawn with Obsidian's own PDF tools. A broken PDF, or one whose page 1 takes over 10 seconds to draw, gets a Title card.
- **Its title is the file name**, without `.pdf`. (A PDF's own "Title" label is often something like "Microsoft Word - draft3.doc", so it isn't used.) Change it with the Shown name in [Book details](#the-book-details-window).
- **Its type is PDF:** in the card's corner. Type `pdf` in the Shelf's search to see only PDFs.
- **Its card's menu:** **Book details…**, **Open in new tab**, **Change language…**, **New book note…**, **Move to group…**, READING STATE and **Remove from Shelf**. No "Open in Plain view / the Reader" lines, and no **Audio…**: the Player bar lives in Plain view and the Reader, not in Obsidian's PDF view.

### Opening a PDF, and its language

- **Click its card:** the PDF opens in a new tab, in Obsidian's PDF view, **at your page**. If it's open already, its tab comes to the front.
- **From a link in a note:** a link to the whole PDF opens it at your page too, and a link such as `[[Book.pdf#page=12]]` goes to page 12. The PDF opens beside the note, or its open tab comes to the front (see [Where a book's link opens](#where-a-books-link-opens)).
- **From Obsidian's file list,** a PDF opens as Obsidian always opens it: Ob Reader doesn't move the page.
- **Its top bar** gets four buttons of Ob Reader: **🔖** and **☰** ([page bookmarks](#page-bookmarks)), **Aa** (since 1.16.0: the switch [Show highlights](#show-highlights-on-or-off)) and **Page text**.
- **The first time a Shelf PDF opens, Ob Reader asks its language**, with the same language box as other books (see [The first time: the book's language](#the-first-time-the-books-language)). Obsidian shows the PDF at once, so the box opens **over** it. The box is filled in from the PDF's own language label, when it has one (many PDFs don't).
- **Closed without an answer:** the language stays "Not set", and the box comes again the next time the PDF opens. Its Reading log rows have an empty Language cell until then.
- **Right-click → Change language…** works on a Shelf PDF, on its card and in the file list.

### Reading time and your page

**A Shelf PDF records Reading time in Obsidian's PDF view**, by Plain view's rules: time counts while its tab is in front and Obsidian is the window in front, up to 2 minutes after your last click, wheel roll, key or page turn. 10 minutes with none ends the session (see [The Reading log](#the-reading-log)).

- **Nothing counts until you touch the PDF:** a click, the wheel or a key in its tab. Opening it isn't reading.
- **Its rows say "Plain view"** in the View column (that means "reading, not learning"), so the Shelf adds them to the card's Reading time like any book's.
- **Pages read** counts the pages you turned forward from, each once per session, **if you stopped on them** (since 1.12.0: at least 2 seconds with no click, key or wheel roll while the page was on screen, a [page stop](#the-reading-log); flipping through pages doesn't count). The last page counts when it shows. A jump of more than 2 pages (the page box, the outline, a link, dragging the scroll bar) counts nothing; in a two-page layout a turn counts 2.
- **Words read** (since 1.12.0) counts the words of those pages: a page with text inside → its words; a scanned page with [Page text](#page-text-for-scanned-pdfs) → the words of its Page text. A scanned page with no Page text is **guessed**, in the **Words estimated** column: this PDF's average words per counted page, or 250 words if none is counted yet. The words are read in the background after you turn the page, so turning pages is as quick as before.
- **Your page is saved** as the PDF's Bookmark when you turn pages (at most every few seconds). The card shows **Reading progress** from it (page 120 of 480 = 25%) and its bar, and the book is **Reading**. Finished and Abandoned are set by hand in the card's menu: Obsidian's PDF view has no "✓ Mark as finished".

**The page number comes from a hidden part of Obsidian.** Obsidian's PDF view isn't part of what Obsidian offers plugins officially, so a later Obsidian update may stop Ob Reader from reading the page number. Then nothing breaks: **the minutes still count**, the Pages read and Words read cells stay empty, your page isn't saved any more (the Shelf opens the PDF at the last page saved), and the Page text tab moves only with its own ‹ › buttons.

### Page text for scanned PDFs

A **scanned PDF** is only pictures of pages, so you can't select or copy its text. **Page text** (页面文字) sends the page on screen to the AI engine you set up for [Comics in the Reader](#setting-up-comics-in-the-reader-optional), and shows the page's text in the **Page text tab**, in the right sidebar (like Outline).

```
┌ Page text: Some book ──────────┐  ← the tab, in the right sidebar
│ Some book                      │
│ ‹  Page 12  ›                  │  ← ‹ › only in a two-page layout
│ The first paragraph of the     │
│ page, its lines joined…        │
│ The second paragraph…          │
│ [ Copy ]  [ Read this page again ]
│ Read by gemini-3.5-flash-lite, │
│ 2026-12-13 20:14               │
└────────────────────────────────┘
```

- **To read a page:** in a Shelf PDF's tab, click **Page text** (the icon in the tab's top bar, next to Obsidian's own), or run **"Read this PDF page"** (Ctrl+P). The Page text tab opens in the right sidebar and reads the page on screen: "Reading page 12…", then the page's text as paragraphs, in reading order (two columns one after the other), without the page number and the running header. Footnotes come last.
- **It's read only when you click.** Nothing is ever sent by itself.
- **It follows the PDF in front:** turn to page 13, and the tab says "Page 13 has no Page text yet." with **Read this page**. Back on page 12, its text shows at once, with no new request. With another kind of tab in front, it keeps the last Shelf PDF. One Page text tab serves every PDF; close it like any tab, and the button opens it again.
- **Page numbers are the PDF's own** (the number in Obsidian's page box), not the numbers printed on the pages.
- **In a two-page layout,** Obsidian gives only the left page's number, so the tab shows **‹ ›** to reach the right-hand page.
- **Copy** copies the whole page's text; you can also select a part of it. **Read this page again** sends the page once more and replaces its text.
- **A page that already has text inside** (the PDF isn't scanned there) says "This page already has text inside the PDF. To select or copy it here, click “Read it with AI anyway”." with **Read it with AI anyway**: the page is then read like a scanned one, and its text shows in the tab.
- **Not set up yet** (no engine, no key): the same message as for comics, pointing to Settings.
- **Page text doesn't change the PDF.** You select and copy the text in the Page text tab, not in the PDF.

**Engines, languages and cost.** The engine, its model and its key are the ones in Settings → Ob Reader → **Comics in the Reader**: no new settings. The page goes as a picture about 2,000 px tall, with the book's language (or as "a book", when its language is "Not set"). **Each page read is one request**, like a comic page:

| Engine | Languages | Cost |
|---|---|---|
| **Gemini (Google)** (the default, 3.5 Flash-Lite) | Checked on English (also two columns), Chinese and Italian pages. | About as much as a comic page (around a fifth of a US cent); a page full of text can cost a little more. |
| **Ollama (this computer)** (Qwen3-VL-4B) | Good at Chinese; **untested on dense book pages**. | Nothing. Slower: a page takes longer than a comic page. |
| **Other OpenAI-style service** | Not checked. | The service's own price. |

**Saved once.** Each page read is saved in **`_Ob Reader/Page text/<book name>.json`** and never sent again (only **Read this page again** sends it again). A page with no text is saved as empty, so it isn't sent again either. The file follows the PDF when you rename or move it inside Obsidian, and when a [grey card](#books-not-in-this-vault) comes back; it **keeps its old name**, and its `book` line names the PDF. It stays when you remove the PDF from the Shelf. **To delete a PDF's Page text, delete its file**, as for [a comic's saved text](#deleting-a-comics-saved-text). A file that can't be read is renamed "… (unreadable).json", and a new one is started.

---

## Notes, bookmarks and tags

Ob Reader can keep what you think while you read, and help you sort your books:

- **Excerpt notes** (摘录笔记): select words → **📝** → your thought → a new note with the quote and a link back to the exact place.
- **Highlights** (高亮): the words of your Excerpt notes have a color in the book; click them to see your thought.
- **Book notes** (读书笔记): a note about the whole book, with no quote.
- **Page bookmarks** (页面书签): **🔖** marks the page you're on, and a list takes you back.
- **Tags** (标签) describe a book; **Groups** (分组) tidy the Shelf, like folders.
- **The Book details window** (书籍详情) holds a book's own settings and lists its notes.

**Not in the Reader.** The Reader (🎓) stays a page for learning words, so it has no 📝, no highlights and no 🔖. Use them in Plain view or in a Shelf PDF.

| | 📝 Excerpt note, highlight | 🔖 Page bookmark | Book note, tags, Group, Book details |
|---|---|---|---|
| EPUB, `.txt` (Plain view) | yes | yes | Shelf books |
| CBZ comic (Plain view) | no (a picture has no text to select) | yes | Shelf books |
| PDF (Obsidian's PDF view) | Shelf PDFs; a scanned PDF from its [Page text tab](#page-text-for-scanned-pdfs), without a highlight | Shelf PDFs | Shelf books |

📝 and 🔖 work on every book open in Plain view, on the Shelf or not. A PDF gets them only when it's on the Shelf.

### Excerpt notes

1. **Select some words** in a book in Plain view (an EPUB or a `.txt`), or on a page of a Shelf PDF.
2. **A small 📝 shows by the words.** Click it (or press Ctrl+P and run **"New excerpt note from the selection"**).
3. **A floating box** opens at the bottom of the tab, over the book. You can still turn pages and read while it's open.
4. **Click ✈** (or press **Ctrl+Enter**). The note is made, and you stay in the book. A message says "Excerpt note made: …"; click the message to open the note in a new split on the right.

```
┌──────────────────────────────────────────── ⤢ ✕ ┐
│ "the beginning of the quote … its last words"    │ ← the quote, on one line (the note gets all of it)
│ ┌──────────────────────────────────────────────┐ │
│ │ your thought…                                │ │ ← type here, or leave it empty
│ └──────────────────────────────────────────────┘ │
│ ◉ ● ● ●                                    [ ✈ ] │ ← the highlight's color; ✈ makes the note
└──────────────────────────────────────────────────┘
```

The box's other buttons:

- **The four dots** choose the highlight's color: yellow, red, blue or purple. The box starts with the color of the last note you made.
- **⤢** makes the note and opens it in a new split on the right, with the cursor at the end of your thought, to write more.
- **✕** (or **Esc**) closes the box. If you typed something, it asks "Discard your note?" first: **Keep writing** or **Discard**. Selecting other words and clicking 📝 asks the same. Closing the tab closes the box without asking.

**A scanned PDF:** its pages are pictures, so you can't select words in the PDF. Read the page with [Page text](#page-text-for-scanned-pdfs) first, then select the words in the **Page text tab** → 📝. The note's place is "Page 12", and its link opens the PDF at that page.

**A PDF quote's line ends are joined**, as Obsidian's own "Copy as quote" does: a PDF has lines, not paragraphs. Between two lines comes a space (nothing between two Chinese characters). A quote from an EPUB, a `.txt` or the Page text tab keeps its paragraphs. A long quote is cut to its first 2,000 characters.

### The note

**Where it goes:** into Obsidian's own folder for new notes (**Settings → Files and links → Default location for new notes**). Ob Reader has no setting of its own for it.

**Its name:** the book's Shown name and the date and time: `Alice's Adventures in Wonderland – 2026-12-14 20.14` (a dot, because a file name can't have `:`). Two notes in the same minute: the second gets ` (2)`. Ob Reader never writes over a note.

**What's inside:**

```
---
ResourceName: Alice's Adventures in Wonderland
ResourceLink: "[[Alice.epub]]"
ResourcePlace: "Chapter III. A Caucus-Race and a Long Tale"
HighlightColor: purple
tags:
  - Fiction
DateCreated: 2026-12-14T20:14
---
> "What IS a Caucus-race?" said Alice;
> but the Dodo had paused…
>
> [[Alice.epub#obr=…|Alice's Adventures in Wonderland, Chapter III]]

The Dodo wants to talk.
```

| Property | What it is |
|---|---|
| `ResourceName` | The book's Shown name |
| `ResourceLink` | A link to the book file |
| `ResourcePlace` | The Chapter the words are in, or "Page 40" in a PDF |
| `HighlightColor` | The highlight's color: `yellow`, `red`, `blue` or `purple` (since 1.16.0; see [Highlights](#highlights)) |
| `tags` | The book's tags when the note is made (see [Tags](#tags)) |
| `DateCreated` | When the note was made |

Under the properties come the quote, its link to the exact place, and your thought. **The note is yours:** change, move or rename it as you like.

#### When Ob Reader changes a note

Only when you click, and only in these three cases:

- **A color dot** in the [small box](#the-small-box-click-a-highlight) of a highlight changes the note's `HighlightColor`. Obsidian may then also write other properties a little differently, for example without quotation marks; what they say stays the same.
- **↻** in [Book details](#the-book-details-window) adds the book's tags to its notes. It only adds.
- **🗑** in the small box of a highlight moves the note to the trash, after a question.

### Highlights

Since 1.16.0, **the words of your Excerpt notes have a color in the book**, each time you open it. You see at once what you noted, and a click on the words shows your thought.

| Where | Highlights? |
|---|---|
| EPUB and `.txt` in Plain view | Yes |
| PDFs on the Shelf | Yes, when the page has text you can select. A scan with a text layer (文字层, made by OCR) has it too |
| Comics, and scanned PDFs without text | No: there are no words to paint |
| The Reader | No: colors there show how well you know a Word |

- **The highlight is the note.** Nothing is saved anywhere else, and your book file is never changed. Delete the note, and the color is gone. There's no highlight without a note.
- **Notes you made before 1.16.0** are highlighted too, in yellow. Nothing in them is changed.
- **The four colors** are yellow, red, blue and purple. What each one means is up to you. Choose one in the floating box when you make the note, or change it later in the small box.
- **You can also change the color in the note:** write `yellow`, `red`, `blue` or `purple` after `HighlightColor:`. The book follows a moment later. No `HighlightColor`, or another word, gives yellow.

#### The small box: click a highlight

```
┌────────────────────────────────────┐
│ The Dodo wants to talk.            │ ← your thought
│ 2026-12-14 20:14                   │ ← when you made the note
│ ◉ ● ● ●                       ⤢ 🗑 │
└────────────────────────────────────┘
```

- **A dot** changes the color at once, on the page and in the note.
- **⤢** (Open note) opens the note in a new split on the right; the book stays where it is. If the note is open already, its tab comes to the front.
- **🗑** (Delete note) asks "Delete this note?" first. **Delete** moves the whole note, your thought too, to the trash, as you set it in Obsidian (**Settings → Files and links**). To hide the colors and keep your notes, turn [Show highlights](#show-highlights-on-or-off) off.
- **Two notes on the same words:** both are in the box, the newest first. **Three or more:** one line each; click a line to open that note, and again to close it.
- **To close the box,** click somewhere else, click the same words again, or press **Esc**. It also closes when you turn the page or scroll.
- **A link in highlighted words** still works as a link, and you can still select highlighted words for another note.

#### Show highlights: on or off

**Show highlights** is in three places, and it's one switch for all books and PDFs:

- in a book's [Aa panel](#the-aa-panel-how-books-look);
- in a Shelf PDF's top bar, under **Aa**;
- in **Settings → Ob Reader → Plain view → Books**.

Off hides the colors, and a click on those words does nothing. Your notes don't change, and a new note still gets its color.

#### When words have no color

Ob Reader checks that the words in the book are still the ones you selected. If it isn't sure, it paints nothing: better no color than a wrong one. Your note stays, and its link still opens the book.

- **A `.txt` you've changed since:** the highlights after the change, in the same chapter, lose their color.
- **Words over two pages of a PDF:** only the first page's part is painted.
- **A note from the [Page text tab](#page-text-for-scanned-pdfs)** has no color: the page is a picture.
- **The note needs** its `ResourceLink`, its `ResourcePlace` and the link under the quote. You can correct the quote itself; the color stays.
- **Links you wrote yourself,** or made with another plugin, aren't highlighted.

**PDFs and hidden parts of Obsidian.** To paint a PDF, Ob Reader reads the page in Obsidian's PDF view, which isn't part of what Obsidian offers plugins officially. If a later Obsidian update stops it, the colors are gone, and the PDF and your notes work as before.

**With the plugin PDF++ also on,** both plugins paint, so words in a PDF can have a color twice.

### Links to the exact place

The link under the quote opens the book at those words:

- **A PDF:** the link has Obsidian's own form, `[[Book.pdf#page=40&selection=…&w=…]]`. It opens the PDF at page 40 and Obsidian marks the words, also without Ob Reader. The last part, `&w=` (since 1.16.0), is a short check value (校验值) for the [highlight](#when-words-have-no-color); Obsidian passes over it. (Words over two pages: only the first page's part is marked.)
- **An EPUB or a `.txt`:** the link is Ob Reader's own, `[[Alice.epub#obr=…]]`. A click opens the book **in Plain view, at the words, selected**, also when the Reader is the view you used last. Without Ob Reader, the link only opens the file.
- **A `.txt` you've changed since** (a line added at the top): the words may not be at the same place any more. The link opens near them, with the message "Couldn't find the exact words; opened near them."
- **The note's `ResourceLink`** is a link to the whole book: it opens the book where you stopped reading.

#### Where a book's link opens

Since 1.16.0, a book's link never takes the place of your note, so you can read with the book and the note side by side:

| The book is… | A link to exact words | A link to the whole book |
|---|---|---|
| **open** | Its tab comes to the front and goes to the words | Its tab comes to the front and doesn't move |
| **open in the Reader** | The same tab changes to Plain view, at the words; **🎓** takes you back to your place in the Reader | Its tab comes to the front and stays in the Reader |
| **closed** | It opens beside the note, at the words | It opens beside the note, where you stopped reading |

- It works in every note, for EPUBs, `.txt` books, comics and the PDFs on the Shelf. Links to anything else open as before.
- **Ctrl+click** and Obsidian's own "Open in new tab", "Open to the right" and "Open in new window" do what they always did.
- **With PDF++ also on,** the plugin that was loaded last decides how a link to a PDF opens.

**PDF links and hidden parts of Obsidian.** To make a PDF's `selection=` link, Ob Reader reads the page's text pieces in Obsidian's PDF view. That isn't part of what Obsidian offers plugins officially, so a later Obsidian update may stop it. Then nothing breaks: **the notes are still made**, and their links go to the page only (`#page=40`).

### Book notes

A **Book note** is a note about the whole book. Right-click a Book card → **New book note…** (or **New book note…** in [Book details](#the-book-details-window)). The same box opens over the Shelf, with the book's Shown name in place of a quote; ✈ is greyed until you type (⤢ works with nothing typed), and there are no color dots. The note is like an Excerpt note, without `ResourcePlace`, `HighlightColor`, the quote and its link.

### Page bookmarks

A **page bookmark** marks a page, to find it again. (It isn't the Bookmark that keeps where you left a book, see [Where you were](#where-you-were-bookmarks).)

- **🔖** is at the top right of a book's tab in Plain view (EPUB, `.txt`, comic), and in the top bar of a Shelf PDF's tab. Click it: it's **filled**, and this page has a bookmark. Click it again to remove it. It shows filled whenever you're on a page that has one. Or press Ctrl+P and run **"Add or remove a page bookmark"**.
- **The list:** in Plain view, **☰ → Bookmarks**. In a Shelf PDF, **☰ beside 🔖** (or the command **"Show page bookmarks"**). The bookmarks are in book order.
- **Each line** is named after its place: the Chapter and the page's first words, such as "Chapter III · 'There was a table…'", or "Page 12" in a comic or a PDF. **Click** a line to go there. Hover over it for **✎** (rename it: type, then Enter; Esc keeps the old name) and **✕** (remove it).
- **A `.txt` you've changed since:** its bookmarks go to about the same place in the book.
- They're kept in `Files.json` (`pageBookmarks`), so they stay after a restart, and they follow the book when you rename or move it inside Obsidian.
- **Not in the Reader.**

### Tags

**Tags** are your own words for a Shelf book: `Fiction`, `History`, `2026-learning`. Give them in [Book details](#the-book-details-window).

- **Obsidian's tag rules:** a space becomes `-` ("2026 learning" → `2026-learning`); a `#` at the start is dropped; letters of any language, digits, `_`, `-` and `/` (nested tags, such as `history/europe`). A tag can't be only digits: "2026" isn't a tag.
- **Capitals:** if the Shelf already has `History`, typing "history" gives `History`.
- **Suggestions:** while you type, a list shows the tags already on the Shelf and in your vault's notes. ↑ ↓ pick one, Enter adds it (or what you typed). **✕** on a chip removes the tag.
- **Which 3 show on the card:** the first 3. **Click a tag's name to move it to the front**; the others keep their order. For an exact order, click the one you want first last.
- **On the Shelf:** the chips under the card's title. Click one to search for `#tag` (see [Search, filters and sorting](#search-filters-and-sorting)).
- **In notes:** a new Excerpt note or Book note gets the book's tags in its `tags` property. A tag you add later doesn't change older notes by itself: click **↻** at the end of the tag field to **add the book's tags to its notes**. ↻ changes only the notes Ob Reader made for this book (their `ResourceLink` leads to it), **only adds** (a note's own tags stay; a tag you removed from the book stays in the notes), and says "Tags added to 3 notes."

### Groups

**Groups** tidy the Shelf like folders: a book is in **one Group or none**. A Group belongs to the Shelf only: it isn't written in notes.

- **Put a book in a Group:** right-click its card → **Move to group…** (or **Change…** next to Group in Book details). Type a new name → **New group "…"**, or pick a Group (✓ marks the book's Group now). **Take out of its group** takes it out. Grey cards can be in Groups too.
- **On the Shelf**, a Group shows as one **Group card**: four small covers, its name and how many books, before the books in no Group. Group cards are sorted A–Z.
- **Click a Group card** to see its books, sorted like the Shelf. The top line says "← Name 5": **←** takes you back to the same place on the Shelf.
- **Right-click a Group card:** **Rename group…** (renaming to a Group that exists puts the books together) or **Ungroup** (the books stay on the Shelf, in no Group).
- A Group's name is one line, at most 60 characters; capitals don't matter. A Group goes by itself when its last book leaves it.
- **While you search or filter,** there are no Group cards: one list shows every book that matches.

### The Book details window

Right-click a Book card → **Book details…** (not on a grey card).

| Part | What it does |
|---|---|
| **Shown name** | The name the card, the Title sort, the search and new notes use. Type a new one; the file isn't renamed. Empty the field to go back to the book's own name (shown greyed). The file's path is under it. |
| **Language** | The book's language, with **Change…** |
| **Group** | Its Group or "None", with **Change…** (see [Groups](#groups)) |
| **Tags** | Chips with ✕ (click a name to move that tag to the front), the field to add one, and ↻ (see [Tags](#tags)) |
| **Reading time, Reading progress, Learning time, Reader progress** | The same numbers as the card, with Show Reader progress off and on ("—" for none) |
| **Notes** | "This book links with 3 notes": click the line to open the list (and again to fold it). Every note that links to the book: your Excerpt notes and Book notes, and any note where you linked the book yourself, newest first. Click one to open it in a new split on the right (Ctrl+click: a new tab). |
| **New book note…** | Closes the window and opens the box for a [Book note](#book-notes). |

Changes are saved at once; the Shelf shows them by itself.

---

## The files Ob Reader writes

| File | What's in it |
|---|---|
| `_Ob Reader/Vocabularies/English Vocabulary.csv` | Your **Vocabulary**: one row per saved Word, with its Status, dates, Sentences and Meanings, and, after your first [quick review](#quick-review), the day in **Last reviewed**. **One file per language:** `German Vocabulary.csv` and `Danish Vocabulary.csv` beside it, each made at your first save in that language. (Before 1.10.0 the file was in `_Ob Reader/` itself: see [Release notes for 1.10.0](RELEASE_NOTES.md#1100).) |
| `_Ob Reader/Reading log.csv` | The **Reading log**: one row per reading or listening session (see below). |
| `_Ob Reader/Word changes.csv` | **[Word changes](#word-changes)** (since 1.12.0): how many Words changed Status each day, per language and from → to pair. Made at your first Status change. |
| `_Ob Reader/Files.json` | The **File records**: for each Text and book you opened, its **Bookmarks** (where you were, in the Reader and in Plain view), its language, the view you used last (for books), a comic's direction if you chose one, for a Shelf book its `shelf` group (Date added, Finished or Abandoned, the file's size in bytes `size`, for a grey card its Where-is-it note `away`, and its Shown name `shownName`, tags `tags` and Group `group` if you gave them), for a Shelf PDF your page (`plainView`: `page`, `pages`, `fraction`), for a book with Audio its `audio` group (its sound files, the Audio place, the files' lengths), and its [page bookmarks](#page-bookmarks) (`pageBookmarks`). |
| `_Ob Reader/Comic text/` | **The Bubbles of the comic pages read** for [Comics in the Reader](#comics-in-the-reader): one file per comic, named after it (`Batman 01.json`), with each page's Bubbles, your fixes, and which model read it. Made the first time a page is read. See [Deleting a comic's saved text](#deleting-a-comics-saved-text). |
| `_Ob Reader/Page text/` | **The text of the scanned PDF pages read** for [Page text](#page-text-for-scanned-pdfs): one file per PDF, named after it (`Some book.json`), with each page's paragraphs and which model read it. Made the first time a page is read. |
| `_Ob Reader/Books/` | **Only the books you copied in** with [From your computer…](#from-your-computer). Made the first time you copy a book. |
| `_Ob Reader/Audio/` | **Only the sound files you copied in** with From your computer… in the [Audio… box](#giving-a-book-its-audio), one folder per book. Made the first time you copy one. See [deleting copied audio](#sound-files-that-move-and-deleting-copied-audio). |
| `_Ob Reader/.covers/` | **Small cover pictures** for the Shelf (WebP files of about 300 px, and a list, `covers.json`). The folder is hidden: Obsidian's file list doesn't show it. If you delete it, the covers are simply made again. The covers of [grey cards](#books-not-in-this-vault) stay, although their files aren't there. |
| `_Ob Reader/Backups/` | **Daily backups** of the Vocabularies, the Reading log, `Word changes.csv` and `Files.json`, such as `English Vocabulary 2026-11-25.csv`, `German Vocabulary 2026-11-25.csv` and `Files 2026-11-25.json` (all in this one folder, also since the Vocabularies moved into `Vocabularies/`). The first save of a day makes that day's copy, and later saves that day never change it. Each file keeps its copies from the 7 most recent days you read (older ones are deleted). |
| Your **Excerpt notes and Book notes** | Written **only when you click ✈ or ⤢**, in Obsidian's folder for new notes (see [The note](#the-note)). Your [highlights](#highlights) are these notes: nothing about them is saved anywhere else. |
| `Anki export English.csv`, `Anki export German.csv`, `Anki export Danish.csv` in your **Downloads** folder | Written **only when you click Export for Anki**, one file for the language you picked. Exporting again writes over it. If you have no Downloads folder, it goes into `_Ob Reader` instead. (Before 1.10.0, English's was `Anki export.csv`.) |

Ob Reader writes nothing else among your notes, and changes or deletes a note only on your click (see [When Ob Reader changes a note](#when-ob-reader-changes-a-note)). In the plugin's own folder (`.obsidian/plugins/ob-reader/`) it keeps your settings in `data.json` (with the audio speed, whether the Player bar shows, the Shelf's card size, filters `shelf.filters` and sort `shelf.sort`, the Meaning language `askAi.meaningLanguage`, the Anki export's language `ankiExportLanguage`, your choices on the Vocabulary page `vocabularyPage` and for Read aloud `readAloud`, the kinds of question you unticked `quickReview`, whether highlights show `books.showHighlights` and the color used last `highlightColor`, whether ☰ is open and how wide `contentsOpen` and `contentsWidth`, and for the safety stop each Vocabulary's last Word count `vocabularyWords`), and the Dictionaries in `dictionaries/` (only when you click Download).

All the `.csv` files open in Excel, and Chinese, German and Danish letters (ä ö ü ß, æ ø å) show correctly. `Files.json` is a text file for Ob Reader (in the JSON format); you don't need to open it.

To find the folder on your computer: in Obsidian, right-click `_Ob Reader` in the file list → **Show in system explorer**.

### Git users

If you keep your vault in Git (for example with the Obsidian Git plugin), **add these three lines to your vault's `.gitignore` file**:

```
_Ob Reader/Books/
_Ob Reader/Audio/
_Ob Reader/.covers/
```

- `Books/`: a big comic can be over **GitHub's limit of 100 MB per file**, and then a push fails.
- `Audio/`: one sound file, such as an hour-long CD file, can be over that limit too.
- `.covers/`: the covers are made again anyway, so there's no need to keep them.

`Comic text/` and `Page text/` are small: keep them in Git if you like.

Obsidian Sync never uploads `.covers/` (it skips hidden folders). It does upload `Books/` and `Audio/`, like any other file.

### Rename and move files inside Obsidian

When you rename or move a Text, a book (or a folder) **inside Obsidian**, Ob Reader follows it: its Bookmarks and language in `Files.json`, the Text next to each Sentence in your Vocabulary, and the File column of the Reading log.

If you rename or move it **outside Obsidian** (in Windows Explorer), Ob Reader can't follow: the file opens like a new one, at its start, and a book asks its language again. The old record is kept for 30 days, then removed, **except for Shelf books**: their record is kept for good, as a grey card, until the file comes back (see [Books not in this vault](#books-not-in-this-vault)). The same for a file you delete: put it back from the trash within 30 days (a Shelf book: any time), and its Bookmark is back too.

**Page bookmarks, tags and Groups follow too** (they're in `Files.json`). Links in your notes, Excerpt notes too, are updated by Obsidian itself when **Settings → Files and links → Automatically update internal links** is on. Your [highlights](#highlights) need these links, so keep it on.

**Sound files follow too** (inside Obsidian), in every book's Audio list (see [Audiobooks](#sound-files-that-move-and-deleting-copied-audio)).

**A comic's saved text follows it too** (inside Obsidian): its Comic text file keeps its pages, so nothing is read again. The file **keeps its old name**; only the comic's path inside it changes. A PDF's Page text file follows the same way (its `book` line).

### Deleting a comic's saved text

Each comic's Bubbles are in one file in `_Ob Reader/Comic text/`. **To delete them, delete that file** (in Windows Explorer: right-click `_Ob Reader` in Obsidian's file list → **Show in system explorer**, then open `Comic text`). The next time you open the comic in the Reader, its pages are read again (with Gemini, that costs again). Your fixes are lost with the file.

- **Which file is it?** Usually the comic's name: `Batman 01.cbz` → `Batman 01.json`.
- **After you renamed or moved a comic**, its file still has the comic's **old** name. Open the file in a text editor to check: its `comic` line names the comic's path now.
- **Two comics with the same name** in different folders: the second one's file ends in " (2)", such as `Batman 01 (2).json`.
- **To read just one page again**, you don't need to delete anything: use **Read this page again** (see [Fixing a Bubble](#fixing-a-bubble)).
- Removing a comic from the Shelf, or deleting the comic, **keeps** its Comic text file. Delete it yourself if you don't need it.
- **If a Comic text file can't be read** (for example after a hand edit with a mistake), Ob Reader renames it "… (unreadable).json", says so, and starts a new file: pages are read again.

### If `Files.json` is broken

If `Files.json` can't be read (for example after a hand edit with a mistake), Ob Reader keeps it as `Files (broken 2026-11-30).json` and loads the newest backup. A message says which day's backup it loaded; Bookmarks saved after that day are lost. (If Obsidian is open, Ob Reader writes the File records it still has in memory into `Files.json` again instead, and nothing is lost.)

### The Reading log

`Reading log.csv` has one row per reading or listening session. **Plain view writes rows only for books on the Shelf** (a Shelf PDF's rows come from Obsidian's PDF view and say "Plain view" too); the Reader writes rows for every Text; Audio rows are written for books with Audio.

```
Date,Start,Minutes,Seconds,File,View,Language,Language code,Pages read,Words read,Words estimated
2026-11-30,20:15,23,1380,Books/Alice.epub,Plain view,English,en,9,2140,
2026-12-20,13:05,0,25,Books/Cafe in Berlin.epub,Reader,Deutsch,de,1,180,
2026-12-20,21:10,12,731,Books/欧洲中世纪史.pdf,Plain view,中文,zh,6,2410,1500
2026-12-12,21:05,34,2040,Books/The Wind in the Willows.epub,Audio,English,en,0,,
```

| Column | What's in it |
|---|---|
| **Date, Start** | When you started |
| **Minutes** | How long, in whole minutes (rounded, so a session under 30 seconds says 0) |
| **Seconds** (since 1.12.0) | How long, in seconds: the number the Shelf and [Statistics](#statistics) add up |
| **File** | The file's path in your vault |
| **View** | **Reader** (learning words), **Plain view** (just reading) or **Audio** (listening, see [Listening time](#listening-time)) |
| **Language** | The language's own name: English, Deutsch, Dansk, 中文 … |
| **Language code** | Its 2-letter code: en, de, zh … |
| **Pages read, Words read** | What you read in this session (see the next table) |
| **Words estimated** (since 1.12.0) | Words Ob Reader **guessed** instead of counting, for pages whose words it can't see (see the next table). Empty = nothing was guessed. Kept apart from Words read, so a guess never mixes with a count. |

What "Pages read", "Words read" and "Words estimated" count depends on the View and the file:

| View | File | "Pages read" counts | "Words read" counts | "Words estimated" |
|---|---|---|---|---|
| Reader | `.md`, `.txt`, `.epub` | the Reader's Pages | the Reader's Words | empty |
| Reader | `.cbz` | the comic's pages you moved past | the Words of their Bubbles | empty |
| Plain view | `.epub`, `.txt` | screens of text you moved past | the words of the paragraphs you moved past | empty |
| Plain view | `.cbz` | the comic's pages you turned forward from | since 1.12.0: the words of their Bubbles, for the pages in the comic's [Comic text file](#comics-in-the-reader) | the other pages: the comic's average words per read page (no page read at all: empty) |
| Plain view | `.pdf` (a Shelf PDF, in Obsidian's PDF view) | the PDF's pages you turned forward from (empty if the page number can't be read) | since 1.12.0: the words of the pages with text inside, or with [Page text](#page-text-for-scanned-pdfs) | the other pages: this PDF's average words per counted page, else 250 per page |
| Audio | any book with Audio | 0 | empty | empty |

- **An empty cell means "not counted"**; 0 means "counted, and there was nothing".
- In Plain view, only what you **moved past** counts, each part once per session: turning back, and chapters you skipped with ☰, the bar or a link, don't count. A book's last page counts as soon as it shows.
- **The page stop** (since 1.12.0): in Plain view's page turns and in a Shelf PDF, a page you turn away from counts only if you **stopped on it**: at least 2 seconds with no click, key or wheel roll while it was on screen. Flipping or rolling through pages to find your place isn't reading. (Not with Move: Scroll, and not in the Reader, where → and Finish page are deliberate. Your time always counts.) Rows from before 1.12.0 counted flipped pages too.
- In Plain view, words are counted by the browser's word cutter for every language, so Chinese and Japanese count words, not characters.

**How the time counts:** only time with the Reader, Plain view or a Shelf PDF in front counts, up to 2 minutes after your last click, key, wheel roll or page turn. 10 minutes without one ends the session; the next click starts a new row. (Audio rows count differently: see [Listening time](#listening-time).) **A session with nothing read** (no page, no words) is written only if it's 30 seconds or longer; a session with something read is always written, also a short one (Minutes 0, Seconds 25).

**If you change a row in Excel:** the Shelf and Statistics add up **Seconds**. If you change Minutes, change Seconds too (Minutes × 60). A row whose Seconds cell is empty or not a number (a row you added by hand) counts as Minutes × 60.

The Shelf adds up each book's Reading time and Last read day (and, for Show Reader progress, its Learning time and Last studied day) from this file, without the Audio rows. [Statistics](#statistics) adds up every row.

**What changed in the Reading log, and in Ob Reader, in each version:** see the [Release notes](RELEASE_NOTES.md). The log's columns changed in [1.1.0](RELEASE_NOTES.md#110) and [1.12.0](RELEASE_NOTES.md#1120).

### Word changes

Since 1.12.0, `_Ob Reader/Word changes.csv` counts **how many Words changed Status each day**, per language and per from → to pair. The [Statistics](#statistics) page uses it for Became Known, Moved up a level and from → to; the Vocabulary itself keeps only each Word's last change. **Counts only, not which Words.** It starts the day you install 1.12.0: changes before that can't be known.

```
Date,Language,Language code,From,To,Count
2026-12-20,English,en,New,Known,312
2026-12-20,English,en,New,Learning 1,9
2026-12-20,English,en,Learning 1,Known,4
2026-12-20,Deutsch,de,Learning 1,Learning 2,2
```

- **One row per day, language and from → to pair.** A new change adds 1 to that row's **Count**; Finish page with 312 New Words adds 312 to one row.
- **From and To** are the Vocabulary's own Status words: New, Learning 1, Learning 2, Learning 3, Known, Ignored. Like the Reading log's View words, they never change with the interface language. **Language** and **Language code** are the same as in the Reading log.
- **What counts:** a Status you pick on the Word card, a Meaning saved on a New Word (New → Learning 1), Finish page (New → Known, one per Word), **Move up** after a quick review, a Word set back to New (for example Known → New).
- **Undo** right after takes back exactly what that click added: the row goes down (a row at 0 is removed).
- **What doesn't count:** a Status you change in the Vocabulary file in Excel (Ob Reader didn't see a click).
- The file is made at your first Status change. It follows the Reading log's rules for Excel (see [Editing the Vocabulary in Excel](#editing-the-vocabulary-in-excel)): while Excel holds it, your changes wait and are saved when Excel closes. **Every Count must be a whole number**; if a hand edit breaks the file, Ob Reader says which line, doesn't touch the file, and the counts wait until it's fixed. A row you delete stays deleted.

### If you deleted the `_Ob Reader` folder

First, get it back: a folder deleted in Obsidian or in Windows Explorer goes to the **Recycle Bin** (回收站). Open the Recycle Bin, right-click `_Ob Reader` → **Restore**. It goes back to its old place. (If you set Obsidian to keep deleted files in its own `.trash` folder, it's there instead.) What else to do depends on when you notice:

- **Obsidian is still open:** your Words are still in Ob Reader's memory, so nothing is lost yet. **Restore the folder before you click anything in the Reader.** (If you click first, Ob Reader makes a new `English Vocabulary.csv` in `_Ob Reader/Vocabularies/` with all your Words, but without the backups and the old Reading log. Restoring then asks whether to replace files: choose **Skip** for `English Vocabulary.csv` (and `German Vocabulary.csv`, `Danish Vocabulary.csv`), so the newer file stays, and **Replace** for `Reading log.csv`, so its old rows come back.)
- **Obsidian was closed or restarted:** Ob Reader finds no Vocabulary, so every Word is blue, and the safety stop asks "A lot of words are missing". Choose **Stop saving for now**, then restore the folder. Ob Reader notices it by itself and says "English Vocabulary.csv can be read again" (and the same for each other Vocabulary you have, such as German Vocabulary.csv). **Don't choose "Use the file as it is (0 words)"** unless you really want to start again with no words.

Your settings are in `data.json`, not in `_Ob Reader`, so they aren't affected. Your Bookmarks are in `_Ob Reader/Files.json`: restoring the folder brings them back.

---

## Editing the Vocabulary in Excel

You can open `English Vocabulary.csv` (or `German Vocabulary.csv`, `Danish Vocabulary.csv`) in `_Ob Reader/Vocabularies/` in Excel to read it, sort it or change it, even while Obsidian is running.

- **Save with Ctrl+S, and keep the file type "CSV UTF-8 (Comma delimited)".** Plain "CSV" loses the Chinese (and German and Danish letters such as ä ö ü ß æ ø å), and Ob Reader then stops saving until the file is fixed.
- **Close Excel to let Ob Reader save.** While Excel has the file open, your clicks in Obsidian still work; Ob Reader shows "Close English Vocabulary.csv in Excel …" and saves them as soon as Excel closes. Nothing is lost.
- **Excel can spoil a Sentence that starts with `--`.** It takes the Sentence for a formula, and saves `#NAME?` in its place, so the Sentence is lost. If you only want to look, close Excel **without saving**.
- If you change the same Word in Excel and in Obsidian, **your Excel change wins**.
- Excel may change the dates into your computer's date style. Ob Reader writes them back as 2026-11-25.
- **Last reviewed** (since 1.15.0) is the day of the Word's last [quick review](#quick-review). An empty cell means never. The column appears with your first review in that language.
- You can add your own columns. Ob Reader keeps them.
- Deleting a row makes that Word New (blue) again.

The Reading log and `Word changes.csv` follow the same rules.

---

## Restoring a backup by hand

If something goes wrong with your Vocabulary, you can put a backup back. There's no Restore button, so you do it in Windows Explorer:

1. In Obsidian, right-click `_Ob Reader` → **Show in system explorer**, so the folder is open in Windows Explorer.
2. **Close Obsidian.**
3. In `_Ob Reader/Vocabularies`, **delete (or rename) `English Vocabulary.csv`**.
4. Open `_Ob Reader/Backups` and **copy** the backup you want (such as `English Vocabulary 2026-11-25.csv`) into `_Ob Reader/Vocabularies`.
5. **Rename the copy to `English Vocabulary.csv`.** If Windows hides the `.csv` ending, type only `English Vocabulary`.

   (For German or Danish: the same with `German Vocabulary.csv` or `Danish Vocabulary.csv` and its backups, such as `German Vocabulary 2026-11-25.csv`.)
6. **Start Obsidian.**

Clicks that Ob Reader couldn't save are added back. If the backup has a lot fewer Words than your last save, the **safety stop** asks what to do: choose **"Use the file as it is"**.

A backup is your file as it was **before the first save of that day**.

`Reading log.csv`, `Word changes.csv` and `Files.json` are put back the same way, from their own backups (such as `Reading log 2026-11-25.csv`, `Word changes 2026-12-20.csv` and `Files 2026-11-25.json`), into `_Ob Reader` itself (they didn't move).

---

## Using Export for Anki

**Export for Anki** (Settings → Ob Reader → Vocabulary) writes the **Learning 1, 2 and 3** Words **of one language** into a file in your Downloads folder, with the columns Word, Phonetics, Meanings, Sentences and Status. **Pick the language in the drop-down beside the button** (English at first; Ob Reader remembers your choice):

| Language | File | Deck |
|---|---|---|
| English | `Anki export English.csv` | Ob Reader English |
| Deutsch (German) | `Anki export German.csv` | Ob Reader German |
| Dansk (Danish) | `Anki export Danish.csv` | Ob Reader Danish |

Known and Ignored Words are left out. The message has a **Show file** button. Ob Reader doesn't connect to Anki; it only writes the file.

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

1. In Obsidian: Settings → Ob Reader → pick the language → **Export for Anki**.
2. In Anki: **File → Import**, and pick `Anki export English.csv` (or `Anki export German.csv`, `Anki export Danish.csv`) from your Downloads folder.
3. Check that the note type is **Ob Reader** and that **Existing notes** says **Update**. (The deck "Ob Reader English", "Ob Reader German" or "Ob Reader Danish" is picked for you; you can choose another one.)
4. Click **Import**.

Because of "Update", a Word you exported before **updates its card** (with its new Meanings or Sentences) instead of making a second card. Your review history stays.

- Several Meanings and Sentences show one per line. Each Sentence ends with its Text's name after 📖: "They run a small shop. 📖 BBC shops".
- A Word with no saved Meanings gets an **empty Meanings field**: the back of its card shows only the phonetics and the Sentences.
- **Changed in version 1.10.0:** English's file was called `Anki export.csv` before. Pick `Anki export English.csv` once; your English cards update as before (Anki matches cards by the first field, the Word, and the deck, not by the file name). Every language uses the same **Ob Reader** note type.

---

## For building the plugin

Ob Reader is written in TypeScript (`src/`). The build turns it into `main.js`.

- `npm install`: downloads the build tools (once).
- `npm run dev`: builds `main.js` and builds it again after every change (for working on the code).
- `npm run build`: the **release build** (发布构建): checks the types, then writes a smaller, final `main.js`. Stop `npm run dev` first (Ctrl+C in its terminal), because both write `main.js`. Start it again afterwards if you go on working on the code.
- `npm test`: runs the automatic tests. `npm run lint`: checks the code style.

**The files Obsidian needs to run Ob Reader** are `manifest.json`, `main.js` and `styles.css`, plus the Dictionaries in their folder: `dictionaries/dictionary-en-zh.tsv` and `dictionaries/ECDICT-LICENSE.txt`, and for German and Danish `dictionaries/dictionary-de-en.tsv`, `dictionaries/dictionary-da-en.tsv` and `dictionaries/WIKTIONARY-LICENSE.txt` (see [Installation](#installation)). Everything else here is only for building.

**The texts on screen** are in `src/texts/en.ts` (English) and `src/texts/zh.ts` (简体中文). TypeScript refuses to build if the two sets don't have the same texts, and `npm test` checks that no 简体中文 text is still the English one, except a short list such as "EPUB".

**foliate-js**, the code that draws books and comics in Plain view, is copied into `src/vendor/foliate-js/` (at its commit `78914aef`), with 6 small edits. `src/vendor/foliate-js/FOLIATE-CHANGES.md` lists them; each changed line says "OB READER EDIT". Only `src/books/foliate.ts` (and `src/books/cbz-loader.ts`, for zip.js) talks to it.

### Making `dictionary-en-zh.tsv` again

`dictionary-en-zh.tsv` (about 25 MB) is made from ECDICT's `ecdict.csv`, which you can download from [ECDICT on GitHub](https://github.com/skywind3000/ECDICT). Git doesn't keep it, because this command makes it again. In the plugin folder, run:

```
npm run dictionary -- en-zh "<path to ecdict.csv>"
```

It keeps single words with Chinese meanings (about 400,000 words) and writes `dictionaries/dictionary-en-zh.tsv`. (The name says the Dictionary pair: English words, Chinese meanings. Without a pair, `en-zh` is meant, as before 1.10.0.) If it's missing, Ob Reader says so; Words can still be clicked and saved.

### Making `dictionary-de-en.tsv` again

`dictionary-de-en.tsv` (about 15 MB, about 317,000 words) is made from kaikki.org's German Wiktionary data, `kaikki.org-dictionary-German.jsonl` (about 1 GB; the packed `.jsonl.gz`, about 100 MB, works too), from [kaikki.org](https://kaikki.org/dictionary/German/). In the plugin folder, run:

```
npm run dictionary -- de-en "<path to kaikki.org-dictionary-German.jsonl.gz>"
```

It reads the file line by line (never all at once), keeps single words with their IPA, English meanings (at most 8 per part of speech, shortened), a noun's article and a Word form's Base form and kinds, and writes `dictionaries/dictionary-de-en.tsv`. The same script (`scripts/wiktionary-trim.ts`) makes the Danish Dictionary too, and can make other languages' Dictionaries from kaikki.org later. The 1.10.0 file was made from the Wiktionary dump of 2026-10-01; the 1.11.0 file from the same dump, now with **every Base form** of a Word form (a `+:` part for each one after the first, which Ob Reader 1.10.0 skips).

### Making `dictionary-da-en.tsv` again

`dictionary-da-en.tsv` (about 2 MB, about 53,000 words) is made from kaikki.org's Danish Wiktionary data, `kaikki.org-dictionary-Danish.jsonl` (about 99 MB), from [kaikki.org](https://kaikki.org/dictionary/Danish/). In the plugin folder, run:

```
npm run dictionary -- da-en "<path to kaikki.org-dictionary-Danish.jsonl>"
```

It works as for German, with a noun's en / et, and a Word form's Base forms with the most meanings first (*læste*: *læse* before *læst*). The 1.11.0 file was made from the Wiktionary dump of 2026-10-01. kaikki.org marks its per-language files as old (deprecated), so they may go away; its whole Wiktionary file works too (slower).

**Every release attaches `dictionary-en-zh.tsv`, `ECDICT-LICENSE.txt`, `dictionary-de-en.tsv`, `dictionary-da-en.tsv` and `WIKTIONARY-LICENSE.txt`** (flat, not in a folder), because the Download buttons fetch them from the release of their own version.

---

## Licenses

**Ob Reader** is under the MIT License: see [`LICENSE`](LICENSE).

**The English Dictionary** is made from [ECDICT](https://github.com/skywind3000/ECDICT), under the MIT License. Its notice is also in [`dictionaries/ECDICT-LICENSE.txt`](dictionaries/ECDICT-LICENSE.txt), next to `dictionary-en-zh.tsv`:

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

**The German and Danish Dictionaries** (`dictionary-de-en.tsv`, `dictionary-da-en.tsv`) are made from [Wiktionary](https://en.wiktionary.org/), written by Wiktionary's contributors, as extracted by kaikki.org ([German](https://kaikki.org/dictionary/German/), [Danish](https://kaikki.org/dictionary/Danish/)) with [wiktextract](https://github.com/tatuylonen/wiktextract) (Tatu Ylonen), and trimmed by Ob Reader's scripts. They're under the **Creative Commons Attribution-ShareAlike 4.0 License** ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)): you may copy, change and share it if you credit Wiktionary, say what was changed, and share what you make from it under the same license. This license is for the Dictionary files only; Ob Reader's code stays MIT. The full notice, one file for both, is in [`dictionaries/WIKTIONARY-LICENSE.txt`](dictionaries/WIKTIONARY-LICENSE.txt), next to them.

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
