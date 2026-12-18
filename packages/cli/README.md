# HTYF CLI

**English** · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md)

Create, build and debug React Native, Taro, Godot and Cocos Creator mini-apps for the HTYF client.

## Start

Use **Node.js 22.13.0 or newer** and Git. Each template may have additional engine requirements. Check the installed CLI before copying commands: repository features can precede the npm release.

```sh
npx --yes @htyf-mp/cli --help
npx --yes @htyf-mp/cli --cli-version
```

With a checkout, install dependencies as described in the repository README and use `node /absolute/path/to/htyf-cli/packages/cli/src/index.mjs --help` to inspect the current source.

```sh
# Explicit language; omit the subcommand for the interactive menu in a terminal.
htyf --lang en
htyf --help --lang zh-TW

# Create an RN mini-app. --project selects its parent directory.
htyf init --name my-app --display-name "My App" --template app --project ./workspace
cd workspace/my-app
pnpm install

# Diagnose the environment and configuration without changing files.
htyf doctor --lang en
htyf doctor --json

# Build and debug in the HTYF client.
htyf build --version 1.0.0 --platform ios
htyf debug --platform ios
```

Replace `htyf` with `npx --yes @htyf-mp/cli` or `htyf-mp`. An existing destination is preserved and initialization fails. Display names accept 2–40 Unicode letters/numbers, spaces, hyphens and underscores. Quote names and paths containing spaces. Directory names use lowercase letters, digits and hyphens, begin with a letter and have at most 64 characters.

## Language

`--lang en|zh-CN|zh-TW` applies to help, menus, prompts, validation and CLI-owned logs. Priority is `--lang` → `HTYF_LANG` → `LC_ALL` → `LC_MESSAGES` → `LANG` → English. `zh-Hant`, `zh-TW` and `zh-HK` select Traditional Chinese. Third-party tools retain their own output language. Project identifiers, paths, user data and QR payloads stay unchanged.

```sh
HTYF_LANG=zh-CN htyf --help
htyf build --project "/path/to/My Project" --lang zh-TW
```

## Choose a template

| `--template` | Target | Build |
| --- | --- | --- |
| `app` | React Native mini-app | `htyf build` |
| `taro` | Taro multi-platform application | Template's `pnpm run build:htyf` |
| `game` | Godot game | `htyf build --godot-bin /path/to/godot` |
| `cocos` | Cocos Creator 3.8.8 game | `htyf build --cocos-bin /path/to/CocosCreator` |

For Taro projects with `build:htyf:mp`, run `htyf build --platform both` to build iOS then Android using the package.json version. CLI builds save all four release files in `dist_htyf_releases/ios/` and `dist_htyf_releases/android/`. A single-platform build updates only its own directory. The updated Taro plugin also supports `--platform both` and keeps the latest output in `dist_htyf/`.

Full `*-template` names are accepted. There is no Web initialization template. Existing Web projects can use their configured H5 build script. RN/Godot/Cocos templates are maintained in htyf-cli; the Taro toolchain and authoritative template live in [htyf-taro](https://github.com/htyf-mp-community/htyf-taro).

## Commands

| Command | Behavior |
| --- | --- |
| `init` | Requires `--name`, `--display-name`, `--template`; downloads a template without installing dependencies |
| `build` | Packages resources for `ios` (default) or `android`; omitted `--version` preserves the existing version |
| `debug` | Starts a local service; keep it running and scan the terminal QR with the client; Ctrl+C stops it |
| `doctor [--json]` | Checks Node, Git, package.json and app.json; read-only, no network, no device/engine validation |
| `sync-deps` | Updates matching dependency versions from shared-output.json; inspect the diff and reinstall |
| `clean [scope]` | Deletes generated files immediately; scope is `all` (default), `build`, `temp`, `logs` or `cache` |

Subcommands never prompt. `--non-interactive` explicitly requires a command; a non-terminal invocation without a command fails immediately. `--project` defaults to the current directory; other relative paths are resolved from it. `--debug` enables verbose logs; `debug` starts device debugging. `--cli-version` / `-v` / standalone `--version` prints the CLI version; `build --version x.y.z` sets the app version.

Success exits with `0`; parameter or execution failure exits with `1`. `doctor --json` produces machine-readable JSON with `ok`, `locale`, `project` and `checks`; other commands print readable logs and successful builds print the artifact path. Legacy aliases `--clean`, `--sync-deps`, `mp-build` and `mp-debug` remain available. `--help` executes no operation.

## Game exports

```sh
htyf build --project ./my-game --platform android --version 1.0.0 \
  --godot-bin /path/to/godot --godot-preset Android

htyf build --project ./my-cocos --platform ios --cocos-bin /path/to/CocosCreator
htyf build --project ./my-cocos --platform android --cocos-data ./build/android/data
```

Godot supports `--godot-project` and `--godot-preset`; `GODOT_EDITOR` can supply the executable. Cocos uses Creator **3.8.8**, `--cocos-bin` / `COCOS_CREATOR`, or automatic macOS discovery. `--cocos-config` defaults to `build-cocos.json`; `--cocos-data` packages existing resources after checking engine version and platform and must be outside `dist`. Cocos configuration requires `htyf.type: "game"` and `htyf.engine: "cocos"`. Export each platform separately. `debug` accepts the same engine options.

## Share and verify

RN/Web builds produce `dist/dist.dgz`; Godot/Cocos produce `dist/dist.ios.dgz` or `dist/dist.android.dgz`. Use the actual printed artifact paths. `dist/qrcode.png` is the share QR; the package-internal QR is a resource download code. Upload the generated configuration and resources to `appUrlConfig` and `zipUrl` before remote use. Packaging does not publish files or create a standalone APK/IPA.

Download the [HTYF client](https://mp.dagouzhi.com), scan/add the project, open it, and verify navigation, primary interactions, loading/error states, safe areas and host APIs. For local debugging, the phone must reach the computer's LAN address and port.

[Documentation](https://mp.dagouzhi.com/docs) · [AI migration skill](https://github.com/htyf-mp-community/htyf-skills) · [Report an issue](https://github.com/htyf-mp-community/htyf-cli/issues)
