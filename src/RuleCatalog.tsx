import { useMemo, useState } from 'react';
import { ExternalLink, Search } from 'lucide-react';
import { isTS, ruleAvailable, ruleBlocked, ruleLevel, ruleSelection, type Settings } from './config';
import { levels, type CatalogRule, type RuleSource, type Severity } from './rule-model';

const sourceNames = { core: 'ESLint 核心', typescript: 'TypeScript', hooks: 'React Hooks' };
const commonOrder = [
  'no-console', 'no-debugger', 'eqeqeq', 'no-unused-vars', '@typescript-eslint/no-unused-vars',
  '@typescript-eslint/no-explicit-any', 'react-hooks/rules-of-hooks', 'react-hooks/exhaustive-deps',
];
const hints: Record<string, string> = {
  'no-console': '限制调试日志',
  'no-debugger': '禁止残留断点',
  eqeqeq: '使用严格相等',
  'no-unused-vars': '检查未使用变量',
  'no-explicit-any': '限制显式 any',
  'no-floating-promises': '检查未处理的 Promise',
  'consistent-type-imports': '统一类型导入写法',
  'no-restricted-imports': '限制使用指定导入',
  'prefer-const': '优先使用 const',
  complexity: '限制函数复杂度',
};
const priority = (rule: CatalogRule) => {
  const position = commonOrder.indexOf(rule.id);
  return position === -1 ? commonOrder.length : position;
};
const pageSize = 10;
type RuleFilter = 'all' | 'enabled' | 'modified' | 'deprecated';
type SourceFilter = 'all' | RuleSource;

export function RuleCatalog({ catalog, settings, onSelect }: {
  catalog: CatalogRule[];
  settings: Settings;
  onSelect: (id: string, level: Severity) => void;
}) {
  const [search, setSearch] = useState('');
  const [source, setSource] = useState<SourceFilter>('all');
  const [filter, setFilter] = useState<RuleFilter>('all');
  const [page, setPage] = useState(0);
  const available = useMemo(() => catalog.filter(rule => ruleAvailable(settings, rule)), [catalog, settings]);
  const sources = Object.keys(sourceNames).filter(key => available.some(rule => rule.source === key)) as RuleSource[];
  const activeSource = source === 'all' || sources.includes(source) ? source : 'all';
  const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = available.filter(rule => {
    if (activeSource !== 'all' && rule.source !== activeSource) return false;
    if (filter === 'enabled' && ruleLevel(settings, rule) === 'off') return false;
    if (filter === 'modified' && ruleSelection(settings, rule.id) === 'inherit') return false;
    if (filter === 'deprecated' && !rule.deprecated) return false;
    const text = [rule.id, rule.description, hints[rule.id.split('/').at(-1) ?? ''], sourceNames[rule.source]].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  }).sort((a, b) => priority(a) - priority(b) || Number(a.deprecated) - Number(b.deprecated));
  const lastPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1);
  const activePage = Math.min(page, lastPage);

  return <section className="rule-catalog" aria-label="ESLint 规则目录">
    <h3>规则目录 <span>{available.length} 条</span></h3>
    <label className="rule-search"><Search size={17} /><input type="search" aria-label="搜索规则" placeholder="搜索规则，如 no-var" value={search}
      onChange={event => { setSearch(event.target.value); setPage(0); }} /></label>
    <div className="rule-filters">
      <select aria-label="规则来源" value={activeSource} onChange={event => { setSource(event.target.value as SourceFilter); setPage(0); }}>
        <option value="all">全部来源</option>
        {sources.map(key => <option key={key} value={key}>{sourceNames[key]}</option>)}
      </select>
      <select aria-label="规则状态" value={filter} onChange={event => { setFilter(event.target.value as RuleFilter); setPage(0); }}>
        <option value="all">全部规则</option><option value="enabled">已启用</option>
        <option value="modified">有覆盖设置</option><option value="deprecated">已弃用</option>
      </select>
    </div>
    <p className="rule-count" role="status">找到 {filtered.length} 条 · 继承项沿用当前预设</p>
    {filtered.length ? <ul className="rule-list">{filtered.slice(activePage * pageSize, (activePage + 1) * pageSize).map(rule => {
      const blocked = ruleBlocked(settings, rule);
      const choice = ruleSelection(settings, rule.id);
      const showBoth = isTS(settings.stack) && rule.source === 'core' && !rule.jsOnly && choice === 'inherit' && !blocked && rule.baseline !== rule.tsBaseline;
      const status = showBoth ? 'JS ' + levels[rule.baseline] + ' · TS ' + levels[rule.tsBaseline] : levels[ruleLevel(settings, rule)];
      return <li key={rule.id}>
        <div className="rule-title"><code>{rule.id}</code>{rule.url && <a href={rule.url} target="_blank" rel="noreferrer" aria-label={rule.id + ' 文档'}><ExternalLink size={14} /></a>}</div>
        <p>{hints[rule.id.split('/').at(-1) ?? ''] ?? rule.description}</p>
        <div className="rule-meta"><span>{sourceNames[rule.source]}</span>
          {rule.jsOnly && isTS(settings.stack) && <span>仅 JS</span>}
          {rule.typed && <span>类型感知</span>}
          {rule.deprecated && <span className="rule-warning">已弃用</span>}
        </div>
        <div className="rule-action"><span>{blocked || '当前：' + status}</span>
          <select aria-label={rule.id + ' 级别'} value={choice} disabled={!!blocked} onChange={event => onSelect(rule.id, event.target.value as Severity)}>
            {(Object.entries(levels) as Array<[Severity, string]>).map(([level, label]) => <option key={level} value={level}>{label}</option>)}
          </select>
        </div>
      </li>;
    })}</ul> : <p className="rule-empty">没有找到匹配的规则。</p>}
    {lastPage > 0 && <nav className="rule-pages" aria-label="规则分页">
      <button type="button" disabled={activePage === 0} onClick={() => setPage(activePage - 1)}>上一页</button>
      <span>{activePage + 1} / {lastPage + 1}</span>
      <button type="button" disabled={activePage === lastPage} onClick={() => setPage(activePage + 1)}>下一页</button>
    </nav>}
  </section>;
}
