import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const fromRoot = (path) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: fromRoot('./frontend'),
  envDir: fromRoot('./'),
  base: './',
  build: {
    outDir: fromRoot('./dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        home: fromRoot('./frontend/index.html'),
        discussion: fromRoot('./frontend/discussion.html'),
      },
    },
  },
});
