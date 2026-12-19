import { describe, expect, it } from 'vitest';
import { buildCatalogMap, createInitialWorkspaceState } from '@/core/catalog';
import {
  decodeProfileImport,
  encodeProfileCode,
  exportProfileJson,
  R2Z_CODE_PREFIX,
} from '@/core/profile-code';

describe('.r2z / Thunderstore profile code import & export', () => {
  it('round-trips a full profile with mods, pinned versions, and BepInEx configs via r2z1 code', () => {
    const state = createInitialWorkspaceState();
    const source = state.profiles.find((p) => p.id === 'prof-ror2-chaos')!;
    const catalog = buildCatalogMap();

    const code = encodeProfileCode(source);
    expect(code.startsWith(R2Z_CODE_PREFIX)).toBe(true);

    const decoded = decodeProfileImport(code, {
      fallbackGameId: 'valheim',
      catalogById: catalog,
      createId: () => 'imported-1',
    });
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;

    expect(decoded.result.profile.id).toBe('imported-1');
    expect(decoded.result.profile.gameId).toBe('risk-of-rain-2');
    expect(decoded.result.profile.name).toBe(source.name);
    expect(decoded.result.importedModCount).toBe(source.mods.length);
    expect(decoded.result.importedConfigCount).toBe(Object.keys(source.configs).length);
    expect(decoded.result.unknownModIds).toEqual([]);

    const pinnedEntry = decoded.result.profile.mods.find(
      (m) => m.modId === 'bbepis-BepInExPack',
    );
    expect(pinnedEntry?.version).toBe('5.4.1905');
    expect(pinnedEntry?.pinned).toBe(true);
  });

  it('imports raw JSON .r2z manifests and tracks unknown custom mods gracefully', () => {
    const state = createInitialWorkspaceState();
    const source = state.profiles[0]!;
    const rawJson = exportProfileJson(source);
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    (parsed.mods as unknown[]).push({
      name: 'PrivateAuthor-CustomExperimental',
      version: { major: 0, minor: 2, patch: 1 },
      enabled: true,
    });

    const decoded = decodeProfileImport(JSON.stringify(parsed), {
      fallbackGameId: 'risk-of-rain-2',
      catalogById: buildCatalogMap(),
    });
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.result.unknownModIds).toEqual(['PrivateAuthor-CustomExperimental']);
  });

  it('fails closed with descriptive errors on empty or malformed payloads', () => {
    const catalog = buildCatalogMap();
    expect(
      decodeProfileImport('', { fallbackGameId: 'valheim', catalogById: catalog }).ok,
    ).toBe(false);
    expect(
      decodeProfileImport('r2z1:!!!not-base64!!!', {
        fallbackGameId: 'valheim',
        catalogById: catalog,
      }).ok,
    ).toBe(false);
    expect(
      decodeProfileImport('{"profileName":"Broken"}', {
        fallbackGameId: 'valheim',
        catalogById: catalog,
      }).ok,
    ).toBe(false);
  });
});
