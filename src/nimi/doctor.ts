import type {
  NimiLocalAppTextMessage,
  NimiLocalAppTextTurnEvent,
  NimiLocalAppTextTurnInput,
} from '@nimiplatform/sdk/app';
import { updateBepInExCfgValue } from '@/core/bepinex-cfg';
import { buildCatalogMap, getCatalogForGame, getGameById } from '@/core/catalog';
import { autoResolveMissingDeps } from '@/core/resolver';
import type {
  CatalogMod,
  GameId,
  InstalledModEntry,
  ModProfile,
  ResolutionResult,
} from '@/core/types';
import {
  isNimiConnectionRequiredResult,
  registerActiveNimiOperation,
  requireNimiRuntime,
  type NimiRequireRuntimeBlockedResult,
  type RequireRuntimeFn,
} from './runtime';

export const MOD_DOCTOR_SLOT_ID = 'mod_doctor';
export const MOD_DOCTOR_MAX_TOKENS = 2200;

export function getSampleDoctorPrompt(gameName: string, profileName: string): string {
  return `Audit my "${profileName}" profile for ${gameName}: resolve any HUD/balance conflicts, recommend a clean co-op load order with all SemVer dependencies satisfied, and propose safe BepInEx .cfg tweaks for smoother multiplayer performance.`;
}

export interface AiConfigPatch {
  readonly fileName: string;
  readonly section: string;
  readonly key: string;
  readonly value: string;
  readonly reason: string;
}

export interface AiDoctorRecommendation {
  readonly diagnosisSummary: string;
  readonly recommendedProfileName: string;
  readonly warnings: readonly string[];
  readonly enableModIds: readonly string[];
  readonly disableModIds: readonly string[];
  readonly loadOrderNotes: readonly string[];
  readonly configPatches: readonly AiConfigPatch[];
  readonly usedFallback: boolean;
}

export type DoctorStreamOutcome =
  | {
      readonly status: 'completed';
      readonly recommendation: AiDoctorRecommendation;
      readonly rawText: string;
    }
  | { readonly status: 'cancelled'; readonly partialText: string }
  | {
      readonly status: 'connection-required';
      readonly blocked: NimiRequireRuntimeBlockedResult;
    }
  | { readonly status: 'failed'; readonly message: string; readonly partialText: string };

/**
 * Extracts a JSON object from fenced ```json ... ``` blocks or balanced braces.
 */
export function extractJsonObjectFromText(rawText: string): string | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const fenceRegex = /```(?:json)?\s*([\s\S]*?)```/giu;
  let match: RegExpExecArray | null;
  while ((match = fenceRegex.exec(trimmed)) !== null) {
    const candidate = match[1]?.trim();
    if (candidate && candidate.startsWith('{')) {
      return candidate;
    }
  }

  const start = trimmed.indexOf('{');
  if (start < 0) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
    } else if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return trimmed.slice(start, i + 1).trim();
      }
    }
  }

  const lastBrace = trimmed.lastIndexOf('}');
  if (lastBrace > start) {
    return trimmed.slice(start, lastBrace + 1).trim();
  }
  return null;
}

function parseLooseJson(jsonText: string): unknown {
  try {
    return JSON.parse(jsonText);
  } catch {
    const noTrailing = jsonText.replace(/,\s*([}\]])/gu, '$1');
    return JSON.parse(noTrailing);
  }
}

function toStringList(raw: unknown, max = 16): readonly string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean)
      .slice(0, max);
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw
      .split(/\r?\n/u)
      .map((line) => line.replace(/^[-*•\d.)\s]+/u, '').trim())
      .filter(Boolean)
      .slice(0, max);
  }
  return [];
}

function resolveCatalogModId(rawToken: string, catalog: readonly CatalogMod[]): string | null {
  const needle = rawToken.trim().toLowerCase();
  if (!needle) return null;
  for (const mod of catalog) {
    if (
      mod.id.toLowerCase() === needle ||
      mod.name.toLowerCase() === needle ||
      `${mod.author}-${mod.name}`.toLowerCase() === needle
    ) {
      return mod.id;
    }
  }
  return null;
}

