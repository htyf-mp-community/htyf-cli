# HTYF CLI

[English](README.md) · **简体中文** · [繁體中文](README.zh-TW.md)

为红糖云服客户端创建、构建和调试 React Native、Taro、Godot 与 Cocos Creator 小程序。

## 快速开始

使用 **Node.js 22.13.0 或更新版本**及 Git；同时满足所选模板的引擎要求。源码功能可能先于 npm 发布，执行前检查安装版本：

```sh
npx --yes @htyf-mp/cli --help
npx --yes @htyf-mp/cli --cli-version
```

源码安装参照仓库 README，使用 `node /absolute/path/to/htyf-cli/packages/cli/src/index.mjs --help` 检查当前能力。

```sh
# 不带子命令时进入交互菜单，需在终端执行
htyf --lang zh-CN
htyf --help --lang en

# --project 指定新项目的父目录；不会自动安装依赖
htyf init --name my-app --display-name "我的应用" --template app --project ./workspace
cd workspace/my-app
pnpm install
htyf doctor --lang zh-CN
htyf doctor --json
htyf build --version 1.0.0 --platform ios
htyf debug --platform ios
```

`htyf` 可替换为 `npx --yes @htyf-mp/cli` 或 `htyf-mp`。目标目录存在时失败，不覆盖文件。显示名称支持 2–40 个 Unicode 字母、数字、空格、连字符或下划线；带空格的名称与路径需加引号。目录名以小写字母开头，允许小写字母、数字和连字符，最多 64 个字符。

## 语言

`--lang en|zh-CN|zh-TW` 控制帮助、菜单、询问、校验和 CLI 日志。优先级为 `--lang` → `HTYF_LANG` → `LC_ALL` → `LC_MESSAGES` → `LANG` → 英文。`zh-Hant`、`zh-TW`、`zh-HK` 选择繁体中文。第三方工具保留其输出语言；项目标识、路径、用户数据与二维码内容不翻译。

```sh
HTYF_LANG=zh-CN htyf --help
htyf build --project "/path/to/My Project" --lang zh-TW
```

## 模板与命令

| `--template` | 目标 | 构建 |
| --- | --- | --- |
| `app` | React Native 小程序 | `htyf build` |
| `taro` | Taro 多端应用 | 模板中的 `pnpm run build:htyf` |
| `game` | Godot 游戏 | `htyf build --godot-bin /path/to/godot` |
| `cocos` | Cocos Creator 3.8.8 游戏 | `htyf build --cocos-bin /path/to/CocosCreator` |

含 `build:htyf:mp` 脚本的 Taro 项目可运行 `htyf build --platform both`，沿用 package.json 版本，依次构建 iOS 和 Android。CLI 将四份发布文件分别保存到 `dist_htyf_releases/ios/` 和 `dist_htyf_releases/android/`。单端构建只更新对应平台目录。新版 Taro 插件也支持 `--platform both`，并保留最近一次产物到 `dist_htyf/`。

支持完整 `*-template` 名称，不提供 Web 初始化模板。既有 Web 项目可使用自身 H5 构建脚本。RN/Godot/Cocos 模板由 htyf-cli 维护；Taro 工具链和权威模板位于 [htyf-taro](https://github.com/htyf-mp-community/htyf-taro)。

| 命令 | 行为 |
| --- | --- |
| `init` | 必填 `--name`、`--display-name`、`--template`；下载模板，不安装依赖 |
| `build` | 打包 iOS（默认）或 Android 资源；省略 `--version` 保留现有版本 |
| `debug` | 启动本地服务，保持运行并用客户端扫码；Ctrl+C 停止 |
| `doctor [--json]` | 检查 Node、Git、package.json 和 app.json；只读、不联网，不验证引擎及真机 |
| `sync-deps` | 按 shared-output.json 更新相关依赖版本；检查差异后重新安装 |
| `clean [范围]` | 立即删除生成文件；范围为 `all`（默认）、`build`、`temp`、`logs`、`cache` |

子命令不询问问题。`--non-interactive` 显式要求指定命令；无终端且无命令时立即失败。`--project` 默认当前目录，其他相对路径基于此目录。`--debug` 为详细日志；`debug` 为真机调试。`--cli-version`、`-v` 或单独 `--version` 显示 CLI 版本；`build --version x.y.z` 设置应用版本。

成功退出码 `0`，参数或执行失败 `1`。`doctor --json` 输出含 `ok`、`locale`、`project`、`checks` 的 JSON；其他命令输出可读日志，构建完成打印产物路径。兼容 `--clean`、`--sync-deps`、`mp-build`、`mp-debug`；`--help` 不执行操作。

## 游戏导出

```sh
htyf build --project ./my-game --platform android --version 1.0.0 \
  --godot-bin /path/to/godot --godot-preset Android
htyf build --project ./my-cocos --platform ios --cocos-bin /path/to/CocosCreator
htyf build --project ./my-cocos --platform android --cocos-data ./build/android/data
```

Godot 支持 `--godot-project`、`--godot-preset` 与环境变量 `GODOT_EDITOR`。Cocos 固定 Creator **3.8.8**，通过 `--cocos-bin`、`COCOS_CREATOR` 或 macOS 自动查找定位。`--cocos-config` 默认 `build-cocos.json`；`--cocos-data` 校验引擎与平台后打包已有资源，必须在 `dist` 之外。Cocos 配置要求 `htyf.type: "game"` 和 `htyf.engine: "cocos"`。iOS、Android 分别导出，`debug` 支持相同引擎参数。

## 分享与验证

RN/Web 产物为 `dist/dist.dgz`；Godot/Cocos 为 `dist/dist.ios.dgz` 或 `dist/dist.android.dgz`，以实际输出为准。`dist/qrcode.png` 为分享码；包内二维码为资源下载码。先将配置与资源上传至 `appUrlConfig`、`zipUrl`，再供远程使用。打包不会发布文件，也不会生成独立 APK/IPA。

下载[红糖云服客户端](https://mp.dagouzhi.com)，扫码添加、打开项目，检查导航、核心交互、加载／失败状态、安全区及宿主接口。本地调试需要手机可访问电脑的局域网地址与端口。

[官网文档](https://mp.dagouzhi.com/docs) · [AI 迁移 Skill](https://github.com/htyf-mp-community/htyf-skills) · [问题反馈](https://github.com/htyf-mp-community/htyf-cli/issues)
