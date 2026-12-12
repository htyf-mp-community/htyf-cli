import { setLocale } from '../src/i18n.mjs';
setLocale('zh-CN');
process.env.HTYF_LANG = 'zh-CN';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { exportCocos, validateCocosData } from '../src/export_cocos.mjs';

const require = createRequire(import.meta.url);
const AdmZip = require('adm-zip');
const template = fileURLToPath(new URL('../_cocos_temp_', import.meta.url));
const entry = fileURLToPath(new URL('../src/index.mjs', import.meta.url));

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'htyf-cocos-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function copyTemplate(destination) {
  fs.cpSync(template, destination, { recursive: true, filter: source => {
    const first = path.relative(template, source).split(path.sep)[0];
    return !['dist', '.htyf', 'node_modules', 'library', 'temp', 'local', 'profiles', 'build', 'native'].includes(first);
  } });
}
function run(args, cwd, env = {}) {
  const result = spawnSync(process.execPath, [entry, ...args], {
    cwd, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 15000,
  });
  assert.ifError(result.error);
  return result;
}
function nativeData(dir, platform = 'ios', version = '3.8.8') {
  for (const file of ['main.js', 'application.js', 'jsb-adapter/web-adapter.js', 'src/cocos-js/cc.js', 'assets/main/cc.config.json', 'assets/source.map']) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), '{}');
  }
  fs.writeFileSync(path.join(dir, 'src/settings.json'), JSON.stringify({ CocosEngine: version, engine: { platform } }));
}

for (const userInstall of [false, true]) test(`export discovers Creator in the ${userInstall ? 'user' : 'system'} macOS installation without an override`, async t => {
  const dir = fixture(t);
  const systemExecutable = path.join('/Applications', 'Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator');
  const userExecutable = path.join(dir, 'Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator');
  const executable = userInstall ? userExecutable : systemExecutable;
  const originalEnv = process.env.COCOS_CREATOR;
  delete process.env.COCOS_CREATOR;
  t.after(() => {
    if (originalEnv === undefined) delete process.env.COCOS_CREATOR;
    else process.env.COCOS_CREATOR = originalEnv;
  });
  t.mock.method(os, 'platform', () => 'darwin');
  t.mock.method(os, 'homedir', () => dir);
  const checked = [];
  t.mock.method(fs.promises, 'access', async file => {
    checked.push(file);
    if (file !== executable) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
  });
  // Stop after executable discovery, before launching the real editor.
  const configPath = path.join(dir, 'missing-build-config.json');
  await assert.rejects(exportCocos({
    projectDir: template, targetBaseDir: dir, platform: 'ios', configPath,
  }), error => error.code === 'ENOENT' && error.path === configPath);
  assert.deepEqual(checked, userInstall ? [systemExecutable, userExecutable] : [systemExecutable]);
});

test('export reports how to configure Creator when no default installation is available', async t => {
  const dir = fixture(t);
  const originalEnv = process.env.COCOS_CREATOR;
  delete process.env.COCOS_CREATOR;
  t.after(() => {
    if (originalEnv === undefined) delete process.env.COCOS_CREATOR;
    else process.env.COCOS_CREATOR = originalEnv;
  });
  t.mock.method(os, 'platform', () => 'darwin');
  t.mock.method(fs.promises, 'access', async () => { throw Object.assign(new Error('missing'), { code: 'ENOENT' }); });
  await assert.rejects(exportCocos({ projectDir: template, targetBaseDir: dir, platform: 'ios' }), /未找到 Cocos Creator 3\.8\.8.*--cocos-bin.*COCOS_CREATOR/);
});

