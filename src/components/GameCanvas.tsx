import { Application, extend, useApplication } from '@pixi/react';
import { Container, Graphics, Text, type Application as PixiApp } from 'pixi.js';
import { useCallback, useEffect, useState } from 'react';
import type { HighlightModel } from '../render/board';
import type { PieceStyle, Theme } from '../render/theme';
import type { BoardState, Coord } from '../types/game';
import type { PipInfo } from './PieceView';
import { startDensity, upgradeDensity } from '../render/density';
import { afterStartup, BOARD_DRAWN_EVENT } from '../startup';
import { BoardView } from './BoardView';

// Register only the Pixi classes we use as JSX (<pixiContainer/>, <pixiGraphics/>, <pixiText/>).
extend({ Container, Graphics, Text });

/** Keeps the renderer's backing store in sync with the CSS size and the board's density. */
function RendererSize({ size, density }: { size: number; density: number }) {
  const { app, isInitialised } = useApplication();
  useEffect(() => {
    if (isInitialised) app.renderer.resize(size, size, density);
  }, [app, isInitialised, size, density]);
  return null;
}

interface Props {
  board: BoardState;
  size: number;
  highlights: HighlightModel;
  onSquare: (c: Coord) => void;
  flipped?: boolean;
  theme: Theme;
  pieceStyle: PieceStyle;
  /** Mod charges per piece id (drawn as chips on the piece). */
  pips?: Record<string, PipInfo>;
}



export function GameCanvas({ board, size, highlights, onSquare, flipped, theme, pieceStyle, pips }: Props) {
  // @pixi/react's first render awaits WebGL init, then commits the children it started
  // with — overwriting any newer props rendered meanwhile (e.g. the room state that
  // arrived while the canvas was initialising). Re-render once init completes so the
  // scene always reflects current props.
  const [, setInitialised] = useState(false);
  // Start at a modest density, then sharpen once the board is up (render/density.ts).
  const [density, setDensity] = useState(startDensity);
  useEffect(() => {
    const target = upgradeDensity();
    if (target === null) return;
    let cancelled = false;
    void afterStartup({ board: true, maxWaitMs: 4000 }).then(() => {
      const go = () => !cancelled && setDensity(target);
      if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 2000 });
      else setTimeout(go, 500);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const onInit = useCallback((app: PixiApp) => {
    setInitialised(true);
    // The re-render above draws the first frame; announce it once that frame is on screen.
    requestAnimationFrame(() => requestAnimationFrame(() => window.dispatchEvent(new CustomEvent(BOARD_DRAWN_EVENT, { detail: app.renderer?.name }))));
  }, []);

  return (
    <Application
      onInit={onInit}
      width={size}
      height={size}
      resolution={startDensity()}
      autoDensity
      antialias
      backgroundAlpha={0}
      powerPreference="high-performance"
      className="board-canvas"
    >
      <RendererSize size={size} density={density} />
      <BoardView
        board={board}
        size={size}
        highlights={highlights}
        onSquare={onSquare}
        flipped={flipped}
        theme={theme}
        pieceStyle={pieceStyle}
        pips={pips}
      />
    </Application>
  );
}
