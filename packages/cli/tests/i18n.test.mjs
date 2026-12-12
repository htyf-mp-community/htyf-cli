import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectLocale, setLocale, t } from '../src/i18n.mjs';
import { validateDisplayName } from '../src/name-validation.mjs';

const entry = fileURLToPath(new URL('../src/index.mjs', import.meta.url));
const run = (args, env = {}, cwd) => spawnSync(process.execPath, [entry, ...args], {
  encoding: 'utf8', timeout: 10000, cwd,
  env: { ...process.env, HTYF_LANG: '', LC_ALL: '', LC_MESSAGES: '', LANG: 'C', ...env },
});

test('locale precedence, aliases and English fallback', () => {
  assert.equal(detectLocale({ HTYF_LANG: 'zh_HK', LC_ALL: 'en_US.UTF-8' }), 'zh-TW');
  assert.equal(detectLocale({ LC_ALL: 'zh_CN.UTF-8', LANG: 'en' }), 'zh-CN');
  assert.equal(detectLocale({ LC_MESSAGES: 'zh-Hant-TW', LANG: 'en' }), 'zh-TW');
  assert.equal(detectLocale({ LANG: 'fr_FR.UTF-8' }), 'en');
  assert.equal(detectLocale({ LC_ALL: 'C', LANG: 'zh-TW' }), 'en');
  const result = run(['--lang', 'en', '--help'], { HTYF_LANG: 'zh-CN' });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Usage:/);
  assert.doesNotMatch(result.stdout, /[\u3400-\u9fff]/);
});

test('help and validation work in all three languages without touching the project', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'htyf-i18n-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'dist'));
  for (const [lang, help, error] of [
    ['en', /Usage:/, /Unknown command/],
    ['zh-CN', /用法/, /未知命令/],
    ['zh-TW', /用法/, /未知命令/],
  ]) {
    assert.match(run(['clean', '--help', '--lang', lang], {}, dir).stdout, help);
    const invalid = run(['bogus', `--lang=${lang}`], {}, dir);
    assert.equal(invalid.status, 1);
    assert.match(invalid.stderr, error);
  }
  assert.deepEqual(fs.readdirSync(dir), ['dist']);
  const invalid = run(['--lang', 'fr', '--help']);
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /Unsupported language/);
});

test('Unicode names and user values survive translation unchanged', () => {
  for (const name of ['My App', '繁體應用', '简体应用', 'Café App', '日本語', '한글 앱', 'Test-01', 'e\u0301 App']) {
    assert.equal(validateDisplayName(name), true, name);
  }
  for (const name of ['a', ' App', 'App ', 'my/app', 'a\nb', 'a'.repeat(41), '😀 App']) {
    assert.equal(validateDisplayName(name), false, name);
  }
  setLocale('en');
  assert.equal(t`构建产物: ${'/tmp/繁體名稱/{0}.dgz'}`, 'Build artifact: /tmp/繁體名稱/{0}.dgz');
  setLocale('zh-TW');
  assert.equal(t('目录已存在: {0}', '/tmp/项目'), '目錄已存在: /tmp/项目');
});

test('CLI version is separate from app version and does not need app.json', () => {
  const version = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url))).version;
  for (const args of [['--version'], ['-v'], ['--lang', 'zh-TW', '--cli-version']]) {
    const result = run(args);
    assert.equal(result.status, 0);
    assert.equal(result.stdout.trim(), version);
  }
});

test('doctor emits parseable JSON, reports invalid configuration and never mutates files', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'htyf-doctor-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const args = ['doctor', '--project', dir, '--json', '--lang', 'en'];
  let result = run(args);
  assert.equal(result.status, 1);
  let report = JSON.parse(result.stdout);
  assert.equal(report.ok, false);
  assert.equal(report.checks.find(c => c.id === 'config').ok, false);
  assert.deepEqual(fs.readdirSync(dir), []);
  const app = '{"htyf":{"name":"繁體應用","appid":"test","version":"1.2.3"}}';
  fs.writeFileSync(path.join(dir, 'app.json'), app);
  fs.writeFileSync(path.join(dir, 'package.json'), '{}');
  result = run(args);
  assert.equal(result.status, 0, result.stderr);
  report = JSON.parse(result.stdout);
  assert.equal(report.ok, true);
  assert.equal(report.locale, 'en');
  assert.equal(fs.readFileSync(path.join(dir, 'app.json'), 'utf8'), app);
});

test('catalogs have identical keys and preserve all interpolation placeholders', () => {
  const catalogs = ['en', 'zh-TW'].map(lang => JSON.parse(fs.readFileSync(new URL(`../src/locales/${lang}.json`, import.meta.url))));
  assert.deepEqual(Object.keys(catalogs[0]).sort(), Object.keys(catalogs[1]).sort());
  const placeholders = value => [...value.matchAll(/\{\d+\}/g)].map(m => m[0]).sort();
  for (const messages of catalogs) for (const [key, value] of Object.entries(messages)) {
    assert.ok(value.trim(), key);
    assert.deepEqual(placeholders(value), placeholders(key), key);
  }
});

test('cancelling interactive initialization removes listeners and does not start cloning', async () => {
  const { ProjectInitializer } = await import('../src/project-initializer.mjs');
  const initializer = new ProjectInitializer();
  initializer.getUserInputs = async () => { throw Object.assign(new Error('cancelled'), { name: 'ExitPromptError' }); };
  initializer.createProject = () => { throw new Error('unexpected clone'); };
  const before = process.listenerCount('SIGINT');
  await initializer.initialize();
  assert.equal(process.listenerCount('SIGINT'), before);
  assert.notEqual(process.exitCode, 1);
});