function parseConfigPatches(raw: unknown): readonly AiConfigPatch[] {
  if (!Array.isArray(raw)) return [];
  const patches: AiConfigPatch[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const fileName =
      typeof rec.fileName === 'string' && rec.fileName.trim()
        ? rec.fileName.trim()
        : typeof rec.file === 'string' && rec.file.trim()
          ? rec.file.trim()
          : '';
    const section = typeof rec.section === 'string' ? rec.section.trim() : '';
    const key = typeof rec.key === 'string' ? rec.key.trim() : '';
    const value =
      typeof rec.value === 'string' ||
      typeof rec.value === 'number' ||
      typeof rec.value === 'boolean'
        ? String(rec.value).trim()
        : '';
    const reason =
      typeof rec.reason === 'string' && rec.reason.trim()
        ? rec.reason.trim()
        : 'Recommended by AI Mod Doctor';

    if (fileName && section && key && value) {
      patches.push({ fileName, section, key, value, reason });
    }
  }
  return patches.slice(0, 12);
}

/**
 * Parses a structured JSON AI Mod Doctor diagnosis grounded against the active game's catalog.
 * If the model responds in plain prose without JSON, extracts a clean fallback summary and
 * catalog references rather than failing on formatting noise — while rejecting empty/unusable output.
 */
