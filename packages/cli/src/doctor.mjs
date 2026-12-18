import { taroScripts, validTaroConfig } from './taro.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { getLocale, t } from './i18n.mjs';

/** Diagnose a project without changing files, installing dependencies or using the network. */
export function doctor({ json = false } = {}) {
  const checks = [];
  const [major, minor] = process.versions.node.split('.').map(Number);
  checks.push({ id: 'node', ok: major > 22 || (major === 22 && minor >= 13),
    message: t('Node.js {0}；要求 22.13.0 或更新版本', process.versions.node) });
  const git = spawnSync('git', ['--version'], { encoding: 'utf8', timeout: 5000 });
  checks.push({ id: 'git', ok: git.status === 0,
    message: git.status === 0 ? git.stdout.trim() : t('请安装 Git 并将其加入 PATH') });
  function readConfig(id, filename, validate, hint) {
    try {
      const data = JSON.parse(fs.readFileSync(filename, 'utf8'));
      const ok = Boolean(validate(data));
      checks.push({ id, ok, message: ok ? t('配置有效: {0}', filename) : hint });
      return data;
    } catch (error) {
      checks.push({ id, ok: false, message: t('无法读取 {0}: {1}；使用 --project 指定项目目录', filename, error.message) });
    }
  }
  const pkg = readConfig('package', 'package.json',
    data => data && typeof data === 'object' && !Array.isArray(data),
    t('配置无效: {0}；检查 name、appid 和 version（x.y.z）', 'package.json'));
  const scripts = taroScripts(pkg);
  if (scripts) {
    readConfig('config', 'htyf.config.json', validTaroConfig,
      t('请检查 htyf.config.json 的 name、appid 和 assetsHost'));
    const versionOK = typeof pkg.version === 'string' && /^\d+(\.\d+)*$/.test(pkg.version);
    checks.push({ id: 'version', ok: versionOK, message: versionOK
      ? 'package.json · ' + pkg.version : t('请检查 package.json 的 version（例如 1.0.0）') });
    checks.push({ id: 'build:htyf:mp', ok: Boolean(scripts['build:htyf:mp']),
      message: scripts['build:htyf:mp'] ? 'npm run build:htyf:mp' : t('缺少 build:htyf:mp，请更新 Taro 模板和工具链') });
  } else {
    readConfig('config', 'app.json', data => data?.htyf && typeof data.htyf === 'object'
      && !Array.isArray(data.htyf) && data.htyf.name && data.htyf.appid
      && /^\d+\.\d+\.\d+$/.test(data.htyf.version || ''),
    t('配置无效: {0}；检查 name、appid 和 version（x.y.z）', 'app.json'));
  }
  const report = { ok: checks.every(check => check.ok), locale: getLocale(), project: path.resolve('.'), checks };
  if (json) console.log(JSON.stringify(report, null, 2));
  else {
    console.log(t('项目检查: {0}', report.project));
    for (const check of checks) console.log(`${check.ok ? '✓' : '✗'} ${check.message}`);
    if (report.ok) console.log(t('下一步：运行构建并在客户端验证；doctor 不执行引擎导出或真机测试'));
  }
  if (!report.ok) process.exitCode = 1;
  return report;
}
