import { format } from 'prettier/standalone';
import babel from 'prettier/plugins/babel';
import typescript from 'prettier/plugins/typescript';
import estree from 'prettier/plugins/estree';
import { isReact, isTS, type FormatOptions, type Stack } from './config.ts';

export async function formatCode(source: string, stack: Stack, options: FormatOptions) {
  if (source.length > 40_000) throw new Error('预览最多支持 40,000 字符。');
  const ts = isTS(stack), react = isReact(stack);
  const filepath = 'preview.' + (ts ? react ? 'tsx' : 'ts' : react ? 'jsx' : 'js');
  return format(source, { ...options, filepath, parser: ts ? 'typescript' : 'babel', plugins: [babel, typescript, estree] });
}
