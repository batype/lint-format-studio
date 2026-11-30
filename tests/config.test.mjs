import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { ESLint } from 'eslint';
import { strFromU8, unzipSync } from 'fflate';
import { packageConfig } from '../src/archive.ts';
import * as prettier from 'prettier';
import { defaultSettings, generate, readDirectories, ruleLevel } from '../src/config.ts';
import { formatCode } from '../src/format.ts';
import { ruleCatalog } from '../scripts/rule-catalog.mjs';

const catalog = ruleCatalog();

const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const versions = { ...pkg.dependencies, ...pkg.devDependencies };
const modules = fileURLToPath(new URL('../node_modules', import.meta.url));

async function withConfig(settings, run) {
  const cwd = await mkdtemp(join(tmpdir(), 'lint-format-test-'));
  try {
    const { files } = generate(settings, 'npm', versions, catalog);
    await symlink(modules, join(cwd, 'node_modules'), 'junction');
    await Promise.all(Object.entries(files).map(([name, value]) => writeFile(join(cwd, name), value)));
    const eslint = new ESLint({ cwd });
    return await run(eslint, cwd);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

for (const [stack, filePath, sample] of [
  ['js', 'src/app.js', 'export const app = document.title;'],
  ['ts', 'src/app.ts', 'export const app: string = document.title;'],
  ['react-js', 'src/app.jsx', 'const Card = () => <div />; export const App = () => <Card />;'],
  ['react-ts', 'src/app.tsx', 'const Card = (props: { title: string }) => <div>{props.title}</div>; export const App = () => <Card title="hi" />;'],
]) {
  test(stack + ' preset loads in ESLint and understands the file syntax and references', async () => {
    await withConfig({ ...defaultSettings, stack }, async eslint => {
      const [result] = await eslint.lintText(sample, { filePath });
      assert.deepEqual(result.messages, []);
      const config = await eslint.calculateConfigForFile(filePath);
      assert.equal(config.rules['no-console'][0], 1);
      assert.equal(config.rules.eqeqeq[0], 2);
      assert.equal(config.rules[stack.endsWith('ts') ? '@typescript-eslint/no-unused-vars' : 'no-unused-vars'][0], 1);
      if (stack.startsWith('react')) assert.equal(config.rules['react-hooks/rules-of-hooks'][0], 2);
    });
  });
}

test('root ignores and actual Prettier ignore paths are both scoped to project root', async () => {
  await withConfig({ ...defaultSettings, ignores: 'dist\npackages/demo/generated' }, async (eslint, cwd) => {
    for (const [path, ignored] of [['dist/index.js', true], ['src/dist/index.js', false], ['packages/demo/generated/x.ts', true]]) {
      assert.equal(await eslint.isPathIgnored(path), ignored);
      assert.equal((await prettier.getFileInfo(join(cwd, path), { ignorePath: join(cwd, '.prettierignore') })).ignored, ignored);
    }
  });
  assert.deepEqual(readDirectories('dist/\n./dist\n../bad\n**/bad'), { directories: ['dist'], invalid: ['../bad', '**/bad'] });
});

test('Node globals, CommonJS, severity off and optional dependencies work together', async () => {
  const settings = { ...defaultSettings, stack: 'js', runtime: 'node', hooks: false, disableConflicts: false, rules: { ...defaultSettings.rules, noConsole: 'off' } };
  await withConfig(settings, async eslint => {
    assert.deepEqual((await eslint.lintText('module.exports = process.env.NODE_ENV; console.log(process.cwd());', { filePath: 'script.cjs' }))[0].messages, []);
    const lint = (await eslint.lintText('export const result = document.title;', { filePath: 'script.mjs' }))[0];
    assert.ok(lint.messages.some(message => message.ruleId === 'no-undef'));
  });
  const result = generate(settings, 'pnpm', versions);
  assert.match(result.command, /^pnpm add -D --save-exact/);
  assert.doesNotMatch(result.command, /undefined|react-hooks|typescript-eslint|eslint-config-prettier/);
});

test('standalone Prettier output matches installed Prettier using exported options', async () => {
  const settings = { ...defaultSettings, format: { ...defaultSettings.format, semi: false, tabWidth: 4 } };
  const exported = JSON.parse(generate(settings, 'npm', versions).files['.prettierrc.json']);
  for (const [stack, filepath, source] of [
    ['js', 'preview.js', 'const f=(name)=>({name,say:"hello"});\n'],
    ['react-js', 'preview.jsx', 'const App=()=> <div className="test">Hi</div>;\n'],
    ['ts', 'preview.ts', 'const greet=(name:string)=>"hi "+name;\n'],
    ['react-ts', 'preview.tsx', 'const f=(name:string)=> <span>{name}</span>;\n'],
  ]) {
    const actual = await formatCode(source, stack, settings.format);
    assert.equal(actual, await prettier.format(source, { ...exported, filepath }));
    assert.notEqual(actual, source);
  }
  await assert.rejects(() => formatCode('const =', 'js', settings.format));
});

test('download archive contains the exact previewed files and installation guide', () => {
  const settings = { ...defaultSettings, format: { ...defaultSettings.format, semi: false } };
  const generated = generate(settings, 'pnpm', versions);
  const archive = unzipSync(packageConfig(generated));
  assert.deepEqual(Object.keys(archive).sort(), ['.prettierignore', '.prettierrc.json', 'README.md', 'eslint.config.mjs']);
  for (const [name, content] of Object.entries(generated.files)) assert.equal(strFromU8(archive[name]), content);
  assert.ok(strFromU8(archive['README.md']).includes(generated.command));
});

test('catalog edits apply only to the corresponding language or plugin', async () => {
  const settings = { ...defaultSettings, overrides: {
    'no-shadow': 'warn',
    '@typescript-eslint/no-shadow': 'error',
    'react-hooks/exhaustive-deps': 'off',
    'no-debugger': 'off',
    'semi': 'error',
  } };
  await withConfig(settings, async eslint => {
    const js = (await eslint.calculateConfigForFile('src/app.jsx')).rules;
    const ts = (await eslint.calculateConfigForFile('src/app.tsx')).rules;
    assert.equal(js['no-shadow'][0], 1);
    assert.ok(!ts['no-shadow'] || ts['no-shadow'][0] === 0);
    assert.equal(ts['@typescript-eslint/no-shadow'][0], 2);
    assert.equal(ts['react-hooks/exhaustive-deps'][0], 0);
    assert.equal(js['no-debugger'][0], 0);
    assert.equal(js.semi[0], 0);
  });
  const reduced = generate({ ...settings, stack: 'js' }, 'npm', versions, catalog);
  assert.doesNotMatch(reduced.files['eslint.config.mjs'], /typescript-eslint|react-hooks/);
  const unprotected = generate({ ...settings, disableConflicts: false }, 'npm', versions, catalog);
  assert.match(unprotected.files['eslint.config.mjs'], /"semi": "error"/);
});

test('catalog levels match the real default ESLint configuration for JavaScript and TypeScript', async () => {
  await withConfig(defaultSettings, async eslint => {
    const js = (await eslint.calculateConfigForFile('src/app.jsx')).rules;
    const ts = (await eslint.calculateConfigForFile('src/app.tsx')).rules;
    const severity = { off: 0, warn: 1, error: 2 };
    for (const rule of catalog) {
      const rules = rule.source === 'core' && rule.jsOnly ? js : ts;
      assert.equal(rules[rule.id]?.[0] ?? 0, severity[ruleLevel(defaultSettings, rule)], rule.id);
    }
  });
});

test('type-aware rules require the explicit project-service option and run in a real TS project', async () => {
  const settings = { ...defaultSettings, stack: 'ts', overrides: { '@typescript-eslint/no-floating-promises': 'error' } };
  const disabled = generate(settings, 'npm', versions, catalog);
  assert.doesNotMatch(disabled.files['eslint.config.mjs'], /no-floating-promises|projectService/);
  await withConfig({ ...settings, typedLint: true }, async (eslint, cwd) => {
    await writeFile(join(cwd, 'tsconfig.json'), '{"compilerOptions":{"target":"ES2022","strict":true},"include":["app.ts"]}');
    await writeFile(join(cwd, 'app.ts'), 'Promise.resolve(1);\n');
    const [result] = await eslint.lintFiles(['app.ts']);
    assert.ok(result.messages.some(message => message.ruleId === '@typescript-eslint/no-floating-promises' && message.severity === 2),
      JSON.stringify(result.messages));
  });
});
