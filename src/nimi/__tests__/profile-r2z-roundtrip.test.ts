import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import AdmZip from 'adm-zip';
import yaml from 'yaml';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import ExportFormat from '../../model/exports/ExportFormat';
import ExportMod from '../../model/exports/ExportMod';
import ManifestV2 from '../../model/ManifestV2';
import Profile from '../../model/Profile';
import VersionNumber from '../../model/VersionNumber';
import FsProvider from '../../providers/generic/file/FsProvider';
import NodeFs from '../../providers/generic/file/NodeFs';
import ZipBuilder from '../../providers/generic/zip/ZipBuilder';
import ZipEntryInterface from '../../providers/generic/zip/ZipEntryInterface';
import ZipProvider from '../../providers/generic/zip/ZipProvider';
import LinkProvider from '../../providers/components/LinkProvider';
import ProfileProvider from '../../providers/ror2/model_implementation/ProfileProvider';
import ProfileImpl from '../../r2mm/model_implementation/ProfileImpl';
import InteractionProvider from '../../providers/ror2/system/InteractionProvider';
import { provideBufferImplementation } from '../../providers/node/buffer/buffer';
import { providePathImplementation } from '../../providers/node/path/path';
import PathResolver from '../../r2mm/manager/PathResolver';
import Dependants from '../../r2mm/mods/Dependants';
import ProfileModList from '../../r2mm/mods/ProfileModList';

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
});
