import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * In production, Cloudflare serves public/rules/index.html at /rules/. The Vite dev and preview
 * servers don't: they fall back to the game's index.html for any folder URL. This sends a
 * request for a folder in public/ to that folder's index.html, so /rules/ behaves the same
 * locally as it does live.
 */
function publicFolderPages(): Plugin {
  const rewrite: Connect.NextHandleFunction = (req, _res, next) => {
    const [path, query] = (req.url ?? '').split('?');
    const folder = path.replace(/\/+$/, '');
    if (folder && !folder.includes('.') && existsSync(resolve(__dirname, 'public', `.${folder}`, 'index.html'))) {
      req.url = `${folder}/index.html${query ? `?${query}` : ''}`;
    }
    next();
  };
  return {
    name: 'public-folder-pages',
    configureServer: (server) => void server.middlewares.use(rewrite),
    configurePreviewServer: (server) => void server.middlewares.use(rewrite),
  };
}

export default defineConfig({
  plugins: [publicFolderPages(), react()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    // Two pages: the game (/) and the study viewer (/study/).
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        study: resolve(__dirname, 'study/index.html'),
      },
    },
  },
});
