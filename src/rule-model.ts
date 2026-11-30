export type Level = 'off' | 'warn' | 'error';
export type Severity = 'inherit' | Level;
export type RuleSource = 'core' | 'typescript' | 'hooks';

export interface CatalogRule {
  id: string;
  source: RuleSource;
  description: string;
  url?: string;
  deprecated: boolean;
  typed: boolean;
  baseline: Level;
  tsBaseline: Level;
  jsOnly: boolean;
  prettierConflict: boolean;
}

export const levels: Record<Severity, string> = {
  inherit: '继承预设', off: '关闭', warn: '警告', error: '错误',
};
