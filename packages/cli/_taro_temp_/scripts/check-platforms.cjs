// Smoke test for the built starter. Run after build:h5, build:weapp and the native bundles.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '../dist')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')

function checkWeb() {
  assert.match(read('h5/index.html'), /id=["']app["']/)
  const js = fs.readdirSync(path.join(root, 'h5/js')).filter(name => name.endsWith('.js'))
  assert(js.length, 'Missing H5 JavaScript')
  const code = js.map(name => read('h5/js/' + name)).join('\n')
  assert(!/\$Refresh(Reg|Sig)\$\(/.test(code), 'Production H5 contains React Refresh calls')
  assert(code.includes('Taro H5'), 'Expected the .h5 button')
}

function checkWeapp() {
  // Load the generated modules with minimal WeChat globals to catch initialization cycles.
  const info = () => ({ platform: 'devtools', SDKVersion: '3.17.0', pixelRatio: 2,
    version: '3.17.0', screenWidth: 390, windowWidth: 390, windowHeight: 844, language: 'zh_CN', system: 'iOS' })
  global.wx = {
    getSystemInfoSync: info, getWindowInfo: info, getDeviceInfo: info, getAppBaseInfo: info,
    canIUse: () => false, getLaunchOptionsSync: () => ({}), nextTick: queueMicrotask, getStorageSync: () => ''
  }
  let apps = 0
  let pages = 0
  global.App = () => { apps++ }
  global.Page = () => { pages++ }
  global.Component = () => {}
  global.getCurrentPages = () => []
  global.getApp = () => ({})
  const entry = JSON.parse(read('weapp/app.json')).pages[0]
  require(path.join(root, 'weapp/app.js'))
  require(path.join(root, 'weapp', entry + '.js'))
  assert.equal(apps, 1)
  assert.equal(pages, 1)
  assert(read('weapp/' + entry + '.js').includes('Taro WeApp'), 'Expected the .weapp button')
}

function checkNative(platform) {
  const code = read(platform + '/index.bundle')
  assert(code.includes('Taro HTYF'), 'Expected the .htyf button in ' + platform)
  assert(!code.includes('Taro WeApp') && !code.includes('Taro H5'), 'Unexpected button in ' + platform)
}

const checks = { h5: checkWeb, weapp: checkWeapp, ios: () => checkNative('ios'), android: () => checkNative('android') }
const targets = process.argv.slice(2)
for (const target of targets.length ? targets : Object.keys(checks)) {
  assert(Object.hasOwn(checks, target), 'Unknown target ' + target)
  checks[target]()
  console.log('PASS', target)
}
