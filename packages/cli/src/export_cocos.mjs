import { t } from './i18n.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { constants } from 'node:fs';
import { execa } from 'execa';
import { requireCjs } from './cjs.mjs';
import { Logger } from './logger.mjs';

const fse = requireCjs('fs-extra');
export const COCOS_VERSION = '3.8.8';

async function resolveCocosBinary(cocosBin) {
  const configured = cocosBin || process.env.COCOS_CREATOR;
  if (configured) {
    try { await fs.access(configured, constants.X_OK); }
    catch { throw new Error(t`Cocos Creator 不可执行: ${configured}`); }
    return configured;
  }
  const candidates = os.platform() === 'darwin' ? [
    path.join('/Applications', 'Cocos/Creator', COCOS_VERSION, 'CocosCreator.app/Contents/MacOS/CocosCreator'),
    path.join(os.homedir(), 'Applications/Cocos/Creator', COCOS_VERSION, 'CocosCreator.app/Contents/MacOS/CocosCreator'),
  ] : [];
  for (const candidate of candidates) {
    try {
      await fs.access(candidate, constants.X_OK);
      return candidate;
    } catch { /* Try the next installation location. */ }
  }
  throw new Error(t`未找到 Cocos Creator ${COCOS_VERSION}，请通过 --cocos-bin 或 COCOS_CREATOR 指定可执行文件`);
}

/** Validate the same engine/platform contract used by the native Cocos host. */
export async function validateCocosData(dataDir, platform) {
  for (const file of ['main.js', 'application.js', 'jsb-adapter/web-adapter.js', 'src/settings.json', 'src/cocos-js/cc.js']) {
    if (!(await fse.pathExists(path.join(dataDir, file)))) throw new Error(t`Cocos 原生导出缺少 ${file}: ${dataDir}`);
  }
  if (!(await fse.pathExists(path.join(dataDir, 'assets')))) throw new Error(t('Cocos 原生导出缺少 assets'));
  const settings = await fse.readJson(path.join(dataDir, 'src/settings.json'));
  if (settings.CocosEngine !== COCOS_VERSION) throw new Error(t`Cocos 资源版本必须为 ${COCOS_VERSION}，实际为 ${settings.CocosEngine ?? t('未知')}`);
  if (settings.engine?.platform !== platform) throw new Error(t`Cocos 资源平台不匹配：需要 ${platform}，实际为 ${settings.engine?.platform ?? t('未知')}`);
}

/** Export resources only; the native engine and application are owned by HTYF. */
export async function exportCocos({ projectDir, targetBaseDir, platform, cocosBin, configPath, dataDir }) {
  if (!['ios', 'android'].includes(platform)) throw new Error(t('Cocos 仅支持 ios 和 android'));
  let source = dataDir && path.resolve(projectDir, dataDir);
  if (!source) {
    const pkg = await fse.readJson(path.join(projectDir, 'package.json'));
    if (pkg.creator?.version !== COCOS_VERSION) throw new Error(t`项目需要 Cocos Creator ${COCOS_VERSION}`);
    const executable = await resolveCocosBinary(cocosBin);
    const config = await fse.readJson(path.resolve(projectDir, configPath || 'build-cocos.json'));
    const buildRoot = path.join(projectDir, '.htyf/cocos');
    const output = path.join(buildRoot, platform);
    // Remove old data so a failed export can never package a previous build.
    await fse.remove(output);
    await fse.ensureDir(buildRoot);
    const packages = { ...config.packages };
    if (platform === 'ios') {
      packages.ios = { ...packages.ios, skipUpdateXcodeProject: true };
      await fse.ensureDir(path.join(output, 'proj'));
      await fs.writeFile(path.join(output, 'proj/CMakeCache.txt'), '# HTYF resource-only export\n');
    }
    const generatedConfig = path.join(buildRoot, `build-${platform}.json`);
    await fse.writeJson(generatedConfig, {
      ...config, platform, outputName: platform, buildPath: 'project://.htyf/cocos',
      packages, encrypted: false,
    }, { spaces: 2 });
    Logger.info(t`使用 Cocos Creator ${COCOS_VERSION} 导出 ${platform} 资源: ${executable}`);
    const result = await execa(executable, ['--project', projectDir, '--build', `configPath=${generatedConfig}`], {
      stdio: 'inherit', reject: false,
    });
    // Creator uses 36 for a successful command-line build.
    if (result.exitCode !== 36) throw new Error(t`Cocos Creator 导出失败，退出码: ${result.exitCode}`);
    source = path.join(output, 'data');
  }
  await validateCocosData(source, platform);
  await fse.copy(source, path.join(targetBaseDir, platform));
  Logger.success(t`Cocos ${platform} 资源已准备完成`);
}