test('init generates the real Cocos project with a scene and bridge, without other templates', async t => {
  const dir = fixture(t);
  const { ProjectInitializer } = await import('../src/project-initializer.mjs');
  const initializer = new ProjectInitializer();
  initializer.showSuccessInfo = () => {};
  initializer.processor.cloneRepository = async (_repo, tmp) => {
    fs.cpSync(template, path.join(tmp, 'packages/cli/_cocos_temp_'), { recursive: true });
  };
  const cwd = process.cwd();
  try {
    process.chdir(dir);
    await initializer.initialize({ nonInteractive: true, name: 'my-cocos', displayName: '测试游戏', template: 'cocos-template' });
  } finally { process.chdir(cwd); }
  const project = path.join(dir, 'my-cocos');
  const app = JSON.parse(fs.readFileSync(path.join(project, 'app.json'))).htyf;
  const pkg = JSON.parse(fs.readFileSync(path.join(project, 'package.json')));
  assert.equal(app.engine, 'cocos');
  assert.equal(app.type, 'game');
  assert.equal(app.version, '1.0.0');
  assert.equal(app.name, 'my-cocos');
  assert.equal(pkg.creator.version, '3.8.8');
  assert.equal(pkg.name, 'my-cocos');
  assert.notEqual(pkg.uuid, JSON.parse(fs.readFileSync(path.join(template, 'package.json'))).uuid);
  const config = JSON.parse(fs.readFileSync(path.join(project, 'build-cocos.json')));
  const meta = JSON.parse(fs.readFileSync(path.join(project, 'assets/scenes/main.scene.meta')));
  assert.equal(config.startScene, meta.uuid);
  assert.ok(fs.existsSync(path.join(project, 'assets/scripts/htyf-sdk.ts')));
  assert.equal(fs.existsSync(path.join(project, 'project.godot')), false);
  assert.equal(fs.existsSync(path.join(project, '.git')), false);
});

test('native data validation rejects missing files, engine mismatch, and platform mismatch', async t => {
  const dir = fixture(t);
  await assert.rejects(validateCocosData(dir, 'ios'), /main.js/);
  nativeData(dir, 'ios', '3.8.7');
  await assert.rejects(validateCocosData(dir, 'ios'), /版本必须/);
  nativeData(dir);
  await assert.rejects(validateCocosData(dir, 'android'), /平台不匹配/);
  await validateCocosData(dir, 'ios');
});

test('build packages both native platforms with metadata, platform URLs, and no RN manifest', t => {
  const dir = fixture(t);
  copyTemplate(dir);
  const data = path.join(dir, 'exported data');
  for (const platform of ['ios', 'android']) {
    nativeData(data, platform);
    const result = run(['build', '--platform', platform, '--cocos-data', data], dir);
    assert.equal(result.status, 0, result.stderr);
    const zip = new AdmZip(path.join(dir, `dist/dist.${platform}.dgz`));
    const app = JSON.parse(zip.readAsText('app.json'));
    assert.equal(app.engine, 'cocos');
    assert.equal(app.type, 'game');
    assert.equal(app.engines, '2.0.0');
    assert.equal(app.zipUrl, `https://xxxxx/dist.${platform}.dgz`);
    assert.ok(zip.getEntry(`${platform}/main.js`));
    assert.equal(zip.getEntry('manifest.json'), null);
    assert.equal(zip.getEntries().some(file => file.entryName.endsWith('.map')), false);
    assert.equal(zip.getEntry(`${platform === 'ios' ? 'android' : 'ios'}/main.js`), null);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'dist/app.json'))), app);
    assert.ok(fs.statSync(path.join(dir, 'dist/qrcode.png')).size > 0);
  }
});

