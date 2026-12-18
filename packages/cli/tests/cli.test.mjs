import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCliArgs } from '../src/cli-options.mjs';

import { setLocale } from '../src/i18n.mjs';
setLocale('zh-CN');

const entry = fileURLToPath(new URL('../src/index.mjs', import.meta.url));
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'htyf-cli-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function run(args, cwd) {
  const result = spawnSync(process.execPath, [entry, ...args], { cwd, env: { ...process.env, HTYF_LANG: 'zh-CN' }, encoding: 'utf8', timeout: 10000 });
  assert.ifError(result.error);
  return result;
}

test('TTY keeps menu; non-TTY and explicit automation never open a menu', () => {
  assert.equal(parseCliArgs([], true).command, 'interactive');
  assert.throws(() => parseCliArgs([], false), /必须指定命令/);
  assert.throws(() => parseCliArgs(['--non-interactive'], true), /必须指定命令/);
  assert.equal(parseCliArgs(['debug'], true).command, 'debug');
  assert.equal(parseCliArgs(['--debug'], true).command, 'interactive');
});

test('aliases and strict validation', () => {
  assert.equal(parseCliArgs(['--clean', 'cache']).cleanType, 'cache');
  assert.equal(parseCliArgs(['--sync-deps']).command, 'sync-deps');
  assert.equal(parseCliArgs(['mp-build']).command, 'build');
  assert.equal(parseCliArgs(['init', '--name', 'my-app', '--display-name', '测试', '--template', 'taro']).values.template, 'taro-template');
  for (const template of ['cocos', 'cocos-template']) {
    assert.equal(parseCliArgs(['init', '--name', 'my-app', '--display-name', '测试', '--template', template]).values.template, 'cocos-template');
  }
  for (const args of [ ['bogus'], ['build', '--platform', 'linux'], ['build', '--version', 'next'],
    ['init'], ['clean', '../outside'], ['build', '--name', 'oops'], ['--clean', '--sync-deps'], ['build', '--typo'] ]) {
    assert.throws(() => parseCliArgs(args), undefined, args.join(' '));
  }
});

test('help is side-effect free, even with a mutation command', t => {
  const dir = fixture(t);
  fs.mkdirSync(path.join(dir, 'dist'));
  assert.equal(run(['clean', '--help'], dir).status, 0);
  assert.deepEqual(fs.readdirSync(dir), ['dist']);
  const result = run([], dir);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /必须指定命令/);
});

test('clean respects --project and preserves unrelated files', t => {
  const cwd = fixture(t), project = fixture(t);
  for (const dir of [cwd, project]) {
    fs.mkdirSync(path.join(dir, 'dist'));
    fs.writeFileSync(path.join(dir, 'keep.txt'), 'keep');
  }
  const result = run(['clean', 'build', '--project', project], cwd);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.existsSync(path.join(project, 'dist')), false);
  assert.equal(fs.existsSync(path.join(cwd, 'dist')), true);
  assert.equal(fs.readFileSync(path.join(project, 'keep.txt'), 'utf8'), 'keep');
});

test('sync-deps runs without stdin and fails on missing package.json', t => {
  const dir = fixture(t);
  assert.equal(run(['sync-deps'], dir).status, 1);
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ dependencies: { '@callstack/repack': '0.0.0', 'react-native-worklets': 'workspace:*', unrelated: '1.2.3' } }));
  const result = run(['sync-deps'], dir);
  assert.equal(result.status, 0, result.stderr);
  const deps = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'))).dependencies;
  assert.notEqual(deps['@callstack/repack'], '0.0.0');
  assert.equal(deps['react-native-worklets'], 'workspace:*');
  assert.equal(deps.unrelated, '1.2.3');
});

test('build fails without prompting for missing config or version', t => {
  const dir = fixture(t);
  assert.equal(run(['build'], dir).status, 1);
  fs.writeFileSync(path.join(dir, 'app.json'), '{"htyf":{"name":"test"}}');
  const result = run(['build'], dir);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--version/);
  assert.equal(fs.readFileSync(path.join(dir, 'app.json'), 'utf8'), '{"htyf":{"name":"test"}}');
});

test('init refuses existing target before cloning', t => {
  const dir = fixture(t);
  fs.mkdirSync(path.join(dir, 'my-app'));
  const result = run(['init', '--name', 'my-app', '--display-name', '测试', '--template', 'app'], dir);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /目录已存在/);
});

