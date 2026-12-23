import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import AdmZip from 'adm-zip';
import yaml from 'yaml';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import ExportFormat from '../../model/exports/ExportFormat';
import ExportMod from '../../model/exports/ExportMod';
import GameManager from '../../model/game/GameManager';
import ManifestV2 from '../../model/ManifestV2';
import Profile from '../../model/Profile';
import ThunderstoreCombo from '../../model/ThunderstoreCombo';
import ThunderstoreMod from '../../model/ThunderstoreMod';
import ThunderstoreVersion from '../../model/ThunderstoreVersion';
import VersionNumber from '../../model/VersionNumber';
import FsProvider from '../../providers/generic/file/FsProvider';
import NodeFs from '../../providers/generic/file/NodeFs';
import ConflictManagementProvider from '../../providers/generic/installing/ConflictManagementProvider';
import ZipBuilder from '../../providers/generic/zip/ZipBuilder';
import ZipEntryInterface from '../../providers/generic/zip/ZipEntryInterface';
import ZipProvider from '../../providers/generic/zip/ZipProvider';
import LinkProvider from '../../providers/components/LinkProvider';
import ProfileInstallerProvider from '../../providers/ror2/installing/ProfileInstallerProvider';
import ProfileProvider from '../../providers/ror2/model_implementation/ProfileProvider';
import ProfileImpl from '../../r2mm/model_implementation/ProfileImpl';
import InteractionProvider from '../../providers/ror2/system/InteractionProvider';
import { provideBufferImplementation } from '../../providers/node/buffer/buffer';
import { providePathImplementation } from '../../providers/node/path/path';
import { updateEcosystemReactives } from '../../r2mm/ecosystem/EcosystemSchema';
import ConflictManagementProviderImpl from '../../r2mm/installing/ConflictManagementProviderImpl';
import InstallationRules from '../../r2mm/installing/InstallationRules';
import LocalModInstaller from '../../r2mm/installing/LocalModInstaller';
import GenericProfileInstaller from '../../r2mm/installing/profile_installers/GenericProfileInstaller';
import PathResolver from '../../r2mm/manager/PathResolver';
import Dependants from '../../r2mm/mods/Dependants';
import ProfileModList from '../../r2mm/mods/ProfileModList';
import { parseYamlToExportFormat, populateImportedProfile, readProfileFile } from '../../utils/ProfileUtils';

class RealNodeZipBuilder extends ZipBuilder {
  private readonly zip = new AdmZip();

  public async addBuffer(fileName: string, contents: Buffer): Promise<void> {
    this.zip.addFile(fileName, contents);
  }

  public async addFolder(zippedFolderName: string, folderNameOnDisk: string): Promise<void> {
    this.zip.addLocalFolder(folderNameOnDisk, zippedFolderName);
  }

  public async createZip(outputPath: string): Promise<void> {
    this.zip.writeZip(outputPath);
  }
}

class RealNodeZipProvider extends ZipProvider {
  public async extractAllTo(zip: string, outputFolder: string): Promise<void> {
    new AdmZip(zip).extractAllTo(outputFolder, true);
  }

  public async readFile(zip: string | Buffer, file: string): Promise<Buffer | null> {
    const entry = new AdmZip(zip).getEntry(file);
    return entry ? entry.getData() : null;
  }

  public async getEntries(zip: string): Promise<ZipEntryInterface[]> {
    return new AdmZip(zip).getEntries().map((entry) => ({
      entryName: entry.entryName,
      isDirectory: entry.isDirectory,
    })) as unknown as ZipEntryInterface[];
  }

  public async extractEntryTo(zip: string | Buffer, target: string, outputPath: string): Promise<void> {
    new AdmZip(zip).extractEntryTo(target, outputPath, true, true);
  }

  public zipBuilder(): ZipBuilder {
    return new RealNodeZipBuilder();
  }
}

function makeManifest(input: {
  name: string;
  version: string;
  enabled: boolean;
  dependencies?: string[];
}): ManifestV2 {
  const mod = new ManifestV2();
  mod.setName(input.name);
  mod.setAuthorName(input.name.split('-')[0] || 'Author');
  mod.setDisplayName(input.name.split('-')[1] || input.name);
  mod.setVersionNumber(new VersionNumber(input.version));
  mod.setDependencies(input.dependencies ?? []);
  if (!input.enabled) {
    mod.disable();
  }
  return mod;
}

