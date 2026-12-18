import { t } from './i18n.mjs';
import { parseArgs } from 'node:util';

import help from './locales/help.json' with { type: 'json' };
import { configureLocale, getLocale } from './i18n.mjs';
import { validateAppName, validateDisplayName } from './name-validation.mjs';

export const getHelp = () => help[getLocale()];

export function parseCliArgs(args, isTTY = Boolean(process.stdin.isTTY)) {
  configureLocale(args);
  const withoutLanguage = args.filter((arg, index) => arg !== '--lang' && args[index - 1] !== '--lang' && !arg.startsWith('--lang='));
  if (withoutLanguage.length === 1 && withoutLanguage[0] === '--version') return { cliVersion: true };
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: {
    help: { type: 'boolean', short: 'h' },
    'cli-version': { type: 'boolean', short: 'v' }, json: { type: 'boolean' }, debug: { type: 'boolean' },
    'non-interactive': { type: 'boolean' }, clean: { type: 'boolean' },
    'sync-deps': { type: 'boolean' },
    ...Object.fromEntries(['lang', 'project', 'name', 'display-name', 'template', 'version', 'platform',
      'godot-bin', 'godot-project', 'godot-preset', 'cocos-bin', 'cocos-config', 'cocos-data'].map(key => [key, { type: 'string' }]))
  }});
  if (values.help || positionals[0] === 'help') return { help: true };
  if (values['cli-version']) return { cliVersion: true };
  const commands = [...positionals];
  if (values.clean && values['sync-deps']) throw new Error(t('不能同时指定多个命令'));
  if (values.clean) commands.unshift('clean');
  if (values['sync-deps']) commands.unshift('sync-deps');
  let command = commands.shift();
  command = ({ 'mp-build': 'build', 'mp-debug': 'debug' })[command] || command;
  if (!command) {
    if (values['non-interactive'] || !isTTY) throw new Error(t('非交互环境必须指定命令；运行 htyf --help 查看用法'));
    if (Object.keys(values).some(key => !['debug', 'project', 'lang'].includes(key))) throw new Error(t('请为参数指定子命令'));
    return { command: 'interactive', values };
  }
  const allowed = {
    init: ['name', 'display-name', 'template'],
    build: ['version', 'platform', 'godot-bin', 'godot-project', 'godot-preset', 'cocos-bin', 'cocos-config', 'cocos-data'],
    debug: ['version', 'platform', 'godot-bin', 'godot-project', 'godot-preset', 'cocos-bin', 'cocos-config', 'cocos-data'],
    doctor: ['json'], clean: ['clean'], 'sync-deps': ['sync-deps']
  };
  if (!Object.hasOwn(allowed, command)) throw new Error(t`未知命令: ${command}`);
  for (const key of Object.keys(values)) {
    if (!['project', 'debug', 'non-interactive', 'lang'].includes(key) && !allowed[command].includes(key)) {
      throw new Error(t`${command} 不支持 --${key}`);
    }
    if (typeof values[key] === 'string' && !values[key].trim()) throw new Error(t`--${key} 不能为空`);
  }
  const cleanType = command === 'clean' ? commands.shift() || 'all' : undefined;
  if (commands.length) throw new Error(t`多余参数: ${commands.join(' ')}`);
  if (cleanType && !['all', 'build', 'temp', 'logs', 'cache'].includes(cleanType)) throw new Error(t`无效清理类型: ${cleanType}`);
  if (values.version && !/^\d+\.\d+\.\d+$/.test(values.version)) throw new Error(t('--version 必须为 x.y.z'));
  if (values.platform && !(command === 'build' && values.platform === 'both') && !['ios', 'android'].includes(values.platform)) throw new Error(t('--platform 必须为 ios 或 android'));
  if (command === 'init') {
    for (const key of ['name', 'display-name', 'template']) if (!values[key]) throw new Error(t`init 缺少 --${key}`);
    values.template = values.template.replace(/-template$/, '') + '-template';
    if (!['taro-template', 'app-template', 'game-template', 'cocos-template'].includes(values.template)) throw new Error(t('无效模板类型'));
    if (!validateAppName(values.name)) throw new Error(t('目录名称格式应为 my-app'));
    if (!validateDisplayName(values['display-name'])) throw new Error(t('应用显示名需为 2–40 个字母、数字、空格、连字符或下划线'));
  }
  return { command, values, cleanType };
}
