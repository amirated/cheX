import { describe, expect, it } from 'vitest';
import { feed, postPage, readPost, sitemap } from '../scripts/blog/build';

const ids = new Map([['opening:E60:king-s-indian-defense-fianchetto-variation', 'opening']]);
const post = (body: string, front = 'title: Test post\ndescription: A test.\npublished: 2026-12-19') => `---\n${front}\n---\n${body}`;

describe('blog posts', () => {
  it('reads front matter, dates and reading time', () => {
    const p = readPost('test-post.md', post('Some words here.'), ids);
    expect(p).toMatchObject({ slug: 'test-post', title: 'Test post', published: '2026-12-19', updated: '2026-12-19', draft: false, minutes: 1 });
  });

  it('turns study: links into Study URLs', () => {
    const p = readPost('a.md', post('[KID](study:opening:E60:king-s-indian-defense-fianchetto-variation)'), ids);
    expect(p.html).toContain('href="/study/?c=opening&amp;line=opening%3AE60%3Aking-s-indian-defense-fianchetto-variation"');
    expect(p.html).toContain('class="study-link"');
  });

  it('fails the build on a Study link that does not exist', () => {
    expect(() => readPost('a.md', post('[x](study:opening:Z99:nope)'), ids)).toThrow(/no Study line/);
  });

  it('draws a board diagram, and fails on an illegal move', () => {
    const ok = readPost('a.md', post('```board\nmoves: g3 d5 Bg2\nhighlight: f3\ncaption: Hi\n```'), ids);
    expect(ok.html).toContain('<figure class="board-diagram"><svg');
    expect(() => readPost('a.md', post('```board\nmoves: g3 d5 Bh3 Qxh3 Ke8\n```'), ids)).toThrow(/illegal move/);
  });

  it('needs a title, a description and real dates', () => {
    expect(() => readPost('a.md', post('x', 'description: d\npublished: 2026-12-19'), ids)).toThrow(/title/);
    expect(() => readPost('a.md', post('x', 'title: t\ndescription: d\npublished: Dec 19'), ids)).toThrow(/date/);
    expect(() => readPost('Bad Name.md', post('x'), ids)).toThrow(/lower-case/);
  });

  it('signs posts as the VoltChess team unless the front matter names an author', () => {
    expect(postPage(readPost('a.md', post('x'), ids))).toContain('By the VoltChess team ·');
    expect(postPage(readPost('a.md', post('x', 'title: T\ndescription: D\npublished: 2026-12-19\nauthor: Sam'), ids))).toContain('By Sam ·');
  });

  it('shows the updated date only when it differs, and lists posts in the feed and sitemap', () => {
    const p = readPost('a.md', post('x', 'title: T\ndescription: D\npublished: 2026-12-19\nupdated: 2026-12-24'), ids);
    expect(postPage(p)).toContain('Updated <time datetime="2026-12-24">');
    expect(postPage(p)).toContain('"dateModified":"2026-12-24"');
    expect(feed([p])).toContain('<link>https://voltchess.com/blog/a/</link>');
    expect(sitemap([p])).toContain('<lastmod>2026-12-24</lastmod>');
  });
});
