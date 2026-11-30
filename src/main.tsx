import { StrictMode, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowDownToLine, Braces, Check, ChevronDown, Clipboard, Github, Moon, RotateCcw, Settings2, Sun, Terminal, WandSparkles } from 'lucide-react';
import hljs from 'highlight.js/lib/core';
import javaScript from 'highlight.js/lib/languages/javascript';
import typeScript from 'highlight.js/lib/languages/typescript';
import json from 'highlight.js/lib/languages/json';
import { packageConfig } from './archive';
import { RuleCatalog } from './RuleCatalog';
import catalog from 'virtual:eslint-rule-catalog';
import pkg from '../package.json';
import { defaultSettings, generate, isReact, isTS, ruleSelection, stacks, type FormatOptions, type PackageManager, type Settings, type Stack } from './config';
import { samples } from './samples';
import './style.css';

hljs.registerLanguage('javascript', javaScript);
hljs.registerLanguage('typescript', typeScript);
hljs.registerLanguage('json', json);
const repo = 'https://github.com/batype/lint-format-studio';
const versions = { ...pkg.dependencies, ...pkg.devDependencies };
type Tab = keyof ReturnType<typeof generate>['files'] | 'sample' | 'setup';

function Options({ title, children }: { title: string; children: ReactNode }) {
  return <details className="options" open><summary>{title}<ChevronDown size={17} /></summary><div className="option-body">{children}</div></details>;
}

function Toggle({ title, checked, onChange }: { title: string; checked: boolean; onChange: (next: boolean) => void }) {
  return <label className="toggle">{title}<input type="checkbox" role="switch" checked={checked} onChange={e => onChange(e.target.checked)} /></label>;
}

