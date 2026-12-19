export type CfgValueKind = 'boolean' | 'integer' | 'float' | 'enum' | 'string';

export interface CfgEntry {
  readonly key: string;
  readonly value: string;
  readonly defaultValue?: string;
  readonly settingType?: string;
  readonly kind: CfgValueKind;
  readonly description: string;
  readonly acceptableValues?: readonly string[];
  readonly range?: { readonly min: number; readonly max: number };
}

export interface CfgSection {
  readonly name: string;
  readonly entries: readonly CfgEntry[];
}

export interface ParsedCfgFile {
  readonly headerLines: readonly string[];
  readonly pluginName?: string;
  readonly pluginGuid?: string;
  readonly sections: readonly CfgSection[];
}

function inferKind(
  settingType: string | undefined,
  value: string,
  defaultValue: string | undefined,
  acceptableValues: readonly string[] | undefined,
  range: { readonly min: number; readonly max: number } | undefined,
): CfgValueKind {
  if (acceptableValues && acceptableValues.length > 0) {
    return 'enum';
  }
  const typeLower = (settingType ?? '').toLowerCase();
  if (typeLower.includes('bool')) return 'boolean';
  if (
    typeLower.includes('int') ||
    typeLower.includes('uint') ||
    typeLower.includes('byte') ||
    typeLower.includes('short') ||
    typeLower.includes('long')
  ) {
    return 'integer';
  }
  if (
    typeLower.includes('single') ||
    typeLower.includes('float') ||
    typeLower.includes('double') ||
    typeLower.includes('decimal')
  ) {
    return 'float';
  }

  const probe = (defaultValue ?? value).trim().toLowerCase();
  if (probe === 'true' || probe === 'false') return 'boolean';
  if (range) {
    if (Number.isInteger(range.min) && Number.isInteger(range.max) && /^-?\d+$/u.test(probe)) {
      return 'integer';
    }
    return 'float';
  }
  if (/^-?\d+$/u.test(probe)) return 'integer';
  if (/^-?\d+\.\d+$/u.test(probe)) return 'float';
  return 'string';
}

/**
 * Parses an authentic BepInEx `.cfg` INI file preserving header metadata,
 * `[Section]` groups, `##` description comments, `# Setting type:`,
 * `# Default value:`, `# Acceptable value range:`, and `# Acceptable values:`.
 */
export function parseBepInExCfg(rawText: string): ParsedCfgFile {
  const lines = rawText.replace(/\r\n/gu, '\n').split('\n');
  const headerLines: string[] = [];
  let pluginName: string | undefined;
  let pluginGuid: string | undefined;

  const sections: Array<{ name: string; entries: CfgEntry[] }> = [];
  let currentSection: { name: string; entries: CfgEntry[] } | null = null;

  let pendingDescription: string[] = [];
  let pendingType: string | undefined;
  let pendingDefault: string | undefined;
  let pendingAcceptable: string[] | undefined;
  let pendingRange: { min: number; max: number } | undefined;

  const resetPending = () => {
    pendingDescription = [];
    pendingType = undefined;
    pendingDefault = undefined;
    pendingAcceptable = undefined;
    pendingRange = undefined;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!currentSection) {
      if (line.startsWith('[') && line.endsWith(']') && line.length > 2) {
        currentSection = { name: line.slice(1, -1).trim(), entries: [] };
        sections.push(currentSection);
        resetPending();
      } else if (line.length > 0) {
        headerLines.push(rawLine);
        const createdMatch = /^##\s*Settings file was created by plugin\s+(.+)$/iu.exec(line);
        if (createdMatch?.[1]) pluginName = createdMatch[1].trim();
        const guidMatch = /^##\s*Plugin GUID:\s*(.+)$/iu.exec(line);
        if (guidMatch?.[1]) pluginGuid = guidMatch[1].trim();
      }
      continue;
    }

    if (!line) {
      continue;
    }

    if (line.startsWith('[') && line.endsWith(']') && line.length > 2) {
      currentSection = { name: line.slice(1, -1).trim(), entries: [] };
      sections.push(currentSection);
      resetPending();
      continue;
    }

    if (line.startsWith('##')) {
      pendingDescription.push(line.replace(/^##\s*/u, '').trim());
      continue;
    }

    if (line.startsWith('#')) {
      const typeMatch = /^#\s*Setting type:\s*(.+)$/iu.exec(line);
      if (typeMatch?.[1]) {
        pendingType = typeMatch[1].trim();
        continue;
      }

      const defaultMatch = /^#\s*Default value:\s*(.*)$/iu.exec(line);
      if (defaultMatch) {
        pendingDefault = (defaultMatch[1] ?? '').trim();
        continue;
      }

      const rangeMatch =
        /^#\s*Acceptable value range:\s*From\s+(-?\d+(?:\.\d+)?)\s+to\s+(-?\d+(?:\.\d+)?)$/iu.exec(
          line,
        );
      if (rangeMatch?.[1] && rangeMatch[2]) {
        const min = Number.parseFloat(rangeMatch[1]);
        const max = Number.parseFloat(rangeMatch[2]);
        if (Number.isFinite(min) && Number.isFinite(max) && max >= min) {
          pendingRange = { min, max };
        }
        continue;
      }

      const valuesMatch = /^#\s*Acceptable values:\s*(.+)$/iu.exec(line);
      if (valuesMatch?.[1]) {
        pendingAcceptable = valuesMatch[1]
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean);
        continue;
      }
      continue;
    }

    const eqIdx = rawLine.indexOf('=');
    if (eqIdx > 0) {
      const key = rawLine.slice(0, eqIdx).trim();
      const value = rawLine.slice(eqIdx + 1).trim();
      const kind = inferKind(
        pendingType,
        value,
        pendingDefault,
        pendingAcceptable,
        pendingRange,
      );
      currentSection.entries.push({
        key,
        value,
        ...(pendingDefault !== undefined ? { defaultValue: pendingDefault } : {}),
        ...(pendingType ? { settingType: pendingType } : {}),
        kind,
        description: pendingDescription.join(' '),
        ...(pendingAcceptable ? { acceptableValues: pendingAcceptable } : {}),
        ...(pendingRange ? { range: pendingRange } : {}),
      });
      resetPending();
    }
  }

  return {
    headerLines,
    ...(pluginName ? { pluginName } : {}),
    ...(pluginGuid ? { pluginGuid } : {}),
    sections,
  };
}

