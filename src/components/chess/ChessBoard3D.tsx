import { useEffect, useRef } from 'react';
import { Board3D } from './board3d';
import { usePicking, type BoardProps } from './picking';
import PromoDialog from './PromoDialog';

// The 3D chess board (see board3d.ts): tap a piece, then tap where it goes.
// onFail is called if the browser can't draw 3D, so the page can show the flat board.

export default function ChessBoard3D(props: BoardProps & { onFail: () => void }) {
  const { state, flipped, lastMove, onFail } = props;
  const { sel, targets, checkKing, tap, promo, choose, cancelPromo } = usePicking(props);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boardRef = useRef<Board3D | null>(null);
  const tapRef = useRef(tap);
  useEffect(() => { tapRef.current = tap; });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let board: Board3D;
    try {
      board = new Board3D(canvas, (r, c) => tapRef.current(r, c));
    } catch {
      onFail();
      return;
    }
    boardRef.current = board;
    const lost = (e: Event) => { e.preventDefault(); };
    canvas.addEventListener('webglcontextlost', lost);
    return () => { canvas.removeEventListener('webglcontextlost', lost); board.dispose(); boardRef.current = null; };
  }, [onFail]);

  useEffect(() => {
    boardRef.current?.set({
      b: state.b, flipped, sel, last: lastMove, check: checkKing,
      targets: targets.map((t) => ({ r: t.to[0], c: t.to[1], take: !!state.b[t.to[0]][t.to[1]] || !!t.ep })),
    });
  });

  return (
    <div style={{ position: 'relative', width: '100%', aspectRatio: '1.15 / 1' }}>
      <canvas ref={canvasRef} role="img" aria-label="3D chess board. Tap a piece, then tap where it goes. Turn 3D off for a board that works with a screen reader."
        style={{ width: '100%', height: '100%', display: 'block', touchAction: 'manipulation', cursor: 'pointer' }} />
      {promo && <PromoDialog side={state.turn} choose={choose} cancel={cancelPromo} />}
    </div>
  );
}