function Select<T extends string>({ title, value, options, onChange }: {
  title: string; value: T; options: ReadonlyArray<readonly [T, string]>; onChange: (value: T) => void;
}) {
  return <label className="select-field"><span>{title}</span><span className="select-wrap">
    <select value={value} onChange={e => onChange(e.target.value as T)}>{options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
    <ChevronDown size={15} />
  </span></label>;
}

function download(name: string, data: string | Uint8Array<ArrayBufferLike>) {
  const blob = typeof data === 'string' ? new Blob([data], { type: 'text/plain;charset=utf-8' }) : new Blob([Uint8Array.from(data)], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function CodeView({ text, language }: { text: string; language?: string }) {
  const rendered = useMemo(() => language && text.length <= 70_000 ? hljs.highlight(text, { language }).value : '', [text, language]);
  const lines = text.replace(/\n$/, '').split('\n').length;
  return <div className="code-scroll" tabIndex={0} aria-label="代码预览">
    <div className="code-content">
      <div className="line-numbers" aria-hidden="true">{Array.from({ length: lines }, (_, index) => <span key={index}>{index + 1}</span>)}</div>
      <pre>{rendered ? <code dangerouslySetInnerHTML={{ __html: rendered }} /> : <code>{text || ' '}</code>}</pre>
    </div>
  </div>;
}

type FormatResponse = { id: number; output?: string; error?: string };
function Sample({ stack, options, custom, setCustom, onCopy }: {
  stack: Stack; options: FormatOptions; custom: string | null;
  setCustom: (source: string | null) => void; onCopy: (text: string) => Promise<void>;
}) {
  const [result, setResult] = useState<FormatResponse | null>(null);
  const worker = useRef<Worker | null>(null);
  const current = useRef(0);
  const [workerError, setWorkerError] = useState('');
  const source = custom ?? samples[stack];

  useEffect(() => {
    try {
      const formatter = new Worker(new URL('./format.worker.ts', import.meta.url), { type: 'module' });
      worker.current = formatter;
      formatter.onmessage = (event: MessageEvent<FormatResponse>) => {
        if (event.data.id === current.current) setResult(event.data);
      };
      formatter.onerror = () => setWorkerError('格式化引擎加载失败，请刷新重试。');
      return () => { formatter.terminate(); worker.current = null; };
    } catch { setWorkerError('浏览器无法启动格式化引擎。'); }
  }, []);

  useEffect(() => {
    const id = ++current.current;
    setResult(null);
    const timer = setTimeout(() => worker.current?.postMessage({ id, source, stack, options }), 140);
    return () => clearTimeout(timer);
  }, [source, stack, options]);

  return <div className="sample">
    <div className="sample-bar"><strong>输入代码</strong><button type="button" onClick={() => setCustom(null)}><RotateCcw size={14} /> 载入示例</button></div>
    <textarea className="sample-editor" aria-label="格式化输入代码" value={source} onChange={e => setCustom(e.target.value)} spellCheck={false} />
    <div className="sample-bar"><strong>Prettier 输出</strong><button type="button" disabled={!result?.output} onClick={() => void onCopy(result?.output ?? '')}><Clipboard size={14} /> 复制结果</button></div>
    {workerError || result?.error ? <pre className="format-error" role="alert">{workerError || result?.error}</pre>
      : result ? <CodeView text={result.output ?? ''} language={isTS(stack) ? 'typescript' : 'javascript'} />
        : <p className="working" role="status">正在格式化…</p>}
    <p className="sample-note">使用 Prettier {pkg.dependencies.prettier} 在浏览器内格式化。ESLint 规则请在项目中运行验证。</p>
  </div>;
}

function App() {
  const [settings, setSettings] = useState(defaultSettings);
  const [manager, setManager] = useState<PackageManager>('npm');
  const [tab, setTab] = useState<Tab>('eslint.config.mjs');
  const [sampleText, setSampleText] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [dark, setDark] = useState(() => {
    try { const saved = localStorage.getItem('lint-format-theme'); if (saved) return saved === 'dark'; } catch { /* Use system preference below. */ }
    return matchMedia('(prefers-color-scheme: dark)').matches;
  });
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try { localStorage.setItem('lint-format-theme', dark ? 'dark' : 'light'); } catch { /* Theme works for the session. */ }
  }, [dark]);
  const generated = useMemo(() => generate(settings, manager, versions, catalog), [settings, manager]);
  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setFeedback('');
    setSettings(previous => ({ ...previous, [key]: value }));
  };
  const format = <K extends keyof FormatOptions>(key: K, value: FormatOptions[K]) => {
    setFeedback('');
    setSettings(previous => ({ ...previous, format: { ...previous.format, [key]: value } }));
  };
  const activeFile = tab !== 'setup' && tab !== 'sample' ? tab : null;
  const canExport = generated.invalid.length === 0;
  const unusedRules = isTS(settings.stack) ? ['no-unused-vars', '@typescript-eslint/no-unused-vars'] : ['no-unused-vars'];
  const configureUnderscore = unusedRules.some(id => ['warn', 'error'].includes(ruleSelection(settings, id)));
  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); setFeedback('已复制'); }
    catch { setFeedback('无法访问剪贴板，请选中代码复制或下载文件。'); }
  }
  const tabs = [
    ['eslint.config.mjs', 'ESLint'], ['.prettierrc.json', 'Prettier'], ['.prettierignore', '忽略文件'], ['sample', '格式化预览'], ['setup', '安装步骤'],
  ] as const;
  return <>
    <header><div className="shell top">
      <a className="brand" href="./"><span><Braces size={21} /></span>Lint &amp; Format Studio</a>
      <div className="actions">
        <a className="button" href={repo} target="_blank" rel="noreferrer" aria-label="GitHub 源码"><Github size={18} /><span>GitHub</span></a>
        <button type="button" className="icon" aria-label={dark ? '切换到亮色' : '切换到暗色'} onClick={() => setDark(!dark)}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
      </div>
    </div></header>
    <main className="shell">
      <div className="intro">
        <div><h1>配置 ESLint 和 Prettier</h1><p>选择技术栈、调整规则，实时查看配置文件和格式化效果。</p></div>
        <button className="primary" type="button" disabled={!canExport} onClick={() => {
          download('lint-format-config.zip', packageConfig(generated));
          setFeedback('已生成配置包');
        }}><ArrowDownToLine size={17} /> 下载配置包</button>
      </div>
      <div className="workspace">
        <section className="controls" aria-label="配置选项">
          <div className="panel-head"><h2><Settings2 size={18} /> 配置</h2><button type="button" onClick={() => { setSettings(defaultSettings); setManager('npm'); setFeedback(''); }}>恢复默认</button></div>
          <div className="stack-picker" role="group" aria-label="技术栈">
            {stacks.map(item => <button type="button" key={item.value} aria-pressed={settings.stack === item.value} onClick={() => update('stack', item.value)}>{item.label}</button>)}
          </div>
          <a className="jump button" href="#preview">查看代码预览</a>
          <Options title="ESLint 规则">
            <Select title="运行环境" value={settings.runtime} options={[[ 'browser', '浏览器' ], [ 'node', 'Node.js' ], [ 'both', '浏览器 + Node.js' ]]} onChange={value => update('runtime', value)} />
            {configureUnderscore && <Toggle title="允许未使用变量以 _ 开头" checked={settings.underscore} onChange={value => update('underscore', value)} />}
            {isReact(settings.stack) && <Toggle title="检查 React Hooks" checked={settings.hooks} onChange={value => update('hooks', value)} />}
            {isTS(settings.stack) && <Toggle title="开启 TS 类型感知规则" checked={!!settings.typedLint} onChange={value => update('typedLint', value)} />}
            {isTS(settings.stack) && settings.typedLint && <p className="typed-note">项目的 tsconfig.json 需要覆盖被检查的 TS 文件。</p>}
            <Toggle title="用 Prettier 关闭冲突规则" checked={settings.disableConflicts} onChange={value => update('disableConflicts', value)} />
            <RuleCatalog key={settings.stack} catalog={catalog} settings={settings}
              onSelect={(id, level) => update('overrides', { ...settings.overrides, [id]: level })} />
          </Options>
          <Options title="Prettier 格式">
            <Toggle title="语句末尾加分号" checked={settings.format.semi} onChange={value => format('semi', value)} />
            <Toggle title="JS / TS 字符串使用单引号" checked={settings.format.singleQuote} onChange={value => format('singleQuote', value)} />
            <Toggle title="JSX 属性使用单引号" checked={settings.format.jsxSingleQuote} onChange={value => format('jsxSingleQuote', value)} />
            <Toggle title="使用 Tab 缩进" checked={settings.format.useTabs} onChange={value => format('useTabs', value)} />
            <Select title="缩进宽度" value={String(settings.format.tabWidth)} options={[[ '2', '2 字符' ], [ '4', '4 字符' ], [ '8', '8 字符' ]]} onChange={value => format('tabWidth', Number(value))} />
            <Select title="期望行宽" value={String(settings.format.printWidth)} options={[[ '60', '60 字符' ], [ '80', '80 字符' ], [ '100', '100 字符' ], [ '120', '120 字符' ]]} onChange={value => format('printWidth', Number(value))} />
            <Select title="尾逗号" value={settings.format.trailingComma} options={[[ 'all', '所有允许的位置' ], [ 'es5', '兼容 ES5' ], [ 'none', '不添加' ]]} onChange={value => format('trailingComma', value)} />
            <Toggle title="箭头函数参数始终加括号" checked={settings.format.arrowParens === 'always'} onChange={value => format('arrowParens', value ? 'always' : 'avoid')} />
            <Toggle title="对象大括号内留空格" checked={settings.format.bracketSpacing} onChange={value => format('bracketSpacing', value)} />
            <Select title="换行符" value={settings.format.endOfLine} options={[[ 'lf', 'LF' ], [ 'crlf', 'CRLF' ], [ 'auto', '保留首行风格' ]]} onChange={value => format('endOfLine', value)} />
          </Options>
          <Options title="忽略目录">
            <label className="directory"><span>仓库根目录的相对路径，每行一个。</span><textarea aria-label="忽略目录" value={settings.ignores} onChange={e => update('ignores', e.target.value)} spellCheck={false} maxLength={4000} /></label>
            {!canExport && <p role="alert" className="invalid">请移除无效目录：{generated.invalid.join('、')}。目录名支持字母、数字、点、短横线和下划线。</p>}
          </Options>
        </section>
        <section id="preview" className="preview" aria-label="代码与配置预览">
          <div className="panel-head"><h2><Terminal size={18} /> 实时预览</h2><span className="mode">ESLint 10 · Prettier 3</span></div>
          <div className="tabs" role="group" aria-label="预览类型">{tabs.map(([key, label]) => <button key={key} type="button" aria-pressed={tab === key}
            onClick={() => { setTab(key); setFeedback(''); }}>{key === 'sample' && <WandSparkles size={14} />}{label}</button>)}</div>
          {feedback && <div className="feedback" role="status"><Check size={16} />{feedback}</div>}
          {tab === 'sample' && <Sample stack={settings.stack} options={settings.format} custom={sampleText} setCustom={setSampleText} onCopy={copy} />}
          {tab === 'setup' && <div className="setup">
            <Select title="包管理器" value={manager} options={[[ 'npm', 'npm' ], [ 'pnpm', 'pnpm' ], [ 'yarn', 'Yarn' ], [ 'bun', 'Bun' ]]} onChange={value => { setManager(value); setFeedback(''); }} />
            <p>将配置文件放在项目根目录。已有配置时先合并，再把下方的 scripts 加到现有 package.json。</p>
            <button type="button" onClick={() => void copy(generated.command)}><Clipboard size={15} /> 复制安装命令</button>
            <CodeView text={generated.install} />
          </div>}
          {activeFile && <>
            <div className="file-bar"><code>{activeFile}</code><div className="actions">
              <button type="button" disabled={!canExport} onClick={() => void copy(generated.files[activeFile])}><Clipboard size={15} /> 复制</button>
              <button className="icon" type="button" disabled={!canExport} aria-label="下载当前文件" title="下载当前文件" onClick={() => download(activeFile, generated.files[activeFile])}><ArrowDownToLine size={17} /></button>
            </div></div>
            <CodeView text={generated.files[activeFile]} language={activeFile === 'eslint.config.mjs' ? 'javascript' : activeFile === '.prettierrc.json' ? 'json' : undefined} />
          </>}
        </section>
      </div>
    </main>
    <footer className="shell footer"><span>配置和示例代码仅在浏览器内处理</span><a href={repo + '/blob/main/LICENSE'}>MIT License</a></footer>
  </>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