/**
 * Serializes a structured BepInEx `.cfg` model back to authentic INI text.
 */
export function serializeBepInExCfg(parsed: ParsedCfgFile): string {
  const out: string[] = [];

  if (parsed.headerLines.length > 0) {
    out.push(...parsed.headerLines, '');
  }

  for (let sIdx = 0; sIdx < parsed.sections.length; sIdx += 1) {
    const section = parsed.sections[sIdx]!;
    out.push(`[${section.name}]`, '');

    for (const entry of section.entries) {
      if (entry.description) {
        out.push(`## ${entry.description}`);
      }
      if (entry.settingType) {
        out.push(`# Setting type: ${entry.settingType}`);
      }
      if (entry.defaultValue !== undefined) {
        out.push(`# Default value: ${entry.defaultValue}`);
      }
      if (entry.range) {
        out.push(`# Acceptable value range: From ${entry.range.min} to ${entry.range.max}`);
      }
      if (entry.acceptableValues && entry.acceptableValues.length > 0) {
        out.push(`# Acceptable values: ${entry.acceptableValues.join(', ')}`);
      }
      out.push(`${entry.key} = ${entry.value}`, '');
    }
  }

  return `${out.join('\n').trimEnd()}\n`;
}

/**
 * Updates a single `section` + `key` value inside a raw `.cfg` string.
 * If the section or key does not exist yet, appends it cleanly.
 */
export function updateBepInExCfgValue(
  rawText: string,
  sectionName: string,
  key: string,
  nextValue: string,
): string {
  const parsed = parseBepInExCfg(rawText);
  let sectionFound = false;
  let keyFound = false;

  const nextSections: CfgSection[] = parsed.sections.map((section) => {
    if (section.name.toLowerCase() !== sectionName.toLowerCase()) {
      return section;
    }
    sectionFound = true;
    const nextEntries = section.entries.map((entry) => {
      if (entry.key.toLowerCase() !== key.toLowerCase()) {
        return entry;
      }
      keyFound = true;
      return { ...entry, value: nextValue };
    });

    if (!keyFound) {
      keyFound = true;
      nextEntries.push({
        key,
        value: nextValue,
        defaultValue: nextValue,
        kind: inferKind(undefined, nextValue, nextValue, undefined, undefined),
        description: 'Added via r2modmanPlus Config Workbench.',
      });
    }

    return { ...section, entries: nextEntries };
  });

  if (!sectionFound) {
    nextSections.push({
      name: sectionName,
      entries: [
        {
          key,
          value: nextValue,
          defaultValue: nextValue,
          kind: inferKind(undefined, nextValue, nextValue, undefined, undefined),
          description: 'Added via r2modmanPlus Config Workbench.',
        },
      ],
    });
  }

  return serializeBepInExCfg({
    ...parsed,
    sections: nextSections,
  });
}

/**
 * Resets a single key or all keys in a `.cfg` file back to their `# Default value`.
 */
export function resetBepInExCfgDefaults(
  rawText: string,
  target?: { readonly section: string; readonly key: string },
): string {
  const parsed = parseBepInExCfg(rawText);
  const nextSections: CfgSection[] = parsed.sections.map((section) => {
    if (target && section.name !== target.section) return section;
    return {
      ...section,
      entries: section.entries.map((entry) => {
        if (target && entry.key !== target.key) return entry;
        if (entry.defaultValue === undefined) return entry;
        return { ...entry, value: entry.defaultValue };
      }),
    };
  });

  return serializeBepInExCfg({
    ...parsed,
    sections: nextSections,
  });
}

export function countModifiedCfgKeys(rawText: string): number {
  const parsed = parseBepInExCfg(rawText);
  let count = 0;
  for (const section of parsed.sections) {
    for (const entry of section.entries) {
      if (
        entry.defaultValue !== undefined &&
        entry.value.trim().toLowerCase() !== entry.defaultValue.trim().toLowerCase()
      ) {
        count += 1;
      }
    }
  }
  return count;
}
