import type {
  CatalogMod,
  GameDefinition,
  GameId,
  ModProfile,
  R2WorkspaceState,
} from './types';

export const GAMES: readonly GameDefinition[] = Object.freeze([
  {
    id: 'risk-of-rain-2',
    name: 'Risk of Rain 2',
    shortName: 'RoR2',
    community: 'riskofrain2',
    modLoader: 'BepInEx 5.4 (Mono)',
    exeName: 'Risk of Rain 2.exe',
    accent: '#10b981',
    steamAppId: '632360',
  },
  {
    id: 'lethal-company',
    name: 'Lethal Company',
    shortName: 'LC',
    community: 'lethal-company',
    modLoader: 'BepInEx 5.4 (Mono)',
    exeName: 'Lethal Company.exe',
    accent: '#f59e0b',
    steamAppId: '1966720',
  },
  {
    id: 'valheim',
    name: 'Valheim',
    shortName: 'Valheim',
    community: 'valheim',
    modLoader: 'BepInEx 5.4 (Mono)',
    exeName: 'valheim.exe',
    accent: '#14b8a6',
    steamAppId: '892970',
  },
  {
    id: 'hollow-knight',
    name: 'Hollow Knight',
    shortName: 'HK',
    community: 'hollow-knight',
    modLoader: 'BepInEx 5.4 / Satchel',
    exeName: 'hollow_knight.exe',
    accent: '#38bdf8',
    steamAppId: '367520',
  },
]);