test('Godot automation options propagate; invalid executable fails without prompting', async t => {
  const dir = fixture(t);
  const { promptGodotOptions, exportGodot } = await import('../src/export_godot.mjs');
  const options = await promptGodotOptions({ nonInteractive: true, projectDir: dir,
    targetBaseDir: dir, name: 'test', preset: 'iOS', platform: 'ios', godotBin: path.join(dir, 'missing') });
  assert.equal(options.nonInteractive, true);
  assert.equal(options.name, 'test');
  await assert.rejects(exportGodot(options), /不可执行/);
  await assert.rejects(promptGodotOptions({ nonInteractive: true }), /缺少/);
});

test('game template includes pinned Godot AI editor tooling and excludes it from exports', () => {
  const packageRoot = fileURLToPath(new URL('..', import.meta.url));
  const gameTemplate = path.join(packageRoot, '_godot_temp_');
  const project = fs.readFileSync(path.join(gameTemplate, 'project.godot'), 'utf8');
  const plugin = fs.readFileSync(path.join(gameTemplate, 'addons/godot_ai/plugin.cfg'), 'utf8');
  const integration = fs.readFileSync(path.join(gameTemplate, 'GODOT_AI.md'), 'utf8');

  assert.match(project, /enabled=PackedStringArray\([^\n]*"res:\/\/addons\/godot_ai\/plugin\.cfg"/);
  assert.match(plugin, /version="4\.2\.1"/);
  assert.match(integration, /dec0d18f381e6769bd4befee856572ee1ac0d77f189e9ceb41d3d1949ed7cf97/);
  assert.ok(fs.existsSync(path.join(gameTemplate, 'addons/godot_ai/LICENSE')));
  assert.ok(fs.existsSync(path.join(gameTemplate, 'addons/godot_ai/utils/release_verifier.gd')));

  for (const presetsPath of [
    path.join(gameTemplate, 'export_presets.cfg'),
    path.join(packageRoot, 'src/export_presets.cfg'),
  ]) {
    const presets = fs.readFileSync(presetsPath, 'utf8');
    const platformPresets = presets.split(/(?=\[preset\.\d+\]\s)/)
      .filter(section => /platform="(?:Android|iOS)"/.test(section));
    assert.equal(platformPresets.length, 2);
    for (const preset of platformPresets) {
      assert.match(preset, /exclude_filter="addons\/godot_ai\/\*\*"/);
    }
  }
});

test('app and Taro templates target the RN 0.88 next host', () => {
  const packageRoot = fileURLToPath(new URL('..', import.meta.url));
  const shared = JSON.parse(fs.readFileSync(path.join(packageRoot, 'src/shared-output.json')));
  assert.equal(shared['react-native'], '0.88.2');
  assert.equal(shared['@callstack/repack'], '5.5.0');
  assert.equal(shared.expo, '58.1.2');
  assert.equal(shared['react-native-worklets'], '0.14.1');
  for (const template of ['_apps_temp_', '_taro_temp_']) {
    const pkg = JSON.parse(fs.readFileSync(path.join(packageRoot, template, 'package.json')));
    assert.equal(pkg.dependencies.react, '19.3.1', `${template}: react`);
    for (const plugin of ['@callstack/repack-plugin-expo-modules', '@callstack/repack-plugin-reanimated']) {
      assert.equal(pkg.devDependencies[plugin], shared['@callstack/repack'], `${template}: ${plugin}`);
    }
    for (const [name, version] of Object.entries(pkg.dependencies)) {
      if (shared[name]) assert.equal(version, shared[name], `${template}: ${name}`);
    }
  }
});

test('all project templates pin the released CLI version', () => {
  const root = new URL('../', import.meta.url);
  const { version } = JSON.parse(fs.readFileSync(new URL('package.json', root)));
  for (const template of ['_apps_temp_', '_cocos_temp_', '_godot_temp_', '_taro_temp_']) {
    const pkg = JSON.parse(fs.readFileSync(new URL(template + '/package.json', root)));
    assert.equal(pkg.devDependencies?.['@htyf-mp/cli'] ?? pkg.dependencies?.['@htyf-mp/cli'], version, template);
  }
});

test('Taro template pins the platform release matching Taro 4.3.3', () => {
  const packageRoot = fileURLToPath(new URL('..', import.meta.url));
  const pkg = JSON.parse(fs.readFileSync(path.join(packageRoot, '_taro_temp_/package.json')));
  for (const [name, version] of Object.entries({ ...pkg.dependencies, ...pkg.devDependencies })) {
    if (name.startsWith('@htyf-mp/taro-') || name.startsWith('@htyf-mp/stylelint-')) {
      assert.equal(version, name === '@htyf-mp/taro-plugin-platform' ? '0.7.14' : '0.7.13', name);
    }
  }
});

test('Taro template keeps official Taro packages on the same release', () => {
  const packageRoot = fileURLToPath(new URL('..', import.meta.url));
  const pkg = JSON.parse(fs.readFileSync(path.join(packageRoot, '_taro_temp_/package.json')));
  const dependencies = { ...pkg.dependencies, ...pkg.devDependencies };
  assert.equal(dependencies['@tarojs/cli'], '4.3.3');
  for (const [name, version] of Object.entries(dependencies)) {
    if (name.startsWith('@tarojs/') || name === 'babel-preset-taro' || name === 'eslint-config-taro') {
      assert.equal(version, dependencies['@tarojs/cli'], name);
    }
  }
});

test('non-interactive Taro packaging rejects an older platform before opening its menu', t => {
  const dir = fixture(t);
  const guard = 'check-htyf-toolchain.cjs';
  const manifest = path.join(dir, 'package.json');
  fs.writeFileSync(manifest, '{}');
  fs.copyFileSync(new URL('../_taro_temp_/scripts/' + guard, import.meta.url), path.join(dir, guard));
  const install = (name, dependencies = {}) => {
    const target = path.join(dir, 'node_modules', name);
    fs.mkdirSync(target, { recursive: true });
    fs.writeFileSync(path.join(target, 'package.json'), JSON.stringify({ name, version: '4.3.3', dependencies }));
  };
  const check = () => spawnSync(process.execPath, [guard], { cwd: dir, encoding: 'utf8' });
  install('@tarojs/cli');
  install('@htyf-mp/taro-rn-runner', { '@tarojs/helper': '4.3.3' });
  install('@htyf-mp/taro-plugin-platform', { '@tarojs/service': '4.2.0' });
  const old = check();
  assert.equal(old.status, 1);
  assert.match(old.stderr, /@tarojs\/service@4.2.0/);
  install('@htyf-mp/taro-plugin-platform', { '@tarojs/service': '4.3.3' });
  assert.equal(check().status, 0);
  install('@htyf-mp/taro-rn');
  fs.writeFileSync(manifest, JSON.stringify({ dependencies: { '@htyf-mp/taro-rn': '4.3.4' } }));
  const stale = check();
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /@htyf-mp\/taro-rn.*4\.3\.3.*4\.3\.4/);
});

