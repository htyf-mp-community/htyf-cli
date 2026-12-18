import { t } from './i18n.mjs';
import fs from 'fs';
import path from 'path';
import { execa } from 'execa';
import { requireCjs } from './cjs.mjs';

const fse = requireCjs('fs-extra');
import { Logger } from './logger.mjs';

/**
 * 模板处理器类
 */
export class TemplateProcessor {
  constructor(config) {
    this.config = config;
  }

  async cloneRepository(repoUrl, tmpdir, options = {}) {
    Logger.info(t('正在克隆模板仓库...'));
    Logger.debug(t`仓库地址: ${repoUrl}`);
    Logger.debug(t`目标目录: ${tmpdir}`);
    
    try {
      await execa('git', ['clone', '--depth', '1', repoUrl, tmpdir], {
        timeout: 60000, // 60秒超时
        ...(options.nonInteractive ? { env: { GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' } } : {})
      });
      Logger.success(t('模板仓库克隆完成'));
    } catch (error) {
      if (error.code === 'ENOTFOUND') {
        throw new Error(t('网络连接失败，请检查网络连接或尝试使用其他镜像源'));
      } else if (error.code === 'ECONNREFUSED') {
        throw new Error(t('连接被拒绝，请检查防火墙设置或网络配置'));
      } else if (error.exitCode === 128) {
        throw new Error(t('Git仓库访问失败，请检查仓库地址是否正确'));
      } else if (error.signal === 'SIGTERM' || error.timedOut) {
        throw new Error(t('克隆操作超时，请检查网络连接或稍后重试'));
      } else {
        throw new Error(t`克隆失败: ${error.message}`);
      }
    }
  }

  cleanupUnusedTemplates(tmpdir, templateType) {
    const pathsToRemove = [
      path.join(tmpdir, 'cli'),
      path.join(tmpdir, '.git'),
      path.join(tmpdir, 'docs'),
      path.join(tmpdir, 'README.md')
    ];

    const selectedTemplate = this.config.templates[templateType];
    if (selectedTemplate) {
      const selectedPath = path.join(tmpdir, selectedTemplate.tempPath);
      Object.values(this.config.templates).forEach((template) => {
        const templatePath = path.join(tmpdir, template.tempPath);
        if (templatePath !== selectedPath) {
          pathsToRemove.push(templatePath);
        }
      });
      pathsToRemove.push(path.join(selectedPath, '.git'));
    }

    pathsToRemove.forEach(pathToRemove => {
      try {
        if (fs.existsSync(pathToRemove)) {
          fse.removeSync(pathToRemove);
          Logger.debug(t`已移除: ${pathToRemove}`);
        }
      } catch (err) {
        Logger.warn(t`移除失败: ${pathToRemove}`, err.message);
      }
    });
  }

  processTemplate(appRootPath, templateType) {
    const template = this.config.templates[templateType];
    if (!template) {
      throw new Error(t`不支持的模板类型: ${templateType}`);
    }

    // A newly published CLI can fetch the previous template revision from Git.
    // Upgrade only the previous release pins, never a newer or custom dependency.
    const manifest = path.join(appRootPath, 'package.json');
    if (!fs.existsSync(manifest)) return;
    const pkg = JSON.parse(fs.readFileSync(manifest, 'utf8'));
    let changed = false;
    for (const deps of [pkg.dependencies, pkg.devDependencies]) {
      if (deps?.['@htyf-mp/cli'] === '0.7.19') {
        deps['@htyf-mp/cli'] = requireCjs('../package.json').version;
        changed = true;
      }
      if (templateType === 'taro-template' && deps?.['@htyf-mp/taro-plugin-platform'] === '0.7.13') {
        deps['@htyf-mp/taro-plugin-platform'] = '0.7.14';
        changed = true;
      }
    }
    if (changed) fs.writeFileSync(manifest, JSON.stringify(pkg, null, 2) + '\n');

  }

}

