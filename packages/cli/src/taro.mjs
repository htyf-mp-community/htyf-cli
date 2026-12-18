import path from 'node:path';
import fs from 'node:fs';
import { t } from './i18n.mjs';

export function getTaroScripts() {
  if (!fs.existsSync('package.json')) return;
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  return taroScripts(pkg);
}

export function taroScripts(pkg) {
  if (pkg?.dependencies?.['@htyf-mp/taro-plugin-platform'] ||
      pkg?.devDependencies?.['@htyf-mp/taro-plugin-platform'] ||
      ((pkg?.scripts?.['build:htyf'] || pkg?.scripts?.['build:htyf:mp']) && fs.existsSync('htyf.config.json'))) {
    return pkg.scripts || {};
  }
}

export function validTaroConfig(data) {
  if (!URL.canParse(data?.assetsHost)) return false;
  const url = new URL(data.assetsHost);
  return typeof data.name === 'string' && data.name.trim() &&
    typeof data.appid === 'string' && /^[\w-]+$/.test(data.appid) &&
    ['http:', 'https:'].includes(url.protocol) &&
    !url.search && !url.hash && !url.username && !url.password;
}

export function taroChoices(scripts) {
  const choices = [
    ['build:htyf', t('Taro 菜单 · 开发、调试、打包、同步依赖')],
    ['build:htyf:mp', t('红糖发布包 · 沿用 package.json 版本')],
    ['build:h5', 'Web · dist/h5'],
    ['build:weapp', t('微信小程序 · dist/weapp')],
    ['bundle:ios', 'RN · iOS · dist/ios'],
    ['bundle:android', 'RN · Android · dist/android'],
  ];
  return choices.filter(([script]) => scripts[script]).map(([script, name]) => ({
    name: name + ' (' + script + ')', value: script
  }));
}

async function executeScript(script, platform) {
  const { execa } = await import('execa');
  const args = ['run', script];
  if (platform) args.push('--', '--platform', platform);
  await execa('npm', args, {
    stdin: script === 'build:htyf' ? 'inherit' : 'ignore',
    stdout: 'inherit', stderr: 'inherit',
    // The CLI owns the release lock and archives even for older plugins.
    env: { HTYF_BUILD_MODE: platform ? 'mp' : '', HTYF_CLI_ARCHIVE: platform || '' }
  });
}

const outputs = ['app.json', 'manifest.json', 'dist.dgz', 'qrcode.png'];
const releaseRoot = 'dist_htyf_releases';

function outputState(file) {
  const stat = fs.lstatSync(path.join('dist_htyf', file), { throwIfNoEntry: false, bigint: true });
  return stat?.isFile() && stat.size > 0n ? [stat.ino, stat.ctimeNs, stat.size].join(':') : null;
}

async function buildRelease(platform) {
  const before = outputs.map(outputState);
  await executeScript('build:htyf:mp', platform);
  const target = path.join(releaseRoot, platform);
  const staging = fs.mkdtempSync(path.join(releaseRoot, '.build-'));
  const backup = path.join(staging, 'previous');
  try {
    for (const [index, file] of outputs.entries()) {
      const state = outputState(file);
      if (!state || state === before[index]) throw new Error(t('打包未生成新文件: {0}', file));
      fs.copyFileSync(path.join('dist_htyf', file), path.join(staging, file));
    }
    // Replace only the generated files. Keep unrelated files in the platform directory.
    if (!fs.existsSync(target)) fs.mkdirSync(target);
    if (!fs.lstatSync(target).isDirectory()) throw new Error(target);
    fs.mkdirSync(backup);
    for (const file of outputs) {
      const dest = path.join(target, file);
      const existing = fs.lstatSync(dest, { throwIfNoEntry: false });
      if (existing && !existing.isFile()) throw new Error(dest);
      if (existing) fs.copyFileSync(dest, path.join(backup, file));
    }
    const replaced = [];
    try {
      for (const file of outputs) {
        fs.renameSync(path.join(staging, file), path.join(target, file));
        replaced.push(file);
      }
    } catch (error) {
      for (const file of replaced) {
        const old = path.join(backup, file);
        if (fs.existsSync(old)) fs.renameSync(old, path.join(target, file));
        else fs.unlinkSync(path.join(target, file));
      }
      throw error;
    }
    console.log(t('构建产物: {0}', path.resolve(target, 'dist.dgz')));
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}

export async function runTaroScript(script, platform) {
  if (script !== 'build:htyf:mp') return executeScript(script);
  fs.mkdirSync(releaseRoot, { recursive: true });
  if (!fs.lstatSync(releaseRoot).isDirectory()) throw new Error(releaseRoot);
  // The plugin always replaces the shared dist_htyf directory.
  const lock = path.join(releaseRoot, '.building');
  fs.mkdirSync(lock);
  try {
    for (const item of platform === 'both' ? ['ios', 'android'] : [platform]) {
      await buildRelease(item);
    }
  } finally {
    fs.rmdirSync(lock);
  }
}
