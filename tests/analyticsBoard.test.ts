import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BOARD_TIMEOUT_MS, watchBoard } from '../src/analytics/board';
import { BOARD_DRAWN_EVENT } from '../src/startup';

let doc: EventTarget & { hidden: boolean };
let stop: () => void;
const onDrawn = vi.fn();
const onFailed = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  doc = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', doc);
});
afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const start = () => (stop = watchBoard({ onDrawn, onFailed }));
const draw = () => window.dispatchEvent(new CustomEvent(BOARD_DRAWN_EVENT, { detail: 'webgl' }));

describe('board watch', () => {
  it('reports a drawn board, and no failure after it', () => {
    start();
    vi.advanceTimersByTime(300);
    draw();
    vi.advanceTimersByTime(BOARD_TIMEOUT_MS * 2);
    expect(onDrawn).toHaveBeenCalledExactlyOnceWith({ ms: 300, renderer: 'webgl', late: false });
    expect(onFailed).not.toHaveBeenCalled();
  });

  it('reports a missing board once, with the error, then a late one', () => {
    start();
    window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason: new Error('no renderer') }));
    vi.advanceTimersByTime(BOARD_TIMEOUT_MS * 3);
    expect(onFailed).toHaveBeenCalledExactlyOnceWith({ waited_ms: BOARD_TIMEOUT_MS, error: 'no renderer' });
    draw();
    expect(onDrawn).toHaveBeenCalledWith(expect.objectContaining({ late: true }));
  });

  it('does not count time in a hidden tab', () => {
    doc.hidden = true;
    start();
    vi.advanceTimersByTime(BOARD_TIMEOUT_MS * 5);
    expect(onFailed).not.toHaveBeenCalled();
    doc.hidden = false;
    doc.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(BOARD_TIMEOUT_MS);
    expect(onFailed).toHaveBeenCalledOnce();
  });
});
