import { useEffect, useRef, useState, type FC } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Sparkles,
  Square,
  Stethoscope,
  X,
} from 'lucide-react';
import type { ModProfile, ResolutionResult } from '@/core/types';
import {
  getSampleDoctorPrompt,
  MOD_DOCTOR_SLOT_ID,
  runModDoctor,
  type AiDoctorRecommendation,
} from '@/nimi/doctor';
import type { RequireRuntimeFn } from '@/nimi/runtime';

interface AiDoctorDrawerProps {
  readonly open: boolean;
  readonly gameName: string;
  readonly profile: ModProfile;
  readonly resolution: ResolutionResult;
  readonly onClose: () => void;
  readonly onApplyRecommendation: (recommendation: AiDoctorRecommendation) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}

export const AiDoctorDrawer: FC<AiDoctorDrawerProps> = ({
  open,
  gameName,
  profile,
  resolution,
  onClose,
  onApplyRecommendation,
  requireRuntimeFn,
}) => {
  const [prompt, setPrompt] = useState('');
  const [running, setRunning] = useState(false);
  const [streamPreview, setStreamPreview] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [recommendation, setRecommendation] = useState<AiDoctorRecommendation | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  if (!open) return null;

  const samplePrompt = getSampleDoctorPrompt(gameName, profile.name);

  const handleUseSample = () => {
    setPrompt(samplePrompt);
    setErrorMessage(null);
    setSavedBanner(null);
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleGenerate = async () => {
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt || running) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setRunning(true);
    setErrorMessage(null);
    setRecommendation(null);
    setSavedBanner(null);
    setStreamPreview('');

    try {
      const outcome = await runModDoctor({
        prompt: cleanPrompt,
        profile,
        resolution,
        signal: controller.signal,
        onDelta: (_delta, accumulated) => setStreamPreview(accumulated),
        requireRuntimeFn,
      });

      if (outcome.status === 'completed') {
        setRecommendation(outcome.recommendation);
      } else if (outcome.status === 'failed') {
        setErrorMessage(outcome.message);
      } else if (outcome.status === 'connection-required') {
        // `<nimi-shell>` slides out Nimi Center contextual guidance automatically;
        // do not mutate state or display fake success.
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setRunning(false);
    }
  };

  const handleSave = () => {
    if (!recommendation) return;
    onApplyRecommendation(recommendation);
    setSavedBanner(
      `Saved "${recommendation.recommendedProfileName}" and applied ${recommendation.configPatches.length} config patch${recommendation.configPatches.length === 1 ? '' : 'es'}.`,
    );
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/50 backdrop-blur-[1px]">
      <aside
        data-testid="r2-ai-drawer"
        role="dialog"
        aria-label="AI Mod Conflict & Load-Order Doctor"
        className="flex h-full w-full max-w-lg flex-col border-l border-[var(--r2-border-strong)] bg-[var(--r2-surface)] shadow-2xl"
      >
        {/* Drawer Header with on-demand <nimi-model-pill> */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--r2-border)] px-5 py-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Stethoscope className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-semibold">AI Mod Conflict &amp; Load-Order Doctor</h2>
            </div>
            <p className="text-xs text-[var(--r2-text-muted)]">
              On-demand SemVer conflict diagnosis &amp; BepInEx patch advisor for{' '}
              <strong>{profile.name}</strong> ({gameName}).
            </p>
            <div className="pt-1">
              <nimi-model-pill slot-id={MOD_DOCTOR_SLOT_ID} />
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Mod Doctor"
            className="rounded-lg p-1.5 text-[var(--r2-text-muted)] transition hover:bg-[var(--r2-surface-hover)] hover:text-[var(--r2-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="r2-ai-prompt" className="text-xs font-semibold">
                Describe the conflict, crash, or co-op goal
              </label>
              <button
                type="button"
                data-testid="r2-ai-sample-btn"
                onClick={handleUseSample}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/20"
              >
                <Sparkles className="h-3 w-3" /> Sample Diagnostic Prompt
              </button>
            </div>
            <textarea
              id="r2-ai-prompt"
              data-testid="r2-ai-input"
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. Fix my LookingGlass vs BetterUI conflict and tune ShareSuite + BepInEx caching for 4-player co-op..."
              className="r2-input w-full resize-none p-3 text-xs leading-relaxed"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--r2-text-soft)]">
                AI output is validated against the local {gameName} catalog before saving.
              </span>
              {running ? (
                <button
                  type="button"
                  onClick={handleStop}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500"
                >
                  <Square className="h-3.5 w-3.5" /> Stop
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="r2-ai-generate-btn"
                  onClick={handleGenerate}
                  disabled={!prompt.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-40"
                >
                  <Stethoscope className="h-3.5 w-3.5" /> Diagnose &amp; Generate Patch
                </button>
              )}
            </div>
          </div>

          {errorMessage && (
            <div
              data-testid="r2-ai-error"
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-500/45 bg-rose-500/10 p-3 text-xs text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          {running && (
            <div className="rounded-xl border border-[var(--r2-border)] bg-[var(--r2-surface-subtle)] p-3 text-xs">
              <div className="mb-2 flex items-center gap-2 font-medium text-emerald-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Analyzing SemVer graph and generating patch...
              </div>
              {streamPreview && (
                <pre className="r2-mono max-h-40 overflow-auto whitespace-pre-wrap text-[11px] text-[var(--r2-text-muted)]">
                  {streamPreview}
                </pre>
              )}
            </div>
          )}

          {recommendation && (
            <div className="space-y-3 rounded-xl border border-emerald-500/35 bg-[var(--r2-surface-subtle)] p-4 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                    Proposed Profile Patch
                  </div>
                  <h3 className="text-sm font-semibold">{recommendation.recommendedProfileName}</h3>
                </div>
                {recommendation.usedFallback && (
                  <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-300">
                    Prose fallback
                  </span>
                )}
              </div>

              <p className="leading-relaxed text-[var(--r2-text-muted)]">
                {recommendation.diagnosisSummary}
              </p>

              {recommendation.warnings.length > 0 && (
                <div className="space-y-1">
                  <div className="font-semibold text-amber-300">Warnings</div>
                  <ul className="list-disc space-y-0.5 pl-4 text-[var(--r2-text-muted)]">
                    {recommendation.warnings.map((w, i) => (
                      <li key={`${w}-${i}`}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-lg border border-[var(--r2-border)] bg-[var(--r2-surface)] p-2.5">
                  <div className="mb-1 text-[11px] font-semibold text-emerald-300">
                    Enable / Install ({recommendation.enableModIds.length})
                  </div>
                  {recommendation.enableModIds.length > 0 ? (
                    <ul className="r2-mono space-y-0.5 text-[11px] text-[var(--r2-text-muted)]">
                      {recommendation.enableModIds.map((id) => (
                        <li key={id} className="truncate">
                          + {id}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-[11px] text-[var(--r2-text-soft)]">Keep current mods</span>
                  )}
                </div>

                <div className="rounded-lg border border-[var(--r2-border)] bg-[var(--r2-surface)] p-2.5">
                  <div className="mb-1 text-[11px] font-semibold text-rose-300">
                    Disable Conflicting ({recommendation.disableModIds.length})
                  </div>
                  {recommendation.disableModIds.length > 0 ? (
                    <ul className="r2-mono space-y-0.5 text-[11px] text-[var(--r2-text-muted)]">
                      {recommendation.disableModIds.map((id) => (
                        <li key={id} className="truncate">
                          - {id}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-[11px] text-[var(--r2-text-soft)]">None</span>
                  )}
                </div>
              </div>

              {recommendation.configPatches.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-semibold text-teal-300">
                    BepInEx .cfg Patches ({recommendation.configPatches.length})
                  </div>
                  <ul className="space-y-1">
                    {recommendation.configPatches.map((patch, idx) => (
                      <li
                        key={`${patch.fileName}-${patch.section}-${patch.key}-${idx}`}
                        className="rounded-lg border border-[var(--r2-border)] bg-[var(--r2-surface)] p-2"
                      >
                        <div className="r2-mono text-[11px] text-emerald-300">
                          {patch.fileName} [{patch.section}] {patch.key} = {patch.value}
                        </div>
                        <div className="text-[11px] text-[var(--r2-text-muted)]">
                          {patch.reason}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {recommendation.loadOrderNotes.length > 0 && (
                <div className="space-y-1">
                  <div className="font-semibold text-[var(--r2-text)]">Load-Order Guidance</div>
                  <ul className="list-disc space-y-0.5 pl-4 text-[var(--r2-text-muted)]">
                    {recommendation.loadOrderNotes.map((note, idx) => (
                      <li key={`${note}-${idx}`}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}

              <button
                type="button"
                data-testid="r2-ai-save-btn"
                onClick={handleSave}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
              >
                <CheckCircle2 className="h-4 w-4" /> Save Recommended Profile &amp; Apply Config Patch
              </button>
            </div>
          )}

          {savedBanner && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-3 text-xs text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>{savedBanner}</span>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
