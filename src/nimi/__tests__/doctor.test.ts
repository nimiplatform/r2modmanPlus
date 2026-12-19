import { describe, expect, it, vi } from 'vitest';
import type { NimiRequireRuntimeOptions, NimiShellElement } from '@nimiplatform/app-shell';
import { buildCatalogMap, createInitialWorkspaceState } from '@/core/catalog';
import { resolveProfileDependencies } from '@/core/resolver';
import {
  buildPatchedProfileFromDoctor,
  MOD_DOCTOR_MAX_TOKENS,
  MOD_DOCTOR_SLOT_ID,
  parseDoctorRecommendation,
  runModDoctor,
} from '@/nimi/doctor';
import {
  attachPassiveNimiLifecycle,
  NIMI_CONNECTION_REQUIRED_REASON_CODE,
  registerActiveNimiOperation,
} from '@/nimi/runtime';

describe('AI Mod Doctor parsing, runtime gating, and patching', () => {
  const state = createInitialWorkspaceState();
  const chaosProfile = state.profiles.find((p) => p.id === 'prof-ror2-chaos')!;
  const catalog = buildCatalogMap('risk-of-rain-2');
  const chaosResolution = resolveProfileDependencies(chaosProfile.mods, catalog);

  it('parses fenced JSON grounded against the active game catalog', () => {
    const raw = [
      'Here is your diagnosis:',
      '```json',
      JSON.stringify({
        diagnosisSummary: 'Removed BetterUI conflict and added R2API_Items for Aetherium.',
        recommendedProfileName: 'Chaos Lab (Repaired)',
        warnings: ['BetterUI conflicts with LookingGlass.'],
        enableModIds: ['LookingGlass-LookingGlass', 'KomradeSpectre-Aetherium', 'Fake-NonExistent'],
        disableModIds: ['XoXFaby-BetterUI'],
        loadOrderNotes: ['BepInExPack must load first.'],
        configPatches: [
          {
            fileName: 'BepInEx.cfg',
            section: 'Caching',
            key: 'EnableAssemblyCache',
            value: 'true',
            reason: 'Faster cold start',
          },
        ],
      }),
      '```',
    ].join('\n');

    const parsed = parseDoctorRecommendation(raw, 'risk-of-rain-2', chaosProfile.name);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.recommendation.usedFallback).toBe(false);
    expect(parsed.recommendation.enableModIds).toEqual([
      'LookingGlass-LookingGlass',
      'KomradeSpectre-Aetherium',
    ]);
    expect(parsed.recommendation.disableModIds).toEqual(['XoXFaby-BetterUI']);
    expect(parsed.recommendation.configPatches).toHaveLength(1);
  });

  it('falls back cleanly on readable prose and rejects empty or broken JSON fragments', () => {
    const prose = parseDoctorRecommendation(
      'Disable BetterUI because it conflicts with LookingGlass and keep BepInExPack updated.',
      'risk-of-rain-2',
      chaosProfile.name,
    );
    expect(prose.ok).toBe(true);
    if (prose.ok) {
      expect(prose.recommendation.usedFallback).toBe(true);
      expect(prose.recommendation.enableModIds).toContain('LookingGlass-LookingGlass');
    }

    expect(parseDoctorRecommendation('   ', 'risk-of-rain-2', chaosProfile.name).ok).toBe(false);
    expect(parseDoctorRecommendation('{"broken":', 'risk-of-rain-2', chaosProfile.name).ok).toBe(
      false,
    );
  });

  it('gates strictly via requireNimiRuntime({ feature, slotId }) and streams text.generate with maxTokens 2200', async () => {
    const blockedResult = {
      ok: false as const,
      reason: 'Connect Nimi PC',
      reasonCode: NIMI_CONNECTION_REQUIRED_REASON_CODE,
      prompted: true,
    };
    const requireBlocked = vi.fn(async () => blockedResult);
    const blockedOutcome = await runModDoctor({
      prompt: 'Fix conflicts',
      profile: chaosProfile,
      resolution: chaosResolution,
      requireRuntimeFn: requireBlocked as never,
    });
    expect(blockedOutcome.status).toBe('connection-required');
    expect(requireBlocked).toHaveBeenCalledWith({
      feature: 'AI Mod Doctor',
      slotId: MOD_DOCTOR_SLOT_ID,
    });

    let capturedInput: { maxTokens?: number; selection?: { slotId?: string } } | undefined;
    const controller = new AbortController();
    const requireOk = vi.fn(async (_opts?: NimiRequireRuntimeOptions) => ({
      ok: true as const,
      scope: {
        signal: controller.signal,
        client: {
          ai: {
            text: {
              streamTurn: async (input: { maxTokens?: number; selection?: { slotId?: string } }) => {
                capturedInput = input;
                async function* gen() {
                  yield {
                    type: 'delta',
                    text: JSON.stringify({
                      diagnosisSummary: 'Clean co-op build ready.',
                      recommendedProfileName: 'Co-op Clean',
                      warnings: [],
                      enableModIds: ['LookingGlass-LookingGlass', 'FunkFrog_and_Sipondo-ShareSuite'],
                      disableModIds: ['XoXFaby-BetterUI'],
                      loadOrderNotes: ['Load R2API before gameplay mods.'],
                      configPatches: [
                        {
                          fileName: 'BepInEx.cfg',
                          section: 'Logging.Console',
                          key: 'Enabled',
                          value: 'false',
                          reason: 'Cleaner gameplay view',
                        },
                      ],
                    }),
                  };
                  yield { type: 'completed' };
                }
                const iter = gen();
                return Object.assign(iter, { cancel: async () => undefined });
              },
            },
          },
        },
      },
    }));

    const outcome = await runModDoctor({
      prompt: 'Fix my HUD conflict',
      profile: chaosProfile,
      resolution: chaosResolution,
      requireRuntimeFn: requireOk as never,
    });

    expect(capturedInput?.maxTokens).toBe(MOD_DOCTOR_MAX_TOKENS);
    expect(capturedInput?.selection?.slotId).toBe('mod_doctor');
    expect(outcome.status).toBe('completed');
    if (outcome.status !== 'completed') return;

    const patched = buildPatchedProfileFromDoctor(chaosProfile, outcome.recommendation);
    expect(patched.name).toBe('Co-op Clean');
    expect(patched.configs['BepInEx.cfg']).toContain('Enabled = false');

    const finalRes = resolveProfileDependencies(patched.mods, catalog);
    expect(finalRes.healthy).toBe(true);
    expect(finalRes.conflictCount).toBe(0);
    expect(finalRes.missingCount).toBe(0);
  });

  it('retains local workspace on transient disconnect (retained: true) and aborts in-flight AI work', () => {
    const fakeShell = new EventTarget() as unknown as NimiShellElement;
    const onTransient = vi.fn();
    const onCleared = vi.fn();
    const cancelSpy = vi.fn();

    registerActiveNimiOperation(cancelSpy);
    const detach = attachPassiveNimiLifecycle({
      shell: fakeShell,
      onTransientDisconnect: onTransient,
      onAccountSessionCleared: onCleared,
    });

    fakeShell.dispatchEvent(
      new CustomEvent('nimi:scope-change', {
        detail: { scope: null, retained: true, reason: 'transient-disconnect' },
      }),
    );

    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(onTransient).toHaveBeenCalledTimes(1);
    expect(onCleared).not.toHaveBeenCalled();

    detach();
  });
});
