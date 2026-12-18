/**
 * Build-time help for a fast start and an offline cache:
 *
 * 1. Preload the board's graphics. PixiJS loads its WebGL renderer (and the files it needs) only
 *    when the board starts, so they used to queue behind the rest of the page. On the pages with a
 *    board, those files are now listed as <link rel="modulepreload">, so the browser fetches them
 *    alongside the app.
 * 2. Write /sw.js, the offline cache (from build/sw-template.js), with this release's file list.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { OutputBundle, OutputChunk } from 'rollup';
import type { Plugin } from 'vite';

/** The PixiJS modules its Application loads lazily on a WebGL device (its first choice). */
const PIXI_STARTUP = /pixi\.js\/lib\/(rendering\/renderers\/gl\/WebGLRenderer|environment-browser\/browserAll|environment-webworker\/webworkerAll)\.mjs$/;

/** Pages that draw a board, by their HTML file in the build. */
const BOARD_PAGES = ['index.html', 'study/index.html'];

/** Files from public/ the game needs to open offline. */
const PUBLIC_STARTUP = ['/icon.svg', '/favicon-48.png', '/manifest.webmanifest', '/site.css'];

const chunks = (bundle: OutputBundle) => Object.values(bundle).filter((f): f is OutputChunk => f.type === 'chunk');

/** A chunk and every chunk it imports statically, by file name. */
function closure(bundle: OutputBundle, start: string[]): Set<string> {
  const seen = new Set<string>();
  const visit = (name: string) => {
    if (seen.has(name)) return;
    seen.add(name);
    const c = bundle[name];
    if (c?.type === 'chunk') c.imports.forEach(visit);
  };
  start.forEach(visit);
  return seen;
}

function pixiStartupFiles(bundle: OutputBundle): Set<string> {
  const roots = chunks(bundle)
    .filter((c) => c.moduleIds.some((id) => PIXI_STARTUP.test(id.replaceAll('\\', '/'))))
    .map((c) => c.fileName);
  return closure(bundle, roots);
}

/** An entry chunk by its name in vite.config.ts's `rollupOptions.input` (the game is `main`). */
function entryNamed(bundle: OutputBundle, name: string): OutputChunk | undefined {
  return chunks(bundle).find((c) => c.isEntry && c.name === name);
}

export function offlineAndPreload(): Plugin {
  return {
    name: 'voltchess-offline-and-preload',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        if (!ctx.bundle || !BOARD_PAGES.some((p) => ctx.path === `/${p}`)) return;
        const entry = ctx.chunk;
        const already = entry ? closure(ctx.bundle, [entry.fileName]) : new Set<string>();
        return [...pixiStartupFiles(ctx.bundle)]
          .filter((f) => !already.has(f))
          .sort()
          .map((f) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `/${f}` }, injectTo: 'head' as const }));
      },
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const game = entryNamed(bundle, 'main');
        if (!game) return;
        const startup = closure(bundle, [game.fileName]);
        for (const f of pixiStartupFiles(bundle)) startup.add(f);
        const css = [...startup].flatMap((f) => {
          const c = bundle[f];
          return c?.type === 'chunk' ? [...(c.viteMetadata?.importedCss ?? [])] : [];
        });
        const precache = [...new Set([...startup, ...css])].map((f) => `/${f}`).sort();
        const releaseFiles = Object.keys(bundle)
          .filter((f) => f.startsWith('assets/'))
          .map((f) => `/${f}`)
          .sort();
        const version = createHash('sha256').update(releaseFiles.join('\n')).digest('hex').slice(0, 12);
        const template = readFileSync(resolve(__dirname, 'sw-template.js'), 'utf8');
        const source = template
          .replace("const VERSION = '__VERSION__';", `const VERSION = ${JSON.stringify(version)};`)
          .replace('const PRECACHE = __PRECACHE__;', `const PRECACHE = ${JSON.stringify([...precache, ...PUBLIC_STARTUP])};`)
          .replace('const RELEASE_FILES = __RELEASE_FILES__;', `const RELEASE_FILES = ${JSON.stringify(releaseFiles)};`);
        if (source.includes('= __')) this.error('sw-template.js: a placeholder was not filled in');
        this.emitFile({ type: 'asset', fileName: 'sw.js', source });
      },
    },
  };
}
