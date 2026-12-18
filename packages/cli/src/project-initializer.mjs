import { t } from './i18n.mjs';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { randomUUID } from 'node:crypto';
import ora from 'ora';
import { requireCjs } from './cjs.mjs';

const fse = requireCjs('fs-extra');
const lodash = requireCjs('lodash');
import boxen from 'boxen';
import chalk from 'chalk';
import gradient from 'gradient-string';
import { input, confirm } from '@inquirer/prompts';
import select from '@inquirer/select';
import { Logger } from './logger.mjs';
import { CONSTANTS } from './constants.mjs';
import { ProjectConfig } from './config.mjs';
import { TemplateProcessor } from './template-processor.mjs';
import { FileSystemUtils } from './file-system.mjs';

/**
 * 项目初始化器类
 */
export class ProjectInitializer {
  constructor() {
    this.config = new ProjectConfig();
    this.processor = new TemplateProcessor(this.config);
  }

  async initialize(options = {}) {
    const spinner = ora(t('正在初始化项目...'));
    let tmpdir = null;
    let rootPath = null;

    // 信号处理：清理临时文件并停止 spinner
    const handleExit = () => {
      spinner.stop();
      Logger.info(t('\n正在清理临时文件...'));
      if (tmpdir && fs.existsSync(tmpdir)) {
        try {
          fse.removeSync(tmpdir);
          Logger.info(t('临时文件已清理'));
        } catch (error) {
          Logger.warn(t`清理临时文件时出错: ${error.message}`);
        }
      }
      Logger.info(t('已取消项目初始化'));
      process.exit(0);
    };

    process.once('SIGINT', handleExit);
    process.once('SIGTERM', handleExit);

    try {
      // 1. 获取用户输入
      const userInputs = options.nonInteractive ? {
        appName: options.name, displayName: options.displayName,
        templateType: options.template, nonInteractive: true, repoType: CONSTANTS.TEMPLATE_REPOS.GITHUB
      } : await this.getUserInputs();

      // 2. 验证输入
      const validation = this.validateInputs(userInputs);
      if (!validation.isValid) {
        process.removeListener('SIGINT', handleExit);
        process.removeListener('SIGTERM', handleExit);
        spinner.fail(t('输入验证失败'));
        throw new Error(validation.error);
      }

      // 3. 检查目录
      rootPath = path.join(process.cwd(), userInputs.appName);
      if (fs.existsSync(rootPath)) {
        process.removeListener('SIGINT', handleExit);
        process.removeListener('SIGTERM', handleExit);
        spinner.fail(t('目录已存在'));
        throw new Error(t`目录已存在: ${rootPath}`);
      }

      // 4. 创建项目（在此之前启动 spinner）
      spinner.start();
      spinner.text = t('正在初始化项目...');
      // 传递 tmpdir 引用以便清理
      await this.createProject(userInputs, rootPath, spinner, (dir) => {
        tmpdir = dir;
      });

      // 移除信号监听器
      process.removeListener('SIGINT', handleExit);
      process.removeListener('SIGTERM', handleExit);

      // 5. 显示成功信息
      this.showSuccessInfo(userInputs.appName, rootPath, userInputs.templateType);

    } catch (error) {
      process.removeListener('SIGINT', handleExit);
      process.removeListener('SIGTERM', handleExit);
      if (!options.nonInteractive && ['ExitPromptError', 'AbortError'].includes(error.name)) {
        spinner.stop();
        Logger.info(t('已取消项目初始化'));
        return;
      }
      spinner.fail(t('项目初始化失败'));
      Logger.error(t('初始化失败:'), error.message);
      if (options.nonInteractive) throw error;
      process.exitCode = 1;
      if (error.exitCode === 128) {
        Logger.error(t('Error: 目录已经存在。'));
      } else if (error.code === 'ENOTFOUND') {
        Logger.error(t('网络连接失败，请检查网络连接或尝试使用其他镜像源。'));
      } else if (error.code === 'ECONNREFUSED') {
        Logger.error(t('连接被拒绝，请检查防火墙设置或网络配置。'));
      }
    }
  }

