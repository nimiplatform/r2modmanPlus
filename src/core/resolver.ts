import type {
  CatalogMod,
  InstalledModEntry,
  LoadOrderItem,
  LoadTier,
  ModProfile,
  ProfileDiagnostic,
  ResolutionResult,
} from './types';

export interface SemVer {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
}

const TIER_PRIORITY: Readonly<Record<LoadTier, number>> = {
  framework: 0,
  patcher: 1,
  library: 2,
  gameplay: 3,
  visuals: 4,
};

export function parseSemVer(raw: string): SemVer | null {
  const cleaned = raw.trim().replace(/^v/iu, '');
  const match = /^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[-+].*)?$/u.exec(cleaned);
  if (!match) return null;
  const major = Number.parseInt(match[1] ?? '0', 10);
  const minor = Number.parseInt(match[2] ?? '0', 10);
  const patch = Number.parseInt(match[3] ?? '0', 10);
  if (!Number.isFinite(major) || !Number.isFinite(minor) || !Number.isFinite(patch)) {
    return null;
  }
  return { major, minor, patch };
}

export function compareSemVer(a: string, b: string): number {
  const pa = parseSemVer(a);
  const pb = parseSemVer(b);
  if (!pa && !pb) return a.localeCompare(b);
  if (!pa) return -1;
  if (!pb) return 1;
  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  return pa.patch - pb.patch;
}

function satisfiesSingleComparator(version: SemVer, token: string): boolean {
  const trimmed = token.trim();
  if (!trimmed || trimmed === '*' || trimmed.toLowerCase() === 'x') {
    return true;
  }

  const cmp = (lhs: SemVer, rhs: SemVer): number => {
    if (lhs.major !== rhs.major) return lhs.major - rhs.major;
    if (lhs.minor !== rhs.minor) return lhs.minor - rhs.minor;
    return lhs.patch - rhs.patch;
  };

  if (trimmed.startsWith('^')) {
    const base = parseSemVer(trimmed.slice(1));
    if (!base) return false;
    if (cmp(version, base) < 0) return false;
    if (base.major > 0) {
      return version.major === base.major;
    }
    if (base.minor > 0) {
      return version.major === 0 && version.minor === base.minor;
    }
    return version.major === 0 && version.minor === 0 && version.patch === base.patch;
  }

  if (trimmed.startsWith('~')) {
    const base = parseSemVer(trimmed.slice(1));
    if (!base) return false;
    if (cmp(version, base) < 0) return false;
    return version.major === base.major && version.minor === base.minor;
  }

  if (trimmed.startsWith('>=')) {
    const base = parseSemVer(trimmed.slice(2));
    return base ? cmp(version, base) >= 0 : false;
  }
  if (trimmed.startsWith('<=')) {
    const base = parseSemVer(trimmed.slice(2));
    return base ? cmp(version, base) <= 0 : false;
  }
  if (trimmed.startsWith('>')) {
    const base = parseSemVer(trimmed.slice(1));
    return base ? cmp(version, base) > 0 : false;
  }
  if (trimmed.startsWith('<')) {
    const base = parseSemVer(trimmed.slice(1));
    return base ? cmp(version, base) < 0 : false;
  }
  if (trimmed.startsWith('=')) {
    const base = parseSemVer(trimmed.slice(1));
    return base ? cmp(version, base) === 0 : false;
  }

  const exact = parseSemVer(trimmed);
  return exact ? cmp(version, exact) === 0 : false;
}

/**
 * Evaluates SemVer constraint expressions including `^`, `~`, `>=`, `<=`, `>`, `<`,
 * exact versions, space-separated AND clauses, and `||` OR clauses.
 */
export function satisfiesSemVer(versionStr: string, rangeStr: string): boolean {
  const version = parseSemVer(versionStr);
  if (!version) return false;
  const trimmed = rangeStr.trim();
  if (!trimmed || trimmed === '*') return true;

  const orClauses = trimmed.split('||').map((part) => part.trim()).filter(Boolean);
  if (orClauses.length === 0) return true;

  return orClauses.some((clause) => {
    const andTokens = clause.split(/\s+/u).filter(Boolean);
    return andTokens.every((token) => satisfiesSingleComparator(version, token));
  });
}

