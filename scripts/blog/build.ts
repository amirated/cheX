/**
 * Builds the blog from Markdown posts in content/blog/*.md:
 *
 *   blog/index.html              the list of posts           (a Vite page: analytics, offline cache)
 *   blog/<slug>/index.html       one page per post           (a Vite page)
 *   public/blog/feed.xml         RSS feed
 *   public/sitemap-blog.xml      the blog's sitemap (robots.txt points to it)
 *
 * All four are generated: they're gitignored and rebuilt by `npm run blog`, which `npm run dev`
 * and `npm run build` run first. Write posts in content/blog/, never in blog/.
 *
 * A post starts with front matter between `---` lines:
 *
 *   title: The fianchetto: …                  (the page's <h1> and <title>)
 *   description: One or two sentences…        (search results and link previews)
 *   published: 2026-12-19
 *   updated: 2026-12-20                       (optional; shown when it differs from published)
 *   author: …                                 (optional; "the VoltChess team" when left out)
 *   draft: true                               (optional; drafts are left out of the build)
 *
 * In the body, besides ordinary Markdown:
 *   - [Open in Study](study:opening:E60:…)   a Study line by its id; the build fails if the id
 *                                            doesn't exist, so a link can't silently break.
 *   - ```board … ```                          a board diagram (scripts/blog/diagram.ts).
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { Marked, type Tokens } from 'marked';
import { escapeAttr, escapeHtml, parseBoardSpec, renderBoard } from './diagram';

const ROOT = resolve(__dirname, '../..');
const SITE = 'https://voltchess.com';
const POSTS_DIR = join(ROOT, 'content/blog');
const OUT_PAGES = join(ROOT, 'blog');
const OUT_PUBLIC = join(ROOT, 'public');
const WORDS_PER_MINUTE = 220;
const DEFAULT_AUTHOR = 'the VoltChess team';

export interface Post {
  slug: string;
  title: string;
  description: string;
  published: string;
  updated: string;
  /** Shown as "By …" on the post. Posts are signed as the team unless the front matter says otherwise. */
  author: string;
  draft: boolean;
  html: string;
  minutes: number;
}

// ───────────────────────────── reading posts ─────────────────────────────

function frontMatter(source: string, file: string): { meta: Record<string, string>; body: string } {
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(source);
  if (!m) throw new Error(`${file}: missing front matter (--- title: … ---)`);
  const meta: Record<string, string> = {};
  for (const line of m[1].split('\n')) {
    if (!line.trim()) continue;
    const i = line.indexOf(':');
    if (i < 0) throw new Error(`${file}: front matter line without "key: value": ${line}`);
    meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { meta, body: source.slice(m[0].length) };
}

/** Every Study line id that exists, from the Study data files. */
function studyIds(): Map<string, string> {
  const ids = new Map<string, string>(); // id → Study tab
  for (const [file, tab] of [
    ['openings.json', 'opening'],
    ['middlegames.json', 'middlegame'],
    ['endgames.json', 'endgame'],
  ] as const) {
    try {
      const data = JSON.parse(readFileSync(join(OUT_PUBLIC, 'study-data', file), 'utf8')) as { lines: Array<{ id: string }> };
      for (const l of data.lines) ids.set(l.id, tab);
    } catch {
      /* a missing data file: links into it fail below with a clear message */
    }
  }
  return ids;
}

const isoDate = (v: string | undefined, file: string, key: string) => {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error(`${file}: "${key}" must be a date like 2026-12-19`);
  return v;
};

export function readPost(file: string, source: string, ids: Map<string, string>): Post {
  const slug = file.replace(/\.md$/, '');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) throw new Error(`${file}: file names become URLs, so use lower-case words and dashes`);
  const { meta, body } = frontMatter(source, file);
  for (const k of ['title', 'description']) if (!meta[k]) throw new Error(`${file}: front matter needs "${k}"`);
  const published = isoDate(meta.published, file, 'published');
  const updated = meta.updated ? isoDate(meta.updated, file, 'updated') : published;

  let diagrams = 0;
  const marked = new Marked({
    gfm: true,
    renderer: {
      code({ text, lang }: Tokens.Code) {
        if (lang === 'board') return renderBoard(parseBoardSpec(text, file), `${slug}-${++diagrams}`);
        return `<pre><code>${escapeHtml(text)}</code></pre>`;
      },
      link({ href, title, tokens }: Tokens.Link) {
        const text = this.parser.parseInline(tokens);
        let url = href;
        let cls = '';
        if (href.startsWith('study:')) {
          const id = href.slice('study:'.length);
          const tab = ids.get(id);
          if (!tab) throw new Error(`${file}: no Study line with id "${id}"`);
          url = `/study/?c=${tab}&line=${encodeURIComponent(id)}`;
          cls = ' class="study-link"';
        }
        const external = /^https?:\/\//.test(url) && !url.startsWith(SITE);
        return `<a href="${escapeAttr(url)}"${cls}${title ? ` title="${escapeAttr(title)}"` : ''}${external ? ' rel="noopener"' : ''}>${text}</a>`;
      },
      table(token: Tokens.Table) {
        // Wide tables scroll sideways on phones instead of squeezing.
        const head = `<tr>${token.header.map((c) => `<th>${this.parser.parseInline(c.tokens)}</th>`).join('')}</tr>`;
        const rows = token.rows.map((row) => `<tr>${row.map((c) => `<td>${this.parser.parseInline(c.tokens)}</td>`).join('')}</tr>`).join('');
        return `<div class="table-scroll"><table><thead>${head}</thead><tbody>${rows}</tbody></table></div>`;
      },
    },
  });
  const html = marked.parse(body, { async: false }) as string;
  const words = body.replace(/```[\s\S]*?```/g, '').split(/\s+/).filter(Boolean).length;
  return {
    slug,
    title: meta.title,
    description: meta.description,
    published,
    updated,
    author: meta.author || DEFAULT_AUTHOR,
    draft: meta.draft === 'true',
    html,
    minutes: Math.max(1, Math.round(words / WORDS_PER_MINUTE)),
  };
}

