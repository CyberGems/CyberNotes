<p align="center">
  English · <a href="./README.es.md">Español</a>
</p>

<p align="center">
  <a href="https://cybergems.org/apps/cybernotes/">
    <img src="https://cybergems.org/banners/cybernotes.png" alt="Private, flexible note-taking" />
  </a>
</p>

<p align="center">
  <a href="https://github.com/CyberGems/CyberNotes/releases/latest"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2FCyberGems%2FCyberNotes%2Fmain%2Fpackage.json&query=%24.version&prefix=%20Download%20v&suffix=%20&style=for-the-badge&label=&labelColor=0891B2&color=0891B2" alt="Download Latest Release" /><img src="https://img.shields.io/badge/Windows_10%2F11_(64--bit)-2563EB?style=for-the-badge" alt="Windows 10/11 (64-bit)" /></a>
  &nbsp;<a href="https://github.com/CyberGems/CyberNotes/releases"><img src="https://img.shields.io/badge/All_releases-30363D?style=for-the-badge&logo=github&logoColor=white" alt="All Releases" /></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/License-GPL--3.0-1F2428.svg?style=flat-square&color=334155" alt="License" />&nbsp;
  <img src="https://img.shields.io/badge/Platform-Windows_10%2F11-1F2428.svg?style=flat-square&color=334155" alt="Platform" />&nbsp;
  <img src="https://img.shields.io/badge/Electron-42-1F2428.svg?style=flat-square&logo=electron&logoColor=white&color=334155" alt="Electron" />&nbsp;
  <a href="https://github.com/CyberGems/CyberNotes/wiki"><img src="https://img.shields.io/badge/Wiki-Documentation-1F2428?style=flat-square&logo=gitbook&logoColor=white&color=334155" alt="Wiki" /></a>&nbsp;
  <a href="https://github.com/CyberGems/CyberNotes/blob/main/CHANGELOG.md"><img src="https://img.shields.io/badge/Changelog-475569?style=flat-square" alt="Changelog" /></a>
</p>

---

<div align="center">

### Keep private notes with rich text on your PC. Organize them in folders, tabs and floating notes.

</div>

<p align="center">
  <a href="https://cybergems.org/apps/cybernotes/">
    <img src="https://cybergems.org/featured/cybernotes-en.webp" alt="CyberNotes featured desktop preview" width="840" />
  </a>
</p>

---

## 📑 Table of Contents

