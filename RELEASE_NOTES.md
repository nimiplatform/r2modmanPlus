# Release Notes — r2modmanPlus 3.2.22

- Delivered upstream `ebkr/r2modmanPlus` v3.2.22 (Electron + Quasar/Vue 3, MIT) as a Nimi Native Desktop (`native`) mod manager with isolated on-disk profiles, Thunderstore package extraction and BepInEx/MelonLoader/Doorstop installer rules, `.cfg` config editing, and authentic `.r2z` ZIP profile export/re-import.
- Adopted Nimi App Shell 0.28.0, Kit 0.27.0, SDK 0.27.1, and App Tools 0.18.1 with canonical session snapshot lifecycle (`snapshot.revoked` / `snapshot.view`) and an optional on-demand AI Mod Compatibility & Load-Order Doctor (`mod_doctor`) that never modifies local mod files automatically.
- Added end-to-end isolated OS-disk regression coverage verifying Thunderstore ZIP extraction, `BepInEx/config/*.cfg` editing and persistence, `.r2z` export, and byte-exact re-import into a clean profile directory.
