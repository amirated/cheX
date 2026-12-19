/**
 * Board diagrams for blog posts, drawn as inline SVG at build time with the game's own piece
 * shapes (src/render/pieces/shapes.ts) and the Night City theme's colours, so a diagram looks
 * like the board in the game.
 *
 * In a post, a fenced code block with the language `board`:
 *
 *     ```board
 *     moves: Nf3 Nf6 g3 g6 Bg2 Bg7        (from the start; or `fen: <FEN>`)
 *     highlight: f3 e4 d5 c6 b7 a8        (squares tinted cyan)
 *     mark: f2 g3 h2                      (squares tinted yellow)
 *     arrow: g2-a8                        (one or more, space-separated)
 *     flip: true                          (Black at the bottom)
 *     caption: The bishop on g2 looks down the long diagonal.
 *     ```
 */
import { Chess } from 'chess.js';
import { PIECE_SHAPES, type Shape } from '../../src/render/pieces/shapes';

const SQ = 60; // px per square in the SVG's own units; it scales to the page width
const LABEL = 14; // room for rank and file labels
const COLORS = {
  light: '#20222c',
  dark: '#14151b',
  label: '#6a6a80',
  highlight: '#00e5ff',
  mark: '#fcee0a',
  arrow: '#00e5ff',
  white: { fill: '#fcee0a', stroke: '#0b0b10', accent: '#0b0b10' },
  black: { fill: '#1c1d26', stroke: '#00e5ff', accent: '#00e5ff', rim: '#000000' },
};
const KIND: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const FILES = 'abcdefgh';

export interface BoardSpec {
  fen: string;
  highlight: string[];
  mark: string[];
  arrows: Array<[string, string]>;
  flip: boolean;
  caption: string;
}

