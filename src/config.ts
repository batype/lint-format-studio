import type { CatalogRule, Level, Severity } from './rule-model';

export type Stack = 'js' | 'ts' | 'react-js' | 'react-ts';
export type Runtime = 'browser' | 'node' | 'both';
export type RuleName = 'noConsole' | 'noDebugger' | 'eqeqeq' | 'unused' | 'noExplicitAny';

export const stacks = [
  { value: 'js', label: 'JavaScript' },
  { value: 'ts', label: 'TypeScript' },
  { value: 'react-js', label: 'React · JS' },
  { value: 'react-ts', label: 'React · TS' },
] as const;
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
  overrides?: Record<string, Severity>;
  typedLint?: boolean;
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
type Rule = Level | [Level, { argsIgnorePattern: string; varsIgnorePattern: string }];

const shortcutIds: Record<string, RuleName> = {
  'no-console': 'noConsole',
  'no-debugger': 'noDebugger',
  eqeqeq: 'eqeqeq',
  'no-unused-vars': 'unused',
  '@typescript-eslint/no-unused-vars': 'unused',
  '@typescript-eslint/no-explicit-any': 'noExplicitAny',
};

export function ruleSelection(settings: Settings, id: string): Severity {
  return settings.overrides?.[id] ?? settings.rules[shortcutIds[id]] ?? 'inherit';
}

export function ruleAvailable(settings: Settings, rule: CatalogRule) {
  if (rule.source === 'typescript') return isTS(settings.stack);
  if (rule.source === 'hooks') return isReact(settings.stack) && settings.hooks;
  return true;
}

export function ruleBlocked(settings: Settings, rule: CatalogRule) {
  if (rule.typed && !settings.typedLint) return '需要开启 TS 类型检查';
  if (rule.prettierConflict && settings.disableConflicts) return '由 Prettier 关闭';
  return '';
}

export function ruleLevel(settings: Settings, rule: CatalogRule): Level {
  if (ruleBlocked(settings, rule)) return 'off';
  const selected = ruleSelection(settings, rule.id);
  if (selected !== 'inherit') return selected;
  return isTS(settings.stack) && rule.source === 'core' && !rule.jsOnly ? rule.tsBaseline : rule.baseline;
}

function ruleBlock(files: string[], entries: Record<string, Rule>) {
  if (!Object.keys(entries).length) return [];
  return ['  {\n    files: ' + JSON.stringify(files) + ',\n    rules: {\n'
    + Object.entries(entries).map(([name, value]) => '      ' + property(name, value) + ',').join('\n') + '\n    },\n  },'];
}

export function generate(settings: Settings, manager: PackageManager, versions: Versions, catalog: CatalogRule[] = []) {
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
  const configured = new Map(catalog.map(rule => [rule.id, rule]));
  const groups: Record<'shared' | 'js' | 'typescript' | 'hooks', Record<string, Rule>> = {
    shared: {}, js: {}, typescript: {}, hooks: {},
  };
  for (const id of new Set([...Object.keys(shortcutIds), ...Object.keys(settings.overrides ?? {})])) {
    const rule = configured.get(id);
    if (!rule && !Object.hasOwn(shortcutIds, id)) continue;
    if (rule && (!ruleAvailable(settings, rule) || ruleBlocked(settings, rule))) continue;
    const level = ruleSelection(settings, id);
    if (level === 'inherit') continue;
    const isUnused = shortcutIds[id] === 'unused';
    const value: Rule = isUnused && settings.underscore && level !== 'off'
      ? [level, { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }] : level;
    if (id.startsWith('@typescript-eslint/')) {
      if (ts) groups.typescript[id] = value;
    } else if (id.startsWith('react-hooks/')) {
      if (hooks) groups.hooks[id] = value;
    } else if (isUnused || rule?.jsOnly) {
      groups.js[id] = value;
    } else {
      groups.shared[id] = value;
    }
  }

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
    ...(ts ? ['  {\n    files: [' + quoted(tsFiles) + '],\n    extends: [tseslint.configs.recommended],\n    languageOptions: { parserOptions: { tsconfigRootDir: import.meta.dirname' + (settings.typedLint ? ', projectService: true' : '') + ' } },\n    rules: { "no-undef": "off" },\n  },'] : []),
    '  {\n    files: [' + quoted(ts ? '**/*.{cjs,cts}' : '**/*.cjs') + '],\n    languageOptions: { sourceType: "commonjs", globals: globals.node },\n  },',
    ...(settings.runtime === 'browser' ? ['  {\n    files: ["**/*.config.{js,mjs' + (ts ? ',ts,mts' : '') + '}"],\n    languageOptions: { globals: globals.nodeBuiltin },\n  },'] : []),
  ];
  const reactFiles = ts ? ['**/*.{js,jsx,ts,tsx}'] : ['**/*.{js,jsx}'];
  if (react) {
    blocks.push(
      '  {\n    files: ' + JSON.stringify(reactFiles) + ',\n    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },\n'
      + (hooks ? '    plugins: { "react-hooks": reactHooks },\n    rules: {\n      "react-hooks/rules-of-hooks": "error",\n      "react-hooks/exhaustive-deps": "warn",\n    },\n' : '')
      + '  },',
    );
  }
  blocks.push(
    ...ruleBlock(allFiles, groups.shared),
    ...ruleBlock([jsFiles], groups.js),
    ...ruleBlock([tsFiles], groups.typescript),
    ...ruleBlock(reactFiles, groups.hooks),
  );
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
    + (ts ? settings.typedLint
      ? '\nTypeScript 类型感知规则需要项目的 tsconfig.json 覆盖被检查的 TS 文件。\n'
      : '\nTypeScript 配置使用语法级推荐规则，可另行执行项目已有的类型检查。\n'
      : '');
  return { files: { 'eslint.config.mjs': eslint, '.prettierrc.json': prettier, '.prettierignore': prettierIgnore }, invalid, command, install, readme };
}
