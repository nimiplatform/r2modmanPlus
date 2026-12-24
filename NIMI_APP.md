# r2modmanPlus — Native Desktop Mod Manager for Thunderstore Games

r2modmanPlus is the upstream open-source Electron + Quasar/Vue 3 desktop mod manager (`ebkr/r2modmanPlus` v3.2.22, MIT) adapted as a Nimi Native Desktop application. Manage isolated filesystem mod profiles across Thunderstore-supported games (Risk of Rain 2, Lethal Company, Valheim, GTFO, Dyson Sphere Program, Inscryption, and more), resolve dependencies, edit on-disk BepInEx/MelonLoader `.cfg` files, export and re-import authentic `.r2z` ZIP profile archives, and launch modded or vanilla games locally.

## First Steps

1. **Select a game immediately (no sign-in required)** — r2modmanPlus launches offline/guest-preview directly into the full native mod manager. Pick any supported Thunderstore game and create or switch between isolated on-disk mod profiles.
2. **Install, enable, disable & configure mods** — Browse online Thunderstore packages, inspect dependency trees, toggle mods cleanly in your isolated profile directory, and edit real on-disk `.cfg` configuration files without polluting your base game installation.
3. **Share and back up real `.r2z` profile archives** — Export any profile to an authentic `.r2z` ZIP archive (`export.r2x` YAML manifest + profile config files) or import `.r2z` files and Thunderstore profile codes into fresh profiles with full round-trip fidelity.

## Optional AI Mod Compatibility & Load-Order Doctor (Nimi Runtime)

Click the **AI Mod Doctor** button in the bottom activity bar whenever you want on-demand diagnostics routed through your connected Nimi PC (`mod_doctor` slot):

- Inspects the active profile's installed mod list, versions, enabled/disabled state, and dependency relationships.
- Explains likely version mismatches, missing dependencies, or mod conflicts and suggests concrete steps you can review and apply manually.
- Never modifies, overwrites, or deletes local mod profiles or game files automatically.

If Nimi is disconnected or the `mod_doctor` slot is unconfigured, invoking the AI Mod Doctor opens Nimi Center to guide setup while leaving all local mod profiles and ongoing desktop operations untouched.

## Data & Privacy

- All game profiles, downloaded mod caches, `.r2z` exports, `.cfg` edits, and manager settings live strictly in app-owned OS storage (`app-owned-os-storage`) on your local computer.
- Local profiles and mod files are NEVER deleted or uploaded on Nimi disconnect, sign-out, revocation, or account switch. Only private AI diagnostic chat history in the AI Mod Doctor drawer is cleared on sign-out, revocation, or account switch.
- Network access to public Thunderstore APIs/CDNs (`thunderstore.io`) happens directly from this desktop application when browsing or downloading community mod packages or profile codes. No publisher usage analytics or telemetry are collected (`telemetry: []`).

## Limitations

- Native desktop (`carriers: [native]`) only: Steam/Epic/Xbox directory discovery, OS filesystem profile symlinking/copying, and BepInEx/MelonLoader/Doorstop game launching require native OS filesystem and child-process access.
- Game updates and third-party mod compatibility remain governed by each game's Thunderstore community packages.

## Help & Upstream Project

- Upstream baseline: `ebkr/r2modmanPlus` v3.2.22 (`b2b4cbd`, MIT License)
- [Nimi fork](https://github.com/nimiplatform/r2modmanPlus) · [Report an issue](https://github.com/nimiplatform/nimi/issues)
- Upstream repository: https://github.com/ebkr/r2modmanPlus
