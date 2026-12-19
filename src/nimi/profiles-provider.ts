import {
  getNimiShell,
  requireNimiRuntime,
  waitForNimiShell,
  type NimiAppScope,
  type NimiRequireRuntimeResult,
  type NimiShellElement,
} from '@nimiplatform/app-shell';
import type {
  NimiAppIntegrationProvider,
  NimiIntegrationProviderOperation,
} from '@nimiplatform/sdk/app';
import { buildCatalogMap, getGameById } from '@/core/catalog';
import { encodeProfileCode, exportProfileJson } from '@/core/profile-code';
import { resolveProfileDependencies } from '@/core/resolver';
import { getActiveProfile, loadWorkspaceState } from '@/core/storage';
import type { GameId, R2WorkspaceState } from '@/core/types';

export const R2_INTEGRATION_ID = 'io.github.nimiplatform.r2modmanplus.profiles.v1';
export const R2_INTEGRATION_DISPLAY_NAME = 'r2modmanPlus · Mod Profiles';
export const PROFILES_LIST_OP = 'profiles.list';
export const PROFILES_EXPORT_CODE_OP = 'profiles.export_code';

export interface ProfilesListInput {
  readonly gameId?: GameId;
  readonly search?: string;
  readonly limit?: number;
}

export interface ProfilesListOutput {
  readonly totalProfiles: number;
  readonly returnedProfiles: number;
  readonly activeGameId: GameId;
  readonly activeProfileId: string;
  readonly profiles: readonly {
    readonly profileId: string;
    readonly gameId: GameId;
    readonly gameName: string;
    readonly name: string;
    readonly installedCount: number;
    readonly enabledCount: number;
    readonly configCount: number;
    readonly conflictCount: number;
    readonly missingDependencyCount: number;
    readonly healthy: boolean;
    readonly isActive: boolean;
    readonly updatedAt: string;
  }[];
}

export interface ProfilesExportCodeInput {
  readonly profileId?: string;
}

export interface ProfilesExportCodeOutput {
  readonly profileId: string;
  readonly gameId: GameId;
  readonly gameName: string;
  readonly name: string;
  readonly installedCount: number;
  readonly enabledCount: number;
  readonly configCount: number;
  readonly profileCode: string;
  readonly manifestJson: string;
}

const PROFILES_LIST_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    gameId: {
      type: 'string',
      enum: ['risk-of-rain-2', 'lethal-company', 'valheim', 'hollow-knight'],
    },
    search: { type: 'string', maxLength: 128 },
    limit: { type: 'integer', minimum: 1, maximum: 100 },
  },
});

const PROFILES_LIST_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    totalProfiles: { type: 'integer' },
    returnedProfiles: { type: 'integer' },
    activeGameId: { type: 'string' },
    activeProfileId: { type: 'string' },
    profiles: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          profileId: { type: 'string' },
          gameId: { type: 'string' },
          gameName: { type: 'string' },
          name: { type: 'string' },
          installedCount: { type: 'integer' },
          enabledCount: { type: 'integer' },
          configCount: { type: 'integer' },
          conflictCount: { type: 'integer' },
          missingDependencyCount: { type: 'integer' },
          healthy: { type: 'boolean' },
          isActive: { type: 'boolean' },
          updatedAt: { type: 'string' },
        },
        required: [
          'profileId',
          'gameId',
          'gameName',
          'name',
          'installedCount',
          'enabledCount',
          'configCount',
          'conflictCount',
          'missingDependencyCount',
          'healthy',
          'isActive',
          'updatedAt',
        ],
      },
    },
  },
  required: ['totalProfiles', 'returnedProfiles', 'activeGameId', 'activeProfileId', 'profiles'],
});

const PROFILES_EXPORT_CODE_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    profileId: { type: 'string', maxLength: 128 },
  },
});