/** Read a ```board block. Throws with a clear message on a bad move or square. */
export function parseBoardSpec(text: string, where: string): BoardSpec {
  const fields: Record<string, string> = {};
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const i = line.indexOf(':');
    if (i < 0) throw new Error(`${where}: board line without "key: value": ${line}`);
    fields[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  const chess = new Chess(fields.fen || undefined);
  for (const san of (fields.moves ?? '').split(/\s+/).filter(Boolean)) {
    const clean = san.replace(/^\d+\.(\.\.)?/, '');
    if (!clean) continue;
    try {
      chess.move(clean);
    } catch {
      throw new Error(`${where}: illegal move "${san}" in board diagram`);
    }
  }
  const squares = (v?: string) => {
    const list = (v ?? '').split(/[\s,]+/).filter(Boolean);
    for (const s of list) if (!/^[a-h][1-8]$/.test(s)) throw new Error(`${where}: not a square: ${s}`);
    return list;
  };
  const arrows = (fields.arrow ?? fields.arrows ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((a) => {
      const [from, to] = a.split('-');
      squares(`${from} ${to}`);
      return [from, to] as [string, string];
    });
  return {
    fen: chess.fen(),
    highlight: squares(fields.highlight),
    mark: squares(fields.mark),
    arrows,
    flip: fields.flip === 'true',
    caption: fields.caption ?? '',
  };
}

const r = (n: number) => Math.round(n * 100) / 100;

function shapeSvg(s: Shape, attrs: string): string {
  switch (s.t) {
    case 'poly':
      return `<polygon points="${s.pts.join(' ')}" ${attrs}/>`;
    case 'line':
      return `<polyline points="${s.pts.join(' ')}" fill="none" ${attrs}/>`;
    case 'circle':
      return `<circle cx="${s.x}" cy="${s.y}" r="${s.r}" ${attrs}/>`;
    case 'ellipse':
      return `<ellipse cx="${s.x}" cy="${s.y}" rx="${s.rx}" ry="${s.ry}" ${attrs}/>`;
    case 'rect':
      return `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="${s.r ?? 0}" ${attrs}/>`;
    case 'path':
      return `<path d="${s.d.map((c) => c.join(' ')).join(' ')}" ${attrs}/>`;
  }
}

/** One piece in the 100-unit design box, styled like the game's "filled" pieces. */
function pieceSvg(kind: string, color: 'white' | 'black'): string {
  const look = COLORS[color];
  const shapes = PIECE_SHAPES[kind];
  const line = 4;
  const out: string[] = [];
  const bodies = shapes.filter((s) => (s.role ?? 'body') === 'body');
  if (color === 'black') for (const s of bodies) out.push(shapeSvg(s, `fill="none" stroke="${COLORS.black.rim}" stroke-width="${line * 2.4}" stroke-linejoin="round"`));
  for (const s of shapes) {
    const role = s.role ?? 'body';
    if (role === 'body') out.push(shapeSvg(s, `fill="${look.fill}" stroke="${look.stroke}" stroke-width="${line}" stroke-linejoin="round"`));
    else if (role === 'accent') out.push(shapeSvg(s, `fill="${look.accent}"`));
    else out.push(shapeSvg(s, `fill="none" stroke="${look.accent}" stroke-width="${line * 0.75}" stroke-linecap="round" stroke-linejoin="round"`));
  }
  return out.join('');
}

/** The diagram as an accessible <figure> with an inline SVG. */
export function renderBoard(spec: BoardSpec, label: string): string {
  const board = new Chess(spec.fen).board(); // rank 8 first
  const size = SQ * 8;
  const at = (sq: string) => {
    const f = FILES.indexOf(sq[0]);
    const rank = Number(sq[1]);
    const col = spec.flip ? 7 - f : f;
    const row = spec.flip ? rank - 1 : 8 - rank;
    return { x: LABEL + col * SQ, y: row * SQ };
  };
  const parts: string[] = [];
  for (let rank = 8; rank >= 1; rank--) {
    for (let f = 0; f < 8; f++) {
      const sq = `${FILES[f]}${rank}`;
      const { x, y } = at(sq);
      const light = (f + rank) % 2 === 1;
      parts.push(`<rect x="${x}" y="${y}" width="${SQ}" height="${SQ}" fill="${light ? COLORS.light : COLORS.dark}"/>`);
      if (spec.highlight.includes(sq)) parts.push(`<rect x="${x}" y="${y}" width="${SQ}" height="${SQ}" fill="${COLORS.highlight}" fill-opacity=".22"/>`);
      if (spec.mark.includes(sq)) parts.push(`<rect x="${x + 2}" y="${y + 2}" width="${SQ - 4}" height="${SQ - 4}" fill="none" stroke="${COLORS.mark}" stroke-width="3"/>`);
    }
  }
  // Labels: files along the bottom, ranks down the left.
  for (let i = 0; i < 8; i++) {
    const file = spec.flip ? FILES[7 - i] : FILES[i];
    const rank = spec.flip ? i + 1 : 8 - i;
    parts.push(`<text x="${LABEL + i * SQ + SQ / 2}" y="${size + 12}" fill="${COLORS.label}" font-size="11" text-anchor="middle" font-family="ui-monospace, monospace">${file}</text>`);
    parts.push(`<text x="${LABEL / 2}" y="${i * SQ + SQ / 2 + 4}" fill="${COLORS.label}" font-size="11" text-anchor="middle" font-family="ui-monospace, monospace">${rank}</text>`);
  }
  // Pieces.
  const defs = new Map<string, string>();
  for (const row of board) {
    for (const cell of row) {
      if (!cell) continue;
      const id = `${cell.color}${cell.type}`;
      if (!defs.has(id)) defs.set(id, `<g id="__ID__-${id}">${pieceSvg(KIND[cell.type], cell.color === 'w' ? 'white' : 'black')}</g>`);
      const { x, y } = at(cell.square);
      const k = (SQ * 0.86) / 100;
      parts.push(`<use href="#__ID__-${id}" transform="translate(${r(x + SQ * 0.07)} ${r(y + SQ * 0.04)}) scale(${r(k)})"/>`);
    }
  }
  // Arrows, on top.
  for (const [from, to] of spec.arrows) {
    const a = at(from);
    const b = at(to);
    const [x1, y1, x2, y2] = [a.x + SQ / 2, a.y + SQ / 2, b.x + SQ / 2, b.y + SQ / 2];
    const len = Math.hypot(x2 - x1, y2 - y1);
    const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
    // Start at the edge of the moving piece and stop short of the target's centre, so both stay visible.
    const [sx, sy] = [x1 + ux * SQ * 0.32, y1 + uy * SQ * 0.32];
    const [tx, ty] = [x2 - ux * SQ * 0.18, y2 - uy * SQ * 0.18];
    const [ex, ey] = [tx - ux * 13, ty - uy * 13];
    const [px, py] = [-uy, ux];
    parts.push(
      `<g opacity=".7"><line x1="${r(sx)}" y1="${r(sy)}" x2="${r(ex)}" y2="${r(ey)}" stroke="${COLORS.arrow}" stroke-width="5" stroke-linecap="round"/>` +
        `<polygon points="${r(tx)},${r(ty)} ${r(ex + px * 10)},${r(ey + py * 10)} ${r(ex - px * 10)},${r(ey - py * 10)}" fill="${COLORS.arrow}"/></g>`,
    );
  }
  const id = label.replace(/[^a-z0-9]+/gi, '-');
  const svg =
    `<svg viewBox="0 0 ${LABEL + size} ${size + 18}" role="img" aria-label="${escapeAttr(spec.caption || 'Chess board diagram')}" xmlns="http://www.w3.org/2000/svg">` +
    `<defs>${[...defs.values()].join('').replaceAll('__ID__', id)}</defs>` +
    parts.join('').replaceAll('__ID__', id) +
    `</svg>`;
  return `<figure class="board-diagram">${svg}${spec.caption ? `<figcaption>${escapeHtml(spec.caption)}</figcaption>` : ''}</figure>`;
}

export const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const escapeAttr = (s: string) => escapeHtml(s).replace(/"/g, '&quot;');