test('build invokes Creator with platform config and accepts its success exit code 36', t => {
  const dir = fixture(t);
  copyTemplate(dir);
  const creator = path.join(dir, 'fake Creator');
  fs.writeFileSync(creator, `#!${process.execPath}
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2);
const root = args[args.indexOf('--project') + 1];
const configPath = args[args.indexOf('--build') + 1].slice('configPath='.length);
const config = JSON.parse(fs.readFileSync(configPath));
const data = path.join(root, '.htyf/cocos', config.platform, 'data');
for (const file of ['main.js', 'application.js', 'jsb-adapter/web-adapter.js', 'src/cocos-js/cc.js', 'assets/main/cc.config.json']) {
  fs.mkdirSync(path.dirname(path.join(data, file)), { recursive: true });
  fs.writeFileSync(path.join(data, file), '{}');
}
fs.writeFileSync(path.join(data, 'src/settings.json'), JSON.stringify({CocosEngine: '3.8.8', engine: {platform: config.platform}}));
process.exit(36);
`, { mode: 0o755 });
  for (const platform of ['ios', 'android']) {
    const result = run(['build', '--platform', platform, '--cocos-bin', creator, '--cocos-config', 'build-cocos.json'], dir);
    assert.equal(result.status, 0, result.stderr);
    const config = JSON.parse(fs.readFileSync(path.join(dir, `.htyf/cocos/build-${platform}.json`)));
    assert.equal(config.platform, platform);
    assert.equal(config.buildPath, 'project://.htyf/cocos');
    assert.equal(config.encrypted, false);
    const zip = new AdmZip(path.join(dir, `dist/dist.${platform}.dgz`));
    assert.ok(zip.getEntry(`${platform}/main.js`));
  }
  const fromEnv = run(['build'], dir, { COCOS_CREATOR: creator });
  assert.equal(fromEnv.status, 0, fromEnv.stderr);
  const invalidOverride = run(['build', '--cocos-bin', path.join(dir, 'missing Creator')], dir, { COCOS_CREATOR: creator });
  assert.equal(invalidOverride.status, 1);
  assert.match(invalidOverride.stderr, /Cocos Creator 不可执行:.*missing Creator/);
  // A failed editor export must not reuse resources from the successful run.
  fs.writeFileSync(creator, `#!${process.execPath}\nprocess.exit(1);\n`, { mode: 0o755 });
  const failed = run(['build', '--cocos-bin', creator], dir);
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /退出码: 1/);
  assert.equal(fs.existsSync(path.join(dir, '.htyf/cocos/ios/data')), false);
});

test('build fails without prompts for unavailable Creator or incompatible native exports', t => {
  const dir = fixture(t);
  copyTemplate(dir);
  const missing = run(['build'], dir, { COCOS_CREATOR: path.join(dir, 'missing Creator') });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /Cocos Creator 不可执行:.*missing Creator/);
  const data = path.join(dir, 'export');
  nativeData(data, 'android');
  const mismatch = run(['build', '--cocos-data', data], dir);
  assert.equal(mismatch.status, 1);
  assert.match(mismatch.stderr, /平台不匹配/);
  const protectedData = path.join(dir, 'dist/saved-data');
  nativeData(protectedData);
  const unsafe = run(['build', '--cocos-data', protectedData], dir);
  assert.equal(unsafe.status, 1);
  assert.match(unsafe.stderr, /不能位于 dist/);
  assert.ok(fs.existsSync(path.join(protectedData, 'main.js')));
  assert.equal(fs.existsSync(path.join(dir, 'dist/dist.ios.dgz')), false);
});

test('debug serves the generated platform package without an RN entry', async t => {
  const dir = fixture(t);
  copyTemplate(dir);
  nativeData(path.join(dir, 'export'));
  const debugUrl = new URL('../src/debug.mjs', import.meta.url).href;
  const validatorsUrl = new URL('../src/validators.mjs', import.meta.url).href;
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    import { ConfigValidator } from ${JSON.stringify(validatorsUrl)};
    import { mpDebugShell } from ${JSON.stringify(debugUrl)};
    import fs from 'node:fs';
    ConfigValidator.validateNetworkConfig = async () => ({isValid: true, host: '127.0.0.1'});
    await mpDebugShell(JSON.parse(fs.readFileSync('app.json')).htyf, false, {
      nonInteractive: true, cocos: { dataDir: 'export' },
    });
  `], { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', data => { output += data; });
  child.stderr.on('data', data => { output += data; });
  const exited = new Promise(resolve => child.once('exit', resolve));
  t.after(async () => { child.kill('SIGTERM'); await exited; });
  const deadline = Date.now() + 15000;
  while (!output.includes('调试服务器已启动')) {
    if (child.exitCode !== null || Date.now() > deadline) assert.fail(output || 'Debug startup timed out');
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  const config = JSON.parse(fs.readFileSync(path.join(dir, 'dist/app.json')));
  assert.match(config.zipUrl, /\/dist\.ios\.dgz$/);
  const metadataResponse = await fetch(config.appUrlConfig);
  assert.equal(metadataResponse.status, 200);
  assert.equal((await metadataResponse.json()).engine, 'cocos');
  const packageResponse = await fetch(config.zipUrl);
  assert.equal(packageResponse.status, 200);
  const zip = new AdmZip(Buffer.from(await packageResponse.arrayBuffer()));
  assert.ok(zip.getEntry('ios/main.js'));
});
