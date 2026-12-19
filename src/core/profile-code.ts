import { parseSemVer } from './resolver';
import type { CatalogMod, GameId, InstalledModEntry, ModProfile } from './types';

export const R2Z_CODE_PREFIX = 'r2z1:';

export interface R2zManifestMod {
  readonly name: string; // Thunderstore package id e.g. bbepis-BepInExPack
  readonly version: {
    readonly major: number;
    readonly minor: number;
    readonly patch: number;
  };
  readonly enabled: boolean;
  readonly pinned?: boolean;
}

export interface R2zProfileManifest {
  readonly exportFormatVersion: 2;
  readonly profileName: string;
  readonly gameId: GameId;
  readonly description?: string;
  readonly mods: readonly R2zManifestMod[];
  readonly configs?: Readonly<Record<string, string>>;
}

function toBase64Url(utf8: string): string {
  const bytes = new TextEncoder().encode(utf8);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/gu, '-').replace(/\//gu, '_').replace(/=+$/u, '');
}

function fromBase64Url(encoded: string): string {
  const normalized = encoded.replace(/-/gu, '+').replace(/_/gu, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function buildR2zManifest(profile: ModProfile): R2zProfileManifest {
  return {
    exportFormatVersion: 2,
    profileName: profile.name,
    gameId: profile.gameId,
    ...(profile.description ? { description: profile.description } : {}),
    mods: profile.mods.map((mod) => {
      const sv = parseSemVer(mod.version) ?? { major: 1, minor: 0, patch: 0 };
      return {
        name: mod.modId,
        version: { major: sv.major, minor: sv.minor, patch: sv.patch },
        enabled: mod.enabled,
        ...(mod.pinned ? { pinned: true } : {}),
      };
    }),
    ...(Object.keys(profile.configs).length > 0 ? { configs: { ...profile.configs } } : {}),
  };
}

/**
 * Encodes a profile into a compact shareable `r2z1:` Base64 Thunderstore profile code.
 */
export function encodeProfileCode(profile: ModProfile): string {
  const manifest = buildR2zManifest(profile);
  return `${R2Z_CODE_PREFIX}${toBase64Url(JSON.stringify(manifest))}`;
}

export function exportProfileJson(profile: ModProfile): string {
  return JSON.stringify(buildR2zManifest(profile), null, 2);
}

export interface DecodedProfileImport {
  readonly profile: ModProfile;
  readonly importedModCount: number;
  readonly importedConfigCount: number;
  readonly unknownModIds: readonly string[];
}

const VALID_GAMES: ReadonlySet<string> = new Set([
  'risk-of-rain-2',
  'lethal-company',
  'valheim',
  'hollow-knight',
]);

/**
 * Decodes either an `r2z1:` Base64 profile code, raw Base64 JSON, or plain JSON `.r2z`
 * Thunderstore profile manifest into a validated `ModProfile`.
 */
export function decodeProfileImport(
  rawInput: string,
  options: {
    readonly fallbackGameId: GameId;
    readonly catalogById: ReadonlyMap<string, CatalogMod>;
    readonly createId?: () => string;
  },
):
  | { readonly ok: true; readonly result: DecodedProfileImport }
  | { readonly ok: false; readonly error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Paste an r2z1: profile code or JSON .r2z manifest to import.' };
  }

  let jsonText = trimmed;
  if (trimmed.startsWith(R2Z_CODE_PREFIX)) {
    try {
      jsonText = fromBase64Url(trimmed.slice(R2Z_CODE_PREFIX.length).trim());
    } catch {
      return { ok: false, error: 'Invalid r2z1: Base64 profile code — unable to decode.' };
    }
  } else if (!trimmed.startsWith('{')) {
    try {
      jsonText = fromBase64Url(trimmed);
    } catch {
      return {
        ok: false,
        error: 'Unrecognized profile format. Expected an r2z1: code or JSON manifest.',
      };
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'Profile payload is not valid JSON.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Profile manifest must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  const rawName =
    typeof obj.profileName === 'string' && obj.profileName.trim()
      ? obj.profileName.trim()
      : typeof obj.name === 'string' && obj.name.trim()
        ? obj.name.trim()
        : '';

  if (!rawName) {
    return { ok: false, error: 'Profile manifest is missing `profileName`.' };
  }

  const gameId: GameId =
    typeof obj.gameId === 'string' && VALID_GAMES.has(obj.gameId)
      ? (obj.gameId as GameId)
      : options.fallbackGameId;

  if (!Array.isArray(obj.mods)) {
    return { ok: false, error: 'Profile manifest must contain a `mods` array.' };
  }

  const now = new Date().toISOString();
  const seen = new Set<string>();
  const mods: InstalledModEntry[] = [];
  const unknownModIds: string[] = [];

  for (const row of obj.mods) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    const rec = row as Record<string, unknown>;
    const modId =
      typeof rec.name === 'string' && rec.name.trim()
        ? rec.name.trim()
        : typeof rec.modId === 'string' && rec.modId.trim()
          ? rec.modId.trim()
          : '';
    if (!modId || seen.has(modId)) continue;
    seen.add(modId);

    const catalogEntry = options.catalogById.get(modId);
    if (!catalogEntry) {
      unknownModIds.push(modId);
    }

    let version = catalogEntry?.latestVersion ?? '1.0.0';
    if (typeof rec.version === 'string' && parseSemVer(rec.version)) {
      version = rec.version.trim();
    } else if (rec.version && typeof rec.version === 'object' && !Array.isArray(rec.version)) {
      const v = rec.version as Record<string, unknown>;
      const major = Number(v.major ?? 1);
      const minor = Number(v.minor ?? 0);
      const patch = Number(v.patch ?? 0);
      if (Number.isFinite(major) && Number.isFinite(minor) && Number.isFinite(patch)) {
        version = `${Math.max(0, Math.floor(major))}.${Math.max(0, Math.floor(minor))}.${Math.max(0, Math.floor(patch))}`;
      }
    }

    const enabled = typeof rec.enabled === 'boolean' ? rec.enabled : true;
    const pinned =
      typeof rec.pinned === 'boolean'
        ? rec.pinned
        : Boolean(catalogEntry && version !== catalogEntry.latestVersion);

    mods.push({
      modId,
      version,
      enabled,
      pinned,
      installedAt: now,
    });
  }

  const configs: Record<string, string> = {};
  if (obj.configs && typeof obj.configs === 'object' && !Array.isArray(obj.configs)) {
    for (const [fileName, content] of Object.entries(obj.configs as Record<string, unknown>)) {
      const cleanName = fileName.trim();
      if (cleanName && typeof content === 'string') {
        configs[cleanName] = content;
      }
    }
  }

  const profileId =
    options.createId?.() ??
    `prof-${gameId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const profile: ModProfile = {
    id: profileId,
    gameId,
    name: rawName,
    description:
      typeof obj.description === 'string' && obj.description.trim()
        ? obj.description.trim()
        : `Imported Thunderstore .r2z profile (${mods.length} mods)`,
    mods,
    configs,
    createdAt: now,
    updatedAt: now,
  };

  return {
    ok: true,
    result: {
      profile,
      importedModCount: mods.length,
      importedConfigCount: Object.keys(configs).length,
      unknownModIds,
    },
  };
}
