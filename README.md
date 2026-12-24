> **Independent Nimi adaptation** of [ebkr/r2modmanPlus](https://github.com/ebkr/r2modmanPlus)
>
> Nimi maintains this unofficial fork. No upstream endorsement is implied. [Report issues with this version to Nimi](https://github.com/nimiplatform/nimi/issues).
>
> Upstream maintainers are welcome to take over the integration. We honor requests to remove it even when the license allows continued use. [Adaptation policy](https://github.com/nimiplatform/nimi/blob/main/OPEN_SOURCE_ADAPTATIONS.md) · [ecosystem@nimi.ai](mailto:ecosystem@nimi.ai)

# r2modmanPlus (Nimi Edition)

Local-first multi-game mod manager and profile workbench adapted for Nimi v2 (`managed-web` + `web`, `access_mode: guest-preview`).

- **Upstream project**: [ebkr/r2modmanPlus](https://github.com/ebkr/r2modmanPlus) (baseline commit `b2b4cbd`, Release `3.2.22`)
- **License**: MIT License (preserved verbatim in `LICENSE`)
- **App ID**: `io.github.nimiplatform.r2modmanplus`
- **Integration Provider**: `io.github.nimiplatform.r2modmanplus.profiles.v1` (`profiles.list`, `profiles.export_code`)
- **Optional AI Slot**: `mod_doctor` (`text.generate`, `required: false`)

## Development

```bash
pnpm install
pnpm exec nimi-app sync
pnpm run dev:web        # Local dev server on http://127.0.0.1:4521
pnpm run typecheck      # tsc --noEmit
pnpm test               # Vitest unit & component suite
pnpm run build          # managed-web carrier -> dist/renderer
pnpm run build:web      # web carrier -> dist-web
pnpm exec nimi-app check --json
pnpm exec nimi-app pack --target desktop-universal --json
```