describe('Real r2modmanPlus profile, dependency graph & .r2z ZIP round-trip', () => {
  let tempRoot: string;
  let exportTargetDir: string;

  beforeEach(async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'r2mm-nimi-r2z-'));
    exportTargetDir = path.join(tempRoot, 'exported-archives');
    await fs.mkdir(exportTargetDir, { recursive: true });

    providePathImplementation(() => path as unknown as typeof import('../../providers/node/path/path').default);
    provideBufferImplementation(() => Buffer as unknown as typeof import('../../providers/node/buffer/buffer').default);

    FsProvider.provide(() => new NodeFs());
    ProfileProvider.provide(() => new ProfileImpl());
    ZipProvider.provide(() => new RealNodeZipProvider());
    LinkProvider.provide(() => ({
      openLink: () => {},
      selectFile: () => {},
      openPath: () => {},
    }));
    InteractionProvider.provide(() => ({
      restartApp: () => {},
      copyToClipboard: () => {},
      selectFolder: async () => [exportTargetDir],
      selectFile: async () => [],
      hookModInstallProtocol: () => {},
      getEnvironmentVariables: async () => ({}),
    }));

    PathResolver.ROOT = tempRoot;
    PathResolver.APPDATA_DIR = tempRoot;
    PathResolver.MOD_ROOT = path.join(tempRoot, 'RiskOfRain2');
    await fs.mkdir(path.join(PathResolver.MOD_ROOT, 'profiles'), { recursive: true });
  });

  afterEach(async () => {
    await fs.rm(tempRoot, { recursive: true, force: true });
  });

  it('creates an isolated profile, resolves dependencies, exports real .r2z ZIP, and re-imports cleanly into a fresh temp root', async () => {
    const sourceProfile = new Profile('NimiAcceptanceProfile');
    const configDir = sourceProfile.joinToProfilePath('BepInEx', 'config');
    await fs.mkdir(configDir, { recursive: true });
    const originalCfg = '[Gameplay]\nDifficultyScale = 1.5\nEnableQoL = true\n';
    await fs.writeFile(path.join(configDir, 'com.nimi.qol.cfg'), originalCfg, 'utf8');

    const bepInEx = makeManifest({
      name: 'bbepis-BepInExPack',
      version: '5.4.2100',
      enabled: true,
    });
    const qolMod = makeManifest({
      name: 'NimiTeam-QoLOverhaul',
      version: '1.3.2',
      enabled: true,
      dependencies: ['bbepis-BepInExPack-5.4.2100'],
    });
    const optionalHud = makeManifest({
      name: 'NimiTeam-CompactHUD',
      version: '2.0.1',
      enabled: false,
      dependencies: ['NimiTeam-QoLOverhaul-1.3.2'],
    });

    const mods = [bepInEx, qolMod, optionalHud];
    const saveErr = await ProfileModList.saveModList(sourceProfile.asImmutableProfile(), mods);
    expect(saveErr).toBeNull();

    // Verify real upstream Dependants dependency graph resolution.
    const bepInExDependants = [...Dependants.getDependantList(bepInEx, mods)];
    expect(bepInExDependants.map((m) => m.getName())).toContain('NimiTeam-QoLOverhaul');
    const qolDependants = [...Dependants.getDependantList(qolMod, mods)];
    expect(qolDependants.map((m) => m.getName())).toContain('NimiTeam-CompactHUD');

    // Export real .r2z ZIP archive via upstream ProfileModList.exportModListToFile.
    const exportResult = await ProfileModList.exportModListToFile(sourceProfile.asImmutableProfile());
    expect(typeof exportResult).toBe('string');
    const r2zPath = exportResult as string;
    expect(r2zPath.endsWith('.r2z')).toBe(true);

    // Inspect real ZIP bytes & verify canonical export.r2x + config/com.nimi.qol.cfg entries.
    const archiveBytes = await fs.readFile(r2zPath);
    expect(archiveBytes[0]).toBe(0x50); // 'P'
    expect(archiveBytes[1]).toBe(0x4b); // 'K'

    const zipEntries = await ZipProvider.instance.getEntries(r2zPath);
    const entryNames = zipEntries.map((e) => e.entryName.replace(/\\/g, '/'));
    expect(entryNames).toContain('export.r2x');
    expect(entryNames).toContain('config/com.nimi.qol.cfg');

    // Clean temp destination simulating a brand-new profile import on a clean disk.
    const cleanImportRoot = path.join(tempRoot, 'clean-reimport-root');
    PathResolver.MOD_ROOT = path.join(cleanImportRoot, 'RiskOfRain2');
    await fs.mkdir(path.join(PathResolver.MOD_ROOT, 'profiles'), { recursive: true });

    const r2xBuf = await ZipProvider.instance.readFile(r2zPath, 'export.r2x');
    expect(r2xBuf).not.toBeNull();
    const parsedExport = yaml.parse(r2xBuf!.toString('utf8')) as {
      profileName: string;
      mods: Array<{
        name: string;
        version: { major: number; minor: number; patch: number };
        enabled: boolean;
      }>;
    };

    const reimportedMods = parsedExport.mods.map(
      (entry) =>
        new ExportMod(
          entry.name,
          new VersionNumber(`${entry.version.major}.${entry.version.minor}.${entry.version.patch}`),
          entry.enabled,
        ),
    );
    const exportModel = new ExportFormat(parsedExport.profileName, reimportedMods);
    expect(exportModel.getProfileName()).toBe('NimiAcceptanceProfile');
    expect(exportModel.getMods()).toHaveLength(3);

    const importedProfile = new Profile(exportModel.getProfileName());
    await fs.mkdir(importedProfile.joinToProfilePath('BepInEx', 'config'), { recursive: true });
    await ZipProvider.instance.extractEntryTo(
      r2zPath,
      'config/com.nimi.qol.cfg',
      importedProfile.joinToProfilePath('BepInEx'),
    );

    const restoredManifests = exportModel.getMods().map((em) => {
      const original = mods.find((m) => m.getName() === em.getName());
      return makeManifest({
        name: em.getName(),
        version: em.getVersionNumber().toString(),
        enabled: em.isEnabled(),
        dependencies: original?.getDependencies() ?? [],
      });
    });
    await ProfileModList.saveModList(importedProfile.asImmutableProfile(), restoredManifests);

    const reloaded = await ProfileModList.getModList(importedProfile.asImmutableProfile());
    expect(Array.isArray(reloaded)).toBe(true);
    const reloadedList = reloaded as ManifestV2[];
    expect(reloadedList.map((m) => ({
      name: m.getName(),
      version: m.getVersionNumber().toString(),
      enabled: m.isEnabled(),
    }))).toEqual([
      { name: 'bbepis-BepInExPack', version: '5.4.2100', enabled: true },
      { name: 'NimiTeam-QoLOverhaul', version: '1.3.2', enabled: true },
      { name: 'NimiTeam-CompactHUD', version: '2.0.1', enabled: false },
    ]);

    const restoredCfg = await fs.readFile(
      importedProfile.joinToProfilePath('BepInEx', 'config', 'com.nimi.qol.cfg'),
      'utf8',
    );
    expect(restoredCfg).toBe(originalCfg);
  });

  it('extracts Thunderstore package ZIPs via LocalModInstaller, stages & edits BepInEx/config/*.cfg, exports .r2z, and re-imports byte-exact config & mod list into a second isolated profile directory', async () => {
    await updateEcosystemReactives();
    const ror2 = GameManager.findByFolderName('RiskOfRain2');
    expect(ror2).toBeDefined();
    GameManager.activeGame = ror2!;
    ProfileInstallerProvider.provide(() => new GenericProfileInstaller());
    InstallationRules.apply();
    ConflictManagementProvider.provide(() => new ConflictManagementProviderImpl());

    const isolatedBase = process.env.NIMI_F49_ISOLATED_DIR
      ? path.resolve(process.env.NIMI_F49_ISOLATED_DIR)
      : path.join(tempRoot, 'f49-isolated-r2modman');
    const sourceRoot = path.join(isolatedBase, 'instance-a');
    const targetRoot = path.join(isolatedBase, 'instance-b');
    const thunderstoreZipsDir = path.join(isolatedBase, 'thunderstore-zips');
    const exportDir = path.join(isolatedBase, 'r2z-exports');
    await fs.mkdir(path.join(sourceRoot, 'RiskOfRain2', 'profiles'), { recursive: true });
    await fs.mkdir(path.join(targetRoot, 'RiskOfRain2', 'profiles'), { recursive: true });
    await fs.mkdir(thunderstoreZipsDir, { recursive: true });
    await fs.mkdir(exportDir, { recursive: true });

    try {
      InteractionProvider.provide(() => ({
        restartApp: () => {},
        copyToClipboard: () => {},
        selectFolder: async () => [exportDir],
        selectFile: async () => [],
        hookModInstallProtocol: () => {},
        getEnvironmentVariables: async () => ({}),
      }));

      PathResolver.ROOT = sourceRoot;
      PathResolver.APPDATA_DIR = sourceRoot;
      PathResolver.MOD_ROOT = path.join(sourceRoot, 'RiskOfRain2');

      // 1. Build real Thunderstore package ZIPs (manifest.json, icon.png, README.md, BepInEx/plugins & config).
      const buildThunderstoreZip = (
        fileName: string,
        manifestJson: Record<string, unknown>,
        files: Record<string, Buffer | string>,
      ): string => {
        const zip = new AdmZip();
        zip.addFile('manifest.json', Buffer.from(JSON.stringify(manifestJson, null, 2), 'utf8'));
        zip.addFile('README.md', Buffer.from(`# ${String(manifestJson.name)}\n`, 'utf8'));
        zip.addFile('icon.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
        for (const [entryPath, data] of Object.entries(files)) {
          zip.addFile(entryPath, typeof data === 'string' ? Buffer.from(data, 'utf8') : data);
        }
        const outPath = path.join(thunderstoreZipsDir, fileName);
        zip.writeZip(outPath);
        return outPath;
      };

      const initialCfg = [
        '## Settings file was created by plugin QoLOverhaul v1.3.2',
        '[Gameplay]',
        'DifficultyScale = 1.0',
        'AutoPickup = false',
        '',
      ].join('\n');

      const qolZipPath = buildThunderstoreZip(
        'NimiTeam-QoLOverhaul-1.3.2.zip',
        {
          name: 'QoLOverhaul',
          version_number: '1.3.2',
          website_url: 'https://thunderstore.io',
          description: 'QoL tweaks with BepInEx config staging',
          dependencies: [],
        },
        {
          'BepInEx/plugins/NimiTeam-QoLOverhaul/QoLOverhaul.dll': Buffer.from('MZ-DUMMY-PLUGIN-BYTES-QOL'),
          'BepInEx/config/com.nimi.qol.cfg': initialCfg,
        },
      );

      const hudZipPath = buildThunderstoreZip(
        'NimiTeam-CompactHUD-2.0.1.zip',
        {
          name: 'CompactHUD',
          version_number: '2.0.1',
          website_url: 'https://thunderstore.io',
          description: 'Optional compact HUD plugin',
          dependencies: ['NimiTeam-QoLOverhaul-1.3.2'],
        },
        {
          'BepInEx/plugins/NimiTeam-CompactHUD/CompactHUD.dll': Buffer.from('MZ-DUMMY-PLUGIN-BYTES-HUD'),
        },
      );

      // 2. Create Profile 1 & extract/install both Thunderstore ZIPs using real LocalModInstaller + GenericProfileInstaller.
      const profile1 = new Profile('SourceIsolatedProfile');
      const localInstaller = new LocalModInstaller();
      const qolManifest = makeManifest({
        name: 'NimiTeam-QoLOverhaul',
        version: '1.3.2',
        enabled: true,
      });
      const hudManifest = makeManifest({
        name: 'NimiTeam-CompactHUD',
        version: '2.0.1',
        enabled: true,
        dependencies: ['NimiTeam-QoLOverhaul-1.3.2'],
      });

      await localInstaller.extractToCacheWithManifestData(profile1.asImmutableProfile(), qolZipPath, qolManifest);
      await localInstaller.extractToCacheWithManifestData(profile1.asImmutableProfile(), hudZipPath, hudManifest);

      // Disable CompactHUD in Profile 1 via real ProfileInstallerProvider + ProfileModList.
      const disableErr = await ProfileInstallerProvider.instance.disableMod(hudManifest, profile1.asImmutableProfile());
      expect(disableErr).toBeUndefined();
      await ProfileModList.updateMods([hudManifest], profile1.asImmutableProfile(), (m) => m.disable());

      // Verify staged plugin + initial BepInEx/config/com.nimi.qol.cfg exist on OS disk.
      const cfgPath1 = profile1.joinToProfilePath('BepInEx', 'config', 'com.nimi.qol.cfg');
      expect(await fs.readFile(cfgPath1, 'utf8')).toBe(initialCfg);

      // 3. Edit BepInEx/config/com.nimi.qol.cfg and persist on disk.
      const editedCfg = [
        '## Settings file was created by plugin QoLOverhaul v1.3.2',
        '[Gameplay]',
        'DifficultyScale = 2.25',
        'AutoPickup = true',
        '# UTF-8 note: 验证字节精确往返',
        '',
      ].join('\n');
      await fs.writeFile(cfgPath1, editedCfg, 'utf8');
      const expectedCfgBytes = await fs.readFile(cfgPath1);
      const expectedCfgSha256 = createHash('sha256').update(expectedCfgBytes).digest('hex');

      // 4. Export real .r2z archive from Profile 1.
      const exportResult = await ProfileModList.exportModListToFile(profile1.asImmutableProfile());
      expect(typeof exportResult).toBe('string');
      const r2zPath = exportResult as string;
      expect(r2zPath.endsWith('.r2z')).toBe(true);

      // 5. Switch PathResolver to SECOND completely isolated root, populate package cache for offline import,
      //    and re-import via real readProfileFile + parseYamlToExportFormat + populateImportedProfile.
      PathResolver.ROOT = targetRoot;
      PathResolver.APPDATA_DIR = targetRoot;
      PathResolver.MOD_ROOT = path.join(targetRoot, 'RiskOfRain2');

      // Mirror extracted Thunderstore cache packages into second isolated instance's cache dir
      // (simulating Thunderstore download cache before populateImportedProfile runs).
      await fs.cp(
        path.join(sourceRoot, 'RiskOfRain2', 'cache'),
        path.join(targetRoot, 'RiskOfRain2', 'cache'),
        { recursive: true },
      );

      const rawR2x = await readProfileFile(r2zPath);
      const exportFormat = await parseYamlToExportFormat(rawR2x);
      expect(exportFormat.getProfileName()).toBe('SourceIsolatedProfile');
      expect(exportFormat.getMods()).toHaveLength(2);

      const combos = exportFormat.getMods().map((em) => {
        const [owner, ...rest] = em.getName().split('-');
        const shortName = rest.join('-') || em.getName();
        const mod = new ThunderstoreMod();
        mod.setOwner(owner || 'NimiTeam');
        mod.setName(shortName);
        mod.setFullName(em.getName());
        mod.setDescription(`Imported ${em.getName()}`);
        const ver = new ThunderstoreVersion();
        ver.setName(shortName);
        ver.setFullName(em.getName());
        ver.setVersionNumber(em.getVersionNumber());
        ver.setDependencies(em.getName() === 'NimiTeam-CompactHUD' ? ['NimiTeam-QoLOverhaul-1.3.2'] : []);
        const combo = new ThunderstoreCombo();
        combo.setMod(mod);
        combo.setVersion(ver);
        return combo;
      });

      const progressStatuses: string[] = [];
      await populateImportedProfile(
        combos,
        exportFormat.getMods(),
        'RestoredIsolatedProfile',
        false,
        r2zPath,
        (status) => progressStatuses.push(status),
      );
      expect(progressStatuses).toContain('copyingModsToProfile');
      expect(progressStatuses).toContain('copyingConfigsToProfile');

      // 6. Verify byte-exact config file & exact mod list recovery in second isolated profile directory!
      const profile2 = new Profile('RestoredIsolatedProfile');
      const cfgPath2 = profile2.joinToProfilePath('BepInEx', 'config', 'com.nimi.qol.cfg');
      const restoredCfgBytes = await fs.readFile(cfgPath2);
      const restoredCfgSha256 = createHash('sha256').update(restoredCfgBytes).digest('hex');

      expect(restoredCfgBytes.equals(expectedCfgBytes)).toBe(true);
      expect(restoredCfgSha256).toBe(expectedCfgSha256);

      const restoredModList = await ProfileModList.getModList(profile2.asImmutableProfile());
      expect(Array.isArray(restoredModList)).toBe(true);
      expect(
        (restoredModList as ManifestV2[]).map((m) => ({
          name: m.getName(),
          version: m.getVersionNumber().toString(),
          enabled: m.isEnabled(),
        })),
      ).toEqual([
        { name: 'NimiTeam-QoLOverhaul', version: '1.3.2', enabled: true },
        { name: 'NimiTeam-CompactHUD', version: '2.0.1', enabled: false },
      ]);
    } finally {
      if (process.env.NIMI_F49_ISOLATED_DIR) {
        await fs.rm(isolatedBase, { recursive: true, force: true });
      }
    }
  });
});