/**
 * Finds the highest catalog version satisfying a SemVer range, falling back to latest.
 */
export function pickBestCompatibleVersion(
  mod: CatalogMod,
  ranges: readonly string[],
): string {
  const sorted = [...mod.versions].sort((a, b) => compareSemVer(b, a));
  for (const ver of sorted) {
    if (ranges.every((range) => satisfiesSemVer(ver, range))) {
      return ver;
    }
  }
  return mod.latestVersion;
}

/**
 * Deterministic SemVer dependency, conflict, cycle, and topological load-order resolver.
 */
export function resolveProfileDependencies(
  installedMods: readonly InstalledModEntry[],
  catalogById: ReadonlyMap<string, CatalogMod>,
): ResolutionResult {
  const diagnostics: ProfileDiagnostic[] = [];
  const installedMap = new Map<string, InstalledModEntry>();
  for (const entry of installedMods) {
    installedMap.set(entry.modId, entry);
  }

  const enabledEntries = installedMods.filter((entry) => entry.enabled);
  const enabledMap = new Map<string, InstalledModEntry>();
  for (const entry of enabledEntries) {
    enabledMap.set(entry.modId, entry);
  }

  const issueModIds = new Set<string>();
  const adjacency = new Map<string, Set<string>>(); // dep -> set of dependents
  const inDegree = new Map<string, number>();
  const enabledDepsByMod = new Map<string, string[]>();

  for (const entry of enabledEntries) {
    adjacency.set(entry.modId, new Set());
    inDegree.set(entry.modId, 0);
    enabledDepsByMod.set(entry.modId, []);
  }

  // 1. Validate dependencies & build directed graph (dependency -> dependent)
  for (const entry of enabledEntries) {
    const meta = catalogById.get(entry.modId);
    if (!meta) continue;

    for (const dep of meta.dependencies) {
      const targetInstalled = installedMap.get(dep.modId);
      if (!targetInstalled) {
        issueModIds.add(entry.modId);
        diagnostics.push({
          id: `missing:${entry.modId}:${dep.modId}`,
          kind: 'missing-dependency',
          severity: 'error',
          modId: entry.modId,
          relatedModId: dep.modId,
          requiredRange: dep.range,
          message: `${meta.name} requires ${dep.modId} (${dep.range}), which is not installed.`,
        });
        continue;
      }

      if (!targetInstalled.enabled) {
        issueModIds.add(entry.modId);
        issueModIds.add(dep.modId);
        diagnostics.push({
          id: `disabled:${entry.modId}:${dep.modId}`,
          kind: 'disabled-dependency',
          severity: 'error',
          modId: entry.modId,
          relatedModId: dep.modId,
          requiredRange: dep.range,
          installedVersion: targetInstalled.version,
          message: `${meta.name} requires ${dep.modId} (${dep.range}), which is installed but currently disabled.`,
        });
        continue;
      }

      if (!satisfiesSemVer(targetInstalled.version, dep.range)) {
        issueModIds.add(entry.modId);
        issueModIds.add(dep.modId);
        diagnostics.push({
          id: `version:${entry.modId}:${dep.modId}`,
          kind: 'version-mismatch',
          severity: 'warning',
          modId: entry.modId,
          relatedModId: dep.modId,
          requiredRange: dep.range,
          installedVersion: targetInstalled.version,
          message: `${meta.name} expects ${dep.modId} ${dep.range}, but v${targetInstalled.version} is pinned.`,
        });
      }

      // Add edge dep.modId -> entry.modId
      const dependents = adjacency.get(dep.modId);
      if (dependents && !dependents.has(entry.modId)) {
        dependents.add(entry.modId);
        inDegree.set(entry.modId, (inDegree.get(entry.modId) ?? 0) + 1);
        enabledDepsByMod.get(entry.modId)?.push(dep.modId);
      }
    }
  }

  // 2. Detect bidirectional mod conflicts among simultaneously enabled mods
  const seenConflictPairs = new Set<string>();
  for (const entry of enabledEntries) {
    const meta = catalogById.get(entry.modId);
    if (!meta) continue;
    for (const conflictId of meta.conflictsWith) {
      if (!enabledMap.has(conflictId)) continue;
      const pairKey = [entry.modId, conflictId].sort().join('::');
      if (seenConflictPairs.has(pairKey)) continue;
      seenConflictPairs.add(pairKey);

      const otherMeta = catalogById.get(conflictId);
      issueModIds.add(entry.modId);
      issueModIds.add(conflictId);
      diagnostics.push({
        id: `conflict:${pairKey}`,
        kind: 'conflict',
        severity: 'error',
        modId: entry.modId,
        relatedModId: conflictId,
        message: `${meta.name} conflicts with ${otherMeta?.name ?? conflictId} — disable one to prevent runtime patch collisions.`,
      });
    }
  }

  // 3. Deterministic Kahn topological sort with tier + name tie-breaking
  const sortKey = (modId: string): [number, string] => {
    const meta = catalogById.get(modId);
    const tierRank = meta ? TIER_PRIORITY[meta.tier] : 3;
    return [tierRank, modId.toLowerCase()];
  };

  const compareIds = (a: string, b: string): number => {
    const [ta, na] = sortKey(a);
    const [tb, nb] = sortKey(b);
    if (ta !== tb) return ta - tb;
    return na.localeCompare(nb);
  };

  const queue: string[] = [];
  for (const [modId, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(modId);
  }
  queue.sort(compareIds);

  const orderedIds: string[] = [];
  const mutableInDegree = new Map(inDegree);

  while (queue.length > 0) {
    const current = queue.shift()!;
    orderedIds.push(current);

    const dependents = [...(adjacency.get(current) ?? [])].sort(compareIds);
    for (const next of dependents) {
      const nextDeg = (mutableInDegree.get(next) ?? 1) - 1;
      mutableInDegree.set(next, nextDeg);
      if (nextDeg === 0) {
        queue.push(next);
        queue.sort(compareIds);
      }
    }
  }

  // 4. Detect circular dependencies if any nodes remained unresolved
  const remaining = enabledEntries
    .map((e) => e.modId)
    .filter((id) => !orderedIds.includes(id))
    .sort(compareIds);

  if (remaining.length > 0) {
    const remainingSet = new Set(remaining);
    const visited = new Set<string>();
    const reportedCycles = new Set<string>();

    const traceCycle = (start: string): string[] | null => {
      const stack: string[] = [];
      const onStack = new Map<string, number>();

      const dfs = (node: string): string[] | null => {
        onStack.set(node, stack.length);
        stack.push(node);
        visited.add(node);

        const deps = (enabledDepsByMod.get(node) ?? []).filter((d) => remainingSet.has(d));
        for (const dep of deps) {
          if (onStack.has(dep)) {
            const idx = onStack.get(dep)!;
            return [...stack.slice(idx), dep];
          }
          if (!visited.has(dep)) {
            const found = dfs(dep);
            if (found) return found;
          }
        }

        stack.pop();
        onStack.delete(node);
        return null;
      };

      return dfs(start);
    };

    for (const modId of remaining) {
      if (visited.has(modId)) continue;
      const cycle = traceCycle(modId);
      if (cycle && cycle.length >= 2) {
        const canonical = [...new Set(cycle)].sort().join('|');
        if (!reportedCycles.has(canonical)) {
          reportedCycles.add(canonical);
          for (const id of cycle) issueModIds.add(id);
          diagnostics.push({
            id: `cycle:${canonical}`,
            kind: 'circular-dependency',
            severity: 'error',
            modId: cycle[0]!,
            relatedModId: cycle[1],
            cyclePath: cycle,
            message: `Circular dependency detected: ${cycle.join(' -> ')}.`,
          });
        }
      }
    }

    // Append cyclic nodes deterministically at the tail so load order stays total
    for (const id of remaining) {
      orderedIds.push(id);
    }
  }

  const loadOrder: LoadOrderItem[] = orderedIds.map((modId, index) => {
    const entry = enabledMap.get(modId)!;
    const meta = catalogById.get(modId);
    return {
      order: index + 1,
      modId,
      name: meta?.name ?? modId,
      author: meta?.author ?? 'Custom',
      version: entry.version,
      tier: meta?.tier ?? 'gameplay',
      dependencyIds: [...(enabledDepsByMod.get(modId) ?? [])].sort(),
      hasIssue: issueModIds.has(modId),
    };
  });

  const missingCount = diagnostics.filter(
    (d) => d.kind === 'missing-dependency' || d.kind === 'disabled-dependency',
  ).length;
  const versionMismatchCount = diagnostics.filter((d) => d.kind === 'version-mismatch').length;
  const conflictCount = diagnostics.filter((d) => d.kind === 'conflict').length;
  const cycleCount = diagnostics.filter((d) => d.kind === 'circular-dependency').length;

  return {
    diagnostics,
    loadOrder,
    missingCount,
    versionMismatchCount,
    conflictCount,
    cycleCount,
    healthy: diagnostics.length === 0,
  };
}

export interface AutoResolveSummary {
  readonly profile: ModProfile;
  readonly installedIds: readonly string[];
  readonly enabledIds: readonly string[];
  readonly upgradedIds: readonly string[];
  readonly disabledIds: readonly string[];
  readonly actions: readonly string[];
}

/**
 * 1-click Auto-Resolve Missing Dependencies:
 * Recursively installs missing transitive dependencies, enables disabled prerequisites,
 * and upgrades pinned versions that violate active SemVer constraints.
 */
export function autoResolveMissingDeps(
  profile: ModProfile,
  catalogById: ReadonlyMap<string, CatalogMod>,
  nowIso: string = new Date().toISOString(),
): AutoResolveSummary {
  const byId = new Map<string, InstalledModEntry>();
  for (const mod of profile.mods) {
    byId.set(mod.modId, mod);
  }

  const installedIds: string[] = [];
  const enabledIds: string[] = [];
  const upgradedIds: string[] = [];
  const actions: string[] = [];

  // Collect all required ranges per dependency across transitive enabled graph
  const rangesByDep = new Map<string, Set<string>>();
  const visitQueue: string[] = profile.mods.filter((m) => m.enabled).map((m) => m.modId);
  const visited = new Set<string>();

  while (visitQueue.length > 0) {
    const currentId = visitQueue.shift()!;
    if (visited.has(currentId)) continue;
    visited.add(currentId);

    const meta = catalogById.get(currentId);
    if (!meta) continue;

    for (const dep of meta.dependencies) {
      let rangeSet = rangesByDep.get(dep.modId);
      if (!rangeSet) {
        rangeSet = new Set();
        rangesByDep.set(dep.modId, rangeSet);
      }
      rangeSet.add(dep.range);

      const depMeta = catalogById.get(dep.modId);
      const existing = byId.get(dep.modId);

      if (!existing && depMeta) {
        const version = pickBestCompatibleVersion(depMeta, [...rangeSet]);
        byId.set(dep.modId, {
          modId: dep.modId,
          version,
          enabled: true,
          pinned: false,
          installedAt: nowIso,
        });
        installedIds.push(dep.modId);
        actions.push(`Installed ${depMeta.name} v${version}`);
        visitQueue.push(dep.modId);
      } else if (existing && !existing.enabled) {
        byId.set(dep.modId, { ...existing, enabled: true });
        enabledIds.push(dep.modId);
        actions.push(`Enabled ${depMeta?.name ?? dep.modId}`);
        visitQueue.push(dep.modId);
      } else if (existing) {
        visitQueue.push(dep.modId);
      }
    }
  }

  // Upgrade any enabled dependency whose pinned version fails SemVer constraints
  for (const [depId, rangeSet] of rangesByDep.entries()) {
    const existing = byId.get(depId);
    const depMeta = catalogById.get(depId);
    if (!existing || !depMeta) continue;
    const ranges = [...rangeSet];
    const ok = ranges.every((range) => satisfiesSemVer(existing.version, range));
    if (!ok) {
      const targetVersion = pickBestCompatibleVersion(depMeta, ranges);
      if (targetVersion !== existing.version) {
        byId.set(depId, { ...existing, version: targetVersion, pinned: false });
        upgradedIds.push(depId);
        actions.push(`Updated ${depMeta.name} v${existing.version} -> v${targetVersion}`);
      }
    }
  }

  const nextMods = [...byId.values()];
  return {
    profile: {
      ...profile,
      mods: nextMods,
      updatedAt: nowIso,
    },
    installedIds,
    enabledIds,
    upgradedIds,
    disabledIds: [],
    actions,
  };
}

/**
 * 1-click Fix Conflicts:
 * Deterministically resolves every active conflict pair by disabling the lower-priority
 * mod (protecting mods that other enabled mods depend on, then preferring higher downloads).
 */
export function autoResolveConflicts(
  profile: ModProfile,
  catalogById: ReadonlyMap<string, CatalogMod>,
  nowIso: string = new Date().toISOString(),
): AutoResolveSummary {
  const byId = new Map<string, InstalledModEntry>();
  for (const mod of profile.mods) {
    byId.set(mod.modId, mod);
  }

  const disabledIds: string[] = [];
  const actions: string[] = [];

  // Count how many enabled mods depend on each mod
  const dependentCount = new Map<string, number>();
  for (const mod of profile.mods) {
    if (!mod.enabled) continue;
    const meta = catalogById.get(mod.modId);
    if (!meta) continue;
    for (const dep of meta.dependencies) {
      dependentCount.set(dep.modId, (dependentCount.get(dep.modId) ?? 0) + 1);
    }
  }

  const resolution = resolveProfileDependencies(profile.mods, catalogById);
  const conflictDiags = resolution.diagnostics.filter((d) => d.kind === 'conflict');

  for (const diag of conflictDiags) {
    const aId = diag.modId;
    const bId = diag.relatedModId;
    if (!bId) continue;

    const aEntry = byId.get(aId);
    const bEntry = byId.get(bId);
    if (!aEntry?.enabled || !bEntry?.enabled) continue;

    const aDeps = dependentCount.get(aId) ?? 0;
    const bDeps = dependentCount.get(bId) ?? 0;
    const aMeta = catalogById.get(aId);
    const bMeta = catalogById.get(bId);

    // Pick which one to keep vs disable
    let disableId = bId;
    if (aDeps !== bDeps) {
      disableId = aDeps < bDeps ? aId : bId;
    } else {
      const aDownloads = aMeta?.downloads ?? 0;
      const bDownloads = bMeta?.downloads ?? 0;
      if (aDownloads !== bDownloads) {
        disableId = aDownloads < bDownloads ? aId : bId;
      } else {
        disableId = aId.localeCompare(bId) > 0 ? aId : bId;
      }
    }

    const keepId = disableId === aId ? bId : aId;
    const target = byId.get(disableId)!;
    byId.set(disableId, { ...target, enabled: false });
    disabledIds.push(disableId);
    actions.push(
      `Disabled ${catalogById.get(disableId)?.name ?? disableId} (kept ${catalogById.get(keepId)?.name ?? keepId})`,
    );
  }

  return {
    profile: {
      ...profile,
      mods: [...byId.values()],
      updatedAt: nowIso,
    },
    installedIds: [],
    enabledIds: [],
    upgradedIds: [],
    disabledIds,
    actions,
  };
}