export function parseDoctorRecommendation(
  rawText: string,
  gameId: GameId,
  activeProfileName: string,
):
  | { readonly ok: true; readonly recommendation: AiDoctorRecommendation }
  | { readonly ok: false; readonly error: string } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: 'AI Mod Doctor returned an empty response. Please retry.',
    };
  }

  const catalog = getCatalogForGame(gameId);
  const jsonText = extractJsonObjectFromText(trimmed);

  if (jsonText) {
    try {
      const parsed = parseLooseJson(jsonText);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>;
        const diagnosisSummary =
          typeof obj.diagnosisSummary === 'string' && obj.diagnosisSummary.trim()
            ? obj.diagnosisSummary.trim()
            : typeof obj.summary === 'string' && obj.summary.trim()
              ? obj.summary.trim()
              : '';

        const recommendedProfileName =
          typeof obj.recommendedProfileName === 'string' && obj.recommendedProfileName.trim()
            ? obj.recommendedProfileName.trim()
            : `${activeProfileName} (Doctor Patched)`;

        const rawEnable = toStringList(obj.enableModIds ?? obj.recommendedMods ?? obj.enableMods, 32);
        const rawDisable = toStringList(obj.disableModIds ?? obj.disableMods, 32);

        const enableModIds = Array.from(
          new Set(
            rawEnable
              .map((token) => resolveCatalogModId(token, catalog))
              .filter((id): id is string => id !== null),
          ),
        );
        const disableModIds = Array.from(
          new Set(
            rawDisable
              .map((token) => resolveCatalogModId(token, catalog))
              .filter((id): id is string => id !== null && !enableModIds.includes(id)),
          ),
        );

        const warnings = toStringList(obj.warnings ?? obj.issues, 10);
        const loadOrderNotes = toStringList(obj.loadOrderNotes ?? obj.notes, 10);
        const configPatches = parseConfigPatches(obj.configPatches ?? obj.patches);

        if (
          diagnosisSummary ||
          enableModIds.length > 0 ||
          disableModIds.length > 0 ||
          configPatches.length > 0
        ) {
          return {
            ok: true,
            recommendation: {
              diagnosisSummary:
                diagnosisSummary ||
                'Proposed an updated dependency-safe profile and configuration patch.',
              recommendedProfileName,
              warnings,
              enableModIds,
              disableModIds,
              loadOrderNotes,
              configPatches,
              usedFallback: false,
            },
          };
        }
      }
    } catch {
      // Fall through to prose fallback below only if readable non-JSON prose exists.
    }
  }

  // Clean prose fallback: reject broken JSON fragments that aren't readable text
  const stripped = trimmed.replace(/```[\s\S]*?```/gu, '').trim();
  if (!stripped || stripped.startsWith('{') || stripped.length < 16) {
    return {
      ok: false,
      error:
        'AI Mod Doctor response contained malformed JSON and no readable diagnosis. Please retry.',
    };
  }

  const lines = stripped
    .split(/\r?\n/u)
    .map((line) => line.replace(/^[-*•#\d.)\s]+/u, '').trim())
    .filter(Boolean);

  const lower = stripped.toLowerCase();
  const mentionedMods = catalog
    .filter((mod) => lower.includes(mod.id.toLowerCase()) || lower.includes(mod.name.toLowerCase()))
    .map((mod) => mod.id);

  return {
    ok: true,
    recommendation: {
      diagnosisSummary: lines[0] ?? stripped.slice(0, 260),
      recommendedProfileName: `${activeProfileName} (Doctor Patched)`,
      warnings: lines.slice(1, 5),
      enableModIds: mentionedMods,
      disableModIds: [],
      loadOrderNotes: lines.slice(1, 6),
      configPatches: [],
      usedFallback: true,
    },
  };
}

export function buildModDoctorMessages(options: {
  readonly prompt: string;
  readonly profile: ModProfile;
  readonly resolution: ResolutionResult;
}): readonly NimiLocalAppTextMessage[] {
  const game = getGameById(options.profile.gameId);
  const catalog = getCatalogForGame(options.profile.gameId);

  const catalogLines = catalog
    .map((m) => {
      const deps = m.dependencies.map((d) => `${d.modId}@${d.range}`).join(', ') || 'none';
      const conflicts = m.conflictsWith.join(', ') || 'none';
      return `- ${m.id} (v${m.latestVersion}, ${m.category}, deps: [${deps}], conflicts: [${conflicts}])`;
    })
    .join('\n');

  const installedLines = options.profile.mods
    .map((m) => `- ${m.modId} v${m.version} [${m.enabled ? 'ENABLED' : 'disabled'}]${m.pinned ? ' (pinned)' : ''}`)
    .join('\n');

  const diagLines =
    options.resolution.diagnostics.length > 0
      ? options.resolution.diagnostics.map((d) => `- [${d.kind}] ${d.message}`).join('\n')
      : '- No blocking diagnostics detected.';

  const configList = Object.keys(options.profile.configs).join(', ') || 'BepInEx.cfg';

  const schemaExample = {
    diagnosisSummary: 'Resolved HUD conflict by disabling BetterUI in favor of LookingGlass and restored missing R2API_Items.',
    recommendedProfileName: `${options.profile.name} (Clean)`,
    warnings: ['BetterUI conflicts with LookingGlass on HUD hook injection.'],
    enableModIds: ['bbepis-BepInExPack', 'RiskofThunder-R2API_Core', 'LookingGlass-LookingGlass'],
    disableModIds: ['XoXFaby-BetterUI'],
    loadOrderNotes: ['Load BepInExPack and HookGenPatcher before R2API submodules and gameplay plugins.'],
    configPatches: [
      {
        fileName: 'BepInEx.cfg',
        section: 'Caching',
        key: 'EnableAssemblyCache',
        value: 'true',
        reason: 'Speeds up preloader boot times.',
      },
    ],
  };

  return [
    {
      role: 'system',
      text: [
        'You are r2modmanPlus AI Mod Conflict & Load-Order Doctor, an expert BepInEx & Thunderstore modding engineer.',
        'Diagnose dependency errors, SemVer mismatches, conflicting mods, load-order risks, and BepInEx .cfg settings.',
        'Rules:',
        '- ONLY reference exact mod IDs from the Game Mod Catalog below.',
        '- Never enable two conflicting mods at the same time.',
        '- Output ONLY a single fenced ```json code block matching this exact schema:',
        JSON.stringify(schemaExample),
        '',
        `Game: ${game.name} (${game.modLoader})`,
        'Game Mod Catalog:',
        catalogLines,
      ].join('\n'),
    },
    {
      role: 'user',
      text: [
        `Active Profile: ${options.profile.name}`,
        'Installed Mods:',
        installedLines || '- (empty profile)',
        '',
        'Current Resolver Diagnostics:',
        diagLines,
        '',
        `Available .cfg files: ${configList}`,
        '',
        `User Request:\n${options.prompt.trim()}`,
      ].join('\n'),
    },
  ];
}

/**
 * Generates an AI Mod Doctor diagnosis & profile/config patch on demand.
 * Gates strictly through `requireNimiRuntime({ feature: 'AI Mod Doctor', slotId: 'mod_doctor' })`
 * and never fakes success if disconnected or if model output fails.
 */
export async function runModDoctor(options: {
  readonly prompt: string;
  readonly profile: ModProfile;
  readonly resolution: ResolutionResult;
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}): Promise<DoctorStreamOutcome> {
  const requireFn = options.requireRuntimeFn ?? requireNimiRuntime;
  const runtime = await requireFn({
    feature: 'AI Mod Doctor',
    slotId: MOD_DOCTOR_SLOT_ID,
    ...(options.signal ? { signal: options.signal } : {}),
  });

  if (isNimiConnectionRequiredResult(runtime) || !runtime.ok) {
    return { status: 'connection-required', blocked: runtime };
  }

  const { scope } = runtime;
  if (scope.signal.aborted || options.signal?.aborted) {
    return { status: 'cancelled', partialText: '' };
  }

  let cancelled = false;
  let cancelStreamFn: (() => Promise<void>) | null = null;
  const triggerCancel = () => {
    if (cancelled) return;
    cancelled = true;
    void cancelStreamFn?.().catch(() => undefined);
  };

  const unregister = registerActiveNimiOperation(triggerCancel);
  options.signal?.addEventListener('abort', triggerCancel, { once: true });
  scope.signal.addEventListener('abort', triggerCancel, { once: true });

  let accumulated = '';
  try {
    const turnInput: NimiLocalAppTextTurnInput = {
      selection: { slotId: MOD_DOCTOR_SLOT_ID },
      messages: [
        ...buildModDoctorMessages({
          prompt: options.prompt,
          profile: options.profile,
          resolution: options.resolution,
        }),
      ],
      maxTokens: MOD_DOCTOR_MAX_TOKENS,
      temperature: 0.3,
    };

    const stream = await scope.client.ai.text.streamTurn(turnInput);
    cancelStreamFn = () => stream.cancel();

    if (cancelled || scope.signal.aborted || options.signal?.aborted) {
      await stream.cancel().catch(() => undefined);
      return { status: 'cancelled', partialText: accumulated };
    }

    for await (const event of stream as AsyncIterable<NimiLocalAppTextTurnEvent>) {
      if (cancelled || scope.signal.aborted || options.signal?.aborted) {
        await stream.cancel().catch(() => undefined);
        return { status: 'cancelled', partialText: accumulated };
      }

      if (event.type === 'delta' && event.text) {
        accumulated += event.text;
        options.onDelta?.(event.text, accumulated);
      } else if (event.type === 'failed') {
        const hint = event.actionHint ? ` (${event.actionHint})` : '';
        return {
          status: 'failed',
          message: `${event.reasonCode || 'AI Mod Doctor failed'}${hint}`,
          partialText: accumulated,
        };
      } else if (event.type === 'completed') {
        break;
      }
    }

    if (cancelled) {
      return { status: 'cancelled', partialText: accumulated };
    }

    const parsed = parseDoctorRecommendation(
      accumulated,
      options.profile.gameId,
      options.profile.name,
    );
    if (!parsed.ok) {
      return {
        status: 'failed',
        message: parsed.error,
        partialText: accumulated,
      };
    }

    return {
      status: 'completed',
      recommendation: parsed.recommendation,
      rawText: accumulated,
    };
  } catch (error) {
    if (cancelled || scope.signal.aborted || options.signal?.aborted) {
      return { status: 'cancelled', partialText: accumulated };
    }
    return {
      status: 'failed',
      message: error instanceof Error ? error.message : String(error),
      partialText: accumulated,
    };
  } finally {
    unregister();
    options.signal?.removeEventListener('abort', triggerCancel);
    scope.signal?.removeEventListener('abort', triggerCancel);
  }
}

/**
 * Builds a clean new recommended `ModProfile` by cloning the active profile, applying
 * `enableModIds` / `disableModIds`, running transitive SemVer auto-resolution, and
 * patching any target BepInEx `.cfg` files.
 */
export function buildPatchedProfileFromDoctor(
  baseProfile: ModProfile,
  recommendation: AiDoctorRecommendation,
  nowIso: string = new Date().toISOString(),
): ModProfile {
  const catalogMap = buildCatalogMap(baseProfile.gameId);
  const byId = new Map<string, InstalledModEntry>();

  for (const mod of baseProfile.mods) {
    byId.set(mod.modId, { ...mod });
  }

  for (const modId of recommendation.enableModIds) {
    const meta = catalogMap.get(modId);
    if (!meta) continue;
    const existing = byId.get(modId);
    if (existing) {
      byId.set(modId, { ...existing, enabled: true });
    } else {
      byId.set(modId, {
        modId,
        version: meta.latestVersion,
        enabled: true,
        pinned: false,
        installedAt: nowIso,
      });
    }
  }

  for (const modId of recommendation.disableModIds) {
    const existing = byId.get(modId);
    if (existing) {
      byId.set(modId, { ...existing, enabled: false });
    }
  }

  const patchedConfigs: Record<string, string> = { ...baseProfile.configs };
  for (const patch of recommendation.configPatches) {
    const baseCfg = patchedConfigs[patch.fileName] ?? '';
    patchedConfigs[patch.fileName] = updateBepInExCfgValue(
      baseCfg,
      patch.section,
      patch.key,
      patch.value,
    );
  }

  const draftProfile: ModProfile = {
    id: `prof-ai-${baseProfile.gameId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    gameId: baseProfile.gameId,
    name: recommendation.recommendedProfileName,
    description: recommendation.diagnosisSummary,
    mods: [...byId.values()],
    configs: patchedConfigs,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return autoResolveMissingDeps(draftProfile, catalogMap, nowIso).profile;
}