export const MOD_CATALOG: readonly CatalogMod[] = Object.freeze([
  // ======================= RISK OF RAIN 2 =======================
  {
    id: 'bbepis-BepInExPack',
    gameId: 'risk-of-rain-2',
    name: 'BepInExPack',
    author: 'bbepis',
    summary: 'Unified BepInEx 5.4 plugin framework and Doorstop preloader configured for Risk of Rain 2.',
    category: 'Framework',
    tier: 'framework',
    tags: ['bepinex', 'core', 'loader'],
    latestVersion: '5.4.2117',
    versions: ['5.4.2117', '5.4.2115', '5.4.2108', '5.4.1905'],
    downloads: 18_420_000,
    sizeKb: 1420,
    updatedAt: '2026-08-12',
    dependencies: [],
    conflictsWith: [],
    defaultConfigFile: 'BepInEx.cfg',
  },
  {
    id: 'RiskofThunder-HookGenPatcher',
    gameId: 'risk-of-rain-2',
    name: 'HookGenPatcher',
    author: 'RiskofThunder',
    summary: 'Generates MonoMod MMHOOK assemblies at preloader startup for clean runtime method hooking.',
    category: 'Framework',
    tier: 'patcher',
    tags: ['mmhook', 'patcher', 'preloader'],
    latestVersion: '1.2.5',
    versions: ['1.2.5', '1.2.3', '1.2.1'],
    downloads: 14_110_000,
    sizeKb: 640,
    updatedAt: '2026-07-04',
    dependencies: [{ modId: 'bbepis-BepInExPack', range: '^5.4.2100' }],
    conflictsWith: [],
  },
  {
    id: 'RiskofThunder-R2API_Core',
    gameId: 'risk-of-rain-2',
    name: 'R2API_Core',
    author: 'RiskofThunder',
    summary: 'Modular Risk of Rain 2 community API core powering custom items, survivors, and hooks.',
    category: 'Library',
    tier: 'library',
    tags: ['api', 'r2api', 'library'],
    latestVersion: '5.1.3',
    versions: ['5.1.3', '5.1.1', '5.0.11'],
    downloads: 12_980_000,
    sizeKb: 310,
    updatedAt: '2026-09-01',
    dependencies: [
      { modId: 'bbepis-BepInExPack', range: '^5.4.2100' },
      { modId: 'RiskofThunder-HookGenPatcher', range: '^1.2.3' },
    ],
    conflictsWith: [],
  },
  {
    id: 'RiskofThunder-R2API_Items',
    gameId: 'risk-of-rain-2',
    name: 'R2API_Items',
    author: 'RiskofThunder',
    summary: 'Submodule providing ItemAPI and EquipmentAPI registration with custom display rules.',
    category: 'Library',
    tier: 'library',
    tags: ['r2api', 'items', 'library'],
    latestVersion: '1.0.4',
    versions: ['1.0.4', '1.0.3', '1.0.1'],
    downloads: 8_760_000,
    sizeKb: 185,
    updatedAt: '2026-08-19',
    dependencies: [{ modId: 'RiskofThunder-R2API_Core', range: '^5.1.0' }],
    conflictsWith: [],
  },
  {
    id: 'RiskofThunder-R2API_RecalculateStats',
    gameId: 'risk-of-rain-2',
    name: 'R2API_RecalculateStats',
    author: 'RiskofThunder',
    summary: 'Safe event-driven character stat recalculation hooks preventing IL patch collisions.',
    category: 'Library',
    tier: 'library',
    tags: ['r2api', 'stats', 'library'],
    latestVersion: '1.4.2',
    versions: ['1.4.2', '1.4.0', '1.3.0'],
    downloads: 7_910_000,
    sizeKb: 140,
    updatedAt: '2026-08-22',
    dependencies: [{ modId: 'RiskofThunder-R2API_Core', range: '^5.1.0' }],
    conflictsWith: [],
  },
  {
    id: 'Rune580-Risk_Of_Options',
    gameId: 'risk-of-rain-2',
    name: 'Risk_Of_Options',
    author: 'Rune580',
    summary: 'In-game live configuration menu allowing players to tweak BepInEx settings without restarting.',
    category: 'QoL',
    tier: 'library',
    tags: ['config', 'ui', 'qol'],
    latestVersion: '2.8.2',
    versions: ['2.8.2', '2.8.0', '2.7.1'],
    downloads: 9_650_000,
    sizeKb: 520,
    updatedAt: '2026-09-10',
    dependencies: [{ modId: 'bbepis-BepInExPack', range: '^5.4.2100' }],
    conflictsWith: [],
    defaultConfigFile: 'com.rune580.riskofoptions.cfg',
  },
  {
    id: 'LookingGlass-LookingGlass',
    gameId: 'risk-of-rain-2',
    name: 'LookingGlass',
    author: 'DropPod',
    summary: 'Modern HUD stat tracker, full item descriptions, DPS meters, and command menu sorting.',
    category: 'QoL',
    tier: 'gameplay',
    tags: ['hud', 'stats', 'qol', 'ui'],
    latestVersion: '1.11.4',
    versions: ['1.11.4', '1.11.0', '1.10.2'],
    downloads: 6_240_000,
    sizeKb: 490,
    updatedAt: '2026-09-15',
    dependencies: [
      { modId: 'RiskofThunder-R2API_Core', range: '^5.1.0' },
      { modId: 'Rune580-Risk_Of_Options', range: '^2.8.0' },
    ],
    conflictsWith: ['XoXFaby-BetterUI'],
    defaultConfigFile: 'droppod.lookingglass.cfg',
  },
  {
    id: 'XoXFaby-BetterUI',
    gameId: 'risk-of-rain-2',
    name: 'BetterUI',
    author: 'XoXFaby',
    summary: 'Legacy HUD overhaul adding proc coefficients, buff timers, and expanded stat panels.',
    category: 'QoL',
    tier: 'gameplay',
    tags: ['hud', 'legacy', 'stats'],
    latestVersion: '2.6.9',
    versions: ['2.6.9', '2.6.5', '2.5.4'],
    downloads: 4_120_000,
    sizeKb: 615,
    updatedAt: '2025-11-08',
    dependencies: [{ modId: 'RiskofThunder-R2API_Core', range: '^5.1.0' }],
    conflictsWith: ['LookingGlass-LookingGlass'],
  },
  {
    id: 'TeamMoonstorm-Starstorm2',
    gameId: 'risk-of-rain-2',
    name: 'Starstorm2',
    author: 'TeamMoonstorm',
    summary: 'Expansion-scale content pack with new survivors, storm weather events, relics, and items.',
    category: 'Content',
    tier: 'gameplay',
    tags: ['survivors', 'items', 'expansion'],
    latestVersion: '0.6.14',
    versions: ['0.6.14', '0.6.12', '0.6.8'],
    downloads: 5_480_000,
    sizeKb: 42_500,
    updatedAt: '2026-09-18',
    dependencies: [
      { modId: 'RiskofThunder-R2API_Items', range: '^1.0.3' },
      { modId: 'RiskofThunder-R2API_RecalculateStats', range: '^1.4.0' },
      { modId: 'Rune580-Risk_Of_Options', range: '^2.8.0' },
    ],
    conflictsWith: ['LegacyTeam-ClassicBalancePack'],
    defaultConfigFile: 'com.teammoonstorm.starstorm2.cfg',
  },
  {
    id: 'FunkFrog_and_Sipondo-ShareSuite',
    gameId: 'risk-of-rain-2',
    name: 'ShareSuite',
    author: 'FunkFrog_and_Sipondo',
    summary: 'Co-op item and money sharing across all squad members with customizable tier rules.',
    category: 'Multiplayer',
    tier: 'gameplay',
    tags: ['coop', 'multiplayer', 'loot'],
    latestVersion: '2.8.1',
    versions: ['2.8.1', '2.8.0', '2.7.4'],
    downloads: 7_310_000,
    sizeKb: 270,
    updatedAt: '2026-08-29',
    dependencies: [
      { modId: 'RiskofThunder-R2API_Core', range: '^5.1.0' },
      { modId: 'Rune580-Risk_Of_Options', range: '^2.8.0' },
    ],
    conflictsWith: [],
    defaultConfigFile: 'com.funkfrog_sipondo.sharesuite.cfg',
  },
  {
    id: 'KomradeSpectre-Aetherium',
    gameId: 'risk-of-rain-2',
    name: 'Aetherium',
    author: 'KomradeSpectre',
    summary: 'Adds 25+ custom items, equipments, and elite affixes with full item display support.',
    category: 'Content',
    tier: 'gameplay',
    tags: ['items', 'content', 'elites'],
    latestVersion: '0.7.3',
    versions: ['0.7.3', '0.7.1', '0.6.9'],
    downloads: 3_190_000,
    sizeKb: 18_200,
    updatedAt: '2026-07-30',
    dependencies: [{ modId: 'RiskofThunder-R2API_Items', range: '^1.0.3' }],
    conflictsWith: [],
  },
  {
    id: 'Gorakh-BetterHUD_Shaders',
    gameId: 'risk-of-rain-2',
    name: 'BetterHUD_Shaders',
    author: 'Gorakh',
    summary: 'Crisp post-processing shaders, outline highlights, and teleporter particle contrast.',
    category: 'Visuals',
    tier: 'visuals',
    tags: ['shaders', 'visuals', 'lighting'],
    latestVersion: '1.3.0',
    versions: ['1.3.0', '1.2.4'],
    downloads: 1_840_000,
    sizeKb: 3_100,
    updatedAt: '2026-06-14',
    dependencies: [{ modId: 'bbepis-BepInExPack', range: '^5.4.2100' }],
    conflictsWith: [],
  },
  {
    id: 'LegacyTeam-ClassicBalancePack',
    gameId: 'risk-of-rain-2',
    name: 'ClassicBalancePack',
    author: 'LegacyTeam',
    summary: 'Reverts economy scaling and difficulty curves to 2021 Anniversary Patch tuning.',
    category: 'Balance',
    tier: 'gameplay',
    tags: ['balance', 'vanilla', 'legacy'],
    latestVersion: '1.1.0',
    versions: ['1.1.0', '1.0.4'],
    downloads: 420_000,
    sizeKb: 195,
    updatedAt: '2025-12-20',
    dependencies: [{ modId: 'RiskofThunder-R2API_Core', range: '^5.0.0' }],
    conflictsWith: ['TeamMoonstorm-Starstorm2'],
  },

  // ======================= LETHAL COMPANY =======================
  {
    id: 'BepInEx-BepInExPack',
    gameId: 'lethal-company',
    name: 'BepInExPack',
    author: 'BepInEx',
    summary: 'Core BepInEx 5.4.2100 pack pre-configured for Lethal Company Unity Mono runtime.',
    category: 'Framework',
    tier: 'framework',
    tags: ['bepinex', 'core', 'loader'],
    latestVersion: '5.4.2100',
    versions: ['5.4.2100', '5.4.2000'],
    downloads: 29_500_000,
    sizeKb: 1380,
    updatedAt: '2026-08-03',
    dependencies: [],
    conflictsWith: [],
    defaultConfigFile: 'BepInEx.cfg',
  },
  {
    id: 'Evaisa-HookGenPatcher',
    gameId: 'lethal-company',
    name: 'HookGenPatcher',
    author: 'Evaisa',
    summary: 'Generates MMHOOK bindings for Lethal Company assembly methods at startup.',
    category: 'Framework',
    tier: 'patcher',
    tags: ['mmhook', 'patcher'],
    latestVersion: '0.0.5',
    versions: ['0.0.5', '0.0.4'],
    downloads: 16_200_000,
    sizeKb: 590,
    updatedAt: '2026-05-11',
    dependencies: [{ modId: 'BepInEx-BepInExPack', range: '^5.4.2100' }],
    conflictsWith: [],
  },
  {
    id: 'Evaisa-LethalLib',
    gameId: 'lethal-company',
    name: 'LethalLib',
    author: 'Evaisa',
    summary: 'Modding API for custom scrap items, moons, enemies, and store unlockables.',
    category: 'Library',
    tier: 'library',
    tags: ['api', 'library', 'scrap'],
    latestVersion: '0.16.1',
    versions: ['0.16.1', '0.16.0', '0.15.1'],
    downloads: 14_800_000,
    sizeKb: 420,
    updatedAt: '2026-08-27',
    dependencies: [
      { modId: 'BepInEx-BepInExPack', range: '^5.4.2100' },
      { modId: 'Evaisa-HookGenPatcher', range: '^0.0.5' },
    ],
    conflictsWith: [],
  },
  {
    id: 'notnotnotswipez-MoreCompany',
    gameId: 'lethal-company',
    name: 'MoreCompany',
    author: 'notnotnotswipez',
    summary: 'Expands crew lobbies beyond 4 players up to 32 with synchronized cosmetics and HUD.',
    category: 'Multiplayer',
    tier: 'gameplay',
    tags: ['lobby', 'coop', 'multiplayer'],
    latestVersion: '1.9.1',
    versions: ['1.9.1', '1.9.0', '1.8.1'],
    downloads: 19_400_000,
    sizeKb: 960,
    updatedAt: '2026-09-04',
    dependencies: [{ modId: 'BepInEx-BepInExPack', range: '^5.4.2100' }],
    conflictsWith: ['bizzlemip-BiggerLobby'],
    defaultConfigFile: 'me.swipez.MoreCompany.cfg',
  },
  {
    id: 'bizzlemip-BiggerLobby',
    gameId: 'lethal-company',
    name: 'BiggerLobby',
    author: 'bizzlemip',
    summary: 'Alternative expanded lobby host patcher supporting up to 20 simultaneous employees.',
    category: 'Multiplayer',
    tier: 'gameplay',
    tags: ['lobby', 'multiplayer', 'legacy'],
    latestVersion: '2.6.0',
    versions: ['2.6.0', '2.5.4'],
    downloads: 5_120_000,
    sizeKb: 780,
    updatedAt: '2025-10-14',
    dependencies: [{ modId: 'BepInEx-BepInExPack', range: '^5.4.2100' }],
    conflictsWith: ['notnotnotswipez-MoreCompany'],
  },
  {
    id: 'FlipMods-ReservedFlashlightSlot',
    gameId: 'lethal-company',
    name: 'ReservedFlashlightSlot',
    author: 'FlipMods',
    summary: 'Adds a dedicated hotbar slot and quick-toggle keybind for flashlights.',
    category: 'QoL',
    tier: 'gameplay',
    tags: ['inventory', 'qol', 'flashlight'],
    latestVersion: '2.0.5',
    versions: ['2.0.5', '2.0.3'],
    downloads: 11_300_000,
    sizeKb: 215,
    updatedAt: '2026-08-09',
    dependencies: [{ modId: 'BepInEx-BepInExPack', range: '^5.4.2100' }],
    conflictsWith: [],
  },
  {
    id: 'Suskitech-AlwaysHearActiveWalkies',
    gameId: 'lethal-company',
    name: 'AlwaysHearActiveWalkies',
    author: 'Suskitech',
    summary: 'Projects spatial audio from active walkie-talkies dropped on the floor or held by teammates.',
    category: 'Audio',
    tier: 'gameplay',
    tags: ['audio', 'voice', 'qol'],
    latestVersion: '1.4.4',
    versions: ['1.4.4', '1.4.2'],
    downloads: 10_400_000,
    sizeKb: 92,
    updatedAt: '2026-07-21',
    dependencies: [{ modId: 'BepInEx-BepInExPack', range: '^5.4.2100' }],
    conflictsWith: [],
  },
  {
    id: 'x753-Mimics',
    gameId: 'lethal-company',
    name: 'Mimics',
    author: 'x753',
    summary: 'Introduces deceptive fake Fire Exits inside facility interiors with configurable spawn odds.',
    category: 'Content',
    tier: 'gameplay',
    tags: ['monsters', 'horror', 'content'],
    latestVersion: '2.6.0',
    versions: ['2.6.0', '2.5.1'],
    downloads: 7_850_000,
    sizeKb: 1_240,
    updatedAt: '2026-08-30',
    dependencies: [{ modId: 'Evaisa-LethalLib', range: '^0.16.0' }],
    conflictsWith: [],
  },
  {
    id: 'EliteMasterEric-Coroner',
    gameId: 'lethal-company',
    name: 'Coroner',
    author: 'EliteMasterEric',
    summary: 'Replaces generic round-end performance notes with exact hilarious cause-of-death reports.',
    category: 'QoL',
    tier: 'visuals',
    tags: ['hud', 'humor', 'stats'],
    latestVersion: '1.6.1',
    versions: ['1.6.1', '1.5.3'],
    downloads: 6_490_000,
    sizeKb: 165,
    updatedAt: '2026-08-18',
    dependencies: [{ modId: 'BepInEx-BepInExPack', range: '^5.4.2100' }],
    conflictsWith: [],
  },

  // ======================= VALHEIM =======================
  {
    id: 'denikson-BepInExPack_Valheim',
    gameId: 'valheim',
    name: 'BepInExPack_Valheim',
    author: 'denikson',
    summary: 'Official Valheim BepInEx 5.4.2202 package with stripped Unity assemblies and Doorstop.',
    category: 'Framework',
    tier: 'framework',
    tags: ['bepinex', 'core', 'valheim'],
    latestVersion: '5.4.2202',
    versions: ['5.4.2202', '5.4.2200', '5.4.2105'],
    downloads: 16_900_000,
    sizeKb: 1680,
    updatedAt: '2026-08-25',
    dependencies: [],
    conflictsWith: [],
    defaultConfigFile: 'BepInEx.cfg',
  },
  {
    id: 'ValheimModding-Jotunn',
    gameId: 'valheim',
    name: 'Jotunn',
    author: 'ValheimModding',
    summary: 'The Valheim Library providing unified prefab, recipe, RPC, and localization APIs.',
    category: 'Library',
    tier: 'library',
    tags: ['api', 'jotunn', 'library'],
    latestVersion: '2.20.1',
    versions: ['2.20.1', '2.19.4', '2.18.0'],
    downloads: 12_100_000,
    sizeKb: 2_890,
    updatedAt: '2026-09-07',
    dependencies: [{ modId: 'denikson-BepInExPack_Valheim', range: '^5.4.2200' }],
    conflictsWith: [],
  },
  {
    id: 'RandyKnapp-EpicLoot',
    gameId: 'valheim',
    name: 'EpicLoot',
    author: 'RandyKnapp',
    summary: 'ARPG-style enchanted gear tiers, bounties, treasure maps, and runic crafting table.',
    category: 'Content',
    tier: 'gameplay',
    tags: ['rpg', 'loot', 'bounties'],
    latestVersion: '0.9.38',
    versions: ['0.9.38', '0.9.35', '0.9.30'],
    downloads: 5_900_000,
    sizeKb: 9_450,
    updatedAt: '2026-09-11',
    dependencies: [{ modId: 'ValheimModding-Jotunn', range: '^2.19.0' }],
    conflictsWith: [],
    defaultConfigFile: 'org.bepinex.plugins.epicloot.cfg',
  },
  {
    id: 'Azumatt-AzuCraftyBoxes',
    gameId: 'valheim',
    name: 'AzuCraftyBoxes',
    author: 'Azumatt',
    summary: 'Pulls crafting and smelting ingredients automatically from nearby storage chests.',
    category: 'QoL',
    tier: 'gameplay',
    tags: ['crafting', 'chests', 'qol'],
    latestVersion: '1.4.6',
    versions: ['1.4.6', '1.4.3'],
    downloads: 4_820_000,
    sizeKb: 310,
    updatedAt: '2026-09-02',
    dependencies: [{ modId: 'denikson-BepInExPack_Valheim', range: '^5.4.2200' }],
    conflictsWith: ['ValheimPlus-ValheimPlus_Grantapher_Temporary'],
  },
  {
    id: 'Advize-PlantEverything',
    gameId: 'valheim',
    name: 'PlantEverything',
    author: 'Advize',
    summary: 'Enables cultivating berry bushes, mushrooms, thistles, and decorative biome flora.',
    category: 'QoL',
    tier: 'gameplay',
    tags: ['farming', 'building', 'qol'],
    latestVersion: '1.18.2',
    versions: ['1.18.2', '1.18.0'],
    downloads: 6_740_000,
    sizeKb: 420,
    updatedAt: '2026-08-14',
    dependencies: [{ modId: 'denikson-BepInExPack_Valheim', range: '^5.4.2200' }],
    conflictsWith: [],
  },
  {
    id: 'Smoothbrain-CreatureLevelAndLootControl',
    gameId: 'valheim',
    name: 'CreatureLevelAndLootControl',
    author: 'Smoothbrain',
    summary: 'Adds multi-star creature scaling, elemental boss infusions, and configurable drop tables.',
    category: 'Balance',
    tier: 'gameplay',
    tags: ['difficulty', 'enemies', 'balance'],
    latestVersion: '4.6.2',
    versions: ['4.6.2', '4.5.9'],
    downloads: 4_110_000,
    sizeKb: 760,
    updatedAt: '2026-08-21',
    dependencies: [{ modId: 'denikson-BepInExPack_Valheim', range: '^5.4.2200' }],
    conflictsWith: [],
  },
  {
    id: 'ValheimPlus-ValheimPlus_Grantapher_Temporary',
    gameId: 'valheim',
    name: 'ValheimPlus (Grantapher)',
    author: 'ValheimPlus',
    summary: 'All-in-one server overhaul touching craft-from-containers, building, and stamina rules.',
    category: 'Balance',
    tier: 'gameplay',
    tags: ['overhaul', 'multiplayer', 'chests'],
    latestVersion: '0.9.14',
    versions: ['0.9.14', '0.9.12'],
    downloads: 3_620_000,
    sizeKb: 1_550,
    updatedAt: '2026-06-30',
    dependencies: [{ modId: 'denikson-BepInExPack_Valheim', range: '^5.4.2200' }],
    conflictsWith: ['Azumatt-AzuCraftyBoxes'],
  },
  {
    id: 'Willybach-HD_Valheim_Shaders',
    gameId: 'valheim',
    name: 'HD_Valheim_Shaders',
    author: 'Willybach',
    summary: 'High-contrast terrain normal maps and volumetric coastal fog shader enhancements.',
    category: 'Visuals',
    tier: 'visuals',
    tags: ['shaders', 'textures', 'visuals'],
    latestVersion: '2.3.1',
    versions: ['2.3.1', '2.2.0'],
    downloads: 2_390_000,
    sizeKb: 24_800,
    updatedAt: '2026-07-12',
    dependencies: [{ modId: 'denikson-BepInExPack_Valheim', range: '^5.4.2200' }],
    conflictsWith: [],
  },

  // ======================= HOLLOW KNIGHT =======================
  {
    id: 'BepInEx-BepInExPack_HollowKnight',
    gameId: 'hollow-knight',
    name: 'BepInExPack_HollowKnight',
    author: 'BepInEx',
    summary: 'BepInEx 5.4 shim and loader configured for Hollow Knight Modding API compatibility.',
    category: 'Framework',
    tier: 'framework',
    tags: ['bepinex', 'core', 'loader'],
    latestVersion: '5.4.2104',
    versions: ['5.4.2104', '5.4.2100'],
    downloads: 4_850_000,
    sizeKb: 1_210,
    updatedAt: '2026-07-18',
    dependencies: [],
    conflictsWith: [],
    defaultConfigFile: 'BepInEx.cfg',
  },
  {
    id: 'HKModding-Satchel',
    gameId: 'hollow-knight',
    name: 'Satchel',
    author: 'HKModding',
    summary: 'Core Hollow Knight utility library for custom menus, sprites, saves, and FSM editing.',
    category: 'Library',
    tier: 'library',
    tags: ['library', 'fsm', 'api'],
    latestVersion: '0.8.15',
    versions: ['0.8.15', '0.8.12', '0.8.10'],
    downloads: 4_120_000,
    sizeKb: 640,
    updatedAt: '2026-08-05',
    dependencies: [{ modId: 'BepInEx-BepInExPack_HollowKnight', range: '^5.4.2100' }],
    conflictsWith: [],
  },
  {
    id: 'Homothety-Randomizer4',
    gameId: 'hollow-knight',
    name: 'Randomizer4',
    author: 'Homothety',
    summary: 'Full item, charm, transition, and geo randomizer with verifiable logic presets.',
    category: 'Content',
    tier: 'gameplay',
    tags: ['randomizer', 'replayability', 'logic'],
    latestVersion: '4.1.2',
    versions: ['4.1.2', '4.1.0', '4.0.8'],
    downloads: 3_680_000,
    sizeKb: 3_950,
    updatedAt: '2026-09-09',
    dependencies: [{ modId: 'HKModding-Satchel', range: '^0.8.12' }],
    conflictsWith: ['HKModding-PaleCourt'],
    defaultConfigFile: 'hk.randomizer4.cfg',
  },
  {
    id: 'Mulhima-Benchwarp',
    gameId: 'hollow-knight',
    name: 'Benchwarp',
    author: 'Mulhima',
    summary: 'Warp instantaneously to any visited bench across Hallownest or deploy custom benches.',
    category: 'QoL',
    tier: 'gameplay',
    tags: ['qol', 'travel', 'speedrun'],
    latestVersion: '3.2.8',
    versions: ['3.2.8', '3.2.5'],
    downloads: 3_910_000,
    sizeKb: 280,
    updatedAt: '2026-08-28',
    dependencies: [{ modId: 'HKModding-Satchel', range: '^0.8.10' }],
    conflictsWith: [],
  },
  {
    id: 'FiftySix-CustomKnight',
    gameId: 'hollow-knight',
    name: 'CustomKnight',
    author: 'FiftySix',
    summary: 'Swap Knight sprites, cloak trails, spell shaders, and HUD crests with community skins.',
    category: 'Visuals',
    tier: 'visuals',
    tags: ['skins', 'sprites', 'visuals'],
    latestVersion: '2.3.4',
    versions: ['2.3.4', '2.3.0'],
    downloads: 3_120_000,
    sizeKb: 1_450,
    updatedAt: '2026-08-01',
    dependencies: [{ modId: 'HKModding-Satchel', range: '^0.8.12' }],
    conflictsWith: [],
  },
  {
    id: 'SFGrenade-HallownestVocalized',
    gameId: 'hollow-knight',
    name: 'HallownestVocalized',
    author: 'SFGrenade',
    summary: 'Full community voice-acting overhaul covering NPCs, lore tablets, and Dream Nail lines.',
    category: 'Audio',
    tier: 'visuals',
    tags: ['voice', 'audio', 'immersion'],
    latestVersion: '1.4.0',
    versions: ['1.4.0', '1.3.2'],
    downloads: 1_960_000,
    sizeKb: 68_400,
    updatedAt: '2026-07-02',
    dependencies: [{ modId: 'HKModding-Satchel', range: '^0.8.12' }],
    conflictsWith: [],
  },
  {
    id: 'SalehAce-DebugMod',
    gameId: 'hollow-knight',
    name: 'DebugMod',
    author: 'SalehAce',
    summary: 'Save-states, hitbox overlays, noclip, and boss practice utilities for speedrunners.',
    category: 'Utilities',
    tier: 'gameplay',
    tags: ['practice', 'hitbox', 'utilities'],
    latestVersion: '1.5.9',
    versions: ['1.5.9', '1.5.6'],
    downloads: 2_890_000,
    sizeKb: 490,
    updatedAt: '2026-08-15',
    dependencies: [{ modId: 'BepInEx-BepInExPack_HollowKnight', range: '^5.4.2100' }],
    conflictsWith: [],
  },
  {
    id: 'HKModding-PaleCourt',
    gameId: 'hollow-knight',
    name: 'PaleCourt',
    author: 'HKModding',
    summary: 'Fan-made expansion adding the Five Great Knights boss encounters and custom charms.',
    category: 'Content',
    tier: 'gameplay',
    tags: ['bosses', 'expansion', 'charms'],
    latestVersion: '1.2.6',
    versions: ['1.2.6', '1.2.2'],
    downloads: 2_540_000,
    sizeKb: 31_200,
    updatedAt: '2026-08-10',
    dependencies: [{ modId: 'HKModding-Satchel', range: '^0.8.12' }],
    conflictsWith: ['Homothety-Randomizer4'],
  },
]);

