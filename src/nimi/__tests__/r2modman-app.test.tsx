import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { createInitialWorkspaceState } from '@/core/catalog';

describe('r2modmanPlus App workbench & Nimi v2 UI contract', () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('renders immediately offline without Nimi login cards or persistent model pills', () => {
    render(<App initialState={createInitialWorkspaceState()} />);

    expect(screen.getByTestId('r2-nav-mods')).toBeInTheDocument();
    expect(screen.getByTestId('r2-nav-profiles')).toBeInTheDocument();
    expect(screen.getByTestId('r2-nav-config')).toBeInTheDocument();
    expect(screen.getByTestId('r2-mod-count')).toHaveTextContent('9/10');
    expect(screen.getByTestId('r2-open-ai-btn')).toBeInTheDocument();

    // Zero permanent model pills or drawer visible on initial load
    expect(screen.queryByTestId('r2-ai-drawer')).not.toBeInTheDocument();
    expect(document.querySelector('nimi-model-pill')).toBeNull();
  });

  it('toggles mods, switches games, resolves conflicts, and edits BepInEx .cfg files', async () => {
    const user = userEvent.setup();
    render(<App initialState={createInitialWorkspaceState()} />);

    // Toggle an installed mod off -> active count drops from 9/10 to 8/10
    await user.click(screen.getByRole('switch', { name: 'Toggle ShareSuite' }));
    expect(screen.getByTestId('r2-mod-count')).toHaveTextContent('8/10');

    // Switch to Chaos Lab profile and navigate to Profiles & Load Order
    await user.selectOptions(screen.getByLabelText('Select profile'), 'prof-ror2-chaos');
    await user.click(screen.getByTestId('r2-nav-profiles'));
    expect(screen.getByText(/SemVer Dependency & Conflict Resolver/i)).toBeInTheDocument();

    // 1-click Auto-Resolve Missing Deps + Fix Conflicts
    await user.click(screen.getByRole('button', { name: /Auto-Resolve Missing Deps/i }));
    await user.click(screen.getByRole('button', { name: /Fix Conflicts/i }));
    expect(screen.getByText(/zero conflicts or circular chains/i)).toBeInTheDocument();

    // Navigate to Config Editor and toggle a BepInEx boolean setting
    await user.click(screen.getByTestId('r2-nav-config'));
    const cacheSwitch = screen.getByRole('switch', { name: 'Caching EnableAssemblyCache' });
    expect(cacheSwitch).toHaveAttribute('aria-checked', 'true');
    await user.click(cacheSwitch);
    expect(cacheSwitch).toHaveAttribute('aria-checked', 'false');

    // Switch game to Lethal Company
    await user.selectOptions(screen.getByLabelText('Select game'), 'lethal-company');
    expect(screen.getByTestId('r2-mod-count')).toHaveTextContent('8/8');
  });

  it('opens the AI Mod Doctor drawer, shows errors cleanly on failure, and saves patched profiles on success', async () => {
    const user = userEvent.setup();
    let callCount = 0;

    const mockRequireRuntime = vi.fn(async () => {
      callCount += 1;
      const controller = new AbortController();
      return {
        ok: true as const,
        scope: {
          signal: controller.signal,
          client: {
            ai: {
              text: {
                streamTurn: async () => {
                  async function* gen() {
                    if (callCount === 1) {
                      yield {
                        type: 'failed',
                        reasonCode: 'MODEL_UNAVAILABLE',
                        actionHint: 'Select a model in Nimi Center',
                      };
                      return;
                    }
                    yield {
                      type: 'delta',
                      text: JSON.stringify({
                        diagnosisSummary: 'Added Aetherium and tuned BepInEx assembly cache.',
                        recommendedProfileName: 'AI Tuned RoR2',
                        warnings: ['Verified clean SemVer tree.'],
                        enableModIds: ['KomradeSpectre-Aetherium'],
                        disableModIds: [],
                        loadOrderNotes: ['BepInExPack loads before R2API.'],
                        configPatches: [
                          {
                            fileName: 'BepInEx.cfg',
                            section: 'Caching',
                            key: 'EnableAssemblyCache',
                            value: 'true',
                            reason: 'Fast startup',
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
      };
    });

    render(
      <App
        initialState={createInitialWorkspaceState()}
        requireRuntimeFn={mockRequireRuntime as never}
      />,
    );

    await user.click(screen.getByTestId('r2-open-ai-btn'));
    const drawer = screen.getByTestId('r2-ai-drawer');
    expect(drawer).toBeInTheDocument();
    expect(drawer.querySelector('nimi-model-pill[slot-id="mod_doctor"]')).not.toBeNull();

    // Populate prompt from sample chip
    await user.click(screen.getByTestId('r2-ai-sample-btn'));
    expect((screen.getByTestId('r2-ai-input') as HTMLTextAreaElement).value).toContain(
      'Risk of Rain 2',
    );

    // 1st attempt: runtime stream failure -> renders r2-ai-error, no fake save button
    await user.click(screen.getByTestId('r2-ai-generate-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('r2-ai-error')).toHaveTextContent('MODEL_UNAVAILABLE');
    });
    expect(screen.queryByTestId('r2-ai-save-btn')).not.toBeInTheDocument();

    // 2nd attempt: structured JSON recommendation -> save updates active profile & mod count
    await user.click(screen.getByTestId('r2-ai-generate-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('r2-ai-save-btn')).toBeInTheDocument();
    });

    await user.click(screen.getByTestId('r2-ai-save-btn'));
    expect(screen.getByTestId('r2-mod-count')).toHaveTextContent('10/11');
  });
});