// ───────────────────────────── page templates ─────────────────────────────

const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function head(opts: { title: string; description: string; url: string; type: 'website' | 'article'; extra?: string }): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#0b0b10" />
    <title>${escapeHtml(opts.title)}</title>
    <meta name="description" content="${escapeAttr(opts.description)}" />
    <link rel="canonical" href="${opts.url}" />
    <meta property="og:type" content="${opts.type}" />
    <meta property="og:site_name" content="VoltChess" />
    <meta property="og:title" content="${escapeAttr(opts.title)}" />
    <meta property="og:description" content="${escapeAttr(opts.description)}" />
    <meta property="og:url" content="${opts.url}" />
    <meta property="og:image" content="${SITE}/og-image.png" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="alternate" type="application/rss+xml" title="VoltChess blog" href="/blog/feed.xml" />
    <link rel="icon" href="/favicon-48.png" sizes="48x48" type="image/png" />
    <link rel="icon" href="/icon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="stylesheet" href="/site.css" />${opts.extra ?? ''}
  </head>`;
}

const header = `
      <header class="top">
        <a class="brand" href="/"><img src="/icon.svg" alt="" width="30" height="30" />VoltChess</a>
        <nav aria-label="Site">
          <a href="/blog/" class="hide-sm">Blog</a>
          <a href="/study/" class="hide-sm">Study</a>
          <a href="/rules/" class="hide-sm">Rules</a>
          <a class="btn" href="/">Play</a>
        </nav>
      </header>`;

const footer = `
      <footer class="foot">
        <span>&copy; ${new Date().getUTCFullYear()} <a href="/">VoltChess</a>: a free online chess variant with plug-in power-ups.</span>
        <span><a href="/blog/">Blog</a> · <a href="/chess-variants/">Chess variants</a> · <a href="/rules/">Rules</a> · <a href="/study/">Study</a> · <a href="/privacy/">Privacy</a></span>
      </footer>
    </div>
    <script type="module" src="/src/pageAnalytics.ts"></script>
  </body>