export function getCatalogForGame(gameId: GameId): readonly CatalogMod[] {
  return MOD_CATALOG.filter((m) => m.gameId === gameId);
}

export function buildCatalogMap(gameId?: GameId): ReadonlyMap<string, CatalogMod> {
  const map = new Map<string, CatalogMod>();
  for (const mod of MOD_CATALOG) {
    if (!gameId || mod.gameId === gameId) {
      map.set(mod.id, mod);
    }
  }
  return map;
}

export function getGameById(gameId: GameId): GameDefinition {
  return GAMES.find((g) => g.id === gameId) ?? GAMES[0]!;
}

// ======================= AUTHENTIC DEFAULT BEPINEX .CFG FILES =======================

export const DEFAULT_BEPINEX_CFG = `## Settings file was created by plugin BepInEx v5.4.2117
## Plugin GUID: bepinex.core

[Caching]

## Enable/disable assembly metadata cache to speed up startup.
# Setting type: Boolean
# Default value: true
EnableAssemblyCache = true

[Chainloader]

## If enabled, hides BepInEx Manager GameObject from Unity scene dumps.
# Setting type: Boolean
# Default value: false
HideManagerGameObject = false

[Logging.Console]

## Enables showing a console for log output on game launch.
# Setting type: Boolean
# Default value: false
Enabled = true

## Minimum log level printed to the BepInEx console window.
# Setting type: LogLevel
# Default value: Info
# Acceptable values: Fatal, Error, Warning, Message, Info, Debug
LogLevels = Info

[Logging.Disk]

## Write BepInEx logs to LogOutput.log inside the active profile folder.
# Setting type: Boolean
# Default value: true
WriteUnityLog = true
`;

