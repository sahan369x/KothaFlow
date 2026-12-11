# KothaFlow

**Hold a key. Speak. Let go.** Free voice dictation for **macOS and Windows**. Clean text lands wherever your cursor is: emails, docs, code editors, chats, AI prompts.

KothaFlow uses your own **free Groq API key** for speech-to-text (Whisper) and text clean-up (Llama). There are no accounts, no subscriptions and no KothaFlow servers. Your settings, dictionary, snippets and history are stored only on your computer.

## Features

| | |
|---|---|
| **Hold to talk** | Hold your talk key, speak, let go. The text is pasted at your cursor in any app. |
| **Hands-free** | Double-tap the key to lock recording on. Tap once more to stop. `Esc` cancels. |
| **Auto clean-up** | Removes "um"s and false starts, and adds punctuation and capitals. |
| **Backtrack** | "Coffee at 2, actually 3" becomes "Coffee at 3." |
| **Smart lists** | "One eggs two milk three bread" becomes a numbered list. |
| **Voice commands** | "new line", "new paragraph". End with "press enter" to send. |
| **Command Mode** | Select text, hold the key, and say "Hey Kotha, make this more formal". With nothing selected it writes new text. |
| **Styles** | Clean, Email, Chat, AI prompt, Notes, or your own Custom style. |
| **Dictionary** | Teach it names and jargon ("n eight n" becomes "n8n"). The words are also sent as hints to the speech model. |
| **Snippets** | Say "my booking link" and the full link is pasted. |
| **Any language** | Auto-detect, or pick from 40+ languages including Bengali, Hindi and Urdu. |
| **Pick your mic** | Choose which microphone to use. |
| **Usage bar** | Shows how much of Groq's free audio quota you have used this hour and today, and when it frees up. |
| **History** | Searchable history of your dictations, stored locally. It can be paused or cleared. |
| **Stats** | Words today and in total, plus estimated time saved compared with typing. |
| **Extras** | Clipboard is restored after pasting, start at login, tray/menu-bar icon, light and dark theme, export and import of your setup, auto-updates. |

## Install (users)

1. Download the latest installer from the **Releases** page:
   - macOS: `KothaFlow-x.y.z-mac-arm64.dmg` (Apple Silicon) or `-x64.dmg` (Intel)
   - Windows: `KothaFlow-Setup-x.y.z-x64.exe`
2. Get a free API key at **[console.groq.com/keys](https://console.groq.com/keys)** and paste it on KothaFlow's Home screen.
3. **macOS only:** allow **Microphone** and **Accessibility** when asked, or turn on KothaFlow in System Settings → Privacy & Security → Accessibility. Accessibility lets KothaFlow see your talk key in other apps and paste for you.
4. Hold the talk key (default: **Right Option** on Mac, **Right Ctrl** on Windows) and speak.

> **Unsigned builds:** on macOS, right-click the app and choose **Open** the first time. On Windows, click **More info → Run anyway** on the SmartScreen warning. See *Code signing* below to remove these warnings.

## Develop

Requires Node.js 20 or newer.

```bash
npm install
```

```bash
npm start
```

- `npm start` builds with esbuild and launches Electron.
- `npm run typecheck` runs TypeScript checks.
- `npm run icons` regenerates the icons in `build/` and `assets/`.

**macOS dev note:** in development the process is `Electron.app`, so grant Accessibility to **Electron** (System Settings → Privacy & Security → Accessibility), then restart `npm start`.

### Project layout

```
src/main/       Electron main process
  index.ts      windows, tray, talk-key state machine, IPC
  hotkey.ts     global key hook (uiohook-napi)
  pipeline.ts   audio → Groq Whisper → command / snippet / clean-up → dictionary → paste
  groq.ts       Groq API client
  prompts.ts    clean-up and Command Mode prompts
  text.ts       local text processing (wake word, press enter, snippets, dictionary)
  paste.ts      clipboard save/restore + simulated Cmd/Ctrl+V
  store.ts      local JSON storage (settings, encrypted key, history, usage)
src/preload/    secure bridge (contextIsolation)
src/renderer/   settings window (app.*) and floating recording pill (pill.*)
```

Data lives in the OS user-data folder. You can open it from Settings → Your data → *Open data folder*:
- macOS: `~/Library/Application Support/KothaFlow`
- Windows: `%APPDATA%\KothaFlow`

The API key is encrypted with the OS keychain (Keychain on macOS, DPAPI on Windows) through Electron `safeStorage`.

## Build installers

```bash
npm run dist:mac
```

```bash
npm run dist:win
```

- `npm run dist:mac` builds `.dmg` and `.zip` for arm64 and x64, and must run on macOS.
- `npm run dist:win` builds the NSIS `.exe` for x64 and arm64. Run it on Windows; the CI does this for you.

Output goes to `release/`.

### Publishing a release (GitHub)

1. In `package.json` → `build.publish`, set `owner` to your GitHub username, and `repo` to the repository name if it differs.
2. Push the code to GitHub, then tag a version:
   ```bash
   git tag v0.1.0 && git push origin v0.1.0
   ```
3. `.github/workflows/release.yml` builds the macOS and Windows installers and attaches them to a GitHub Release. Installed apps update themselves from these releases.

### Code signing (optional, recommended for public releases)

- **macOS:** with an Apple Developer account ($99/yr), add these repository secrets: `MAC_CERT_P12_BASE64`, `MAC_CERT_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`. electron-builder signs and notarizes automatically. Auto-update on macOS **requires** a signed app.
- **Windows:** add a code-signing certificate through `CSC_LINK` / `CSC_KEY_PASSWORD`, or use Azure Trusted Signing, to remove the SmartScreen warning. Unsigned builds still work and auto-update.

## Notes and limits

- The talk key keeps its normal function: KothaFlow listens to it but can't block it. Pick a key you rarely type with, such as Right Option/Alt, Right Ctrl/Command or F13–F19.
- On Windows, KothaFlow can't paste into apps running **as Administrator** unless KothaFlow also runs as Administrator. This is a Windows security rule.
- Groq's free tier has hourly and daily limits on audio seconds and requests. When the text-model limit is reached, KothaFlow still pastes your words with basic local clean-up.

## Privacy

Audio and text are sent only to `api.groq.com`, using your key, at the moment you dictate. KothaFlow has no analytics, telemetry or servers of its own. Everything else stays on your computer.

## License

MIT
