# Lint & Format Studio

[在线使用](https://batype.github.io/lint-format-studio/) · React + Vite · MIT

同一个工作台配置 **ESLint 10 Flat Config** 和 **Prettier 3**。左侧选技术栈、环境和规则。右侧即时查看生成的文件，也可以粘贴一段代码，观察 Prettier 的实际输出。

## 使用

1. 选 JavaScript、TypeScript、React JS 或 React TS。调整规则严重程度、运行环境、忽略目录和格式样式。
2. 在右侧切换 ESLint、Prettier、忽略文件、格式化预览和安装步骤。
3. 下载单份配置，或一次下载 ZIP。压缩包包含 `eslint.config.mjs`、`.prettierrc.json`、`.prettierignore` 和安装说明。
4. 按右侧步骤在目标项目安装依赖。已有配置请先合并，再把 scripts 合并到现有 `package.json`。

## 范围

- 生成文件适用于 Node.js 20.19+（20.x）、22.13+（22.x）或 24+，依赖版本使用本项目通过验证的版本。
- 默认使用 ESLint 官方推荐规则。TS 使用 typescript-eslint 的语法级推荐规则。React 预设支持 JSX / TSX，可以开启 Rules of Hooks 和依赖数组检查。
- 规则目录由锁定版本的 ESLint、typescript-eslint 和 React Hooks 构建，可按规则名、来源或状态筛选，查看说明、当前生效级别与文档。可继承预设、关闭，或设为警告和错误。TypeScript 扩展规则与对应核心规则分开配置。
- 类型感知规则需要开启 TS 类型感知模式，并让 tsconfig.json 覆盖对应文件。受 Prettier 冲突保护关闭的规则会在目录中标明。
- 浏览器预设会为常见 `*.config.*` 配置文件提供 Node ESM 变量。CommonJS 扩展名 `.cjs` / `.cts` 使用 CommonJS 环境。
- 忽略目录以仓库根目录为基准。按行填写简单目录路径，例如 `dist` 或 `packages/demo/generated`。
- 格式化预览使用真实 Prettier。ESLint 配置在项目里运行，不在网页上执行。输入代码留在浏览器内。
- Next.js、Vue、Svelte 等项目可以参考生成的格式配置，框架专用 lint preset 按各框架文档接入。

## 本地开发

使用 Node.js 22.13+（22.x）或 24+：

```sh
npm ci
npm run dev
npm test
npm run build
```

测试使用真实 ESLint 加载生成的四套预设，并核对浏览器版 Prettier 与 Node 版输出。推送 main 触发 GitHub Pages 部署。

参考 [ESLint 配置文档](https://eslint.org/docs/latest/use/configure/configuration-files)、[TypeScript ESLint 推荐规则](https://typescript-eslint.com/users/configs/) 和 [Prettier 浏览器文档](https://prettier.io/docs/browser)。
