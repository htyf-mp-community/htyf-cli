import { createRequire } from 'node:module'
import path from 'path'
import { defineConfig, type UserConfigExport } from '@tarojs/cli'
import TsconfigPathsPlugin from 'tsconfig-paths-webpack-plugin'
import devConfig from './dev'
import prodConfig from './prod'

// https://taro-docs.jd.com/docs/next/config#defineconfig-辅助函数
export default defineConfig<'webpack5'>(async (merge) => {
  const target = process.env.TARO_ENV
  const resolvePackage = createRequire(__filename).resolve
  const packageDir = (name: string) => path.dirname(resolvePackage(name + '/package.json'))
  const alias: Record<string, string> = {
    /**
     * 小程序 / H5 等 Webpack 构建固定使用 React 18
     * RN 和 HTYF 构建使用 React 19
     */
    'react': packageDir('react-18'),
    '@/*': path.join(__dirname, '../src/*'),
  }
  if (target === 'rn' || target === 'htyf') {
    // RN 和 HTYF 构建使用 React 19
    alias.react = packageDir('react')
    alias['@tarojs/react'] = alias.react
  }
  const baseConfig: UserConfigExport<'webpack5'> = {
    projectName: '_taro_temp_',
    date: '2026-7-18',
    designWidth: 750,
    deviceRatio: {
      640: 2.34 / 2,
      750: 1,
      375: 2,
      828: 1.81 / 2
    },
    sourceRoot: 'src',
    outputRoot: target === 'h5' || target === 'weapp' ? 'dist/' + target : 'dist',
    plugins: [
      "@tarojs/plugin-generator",
      '@htyf-mp/taro-plugin-platform'
    ],
    defineConstants: {
    },
    copy: {
      patterns: [
      ],
      options: {
      }
    },
    framework: 'react',
    compiler: 'webpack5',
    cache: {
      enable: false // Webpack 持久化缓存配置，建议开启。默认配置请参考：https://docs.taro.zone/docs/config-detail#cache
    },
    alias: {
      ...alias,

    },
    mini: {
      postcss: {
        pxtransform: {
          enable: true,
          config: {

          }
        },
        cssModules: {
          enable: false, // 默认为 false，如需使用 css modules 功能，则设为 true
          config: {
            namingPattern: 'module', // 转换模式，取值为 global/module
            generateScopedName: '[name]__[local]___[hash:base64:5]'
          }
        }
      },
      webpackChain(chain) {
        if (target === 'weapp') {
          // 避免 Taro 在初始化动画帧 API 时再次引用自身。
          chain.plugin('providerPlugin').tap(([globals]) => {
            delete globals.requestAnimationFrame
            delete globals.cancelAnimationFrame
            return [globals]
          })
        }
        chain.resolve.plugin('tsconfig-paths').use(TsconfigPathsPlugin)
      }
    },
    h5: {
      devServer: {
        host: '127.0.0.1',
        open: false,
        client: { overlay: { errors: true, warnings: false } }
      },
      publicPath: '/',
      staticDirectory: 'static',
      output: {
        filename: 'js/[name].[fullhash:8].js',
        chunkFilename: 'js/[name].[chunkhash:8].js'
      },
      miniCssExtractPluginOption: {
        ignoreOrder: true,
        filename: 'css/[name].[fullhash].css',
        chunkFilename: 'css/[name].[chunkhash].css'
      },
      postcss: {
        autoprefixer: {
          enable: true,
          config: {}
        },
        cssModules: {
          enable: false, // 默认为 false，如需使用 css modules 功能，则设为 true
          config: {
            namingPattern: 'module', // 转换模式，取值为 global/module
            generateScopedName: '[name]__[local]___[hash:base64:5]'
          }
        }
      },
      webpackChain(chain) {
        chain.resolve.plugin('tsconfig-paths').use(TsconfigPathsPlugin)
      }
    },
    htyf: {
      alias: {
        ...alias,
      },
      appName: 'apps',
      entry: 'app',
      output: {},
      postcss: {
        cssModules: {
          enable: false, // 默认为 false，如需使用 css modules 功能，则设为 true
        },
        // postcss-pxtransform 不认识 htyf，必须用 rn，否则 px 会被转成 rpx 导致样式解析失败
        pxtransform: {
          enable: true,
          config: {
            platform: 'rn',
          },
        },
      }
    }
  }


  if (process.env.NODE_ENV === 'development') {
    // 本地开发构建配置（不混淆压缩）
    return merge({}, baseConfig, devConfig)
  }
  // 生产构建配置（默认开启压缩混淆等）
  return merge({}, baseConfig, prodConfig)
})
