import { formatCode } from './format';
import type { FormatOptions, Stack } from './config';

self.onmessage = async (event: MessageEvent<{ id: number; source: string; stack: Stack; options: FormatOptions }>) => {
  const { id, source, stack, options } = event.data;
  try {
    self.postMessage({ id, output: await formatCode(source, stack, options) });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : '格式化失败。' });
  }
};