- [👋 Introduction](#-introduction)
- [🖼️ Screenshots](#️-screenshots)
- [🔒 Why CyberNotes?](#-why-cybernotes)
- [✨ Key Features](#-key-features)
- [⬇️ Installation](#️-installation)
- [🧭 Using the App](#-using-the-app)
- [🛠️ Tech Stack & Architecture](#️-tech-stack--architecture)
- [⌨️ Keyboard Shortcuts](#️-keyboard-shortcuts)
- [⭐ Give CyberNotes a Star](#-give-cybernotes-a-star)
- [❤️ Donate](#️-donate)
- [📄 License](#-license)
- [❓ FAQ](#-faq)
- [🔗 See also](#-see-also)

<details>
<summary><strong>🔗 Related links (outside this README)</strong></summary>

- 🌐 [CyberNotes on the web](https://cybergems.org/apps/cybernotes/) — overview, download and SmartScreen guide
- 📚 [Documentation & FAQ — Wiki](https://github.com/CyberGems/CyberNotes/wiki) — troubleshooting and deep-dives
- 💾 [Releases](https://github.com/CyberGems/CyberNotes/releases) — installers, portable builds and changelog
- 🟣 [CyberGems suite](https://github.com/CyberGems) — all open-source apps

</details>

---

## 👋 Introduction

Most note apps want an account, a subscription, or your data on their servers. CyberNotes keeps everything on your PC: a TipTap editor with markdown shortcuts, images and code blocks; folders with icons and colors; tabs and floating notes for whatever you need at hand; instant search and autosave. An optional master password locks the app when you step away, and optional full encryption (SQLCipher) can protect the database, images and new backups at rest. Automatic backups in a folder you choose keep every note and image safe. Built with **Electron + React + TypeScript**.

*Free and open source (GPL-3.0-only): no ads, no tracking, no telemetry and no analytics SDK. Just enjoy it.*


- **Privacy:** see [PRIVACY.md](PRIVACY.md). CyberNotes does not send your data anywhere by itself. The only automatic connections are listed there, and none of them carries personal data.

> 🌐 The interface supports multiple languages. See [Languages and localization](https://github.com/CyberGems/CyberNotes/wiki/Languages-and-Localization) for the current list and how to switch.

---

## 🖼️ Screenshots

<p align="center">
  <img src="./docs/screenshots/main-en.png" alt="CyberNotes main window with six colorful folders, populated note list, three open tabs, formatting toolbar and formatted release plan note" />
</p>
<p align="center"><em>Three-column workspace with colorful folders, favorites, rich formatting toolbar and an open welcome note.</em></p>

<p align="center">
  <img src="./docs/screenshots/floating-note-en.png" alt="Four CyberNotes floating sticky notes in neon cyan, cyber yellow, midnight purple and matrix green over a desktop scene" />
</p>
<p align="center"><em>Always-on-top floating sticky notes in customizable colors keep checklists, shortcuts, code snippets and quotes visible above any window.</em></p>

See the full screenshot gallery on [cybergems.org](https://cybergems.org/apps/cybernotes#screenshots).

---

## 🔒 Why CyberNotes?

Plenty of editors are either cloud-first or too basic to be useful. CyberNotes gives you **the best of both worlds**: rich editing, powerful organization, and rock-solid security, all 100% offline.

| Need | Solution |
|---|---|
| Keep notes private | Local-only SQLite: no cloud, no accounts, no tracking |
| Don't lose your notes | Automatic backups every 6, 12 or 24 hours or weekly, in a folder you choose |
| Rich editing without bloat | TipTap editor with markdown shortcuts, images, code blocks |
| Stay organized | Folders with icons & colors, multi-tabs, floating notes, drag & drop |
| Protect sensitive notes | Optional full encryption, auto-lock and a privacy shield |
| Work efficiently | Autosave, session restore, global hotkey, system tray |
| Make it yours | 3 themes (CyberNotes, Gray, Light), 10 accent colors, custom backgrounds, glass effects, UI scaling |

---

## ✨ Key Features

### ✍️ Rich Text Editing
- **TipTap Editor**: Bold, italic, underline, strikethrough, headings (H1–H3), bullet/ordered lists, code blocks, blockquotes, horizontal rules, text highlighting
- **Word-Style Font Sizes**: Size dropdown and floating bubble in the editor, one-tap cycling in floating notes
- **Links & Images**: Auto-link detection, image insertion with size and alignment controls, local thumbnail previews
- **Markdown Shortcuts**: Type `##`, `>`, `-`, `` ``` `` for instant formatting
- **Document Tools**: Line/column counter, word/character count, reading time, document minimap, line numbers and wrapped-line markers
- **Character & Emoji Pickers**: Search categorized Unicode symbols and Emoji 18.0; insert one item or collect several at once
- **Save Feedback**: Live saved, saving, unsaved and error states with timestamps in the editor and floating notes
- **Save Options**: Autosave as you type, manual save with draft protection, confirm on close/navigation
- **Version History**: Local snapshots save automatically as you edit (at most one every 5 minutes, up to 50 per note), with preview and one-click restore from the toolbar or `Alt+R`

### 📁 Organization
- **Folders**: Custom names, 20 icon options and 20 colors in the picker (a color already used by another folder is not offered)
- **Floating Notes**: Detach notes as always-on-top desktop sticky widgets; overflowing toolbar actions move into a More menu
- **Multi-Tab Interface**: Work with multiple notes simultaneously
- **Compact Workspace**: Collapse the sidebar or line-number gutter to make more room for editing
- **Favorites & Pinning**: Pin important notes for quick access
- **Drag & Drop**: Move notes between folders effortlessly
- **Instant Search**: Full-text search across titles, previews, and content
- **Recent Notes**: Track edited, opened, and created notes with history
- **Welcome Space**: Time-based greeting, notes stats, and keyboard shortcuts when no note is open
- **Session Restoration**: Remember open tabs, active note, and floating notes between sessions

### 🔐 Security
- **Master password or PIN**. The basic screen lock leaves your data unencrypted.
- **Optional full encryption**. In Settings → Security, save a password of at least 12 characters (up to 72 UTF-8 bytes). Enter it as the current password, choose Enable encryption and save the new recovery code separately. A PIN cannot enable encryption. You can also pick encryption in the first-run setup, or from the security notice shown to existing profiles.
- **Recovery**. Losing both credentials means losing access. A password reset replaces the recovery code. To return to plain storage, enter your password and disable encryption. The screen lock stays active. Generate a new recovery code afterward.
- **Scope**. SQLCipher protects the database, including drafts and revisions. Attachments and new backups use AES-256-GCM. Earlier copies, individually exported documents, clipboard contents and data visible during an unlocked session remain outside this protection. Keep a verified backup and enough free space for a second copy during conversion.
- **How it works**. A random 256-bit master key encrypts the database with SQLCipher (OpenSSL, KDF iteration count 256,000) and is wrapped with Argon2id (64 MiB, 3 passes) under two independent slots: your password and a recovery code. Neither credential is stored, and the password is not recoverable from a key file, because the key file only holds the two wrapped copies. The same key derives the AES-256-GCM keys for attachments and new backups. Encryption needs a password, so it is unavailable while a PIN is the unlock method.
- **What is encrypted**. The database `cybernotes.db` (notes, folders, drafts and revision history, settings, access log and statistics), every file in `images\`, and every new `.cnbak` backup written while encryption is on. Enabling or disabling encryption re-encrypts the whole profile in place and verifies every image, so a failed conversion leaves the previous state intact.
- **What is not encrypted**. Plain `.json` backups made before encryption was enabled, Markdown and HTML exports, the clipboard, and everything on screen while the app is unlocked. Scheduled backups made while the app is locked are skipped rather than written unencrypted.
- **Limits**. Encryption is Windows-only in this build. The packaged SQLCipher binding is rebuilt and verified for the Electron version in use; see the development section below. Backups stay portable: importing a `.cnbak` on another PC only needs the password or recovery code it was made with, and the destination stores it encrypted only if encryption is enabled there first.
- **Offline Recovery**: One-time recovery code with hint and rate-limited reset from the lock screen
- **Auto-Lock**: Configurable inactivity timeout (1 min to 24 hours)
- **Privacy Shield**: Screen shield when app is hidden or minimized
- **Lock Keys Manager**: Auto-off for Caps Lock after inactivity with a themed title-bar countdown and dismissible notice, plus an on-screen toast for Caps Lock, Num Lock, Scroll Lock and Insert with a per-monitor anchor, timed or persistent duration, hover pause, click to dismiss and a shared synthesized sound with a master switch

### 🎨 Customization
- **3 Visual Themes**: CyberNotes (dark), Gray and Light
- **10 Accent Colors**: In Settings → Appearance, choose one of ten round swatches (hover for its name): Cyan, Blue, Violet, Pink, Rose, Red, Coral, Amber, Green or Silver. Applies instantly to CyberNotes, Gray and Light; Silver keeps Gray monochrome. Legacy Indigo, Orange and Mint choices resolve to Violet, Amber and Green. The selection is saved across restarts.
- **Accent Intensity**: Adjustable 0–100% in Settings → Appearance; it softens only the accent tint in all three themes, 100% is calibrated to the previous 85% level, and the picker swatches preview the live tint
- **Custom Background**: Set your own wallpaper image
- **Glass Effects**: Configurable blur intensity (0–40px) and overlay opacity (0–95%)
- **UI Scaling**: Adjust interface size to your preference
- **Tab Width**: Normal or wide, minimap toggle, density controls
- **Greeting Name**: Personalize time-based greetings
- **Responsive Layouts**: Screen-aware menus, title bar and editor footer adapt to narrower windows

### 🖥️ Desktop Integration
- **System Tray**: Minimize/close to tray, custom DPI-aware tray menu
- **Global Hotkey**: Show/hide with customizable shortcut (default: `Alt+Shift+N`)
- **Suite Recommendations**: More from CyberGems in About and tray (optional)
- **Auto-Start**: Launch minimized with Windows
- **Single Instance**: Second launches focus the existing window
- **Spell Check**: Bilingual (English/Spanish) with right-click suggestions
- **Context Menu**: Formatting, spell suggestions, link/image controls
- **Keyboard Shortcuts Sheet**: Press `Ctrl+/` to search, filter and copy shortcuts, reset customized global shortcuts and see conflict warnings

### 🔄 Updates & Data
- **Auto-Updates**: Background check on launch + every 6h, progress bar, auto-download and restart
- **Manual Checks Stay Manual**: On-demand checks only check; downloads and restarts need your tap
- **Release Notes Language**: Release notes are written in English and Spanish; Spanish UI shows the Spanish notes and every other language shows the English notes
- **Usage Statistics**: Optional local stats with streaks, reset and purge
- **Automatic Backups**: On by default, writing a self-contained file (JSON or encrypted .cnbak) every 6, 12 or 24 hours or weekly, with notes, folders and images embedded, keeping 1, 3, 5 or 7 copies in a folder you choose, plus manual backup and restore from Settings
- **Export**: Markdown, HTML (styled), or a portable backup
- **Import**: Import JSON or .cnbak files. To import an encrypted backup on another PC, supply its original password or recovery code. Enable encryption on the destination first if you want the imported data stored encrypted. Scheduled encrypted backups wait for unlock.
- **Six-language UI**: English, Español, Deutsch, Français, Italiano and Português (Brasil) with instant switching

---

## ⬇️ Installation

### Install (Recommended)

1. Download the latest installer or portable build from [Releases](https://github.com/CyberGems/CyberNotes/releases/latest)
2. Run the `CyberNotes_Setup` installer or the portable executable
3. Launch CyberNotes. No other requirements needed: you do **not** need Node.js or npm

### 🛡️ Windows SmartScreen

Windows may show a SmartScreen warning the first time you run the CyberNotes installer: this is an unsigned hobby app, so Windows hasn't built reputation for the file yet. This is expected; the source is public so you can inspect exactly what it does. The same can appear when launching the portable build.

To continue:

<details>
<summary><strong>See how to run the installer (step by step)</strong></summary>

Windows shows this warning for any installer without a paid code-signing certificate; it does not mean the file is unsafe. Do <strong>not</strong> click "Don't run":

1. Run the `CyberNotes_Setup_{version}.exe` installer. Windows may show the blue "Windows protected your PC" dialog.

![Windows SmartScreen warning](https://cybergems.org/branding/smartscreen-warning.svg)

2. Click the small **More info** link. The expanded dialog shows your installer: `CyberNotes_Setup_{version}.exe`.

![SmartScreen dialog after More info](https://cybergems.org/branding/smartscreen-runanyway.svg)

3. Click **Run anyway**. The installer starts normally.

You can verify the file independently: compare its SHA-256 with the `SHA256SUMS.txt` asset in the GitHub release, scan it on VirusTotal, or build from source. More details: [SmartScreen guide on the website](https://cybergems.org/download#smartscreen).

</details>

---

## 🧭 Using the App

CyberNotes can be summoned from anywhere with `Alt+Shift+N`, and notes save as you type.

1. Press `Alt+Shift+N` or click **New Note**, then just start typing; there is no save button.
2. Give the note a clear first line: that becomes its title.
3. Organise things later with folders and favourites, or press `Alt+Shift+F` to show or hide your active floating notes.

`Ctrl+N` creates a note, `Ctrl+F` focuses the search bar and both global hotkeys are customizable.

See [How Do You Use CyberNotes?](https://github.com/CyberGems/CyberNotes/wiki/How-Do-You-Use) for everyday examples and the full guides.

---

## 🛠️ Tech Stack & Architecture


### System Requirements

| Requirement | Minimum |
|---|---|
| **Operating system** | Windows 10 (64-bit) or later |
| **Architecture** | x64 |
| **Processor** | Dual-core 2 GHz or equivalent |
| **Memory** | 4 GB |
| **Disk space** | ~200 MB |
| **Runtime** | None (Electron bundles all dependencies) |
| **Privileges** | Standard user |

- **Platform:** Windows 10 / 11
- **Framework:** Electron 42 + React 19 + TypeScript
- **Editor:** TipTap (ProseMirror)
- **Storage:** better-sqlite3 (SQLite with WAL)
- **Security:** bcryptjs for screen locks, Argon2id for encryption credentials, SQLCipher Community (OpenSSL) for the encrypted database, AES-256-GCM for attachments and backups, HKDF-SHA-256 key derivation
- **Animations:** Motion (Framer Motion)
- **Testing:** Vitest unit tests (`npm test`)

```
CyberNotes/
├── electron/
│   ├── main.ts           Electron main process (window, tray, stickies, IPC handlers)
│   ├── preload.ts        Context bridge (secure API exposure)
│   ├── updater.ts        Auto-update logic
│   ├── logger.ts         File logger (userData/logs)
│   ├── tray-tooltip.ts   Tray tooltip text and hotkey summary
│   ├── trayPinTip.ts     Tray pin tip decisions and window geometry
│   ├── github-star.ts    GitHub star request and result messaging
│   └── OpenTaskbarSettings.cs  Helper source for the tray pin tool
├── shared/               Code shared by main and renderer (no Electron/React APIs)
│   ├── notes.ts          Thumbnail extraction
│   ├── sticky.ts         Floating-note palette and ids
│   ├── lang.ts           Language helpers
│   ├── dataFolder.ts     Profile paths and legacy folder migration
│   ├── factoryNotes.ts   Seeded example notes per language
│   ├── toolbarDefaults.ts Default and legacy toolbar item ids
│   └── backup.ts         Automatic backup logic (plus *.test.ts suites)
├── src/
│   ├── components/
│   │   ├── MainApp.tsx         Main application layout
│   │   ├── TitleBar.tsx        Custom title bar with menu and greeting
│   │   ├── Sidebar.tsx         Folder navigation and recent notes
│   │   ├── NoteList.tsx        Note list panel with search and trash
│   │   ├── NoteEditor.tsx      TipTap editor, tabs and export
│   │   ├── StickyNoteApp.tsx   Floating always-on-top note widget
│   │   ├── SettingsModal.tsx   Settings with backup configuration
│   │   ├── LockScreen.tsx      Password lock screen
│   │   ├── AboutModal.tsx      About dialog and update status
│   │   ├── UpdaterBanner.tsx   Auto-update progress banner
│   │   ├── AppLoader.tsx       Startup loader and privacy shield
│   │   ├── OnboardingModal.tsx First-run welcome and setup
│   │   ├── WelcomeGreeting.tsx Time-aware greeting with date
│   │   ├── WelcomeNameModal.tsx First-run name setup
│   │   ├── FolderIcon.tsx      Folder icons and colors
│   │   ├── CharacterMapModal.tsx Searchable Unicode symbol map
│   │   ├── EmojiPickerModal.tsx  Emoji browser with staged insertion
│   │   ├── VersionHistoryModal.tsx Local snapshots with preview and restore
│   │   ├── SettingsSearch.tsx  Settings search and result navigation
│   │   ├── EditorEdgeToggle.tsx Collapse toggle for the line-number gutter
│   │   ├── TrayPinAnimation.tsx Tray pin hint animation used by the tray pin window
│   │   ├── TitleBarUpdateButton.tsx Title-bar update indicator
│   │   ├── ConfirmDialog.tsx   Reusable confirm/alert dialogs
│   │   ├── ModalActions.tsx    Shared modal motion and helpers
│   │   ├── Tooltip.tsx         Custom tooltips
│   │   ├── ErrorBoundary.tsx   Render crash fallback
│   │   └── GlobalErrorToast.tsx Global error toast
│   ├── hooks/
│   │   └── useInputContextMenu.tsx  Native-like input context menus
│   ├── utils/
│   │   ├── notes.ts      Note metadata, preview and thumbnail helpers
│   │   ├── folderPalette.ts Shared 20-color folder palette
│   │   └── audio.ts      Synthesized Caps Lock sounds
│   ├── types/            TypeScript interfaces and API bridge types
│   ├── trayPinTip.tsx    Standalone tray pin tip window entry
│   ├── themes.ts         Theme definitions
│   ├── fonts.ts          Editor fonts
│   ├── languages.ts      Language registry and catalog assembler
│   └── locales/          One catalog per language (en, es, de, fr, it, pt)
├── public/
│   ├── tray-menu.html/.js/.css  Custom tray menu window
│   ├── tray-pin-preload.js  Preload bridge for the tray pin tip window
│   └── fonts/            Self-hosted fonts (fully offline)
└── package.json
```

### Building from Source (Developers)

Only needed if you want to work on CyberNotes or build it yourself; regular users can skip this section.

#### Prerequisites

- [Node.js](https://nodejs.org/) with Zstandard support, Python, Visual Studio C++ Build Tools and Windows SDK on Windows x64
- Run `npm run sqlcipher:build` to build and verify the second native binding. Development and packaging scripts run it automatically. The first build needs access to npm, conda-forge and Electron headers. The bundled licenses are in `resources/sqlcipher`.
- The main process always loads the plain `better-sqlite3` binding for unencrypted profiles and the SQLCipher binding for encrypted ones. The SQLCipher build is Windows x64 only and is checked by `scripts/check-sqlcipher.cjs` against the Electron version in use.
- npm (the repository ships `package-lock.json`; use `npm ci` for reproducible installs)

#### Development

```bash
git clone https://github.com/CyberGems/CyberNotes.git
cd CyberNotes
npm install
npm run dev
```

Development-only environment variables: `VITE_DEV_SERVER_URL` overrides the renderer URL the Electron main process loads, and `DISABLE_HMR=true` turns off Vite hot reload. The packaged app also accepts `--hidden` (start without showing the window, used by "Start with Windows") and `--debug` (enable DevTools in a production build; diagnostics only).

#### Build for Production

```bash
npm run build:electron
```

#### Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite development server with hot reload |
| `npm run build` | Compile TypeScript and build production bundle |
| `npm run build:electron` | Full build: TypeScript → Vite → electron-builder installer |
| `npm run preview` | Preview the production build locally |
| `npm run typecheck` | Run TypeScript type-checking without emitting files (`npm run lint` is an alias) |
| `npm test` | Run unit tests with Vitest |
| `npm run test:coverage` | Run unit tests and write the coverage report to `coverage/` |
| `npm run test:e2e` | Build and launch the desktop end-to-end suite |
| `npm run test:keyboard` | Build and run the keyboard end-to-end flow |
| `npm run lint:hooks` | Run the React hook rules on `src` and `electron` |
| `npm run lint:compiler` | Report React Compiler findings without gating the build |
| `npm run lint:compiler:check` | Fail when React Compiler findings exceed the committed baseline |
| `npm run i18n:check` | Check every shipped locale for missing, orphaned or untranslated keys (`--list-unread` lists keys no source reads) |
| `npm run shots` | Capture screenshots with Playwright (`--out`, `--langs`, `--themes`) |
| `npm run demo` | Record the demo video and GIF (`--out`, `--lang`, `--theme`, `--fps`, `--width`) |
| `npm run test:menu` | Run the isolated title-bar More menu smoke test |
| `npm run installer-graphics` | Regenerate the NSIS sidebar artwork |
| `npm run postinstall` | Rebuild native Electron dependencies (runs automatically on install) |

#### Distribution

Artifacts land in `release/`:

| Artifact | Description |
|---|---|
| `CyberNotes_Setup_{version}.exe` | NSIS installer (interactive wizard, custom install dir) |
| `CyberNotes_Portable_{version}.exe` | Portable build (zero-install) |

### 🌍 Help translate

Found a wording issue or a better translation? Open a pull request against one language catalog in this repository. Change only the translated value, keep one language per pull request, and run the localization check before submitting. See the [translation guide](https://cybergems.org/translations/) or the [catalog path and check command](https://github.com/CyberGems/CyberNotes/wiki/Languages-and-Localization).

German, French, Italian and Portuguese translations are community-maintained and have no native reviewer on record yet; treat their wording as provisional until a speaker revises it.

---

## ⌨️ Keyboard Shortcuts

| Key | Action |
|---|---|
| `Alt+Shift+N` | Toggle window visibility (global, customizable) |
| `Alt+Shift+F` | Show/hide all active floating notes (global, customizable) |
| `Ctrl+N` | Create a new note |
| `Ctrl+Shift+N` | Create a new folder |
| `Ctrl+F` | Focus search bar |
| `Alt+N` | Open recent notes |
| `Alt+B` | Lock application |
| `Alt+L` | Switch view layout |
| `Alt+I` | Collapse or expand the sidebar |
| `Alt+O` | Open the More options menu |
| `F1` | Open About |
| `Ctrl+/` | Open the keyboard shortcuts sheet |
| `Ctrl+,` | Open Settings |
| `Ctrl+S` | Save note manually |
| `Alt+E` | Open the emoji picker |
| `Alt+R` | Open version history for the active note |
| `Alt+P` / `Alt+K` / `Alt+X` / `Alt+W` | Export as PDF / Markdown / plain text / HTML |
| `Shift+F3` | Cycle sentence, lowercase, uppercase, capitalize each word, and toggle case |
| `↑` / `↓` | Navigate notes in list |
| `Enter` | Open selected note in editor |
| `Escape` | Return focus to note list / close modal |
| `Alt+F4` | Close the app, even when the window X is set to minimize to the tray |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo |
| `Tab` / `Shift+Tab` | Indent / Remove indent |

For the complete shortcuts reference including cursor navigation, line jumps, and text selection keys, see the [Keyboard Shortcuts Wiki](https://github.com/CyberGems/CyberNotes/wiki/Keyboard-Shortcuts).

---

## ⭐ Give CyberNotes a Star

Enjoying **CyberNotes**? Leave a ⭐ on GitHub to support development and help others find it.

<p align="center">
  <a href="https://github.com/CyberGems/CyberNotes">
    <img src="https://cybergems.org/media/star/cybernotes-star-en.gif" alt="Give CyberNotes a Star on GitHub" width="680" />
  </a>
</p>

---

## ❤️ Donate

**CyberNotes** is 100% free and open source. If it helps you, please consider [donating](https://cybergems.org/donate) or [starring the repo on GitHub](https://github.com/CyberGems/CyberNotes) to support continued development. [Read the full story](https://cybergems.org/about/) behind the project. Thank you! 🙏

<p align="center">
  <a href="https://github.com/sponsors/CyberGems"><img src="https://img.shields.io/badge/Sponsor-GitHub-EA4AAA?style=for-the-badge&logo=githubsponsors&logoColor=white" alt="Sponsor CyberGems on GitHub" /></a>
</p>

<p align="center">
  <a href="https://www.paypal.com/donate/?hosted_button_id=M4PY3UPJA5Y6Q"><img src="https://img.shields.io/badge/Donate-PayPal-0070BA?style=for-the-badge&logo=paypal" alt="Donate via PayPal" /></a>
</p>

<p align="center">
  <a href="https://ko-fi.com/cybergems"><img src="https://img.shields.io/badge/Support_me_on_Ko--fi-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white" alt="Support me on Ko-fi" /></a>
</p>

<p align="center">
  <a href="https://buymeacoffee.com/cybergems"><img src="https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black" alt="Buy Me a Coffee" /></a>
</p>

<div align="center">

<details>
<summary><b>Crypto donations (BTC, ETH, USDT, LTC, DOGE): click to view addresses</b></summary>

| Asset | Address | QR |
|---|---|---|
| **<img src="assets/donate/btc.svg" width="18" height="18" alt="" />&nbsp;&nbsp;BTC** | <pre><code>bc1q5mxzz05nmvsheqzx7970euswta3fksxzcfzag4</code></pre> | <img src="assets/donate/qr-btc.png" width="90" height="90" alt="BTC QR" /> |
| **<img src="assets/donate/eth.svg" width="18" height="18" alt="" />&nbsp;&nbsp;ETH** | <pre><code>0x79b703Ec0f77493679Fcd280aF3b983E20c580B8</code></pre> | <img src="assets/donate/qr-eth.png" width="90" height="90" alt="ETH QR" /> |
| **<img src="assets/donate/usdt.svg" width="18" height="18" alt="" />&nbsp;&nbsp;USDT (ERC20 / BEP20)** | <pre><code>0x79b703Ec0f77493679Fcd280aF3b983E20c580B8</code></pre> | <img src="assets/donate/qr-eth.png" width="90" height="90" alt="USDT QR" /> |
| **<img src="assets/donate/usdt.svg" width="18" height="18" alt="" />&nbsp;&nbsp;USDT (TRC20)** | <pre><code>TSVbSk1HSyZ1NprCnAYiw56ECwXgH887mD</code></pre> | <img src="assets/donate/qr-usdt-tron.png" width="90" height="90" alt="USDT TRC20 QR" /> |
| **<img src="assets/donate/ltc.svg" width="18" height="18" alt="" />&nbsp;&nbsp;LTC** | <pre><code>LWGnEHgcFCE2BRkzLnsdPDD8Y8ZeDK577X</code></pre> | <img src="assets/donate/qr-ltc.png" width="90" height="90" alt="LTC QR" /> |
| **<img src="assets/donate/doge.svg" width="18" height="18" alt="" />&nbsp;&nbsp;DOGE** | <pre><code>DRJ8XKP6PiSZ2amMWDeBawkfD2Sy2WTBsy</code></pre> | <img src="assets/donate/qr-doge.png" width="90" height="90" alt="DOGE QR" /> |

> ⚠️ Send only the selected asset on the indicated network. Using the wrong network will result in permanent loss of funds.

</details>

</div>

---

## 📄 License

CyberNotes is distributed under the terms of the GNU General Public License v3.0. See [LICENSE](LICENSE) for the full license text.

This project uses AI coding assistants. See [AI disclosure](AI-DISCLOSURE.md).

Copyright (C) 2026 CyberGems

---

## ❓ FAQ

For frequently asked questions, troubleshooting guides, and detailed configuration instructions, visit the [FAQ](https://github.com/CyberGems/CyberNotes/wiki/FAQ) or the [online documentation](https://cybergems.org/docs/cybernotes/FAQ).

> Documentation source of truth: the [GitHub Wiki](https://github.com/CyberGems/CyberNotes/wiki) is canonical (edited via the `CyberNotes.wiki` checkout). The website mirrors it.

---

<div align="center" style="background:#0D0F17; border:1px solid rgba(0,255,255,0.12); border-radius:12px; padding:28px 20px; margin-top:32px;">

### Thanks for using CyberNotes! 🎉

Made by [**CyberGems**](https://cybergems.org)

</div>
<p align="center">
  <a href="https://www.reddit.com/submit?url=https%3A%2F%2Fcybergems.org%2Fapps%2Fcybernotes%2F&title=CyberNotes%3A%20free%20%26%20open-source%20desktop%20tool%20for%20Windows"><img src="https://img.shields.io/badge/Share_on_Reddit-FF4500?style=for-the-badge&logo=reddit&logoColor=white" alt="Share on Reddit" /></a>
  &nbsp;<a href="https://twitter.com/intent/tweet?text=CyberNotes%3A%20free%20%26%20open-source%20desktop%20tool%20for%20Windows&url=https%3A%2F%2Fcybergems.org%2Fapps%2Fcybernotes%2F"><img src="https://img.shields.io/badge/Share_on_X-1DA1F2?style=for-the-badge&logo=x&logoColor=white" alt="Share on X" /></a>
  &nbsp;<a href="https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fcybergems.org%2Fapps%2Fcybernotes%2F"><img src="https://img.shields.io/badge/Share_on_Facebook-1877F2?style=for-the-badge&logo=facebook&logoColor=white" alt="Share on Facebook" /></a>
  &nbsp;<a href="mailto:?subject=CyberNotes%3A%20free%20%26%20open-source%20desktop%20tool%20for%20Windows&body=CyberNotes%3A%20free%20%26%20open-source%20desktop%20tool%20for%20Windows%20https%3A%2F%2Fcybergems.org%2Fapps%2Fcybernotes%2F"><img src="https://img.shields.io/badge/Share_by_Email-EA4335?style=for-the-badge&logo=gmail&logoColor=white" alt="Share by Email" /></a>
  &nbsp;<a href="https://t.me/share/url?url=https%3A%2F%2Fcybergems.org%2Fapps%2Fcybernotes%2F&text=CyberNotes%3A%20free%20%26%20open-source%20desktop%20tool%20for%20Windows"><img src="https://img.shields.io/badge/Share_on_Telegram-26A5E4?style=for-the-badge&logo=telegram&logoColor=white" alt="Share on Telegram" /></a>
  &nbsp;<a href="https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fcybergems.org%2Fapps%2Fcybernotes%2F"><img src="https://img.shields.io/badge/Share_on_LinkedIn-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white" alt="Share on LinkedIn" /></a>
</p>

---

## 🔗 See also

More free, open-source, privacy-first apps from [**CyberGems**](https://github.com/CyberGems):

| App | Description |
|:---:|---|
| 🕐&nbsp;[**CyberClock**](https://github.com/CyberGems/CyberClock#readme) | Desktop clock with analog & digital display, calendar, timer, stopwatch and relaxation module. |
| 📢&nbsp;[**CyberFeeds**](https://github.com/CyberGems/CyberFeeds#readme) | High-performance, local-first RSS and Atom reader built for speed, privacy and clean reading. |
| 🚀&nbsp;[**CyberLauncher**](https://github.com/CyberGems/CyberLauncher#readme) | Windows application launcher with hot corners, scheduler, system monitor and integrated terminal. |
| 💻&nbsp;[**CyberManager**](https://github.com/CyberGems/CyberManager#readme) | Lightweight, high-performance task manager, virtualized and NT-native, a powerful Task Manager alternative. |
| ⚡&nbsp;[**CyberPaste**](https://github.com/CyberGems/CyberPaste#readme) | Privacy-first clipboard manager for text, code, images, HTML and files. |
| 📸&nbsp;[**CyberSnap**](https://github.com/CyberGems/CyberSnap#readme) | Screen capture and annotation suite with vector tools, high-speed OCR, screen recording and color picker. |
| ⭐&nbsp;[**CyberTray**](https://github.com/CyberGems/CyberTray#readme) | High-performance tray launcher with hotspots, system monitoring, process manager and a searchable shelf for apps, files and links. |
| 💫&nbsp;[**CyberViewer**](https://github.com/CyberGems/CyberViewer#readme) | Full-featured image viewer and editor engineered for casual and power users. |
| 🛡️&nbsp;[**CyberWall**](https://github.com/CyberGems/CyberWall#readme) | User-friendly Windows firewall with real-time per-app rules powered by the WFP kernel engine. |

➡️ **[Browse all apps at cybergems.org](https://cybergems.org)**
