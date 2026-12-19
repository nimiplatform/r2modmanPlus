import { useEffect, useMemo, useRef, useState, type FC } from 'react';
import {
  CheckCircle2,
  GitBranch,
  Moon,
  Package,
  SlidersHorizontal,
  Stethoscope,
  Sun,
  Terminal,
  AlertTriangle,
} from 'lucide-react';
import { AiDoctorDrawer } from '@/components/AiDoctorDrawer';
import { ConfigEditorView } from '@/components/ConfigEditorView';
import { ModsView } from '@/components/ModsView';
import { ProfilesView } from '@/components/ProfilesView';
import { R2Logo } from '@/components/R2Logo';
import {
  buildCatalogMap,
  DEFAULT_BEPINEX_CFG,
  GAMES,
  getCatalogForGame,
  getGameById,
} from '@/core/catalog';
import { decodeProfileImport } from '@/core/profile-code';
import {
  autoResolveConflicts,
  autoResolveMissingDeps,
  resolveProfileDependencies,
} from '@/core/resolver';
import {
  getActiveProfile,
  loadWorkspaceState,
  saveWorkspaceState,
} from '@/core/storage';
import type {
  GameId,
  ModProfile,
  R2WorkspaceState,
  ThemePreference,
  WorkspaceTab,
} from '@/core/types';
import {
  buildPatchedProfileFromDoctor,
  type AiDoctorRecommendation,
} from '@/nimi/doctor';
import { attachR2IntegrationProvider } from '@/nimi/profiles-provider';
import { attachPassiveNimiLifecycle, type RequireRuntimeFn } from '@/nimi/runtime';

export interface AppProps {
  readonly initialState?: R2WorkspaceState;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}

