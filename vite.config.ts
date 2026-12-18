import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { offlineAndPreload } from './build/offline';

/**
 * In production, Cloudflare serves rules/index.html at both /rules/ and /rules. The Vite dev and
 * preview servers only do that for the trailing-slash form, and fall back to the game's
 * index.html otherwise. This sends a folder URL to that folder's index.html (a page in the
 * build, such as /rules/, or one in public/), so every page opens the same locally as it does
 * live.
 */
function publicFolderPages(): Plugin {
  const rewrite: Connect.NextHandleFunction = (req, _res, next) => {
    const [path, query] = (req.url ?? '').split('?');
    const folder = path.replace(/\/+$/, '');
    const page = (base: string) => existsSync(resolve(base, `.${folder}`, 'index.html'));
    if (folder && !folder.includes('.') && !folder.startsWith('/@') && !folder.startsWith('/src/') && (page(resolve(__dirname, 'public')) || page(__dirname))) {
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
  plugins: [publicFolderPages(), react(), offlineAndPreload()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    // The game (/), the study viewer (/study/) and the content pages (/rules/, /chess-variants/,
    // /privacy/).
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        study: resolve(__dirname, 'study/index.html'),
        rules: resolve(__dirname, 'rules/index.html'),
        chessVariants: resolve(__dirname, 'chess-variants/index.html'),
        privacy: resolve(__dirname, 'privacy/index.html'),
      },
    },
  },
});
