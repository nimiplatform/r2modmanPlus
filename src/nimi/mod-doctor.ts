import {
  getAccountEpoch,
  guardNimiRuntime,
  isNimiConnectionRequiredResult,
  registerActiveNimiOperation,
} from './runtime';

export const MOD_DOCTOR_SLOT_ID = 'mod_doctor';

export interface ModSnapshotEntry {
  readonly name: string;
  readonly version: string;
  readonly enabled: boolean;
  readonly dependencies: readonly string[];
}

export interface ProfileDoctorContext {
  readonly gameName: string;
  readonly profileName: string;
  readonly mods: readonly ModSnapshotEntry[];
}

export interface ModDoctorReport {
  readonly summary: string;
  readonly findings: readonly string[];
  readonly recommendations: readonly string[];
}

export type ModDoctorResult =
  | { readonly status: 'ok'; readonly report: ModDoctorReport }
  | { readonly status: 'connection-required'; readonly reason: string; readonly prompted: boolean }
  | { readonly status: 'stale' }
  | { readonly status: 'aborted' }
  | { readonly status: 'error'; readonly message: string };

function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/iu.exec(trimmed);
  const candidate = fenced?.[1]?.trim() ?? trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return candidate.slice(start, end + 1);
  }
  return candidate;
}

export function parseModDoctorResponse(rawText: string): ModDoctorReport {
  const candidate = extractJsonObject(rawText);
  try {
    const parsed = JSON.parse(candidate) as Record<string, unknown>;
    if (parsed && typeof parsed === 'object') {
      const summary =
        typeof parsed.summary === 'string' && parsed.summary.trim().length > 0
          ? parsed.summary.trim()
          : 'Mod profile diagnostic completed.';
      const findings = Array.isArray(parsed.findings)
        ? parsed.findings.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        : [];
      const recommendations = Array.isArray(parsed.recommendations)
        ? parsed.recommendations.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        : [];
      return { summary, findings, recommendations };
    }
  } catch {
    // Plain-text diagnostic fallback.
  }
  return {
    summary: rawText.trim() || 'No diagnostic output returned.',
    findings: [],
    recommendations: [],
  };
}

export async function runModDoctorAnalysis(
  question: string,
  context: ProfileDoctorContext,
): Promise<ModDoctorResult> {
  const cleanQuestion = question.trim();
  if (!cleanQuestion) {
    return { status: 'error', message: 'Enter a mod compatibility or load-order question first.' };
  }

  const capturedEpoch = getAccountEpoch();
  const runtimeResult = await guardNimiRuntime({
    feature: 'AI Mod Compatibility & Load-Order Doctor',
    action: 'ai',
    slotId: MOD_DOCTOR_SLOT_ID,
  });

  if (getAccountEpoch() !== capturedEpoch) {
    return { status: 'stale' };
  }

  if (isNimiConnectionRequiredResult(runtimeResult)) {
    return {
      status: 'connection-required',
      reason: runtimeResult.reason,
      prompted: runtimeResult.prompted,
    };
  }

  const { scope } = runtimeResult;
  if (scope.signal.aborted) {
    return { status: 'aborted' };
  }

  let aborted = false;
  let cancelCalled = false;
  let activeCancel: (() => Promise<void>) | null = null;
  const cancelOnce = () => {
    if (cancelCalled || !activeCancel) return Promise.resolve();
    cancelCalled = true;
    return activeCancel().catch(() => {});
  };
  const triggerAbort = () => {
    aborted = true;
    void cancelOnce();
  };

  scope.signal.addEventListener('abort', triggerAbort, { once: true });
  const unregister = registerActiveNimiOperation(triggerAbort);

  try {
    const systemPrompt = [
      'You are the r2modmanPlus Mod Compatibility & Load-Order Doctor.',
      'Analyze the provided Thunderstore game profile, installed mod versions, enabled flags, and dependency strings.',
      'Return ONLY a JSON object: { "summary": string, "findings": string[], "recommendations": string[] }.',
      'Focus on missing dependencies, disabled prerequisites, version mismatches, BepInEx/MelonLoader load order, and actionable manual fixes.',
    ].join('\n');

    const userInput = [
      `Game: ${context.gameName}`,
      `Profile: ${context.profileName}`,
      `Installed mods (${context.mods.length}):`,
      JSON.stringify(context.mods.slice(0, 80)),
      '',
      `User question: ${cleanQuestion}`,
    ].join('\n');

    const subscription = await scope.client.ai.text.streamTurn({
      selection: { slotId: MOD_DOCTOR_SLOT_ID },
      messages: [
        { role: 'system', text: systemPrompt },
        { role: 'user', text: userInput },
      ],
      temperature: 0.2,
      maxTokens: 1200,
    });

    activeCancel = subscription.cancel;

    if (aborted || scope.signal.aborted || getAccountEpoch() !== capturedEpoch) {
      await cancelOnce();
      return getAccountEpoch() !== capturedEpoch ? { status: 'stale' } : { status: 'aborted' };
    }

    let text = '';
    for await (const event of subscription) {
      if (getAccountEpoch() !== capturedEpoch) {
        await cancelOnce();
        return { status: 'stale' };
      }
      if (aborted || scope.signal.aborted) {
        await cancelOnce();
        return { status: 'aborted' };
      }
      if (event.type === 'delta') {
        text += event.text;
      } else if (event.type === 'failed') {
        return {
          status: 'error',
          message: event.actionHint || event.reasonCode || 'AI Mod Doctor failed.',
        };
      }
    }

    if (getAccountEpoch() !== capturedEpoch) {
      return { status: 'stale' };
    }
    if (aborted || scope.signal.aborted) {
      return { status: 'aborted' };
    }

    return {
      status: 'ok',
      report: parseModDoctorResponse(text),
    };
  } catch (error) {
    if (getAccountEpoch() !== capturedEpoch) {
      return { status: 'stale' };
    }
    if (aborted || scope.signal.aborted) {
      return { status: 'aborted' };
    }
    const message = error instanceof Error ? error.message : String(error);
    return { status: 'error', message };
  } finally {
    unregister();
    scope.signal.removeEventListener('abort', triggerAbort);
  }
}