const PROFILES_EXPORT_CODE_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    profileId: { type: 'string' },
    gameId: { type: 'string' },
    gameName: { type: 'string' },
    name: { type: 'string' },
    installedCount: { type: 'integer' },
    enabledCount: { type: 'integer' },
    configCount: { type: 'integer' },
    profileCode: { type: 'string' },
    manifestJson: { type: 'string' },
  },
  required: [
    'profileId',
    'gameId',
    'gameName',
    'name',
    'installedCount',
    'enabledCount',
    'configCount',
    'profileCode',
    'manifestJson',
  ],
});

export const R2_INTEGRATION_OPERATIONS: readonly NimiIntegrationProviderOperation[] =
  Object.freeze([
    {
      name: PROFILES_LIST_OP,
      displayName: 'List local r2modmanPlus mod profiles',
      description:
        'Return local multi-game mod profiles with active/installed mod counts, BepInEx config counts, and SemVer dependency/conflict health.',
      inputSchemaJson: PROFILES_LIST_INPUT_SCHEMA,
      outputSchemaJson: PROFILES_LIST_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
    {
      name: PROFILES_EXPORT_CODE_OP,
      displayName: 'Export a mod profile as .r2z profile code',
      description:
        'Export a local r2modmanPlus mod profile as an authentic r2z1: Thunderstore Base64 profile code and JSON manifest.',
      inputSchemaJson: PROFILES_EXPORT_CODE_INPUT_SCHEMA,
      outputSchemaJson: PROFILES_EXPORT_CODE_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
  ]);

export interface R2WorkspaceStoreAdapter {
  readonly readState: () => R2WorkspaceState;
}

export function selectProfilesListSnapshot(
  state: R2WorkspaceState,
  filter: ProfilesListInput = {},
): ProfilesListOutput {
  const needle = filter.search?.trim().toLowerCase() ?? '';
  const limit =
    typeof filter.limit === 'number' && Number.isFinite(filter.limit) && filter.limit > 0
      ? Math.min(100, Math.floor(filter.limit))
      : 50;

  const activeProfile = getActiveProfile(state);

  const summarized = state.profiles
    .filter((profile) => (!filter.gameId ? true : profile.gameId === filter.gameId))
    .map((profile) => {
      const game = getGameById(profile.gameId);
      const catalogMap = buildCatalogMap(profile.gameId);
      const resolution = resolveProfileDependencies(profile.mods, catalogMap);
      return {
        profileId: profile.id,
        gameId: profile.gameId,
        gameName: game.name,
        name: profile.name,
        installedCount: profile.mods.length,
        enabledCount: profile.mods.filter((m) => m.enabled).length,
        configCount: Object.keys(profile.configs).length,
        conflictCount: resolution.conflictCount,
        missingDependencyCount: resolution.missingCount,
        healthy: resolution.healthy,
        isActive: profile.id === activeProfile.id,
        updatedAt: profile.updatedAt,
      };
    });

  const matched = summarized.filter((entry) => {
    if (!needle) return true;
    const hay = `${entry.name} ${entry.gameName} ${entry.gameId} ${entry.profileId}`.toLowerCase();
    return hay.includes(needle);
  });

  const sliced = matched.slice(0, limit);
  return {
    totalProfiles: matched.length,
    returnedProfiles: sliced.length,
    activeGameId: state.activeGameId,
    activeProfileId: activeProfile.id,
    profiles: sliced,
  };
}

export function exportProfileCodeSnapshot(
  state: R2WorkspaceState,
  input: ProfilesExportCodeInput = {},
): ProfilesExportCodeOutput {
  const requestedId = input.profileId?.trim();
  const profile = requestedId
    ? state.profiles.find((p) => p.id === requestedId)
    : getActiveProfile(state);

  if (!profile) {
    throw new Error('R2MODMAN_PROFILE_NOT_FOUND');
  }

  const game = getGameById(profile.gameId);
  return {
    profileId: profile.id,
    gameId: profile.gameId,
    gameName: game.name,
    name: profile.name,
    installedCount: profile.mods.length,
    enabledCount: profile.mods.filter((m) => m.enabled).length,
    configCount: Object.keys(profile.configs).length,
    profileCode: encodeProfileCode(profile),
    manifestJson: exportProfileJson(profile),
  };
}

export function dispatchR2IntegrationOperation(
  store: R2WorkspaceStoreAdapter,
  operation: string,
  inputJson: string,
): unknown {
  let parsed: unknown = {};
  if (inputJson && inputJson.trim()) {
    try {
      parsed = JSON.parse(inputJson);
    } catch {
      throw new Error('R2MODMAN_INVALID_INPUT');
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('R2MODMAN_INVALID_INPUT');
  }
  const obj = parsed as Record<string, unknown>;

  if (operation === PROFILES_LIST_OP) {
    const validGames = new Set(['risk-of-rain-2', 'lethal-company', 'valheim', 'hollow-knight']);
    return selectProfilesListSnapshot(store.readState(), {
      gameId:
        typeof obj.gameId === 'string' && validGames.has(obj.gameId)
          ? (obj.gameId as GameId)
          : undefined,
      search: typeof obj.search === 'string' ? obj.search : undefined,
      limit: typeof obj.limit === 'number' ? obj.limit : undefined,
    });
  }

  if (operation === PROFILES_EXPORT_CODE_OP) {
    return exportProfileCodeSnapshot(store.readState(), {
      profileId: typeof obj.profileId === 'string' ? obj.profileId : undefined,
    });
  }

  throw new Error('R2MODMAN_UNSUPPORTED_OPERATION');
}

/**
 * Resolves the integration provider directly from `scope.client.integration`
 * without importing runtime code from `@nimiplatform/sdk`.
 */
export function resolveR2IntegrationProvider(
  scope: NimiAppScope,
): NimiAppIntegrationProvider | null {
  const candidate = (
    scope.client as { integration?: Partial<NimiAppIntegrationProvider> }
  ).integration;
  if (
    candidate &&
    typeof candidate.registerProvider === 'function' &&
    typeof candidate.unregisterProvider === 'function' &&
    typeof candidate.pollProvider === 'function' &&
    typeof candidate.completeProvider === 'function'
  ) {
    return candidate as NimiAppIntegrationProvider;
  }
  return null;
}

/**
 * On-demand runtime check helper for integration access, omitting `action`
 * because `NimiRequireRuntimeAction` does not declare an integration action.
 */
export async function requireR2IntegrationRuntime(options: {
  readonly silent?: boolean;
  readonly signal?: AbortSignal;
} = {}): Promise<NimiRequireRuntimeResult> {
  return requireNimiRuntime({
    feature: 'r2modmanPlus Profiles Integration',
    ...(options.silent !== undefined ? { silent: options.silent } : {}),
    ...(options.signal ? { signal: options.signal } : {}),
  });
}

export async function serveR2IntegrationScope(
  provider: NimiAppIntegrationProvider,
  store: R2WorkspaceStoreAdapter,
  signal: AbortSignal,
): Promise<void> {
  const target = await provider.registerProvider({
    integrationId: R2_INTEGRATION_ID,
    displayName: R2_INTEGRATION_DISPLAY_NAME,
    skill:
      'List local r2modmanPlus multi-game mod profiles with SemVer health metadata and export shareable .r2z Thunderstore profile codes.',
    operations: [...R2_INTEGRATION_OPERATIONS],
  });

  try {
    while (!signal.aborted) {
      let batch;
      try {
        batch = await provider.pollProvider({ waitMs: 25_000 });
      } catch {
        if (signal.aborted) break;
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }

      for (const call of batch.calls) {
        if (signal.aborted) return;
        let resultJson = '';
        let errorCode = '';
        try {
          if (call.targetRef !== target.targetRef) {
            throw new Error('R2MODMAN_TARGET_MISMATCH');
          }
          const payload = dispatchR2IntegrationOperation(
            store,
            call.operation,
            call.inputJson,
          );
          resultJson = JSON.stringify(payload);
        } catch (cause) {
          resultJson = '';
          errorCode =
            cause instanceof Error && /^R2MODMAN_[A-Z_]+$/u.test(cause.message)
              ? cause.message
              : 'R2MODMAN_OPERATION_FAILED';
        }

        if (!signal.aborted) {
          await provider
            .completeProvider({
              callId: call.callId,
              resultJson,
              errorCode,
            })
            .catch(() => undefined);
        }
      }
    }
  } finally {
    await provider
      .unregisterProvider({ targetRef: target.targetRef })
      .catch(() => undefined);
  }
}

/**
 * Passively attaches to `<nimi-shell>` and registers
 * `io.github.nimiplatform.r2modmanplus.profiles.v1` whenever a connected
 * Runtime scope exposes `scope.client.integration`.
 */
export function attachR2IntegrationProvider(
  options: {
    readonly shell?: NimiShellElement | null;
    readonly store?: R2WorkspaceStoreAdapter;
  } = {},
): () => void {
  const store: R2WorkspaceStoreAdapter = options.store ?? {
    readState: () => loadWorkspaceState(),
  };

  let disposed = false;
  let activeController: AbortController | null = null;
  let activeScopeRef: NimiAppScope | null = null;
  let boundShell: NimiShellElement | null = null;

  const stopCurrent = (): void => {
    activeController?.abort();
    activeController = null;
    activeScopeRef = null;
  };

  const startForScope = (scope: NimiAppScope | null | undefined): void => {
    if (disposed) return;
    if (!scope || scope.signal.aborted) {
      stopCurrent();
      return;
    }
    if (activeScopeRef === scope) return;
    stopCurrent();

    const provider = resolveR2IntegrationProvider(scope);
    if (!provider) return;

    const controller = new AbortController();
    activeController = controller;
    activeScopeRef = scope;

    const onScopeAbort = () => controller.abort();
    scope.signal.addEventListener('abort', onScopeAbort, { once: true });

    void serveR2IntegrationScope(provider, store, controller.signal)
      .catch(() => {
        // Provider unavailable or integration.provide not granted on this session.
      })
      .finally(() => {
        scope.signal.removeEventListener('abort', onScopeAbort);
        if (activeController === controller) {
          activeController = null;
          activeScopeRef = null;
        }
      });
  };

  const onScopeChange = (event: Event): void => {
    const detail = (event as CustomEvent<{ scope?: NimiAppScope | null }>).detail;
    startForScope(detail?.scope ?? null);
  };

  const onDisconnected = (): void => {
    stopCurrent();
  };

  const onRevoked = (): void => {
    stopCurrent();
  };

  const bind = (shell: NimiShellElement): void => {
    if (disposed || boundShell === shell) return;
    boundShell = shell;
    shell.addEventListener('nimi:scope-change', onScopeChange);
    shell.addEventListener('nimi:disconnected', onDisconnected);
    shell.addEventListener('nimi:revoked', onRevoked);
    startForScope(shell.scope);
  };

  const immediate = options.shell ?? getNimiShell();
  if (immediate) {
    bind(immediate);
  } else if (typeof document !== 'undefined') {
    void waitForNimiShell({ timeoutMs: 15_000 })
      .then((shell) => bind(shell))
      .catch(() => undefined);
  }

  return () => {
    disposed = true;
    stopCurrent();
    if (boundShell) {
      boundShell.removeEventListener('nimi:scope-change', onScopeChange);
      boundShell.removeEventListener('nimi:disconnected', onDisconnected);
      boundShell.removeEventListener('nimi:revoked', onRevoked);
      boundShell = null;
    }
  };
}
