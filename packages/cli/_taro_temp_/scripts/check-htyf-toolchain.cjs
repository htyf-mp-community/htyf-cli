// 老平台插件会忽略 --non-interactive，导致 CI 卡在菜单或误用旧包。
const cli = require('@tarojs/cli/package.json')
const plugin = require('@htyf-mp/taro-plugin-platform/package.json')
const runner = require('@htyf-mp/taro-rn-runner/package.json')
for (const [pkg, dependency] of [[plugin, '@tarojs/service'], [runner, '@tarojs/helper']]) {
  const version = pkg.dependencies?.[dependency]
  if (version !== cli.version) {
    console.error(`${pkg.name}@${pkg.version} 依赖 ${dependency}@${version}，当前 Taro CLI 为 ${cli.version}。请安装配套的红糖平台插件和 runner，或使用本地配套工具包。`)
    process.exit(1)
  }
}

// 相邻版本可能依赖相同的 Taro CLI。逐一核对项目显式锁定的红糖包。
const project = require(require('node:path').resolve('package.json'))
const dependencies = { ...project.devDependencies, ...project.dependencies }
for (const [name, expected] of Object.entries(dependencies)) {
  if (!/^@htyf-mp\/taro-(?:plugin-platform|(?:components|router|runtime)-rn|rn(?:-.*)?)$/.test(name)) continue
  if (!/^\d+\.\d+\.\d+$/.test(expected)) continue
  const actual = require(`${name}/package.json`).version
  if (actual !== expected) {
    console.error(`${name} 已安装 ${actual}，项目声明 ${expected}。请按锁文件重新安装依赖后打包。`)
    process.exit(1)
  }
}
