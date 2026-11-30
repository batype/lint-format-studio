import type { Plugin } from 'vite';
import type { CatalogRule } from '../src/rule-model';

export function ruleCatalog(): CatalogRule[];
export function catalogPlugin(): Plugin;
