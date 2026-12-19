import { useMemo, useState, type FC } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  CopyPlus,
  Download,
  GitBranch,
  Layers,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import { encodeProfileCode, exportProfileJson } from '@/core/profile-code';
import type { ModProfile, ResolutionResult } from '@/core/types';

interface ProfilesViewProps {
  readonly gameName: string;
  readonly gameProfiles: readonly ModProfile[];
  readonly activeProfile: ModProfile;
  readonly resolution: ResolutionResult;
  readonly onSelectProfile: (profileId: string) => void;
  readonly onCreateProfile: (name: string) => void;
  readonly onCloneProfile: (profileId: string) => void;
  readonly onRenameProfile: (profileId: string, nextName: string) => void;
  readonly onDeleteProfile: (profileId: string) => void;
  readonly onAutoResolveDeps: () => string[];
  readonly onFixConflicts: () => string[];
  readonly onImportProfileCode: (rawInput: string) => { ok: boolean; message: string };
}

const TIER_BADGE: Readonly<Record<string, string>> = {
  framework: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
  patcher: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
  library: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  gameplay: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  visuals: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
};

export const ProfilesView: FC<ProfilesViewProps> = ({
  gameName,
  gameProfiles,
  activeProfile,
  resolution,
  onSelectProfile,
  onCreateProfile,
  onCloneProfile,
  onRenameProfile,
  onDeleteProfile,
  onAutoResolveDeps,
  onFixConflicts,
  onImportProfileCode,
}) => {
  const [newProfileName, setNewProfileName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [importInput, setImportInput] = useState('');
  const [importFeedback, setImportFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [actionLog, setActionLog] = useState<string[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);

  const profileCode = useMemo(() => encodeProfileCode(activeProfile), [activeProfile]);

  const handleCreate = () => {
    const trimmed = newProfileName.trim();
    if (!trimmed) return;
    onCreateProfile(trimmed);
    setNewProfileName('');
  };

  const handleRenameCommit = (profileId: string) => {
    const trimmed = renameDraft.trim();
    if (trimmed) {
      onRenameProfile(profileId, trimmed);
    }
    setRenamingId(null);
    setRenameDraft('');
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard?.writeText(profileCode);
    } catch {
      // Clipboard may be unavailable in restricted sandboxes; still show visual feedback.
    }
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleDownloadJson = () => {
    const json = exportProfileJson(activeProfile);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeProfile.name.replace(/[^a-z0-9-_]+/giu, '_')}.r2z.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunAutoResolve = () => {
    const actions = onAutoResolveDeps();
    setActionLog(actions.length > 0 ? actions : ['All SemVer dependencies are already satisfied.']);
  };

  const handleRunFixConflicts = () => {
    const actions = onFixConflicts();
    setActionLog(actions.length > 0 ? actions : ['No conflicting mod pairs are active.']);
  };

  const handleImportSubmit = () => {
    const result = onImportProfileCode(importInput);
    setImportFeedback(result);
    if (result.ok) {
      setImportInput('');
    }
  };

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto pr-1">
      {/* Profile Selector & CRUD Card */}
      <section className="r2-card flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Mod Profiles · {gameName}</h2>
            <p className="text-xs text-[var(--r2-text-muted)]">
              Isolate modpacks, pinned SemVer versions, and BepInEx configs per profile.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newProfileName}
              onChange={(e) => setNewProfileName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreate();
              }}
              placeholder="New profile name..."
              aria-label="New profile name"
              className="r2-input px-2.5 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={handleCreate}
              disabled={!newProfileName.trim()}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" /> Create
            </button>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {gameProfiles.map((prof) => {
            const isActive = prof.id === activeProfile.id;
            const enabled = prof.mods.filter((m) => m.enabled).length;
            const isRenaming = renamingId === prof.id;

            return (
              <div
                key={prof.id}
                className="flex flex-col justify-between gap-2 rounded-xl border p-3 transition"
                style={{
                  borderColor: isActive ? 'var(--r2-brand)' : 'var(--r2-border)',
                  backgroundColor: isActive ? 'var(--r2-brand-soft)' : 'var(--r2-surface-subtle)',
                }}
              >
                <div className="space-y-1">
                  {isRenaming ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleRenameCommit(prof.id);
                          if (e.key === 'Escape') setRenamingId(null);
                        }}
                        aria-label="Rename profile"
                        className="r2-input flex-1 px-2 py-1 text-xs"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => handleRenameCommit(prof.id)}
                        className="rounded bg-emerald-600 px-2 py-1 text-xs font-semibold text-white"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectProfile(prof.id)}
                      className="flex w-full items-center justify-between text-left"
                    >
                      <span className="truncate text-sm font-semibold">{prof.name}</span>
                      {isActive && (
                        <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                          Active
                        </span>
                      )}
                    </button>
                  )}
                  <p className="line-clamp-2 text-[11px] text-[var(--r2-text-muted)]">
                    {prof.description || 'Custom local mod profile.'}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--r2-border)] pt-2 text-[11px]">
                  <span className="r2-mono text-[var(--r2-text-soft)]">
                    {enabled}/{prof.mods.length} mods · {Object.keys(prof.configs).length} cfgs
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onCloneProfile(prof.id)}
                      title="Clone profile"
                      aria-label={`Clone ${prof.name}`}
                      className="rounded p-1 text-[var(--r2-text-muted)] hover:bg-[var(--r2-surface-hover)] hover:text-[var(--r2-text)]"
                    >
                      <CopyPlus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(prof.id);
                        setRenameDraft(prof.name);
                      }}
                      title="Rename profile"
                      aria-label={`Rename ${prof.name}`}
                      className="rounded p-1 text-[var(--r2-text-muted)] hover:bg-[var(--r2-surface-hover)] hover:text-[var(--r2-text)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={gameProfiles.length <= 1}
                      onClick={() => onDeleteProfile(prof.id)}
                      title="Delete profile"
                      aria-label={`Delete ${prof.name}`}
                      className="rounded p-1 text-[var(--r2-text-muted)] hover:bg-rose-500/15 hover:text-rose-400 disabled:opacity-30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Main Grid: SemVer Diagnostics + Deterministic Topological Load Order */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Diagnostics & 1-Click Auto-Resolvers */}
        <section className="r2-card flex flex-col gap-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-semibold">SemVer Dependency &amp; Conflict Resolver</h3>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleRunAutoResolve}
                disabled={resolution.missingCount === 0 && resolution.versionMismatchCount === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-40"
              >
                <Wrench className="h-3.5 w-3.5" /> Auto-Resolve Missing Deps
              </button>
              <button
                type="button"
                onClick={handleRunFixConflicts}
                disabled={resolution.conflictCount === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600/90 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:opacity-40"
              >
                <ShieldAlert className="h-3.5 w-3.5" /> Fix Conflicts
              </button>
            </div>
          </div>

          {resolution.healthy ? (
            <div className="flex items-center gap-2.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                All <strong>{resolution.loadOrder.length}</strong> active mods satisfy every SemVer
                dependency constraint with zero conflicts or circular chains.
              </span>
            </div>
          ) : (
            <ul className="space-y-2">
              {resolution.diagnostics.map((diag) => (
                <li
                  key={diag.id}
                  className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs ${
                    diag.kind === 'conflict' || diag.kind === 'circular-dependency'
                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                      : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  }`}
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <div className="space-y-0.5">
                    <div className="r2-mono text-[10px] uppercase tracking-wider opacity-80">
                      {diag.kind.replace(/-/gu, ' ')}
                    </div>
                    <div>{diag.message}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {actionLog.length > 0 && (
            <div className="rounded-lg border border-teal-500/35 bg-teal-500/10 p-2.5 text-xs text-teal-200">
              <div className="mb-1 font-semibold">Last Auto-Resolve Summary:</div>
              <ul className="list-disc space-y-0.5 pl-4">
                {actionLog.map((line, i) => (
                  <li key={`${line}-${i}`}>{line}</li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Deterministic Topological Load Order */}
        <section className="r2-card flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-teal-400" />
              <h3 className="text-sm font-semibold">Topological Load Order</h3>
            </div>
            <span className="r2-mono text-xs text-[var(--r2-text-soft)]">
              {resolution.loadOrder.length} active plugins
            </span>
          </div>

          {resolution.loadOrder.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--r2-text-muted)]">
              No mods enabled in this profile yet.
            </p>
          ) : (
            <ol className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {resolution.loadOrder.map((item) => (
                <li
                  key={item.modId}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--r2-border)] bg-[var(--r2-surface-subtle)] px-2.5 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="r2-mono w-6 text-[11px] font-bold text-emerald-400">
                      #{String(item.order).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-medium text-[var(--r2-text)]">
                        {item.name}{' '}
                        <span className="r2-mono text-[11px] text-[var(--r2-text-soft)]">
                          v{item.version}
                        </span>
                      </div>
                      {item.dependencyIds.length > 0 && (
                        <div className="truncate text-[10px] text-[var(--r2-text-soft)]">
                          after {item.dependencyIds.map((d) => d.split('-')[1] ?? d).join(', ')}
                        </div>
                      )}
                    </div>
                  </div>
                  <span
                    className={`r2-mono shrink-0 rounded border px-1.5 py-0.5 text-[10px] uppercase ${
                      TIER_BADGE[item.tier] ?? TIER_BADGE.gameplay
                    }`}
                  >
                    {item.tier}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {/* Thunderstore / .r2z Profile Code Export & Import */}
      <section className="r2-card grid gap-4 p-4 lg:grid-cols-2">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Export .r2z / Thunderstore Profile Code</h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--r2-border-strong)] px-2.5 py-1 text-xs font-medium transition hover:border-emerald-500/60"
              >
                <Copy className="h-3.5 w-3.5" /> {copiedCode ? 'Copied!' : 'Copy Code'}
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--r2-border-strong)] px-2.5 py-1 text-xs font-medium transition hover:border-teal-500/60"
              >
                <Download className="h-3.5 w-3.5" /> .r2z JSON
              </button>
            </div>
          </div>
          <textarea
            readOnly
            rows={3}
            value={profileCode}
            aria-label="Exported Thunderstore profile code"
            className="r2-input r2-mono w-full resize-none p-2 text-[11px] leading-relaxed"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Import Profile Code or .r2z JSON</h3>
            <button
              type="button"
              onClick={handleImportSubmit}
              disabled={!importInput.trim()}
              className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-teal-500 disabled:opacity-40"
            >
              <Upload className="h-3.5 w-3.5" /> Import Profile
            </button>
          </div>
          <textarea
            rows={3}
            value={importInput}
            onChange={(e) => setImportInput(e.target.value)}
            placeholder="Paste r2z1:... Thunderstore profile code or .r2z JSON manifest..."
            aria-label="Import profile code or JSON"
            className="r2-input r2-mono w-full resize-none p-2 text-[11px] leading-relaxed"
          />
          {importFeedback && (
            <p
              className={`text-xs ${
                importFeedback.ok ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {importFeedback.message}
            </p>
          )}
        </div>
      </section>
    </div>
  );
};
