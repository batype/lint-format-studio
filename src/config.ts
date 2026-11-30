export type Stack = 'js' | 'ts' | 'react-js' | 'react-ts';
export type Runtime = 'browser' | 'node' | 'both';
type Severity = 'inherit' | 'off' | 'warn' | 'error';
export type RuleName = 'noConsole' | 'noDebugger' | 'eqeqeq' | 'unused' | 'noExplicitAny';

export const stacks = [
  { value: 'js', label: 'JavaScript' },
  { value: 'ts', label: 'TypeScript' },
  { value: 'react-js', label: 'React · JS' },
  { value: 'react-ts', label: 'React · TS' },
] as const;
export const rules = [
  { name: 'noConsole', label: 'no-console', description: '限制调试日志' },
  { name: 'noDebugger', label: 'no-debugger', description: '禁止残留断点' },
  { name: 'eqeqeq', label: 'eqeqeq', description: '使用严格相等' },
  { name: 'unused', label: 'no-unused-vars', description: '检查未使用变量，TS 使用插件版本' },
  { name: 'noExplicitAny', label: 'no-explicit-any', description: '限制显式 any' },
] as const satisfies ReadonlyArray<{ name: RuleName; label: string; description: string }>;

export interface FormatOptions {
  semi: boolean;
  singleQuote: boolean;
  jsxSingleQuote: boolean;
  useTabs: boolean;
  tabWidth: number;
  printWidth: number;
  trailingComma: 'all' | 'es5' | 'none';
  arrowParens: 'always' | 'avoid';
  bracketSpacing: boolean;
  endOfLine: 'lf' | 'crlf' | 'auto';
}
export interface Settings {
  stack: Stack;
  runtime: Runtime;
  ignores: string;
  disableConflicts: boolean;
  hooks: boolean;
  underscore: boolean;
  rules: Record<RuleName, Severity>;
  format: FormatOptions;
}
export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun';
export type Versions = Record<string, string>;

export const defaultSettings: Settings = {
  stack: 'react-ts',
  runtime: 'browser',
  ignores: 'dist\nbuild\ncoverage\n.next',
  disableConflicts: true,
  hooks: true,
  underscore: true,
  rules: { noConsole: 'warn', noDebugger: 'inherit', eqeqeq: 'error', unused: 'warn', noExplicitAny: 'inherit' },
  format: { semi: true, singleQuote: true, jsxSingleQuote: false, useTabs: false, tabWidth: 2, printWidth: 80, trailingComma: 'all', arrowParens: 'always', bracketSpacing: true, endOfLine: 'lf' },
};

export const isTS = (stack: Stack) => stack === 'ts' || stack === 'react-ts';
export const isReact = (stack: Stack) => stack === 'react-js' || stack === 'react-ts';

