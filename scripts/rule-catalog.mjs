import js from '@eslint/js';
import { builtinRules } from 'eslint/use-at-your-own-risk';
import ts from 'typescript-eslint';
import hooks from 'eslint-plugin-react-hooks';
import prettier from 'eslint-config-prettier/flat';

const severity = value => {
  const level = Array.isArray(value) ? value[0] : value;
  return level === 2 || level === 'error' ? 'error' : level === 1 || level === 'warn' ? 'warn' : 'off';
};

export function ruleCatalog() {
  const tsRecommended = Object.assign({}, ...ts.configs.recommended.map(config => config.rules));
  const hookDefaults = { 'rules-of-hooks': 'error', 'exhaustive-deps': 'warn' };
  const tsReplacements = new Set(Object.entries(ts.plugin.rules).flatMap(([name, rule]) => {
    const replacement = rule.meta.docs.extendsBaseRule;
    return replacement ? [replacement === true ? name : replacement] : [];
  }));
  const groups = [
    ['core', '', [...builtinRules], js.configs.recommended.rules],
    ['typescript', '@typescript-eslint/', Object.entries(ts.plugin.rules), tsRecommended],
    ['hooks', 'react-hooks/', Object.entries(hooks.rules), hookDefaults],
  ];
  return groups.flatMap(([source, prefix, rules, recommended]) => rules.map(([name, rule]) => {
    const id = prefix + name;
    const meta = rule.meta;
    const tsDefault = tsRecommended[id] ?? recommended[id];
    return {
      id,
      source,
      description: meta.docs?.description ?? '',
      url: meta.docs?.url,
      deprecated: Boolean(meta.deprecated),
      typed: Boolean(meta.docs?.requiresTypeChecking),
      baseline: severity(source === 'hooks' ? recommended[name] : recommended[id]),
      tsBaseline: severity(tsDefault),
      jsOnly: source === 'core' && (tsRecommended[id] === 'off' || tsReplacements.has(id)),
      prettierConflict: Object.hasOwn(prettier.rules, id) && severity(prettier.rules[id]) === 'off',
    };
  }).sort((a, b) => a.id.localeCompare(b.id)));
}

export function catalogPlugin() {
  const virtual = 'virtual:eslint-rule-catalog';
  const resolved = '\0' + virtual;
  return {
    name: 'eslint-rule-catalog',
    resolveId(id) { if (id === virtual) return resolved; },
    load(id) {
      if (id === resolved) return 'export default ' + JSON.stringify(ruleCatalog()) + ';';
    },
  };
}