export const ROR2_LOOKINGGLASS_CFG = `## Settings file was created by plugin LookingGlass v1.11.4
## Plugin GUID: droppod.lookingglass

[Stats Display]

## Show real-time survivor stats panel on the right edge of the HUD.
# Setting type: Boolean
# Default value: true
StatsDisplay = true

## Font scale multiplier for the stats panel text.
# Setting type: Single
# Default value: 1.0
# Acceptable value range: From 0.6 to 2.0
FontSizeMultiplier = 1.1

## Refresh cadence in milliseconds for DPS and proc calculation.
# Setting type: Int32
# Default value: 150
# Acceptable value range: From 50 to 500
StatsUpdateIntervalMs = 150

[Command Menu]

## Sorting strategy applied to Artifact of Command item pickers.
# Setting type: CommandSortMode
# Default value: Alphabetical
# Acceptable values: Vanilla, Alphabetical, StackCount, Tier
CommandSortMode = StackCount

## Show full numerical item scaling formula in pickup tooltips.
# Setting type: Boolean
# Default value: true
FullItemDescriptions = true
`;

export const ROR2_SHARESUITE_CFG = `## Settings file was created by plugin ShareSuite v2.8.1
## Plugin GUID: com.funkfrog_sipondo.sharesuite

[Balance]

## Share picked-up items across all living teammates.
# Setting type: Boolean
# Default value: true
ModIsEnabled = true

## Share gold earned from monsters and barrels across the squad.
# Setting type: Boolean
# Default value: true
MoneyIsShared = true

## Multiplier applied to interactable chest credit on each stage.
# Setting type: Single
# Default value: 1.0
# Acceptable value range: From 0.5 to 3.0
InteractablesCredit = 1.0

[Item Sharing]

## Share Boss (Yellow) tier drops with all squad members.
# Setting type: Boolean
# Default value: true
BossItemsShared = true

## Share Lunar (Blue) items when picked up.
# Setting type: Boolean
# Default value: false
LunarItemsShared = false

## Loot distribution mode for 3D Printers and Cauldrons.
# Setting type: PrinterMode
# Default value: Individual
# Acceptable values: Individual, SharedAll, SplitEvenly
PrinterSharingMode = Individual
`;

