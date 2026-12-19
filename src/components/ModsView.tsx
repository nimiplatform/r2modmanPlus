import { useMemo, useState, type FC } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Package,
  Pin,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { satisfiesSemVer } from '@/core/resolver';
import type {
  CatalogMod,
  InstalledModEntry,
  ModCategory,
  ModProfile,
  ResolutionResult,
} from '@/core/types';

interface ModsViewProps {
  readonly profile: ModProfile;
  readonly catalog: readonly CatalogMod[];
  readonly resolution: ResolutionResult;
  readonly onToggleMod: (modId: string) => void;
  readonly onInstallMod: (modId: string, version?: string) => void;
  readonly onUninstallMod: (modId: string) => void;
  readonly onPinVersion: (modId: string, version: string) => void;
  readonly onJumpToProfiles: () => void;
}

type ModListMode = 'installed' | 'online';
type StatusFilter = 'all' | 'enabled' | 'disabled' | 'issues';

const ALL_CATEGORIES: readonly ('All' | ModCategory)[] = [
  'All',
  'Framework',
  'Library',
  'Content',
  'QoL',
  'Multiplayer',
  'Visuals',
  'Audio',
  'Balance',
  'Utilities',
];

function formatDownloads(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${Math.round(num / 1_000)}K`;
  return String(num);
}

export const ModsView: FC<ModsViewProps> = ({
  profile,
  catalog,
  resolution,
  onToggleMod,
  onInstallMod,
  onUninstallMod,
  onPinVersion,
  onJumpToProfiles,
}) => {
  const [mode, setMode] = useState<ModListMode>('installed');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | ModCategory>('All');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedTag, setSelectedTag] = useState<string>('');

  const installedMap = useMemo(() => {
    const map = new Map<string, InstalledModEntry>();
    for (const entry of profile.mods) {
      map.set(entry.modId, entry);
    }
    return map;
  }, [profile.mods]);

  const catalogById = useMemo(() => {
    const map = new Map<string, CatalogMod>();
    for (const mod of catalog) map.set(mod.id, mod);
    return map;
  }, [catalog]);

  const issueModIds = useMemo(() => {
    const set = new Set<string>();
    for (const d of resolution.diagnostics) {
      set.add(d.modId);
      if (d.relatedModId) set.add(d.relatedModId);
    }
    return set;
  }, [resolution.diagnostics]);

  const availableTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const mod of catalog) {
      for (const tag of mod.tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 8)
      .map(([tag]) => tag);
  }, [catalog]);

  const filteredItems = useMemo(() => {
    const needle = search.trim().toLowerCase();

    const baseList: Array<{ catalogMod: CatalogMod; installed?: InstalledModEntry }> =
      mode === 'installed'
        ? profile.mods.map((entry) => {
            const meta = catalogById.get(entry.modId);
            return {
              catalogMod: meta ?? {
                id: entry.modId,
                gameId: profile.gameId,
                name: entry.modId,
                author: 'Custom',
                summary: 'Imported custom package outside the bundled local catalog.',
                category: 'Utilities',
                tier: 'gameplay',
                tags: ['custom'],
                latestVersion: entry.version,
                versions: [entry.version],
                downloads: 0,
                sizeKb: 0,
                updatedAt: entry.installedAt.slice(0, 10),
                dependencies: [],
                conflictsWith: [],
              },
              installed: entry,
            };
          })
        : catalog.map((mod) => ({
            catalogMod: mod,
            installed: installedMap.get(mod.id),
          }));

    return baseList.filter(({ catalogMod, installed }) => {
      if (category !== 'All' && catalogMod.category !== category) return false;
      if (selectedTag && !catalogMod.tags.includes(selectedTag)) return false;

      if (mode === 'installed') {
        if (statusFilter === 'enabled' && !installed?.enabled) return false;
        if (statusFilter === 'disabled' && installed?.enabled) return false;
        if (statusFilter === 'issues' && !issueModIds.has(catalogMod.id)) return false;
      }

      if (!needle) return true;
      const hay =
        `${catalogMod.id} ${catalogMod.name} ${catalogMod.author} ${catalogMod.summary} ${catalogMod.category} ${catalogMod.tags.join(' ')}`.toLowerCase();
      return hay.includes(needle);
    });
  }, [
    mode,
    profile.mods,
    profile.gameId,
    catalog,
    catalogById,
    installedMap,
    category,
    selectedTag,
    statusFilter,
    issueModIds,
    search,
  ]);

  const enabledCount = profile.mods.filter((m) => m.enabled).length;

  return (
    <div className="flex h-full flex-col gap-4 overflow-hidden">
      {/* Health Callout Banner if active profile has conflicts or missing deps */}
      {!resolution.healthy && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm"
          style={{
            borderColor: 'rgba(245, 158, 11, 0.45)',
            backgroundColor: 'rgba(245, 158, 11, 0.1)',
          }}
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              <strong>{resolution.diagnostics.length}</strong> dependency / conflict{' '}
              {resolution.diagnostics.length === 1 ? 'issue' : 'issues'} detected in{' '}
              <span className="font-medium">{profile.name}</span>
              {resolution.conflictCount > 0 ? ` (${resolution.conflictCount} conflict)` : ''}
              {resolution.missingCount > 0 ? ` (${resolution.missingCount} missing dep)` : ''}.
            </span>
          </div>
          <button
            type="button"
            onClick={onJumpToProfiles}
            className="rounded-lg bg-amber-500/20 px-3 py-1 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/30"
          >
            Inspect &amp; Auto-Resolve →
          </button>
        </div>
      )}

      {/* Mode Switch + Search & Filter Toolbar */}
      <div className="r2-card flex flex-col gap-3 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex rounded-lg p-1"
            style={{ backgroundColor: 'var(--r2-bg-deep)', border: '1px solid var(--r2-border)' }}
          >
            <button
              type="button"
              onClick={() => setMode('installed')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                mode === 'installed'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'text-[var(--r2-text-muted)] hover:text-[var(--r2-text)]'
              }`}
            >
              Installed ({enabledCount}/{profile.mods.length})
            </button>
            <button
              type="button"
              onClick={() => setMode('online')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                mode === 'online'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'text-[var(--r2-text-muted)] hover:text-[var(--r2-text)]'
              }`}
            >
              Local Catalog ({catalog.length})
            </button>
          </div>

          <div className="relative min-w-[220px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--r2-text-soft)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search mods, authors, tags, or packages..."
              aria-label="Search mods"
              className="r2-input w-full py-1.5 pl-9 pr-3 text-sm"
            />
          </div>

          {mode === 'installed' && (
            <div className="flex items-center gap-1.5">
              {(['all', 'enabled', 'disabled', 'issues'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium capitalize transition ${
                    statusFilter === status
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                      : 'border-[var(--r2-border)] text-[var(--r2-text-muted)] hover:border-[var(--r2-border-strong)]'
                  }`}
                >
                  {status === 'issues' && resolution.diagnostics.length > 0
                    ? `Issues (${resolution.diagnostics.length})`
                    : status}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Category & Tag Strip */}
        <div className="flex flex-wrap items-center gap-1.5">
          {ALL_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition ${
                category === cat
                  ? 'bg-teal-500/20 text-teal-300 ring-1 ring-teal-500/50'
                  : 'bg-[var(--r2-surface-subtle)] text-[var(--r2-text-muted)] hover:text-[var(--r2-text)]'
              }`}
            >
              {cat}
            </button>
          ))}
          <span className="mx-1 text-xs text-[var(--r2-text-soft)]">|</span>
          {availableTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setSelectedTag((prev) => (prev === tag ? '' : tag))}
              className={`r2-mono rounded px-2 py-0.5 text-[11px] transition ${
                selectedTag === tag
                  ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/50'
                  : 'bg-[var(--r2-bg-deep)] text-[var(--r2-text-soft)] hover:text-[var(--r2-text-muted)]'
              }`}
            >
              #{tag}
            </button>
          ))}
        </div>
      </div>

      {/* Mod Cards List */}
      <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
        {filteredItems.length === 0 ? (
          <div className="r2-card flex flex-col items-center justify-center gap-2 py-12 text-center">
            <Package className="h-8 w-8 text-[var(--r2-text-soft)]" />
            <p className="text-sm font-medium">No mods match your active filters.</p>
            <p className="text-xs text-[var(--r2-text-muted)]">
              Try clearing your search query or switch to the Local Catalog to install packages.
            </p>
          </div>
        ) : (
          filteredItems.map(({ catalogMod, installed }) => {
            const modIssues = resolution.diagnostics.filter(
              (d) => d.modId === catalogMod.id || d.relatedModId === catalogMod.id,
            );
            const hasConflict = modIssues.some((d) => d.kind === 'conflict');
            const hasMissing = modIssues.some(
              (d) =>
                d.modId === catalogMod.id &&
                (d.kind === 'missing-dependency' || d.kind === 'disabled-dependency'),
            );
            const activeVersion = installed?.version ?? catalogMod.latestVersion;
            const isOutdated =
              installed !== undefined && installed.version !== catalogMod.latestVersion;

            return (
              <article
                key={catalogMod.id}
                className="r2-card flex flex-col gap-3 p-3.5 transition hover:border-[var(--r2-border-strong)]"
                style={{
                  opacity: installed && !installed.enabled ? 0.72 : 1,
                  borderColor: hasConflict
                    ? 'rgba(244, 63, 94, 0.5)'
                    : hasMissing
                      ? 'rgba(245, 158, 11, 0.45)'
                      : undefined,
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold tracking-tight text-[var(--r2-text)]">
                        {catalogMod.name}
                      </h3>
                      <span className="r2-mono text-xs text-[var(--r2-text-soft)]">
                        by {catalogMod.author}
                      </span>
                      <span className="rounded bg-[var(--r2-surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-teal-300">
                        {catalogMod.category}
                      </span>
                      <span className="r2-mono rounded bg-[var(--r2-bg-deep)] px-2 py-0.5 text-[11px] text-[var(--r2-text-muted)]">
                        v{activeVersion}
                      </span>
                      {installed?.pinned && (
                        <span className="inline-flex items-center gap-1 rounded bg-sky-500/15 px-1.5 py-0.5 text-[11px] font-medium text-sky-300">
                          <Pin className="h-3 w-3" /> Pinned
                        </span>
                      )}
                      {isOutdated && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-300">
                          Latest v{catalogMod.latestVersion}
                        </span>
                      )}
                      {hasConflict && (
                        <span className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-300">
                          <ShieldAlert className="h-3 w-3" /> Conflict
                        </span>
                      )}
                    </div>

                    <p className="text-xs leading-relaxed text-[var(--r2-text-muted)]">
                      {catalogMod.summary}
                    </p>

                    {/* Dependency & Conflict Metadata Chips */}
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                      <span className="inline-flex items-center gap-1 text-[var(--r2-text-soft)]">
                        <Download className="h-3 w-3" /> {formatDownloads(catalogMod.downloads)}
                      </span>
                      {catalogMod.sizeKb > 0 && (
                        <span className="r2-mono text-[var(--r2-text-soft)]">
                          {catalogMod.sizeKb >= 1024
                            ? `${(catalogMod.sizeKb / 1024).toFixed(1)} MB`
                            : `${catalogMod.sizeKb} KB`}
                        </span>
                      )}
                      {catalogMod.dependencies.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="text-[var(--r2-text-soft)]">Deps:</span>
                          {catalogMod.dependencies.map((dep) => {
                            const depInst = installedMap.get(dep.modId);
                            const depOk =
                              Boolean(depInst?.enabled) &&
                              satisfiesSemVer(depInst!.version, dep.range);
                            return (
                              <span
                                key={dep.modId}
                                className={`r2-mono rounded px-1.5 py-0.5 text-[10px] ${
                                  depOk
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-amber-500/15 text-amber-300'
                                }`}
                              >
                                {dep.modId.split('-')[1] ?? dep.modId}@{dep.range}
                              </span>
                            );
                          })}
                        </div>
                      )}
                      {catalogMod.conflictsWith.length > 0 && (
                        <span className="r2-mono rounded bg-rose-500/10 px-1.5 py-0.5 text-[10px] text-rose-300">
                          Conflicts: {catalogMod.conflictsWith.join(', ')}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Controls: Version Pin, Enable/Disable Switch, Install/Uninstall */}
                  <div className="flex items-center gap-2 self-center">
                    {installed ? (
                      <>
                        {catalogMod.versions.length > 1 && (
                          <label className="flex items-center gap-1 text-xs text-[var(--r2-text-soft)]">
                            <span className="sr-only">Pin version for {catalogMod.name}</span>
                            <select
                              aria-label={`Version for ${catalogMod.name}`}
                              value={installed.version}
                              onChange={(e) => onPinVersion(catalogMod.id, e.target.value)}
                              className="r2-input r2-mono px-2 py-1 text-xs"
                            >
                              {catalogMod.versions.map((ver) => (
                                <option key={ver} value={ver}>
                                  v{ver}
                                  {ver === catalogMod.latestVersion ? ' (latest)' : ''}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}

                        <button
                          type="button"
                          role="switch"
                          aria-checked={installed.enabled}
                          aria-label={`Toggle ${catalogMod.name}`}
                          onClick={() => onToggleMod(catalogMod.id)}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                            installed.enabled
                              ? 'bg-emerald-500'
                              : 'bg-[var(--r2-border-strong)]'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                              installed.enabled ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>

                        <button
                          type="button"
                          aria-label={`Uninstall ${catalogMod.name}`}
                          onClick={() => onUninstallMod(catalogMod.id)}
                          className="rounded-lg border border-[var(--r2-border)] p-1.5 text-[var(--r2-text-muted)] transition hover:border-rose-500/60 hover:text-rose-400"
                          title="Uninstall mod from active profile"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onInstallMod(catalogMod.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
                      >
                        <Download className="h-3.5 w-3.5" /> Install v{catalogMod.latestVersion}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Subtle Footer Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--r2-border)] pt-2 text-xs text-[var(--r2-text-soft)]">
        <span className="inline-flex items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
          Showing {filteredItems.length} {mode === 'installed' ? 'installed' : 'catalog'} packages
        </span>
        <span className="r2-mono">Local-first profile storage · SemVer graph live</span>
      </div>
    </div>
  );
};