export const App: FC<AppProps> = ({ initialState, requireRuntimeFn }) => {
  const [state, setState] = useState<R2WorkspaceState>(
    () => initialState ?? loadWorkspaceState(),
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('mods');
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [copiedLaunchArgs, setCopiedLaunchArgs] = useState(false);

  const stateRef = useRef(state);
  stateRef.current = state;

  // Persist locally to localStorage
  useEffect(() => {
    saveWorkspaceState(state);
  }, [state]);

  // Apply theme attribute cleanly for surface_tone: auto
  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'auto') {
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', state.theme);
    }
  }, [state.theme]);

  // Passive Nimi lifecycle & cross-app profiles provider (never prompts on startup)
  useEffect(() => {
    const detachLifecycle = attachPassiveNimiLifecycle({
      onTransientDisconnect: () => {
        // Retain all local profiles, mods, and BepInEx configs intact.
      },
    });
    const detachIntegration = attachR2IntegrationProvider({
      store: {
        readState: () => stateRef.current,
      },
    });
    return () => {
      detachLifecycle();
      detachIntegration();
    };
  }, []);

  const activeGame = useMemo(() => getGameById(state.activeGameId), [state.activeGameId]);
  const gameCatalog = useMemo(() => getCatalogForGame(state.activeGameId), [state.activeGameId]);
  const catalogById = useMemo(() => buildCatalogMap(state.activeGameId), [state.activeGameId]);
  const gameProfiles = useMemo(
    () => state.profiles.filter((p) => p.gameId === state.activeGameId),
    [state.profiles, state.activeGameId],
  );
  const activeProfile = useMemo(() => getActiveProfile(state), [state]);

  const resolution = useMemo(
    () => resolveProfileDependencies(activeProfile.mods, catalogById),
    [activeProfile.mods, catalogById],
  );

  const enabledModCount = useMemo(
    () => activeProfile.mods.filter((m) => m.enabled).length,
    [activeProfile.mods],
  );

  const updateActiveProfile = (updater: (profile: ModProfile) => ModProfile) => {
    setState((prev) => {
      const current = getActiveProfile(prev);
      const updated = updater(current);
      return {
        ...prev,
        profiles: prev.profiles.map((p) => (p.id === current.id ? updated : p)),
      };
    });
  };

  const handleSelectGame = (gameId: GameId) => {
    setState((prev) => ({
      ...prev,
      activeGameId: gameId,
    }));
  };

  const handleSelectProfile = (profileId: string) => {
    setState((prev) => {
      const target = prev.profiles.find((p) => p.id === profileId);
      if (!target) return prev;
      return {
        ...prev,
        activeGameId: target.gameId,
        activeProfileIdByGame: {
          ...prev.activeProfileIdByGame,
          [target.gameId]: target.id,
        },
      };
    });
  };

  const handleToggleMod = (modId: string) => {
    const now = new Date().toISOString();
    updateActiveProfile((prof) => ({
      ...prof,
      mods: prof.mods.map((m) => (m.modId === modId ? { ...m, enabled: !m.enabled } : m)),
      updatedAt: now,
    }));
  };

  const handleInstallMod = (modId: string, version?: string) => {
    const meta = catalogById.get(modId);
    if (!meta) return;
    const now = new Date().toISOString();
    const targetVersion = version ?? meta.latestVersion;
    updateActiveProfile((prof) => {
      if (prof.mods.some((m) => m.modId === modId)) {
        return {
          ...prof,
          mods: prof.mods.map((m) =>
            m.modId === modId ? { ...m, enabled: true, version: targetVersion } : m,
          ),
          updatedAt: now,
        };
      }
      return {
        ...prof,
        mods: [
          ...prof.mods,
          {
            modId,
            version: targetVersion,
            enabled: true,
            pinned: targetVersion !== meta.latestVersion,
            installedAt: now,
          },
        ],
        updatedAt: now,
      };
    });
  };

  const handleUninstallMod = (modId: string) => {
    const now = new Date().toISOString();
    updateActiveProfile((prof) => ({
      ...prof,
      mods: prof.mods.filter((m) => m.modId !== modId),
      updatedAt: now,
    }));
  };

  const handlePinVersion = (modId: string, version: string) => {
    const meta = catalogById.get(modId);
    const now = new Date().toISOString();
    updateActiveProfile((prof) => ({
      ...prof,
      mods: prof.mods.map((m) =>
        m.modId === modId
          ? { ...m, version, pinned: meta ? version !== meta.latestVersion : true }
          : m,
      ),
      updatedAt: now,
    }));
  };

  const handleCreateProfile = (name: string) => {
    const now = new Date().toISOString();
    const frameworkMod = gameCatalog.find((m) => m.tier === 'framework');
    const newProfile: ModProfile = {
      id: `prof-${state.activeGameId}-${Date.now().toString(36)}`,
      gameId: state.activeGameId,
      name,
      description: `Fresh ${activeGame.name} profile ready for mods.`,
      mods: frameworkMod
        ? [
            {
              modId: frameworkMod.id,
              version: frameworkMod.latestVersion,
              enabled: true,
              pinned: false,
              installedAt: now,
            },
          ]
        : [],
      configs: { 'BepInEx.cfg': DEFAULT_BEPINEX_CFG },
      createdAt: now,
      updatedAt: now,
    };
    setState((prev) => ({
      ...prev,
      profiles: [...prev.profiles, newProfile],
      activeProfileIdByGame: {
        ...prev.activeProfileIdByGame,
        [prev.activeGameId]: newProfile.id,
      },
    }));
  };

  const handleCloneProfile = (profileId: string) => {
    const source = state.profiles.find((p) => p.id === profileId);
    if (!source) return;
    const now = new Date().toISOString();
    const cloned: ModProfile = {
      ...source,
      id: `prof-${source.gameId}-${Date.now().toString(36)}`,
      name: `${source.name} (Copy)`,
      mods: source.mods.map((m) => ({ ...m })),
      configs: { ...source.configs },
      createdAt: now,
      updatedAt: now,
    };
    setState((prev) => ({
      ...prev,
      profiles: [...prev.profiles, cloned],
      activeProfileIdByGame: {
        ...prev.activeProfileIdByGame,
        [source.gameId]: cloned.id,
      },
    }));
  };

  const handleRenameProfile = (profileId: string, nextName: string) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) =>
        p.id === profileId ? { ...p, name: nextName, updatedAt: now } : p,
      ),
    }));
  };

  const handleDeleteProfile = (profileId: string) => {
    setState((prev) => {
      const target = prev.profiles.find((p) => p.id === profileId);
      if (!target) return prev;
      const siblings = prev.profiles.filter((p) => p.gameId === target.gameId && p.id !== profileId);
      if (siblings.length === 0) return prev;
      const nextProfiles = prev.profiles.filter((p) => p.id !== profileId);
      const nextActive =
        prev.activeProfileIdByGame[target.gameId] === profileId
          ? siblings[0]!.id
          : prev.activeProfileIdByGame[target.gameId];
      return {
        ...prev,
        profiles: nextProfiles,
        activeProfileIdByGame: {
          ...prev.activeProfileIdByGame,
          [target.gameId]: nextActive,
        },
      };
    });
  };

  const handleAutoResolveDeps = (): string[] => {
    const summary = autoResolveMissingDeps(activeProfile, catalogById);
    if (summary.actions.length > 0) {
      updateActiveProfile(() => summary.profile);
    }
    return [...summary.actions];
  };

  const handleFixConflicts = (): string[] => {
    const summary = autoResolveConflicts(activeProfile, catalogById);
    if (summary.actions.length > 0) {
      updateActiveProfile(() => summary.profile);
    }
    return [...summary.actions];
  };

  const handleImportProfileCode = (rawInput: string): { ok: boolean; message: string } => {
    const fullCatalog = buildCatalogMap();
    const decoded = decodeProfileImport(rawInput, {
      fallbackGameId: state.activeGameId,
      catalogById: fullCatalog,
    });
    if (!decoded.ok) {
      return { ok: false, message: decoded.error };
    }
    const { profile, importedModCount, importedConfigCount } = decoded.result;
    setState((prev) => ({
      ...prev,
      activeGameId: profile.gameId,
      profiles: [...prev.profiles, profile],
      activeProfileIdByGame: {
        ...prev.activeProfileIdByGame,
        [profile.gameId]: profile.id,
      },
    }));
    return {
      ok: true,
      message: `Imported "${profile.name}" (${importedModCount} mods, ${importedConfigCount} configs).`,
    };
  };

  const handleUpdateConfigFile = (fileName: string, nextRawText: string) => {
    const now = new Date().toISOString();
    updateActiveProfile((prof) => ({
      ...prof,
      configs: {
        ...prof.configs,
        [fileName]: nextRawText,
      },
      updatedAt: now,
    }));
  };

  const handleApplyDoctorRecommendation = (recommendation: AiDoctorRecommendation) => {
    const patched = buildPatchedProfileFromDoctor(activeProfile, recommendation);
    setState((prev) => ({
      ...prev,
      profiles: [...prev.profiles, patched],
      activeProfileIdByGame: {
        ...prev.activeProfileIdByGame,
        [patched.gameId]: patched.id,
      },
    }));
  };

  const handleCycleTheme = () => {
    const nextMap: Record<ThemePreference, ThemePreference> = {
      auto: 'dark',
      dark: 'light',
      light: 'auto',
    };
    setState((prev) => ({ ...prev, theme: nextMap[prev.theme] }));
  };

  const handleCopyLaunchArgs = async () => {
    const args = `--doorstop-enable true --doorstop-target "profiles/${activeProfile.name}/BepInEx/core/BepInEx.Preloader.dll"`;
    try {
      await navigator.clipboard?.writeText(args);
    } catch {
      // Ignore clipboard restriction
    }
    setCopiedLaunchArgs(true);
    setTimeout(() => setCopiedLaunchArgs(false), 1800);
  };

  return (
    <div className="flex h-full w-full overflow-hidden bg-[var(--r2-bg-deep)] text-[var(--r2-text)]">
      {/* Left Navigation Sidebar */}
      <aside
        className="flex w-64 shrink-0 flex-col justify-between border-r border-[var(--r2-border)] p-3.5"
        style={{ backgroundColor: 'var(--r2-bg-sidebar)' }}
      >
        <div className="space-y-4">
          {/* Brand Identity */}
          <div className="flex items-center gap-2.5 px-1">
            <R2Logo size={34} />
            <div className="min-w-0">
              <div className="truncate text-sm font-bold tracking-tight">r2modmanPlus</div>
              <div className="r2-mono text-[11px] text-emerald-400">Mod Workbench</div>
            </div>
          </div>

          {/* Game Switcher */}
          <div className="space-y-1.5">
            <label
              htmlFor="r2-game-select"
              className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--r2-text-soft)]"
            >
              Active Game
            </label>
            <select
              id="r2-game-select"
              aria-label="Select game"
              value={state.activeGameId}
              onChange={(e) => handleSelectGame(e.target.value as GameId)}
              className="r2-input w-full px-2.5 py-2 text-xs font-semibold"
            >
              {GAMES.map((game) => (
                <option key={game.id} value={game.id}>
                  {game.name}
                </option>
              ))}
            </select>
            <div className="r2-mono px-1 text-[10px] text-[var(--r2-text-soft)]">
              {activeGame.modLoader} · Steam #{activeGame.steamAppId}
            </div>
          </div>

          {/* Quick Active Profile Switcher */}
          <div className="space-y-1.5">
            <label
              htmlFor="r2-profile-select"
              className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--r2-text-soft)]"
            >
              Active Profile ({gameProfiles.length})
            </label>
            <select
              id="r2-profile-select"
              aria-label="Select profile"
              value={activeProfile.id}
              onChange={(e) => handleSelectProfile(e.target.value)}
              className="r2-input w-full px-2.5 py-1.5 text-xs font-medium"
            >
              {gameProfiles.map((prof) => (
                <option key={prof.id} value={prof.id}>
                  {prof.name}
                </option>
              ))}
            </select>
          </div>

          {/* Primary Navigation */}
          <nav aria-label="Primary navigation" className="space-y-1 pt-1">
            <button
              type="button"
              data-testid="r2-nav-mods"
              onClick={() => setActiveTab('mods')}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold transition ${
                activeTab === 'mods'
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40'
                  : 'text-[var(--r2-text-muted)] hover:bg-[var(--r2-surface-hover)] hover:text-[var(--r2-text)]'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Package className="h-4 w-4" /> Mods &amp; Catalog
              </span>
              <span
                data-testid="r2-mod-count"
                className="r2-mono rounded-full bg-[var(--r2-bg-deep)] px-2 py-0.5 text-[10px] font-bold text-emerald-300"
              >
                {enabledModCount}/{activeProfile.mods.length}
              </span>
            </button>

            <button
              type="button"
              data-testid="r2-nav-profiles"
              onClick={() => setActiveTab('profiles')}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold transition ${
                activeTab === 'profiles'
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40'
                  : 'text-[var(--r2-text-muted)] hover:bg-[var(--r2-surface-hover)] hover:text-[var(--r2-text)]'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <GitBranch className="h-4 w-4" /> Profiles &amp; Order
              </span>
              {resolution.diagnostics.length > 0 ? (
                <span className="r2-mono rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                  {resolution.diagnostics.length}
                </span>
              ) : (
                <span className="r2-mono rounded-full bg-[var(--r2-bg-deep)] px-2 py-0.5 text-[10px] text-[var(--r2-text-soft)]">
                  {gameProfiles.length}
                </span>
              )}
            </button>

            <button
              type="button"
              data-testid="r2-nav-config"
              onClick={() => setActiveTab('config')}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold transition ${
                activeTab === 'config'
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40'
                  : 'text-[var(--r2-text-muted)] hover:bg-[var(--r2-surface-hover)] hover:text-[var(--r2-text)]'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4" /> Config Editor
              </span>
              <span className="r2-mono rounded-full bg-[var(--r2-bg-deep)] px-2 py-0.5 text-[10px] text-[var(--r2-text-soft)]">
                {Object.keys(activeProfile.configs).length}
              </span>
            </button>
          </nav>
        </div>

        {/* Clean Local Utilities Footer (zero Nimi chrome) */}
        <div className="space-y-2 border-t border-[var(--r2-border)] pt-3">
          <button
            type="button"
            onClick={handleCopyLaunchArgs}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--r2-border-strong)] bg-[var(--r2-surface)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--r2-text-muted)] transition hover:border-teal-500/60 hover:text-[var(--r2-text)]"
          >
            <Terminal className="h-3.5 w-3.5 text-teal-400" />
            {copiedLaunchArgs ? 'Copied Doorstop Args!' : 'Copy Doorstop Launch Args'}
          </button>

          <button
            type="button"
            onClick={handleCycleTheme}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[11px] text-[var(--r2-text-muted)] transition hover:bg-[var(--r2-surface-hover)] hover:text-[var(--r2-text)]"
          >
            <span className="inline-flex items-center gap-1.5">
              {state.theme === 'light' ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-teal-400" />
              )}
              Theme
            </span>
            <span className="r2-mono uppercase text-[var(--r2-text-soft)]">{state.theme}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Contextual Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--r2-border)] bg-[var(--r2-surface)] px-5 py-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-base font-bold tracking-tight">
                {activeTab === 'mods' && 'Installed Mods & Local Catalog'}
                {activeTab === 'profiles' && 'Profiles, SemVer Resolver & Load Order'}
                {activeTab === 'config' && 'BepInEx .cfg INI Editor'}
              </h1>
              <span className="rounded-md bg-[var(--r2-surface-subtle)] px-2 py-0.5 text-xs font-medium text-teal-300">
                {activeGame.name} · {activeProfile.name}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {resolution.healthy ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" /> Graph Healthy ({resolution.loadOrder.length})
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('profiles')}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/45 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300 transition hover:bg-amber-500/20"
              >
                <AlertTriangle className="h-3.5 w-3.5" /> {resolution.diagnostics.length} Graph{' '}
                {resolution.diagnostics.length === 1 ? 'Issue' : 'Issues'}
              </button>
            )}

            <button
              type="button"
              data-testid="r2-open-ai-btn"
              onClick={() => setAiDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-500"
            >
              <Stethoscope className="h-3.5 w-3.5" /> AI Mod Doctor
            </button>
          </div>
        </header>

        {/* Active View Container */}
        <main className="flex-1 overflow-hidden p-5">
          {activeTab === 'mods' && (
            <ModsView
              profile={activeProfile}
              catalog={gameCatalog}
              resolution={resolution}
              onToggleMod={handleToggleMod}
              onInstallMod={handleInstallMod}
              onUninstallMod={handleUninstallMod}
              onPinVersion={handlePinVersion}
              onJumpToProfiles={() => setActiveTab('profiles')}
            />
          )}
          {activeTab === 'profiles' && (
            <ProfilesView
              gameName={activeGame.name}
              gameProfiles={gameProfiles}
              activeProfile={activeProfile}
              resolution={resolution}
              onSelectProfile={handleSelectProfile}
              onCreateProfile={handleCreateProfile}
              onCloneProfile={handleCloneProfile}
              onRenameProfile={handleRenameProfile}
              onDeleteProfile={handleDeleteProfile}
              onAutoResolveDeps={handleAutoResolveDeps}
              onFixConflicts={handleFixConflicts}
              onImportProfileCode={handleImportProfileCode}
            />
          )}
          {activeTab === 'config' && (
            <ConfigEditorView
              profile={activeProfile}
              onUpdateConfigFile={handleUpdateConfigFile}
            />
          )}
        </main>
      </div>

      {/* On-Demand Slide-Over AI Mod Doctor Drawer */}
      <AiDoctorDrawer
        open={aiDrawerOpen}
        gameName={activeGame.name}
        profile={activeProfile}
        resolution={resolution}
        onClose={() => setAiDrawerOpen(false)}
        onApplyRecommendation={handleApplyDoctorRecommendation}
        requireRuntimeFn={requireRuntimeFn}
      />
    </div>
  );
};

export default App;