export const ROR2_STARSTORM2_CFG = `## Settings file was created by plugin Starstorm 2 v0.6.14
## Plugin GUID: com.teammoonstorm.starstorm2

[Events]

## Enable dynamic storm weather events during stages.
# Setting type: Boolean
# Default value: true
EnableStorms = true

## Multiplier for elite enemy intensity during storm surges.
# Setting type: Single
# Default value: 1.0
# Acceptable value range: From 0.5 to 2.5
StormDifficultyScale = 1.0

[Difficulty]

## Unlock Typhoon difficulty tier on the lobby screen.
# Setting type: Boolean
# Default value: true
EnableTyphoon = true

## Custom lobby banner tag displayed to connected clients.
# Setting type: String
# Default value: Starstorm Squad
LobbyMotd = Starstorm Squad
`;

export const LC_MORECOMPANY_CFG = `## Settings file was created by plugin MoreCompany v1.9.1
## Plugin GUID: me.swipez.MoreCompany

[Lobby]

## Maximum number of crew slots advertised in the server browser.
# Setting type: Int32
# Default value: 8
# Acceptable value range: From 4 to 32
DefaultMaxPlayers = 8

## Synchronize cosmetic hats and visors for late-joining teammates.
# Setting type: Boolean
# Default value: true
CosmeticsSync = true

[Voice]

## Voice chat attenuation preset for larger squads.
# Setting type: VoicePreset
# Default value: Balanced
# Acceptable values: Vanilla, Balanced, WideRange
VoiceFalloffPreset = Balanced
`;

