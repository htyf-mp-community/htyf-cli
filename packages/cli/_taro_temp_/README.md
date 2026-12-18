# 红糖云服小程序 Taro 模板

基于 [Taro 4.3.3](https://docs.taro.zone/) 的多端项目模板。一套 React + TypeScript 代码可编译到红糖云服（HTYF）、微信等小程序及 H5。

- 红糖云服官网：[https://mp.dagouzhi.com/](https://mp.dagouzhi.com/)
- 红糖云服端使用 React Native、Re.Pack 和 `@htyf-mp/*` 工具链
- 其他小程序及 H5 使用 Taro 和 Webpack

## 分享二维码 · 使用红糖云服体验

1. 从 [红糖云服官网](https://mp.dagouzhi.com/#download) 下载并安装 **红糖云服 App**。
2. 执行 `npm run build:htyf`，选择“打包小程序”，生成 `dist_htyf/app.json` 和 `dist_htyf/dist.dgz`。
3. 将 `dist_htyf/app.json` 和 `dist_htyf/dist.dgz` 上传到生成配置中的 `appUrlConfig`、`zipUrl` 地址，确保手机可以访问。
4. 打开红糖云服 App，使用扫码功能扫描下方分享二维码，即可加载并运行。也可以把二维码图片或终端显示的分享链接发给他人体验。

打包成功后，平台插件自动生成 `dist_htyf/qrcode.png`，并在终端显示分享链接和二维码。

**应用分享二维码（打包后显示）：**

![使用红糖云服 App 扫码体验](dist_htyf/qrcode.png)

首次打包前图片尚未生成。若需在仓库或文档网站中展示，请一并提交或发布 `dist_htyf/qrcode.png`，并保留相对路径。每次发布新版本后，请同步更新展示的分享二维码、线上资源和配置。

## 快速开始

使用 Node.js 22.13.0 或更高版本以及 pnpm 9 或更高版本。

```bash
# 安装依赖
pnpm install

# 启动红糖云服端开发构建
pnpm run dev:htyf
```

如果在 htyf-cli 仓库内直接使用模板源码，请在模板目录执行 `pnpm install --ignore-workspace`，避免把依赖装到外层 CLI 工作区。

### 验证三端

| 平台 | 开发 | 生产构建 | 查看方式 |
| --- | --- | --- | --- |
| Web | `pnpm dev:h5` | `pnpm build:h5` | 按终端输出访问本机地址，生产文件位于 `dist/h5` |
| 微信小程序 | `pnpm dev:weapp` | `pnpm build:weapp` | 用微信开发者工具导入项目根目录，配置指向 `dist/weapp` |
| RN / 红糖云服 | `pnpm dev:htyf` | `pnpm bundle:ios`、`pnpm bundle:android` | 两份独立 JS 包分别位于 `dist/ios`、`dist/android`，需要原生宿主加载 |

进入首页，点击“打开提示”。Web、微信和 RN 应分别显示 Taro H5、Taro WeApp 和 Taro HTYF。微信使用项目自己的 AppID，导入前请检查 `project.config.json`。

```sh
pnpm typecheck
pnpm build:h5
pnpm build:weapp
pnpm bundle:ios
pnpm bundle:android
pnpm check:platforms
```

也可执行 `pnpm check:platforms h5 weapp` 只检查这两份生产产物。脚本检查模板的按钮标识、Web 热更新代码和微信入口注册，未执行原生 UI。替换示例按钮时请一起更新检查。微应用发布包另用 `build:htyf:mp` 生成。

执行红糖云服端命令后，可以在菜单中选择以下操作。

- `红糖小程序 - 本地开发`：启动监听构建，代码变更后自动更新
- `红糖小程序 - 真机调试`：生成调试资源并启动调试服务
- `红糖小程序 - 打包小程序`：生成用于发布的资源包
- `同步依赖版本`：同步 `@htyf-mp/*` 等依赖版本

模板已提供 `htyf.config.json`，打包前请核对应用名称、标识和资源地址。

## 红糖云服应用配置

在项目根目录编辑 `htyf.config.json`。

```json
{
  "miniprogramRoot": "dist/",
  "name": "_taro_temp_",
  "description": "htyf",
  "appid": "wx565635841f9879d3",
  "assetsHost": "https://assets.htyf.com"
}
```

`name` 为应用名称，`appid` 仅支持字母、数字、下划线和短横线。发布前将 `assetsHost` 换成对应平台实际可访问的 HTTPS 资源目录。插件读取 `package.json` 的版本，生成 `app.json` 中的 `appUrlConfig` 和 `zipUrl`。

## Taro 平台配置

模板已在 `config/index.ts` 中启用红糖云服平台插件：

```ts
export default defineConfig({
  plugins: [
    '@tarojs/plugin-generator',
    '@htyf-mp/taro-plugin-platform'
  ],
  htyf: {
    appName: 'apps',
    entry: 'app',
    output: {}
  }
})
```

常用配置：

- `appName`：构建应用名称
- `entry`：Taro 入口名称，默认使用 `app`
- `output`：传递给红糖云服端构建工具的输出配置
- `alias`：红糖云服端专用模块别名
- `postcss.cssModules`：CSS Modules 配置

页面路由、窗口样式等 Taro 应用配置仍在 `src/app.config.ts` 中维护。

## 平台专属文件

红糖云服端构建会按文件名后缀解析平台专属实现。业务代码仍按原路径引用（例如 `import './index'` 或 `import './index.less'`），构建工具自动选择对应文件。

支持的后缀（以 `index` 为例）：

| 文件 | 说明 |
| --- | --- |
| `index.ios.ts` / `index.android.ts` | 仅对应原生平台 |
| `index.htyf.ts` / `index.htyf.tsx` | 红糖云服端专用 |
| `index.rn.ts` / `index.rn.tsx` | React Native 通用实现 |
| `index.h5.tsx` | Web 专用 |
| `index.weapp.tsx` | 微信小程序专用 |
| `index.ts` / `index.tsx` | 缺少对应平台文件时使用的默认实现 |

样式文件同样支持，例如 `index.htyf.less`、`index.rn.scss`。

红糖云服端按下列顺序选择文件，Web 和微信分别优先使用 .h5 和 .weapp 文件。

1. 平台专属：`.ios` / `.android`（以及当前构建目标平台）
2. `.htyf`
3. `.rn`
4. 无平台后缀的默认文件

因此，当 `index.htyf.tsx` 与 `index.rn.tsx` 同时存在时，红糖云服端会优先使用 `.htyf` 版本。

模板中的示例：

```text
src/components/Button/
  PromptButton.tsx   # 共用弹窗交互
  index.tsx          # 默认实现
  index.h5.tsx       # Web
  index.weapp.tsx    # 微信小程序
  index.less
  index.htyf.tsx     # 红糖云服端优先使用
  index.htyf.less
```

引用时无需写后缀：

```ts
import { Button2 } from '@/components/Button'
```

建议：仅在红糖云服端与其他端实现差异较大时新增 `.htyf` 文件；若实现可与通用 RN 共用，使用 `.rn` 即可。

## 开发、调试与发布

### 本地开发

```bash
npm run dev:htyf
```

选择“本地开发”后会启动 Re.Pack 开发服务。业务代码可通过环境变量进行平台判断：

```ts
if (process.env.TARO_ENV === 'htyf') {
  // 仅红糖云服端执行的逻辑
}
```

### 真机调试

再次执行 `npm run dev:htyf`，选择“真机调试”。CLI 会构建调试资源、更新调试地址并启动本地服务。手机与开发电脑需要处于可互相访问的网络环境中，防火墙也应允许对应端口访问。

### 打包发布

```bash
npm run build:htyf
```

选择“打包小程序”后，插件会提示确认版本号并写回 `package.json`。CI 可使用配套的 Taro 4.3.3 红糖工具链，按现有版本直接打包。

```sh
pnpm build:htyf:mp --platform ios
# 旧插件仅输出 dist_htyf/，切换平台前先保存 iOS 产物
pnpm build:htyf:mp --platform android
```

如果 `htyf --help` 已列出 `--platform both`，推荐使用 `htyf build --platform both`。CLI 会将完整产物分别保存至 `dist_htyf_releases/ios/`、`dist_htyf_releases/android/`。单端命令也会更新对应目录。

插件校验联邦入口和原生依赖清单后，替换 `dist_htyf/` 下的 `app.json`、`manifest.json`、`dist.dgz` 和 `qrcode.png`。构建不会自动上传。支持分平台归档的新版插件也可直接运行 `pnpm build:htyf:mp --platform both`，输出目录与 CLI 一致。请分平台部署，避免同名文件覆盖。

此模板使用 `@htyf-mp/cli@0.7.20`、`@htyf-mp/taro-plugin-platform@0.7.14` 和红糖 Taro 工具链 `0.7.13`。若命令提示版本不匹配，请核对 `@htyf-mp/taro-plugin-platform` 和 `@htyf-mp/taro-rn-runner` 依赖的 Taro 版本是否均为 `4.3.3`。仅升级 Taro CLI 可能导致非交互命令仍出现旧菜单。

跨端 API 从 `@tarojs/taro` 引入。调用红糖扩展前请检查实际客户端支持情况。

## React 版本兼容

红糖云服端和其他 Taro 端使用不同的 React 版本：

- 红糖云服端：顶层 `react`，当前为 React 19，由 Re.Pack 构建
- 微信等小程序及 H5：`react-18` npm alias，当前为 React 18，由 Webpack 构建

`config/index.ts` 会在非 RN/HTYF 构建中把 `react` 映射到 `node_modules/react-18`；`babel.config.js` 则在 RN/HTYF 构建中使用 React Native 官方 preset。

业务代码应尽量使用 React 18 和 React 19 共有的 API。升级 React 时，需要同步检查 `react`、`react-18`、`react-dom`、`@types/react` 及相关 alias，并分别验证红糖云服、小程序和 H5 构建。

## 其他平台命令

```bash
npm run dev:weapp    # 微信小程序监听构建
npm run build:weapp  # 微信小程序生产构建
npm run dev:h5       # H5 监听构建
npm run build:h5     # H5 生产构建
```

其他已配置平台请查看 `package.json` 中的 `scripts`。

## 常见问题

- 安装时出现 React peer dependency 警告：先确认依赖版本与模板一致，再分别验证 HTYF 和目标 Taro 端；不要直接删除双 React 配置。
- 真机无法连接：检查手机和电脑网络是否互通、调试地址是否使用电脑局域网 IP，以及系统防火墙是否放行服务端口。
- 构建提示缺少 `app.json`：确认项目由 `@htyf-mp/cli` 创建，或按上面的结构补充 `htyf` 配置。
- 多端表现不一致：优先检查平台判断、React 版本差异及 React Native 不支持的 Web 样式。