test('RN template uses a renderer matching its React version', () => {
  const packageRoot = fileURLToPath(new URL('..', import.meta.url));
  const pkg = JSON.parse(fs.readFileSync(path.join(packageRoot, '_apps_temp_/package.json')));
  assert.equal(pkg.devDependencies['react-test-renderer'], pkg.dependencies.react);
});

test('app and Taro templates use the CLI shared native versions', () => {
  const packageRoot = fileURLToPath(new URL('..', import.meta.url));
  const shared = JSON.parse(fs.readFileSync(path.join(packageRoot, 'src/shared-output.json')));
  for (const template of ['_apps_temp_', '_taro_temp_']) {
    const pkg = JSON.parse(fs.readFileSync(path.join(packageRoot, template, 'package.json')));
    for (const dependency of ['@callstack/repack', 'react-native-reanimated', 'react-native-worklets']) {
      assert.equal(pkg.dependencies[dependency], shared[dependency], `${template}: ${dependency}`);
    }
  }
});

test('CLI webpack configuration passes shared versions to Module Federation', async () => {
  const packageRoot = fileURLToPath(new URL('..', import.meta.url));
  const shared = JSON.parse(fs.readFileSync(path.join(packageRoot, 'src/shared-output.json')));
  const { default: makeConfig } = await import('../src/webpack.config.mjs');
  const previousLog = console.log;
  let config;
  try {
    console.log = () => {};
    config = makeConfig({ platform: 'ios' });
  } finally {
    console.log = previousLog;
  }
  const federation = config.plugins.find(plugin => plugin.constructor.name === 'ModuleFederationPluginV2');
  assert.ok(federation);
  for (const dependency of ['@callstack/repack', 'react-native-reanimated', 'react-native-worklets']) {
    assert.equal(federation.config.shared[dependency].version, shared[dependency]);
  }
});

