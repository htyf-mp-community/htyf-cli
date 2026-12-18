# HTYF CLI

[English](README.md) · [简体中文](README.zh-CN.md) · **繁體中文**

為紅糖雲服用戶端創建、建置和偵錯 React Native、Taro、Godot 與 Cocos Creator 小程序。

## 快速開始

使用 **Node.js 22.13.0 或更新版本**及 Git；同時滿足所選範本的引擎要求。源碼功能可能先於 npm 發佈，執行前檢查安裝版本：

```sh
npx --yes @htyf-mp/cli --help
npx --yes @htyf-mp/cli --cli-version
```

源碼安裝參照倉庫 README，使用 `node /absolute/path/to/htyf-cli/packages/cli/src/index.mjs --help` 檢查當前能力。

```sh
# 不帶子命令時進入交互選單，需在終端執行
htyf --lang zh-CN
htyf --help --lang en

# --project 指定新專案的父目錄；不會自動安裝依賴
htyf init --name my-app --display-name "我的應用" --template app --project ./workspace
cd workspace/my-app
pnpm install
htyf doctor --lang zh-CN
htyf doctor --json
htyf build --version 1.0.0 --platform ios
htyf debug --platform ios
```

`htyf` 可替換為 `npx --yes @htyf-mp/cli` 或 `htyf-mp`。目標目錄存在時失敗，不覆蓋檔案。顯示名稱支持 2–40 個 Unicode 字母、數字、空格、連字符或下划線；帶空格的名稱與路徑需加引號。目錄名以小寫字母開頭，允許小寫字母、數字和連字符，最多 64 個字符。

## 語言

`--lang en|zh-CN|zh-TW` 控制幫助、選單、詢問、校驗和 CLI 記錄。優先級為 `--lang` → `HTYF_LANG` → `LC_ALL` → `LC_MESSAGES` → `LANG` → 英文。`zh-Hant`、`zh-TW`、`zh-HK` 選擇繁體中文。第三方工具保留其輸出語言；專案標識、路徑、用戶數據與二維碼內容不翻譯。

```sh
HTYF_LANG=zh-CN htyf --help
htyf build --project "/path/to/My Project" --lang zh-TW
```

## 範本與命令

| `--template` | 目標 | 建置 |
| --- | --- | --- |
| `app` | React Native 小程序 | `htyf build` |
| `taro` | Taro 多端應用 | 範本中的 `pnpm run build:htyf` |
| `game` | Godot 遊戲 | `htyf build --godot-bin /path/to/godot` |
| `cocos` | Cocos Creator 3.8.8 遊戲 | `htyf build --cocos-bin /path/to/CocosCreator` |

含 `build:htyf:mp` 指令碼的 Taro 專案可執行 `htyf build --platform both`，沿用 package.json 版本，依序建置 iOS 和 Android。CLI 將四份發布檔案分別儲存至 `dist_htyf_releases/ios/` 和 `dist_htyf_releases/android/`。單端建置只更新對應平台目錄。新版 Taro 外掛也支援 `--platform both`，並在 `dist_htyf/` 保留最近一次產物。

支持完整 `*-template` 名稱，不提供 Web 初始化範本。既有 Web 專案可使用自身 H5 建置腳本。RN/Godot/Cocos 範本由 htyf-cli 維護；Taro 工具鏈和權威範本位於 [htyf-taro](https://github.com/htyf-mp-community/htyf-taro)。

| 命令 | 行為 |
| --- | --- |
| `init` | 必填 `--name`、`--display-name`、`--template`；下載範本，不安裝依賴 |
| `build` | 打包 iOS（預設）或 Android 資源；省略 `--version` 保留現有版本 |
| `debug` | 啓動本地服務，保持運行並用用戶端掃碼；Ctrl+C 停止 |
| `doctor [--json]` | 檢查 Node、Git、package.json 和 app.json；只讀、不聯網，不驗證引擎及真機 |
| `sync-deps` | 按 shared-output.json 更新相關依賴版本；檢查差異後重新安裝 |
| `clean [範圍]` | 立即刪除生成檔案；範圍為 `all`（預設）、`build`、`temp`、`logs`、`cache` |

子命令不詢問問題。`--non-interactive` 顯式要求指定命令；無終端且無命令時立即失敗。`--project` 預設當前目錄，其他相對路徑基於此目錄。`--debug` 為詳細記錄；`debug` 為真機偵錯。`--cli-version`、`-v` 或單獨 `--version` 顯示 CLI 版本；`build --version x.y.z` 設置應用版本。

成功退出碼 `0`，參數或執行失敗 `1`。`doctor --json` 輸出含 `ok`、`locale`、`project`、`checks` 的 JSON；其他命令輸出可讀記錄，建置完成打印產物路徑。兼容 `--clean`、`--sync-deps`、`mp-build`、`mp-debug`；`--help` 不執行操作。

## 遊戲導出

```sh
htyf build --project ./my-game --platform android --version 1.0.0 \
  --godot-bin /path/to/godot --godot-preset Android
htyf build --project ./my-cocos --platform ios --cocos-bin /path/to/CocosCreator
htyf build --project ./my-cocos --platform android --cocos-data ./build/android/data
```

Godot 支持 `--godot-project`、`--godot-preset` 與環境變量 `GODOT_EDITOR`。Cocos 固定 Creator **3.8.8**，通過 `--cocos-bin`、`COCOS_CREATOR` 或 macOS 自動查找定位。`--cocos-config` 預設 `build-cocos.json`；`--cocos-data` 校驗引擎與平台後打包已有資源，必須在 `dist` 之外。Cocos 設定要求 `htyf.type: "game"` 和 `htyf.engine: "cocos"`。iOS、Android 分別導出，`debug` 支持相同引擎參數。

## 分享與驗證

RN/Web 產物為 `dist/dist.dgz`；Godot/Cocos 為 `dist/dist.ios.dgz` 或 `dist/dist.android.dgz`，以實際輸出為準。`dist/qrcode.png` 為分享碼；包內二維碼為資源下載碼。先將設定與資源上傳至 `appUrlConfig`、`zipUrl`，再供遠程使用。打包不會發佈檔案，也不會生成獨立 APK/IPA。

下載[紅糖雲服用戶端](https://mp.dagouzhi.com)，掃碼添加、打開專案，檢查導航、核心交互、加載／失敗狀態、安全區及宿主接口。本地偵錯需要手機可訪問電腦的局域網地址與端口。

[官網文檔](https://mp.dagouzhi.com/docs) · [AI 遷移 Skill](https://github.com/htyf-mp-community/htyf-skills) · [問題反饋](https://github.com/htyf-mp-community/htyf-cli/issues)
