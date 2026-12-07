/**
 * The one format every study line uses, whatever it was imported from: named openings
 * (lichess-org/chess-openings), middlegame and endgame puzzles (Lichess puzzle database),
 * and lines played out from the endgame tablebase (tablebase.lichess.ovh).
 *
 * Standard chess only: these come from classical theory, so they never carry cartridges.
 *
 * Files: `public/study-data/{openings,middlegames,endgames}.json`, each a `StudyCollection`,
 * written by `scripts/study/*` and loaded by the /study page.
 */

export const STUDY_SCHEMA_VERSION = 1;

export type StudyCategory = 'opening' | 'middlegame' | 'endgame';

export type StudyColor = 'white' | 'black';

/**
 * What a move is doing in the line, so the walkthrough can explain it:
 * - `theory`: a book move in a named opening
 * - `setup`: the opponent's move that creates a puzzle position
 * - `solution`: a move the player is meant to find
 * - `reply`: the opponent's forced or best answer inside a puzzle
 * - `tablebase`: a perfect-play move from the endgame tablebase
 */
export type MoveRole = 'theory' | 'setup' | 'solution' | 'reply' | 'tablebase';

export interface StudyMove {
  /** 1-based position in the line. */
  ply: number;
  /** Long algebraic, e.g. `e2e4`, `e7e8q`. */
  uci: string;
  /** Standard algebraic, e.g. `e4`, `Nxf7+`, `exd8=Q#`. */
  san: string;
  /** Position after this move. */
  fen: string;
  role: MoveRole;
}

export interface StudySource {
  id: 'lichess-openings' | 'lichess-puzzles' | 'lichess-tablebase';
  /** The record's id at the source: ECO + name for openings, the puzzle id for puzzles. */
  ref: string;
  url: string;
  license: string;
}

export interface StudyLine {
  /** Stable and unique across all collections, e.g. `opening:B90:sicilian-defense-najdorf-variation`, `puzzle:00008`. */
  id: string;
  category: StudyCategory;
  /** Display name, e.g. "Sicilian Defense: Najdorf Variation", "Rook endgame". */
  name: string;
  /** Openings: the family before the colon ("Sicilian Defense"). */
  family?: string;
  /** Openings: the part after the colon ("Najdorf Variation"). */
  variation?: string;
  /** Openings: Encyclopaedia of Chess Openings code (A00–E99). */
  eco?: string;
  /** Lichess puzzle themes (camelCase as published, e.g. `rookEndgame`); empty for openings. */
  themes: string[];
  /** Puzzles: Lichess puzzle rating. */
  rating?: number;
  /** Position before the first move. */
  startFen: string;
  /** Which side to show at the bottom: the side the line is studied from. */
  orientation: StudyColor;
  moves: StudyMove[];
  source: StudySource;
}

export interface StudyCollection {
  version: typeof STUDY_SCHEMA_VERSION;
  category: StudyCategory;
  generatedAt: string;
  /** What was imported and how, for reproducing the file. */
  provenance: string;
  count: number;
  lines: StudyLine[];
}

export const STANDARD_START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const STUDY_FILES: Record<StudyCategory, string> = {
  opening: '/study-data/openings.json',
  middlegame: '/study-data/middlegames.json',
  endgame: '/study-data/endgames.json',
};
