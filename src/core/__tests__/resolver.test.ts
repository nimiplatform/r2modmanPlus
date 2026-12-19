import { describe, expect, it } from 'vitest';
import { buildCatalogMap, createInitialWorkspaceState } from '@/core/catalog';
import {
  autoResolveConflicts,
  autoResolveMissingDeps,
  compareSemVer,
  parseSemVer,
  resolveProfileDependencies,
  satisfiesSemVer,
} from '@/core/resolver';
import type { CatalogMod, InstalledModEntry } from '@/core/types';

describe('SemVer utilities', () => {
  it('parses and compares semantic versions accurately', () => {
    expect(parseSemVer('5.4.2117')).toEqual({ major: 5, minor: 4, patch: 2117 });
    expect(parseSemVer('v1.2.0')).toEqual({ major: 1, minor: 2, patch: 0 });
    expect(parseSemVer('not-a-version')).toBeNull();
    expect(compareSemVer('5.4.2117', '5.4.2108')).toBeGreaterThan(0);
    expect(compareSemVer('1.0.3', '1.0.3')).toBe(0);
    expect(compareSemVer('0.6.8', '0.6.14')).toBeLessThan(0);
  });

  it('evaluates caret, tilde, comparator, and OR ranges', () => {
    expect(satisfiesSemVer('5.4.2117', '^5.4.2100')).toBe(true);
    expect(satisfiesSemVer('5.4.1905', '^5.4.2100')).toBe(false);
    expect(satisfiesSemVer('6.0.0', '^5.4.2100')).toBe(false);
    expect(satisfiesSemVer('0.16.1', '^0.16.0')).toBe(true);
    expect(satisfiesSemVer('0.17.0', '^0.16.0')).toBe(false);
    expect(satisfiesSemVer('1.2.9', '~1.2.3')).toBe(true);
    expect(satisfiesSemVer('1.3.0', '~1.2.3')).toBe(false);
    expect(satisfiesSemVer('2.0.0', '>=1.5.0 <3.0.0')).toBe(true);
    expect(satisfiesSemVer('1.1.0', '^1.2.0 || ^1.0.0')).toBe(true);
  });
});

describe('Topological SemVer dependency & conflict resolver', () => {
  it('computes a deterministic topological load order for a healthy RoR2 profile', () => {
    const state = createInitialWorkspaceState();
    const profile = state.profiles.find((p) => p.id === 'prof-ror2-default')!;
    const catalog = buildCatalogMap('risk-of-rain-2');

    const result = resolveProfileDependencies(profile.mods, catalog);
    expect(result.healthy).toBe(true);
    expect(result.diagnostics).toHaveLength(0);

    const indexById = new Map(result.loadOrder.map((item, idx) => [item.modId, idx]));
    expect(indexById.get('bbepis-BepInExPack')!).toBeLessThan(
      indexById.get('RiskofThunder-HookGenPatcher')!,
    );
    expect(indexById.get('RiskofThunder-HookGenPatcher')!).toBeLessThan(
      indexById.get('RiskofThunder-R2API_Core')!,
    );
    expect(indexById.get('RiskofThunder-R2API_Core')!).toBeLessThan(
      indexById.get('RiskofThunder-R2API_Items')!,
    );
    expect(indexById.get('RiskofThunder-R2API_Items')!).toBeLessThan(
      indexById.get('TeamMoonstorm-Starstorm2')!,
    );
  });

  it('detects conflicts, missing dependencies, and pinned SemVer mismatches on Chaos Lab', () => {
    const state = createInitialWorkspaceState();
    const chaos = state.profiles.find((p) => p.id === 'prof-ror2-chaos')!;
    const catalog = buildCatalogMap('risk-of-rain-2');

    const result = resolveProfileDependencies(chaos.mods, catalog);
    expect(result.healthy).toBe(false);
    expect(result.conflictCount).toBe(1);
    expect(result.missingCount).toBe(1);
    expect(result.versionMismatchCount).toBeGreaterThanOrEqual(2);

    const resolvedDeps = autoResolveMissingDeps(chaos, catalog);
    expect(resolvedDeps.installedIds).toContain('RiskofThunder-R2API_Items');
    expect(resolvedDeps.upgradedIds).toContain('bbepis-BepInExPack');

    const resolvedConflicts = autoResolveConflicts(resolvedDeps.profile, catalog);
    expect(resolvedConflicts.disabledIds).toContain('XoXFaby-BetterUI');

    const finalCheck = resolveProfileDependencies(resolvedConflicts.profile.mods, catalog);
    expect(finalCheck.healthy).toBe(true);
    expect(finalCheck.conflictCount).toBe(0);
    expect(finalCheck.missingCount).toBe(0);
    expect(finalCheck.versionMismatchCount).toBe(0);
  });

  it('detects circular dependencies without hanging and reports the cycle chain', () => {
    const syntheticCatalog = new Map<string, CatalogMod>([
      [
        'A-Mod',
        {
          id: 'A-Mod',
          gameId: 'risk-of-rain-2',
          name: 'Mod A',
          author: 'Test',
          summary: '',
          category: 'Library',
          tier: 'library',
          tags: [],
          latestVersion: '1.0.0',
          versions: ['1.0.0'],
          downloads: 100,
          sizeKb: 10,
          updatedAt: '2026-01-01',
          dependencies: [{ modId: 'B-Mod', range: '^1.0.0' }],
          conflictsWith: [],
        },
      ],
      [
        'B-Mod',
        {
          id: 'B-Mod',
          gameId: 'risk-of-rain-2',
          name: 'Mod B',
          author: 'Test',
          summary: '',
          category: 'Library',
          tier: 'library',
          tags: [],
          latestVersion: '1.0.0',
          versions: ['1.0.0'],
          downloads: 100,
          sizeKb: 10,
          updatedAt: '2026-01-01',
          dependencies: [{ modId: 'A-Mod', range: '^1.0.0' }],
          conflictsWith: [],
        },
      ],
    ]);

    const installed: InstalledModEntry[] = [
      { modId: 'A-Mod', version: '1.0.0', enabled: true, pinned: false, installedAt: '2026-01-01' },
      { modId: 'B-Mod', version: '1.0.0', enabled: true, pinned: false, installedAt: '2026-01-01' },
    ];

    const result = resolveProfileDependencies(installed, syntheticCatalog);
    expect(result.healthy).toBe(false);
    expect(result.cycleCount).toBe(1);
    const cycleDiag = result.diagnostics.find((d) => d.kind === 'circular-dependency');
    expect(cycleDiag?.cyclePath).toContain('A-Mod');
    expect(cycleDiag?.cyclePath).toContain('B-Mod');
    expect(result.loadOrder).toHaveLength(2);
  });
});