export function readDirectories(input: string) {
  const entries = [...new Set(input.split(/\r?\n/).map(value => value.trim().replace(/^\.\//, '').replace(/\/$/, '')).filter(Boolean))];
  const invalid = entries.filter(value => value.length > 160 || value.split('/').some(part => !/^[\w.-]+$/.test(part) || part === '.' || part === '..'));
  return { directories: entries.filter(value => !invalid.includes(value)), invalid };
}

const quoted = (value: string) => JSON.stringify(value);
const property = (key: string, value: unknown) => quoted(key) + ': ' + JSON.stringify(value);
type Rule = Severity | [Severity, { argsIgnorePattern: string; varsIgnorePattern: string }];

export function generate(settings: Settings, manager: PackageManager, versions: Versions) {
  const ts = isTS(settings.stack), react = isReact(settings.stack), hooks = react && settings.hooks;
  const { directories, invalid } = readDirectories(settings.ignores);
  const deps = [
    'eslint', '@eslint/js', 'globals', 'prettier',
    ...(ts ? ['typescript', 'typescript-eslint'] : []),
    ...(hooks ? ['eslint-plugin-react-hooks'] : []),
    ...(settings.disableConflicts ? ['eslint-config-prettier'] : []),
  ];
  const command = { npm: 'npm install -D --save-exact', pnpm: 'pnpm add -D --save-exact', yarn: 'yarn add -D --exact', bun: 'bun add -d --exact' }[manager]
    + ' ' + deps.map(name => name + '@' + versions[name]).join(' ');
  const run = manager === 'npm' ? 'npm run ' : manager + ' run ';
  const jsFiles = react ? '**/*.{js,mjs,cjs,jsx}' : '**/*.{js,mjs,cjs}';
  const tsFiles = react ? '**/*.{ts,mts,cts,tsx}' : '**/*.{ts,mts,cts}';
  const allFiles = ts ? [jsFiles, tsFiles] : [jsFiles];
  const overrides: Record<string, Rule> = {};
  for (const [name, rule] of [['noConsole', 'no-console'], ['noDebugger', 'no-debugger'], ['eqeqeq', 'eqeqeq']] as const) {
    if (settings.rules[name] !== 'inherit') overrides[rule] = settings.rules[name];
  }
  const unused = settings.rules.unused;
  const unusedValue: Rule | undefined = unused === 'inherit' ? undefined
    : settings.underscore && unused !== 'off' ? [unused, { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }] : unused;

  const imports = [
    'import js from "@eslint/js";',
    'import { defineConfig' + (directories.length ? ', globalIgnores' : '') + ' } from "eslint/config";',
    'import globals from "globals";',
    ...(ts ? ['import tseslint from "typescript-eslint";'] : []),
    ...(hooks ? ['import reactHooks from "eslint-plugin-react-hooks";'] : []),
    ...(settings.disableConflicts ? ['import prettierConfig from "eslint-config-prettier/flat";'] : []),
  ];
  const globals = { browser: 'globals.browser', node: 'globals.nodeBuiltin', both: '{ ...globals.browser, ...globals.nodeBuiltin }' }[settings.runtime];
  const blocks = [
    ...(directories.length ? ['  globalIgnores(' + JSON.stringify(directories.map(dir => dir + '/')) + '),'] : []),
    '  {\n    files: ' + JSON.stringify(allFiles) + ',\n    extends: [js.configs.recommended],\n    languageOptions: { globals: ' + globals + ' },\n  },',
    ...(ts ? ['  {\n    files: [' + quoted(tsFiles) + '],\n    extends: [tseslint.configs.recommended],\n    languageOptions: { parserOptions: { tsconfigRootDir: import.meta.dirname } },\n    rules: { "no-undef": "off" },\n  },'] : []),
    '  {\n    files: [' + quoted(ts ? '**/*.{cjs,cts}' : '**/*.cjs') + '],\n    languageOptions: { sourceType: "commonjs", globals: globals.node },\n  },',
    ...(settings.runtime === 'browser' ? ['  {\n    files: ["**/*.config.{js,mjs' + (ts ? ',ts,mts' : '') + '}"],\n    languageOptions: { globals: globals.nodeBuiltin },\n  },'] : []),
  ];
  if (react) {
    const reactFiles = ts ? ['**/*.{js,jsx,ts,tsx}'] : ['**/*.{js,jsx}'];
    blocks.push(
      '  {\n    files: ' + JSON.stringify(reactFiles) + ',\n    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },\n'
      + (hooks ? '    plugins: { "react-hooks": reactHooks },\n    rules: {\n      "react-hooks/rules-of-hooks": "error",\n      "react-hooks/exhaustive-deps": "warn",\n    },\n' : '')
      + '  },',
    );
  }
  if (Object.keys(overrides).length) {
    blocks.push('  {\n    files: ' + JSON.stringify(allFiles) + ',\n    rules: {\n'
      + Object.entries(overrides).map(([name, value]) => '      ' + property(name, value) + ',').join('\n') + '\n    },\n  },');
  }
  if (unusedValue) {
    blocks.push('  {\n    files: [' + quoted(jsFiles) + '],\n    rules: { ' + property('no-unused-vars', unusedValue) + ' },\n  },');
  }
  const tsOverrides = [
    ...(unusedValue ? [property('@typescript-eslint/no-unused-vars', unusedValue)] : []),
    ...(settings.rules.noExplicitAny !== 'inherit' ? [property('@typescript-eslint/no-explicit-any', settings.rules.noExplicitAny)] : []),
  ];
  if (ts && tsOverrides.length) {
    blocks.push('  {\n    files: [' + quoted(tsFiles) + '],\n    rules: { ' + tsOverrides.join(', ') + ' },\n  },');
  }
  if (settings.disableConflicts) blocks.push('  prettierConfig,');
  const eslint = imports.join('\n') + '\n\nexport default defineConfig([\n' + blocks.join('\n') + '\n]);\n';
  const prettier = JSON.stringify(settings.format, null, 2) + '\n';
  const prettierIgnore = directories.length ? directories.map(dir => '/' + dir + '/').join('\n') + '\n' : '';
  const scripts = JSON.stringify({ scripts: { lint: 'eslint .', format: 'prettier --write .', 'format:check': 'prettier --check .' } }, null, 2);
  const install = '# Node.js 20.19+（20.x）、22.13+（22.x）或 24+\n# 1. 在项目根目录安装依赖\n' + command + '\n\n# 2. 将以下 scripts 合并到现有 package.json\n' + scripts
    + '\n\n# 3. 执行检查\n' + run + 'lint\n' + run + 'format:check\n';
  const readme = '# 使用生成的配置\n\n将三个配置文件放在项目根目录。已有配置请先比较并合并，同一工具保留一个生效配置。\n\n'
    + '## 安装\n\nNode.js 20.19+（20.x）、22.13+（22.x）或 24+。\n\n```sh\n' + command + '\n```\n\n## 合并 package.json\n\n```json\n'
    + scripts + '\n```\n\n## 检查\n\n```sh\n' + run + 'lint\n' + run + 'format:check\n```\n'
    + (ts ? '\nTypeScript 配置使用语法级推荐规则，可另行执行项目已有的类型检查。\n' : '');
  return { files: { 'eslint.config.mjs': eslint, '.prettierrc.json': prettier, '.prettierignore': prettierIgnore }, invalid, command, install, readme };
}