export const VALHEIM_EPICLOOT_CFG = `## Settings file was created by plugin EpicLoot v0.9.38
## Plugin GUID: org.bepinex.plugins.epicloot

[Loot Drops]

## Global drop rate multiplier for enchanted equipment from creatures.
# Setting type: Single
# Default value: 1.0
# Acceptable value range: From 0.2 to 4.0
GlobalDropRateModifier = 1.25

## Allow boss kills to drop Mythic-tier crafting materials.
# Setting type: Boolean
# Default value: true
BossesDropMagicItems = true

[Bounties]

## Active merchant bounty difficulty profile.
# Setting type: BountyDifficulty
# Default value: Normal
# Acceptable values: Casual, Normal, Heroic, Mythic
BountyDifficulty = Normal
`;

export const HK_RANDOMIZER4_CFG = `## Settings file was created by plugin Randomizer4 v4.1.2
## Plugin GUID: hk.randomizer4

[Logic]

## Logic preset controlling required skips and movement tricks.
# Setting type: LogicPreset
# Default value: Standard
# Acceptable values: Casual, Standard, ShadeSkips, Hardcore
LogicPreset = Standard

## Randomize Whispering Roots and Dream Warriors.
# Setting type: Boolean
# Default value: true
RandomizeEssence = true

## Starting Geo granted at King's Pass.
# Setting type: Int32
# Default value: 0
# Acceptable value range: From 0 to 2000
StartingGeo = 150
`;

