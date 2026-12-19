import { describe, expect, it } from 'vitest';
import {
  countModifiedCfgKeys,
  parseBepInExCfg,
  resetBepInExCfgDefaults,
  serializeBepInExCfg,
  updateBepInExCfgValue,
} from '@/core/bepinex-cfg';
import { ROR2_LOOKINGGLASS_CFG } from '@/core/catalog';

describe('BepInEx .cfg INI parser and serializer', () => {
  it('parses plugin metadata, sections, types, defaults, ranges, and enums', () => {
    const parsed = parseBepInExCfg(ROR2_LOOKINGGLASS_CFG);
    expect(parsed.pluginGuid).toBe('droppod.lookingglass');
    expect(parsed.pluginName).toBe('LookingGlass v1.11.4');
    expect(parsed.sections).toHaveLength(2);

    const stats = parsed.sections[0]!;
    expect(stats.name).toBe('Stats Display');
    const boolEntry = stats.entries.find((e) => e.key === 'StatsDisplay');
    const floatEntry = stats.entries.find((e) => e.key === 'FontSizeMultiplier');
    const intEntry = stats.entries.find((e) => e.key === 'StatsUpdateIntervalMs');
    expect(boolEntry?.kind).toBe('boolean');
    expect(floatEntry?.kind).toBe('float');
    expect(floatEntry?.range).toEqual({ min: 0.6, max: 2.0 });
    expect(intEntry?.kind).toBe('integer');
    expect(intEntry?.range).toEqual({ min: 50, max: 500 });

    const command = parsed.sections[1]!;
    const enumEntry = command.entries.find((e) => e.key === 'CommandSortMode');
    expect(enumEntry?.kind).toBe('enum');
    expect(enumEntry?.acceptableValues).toEqual([
      'Vanilla',
      'Alphabetical',
      'StackCount',
      'Tier',
    ]);
  });

  it('updates values, counts modified keys, resets defaults, and round-trips cleanly', () => {
    expect(countModifiedCfgKeys(ROR2_LOOKINGGLASS_CFG)).toBe(2);

    const updated = updateBepInExCfgValue(
      ROR2_LOOKINGGLASS_CFG,
      'Stats Display',
      'StatsDisplay',
      'false',
    );
    expect(countModifiedCfgKeys(updated)).toBe(3);

    const reparsed = parseBepInExCfg(updated);
    const entry = reparsed.sections[0]!.entries.find((e) => e.key === 'StatsDisplay');
    expect(entry?.value).toBe('false');

    const singleReset = resetBepInExCfgDefaults(updated, {
      section: 'Stats Display',
      key: 'StatsDisplay',
    });
    expect(countModifiedCfgKeys(singleReset)).toBe(2);

    const fullReset = resetBepInExCfgDefaults(updated);
    expect(countModifiedCfgKeys(fullReset)).toBe(0);

    const serialized = serializeBepInExCfg(parseBepInExCfg(fullReset));
    expect(serialized).toContain('## Plugin GUID: droppod.lookingglass');
    expect(serialized).toContain('[Command Menu]');
    expect(serialized).toContain('CommandSortMode = Alphabetical');
  });

  it('appends new section/key cleanly when applying AI config patches', () => {
    const next = updateBepInExCfgValue('', 'Network', 'TickRate', '60');
    const parsed = parseBepInExCfg(next);
    expect(parsed.sections).toHaveLength(1);
    expect(parsed.sections[0]!.name).toBe('Network');
    expect(parsed.sections[0]!.entries[0]!.key).toBe('TickRate');
    expect(parsed.sections[0]!.entries[0]!.value).toBe('60');
  });
});