  async getUserInputs() {
    Logger.info(t('\n开始收集项目信息...\n'));

    const appName = await input({
      message: t('输入应用程序目录名称'),
      default: 'my-htyf-mp',
      validate: (input) => {
        if (!this.config.validateAppName(input)) {
          return t('请以 my-app-name 格式输入您的应用程序英文目录名称');
        }
        return true;
      }
    });

    const displayName = await input({
      message: t('输入应用程序名称'),
      default: t('小程序'),
      validate: (input) => {
        if (!this.config.validateDisplayName(input)) {
          return t('应用显示名需为 2–40 个字母、数字、空格、连字符或下划线');
        }
        return true;
      }
    });

    const templateType = await select({
      message: t('请选择模板类型?'),
      choices: Object.entries(this.config.templates).map(([key, template]) => ({
        name: template.name,
        value: key
      }))
    });

    Logger.info(t`已选择模板: ${this.config.templates[templateType].name}`);

    const repoType = await select({
      message: t('请选择模板镜像?'),
      choices: [
        { name: t('GitHub (最新)'), value: CONSTANTS.TEMPLATE_REPOS.GITHUB },
      ]
    });

    return { appName, displayName, templateType, repoType };
  }

  validateInputs(inputs) {
    if (!this.config.validateAppName(inputs.appName)) return { isValid: false, error: t('应用目录名称格式无效') };
    if (!this.config.validateDisplayName(inputs.displayName)) return { isValid: false, error: t('应用显示名需为 2–40 个字母、数字、空格、连字符或下划线') };
    if (!Object.hasOwn(this.config.templates, inputs.templateType)) return { isValid: false, error: t('模板类型无效') };
    const pathValidation = FileSystemUtils.validatePath(inputs.appName);
    if (!pathValidation.isValid) {
      return { isValid: false, error: pathValidation.error };
    }

    return { isValid: true };
  }

  async createProject(userInputs, rootPath, spinner, setTmpdirCallback = null) {
    const { appName, displayName, templateType, repoType } = userInputs;

    // 创建临时目录
    spinner.text = t('正在准备临时目录...');
    const tmpdir = fs.mkdtempSync(path.join(os.tmpdir(), 'htyf-init-'));
    
    // 设置临时目录引用，以便在退出时清理
    if (setTmpdirCallback) {
      setTmpdirCallback(tmpdir);
    }

    try {
      // 克隆仓库
      spinner.text = t('正在克隆模板仓库...');
      const template = this.config.templates[templateType];
      await this.processor.cloneRepository(template.repository || repoType, tmpdir, { nonInteractive: userInputs.nonInteractive });

      // 确定应用根路径
      const appRootPath = path.join(tmpdir, template.tempPath);
      if (!fs.existsSync(appRootPath)) throw new Error(t`模板目录不存在: ${template.tempPath}`);

      // 清理不需要的文件
      spinner.text = t('正在清理模板文件...');
      this.processor.cleanupUnusedTemplates(tmpdir, templateType);

      // 处理模板
      spinner.text = t('正在处理模板...');
      this.processor.processTemplate(appRootPath, templateType);

      // 生成配置
      spinner.text = t('正在生成项目配置...');
      const appid = this.config.generateAppId();
      const projectConfig = this.config.createProjectConfig(appName, displayName, appid, 'portrait');

      // 根据模板类型设置 htyf.type（app / game / web）
      let appType = 'app';
      if ([CONSTANTS.TEMPLATE_TYPES.GAME_TEMPLATE, CONSTANTS.TEMPLATE_TYPES.COCOS_TEMPLATE].includes(templateType)) {
        appType = 'game';
      } else if (templateType === CONSTANTS.TEMPLATE_TYPES.APP_TEMPLATE) {
        appType = 'app';
      } else if (templateType === CONSTANTS.TEMPLATE_TYPES.TARO_TEMPLATE) {
        appType = 'app';
      }
      projectConfig.type = appType;
      if (templateType === CONSTANTS.TEMPLATE_TYPES.COCOS_TEMPLATE) {
        projectConfig.engine = 'cocos';
        const packagePath = path.join(appRootPath, 'package.json');
        const packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
        packageJson.name = appName;
        packageJson.uuid = randomUUID();
        fs.writeFileSync(packagePath, JSON.stringify(packageJson, null, 2) + '\n');
      }
      if (templateType === CONSTANTS.TEMPLATE_TYPES.TARO_TEMPLATE) {
        // The Taro packager reads its own config and package version, not app.json.htyf.
        const taroConfigPath = path.join(appRootPath, 'htyf.config.json');
        if (fs.existsSync(taroConfigPath)) {
          const taroConfig = JSON.parse(fs.readFileSync(taroConfigPath, 'utf8'));
          fs.writeFileSync(taroConfigPath, JSON.stringify({ ...taroConfig, name: appName, appid }, null, 2) + '\n');
        }
        const packagePath = path.join(appRootPath, 'package.json');
        const packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
        packageJson.version = projectConfig.version;
        fs.writeFileSync(packagePath, JSON.stringify(packageJson, null, 2) + '\n');
      }
      // 写入配置文件
      const configPath = path.join(appRootPath, 'app.json');
      let existingConfig = {};
      
      // 检查 app.json 是否存在
      if (fs.existsSync(configPath)) {
        // 如果存在，读取现有内容
        const existingContent = fs.readFileSync(configPath, 'utf-8');
        try {
          existingConfig = JSON.parse(existingContent);
        } catch (error) {
          Logger.warn(t('app.json 格式错误，将创建新配置'));
          existingConfig = {};
        }
      }
      
      // 添加 htyf 字段
      existingConfig.htyf = {
        ...(existingConfig?.htyf || {}),
        ...projectConfig
      };
      
      // 写入配置文件
      fs.writeFileSync(configPath, JSON.stringify(existingConfig, undefined, 2));

      // 清理临时文件
      spinner.text = t('正在清理临时文件...');
      const tempPath = path.join(appRootPath, '__TEMP__');
      if (fs.existsSync(tempPath)) {
        fse.removeSync(tempPath);
      }

      // 移动到目标目录
      spinner.text = t('正在创建项目目录...');

      // 创建过程中目录可能被其他进程占用；同样拒绝覆盖。
      if (fs.existsSync(rootPath)) throw new Error(t`目录已存在: ${rootPath}`);
      fse.moveSync(appRootPath, rootPath, { overwrite: false });

      // 清理临时目录
      fse.removeSync(tmpdir);

      spinner.succeed(t('项目创建完成'));

    } catch (error) {
      // 清理临时目录
      if (fs.existsSync(tmpdir)) {
        fse.removeSync(tmpdir);
      }
      throw error;
    }
  }

