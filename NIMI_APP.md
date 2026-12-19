# r2modmanPlus

Organize BepInEx and Thunderstore modpacks across multiple games, resolve SemVer dependency graphs and mod conflicts automatically, edit `.cfg` plugin files with typed controls, and share `.r2z` profile codes—local-first and ready immediately with no account required.

## What you can do today

- **Manage mods across four preloaded game ecosystems**: Switch instantly between *Risk of Rain 2*, *Lethal Company*, *Valheim*, and *Hollow Knight*. Enable or disable installed mods, pin specific SemVer versions, install packages from the bundled local catalog, and filter by search query, category, status, or tag.
- **Create profiles and resolve dependencies deterministically**: Create, clone, rename, and delete isolated mod profiles per game. The built-in topological SemVer resolver detects missing dependencies, disabled prerequisites, SemVer version mismatches, incompatible mod conflicts, and circular dependency chains, then computes a deterministic load order. Use **Auto-Resolve Missing Deps** and **Fix Conflicts** for one-click repair.
- **Import and export Thunderstore / `.r2z` profile codes**: Copy a compact `r2z1:` Base64 profile code or export/import JSON `.r2z` profile manifests including enabled states, pinned versions, and modified BepInEx configs.
- **Edit BepInEx `.cfg` INI files safely**: Inspect and edit plugin configuration files with section search, type-aware controls (boolean switches, bounded float/integer sliders, enum selectors, and text inputs), default-value indicators, per-key and per-file reset, live raw `.cfg` preview, and `.cfg` download.
- **Consult the on-demand AI Mod Conflict & Load-Order Doctor (`mod_doctor`)**: Open the **AI Mod Doctor** slide-over drawer to diagnose dependency conflicts, load-order risks, or co-op configuration drift using your configured Nimi Runtime model, then apply the proposed profile and `.cfg` patch in one click.
- **Share profiles with authorized local Nimi apps (`io.github.nimiplatform.r2modmanplus.profiles.v1`)**: When granted in Nimi Home Integrations, connected local Nimi apps can list your local mod profiles (`profiles.list`) and export `.r2z` profile codes (`profiles.export_code`).

## First steps

1. Open **Installed & Online Mods** to inspect the active *Risk of Rain 2* profile, toggle mods, pin versions, or install additional packages from the **Online Catalog** tab.
2. Switch to **Profiles & Load Order** (or select the preloaded *Co-op Chaos (Debug)* profile) to inspect live SemVer diagnostics, test one-click **Auto-Resolve Missing Deps** and **Fix Conflicts**, and review the computed topological load order.
3. Open **Config Editor** to tune BepInEx `.cfg` settings with typed controls and preview or download the generated INI file.

## Configuration and sign-in

- No sign-in or Nimi PC connection is required to switch games, install or pin local catalog mods, resolve dependencies and conflicts, edit BepInEx `.cfg` files, or import and export `.r2z` profile codes.
- Connecting to Nimi PC is requested only on demand when you invoke the optional **AI Mod Conflict & Load-Order Doctor** (`mod_doctor` text slot). Model selection is managed inside Nimi Center, and cross-app integration permissions are managed under Nimi Home Integrations.

## Data handling

- All game profiles, mod selections, pinned versions, BepInEx `.cfg` edits, and theme preferences are stored locally in your browser's `localStorage` and remain private on your device.
- This app sends no telemetry, usage analytics, or mod profiles to external publisher servers.
- When you run the **AI Mod Doctor**, only your entered prompt, the active game's catalog summary, current profile mods, dependency diagnostics, and relevant `.cfg` keys are sent to your configured Nimi Runtime model.

## Limitations and help

- This local-first web workbench focuses on multi-game profile management, deterministic SemVer dependency and conflict resolution, `.r2z` profile code interchange, and BepInEx `.cfg` editing against bundled game catalogs. Direct local filesystem injection, Steam/Doorstop process launching, and live Thunderstore binary downloads are not performed inside the browser sandbox.
- Review AI-proposed mod lists and `.cfg` patches before applying them to shared multiplayer profiles.
- Adapted under the MIT License from [ebkr/r2modmanPlus](https://github.com/ebkr/r2modmanPlus) by Cade Ayres and contributors. Report Nimi adaptation issues at [nimiplatform/r2modmanPlus](https://github.com/nimiplatform/r2modmanPlus/issues).