</html>
`;

const dates = (p: Post) =>
  `<time datetime="${p.published}">${longDate(p.published)}</time>` +
  (p.updated !== p.published ? ` · Updated <time datetime="${p.updated}">${longDate(p.updated)}</time>` : '');

export function postPage(p: Post): string {
  const url = `${SITE}/blog/${p.slug}/`;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: p.title,
    description: p.description,
    datePublished: p.published,
    dateModified: p.updated,
    url,
    mainEntityOfPage: url,
    image: `${SITE}/og-image.png`,
    author: { '@type': 'Organization', name: 'VoltChess', url: `${SITE}/` },
    publisher: { '@type': 'Organization', name: 'VoltChess', logo: { '@type': 'ImageObject', url: `${SITE}/icon-512.png` } },
  };
  return `${head({
    title: `${p.title} · VoltChess`,
    description: p.description,
    url,
    type: 'article',
    extra: `
    <meta property="article:published_time" content="${p.published}" />
    <meta property="article:modified_time" content="${p.updated}" />
    <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
  })}
  <body>
    <div class="wrap">${header}
      <main>
        <article class="post">
          <p class="crumbs"><a href="/blog/">Blog</a></p>
          <h1>${escapeHtml(p.title)}</h1>
          <p class="meta">By ${escapeHtml(p.author)} · ${dates(p)} · ${p.minutes} min read</p>
${p.html}
          <div class="callout post-cta">
            <p><strong>Play it out.</strong> Every line above opens on a board in Study, where you can step through it move by move. Then try the ideas in a game, with or without power-ups.</p>
            <a class="btn" href="/">Play VoltChess</a>
          </div>
        </article>
      </main>${footer}`;
}

export function indexPage(posts: Post[]): string {
  const url = `${SITE}/blog/`;
  const items = posts
    .map(
      (p) => `
          <li class="post-item">
            <h2><a href="/blog/${p.slug}/">${escapeHtml(p.title)}</a></h2>
            <p class="meta">${dates(p)} · ${p.minutes} min read</p>
            <p>${escapeHtml(p.description)}</p>
          </li>`,
    )
    .join('');
  return `${head({
    title: 'Chess strategy blog · VoltChess',
    description: 'Short, practical chess strategy guides, each with lines you can step through on a board in VoltChess Study.',
    url,
    type: 'website',
  })}
  <body>
    <div class="wrap">${header}
      <main>
        <p class="kicker">Blog</p>
        <h1>Chess strategy, one idea at a time</h1>
        <p class="lead">Short guides to the ideas strong players use, each with lines you can step through on a board in Study.</p>
        <ol class="post-list">${items}
        </ol>
      </main>${footer}`;
}

export function feed(posts: Post[]): string {
  const items = posts
    .map(
      (p) => `
    <item>
      <title>${escapeHtml(p.title)}</title>
      <link>${SITE}/blog/${p.slug}/</link>
      <guid isPermaLink="true">${SITE}/blog/${p.slug}/</guid>
      <pubDate>${new Date(`${p.published}T08:00:00Z`).toUTCString()}</pubDate>
      <description>${escapeHtml(p.description)}</description>
    </item>`,
    )
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>VoltChess blog</title>
    <link>${SITE}/blog/</link>
    <atom:link href="${SITE}/blog/feed.xml" rel="self" type="application/rss+xml" />
    <description>Chess strategy, one idea at a time.</description>
    <language>en</language>${items}
  </channel>
</rss>
`;
}

export function sitemap(posts: Post[]): string {
  const newest = posts.reduce((d, p) => (p.updated > d ? p.updated : d), '2000-01-01');
  const urls = [{ loc: `${SITE}/blog/`, lastmod: newest }, ...posts.map((p) => ({ loc: `${SITE}/blog/${p.slug}/`, lastmod: p.updated }))];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls
    .map((u) => `
  <url>
    <loc>${u.loc}</loc>
    <lastmod>${u.lastmod}</lastmod>
  </url>`)
    .join('')}
</urlset>
`;
}

// ───────────────────────────── build ─────────────────────────────

function write(path: string, content: string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

export function buildBlog(): Post[] {
  const ids = studyIds();
  const posts = readdirSync(POSTS_DIR)
    .filter((f) => f.endsWith('.md'))
    .map((f) => readPost(f, readFileSync(join(POSTS_DIR, f), 'utf8'), ids))
    .filter((p) => !p.draft)
    .sort((a, b) => (a.published < b.published ? 1 : a.published > b.published ? -1 : a.slug.localeCompare(b.slug)));
  rmSync(OUT_PAGES, { recursive: true, force: true });
  write(join(OUT_PAGES, 'index.html'), indexPage(posts));
  for (const p of posts) write(join(OUT_PAGES, p.slug, 'index.html'), postPage(p));
  write(join(OUT_PUBLIC, 'blog/feed.xml'), feed(posts));
  write(join(OUT_PUBLIC, 'sitemap-blog.xml'), sitemap(posts));
  return posts;
}

/** The generated pages, for vite.config.ts's build inputs. */
export function blogPages(): Record<string, string> {
  const pages: Record<string, string> = {};
  try {
    pages.blog = join(OUT_PAGES, 'index.html');
    for (const d of readdirSync(OUT_PAGES, { withFileTypes: true })) if (d.isDirectory()) pages[`blog-${d.name}`] = join(OUT_PAGES, d.name, 'index.html');
  } catch {
    return {}; // not generated yet (npm run blog)
  }
  return pages;
}

// Run directly (`npm run blog`, through vite-node), not imported by vite.config.ts.
if (process.argv.slice(1).some((a) => resolve(a) === resolve(__filename))) {
  const posts = buildBlog();
  console.log(`blog: ${posts.length} post${posts.length === 1 ? '' : 's'} → blog/, public/blog/feed.xml, public/sitemap-blog.xml`);
}
