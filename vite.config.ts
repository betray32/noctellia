import { defineConfig } from 'vite';
export default defineConfig({ base: './', build: { rolldownOptions: { input: ['index.html', 'widget.html'] }, target: 'esnext', chunkSizeWarningLimit: 1500 } });