for (const [kind, relativePath, repository] of [
  ['taro', 'packages/cli/_taro_temp_', 'htyf-cli'],
  ['app', 'packages/cli/_apps_temp_', 'htyf-cli'],
  ['game', 'packages/cli/_godot_temp_', 'htyf-cli'],
  ['cocos', 'packages/cli/_cocos_temp_', 'htyf-cli'],
]) test(`init creates ${kind} from its repository without prompting`, async t => {
  const dir = fixture(t);
  const { ProjectInitializer } = await import('../src/project-initializer.mjs');
  const initializer = new ProjectInitializer();
  initializer.getUserInputs = () => { throw new Error('unexpected prompt'); };
  initializer.showSuccessInfo = () => {};
  initializer.processor.cloneRepository = async (_repo, tmp, options) => {
    assert.equal(options.nonInteractive, true);
    assert.equal(_repo, `https://github.com/htyf-mp-community/${repository}.git`);
    const template = path.join(tmp, relativePath);
    fs.mkdirSync(template, { recursive: true });
    fs.writeFileSync(path.join(template, 'app.json'), '{"other":"preserved"}');
    fs.writeFileSync(path.join(template, 'package.json'), JSON.stringify({
      devDependencies: { '@htyf-mp/cli': '0.7.19' },
      dependencies: kind === 'taro' ? { '@htyf-mp/taro-plugin-platform': '0.7.13' } : {}
    }));
    if (kind === 'taro') fs.writeFileSync(path.join(template, 'htyf.config.json'), JSON.stringify({
      name: 'template-demo', appid: 'template-id', assetsHost: 'https://example.com/resources', miniprogramRoot: 'dist/'
    }));
  };
  const cwd = process.cwd();
  try {
    process.chdir(dir);
    await initializer.initialize({ nonInteractive: true, name: 'my-app', displayName: '测试', template: `${kind}-template` });
    const config = JSON.parse(fs.readFileSync(path.join(dir, 'my-app/app.json')));
    const generated = JSON.parse(fs.readFileSync(path.join(dir, 'my-app/package.json')));
    assert.equal(generated.devDependencies['@htyf-mp/cli'], JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url))).version);
    if (kind === 'taro') assert.equal(generated.dependencies['@htyf-mp/taro-plugin-platform'], '0.7.14');
    assert.equal(config.other, 'preserved');
    assert.equal(config.htyf.name, 'my-app');
    assert.equal(config.htyf.projectname, '测试');
    assert.match(config.htyf.appid, /^htyfapp/);
    assert.equal(config.htyf.type, ['game', 'cocos'].includes(kind) ? 'game' : 'app');
    assert.equal(config.htyf.engine, kind === 'cocos' ? 'cocos' : undefined);
    if (kind === 'taro') {
      const taro = JSON.parse(fs.readFileSync(path.join(dir, 'my-app/htyf.config.json')));
      assert.equal(taro.name, config.htyf.name);
      assert.equal(taro.appid, config.htyf.appid);
      assert.equal(taro.assetsHost, 'https://example.com/resources');
      assert.equal(taro.miniprogramRoot, 'dist/');
      assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'my-app/package.json'))).version, config.htyf.version);
    }
  } finally {
    process.chdir(cwd);
  }
});

test('build produces a package and preserves version unless explicitly provided', t => {
  const dir = fixture(t);
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ scripts: { 'build:h5': 'node build.cjs' } }));
  fs.writeFileSync(path.join(dir, 'build.cjs'), "const fs = require('fs'); fs.mkdirSync('dist/h5', {recursive:true}); fs.writeFileSync('dist/h5/index.html', '<h1>test</h1>');");
  const config = { other: true, htyf: { name: 'test', appid: 'testapp', version: '1.0.0', type: 'web', host: 'https://example.com' } };
  const configPath = path.join(dir, 'app.json');
  fs.writeFileSync(configPath, JSON.stringify(config));
  let result = run(['build'], dir);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /构建产物:/);
  assert.ok(fs.statSync(path.join(dir, 'dist/dist.dgz')).size > 0);
  const shareQrPath = path.join(dir, 'dist/qrcode.png');
  const firstShareQr = fs.readFileSync(shareQrPath);
  assert.equal(firstShareQr.subarray(1, 4).toString(), 'PNG');
  const shareUrl = result.stdout.match(/https:\/\/mp\.dagouzhi\.com\/share\?data=\S+/)?.[0];
  assert.ok(shareUrl, result.stdout);
  assert.deepEqual(JSON.parse(new URL(shareUrl).searchParams.get('data')),
    JSON.parse(fs.readFileSync(path.join(dir, 'dist/app.json'))));
  assert.ok(result.stdout.indexOf('分享二维码已生成:') > result.stdout.indexOf('压缩包已创建:'));
  assert.equal(JSON.parse(fs.readFileSync(configPath)).htyf.version, '1.0.0');
  result = run(['build', '--version', '1.2.3', '--platform', 'android'], dir);
  assert.equal(result.status, 0, result.stderr);
  const updated = JSON.parse(fs.readFileSync(configPath));
  assert.equal(updated.htyf.version, '1.2.3');
  assert.equal(updated.other, true);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'dist/dist/app.json'))).version, '1.2.3');
  assert.notDeepEqual(fs.readFileSync(shareQrPath), firstShareQr);
  const updatedShareUrl = result.stdout.match(/https:\/\/mp\.dagouzhi\.com\/share\?data=\S+/)?.[0];
  assert.equal(JSON.parse(new URL(updatedShareUrl).searchParams.get('data')).version, '1.2.3');
  assert.notDeepEqual(fs.readFileSync(path.join(dir, 'dist/dist/qrcode.png')), fs.readFileSync(shareQrPath));
});

