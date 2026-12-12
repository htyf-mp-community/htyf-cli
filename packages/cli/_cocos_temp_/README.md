# Cocos 游戏小程序

使用 **Cocos Creator 3.8.8** 打开本目录，打开 `assets/scenes/main.scene` 并预览。示例包含点击计数、本地存档、宿主消息和生命周期通知。存档在红糖云服宿主中按小程序 appid 隔离。

## 开发与打包

```sh
npm install
# macOS 默认安装位置会自动识别，其他位置可设置：
# export COCOS_CREATOR="/path/to/CocosCreator"
npm run build:ios
npm run build:android
# 手机与电脑在同一网络，通过终端分享链接或二维码打开
npm run debug:ios
```

macOS 会依次查找 `/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator` 及用户 `~/Applications` 下的相同位置。Windows 可在 PowerShell 中设置 `$env:COCOS_CREATOR = 'C:\path\to\CocosCreator.exe'`。
也可使用 `npx @htyf-mp/cli build --platform ios --cocos-bin /path/to/Creator`。

CLI 读取 `build-cocos.json`，按所选平台导出资源到 `.htyf/cocos/<平台>/data`，再生成 `dist/dist.ios.dgz` 或 `dist/dist.android.dgz`、`dist/app.json` 和 `dist/qrcode.png`。新增场景后，同时更新构建配置的 `scenes` 和 `startScene`；`--cocos-config` 可以指定另一份配置。原生应用和引擎由宿主提供。

已有 Creator 原生导出时，可跳过编辑器导出：

```sh
npx @htyf-mp/cli build --platform ios --cocos-data ./build/ios/data
npx @htyf-mp/cli debug --platform android --cocos-data ./build/android/data
```

导出必须保留明文脚本（关闭脚本加密），包含 `main.js`、`application.js`、`jsb-adapter`、`src` 和 `assets`。CLI 校验资源引擎版本和平台，错误时停止打包。`--cocos-data` 目录应放在 `dist` 之外。

## 发布

修改 `app.json` 的 `htyf.name`、`version`、`appUrlConfig`、`zipUrl` 等字段。保持 `type: "game"`、`engine: "cocos"`，`engines` 表示宿主版本要求。`zipUrl` 中的 `[PLATFORM]` 在打包时替换为 `ios` 或 `android`。

将 `dist/app.json` 和两个平台的 `.dgz` 上传到配置的资源服务器。资源包是 ZIP，根目录有 `app.json`，平台目录中放对应原生资源。使用[红糖云服 App](https://mp.dagouzhi.com/#download) 扫描 `dist/qrcode.png` 或打开终端分享链接体验。

## 宿主 SDK

`assets/scripts/htyf-sdk.ts` 是 `mp-cocos/packages/cocos-bridge` 的游戏侧源码快照，可直接被 Creator 编译，无需安装 React Native 或未发布的桥接包。

```ts
import { callHost, onHostMessage, sendToHost, onHostLifecycle, onAIEvent, onHostLayout } from './htyf-sdk';

const off = onHostMessage(message => console.log(message));
sendToHost({ type: 'hello', data: { score: 1 } });
// callHost(method, args) 仅支持宿主公开的 SDK 方法。
// onHostLifecycle / onAIEvent / onHostLayout 均返回退订函数，在组件销毁时调用。
off();
```

宿主接口在红糖云服中使用，编辑器预览通过 `globalThis.mpCocos` 判断宿主是否存在。游戏内布局如需避让宿主胶囊，订阅 `onHostLayout` 获取布局。当前宿主支持单个活动游戏 View，以及关闭后重开或切换游戏。