export function createInitialWorkspaceState(): R2WorkspaceState {
  const now = '2026-12-18T12:00:00.000Z';

  const profiles: ModProfile[] = [
    {
      id: 'prof-ror2-default',
      gameId: 'risk-of-rain-2',
      name: 'Starstorm Co-op',
      description: 'Clean, dependency-verified Risk of Rain 2 co-op pack with Starstorm 2, LookingGlass HUD, and ShareSuite.',
      mods: [
        { modId: 'bbepis-BepInExPack', version: '5.4.2117', enabled: true, pinned: false, installedAt: now },
        { modId: 'RiskofThunder-HookGenPatcher', version: '1.2.5', enabled: true, pinned: false, installedAt: now },
        { modId: 'RiskofThunder-R2API_Core', version: '5.1.3', enabled: true, pinned: false, installedAt: now },
        { modId: 'RiskofThunder-R2API_Items', version: '1.0.4', enabled: true, pinned: false, installedAt: now },
        { modId: 'RiskofThunder-R2API_RecalculateStats', version: '1.4.2', enabled: true, pinned: false, installedAt: now },
        { modId: 'Rune580-Risk_Of_Options', version: '2.8.2', enabled: true, pinned: false, installedAt: now },
        { modId: 'LookingGlass-LookingGlass', version: '1.11.4', enabled: true, pinned: false, installedAt: now },
        { modId: 'TeamMoonstorm-Starstorm2', version: '0.6.14', enabled: true, pinned: false, installedAt: now },
        { modId: 'FunkFrog_and_Sipondo-ShareSuite', version: '2.8.1', enabled: true, pinned: false, installedAt: now },
        { modId: 'Gorakh-BetterHUD_Shaders', version: '1.3.0', enabled: false, pinned: false, installedAt: now },
      ],
      configs: {
        'BepInEx.cfg': DEFAULT_BEPINEX_CFG,
        'droppod.lookingglass.cfg': ROR2_LOOKINGGLASS_CFG,
        'com.funkfrog_sipondo.sharesuite.cfg': ROR2_SHARESUITE_CFG,
        'com.teammoonstorm.starstorm2.cfg': ROR2_STARSTORM2_CFG,
      },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prof-ror2-chaos',
      gameId: 'risk-of-rain-2',
      name: 'Chaos Lab (Conflicts)',
      description: 'Diagnostic sandbox profile with an active HUD conflict (LookingGlass vs BetterUI), missing R2API_Items dep, and outdated BepInEx pin.',
      mods: [
        { modId: 'bbepis-BepInExPack', version: '5.4.1905', enabled: true, pinned: true, installedAt: now },
        { modId: 'RiskofThunder-HookGenPatcher', version: '1.2.5', enabled: true, pinned: false, installedAt: now },
        { modId: 'RiskofThunder-R2API_Core', version: '5.1.3', enabled: true, pinned: false, installedAt: now },
        { modId: 'Rune580-Risk_Of_Options', version: '2.8.2', enabled: true, pinned: false, installedAt: now },
        { modId: 'LookingGlass-LookingGlass', version: '1.11.4', enabled: true, pinned: false, installedAt: now },
        { modId: 'XoXFaby-BetterUI', version: '2.6.9', enabled: true, pinned: false, installedAt: now },
        { modId: 'KomradeSpectre-Aetherium', version: '0.7.3', enabled: true, pinned: false, installedAt: now },
      ],
      configs: {
        'BepInEx.cfg': DEFAULT_BEPINEX_CFG,
        'droppod.lookingglass.cfg': ROR2_LOOKINGGLASS_CFG,
      },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prof-lc-default',
      gameId: 'lethal-company',
      name: '8-Crew Quota Run',
      description: 'Expanded 8-player Lethal Company pack with MoreCompany, Mimics, and audio QoL.',
      mods: [
        { modId: 'BepInEx-BepInExPack', version: '5.4.2100', enabled: true, pinned: false, installedAt: now },
        { modId: 'Evaisa-HookGenPatcher', version: '0.0.5', enabled: true, pinned: false, installedAt: now },
        { modId: 'Evaisa-LethalLib', version: '0.16.1', enabled: true, pinned: false, installedAt: now },
        { modId: 'notnotnotswipez-MoreCompany', version: '1.9.1', enabled: true, pinned: false, installedAt: now },
        { modId: 'FlipMods-ReservedFlashlightSlot', version: '2.0.5', enabled: true, pinned: false, installedAt: now },
        { modId: 'Suskitech-AlwaysHearActiveWalkies', version: '1.4.4', enabled: true, pinned: false, installedAt: now },
        { modId: 'x753-Mimics', version: '2.6.0', enabled: true, pinned: false, installedAt: now },
        { modId: 'EliteMasterEric-Coroner', version: '1.6.1', enabled: true, pinned: false, installedAt: now },
      ],
      configs: {
        'BepInEx.cfg': DEFAULT_BEPINEX_CFG,
        'me.swipez.MoreCompany.cfg': LC_MORECOMPANY_CFG,
      },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prof-valheim-default',
      gameId: 'valheim',
      name: 'Valheim Plus-Free RPG',
      description: 'Modern Jotunn + EpicLoot + AzuCraftyBoxes survival pack built for dedicated servers.',
      mods: [
        { modId: 'denikson-BepInExPack_Valheim', version: '5.4.2202', enabled: true, pinned: false, installedAt: now },
        { modId: 'ValheimModding-Jotunn', version: '2.20.1', enabled: true, pinned: false, installedAt: now },
        { modId: 'RandyKnapp-EpicLoot', version: '0.9.38', enabled: true, pinned: false, installedAt: now },
        { modId: 'Azumatt-AzuCraftyBoxes', version: '1.4.6', enabled: true, pinned: false, installedAt: now },
        { modId: 'Advize-PlantEverything', version: '1.18.2', enabled: true, pinned: false, installedAt: now },
        { modId: 'Smoothbrain-CreatureLevelAndLootControl', version: '4.6.2', enabled: true, pinned: false, installedAt: now },
      ],
      configs: {
        'BepInEx.cfg': DEFAULT_BEPINEX_CFG,
        'org.bepinex.plugins.epicloot.cfg': VALHEIM_EPICLOOT_CFG,
      },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prof-hk-default',
      gameId: 'hollow-knight',
      name: 'Hallownest Rando',
      description: 'Randomizer 4 + Benchwarp + CustomKnight + Hallownest Vocalized profile.',
      mods: [
        { modId: 'BepInEx-BepInExPack_HollowKnight', version: '5.4.2104', enabled: true, pinned: false, installedAt: now },
        { modId: 'HKModding-Satchel', version: '0.8.15', enabled: true, pinned: false, installedAt: now },
        { modId: 'Homothety-Randomizer4', version: '4.1.2', enabled: true, pinned: false, installedAt: now },
        { modId: 'Mulhima-Benchwarp', version: '3.2.8', enabled: true, pinned: false, installedAt: now },
        { modId: 'FiftySix-CustomKnight', version: '2.3.4', enabled: true, pinned: false, installedAt: now },
        { modId: 'SFGrenade-HallownestVocalized', version: '1.4.0', enabled: true, pinned: false, installedAt: now },
      ],
      configs: {
        'BepInEx.cfg': DEFAULT_BEPINEX_CFG,
        'hk.randomizer4.cfg': HK_RANDOMIZER4_CFG,
      },
      createdAt: now,
      updatedAt: now,
    },
  ];

  return {
    version: 1,
    activeGameId: 'risk-of-rain-2',
    activeProfileIdByGame: {
      'risk-of-rain-2': 'prof-ror2-default',
      'lethal-company': 'prof-lc-default',
      valheim: 'prof-valheim-default',
      'hollow-knight': 'prof-hk-default',
    },
    profiles,
    theme: 'auto',
  };
}
