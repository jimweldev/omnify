# Omnify

A productivity desktop app built with Tauri 2, React, TypeScript, Tailwind CSS and SQLite.

**Status:** early development. Planned: todo, scheduled daily tasks, notes and a vault.

- **Pomodoro** fixed to the clock: work from :00 and :30 for 25 minutes, then a 5 minute break. The tray icon is red for work and green for a break.
- **Tray:** closing the window keeps Omnify running in the tray. Use Quit in the tray menu to exit.
- **Settings:** automatic start, light or dark theme, a global shortcut (Ctrl+Shift+Space), backup and restore, and updates.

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
