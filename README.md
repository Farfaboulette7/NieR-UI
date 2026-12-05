# NieRDeck

*[Version française](README.fr.md)*

A [Decky Loader](https://decky.xyz) plugin for the Steam Deck: a game launcher for Gaming mode, styled after the YoRHA menus of *NieR:Automata*.

## Features

- **Launcher** in place of the Steam home screen, with these tabs (L1 / R1):
  - **Recent**: the last 20 games launched; where they come from (Steam, FarfaLauncher or another shortcut) is shown at the bottom right of the artwork.
  - **Steam**, in two sub-tabs (L2 / R2):
    - **Library**: installed games, with playtime (non-Steam games included), last session and size;
    - **Collections**: your Steam collections, favorites first.
  - **Farfa project**: the catalogue of FarfaLauncher's RomM server (once a server is set). Each game page has RetroAchievements (with friends' progress), the game's controls on the Deck, the manual read full screen (L1 / R1 pages, L2 / R2 zoom), player reviews and reports, and “Report a problem” (also offered after a crash). “Friends” (presence, avatars, “Appear offline”; while NieRDeck is open, friends see you online), “Stats” (profiles and ranking), “My reports” (conversation with support), “My requests” (with “Request a game”), “New versions” (launcher release notes) and “Downloads” (install queue: pause, resume, move first; it survives a plugin restart) entries. Platforms are grouped under “Games”. System: download limit (FarfaLauncher) and “Support the project”.
  - **Music**: background music (on / off, shuffle, volume) and the track list.
  - **System**: the plugin settings (see below), including the RetroAchievements account (System → FarfaLauncher).
- **NieR game page** in place of Steam's. It slides in from the right over the launcher, and slides out on B:
  - Play / Install;
  - Information (from the Steam Store);
  - Achievements;
  - Friends who own the game;
  - Collections: see and edit the game's Steam collections;
  - Edit artwork, when the SteamGridDB Decky plugin is installed;
  - a link to the original Steam page.
- **YoRHa intro** when the launcher starts, and a **"Launching" screen** that covers Steam's wait until the game is running.
- **NieR theme for Steam**: STEAM menu, quick access menu, dialogs, volume popup.
- **Sound effects and background music** played while you are in NieRDeck. Y pauses or resumes the music; hold Y for the next track.
- **Languages**: French and English.
- **Updates** from the plugin itself, without retyping the URL.

## Installation

Every push to `main` publishes a release. In Decky: Settings → Developer → *Install plugin from URL*, with:

```
https://github.com/Farfaboulette7/NieR-UI/releases/latest/download/NieRDeck.zip
```

After that, updates are done from **System → Updates** (or ··· → NieRDeck → Updates).

## Sound and music

NieR:Automata's sound effects and soundtrack belong to Square Enix / PlatinumGames, so **they are not shipped with the plugin**:

- **Sound effects** come from the Decky plugin **Audio Loader**: install it from the Decky store, then download the *YoRHa Decky* pack from its panel. NieRDeck finds it on its own (System → Sound effects volume opens the Decky store when it is missing).
- **Music**: copy your own files to the Deck (in Desktop mode, for example).

| What | Where on the Deck |
|---|---|
| Sound effects: Audio Loader's NieR / YoRHa pack | `~/homebrew/sounds/` (installed by Audio Loader) |
| Background music: any `.mp3`, `.ogg`, `.flac`… (subfolders allowed) | `~/Music/NieRDeck/` (created at first launch) |

Then:

- the **Music** tab: turn the music on or off, shuffle (otherwise tracks follow the album order), the volume (← →), and the track list (A plays one);
- **System → Volume**: the sound effects volume (← →).

## Catalogue (FarfaLauncher)

For people with a RomM server running [FarfaLauncher](https://github.com/Farfaboulette7/FarfaLauncher): the **Catalogue** tab lists the server games by console (recomps first), installs them with FarfaLauncher's settings (language, emulator configuration, optimized settings) and creates their page in the Steam library, with RomM artwork. Saves are pulled from the server at launch and sent back when the game closes.

Set it up in **System → FarfaLauncher**: *Install / update the engine* (FarfaLauncherDeck, released with each FarfaLauncher version), then the server address and RomM token (Profile → API tokens in RomM). Without a server, the tab stays hidden.

## Controls

| Button | Action |
|---|---|
| D-pad / left stick | Move |
| L1 / R1 | Switch tabs |
| A | Open, confirm |
| B | Back |
| Y | Pause / play the music |
| Y (hold) | Next track |
| ← → | Adjust a volume (System) |

On the game page, A on *Information*, *Achievements* or *Friends* gives control to the right-hand panel, where ↑ ↓ scrolls. B gives control back to the menu.

## Settings

All on by default, in **System** or in ··· → NieRDeck:

| Setting | Effect |
|---|---|
| Launch at startup | NieRDeck replaces the Steam home screen. |
| NieR game page | The NieR page replaces Steam's game page. |
| NieR theme for Steam | YoRHA colors for the STEAM menu, quick access menu and dialogs. |
| Language | Français / English. Defaults to the Deck's language. |

## Project layout

| Path | Content |
|---|---|
| `src/nier-ui/` | The visual layer: tokens, layout, components, font. React only, no Decky imports, so it can be reused elsewhere (e.g. a desktop launcher on BazziteOS). |
| `src/launcher/` | The Decky side: data (library, store, achievements, friends), gamepad input, audio, Steam theme, settings, translations (`i18n.ts`). |
| `src/index.tsx` | Plugin entry point: route patches (home screen, game page) and the quick access panel. |
| `main.py` | Backend: settings file, installed version, local server for the audio files. |
| `src/catalogue/`, `catalogue.py` | Catalogue tab (FarfaLauncher): UI, and backend calling the FarfaLauncherDeck engine. |
| `.github/workflows/release.yml` | Builds and publishes `NieRDeck.zip` on every push. |

## Build

```bash
npm install
npm run build
```

For a manual install, copy `dist/`, `package.json`, `plugin.json`, `main.py` and `catalogue.py` to `~/homebrew/plugins/NieRDeck/` on the Deck, then restart Decky (`sudo systemctl restart plugin_loader`).

## Credits

- Palette and pictograms inspired by [YoRHA-UI-BetterDiscord](https://github.com/AccraZed/YoRHA-UI-BetterDiscord) and [yorha](https://github.com/metakirby5/yorha).
- Several Steam integration techniques (library, achievements, audio server) adapted from benderthemes.
- YoRHa emblem: from *NieR:Automata* (Square Enix), used for this fan project.
- Font: [Be Vietnam Pro](https://github.com/bettergui/BeVietnamPro), SIL OFL 1.1 (`src/nier-ui/fonts/OFL.txt`).
- *NieR:Automata* is a trademark of Square Enix. Unofficial fan project.
