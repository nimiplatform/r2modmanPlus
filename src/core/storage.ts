import { createInitialWorkspaceState } from './catalog';
import type { GameId, ModProfile, R2WorkspaceState, ThemePreference } from './types';

export const WORKSPACE_STORAGE_KEY = 'r2modmanplus.workspace.v1';

const VALID_GAMES: readonly GameId[] = [
  'risk-of-rain-2',
  'lethal-company',
  'valheim',
  'hollow-knight',
];

function isValidGameId(value: unknown): value is GameId {
  return typeof value === 'string' && (VALID_GAMES as readonly string[]).includes(value);
}

function isValidTheme(value: unknown): value is ThemePreference {
  return value === 'auto' || value === 'dark' || value === 'light';
}

export function getActiveProfile(state: R2WorkspaceState): ModProfile {
  const targetId = state.activeProfileIdByGame[state.activeGameId];
  const byId = state.profiles.find(
    (p) => p.id === targetId && p.gameId === state.activeGameId,
  );
  if (byId) return byId;
  const firstForGame = state.profiles.find((p) => p.gameId === state.activeGameId);
  if (firstForGame) return firstForGame;
  return state.profiles[0] ?? createInitialWorkspaceState().profiles[0]!;
}

export function loadWorkspaceState(storage?: Storage): R2WorkspaceState {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  const fallback = createInitialWorkspaceState();
  if (!store) return fallback;

  try {
    const raw = store.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<R2WorkspaceState>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.profiles) || parsed.profiles.length === 0) {
      return fallback;
    }

    const activeGameId = isValidGameId(parsed.activeGameId)
      ? parsed.activeGameId
      : fallback.activeGameId;
    const theme = isValidTheme(parsed.theme) ? parsed.theme : 'auto';

    // Ensure every game has at least one profile
    const validProfiles = parsed.profiles.filter(
      (p): p is ModProfile =>
        Boolean(p && typeof p.id === 'string' && typeof p.name === 'string' && isValidGameId(p.gameId) && Array.isArray(p.mods)),
    );
    if (validProfiles.length === 0) return fallback;

    const mergedProfiles = [...validProfiles];
    for (const gameId of VALID_GAMES) {
      if (!mergedProfiles.some((p) => p.gameId === gameId)) {
        const seed = fallback.profiles.find((p) => p.gameId === gameId);
        if (seed) mergedProfiles.push(seed);
      }
    }

    const activeProfileIdByGame: Record<GameId, string> = {
      ...fallback.activeProfileIdByGame,
    };
    const storedMap = parsed.activeProfileIdByGame as Partial<Record<GameId, string>> | undefined;
    for (const gameId of VALID_GAMES) {
      const candidate = storedMap?.[gameId];
      if (candidate && mergedProfiles.some((p) => p.id === candidate && p.gameId === gameId)) {
        activeProfileIdByGame[gameId] = candidate;
      } else {
        const first = mergedProfiles.find((p) => p.gameId === gameId);
        if (first) activeProfileIdByGame[gameId] = first.id;
      }
    }

    return {
      version: 1,
      activeGameId,
      activeProfileIdByGame,
      profiles: mergedProfiles,
      theme,
    };
  } catch {
    return fallback;
  }
}

export function saveWorkspaceState(state: R2WorkspaceState, storage?: Storage): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return;
  try {
    store.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota / private browsing errors gracefully.
  }
}
