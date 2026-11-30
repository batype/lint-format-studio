import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { catalogPlugin } from './scripts/rule-catalog.mjs';

export default defineConfig({ plugins: [react(), catalogPlugin()], base: './' });
