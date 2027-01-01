# <picture><source media="(prefers-color-scheme: dark)" srcset="design/logo/omnify-logo-dark.svg"><img alt="Omnify" src="design/logo/omnify-logo-light.svg" height="72"></picture>

A productivity desktop app built with Tauri 2, React, TypeScript, Tailwind CSS and SQLite.

**Status:** early development.

- **Pomodoro** fixed to the clock: work from :00 and :30 for 25 minutes, then a 5 minute break. The tray icon is red for work and green for a break, and a chime plays when each one starts.
- **Todo** board with To do, In progress and Done columns, and drag and drop.
- **Daily tasks** that remind you at a set time and can send a chain of API requests, using vault credentials and values from earlier responses. Missed requests can be sent later the same day.
- **Action items** for what needs fixing: automatic requests that failed or were missed, and vault cookies that have expired or will within 3 days.
- **Notes** with a rich text editor that saves as you type, with images, tables and checklists, plus folders and pinned notes. Notes are not encrypted.
- **Vault** for logins, API keys, client IDs, website cookies and other secrets, encrypted with XChaCha20-Poly1305. There is no master password: the key is kept in Windows Credential Manager, so anyone using your signed-in Windows account can open the vault, and a backup can't be decrypted on another PC.
- **Tray:** closing the window keeps Omnify running in the tray. Use Quit in the tray menu to exit.
- **Settings:** automatic start, starting maximized, desktop notifications, light or dark theme, a global shortcut (Ctrl+Shift+Space), backup and restore, and updates. Omnify checks for updates when it starts or its window is opened, and shows a badge when there is one.

## Development

Install [Node.js](https://nodejs.org) and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/), then:

```sh
npm install
npm run tauri dev
```

## Database

Migrations live in `src-tauri/migrations` and are registered in `src-tauri/src/db.rs`.
Never edit a released migration; add a new one.

Development and the installed app use separate databases. On Windows:

- Development (`npm run tauri dev`): `%APPDATA%\io.github.jimweldev.omnify.dev\omnify.db`
- Installed app: `%APPDATA%\io.github.jimweldev.omnify\omnify.db`

Restoring a backup first saves the current data next to the database as `omnify.before-restore.db`.

## Updater signing (once, before the first release)

1. Generate a key outside the repo: `npm run tauri signer generate -- -w <path outside the repo>/omnify.key`
2. Put the **public** key in `plugins.updater.pubkey` in `src-tauri/tauri.conf.json`.
3. Add the repo secret `TAURI_SIGNING_PRIVATE_KEY`, plus `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` if the key has a password.

Back up the private key, and its password if it has one. Without them, installed copies can't be updated. Never commit them.

## Releasing

1. Set the same new version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`.
2. Commit, then push a matching tag such as `v0.1.0`.
3. GitHub Actions builds, signs and publishes the release. Installed apps can update as soon as it finishes.
