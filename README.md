# Ob Reader

Ob Reader is a reader for learning English inside Obsidian. You open an English Text, and every Word is colored by how well you know it. Click a Word to see its Chinese meanings, then save it to your Vocabulary with one click.

Ob Reader works the way LingQ and LWT (Learning With Texts) do, two well-known reading tools for language learners:

> open a Text → each Word is colored by its Status → click a Word to look it up → save it to your Vocabulary.

Ob Reader is a personal project. It isn't connected to LingQ or LWT, and it uses none of their code.

- **Desktop only.** It works in Obsidian on Windows, Mac and Linux, not on phones or tablets.
- **It needs Obsidian 1.14.4 or newer.**
- **It never changes your Texts.** The colors are only painted on the screen.
- **It works offline**, except the optional ✨ Ask AI button (see [Network use](#network-use)).

---

## ⚠️ Important: the `_Ob Reader` folder is where your words live

> **Ob Reader keeps your words in the `_Ob Reader` folder of your vault. Obsidian hides .csv files, so the folder looks empty in the file list. Don't delete it: your Vocabulary, backups and Reading log are inside.**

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

1. **Open a Text:** right-click a `.md` note or a `.txt` file in the file list → **🎓 Open in Ob Reader**.
2. **Click a blue Word.** The Word card opens in the right sidebar with its Chinese meanings.
3. **Click the meaning that fits.** The Word is saved as **Learning 1** and turns yellow, everywhere.
4. **Click a Status button** on the Word card when you know a Word better: Learning 2, Learning 3, Known.
5. **At the end of the Page, click "✓ … New → Known, next page".** Every blue Word you didn't click becomes Known, and the next Page opens. Clicked by mistake? Click **Undo** in the message.

Your words are saved by themselves; there's no Save button.

---

## Settings

Settings → **Ob Reader**:

| Setting | What it does |
|---|---|
| **Page size** | Short (about 180 words, the default), Long (about 320 words) or No pages (one long scroll). |
| **Message time** | How long Ob Reader's messages stay (5 seconds by default). Messages with **Undo** can be undone for this long. |
| **Exam labels** | Show grey labels such as CET4 or IELTS on the Word card. |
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

---

## How reading works

### Three ways to open a Text

1. **Right-click** the file in the file list → **🎓 Open in Ob Reader**.
2. In a normal note, click the **🎓** icon at the top right. In the Reader, **✕** goes back to the normal note.
3. **Click a `.txt` file.** `.txt` files always open in the Reader.

### The Reader belongs to one file

If you leave a Text and later click it in the file list, it opens as a **normal note**. Click 🎓 to read it again, or use Obsidian's **←** button to go back to the Reader.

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

## The files Ob Reader writes

| File | What's in it |
|---|---|
| `_Ob Reader/English Vocabulary.csv` | Your **Vocabulary**: one row per saved Word, with its Status, dates, Sentences and Meanings. |
| `_Ob Reader/Reading log.csv` | The **Reading log**: one row per reading session (see below). |
| `_Ob Reader/Backups/` | **Daily backups** of both files, such as `English Vocabulary 2026-11-25.csv`. The first save of a day makes that day's copy, and later saves that day never change it. Each file keeps its copies from the 7 most recent days you read (older ones are deleted). |
| `Anki export.csv` in your **Downloads** folder | Written **only when you click Export for Anki**. Exporting again writes over it. If you have no Downloads folder, it goes into `_Ob Reader` instead. |

Ob Reader writes nothing else. Your reading places (which Page you were on) and settings are in the plugin's own `data.json`.

All the `.csv` files open in Excel, and Chinese shows correctly.

To find the folder on your computer: in Obsidian, right-click `_Ob Reader` in the file list → **Show in system explorer**.

### Rename and move Texts inside Obsidian

When you rename or move a Text (or a folder) **inside Obsidian**, the Text next to each Sentence in your Vocabulary follows, and so does the Text column of the Reading log. If you rename it outside Obsidian (in Windows Explorer), they keep the old name.

### How the Reading log counts minutes

Only time with the Reader in front counts, up to 2 minutes after your last click, scroll or Page turn. 10 minutes without one ends the session; the next click starts a new row.

Ob Reader only records this for now. A later version will show reading statistics from it.

### If you deleted the `_Ob Reader` folder

First, get it back: a folder deleted in Obsidian or in Windows Explorer goes to the **Recycle Bin** (回收站). Open the Recycle Bin, right-click `_Ob Reader` → **Restore**. It goes back to its old place. (If you set Obsidian to keep deleted files in its own `.trash` folder, it's there instead.) What else to do depends on when you notice:

- **Obsidian is still open:** your Words are still in Ob Reader's memory, so nothing is lost yet. **Restore the folder before you click anything in the Reader.** (If you click first, Ob Reader makes a new `English Vocabulary.csv` with all your Words, but without the backups and the old Reading log. Restoring then asks whether to replace files: choose **Skip** for `English Vocabulary.csv`, so the newer file stays, and **Replace** for `Reading log.csv`, so its old rows come back.)
- **Obsidian was closed or restarted:** Ob Reader finds no Vocabulary, so every Word is blue, and the safety stop asks "A lot of words are missing". Choose **Stop saving for now**, then restore the folder. Ob Reader notices it by itself and says "English Vocabulary.csv can be read again". **Don't choose "Use the file as it is (0 words)"** unless you really want to start again with no words.

Your settings and reading places are in `data.json`, not in `_Ob Reader`, so they aren't affected.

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
