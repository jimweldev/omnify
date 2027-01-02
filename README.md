# <picture><source media="(prefers-color-scheme: dark)" srcset="design/logo/omnify-logo-dark.svg"><img alt="Omnify" src="design/logo/omnify-logo-light.svg" height="72"></picture>

A productivity app for Windows: pomodoro, todos, daily tasks, notes, family and a vault in one window. Everything stays on your PC, in a SQLite database.

![Notes with a checklist and a table](design/screenshots/notes.png)

| Todo | Pomodoro |
| --- | --- |
| ![Todo board](design/screenshots/todo.png) | ![Pomodoro clock](design/screenshots/pomodoro.png) |

![Family tree](design/screenshots/family.png)

![Chess](design/screenshots/chess.png)

![Rubik's Cube](design/screenshots/cube.png)

## Install

1. Download the file ending in `-setup.exe` from the [latest release](https://github.com/jimweldev/omnify/releases/latest).
2. Open it and follow the steps. Omnify updates itself from then on.

### "Windows protected your PC"

Windows may show this warning, with "Unknown publisher", when you open the installer. It appears because the installer isn't signed with a paid Windows certificate, so Windows can't tell who made it. It doesn't mean that a virus was found.

If you downloaded the installer from the releases page above, choose **More info**, then **Run anyway**. Don't do that for a copy you got anywhere else. You can also [build Omnify yourself](#development).

Updates inside Omnify are checked in another way: each one is signed with Omnify's own key, and Omnify refuses an update that isn't.

## Features

- **Pomodoro** fixed to the clock: work from :00 and :30 for 25 minutes, then a 5 minute break. The tray icon is red for work and green for a break, and a chime plays when each one starts.
- **Todo** board with To do, In progress and Done columns, and drag and drop.
- **Daily tasks** that remind you at a set time and can send a chain of API requests, using vault credentials and values from earlier responses. Missed requests can be sent later the same day.
- **Action items** for what needs fixing: automatic requests that failed or were missed, and vault cookies that have expired or will within 3 days.
- **Notes** with a rich text editor that saves as you type, with images, tables and checklists, plus folders and pinned notes. Notes are not encrypted.
- **Family** tree with everyone's details and medical history, encrypted like the vault. Shows upcoming birthdays and prints a medical summary. Choose focus members to start with only their close relatives, and extend the tree from there.
- **Chess** against 20 bots rated from 250 to 2500, each with its own style, openings and chat, or for two people on this PC, with clocks, premoves, hints, game review, sounds and a trophy for every bot you defeat. Bots, hints and reviews use [Stockfish](https://github.com/official-stockfish/Stockfish) (GPL-3.0), a separate program that Omnify downloads from its official release (81 MB) the first time you need it. Bot ratings are estimates.
- **Rubik's Cube** with a 3D cube to turn, its parts, the notation of the moves, and a timer that gives you scrambles and keeps your times in sessions, with the averages of 5 and 12. The beginner's method explains seven steps with few algorithms, and plays them on the cube.
- **Search** through notes, todos, daily tasks and family at once with Ctrl+K.
- **Trash** that keeps deleted notes, todos, daily tasks and family members for 30 days.
- **Vault** for logins, API keys, client IDs, website cookies and other secrets, encrypted with XChaCha20-Poly1305. There is no master password: the key is kept in Windows Credential Manager, so anyone using your signed-in Windows account can open the vault, and a backup can't be decrypted on another PC. To move the vault and family, export them to a file protected by a password (Argon2id) and import it there.
- **Tray:** closing the window keeps Omnify running in the tray. Use Quit in the tray menu to exit.
- **Settings:** automatic start, starting maximized, desktop notifications, light or dark theme, a global shortcut (Ctrl+Shift+Space), automatic daily backups, backup and restore, and updates. Omnify checks for updates when it starts or its window is opened, and shows a badge when there is one.

## Development

Omnify is built with Tauri 2, React, TypeScript, Tailwind CSS and SQLite. Install [Node.js](https://nodejs.org) and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/), then:

```sh
npm install
npm run tauri dev
```

GitHub runs these checks on every push to `main` and every pull request:

```sh
npm test
npm run build
cd src-tauri
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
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

## License

[MIT](LICENSE)
