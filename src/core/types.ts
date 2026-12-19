export type GameId =
  | 'risk-of-rain-2'
  | 'lethal-company'
  | 'valheim'
  | 'hollow-knight';

export type ModCategory =
  | 'Framework'
  | 'Library'
  | 'Content'
  | 'QoL'
  | 'Multiplayer'
  | 'Visuals'
  | 'Audio'
  | 'Balance'
  | 'Utilities';

export type LoadTier = 'framework' | 'patcher' | 'library' | 'gameplay' | 'visuals';

export interface ModDependencySpec {
  readonly modId: string;
  readonly range: string; // e.g. "^5.4.2100", ">=1.2.3", "5.1.3"
}

export interface CatalogMod {
  readonly id: string; // Thunderstore package id e.g. "bbepis-BepInExPack"
  readonly gameId: GameId;
  readonly name: string;
  readonly author: string;
  readonly summary: string;
  readonly category: ModCategory;
  readonly tier: LoadTier;
  readonly tags: readonly string[];
  readonly latestVersion: string;
  readonly versions: readonly string[]; // descending SemVer order
  readonly downloads: number;
  readonly sizeKb: number;
  readonly updatedAt: string;
  readonly dependencies: readonly ModDependencySpec[];
  readonly conflictsWith: readonly string[];
  readonly defaultConfigFile?: string;
}

export interface GameDefinition {
  readonly id: GameId;
  readonly name: string;
  readonly shortName: string;
  readonly community: string;
  readonly modLoader: string;
  readonly exeName: string;
  readonly accent: string;
  readonly steamAppId: string;
}

export interface InstalledModEntry {
  readonly modId: string;
  readonly version: string;
  readonly enabled: boolean;
  readonly pinned: boolean;
  readonly installedAt: string;
}

export interface ModProfile {
  readonly id: string;
  readonly gameId: GameId;
  readonly name: string;
  readonly description: string;
  readonly mods: readonly InstalledModEntry[];
  readonly configs: Readonly<Record<string, string>>; // filename -> raw .cfg text
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type WorkspaceTab = 'mods' | 'profiles' | 'config';

export type ThemePreference = 'auto' | 'dark' | 'light';

export interface R2WorkspaceState {
  readonly version: 1;
  readonly activeGameId: GameId;
  readonly activeProfileIdByGame: Readonly<Record<GameId, string>>;
  readonly profiles: readonly ModProfile[];
  readonly theme: ThemePreference;
}

export type DiagnosticSeverity = 'error' | 'warning';

export type DiagnosticKind =
  | 'missing-dependency'
  | 'disabled-dependency'
  | 'version-mismatch'
  | 'conflict'
  | 'circular-dependency';

export interface ProfileDiagnostic {
  readonly id: string;
  readonly kind: DiagnosticKind;
  readonly severity: DiagnosticSeverity;
  readonly modId: string;
  readonly relatedModId?: string;
  readonly requiredRange?: string;
  readonly installedVersion?: string;
  readonly cyclePath?: readonly string[];
  readonly message: string;
}

export interface LoadOrderItem {
  readonly order: number;
  readonly modId: string;
  readonly name: string;
  readonly author: string;
  readonly version: string;
  readonly tier: LoadTier;
  readonly dependencyIds: readonly string[];
  readonly hasIssue: boolean;
}

export interface ResolutionResult {
  readonly diagnostics: readonly ProfileDiagnostic[];
  readonly loadOrder: readonly LoadOrderItem[];
  readonly missingCount: number;
  readonly versionMismatchCount: number;
  readonly conflictCount: number;
  readonly cycleCount: number;
  readonly healthy: boolean;
}
