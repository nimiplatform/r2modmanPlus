// @vitest-environment jsdom
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NimiAppSessionSnapshot, NimiRequireRuntimeResult, NimiShellElement } from '@nimiplatform/app-shell';
import {
  MOD_DOCTOR_SLOT_ID,
  parseModDoctorResponse,
  runModDoctorAnalysis,
  type ProfileDoctorContext,
} from '../mod-doctor';
import {
  applySessionSnapshotTransition,
  getAccountEpoch,
  getActiveNimiOperationCount,
  getActiveViewKey,
  NIMI_CONNECTION_REQUIRED_REASON_CODE,
  registerActiveNimiOperation,
  resetLifecycleStateForTests,
  setRequireRuntimeOverride,
  startPassiveNimiLifecycleObserver,
} from '../runtime';

function makeSnapshot(
  overrides: Partial<Pick<NimiAppSessionSnapshot, 'revoked' | 'view' | 'identity'>> = {},
): Pick<NimiAppSessionSnapshot, 'revoked' | 'view' | 'identity'> {
  return {
    revoked: false,
    view: null,
    identity: { status: 'checking' },
    ...overrides,
  };
}

const SAMPLE_CONTEXT: ProfileDoctorContext = {
  gameName: 'Risk of Rain 2',
  profileName: 'Default',
  mods: [
    { name: 'bbepis-BepInExPack', version: '5.4.2100', enabled: true, dependencies: [] },
    {
      name: 'NimiTeam-QoLOverhaul',
      version: '1.3.2',
      enabled: true,
      dependencies: ['bbepis-BepInExPack-5.4.2100'],
    },
  ],
};

describe('r2modmanPlus App Shell 0.28.0 lifecycle & AI Mod Doctor', () => {
  afterEach(() => {
    resetLifecycleStateForTests();
  });

  it('never treats snapshot.view === null as revocation and preserves accountEpoch across transient disconnect', async () => {
    const shell = document.createElement('div') as unknown as NimiShellElement;
    const onTransient = vi.fn();
    const onReset = vi.fn();
    const cancel = vi.fn();

    const res = applySessionSnapshotTransition(
      makeSnapshot({ revoked: false, view: null, identity: { status: 'checking' } }),
      { onSessionReset: onReset },
    );
    expect(res).toBeNull();
    expect(getAccountEpoch()).toBe(0);

    const stop = startPassiveNimiLifecycleObserver({
      onTransientDisconnect: onTransient,
      onSessionReset: onReset,
      resolveShell: async () => shell,
    });
    await Promise.resolve();

    shell.dispatchEvent(
      new CustomEvent('nimi:scope-change', {
        detail: { scope: { viewKey: 'view-alpha' }, viewKey: 'view-alpha', retained: false, reason: 'connected' },
      }),
    );
    expect(getActiveViewKey()).toBe('view-alpha');

    registerActiveNimiOperation(cancel);
    expect(getActiveNimiOperationCount()).toBe(1);

    shell.dispatchEvent(
      new CustomEvent('nimi:scope-change', {
        detail: { scope: null, viewKey: 'view-alpha', retained: true, reason: 'transient-disconnect' },
      }),
    );
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(onTransient).toHaveBeenCalledTimes(1);
    expect(onReset).not.toHaveBeenCalled();
    expect(getAccountEpoch()).toBe(0);
    stop();
  });

  it('clears AI state and cancels in-flight Mod Doctor stream on revocation/account-switch without touching local OS profile files', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'r2mm-nimi-preserve-'));
    const profileFile = path.join(tmpDir, 'mods.yml');
    const originalModsYaml = '- manifestVersion: 1\n  name: bbepis-BepInExPack\n';
    await fs.writeFile(profileFile, originalModsYaml, 'utf8');

    try {
      let releaseStream!: () => void;
      let markOpened!: () => void;
      const streamOpened = new Promise<void>((resolve) => {
        markOpened = resolve;
      });
      const gate = new Promise<void>((resolve) => {
        releaseStream = resolve;
      });
      const cancel = vi.fn(async () => {});

      const subscription = {
        cancel,
        async *[Symbol.asyncIterator]() {
          markOpened();
          await gate;
          yield {
            type: 'delta' as const,
            sequence: '1',
            traceId: 'trace-1',
            itemIndex: 0,
            text: JSON.stringify({
              summary: 'Stale report',
              findings: ['Late finding'],
              recommendations: [],
            }),
          };
        },
      };

      setRequireRuntimeOverride(async () => ({
        ok: true,
        scope: {
          viewKey: 'view-a',
          signal: new AbortController().signal,
          features: { modelSettings: true },
          client: {
            ai: {
              text: {
                streamTurn: vi.fn(async () => subscription),
              },
            },
          },
        },
      } as unknown as NimiRequireRuntimeResult));

      const pending = runModDoctorAnalysis('Check conflicts', SAMPLE_CONTEXT);
      await streamOpened;

      const onSessionReset = vi.fn();
      applySessionSnapshotTransition(
        makeSnapshot({ revoked: true, view: null, identity: { status: 'signed-out' } }),
        { onSessionReset },
      );

      releaseStream();
      const result = await pending;

      expect(onSessionReset).toHaveBeenCalledWith('revoked', 1);
      expect(cancel).toHaveBeenCalledTimes(1);
      expect(result).toEqual({ status: 'stale' });

      // App-owned OS profile file MUST remain untouched after revocation!
      const persisted = await fs.readFile(profileFile, 'utf8');
      expect(persisted).toBe(originalModsYaml);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('handles connection-required gracefully and parses structured Mod Doctor diagnostics', async () => {
    setRequireRuntimeOverride(async () => ({
      ok: false,
      reason: 'disconnected',
      reasonCode: NIMI_CONNECTION_REQUIRED_REASON_CODE,
      prompted: true,
      slotId: MOD_DOCTOR_SLOT_ID,
    }));

    const blocked = await runModDoctorAnalysis('Diagnose profile', SAMPLE_CONTEXT);
    expect(blocked).toEqual({
      status: 'connection-required',
      reason: 'disconnected',
      prompted: true,
    });

    const parsed = parseModDoctorResponse(
      '```json\n{"summary":"1 dependency warning","findings":["CompactHUD depends on QoLOverhaul"],"recommendations":["Enable QoLOverhaul"]}\n```',
    );
    expect(parsed).toEqual({
      summary: '1 dependency warning',
      findings: ['CompactHUD depends on QoLOverhaul'],
      recommendations: ['Enable QoLOverhaul'],
    });
  });
});
