# Ob Reader

Read English Texts in Obsidian, look up Words in Chinese, and save them to your Vocabulary. Desktop only.

(The full README comes in build step 18.)

## Network use

**✨ Ask AI is Ob Reader's only use of the internet.** When you click ✨ Ask AI on the Word card (or the Test button in Settings), Ob Reader sends **only the Word and its sentence** to the AI company you set in Settings → Ob Reader (for example DeepSeek). It runs only when you click; nothing goes online by itself, and nothing else is sent: no file names, no Vocabulary, no Reading log.

Until you fill in the API address, the API key and the model name, Ask AI does nothing, and the ✨ button is grey. You can hide it with "Show Ask AI" in Settings.

Your API key is kept in **Obsidian's secret storage**, on this computer only, outside your vault. Ob Reader's settings file (`data.json`) keeps only the secret's name, so syncing or sharing your vault never carries the key.

Obsidian calls a stored key a "secret". In Settings → Ob Reader, click the API key box: in Obsidian's window, type a name (ID) you choose, such as `deepseek`, and paste your API key into "Secret". Other plugins that need the same key can pick the same secret. On another computer, you type the key once more.

The Dictionary (ECDICT) is built in and works offline.
