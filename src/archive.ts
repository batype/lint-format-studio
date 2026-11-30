import { strToU8, zipSync } from 'fflate';
import type { generate } from './config.ts';

type GeneratedConfig = ReturnType<typeof generate>;

export function packageConfig({ files, readme }: GeneratedConfig) {
  const filesWithGuide = { ...files, 'README.md': readme };
  return zipSync(Object.fromEntries(
    Object.entries(filesWithGuide).map(([filename, content]) => [filename, strToU8(content)]),
  ));
}
