import { useEffect, useMemo, useState, type FC } from 'react';
import {
  Code2,
  Download,
  FileCode2,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import {
  countModifiedCfgKeys,
  parseBepInExCfg,
  resetBepInExCfgDefaults,
  updateBepInExCfgValue,
  type CfgEntry,
} from '@/core/bepinex-cfg';
import type { ModProfile } from '@/core/types';

interface ConfigEditorViewProps {
  readonly profile: ModProfile;
  readonly onUpdateConfigFile: (fileName: string, nextRawText: string) => void;
}

export const ConfigEditorView: FC<ConfigEditorViewProps> = ({
  profile,
  onUpdateConfigFile,
}) => {
  const fileNames = useMemo(
    () => Object.keys(profile.configs).sort((a, b) => a.localeCompare(b)),
    [profile.configs],
  );
  const [selectedFile, setSelectedFile] = useState<string>(fileNames[0] ?? '');
  const [sectionSearch, setSectionSearch] = useState('');
  const [viewMode, setViewMode] = useState<'structured' | 'raw'>('structured');

  useEffect(() => {
    if (!selectedFile || !profile.configs[selectedFile]) {
      setSelectedFile(fileNames[0] ?? '');
    }
  }, [fileNames, profile.configs, selectedFile]);

  const rawText = selectedFile ? (profile.configs[selectedFile] ?? '') : '';
  const parsed = useMemo(() => parseBepInExCfg(rawText), [rawText]);

  const filteredSections = useMemo(() => {
    const needle = sectionSearch.trim().toLowerCase();
    if (!needle) return parsed.sections;
    return parsed.sections
      .map((section) => {
        if (section.name.toLowerCase().includes(needle)) return section;
        const matchingEntries = section.entries.filter(
          (entry) =>
            entry.key.toLowerCase().includes(needle) ||
            entry.description.toLowerCase().includes(needle) ||
            entry.value.toLowerCase().includes(needle),
        );
        return { ...section, entries: matchingEntries };
      })
      .filter((section) => section.entries.length > 0);
  }, [parsed.sections, sectionSearch]);

  const handleEntryChange = (sectionName: string, key: string, nextVal: string) => {
    if (!selectedFile) return;
    const updated = updateBepInExCfgValue(rawText, sectionName, key, nextVal);
    onUpdateConfigFile(selectedFile, updated);
  };

  const handleResetKey = (sectionName: string, key: string) => {
    if (!selectedFile) return;
    const updated = resetBepInExCfgDefaults(rawText, { section: sectionName, key });
    onUpdateConfigFile(selectedFile, updated);
  };

  const handleResetAll = () => {
    if (!selectedFile) return;
    const updated = resetBepInExCfgDefaults(rawText);
    onUpdateConfigFile(selectedFile, updated);
  };

  const handleDownloadCfg = () => {
    if (!selectedFile) return;
    const blob = new Blob([rawText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = selectedFile;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderControl = (sectionName: string, entry: CfgEntry) => {
    const controlId = `cfg-${sectionName}-${entry.key}`.replace(/[^a-z0-9_-]/giu, '_');

    if (entry.kind === 'boolean') {
      const checked = entry.value.trim().toLowerCase() === 'true';
      return (
        <div className="flex items-center gap-2.5">
          <button
            id={controlId}
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={`${sectionName} ${entry.key}`}
            onClick={() => handleEntryChange(sectionName, entry.key, checked ? 'false' : 'true')}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
              checked ? 'bg-emerald-500' : 'bg-[var(--r2-border-strong)]'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                checked ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
          <span className="r2-mono text-xs text-[var(--r2-text-muted)]">
            {checked ? 'true' : 'false'}
          </span>
        </div>
      );
    }

    if (entry.kind === 'enum' && entry.acceptableValues && entry.acceptableValues.length > 0) {
      return (
        <select
          id={controlId}
          aria-label={`${sectionName} ${entry.key}`}
          value={entry.value}
          onChange={(e) => handleEntryChange(sectionName, entry.key, e.target.value)}
          className="r2-input r2-mono min-w-[180px] px-2.5 py-1.5 text-xs"
        >
          {entry.acceptableValues.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      );
    }

    if ((entry.kind === 'float' || entry.kind === 'integer') && entry.range) {
      const numericVal = Number.parseFloat(entry.value);
      const safeVal = Number.isFinite(numericVal) ? numericVal : entry.range.min;
      const step = entry.kind === 'integer' ? 1 : 0.05;
      return (
        <div className="flex flex-wrap items-center gap-3">
          <input
            id={controlId}
            type="range"
            aria-label={`${sectionName} ${entry.key} slider`}
            min={entry.range.min}
            max={entry.range.max}
            step={step}
            value={Math.min(entry.range.max, Math.max(entry.range.min, safeVal))}
            onChange={(e) => handleEntryChange(sectionName, entry.key, e.target.value)}
            className="h-1.5 w-36 accent-emerald-500"
          />
          <input
            type="number"
            aria-label={`${sectionName} ${entry.key}`}
            min={entry.range.min}
            max={entry.range.max}
            step={step}
            value={entry.value}
            onChange={(e) => handleEntryChange(sectionName, entry.key, e.target.value)}
            className="r2-input r2-mono w-24 px-2 py-1 text-right text-xs"
          />
          <span className="r2-mono text-[11px] text-[var(--r2-text-soft)]">
            [{entry.range.min}..{entry.range.max}]
          </span>
        </div>
      );
    }

    if (entry.kind === 'integer' || entry.kind === 'float') {
      return (
        <input
          id={controlId}
          type="number"
          aria-label={`${sectionName} ${entry.key}`}
          step={entry.kind === 'integer' ? 1 : 0.1}
          value={entry.value}
          onChange={(e) => handleEntryChange(sectionName, entry.key, e.target.value)}
          className="r2-input r2-mono w-32 px-2.5 py-1.5 text-xs"
        />
      );
    }

    return (
      <input
        id={controlId}
        type="text"
        aria-label={`${sectionName} ${entry.key}`}
        value={entry.value}
        onChange={(e) => handleEntryChange(sectionName, entry.key, e.target.value)}
        className="r2-input r2-mono min-w-[220px] px-2.5 py-1.5 text-xs"
      />
    );
  };

  if (fileNames.length === 0) {
    return (
      <div className="r2-card flex h-full flex-col items-center justify-center gap-2 p-8 text-center">
        <FileCode2 className="h-8 w-8 text-[var(--r2-text-soft)]" />
        <p className="text-sm font-medium">No BepInEx .cfg files in this profile yet.</p>
      </div>
    );
  }

  return (
    <div className="grid h-full gap-4 overflow-hidden lg:grid-cols-[250px_1fr]">
      {/* Config File Picker Sidebar */}
      <aside className="r2-card flex flex-col gap-2 overflow-y-auto p-3">
        <div className="px-1 text-xs font-semibold uppercase tracking-wider text-[var(--r2-text-soft)]">
          BepInEx/config ({fileNames.length})
        </div>
        {fileNames.map((fileName) => {
          const modified = countModifiedCfgKeys(profile.configs[fileName] ?? '');
          const isSelected = fileName === selectedFile;
          return (
            <button
              key={fileName}
              type="button"
              onClick={() => setSelectedFile(fileName)}
              className={`flex flex-col items-start gap-1 rounded-lg border px-2.5 py-2 text-left transition ${
                isSelected
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-[var(--r2-text)]'
                  : 'border-transparent bg-[var(--r2-surface-subtle)] text-[var(--r2-text-muted)] hover:border-[var(--r2-border-strong)] hover:text-[var(--r2-text)]'
              }`}
            >
              <span className="r2-mono w-full truncate text-xs font-semibold">{fileName}</span>
              <span className="text-[11px] text-[var(--r2-text-soft)]">
                {modified > 0 ? `${modified} modified` : 'Default values'}
              </span>
            </button>
          );
        })}
      </aside>

      {/* Active .cfg Editor Panel */}
      <section className="r2-card flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--r2-border)] px-4 py-3">
          <div className="min-w-0">
            <h2 className="r2-mono truncate text-sm font-semibold">{selectedFile}</h2>
            {parsed.pluginGuid && (
              <p className="r2-mono text-[11px] text-[var(--r2-text-soft)]">
                GUID: {parsed.pluginGuid}
                {parsed.pluginName ? ` · ${parsed.pluginName}` : ''}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--r2-text-soft)]" />
              <input
                type="text"
                value={sectionSearch}
                onChange={(e) => setSectionSearch(e.target.value)}
                placeholder="Filter sections or keys..."
                aria-label="Filter config sections"
                className="r2-input py-1 pl-8 pr-2.5 text-xs"
              />
            </div>

            <div
              className="inline-flex rounded-lg p-0.5"
              style={{ backgroundColor: 'var(--r2-bg-deep)', border: '1px solid var(--r2-border)' }}
            >
              <button
                type="button"
                onClick={() => setViewMode('structured')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                  viewMode === 'structured'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-[var(--r2-text-muted)]'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" /> Form
              </button>
              <button
                type="button"
                onClick={() => setViewMode('raw')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                  viewMode === 'raw'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-[var(--r2-text-muted)]'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" /> Raw .cfg
              </button>
            </div>

            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--r2-border-strong)] px-2.5 py-1 text-xs font-medium text-[var(--r2-text-muted)] transition hover:border-amber-500/50 hover:text-amber-300"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Defaults
            </button>

            <button
              type="button"
              onClick={handleDownloadCfg}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-emerald-500"
            >
              <Download className="h-3.5 w-3.5" /> Download .cfg
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {viewMode === 'raw' ? (
            <textarea
              value={rawText}
              onChange={(e) => onUpdateConfigFile(selectedFile, e.target.value)}
              aria-label="Raw BepInEx config text"
              className="r2-input r2-mono h-full min-h-[380px] w-full resize-none p-3 text-xs leading-relaxed"
              spellCheck={false}
            />
          ) : filteredSections.length === 0 ? (
            <p className="py-10 text-center text-xs text-[var(--r2-text-muted)]">
              No configuration sections or keys match &ldquo;{sectionSearch}&rdquo;.
            </p>
          ) : (
            <div className="space-y-4">
              {filteredSections.map((section) => (
                <div
                  key={section.name}
                  className="rounded-xl border border-[var(--r2-border)] bg-[var(--r2-surface-subtle)] p-3.5"
                >
                  <h3 className="r2-mono mb-3 border-b border-[var(--r2-border)] pb-1.5 text-xs font-bold uppercase tracking-wider text-teal-300">
                    [{section.name}]
                  </h3>
                  <div className="space-y-3">
                    {section.entries.map((entry) => {
                      const isModified =
                        entry.defaultValue !== undefined &&
                        entry.value.trim().toLowerCase() !==
                          entry.defaultValue.trim().toLowerCase();

                      return (
                        <div
                          key={`${section.name}-${entry.key}`}
                          className="flex flex-col justify-between gap-2 rounded-lg border border-[var(--r2-border)] bg-[var(--r2-surface)] p-3 sm:flex-row sm:items-center"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="r2-mono text-xs font-semibold text-[var(--r2-text)]">
                                {entry.key}
                              </span>
                              <span className="r2-mono rounded bg-[var(--r2-bg-deep)] px-1.5 py-0.5 text-[10px] text-[var(--r2-text-soft)]">
                                {entry.settingType ?? entry.kind}
                              </span>
                              {isModified && (
                                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                                  Modified (default: {entry.defaultValue})
                                </span>
                              )}
                            </div>
                            {entry.description && (
                              <p className="text-xs text-[var(--r2-text-muted)]">
                                {entry.description}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {renderControl(section.name, entry)}
                            {isModified && (
                              <button
                                type="button"
                                onClick={() => handleResetKey(section.name, entry.key)}
                                title="Reset key to default"
                                aria-label={`Reset ${entry.key}`}
                                className="rounded p-1.5 text-[var(--r2-text-soft)] hover:bg-[var(--r2-surface-hover)] hover:text-amber-300"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