  showSuccessInfo(appName, rootPath, templateType) {
    console.log('\n' + boxen(
      gradient.rainbow(t('🎉 项目创建成功!')) + '\n\n' +
      chalk.cyan(t('项目名称: ')) + chalk.white(appName) + '\n' +
      chalk.cyan(t('项目路径: ')) + chalk.white(rootPath) + '\n\n' +
      chalk.yellow(t('下一步操作:')) + '\n' +
      (() => {
        const relativePath = path.relative(process.cwd(), rootPath);
        const commands = [];
        if (relativePath) {
          commands.push(chalk.white(`  cd ${relativePath}`));
        }

        if ([CONSTANTS.TEMPLATE_TYPES.GAME_TEMPLATE, CONSTANTS.TEMPLATE_TYPES.COCOS_TEMPLATE].includes(templateType)) {
          commands.push(chalk.white('  npm install'));
          if (templateType === CONSTANTS.TEMPLATE_TYPES.COCOS_TEMPLATE) {
            commands.push(chalk.white(t('  # 使用 Cocos Creator 3.8.8 打开当前目录；macOS 默认自动查找，其他位置设置 COCOS_CREATOR')));
            commands.push(chalk.white(t('  npm run build:ios  # 或 npm run build:android')));
          }
        } else if (templateType === CONSTANTS.TEMPLATE_TYPES.TARO_TEMPLATE) {
          commands.push(
            chalk.white('  pnpm install'),
            chalk.white('  pnpm run dev:htyf')
          );
        } else {
          commands.push(
            chalk.white('  pnpm install'),
            chalk.white('  pnpm run htyf')
          );
        }

        return commands.join('\n');
      })() + '\n\n' +
      chalk.blue(t('常用命令:')) + '\n' +
      chalk.white(templateType === CONSTANTS.TEMPLATE_TYPES.TARO_TEMPLATE
        ? [t('  npm run build:htyf  # 进入 Taro 平台菜单，选择打包或调试'),
          '  pnpm run build:htyf:mp --platform ios', '  pnpm run build:h5', '  pnpm run build:weapp'].join('\n')
        : t('  npx @htyf-mp/cli  # 打开构建与调试菜单')) + '\n' +
      chalk.gray(t('💡 提示: 使用 --debug 参数可以查看详细的调试信息')),
      {
        padding: 1,
        margin: 1,
        borderStyle: 'round',
        borderColor: 'green'
      }
    ));
  }
}