test('Taro builds use the project script, preserve versions and forward the platform', t => {
  const dir = fixture(t);
  const pkg = { version: '1.2.3', scripts: {
    'build:htyf': 'exit 1', 'build:htyf:mp': 'node capture.cjs'
  }};
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(pkg));
  fs.writeFileSync(path.join(dir, 'htyf.config.json'), JSON.stringify({
    name: 'demo', appid: 'demo-1', assetsHost: 'https://example.com'
  }));
  fs.writeFileSync(path.join(dir, 'capture.cjs'), `
    const fs = require('node:fs');
    const platform = process.argv.at(-1);
    fs.mkdirSync('dist_htyf', {recursive:true});
    for (const file of ['app.json', 'manifest.json', 'dist.dgz', 'qrcode.png']) {
      if (platform === 'android' && file === 'qrcode.png' && fs.existsSync('skip-qr')) continue;
      fs.writeFileSync('dist_htyf/' + file, platform + (fs.existsSync('skip-qr') ? '-new' : ''));
    }
    fs.writeFileSync('result.json', JSON.stringify([process.env.HTYF_BUILD_MODE, ...process.argv.slice(2)]));
  `);
  const doctor = run(['doctor', '--json', '--project', dir]);
  assert.equal(JSON.parse(doctor.stdout).ok, true, doctor.stdout);
  for (const args of [['build', '--version', '2.0.0'], ['debug'], ['sync-deps'], ['build', '--godot-bin', 'x']]) {
    assert.equal(run(args, dir).status, 1);
    assert.equal(fs.existsSync(path.join(dir, 'result.json')), false);
  }
  for (const platform of ['ios', 'android']) {
    const result = run(['build', '--project', dir, '--non-interactive', ...(platform === 'ios' ? [] : ['--platform', platform])]);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'result.json'))), ['mp', '--platform', platform]);
  }
  const release = path.join(dir, 'dist_htyf_releases');
  const check = (platform, expected) => {
    for (const file of ['app.json', 'manifest.json', 'dist.dgz', 'qrcode.png']) {
      assert.equal(fs.readFileSync(path.join(release, platform, file), 'utf8'), expected);
    }
  };
  check('ios', 'ios');
  check('android', 'android');
  fs.writeFileSync(path.join(dir, 'skip-qr'), '');
  const failed = run(['build', '--platform', 'both'], dir);
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /qrcode.png/);
  check('ios', 'ios-new');
  check('android', 'android');
  assert.deepEqual(fs.readdirSync(release).sort(), ['android', 'ios']);
  assert.equal(fs.existsSync(path.join(dir, 'app.json')), false);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'))), pkg);
});

test('Taro doctor catches invalid release inputs and old templates never fall back to RN', async t => {
  const { taroChoices } = await import('../src/taro.mjs');
  const dir = fixture(t);
  const scripts = { 'build:htyf': 'exit 0', 'build:h5': 'exit 0' };
  assert.deepEqual(taroChoices(scripts).map(c => c.value), ['build:htyf', 'build:h5']);
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ version: 'bad', scripts }));
  fs.writeFileSync(path.join(dir, 'htyf.config.json'), JSON.stringify({
    name: 'test', appid: 'demo', assetsHost: 'https://example.com/?token=private'
  }));
  const result = run(['doctor', '--json'], dir);
  assert.equal(result.status, 1);
  assert.doesNotMatch(result.stdout, /token=private/);
  assert.deepEqual(JSON.parse(result.stdout).checks.filter(c => !c.ok).map(c => c.id),
    ['config', 'version', 'build:htyf:mp']);
  const build = run(['build'], dir);
  assert.equal(build.status, 1);
  assert.match(build.stderr, /build:htyf:mp/);
});
