import { describe, expect, it, vi } from 'vitest';
import type { NimiAppIntegrationProvider } from '@nimiplatform/sdk/app';
import { createInitialWorkspaceState } from '@/core/catalog';
import { R2Z_CODE_PREFIX } from '@/core/profile-code';
import {
  dispatchR2IntegrationOperation,
  PROFILES_EXPORT_CODE_OP,
  PROFILES_LIST_OP,
  R2_INTEGRATION_ID,
  R2_INTEGRATION_OPERATIONS,
  resolveR2IntegrationProvider,
  serveR2IntegrationScope,
  type ProfilesExportCodeOutput,
  type ProfilesListOutput,
} from '@/nimi/profiles-provider';

describe('r2modmanPlus Nimi integration provider (profiles.v1)', () => {
  const store = {
    readState: () => createInitialWorkspaceState(),
  };

  it('declares operations with retryPolicy: none and supportsCancel: false', () => {
    expect(R2_INTEGRATION_ID).toBe('io.github.nimiplatform.r2modmanplus.profiles.v1');
    expect(R2_INTEGRATION_OPERATIONS.map((op) => op.name)).toEqual([
      PROFILES_LIST_OP,
      PROFILES_EXPORT_CODE_OP,
    ]);
    for (const op of R2_INTEGRATION_OPERATIONS) {
      expect(op.effect).toBe('read');
      expect(op.supportsCancel).toBe(false);
      expect(op.retryPolicy).toBe('none');
    }
  });

  it('lists profiles with SemVer conflict and dependency health filters', () => {
    const all = dispatchR2IntegrationOperation(store, PROFILES_LIST_OP, '{}') as ProfilesListOutput;
    expect(all.totalProfiles).toBe(5);
    expect(all.activeGameId).toBe('risk-of-rain-2');

    const ror2 = dispatchR2IntegrationOperation(
      store,
      PROFILES_LIST_OP,
      JSON.stringify({ gameId: 'risk-of-rain-2', search: 'chaos' }),
    ) as ProfilesListOutput;
    expect(ror2.returnedProfiles).toBe(1);
    expect(ror2.profiles[0]?.conflictCount).toBe(1);
    expect(ror2.profiles[0]?.healthy).toBe(false);
  });

  it('exports authentic r2z1: profile codes and JSON manifests', () => {
    const exported = dispatchR2IntegrationOperation(
      store,
      PROFILES_EXPORT_CODE_OP,
      JSON.stringify({ profileId: 'prof-lc-default' }),
    ) as ProfilesExportCodeOutput;
    expect(exported.gameId).toBe('lethal-company');
    expect(exported.profileCode.startsWith(R2Z_CODE_PREFIX)).toBe(true);
    expect(exported.manifestJson).toContain('"notnotnotswipez-MoreCompany"');
  });

  it('throws structured error codes for bad inputs or missing profiles', () => {
    expect(() => dispatchR2IntegrationOperation(store, PROFILES_LIST_OP, '{bad')).toThrow(
      'R2MODMAN_INVALID_INPUT',
    );
    expect(() =>
      dispatchR2IntegrationOperation(
        store,
        PROFILES_EXPORT_CODE_OP,
        JSON.stringify({ profileId: 'does-not-exist' }),
      ),
    ).toThrow('R2MODMAN_PROFILE_NOT_FOUND');
    expect(() => dispatchR2IntegrationOperation(store, 'profiles.delete', '{}')).toThrow(
      'R2MODMAN_UNSUPPORTED_OPERATION',
    );
  });

  it('resolves direct scope.client.integration and serves poll/complete/unregister lifecycle', async () => {
    const controller = new AbortController();
    const completeCalls: Array<{ callId: string; resultJson: string; errorCode: string }> = [];
    const unregisterSpy = vi.fn(async () => undefined);
    let polledOnce = false;

    const provider: NimiAppIntegrationProvider = {
      registerProvider: vi.fn(async () => ({
        targetRef: 'target-r2-1',
        integrationId: R2_INTEGRATION_ID,
      })) as never,
      pollProvider: vi.fn(async () => {
        if (!polledOnce) {
          polledOnce = true;
          return {
            calls: [
              {
                callId: 'call-1',
                targetRef: 'target-r2-1',
                operation: PROFILES_LIST_OP,
                inputJson: '{"limit":2}',
              },
            ],
          };
        }
        controller.abort();
        return { calls: [] };
      }) as never,
      completeProvider: vi.fn(async (req) => {
        completeCalls.push(req);
      }) as never,
      unregisterProvider: unregisterSpy as never,
    };

    const resolved = resolveR2IntegrationProvider({
      signal: controller.signal,
      client: { integration: provider },
    } as never);
    expect(resolved).toBe(provider);

    await serveR2IntegrationScope(provider, store, controller.signal);

    expect(completeCalls).toHaveLength(1);
    expect(completeCalls[0]?.errorCode).toBe('');
    const payload = JSON.parse(completeCalls[0]!.resultJson) as ProfilesListOutput;
    expect(payload.returnedProfiles).toBe(2);
    expect(unregisterSpy).toHaveBeenCalledWith({ targetRef: 'target-r2-1' });
  });
});
