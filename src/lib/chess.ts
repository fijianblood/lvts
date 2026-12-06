// LvTS Chess: the rules of chess, shared by the Chess page (src/pages/ChessPage.tsx)
// and the online game server (workers/chess), which checks every move with this
// same file so nobody can cheat by sending a made-up move.
//
// Based on the LvTS Chess board LvTS wrote (one screen, two players), with what
// online play needs added: move notation (e4, Nf3, O-O), the draws (stalemate,
// not enough pieces, the same position three times, 50 moves with no capture or
// pawn move) and FEN positions for testing. Tested in tests/site/chess.test.ts,
// including the standard move counts ("perft") that catch rule mistakes.
//
// The board is b[r][c]: r = row 0..7 (row 0 is the top, rank 8), c = column 0..7
// (column 0 is file a). A piece is like "wP" or "bK", or null for an empty square.

export type Side = 'w' | 'b';
export type PieceType = 'P' | 'N' | 'B' | 'R' | 'Q' | 'K';
export type Piece = `${Side}${PieceType}`;
export type Board = (Piece | null)[][];
export type Square = [number, number];
export type Promo = 'Q' | 'R' | 'B' | 'N';

export interface Castling { wK: boolean; wQ: boolean; bK: boolean; bQ: boolean }

export interface ChessState {
  b: Board;
  turn: Side;
  castle: Castling;
  /** The en-passant target square, or null. */
  ep: Square | null;
  /** Half-moves since the last capture or pawn move (for the 50-move rule). */
  halfmove: number;
  /** The move number, starting at 1 and going up after Black moves. */
  fullmove: number;
}

export interface Move {
  from: Square;
  to: Square;
  /** A pawn's two-square first step. */
  dbl?: boolean;
  /** An en-passant capture. */
  ep?: boolean;
  /** Castling, king's side or queen's side. */
  castle?: 'K' | 'Q';
  /** A pawn reaching the last row (it must promote). */
  promo?: boolean;
}

export const GLYPH: Record<PieceType, string> = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙' };
export const PROMOS: Promo[] = ['Q', 'R', 'B', 'N'];

export const onBoard = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;
export const colorOf = (p: Piece | null): Side | null => (p ? (p[0] as Side) : null);
export const typeOf = (p: Piece | null): PieceType | null => (p ? (p[1] as PieceType) : null);
export const other = (s: Side): Side => (s === 'w' ? 'b' : 'w');
const cloneBoard = (b: Board): Board => b.map((row) => row.slice());

/** A square's name, e.g. [7, 4] is "e1". */
export const squareName = ([r, c]: Square) => `${'abcdefgh'[c]}${8 - r}`;
/** A square from its name, e.g. "e1" is [7, 4]; null if it isn't one. */
export function parseSquare(s: string): Square | null {
  if (!/^[a-h][1-8]$/.test(s)) return null;
  return [8 - Number(s[1]), s.charCodeAt(0) - 97];
}

export function startBoard(): Board {
  const back: PieceType[] = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
  const b: Board = Array.from({ length: 8 }, () => Array<Piece | null>(8).fill(null));
  for (let c = 0; c < 8; c++) {
    b[0][c] = `b${back[c]}`;
    b[1][c] = 'bP';
    b[6][c] = 'wP';
    b[7][c] = `w${back[c]}`;
  }
  return b;
}

export function newGame(): ChessState {
  return { b: startBoard(), turn: 'w', castle: { wK: true, wQ: true, bK: true, bQ: true }, ep: null, halfmove: 0, fullmove: 1 };
}

/* ---------- is a square attacked by a side? (for check, and castling through check) ---------- */

export function attacked(b: Board, r: number, c: number, by: Side): boolean {
  const dir = by === 'w' ? -1 : 1; // white pawns move up (toward row 0)
  for (const dc of [-1, 1]) {
    const rr = r - dir, cc = c + dc;
    if (onBoard(rr, cc) && b[rr][cc] === `${by}P`) return true;
  }
  for (const [dr, dc] of KNIGHT) {
    const rr = r + dr, cc = c + dc;
    if (onBoard(rr, cc) && b[rr][cc] === `${by}N`) return true;
  }
  for (const [dr, dc] of KING) {
    const rr = r + dr, cc = c + dc;
    if (onBoard(rr, cc) && b[rr][cc] === `${by}K`) return true;
  }
  for (const [dr, dc] of DIAG) if (slideHit(b, r, c, dr, dc, by, 'B')) return true;
  for (const [dr, dc] of LINE) if (slideHit(b, r, c, dr, dc, by, 'R')) return true;
  return false;
}

const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const LINE = [[-1, 0], [1, 0], [0, -1], [0, 1]];

function slideHit(b: Board, r: number, c: number, dr: number, dc: number, by: Side, slider: 'B' | 'R'): boolean {
  let rr = r + dr, cc = c + dc;
  while (onBoard(rr, cc)) {
    const p = b[rr][cc];
    if (p) return colorOf(p) === by && (typeOf(p) === slider || typeOf(p) === 'Q');
    rr += dr; cc += dc;
  }
  return false;
}

export function findKing(b: Board, side: Side): Square | null {
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (b[r][c] === `${side}K`) return [r, c];
  return null;
}

export function inCheck(b: Board, side: Side): boolean {
  const k = findKing(b, side);
  return k ? attacked(b, k[0], k[1], other(side)) : false;
}

/* ---------- moves a piece could make, before the "not into check" test ---------- */

function pseudoMoves(st: ChessState, r: number, c: number): Move[] {
  const b = st.b, p = b[r][c];
  if (!p) return [];
  const side = colorOf(p)!, t = typeOf(p)!, out: Move[] = [];
  const add = (rr: number, cc: number, extra: Partial<Move> = {}) => out.push({ from: [r, c], to: [rr, cc], ...extra });
  const enemy = (rr: number, cc: number) => onBoard(rr, cc) && !!b[rr][cc] && colorOf(b[rr][cc]) !== side;
  const empty = (rr: number, cc: number) => onBoard(rr, cc) && !b[rr][cc];

  if (t === 'P') {
    const dir = side === 'w' ? -1 : 1;
    const startRow = side === 'w' ? 6 : 1;
    const promoRow = side === 'w' ? 0 : 7;
    if (empty(r + dir, c)) {
      add(r + dir, c, r + dir === promoRow ? { promo: true } : {});
      if (r === startRow && empty(r + 2 * dir, c)) add(r + 2 * dir, c, { dbl: true });
    }
    for (const dc of [-1, 1]) {
      const rr = r + dir, cc = c + dc;
      if (enemy(rr, cc)) add(rr, cc, rr === promoRow ? { promo: true } : {});
      if (st.ep && st.ep[0] === rr && st.ep[1] === cc && empty(rr, cc)) add(rr, cc, { ep: true });
    }
  } else if (t === 'N' || t === 'K') {
    for (const [dr, dc] of t === 'N' ? KNIGHT : KING) {
      const rr = r + dr, cc = c + dc;
      if (empty(rr, cc) || enemy(rr, cc)) add(rr, cc);
    }
    if (t === 'K') {
      const row = side === 'w' ? 7 : 0;
      if (r === row && c === 4) {
        const canK = side === 'w' ? st.castle.wK : st.castle.bK;
        const canQ = side === 'w' ? st.castle.wQ : st.castle.bQ;
        if (canK && !b[row][5] && !b[row][6] && b[row][7] === `${side}R`) add(row, 6, { castle: 'K' });
        if (canQ && !b[row][3] && !b[row][2] && !b[row][1] && b[row][0] === `${side}R`) add(row, 2, { castle: 'Q' });
      }
    }
  } else {
    const dirs = t === 'B' ? DIAG : t === 'R' ? LINE : [...DIAG, ...LINE];
    for (const [dr, dc] of dirs) {
      let rr = r + dr, cc = c + dc;
      while (onBoard(rr, cc)) {
        if (!b[rr][cc]) add(rr, cc);
        else { if (enemy(rr, cc)) add(rr, cc); break; }
        rr += dr; cc += dc;
      }
    }
  }
  return out;
}

/** The position after a move (the state passed in is not changed). */
export function applyMove(st: ChessState, m: Move, promo: Promo = 'Q'): ChessState {
  const b = cloneBoard(st.b);
  const [fr, fc] = m.from, [tr, tc] = m.to;
  const p = b[fr][fc]!, side = colorOf(p)!;
  const captured = b[tr][tc] || m.ep;
  const next: ChessState = {
    b, turn: other(st.turn), castle: { ...st.castle }, ep: null,
    halfmove: typeOf(p) === 'P' || captured ? 0 : st.halfmove + 1,
    fullmove: st.fullmove + (st.turn === 'b' ? 1 : 0),
  };
  b[tr][tc] = p; b[fr][fc] = null;
  if (m.ep) b[fr][tc] = null;
  if (m.promo) b[tr][tc] = `${side}${promo}`;
  if (m.dbl) next.ep = [(fr + tr) / 2, fc];
  if (m.castle === 'K') { b[tr][5] = b[tr][7]; b[tr][7] = null; }
  if (m.castle === 'Q') { b[tr][3] = b[tr][0]; b[tr][0] = null; }
  if (typeOf(p) === 'K') {
    if (side === 'w') next.castle.wK = next.castle.wQ = false;
    else next.castle.bK = next.castle.bQ = false;
  }
  const lose = (r: number, c: number) => {
    if (r === 7 && c === 0) next.castle.wQ = false;
    if (r === 7 && c === 7) next.castle.wK = false;
    if (r === 0 && c === 0) next.castle.bQ = false;
    if (r === 0 && c === 7) next.castle.bK = false;
  };
  lose(fr, fc); lose(tr, tc);
  return next;
}

/** The legal moves of the piece on (r, c), if it belongs to the side to move. */
export function legalMoves(st: ChessState, r: number, c: number): Move[] {
  const p = st.b[r][c];
  if (!p || colorOf(p) !== st.turn) return [];
  const side = st.turn;
  const out: Move[] = [];
  for (const m of pseudoMoves(st, r, c)) {
    if (m.castle) {
      // not out of, through or into check
      const pass: Square[] = m.castle === 'K' ? [[r, 4], [r, 5], [r, 6]] : [[r, 4], [r, 3], [r, 2]];
      if (pass.some(([rr, cc]) => attacked(st.b, rr, cc, other(side)))) continue;
    }
    if (!inCheck(applyMove(st, m).b, side)) out.push(m);
  }
  return out;
}

/** Every legal move for the side to move. */
export function allLegal(st: ChessState): Move[] {
  const out: Move[] = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if (st.b[r][c] && colorOf(st.b[r][c]) === st.turn) out.push(...legalMoves(st, r, c));
  }
  return out;
}

/** The legal move from one square to another, or null. */
export function findMove(st: ChessState, from: Square, to: Square): Move | null {
  return legalMoves(st, from[0], from[1]).find((m) => m.to[0] === to[0] && m.to[1] === to[1]) ?? null;
}

/* ---------- move notation (SAN): e4, Nf3, exd5, O-O, e8=Q+, Qh5# ---------- */

export function san(st: ChessState, m: Move, promo: Promo = 'Q'): string {
  const p = st.b[m.from[0]][m.from[1]]!;
  const t = typeOf(p)!;
  let s: string;
  if (m.castle) s = m.castle === 'K' ? 'O-O' : 'O-O-O';
  else {
    const capture = !!st.b[m.to[0]][m.to[1]] || !!m.ep;
    const to = squareName(m.to);
    if (t === 'P') {
      s = (capture ? `${'abcdefgh'[m.from[1]]}x` : '') + to + (m.promo ? `=${promo}` : '');
    } else {
      // Another piece of the same kind that could also go there: say which one.
      const rivals = allLegal(st).filter((o) => o.to[0] === m.to[0] && o.to[1] === m.to[1]
        && !(o.from[0] === m.from[0] && o.from[1] === m.from[1]) && st.b[o.from[0]][o.from[1]] === p);
      let which = '';
      if (rivals.length) {
        const sameFile = rivals.some((o) => o.from[1] === m.from[1]);
        const sameRank = rivals.some((o) => o.from[0] === m.from[0]);
        if (!sameFile) which = 'abcdefgh'[m.from[1]];
        else if (!sameRank) which = String(8 - m.from[0]);
        else which = squareName(m.from);
      }
      s = t + which + (capture ? 'x' : '') + to;
    }
  }
  const after = applyMove(st, m, promo);
  if (inCheck(after.b, after.turn)) s += allLegal(after).length ? '+' : '#';
  return s;
}

/* ---------- how the game stands ---------- */

export type Outcome =
  | { over: false; check: boolean }
  | { over: true; winner: Side | null; reason: 'checkmate' | 'stalemate' | 'insufficient' | 'repetition' | 'fifty' };

/** A position's identity for the three-times rule: pieces, side to move, castling and en passant. */
export function positionKey(st: ChessState): string {
  const rows = st.b.map((row) => row.map((p) => p ?? '--').join('')).join('/');
  const c = st.castle;
  // En passant only counts when a pawn could really take.
  const ep = st.ep && allLegal(st).some((m) => m.ep) ? squareName(st.ep) : '-';
  return `${rows} ${st.turn} ${c.wK ? 'K' : ''}${c.wQ ? 'Q' : ''}${c.bK ? 'k' : ''}${c.bQ ? 'q' : ''} ${ep}`;
}

/** Neither side can ever checkmate: only kings, or kings and one bishop or knight, or bishops all on one colour. */
export function insufficientMaterial(b: Board): boolean {
  const minors: { t: PieceType; shade: number }[] = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const t = typeOf(b[r][c]);
    if (!t || t === 'K') continue;
    if (t === 'P' || t === 'R' || t === 'Q') return false;
    minors.push({ t, shade: (r + c) % 2 });
  }
  if (minors.length <= 1) return true;
  return minors.every((m) => m.t === 'B') && new Set(minors.map((m) => m.shade)).size === 1;
}

/**
 * Whether the game is over. `seen` counts how many times each positionKey has
 * come up (including this one) for the three-times rule.
 */
export function outcome(st: ChessState, seen?: Map<string, number>): Outcome {
  const moves = allLegal(st);
  const check = inCheck(st.b, st.turn);
  if (!moves.length) return check ? { over: true, winner: other(st.turn), reason: 'checkmate' } : { over: true, winner: null, reason: 'stalemate' };
  if (insufficientMaterial(st.b)) return { over: true, winner: null, reason: 'insufficient' };
  if (seen && (seen.get(positionKey(st)) ?? 0) >= 3) return { over: true, winner: null, reason: 'repetition' };
  if (st.halfmove >= 100) return { over: true, winner: null, reason: 'fifty' };
  return { over: false, check };
}

export const REASON_TEXT: Record<string, string> = {
  checkmate: 'checkmate',
  stalemate: 'stalemate',
  insufficient: 'not enough pieces left to checkmate',
  repetition: 'the same position three times',
  fifty: '50 moves without a capture or pawn move',
  resign: 'resignation',
  agreed: 'agreed draw',
};

/* ---------- a whole game: the position, the moves so far and the positions seen ---------- */

export interface GameRecord {
  start: ChessState;
  /** Moves as "e2e4", "e7e8q" (from, to, promotion). */
  moves: string[];
}

export interface Replay {
  state: ChessState;
  san: string[];
  seen: Map<string, number>;
  last: Move | null;
}

/** Plays a list of moves from a start; null if any move is illegal. */
export function replay(rec: GameRecord): Replay | null {
  let state = rec.start;
  const seen = new Map<string, number>([[positionKey(state), 1]]);
  const notation: string[] = [];
  let last: Move | null = null;
  for (const mv of rec.moves) {
    const parsed = parseMove(mv);
    if (!parsed) return null;
    const m = findMove(state, parsed.from, parsed.to);
    if (!m) return null;
    notation.push(san(state, m, parsed.promo));
    state = applyMove(state, m, parsed.promo);
    const k = positionKey(state);
    seen.set(k, (seen.get(k) ?? 0) + 1);
    last = m;
  }
  return { state, san: notation, seen, last };
}

/** "e2e4" or "e7e8q" -> squares and promotion piece; null if it isn't that shape. */
export function parseMove(s: string): { from: Square; to: Square; promo: Promo } | null {
  const m = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(s);
  if (!m) return null;
  return { from: parseSquare(m[1])!, to: parseSquare(m[2])!, promo: (m[3]?.toUpperCase() as Promo) ?? 'Q' };
}

export function moveText(m: Move, promo: Promo = 'Q'): string {
  return squareName(m.from) + squareName(m.to) + (m.promo ? promo.toLowerCase() : '');
}

/* ---------- FEN (positions as text), used by the tests ---------- */

export function fromFen(fen: string): ChessState {
  const [placement, turn, castling, ep, half, full] = fen.trim().split(/\s+/);
  const b: Board = placement.split('/').map((row) => {
    const out: (Piece | null)[] = [];
    for (const ch of row) {
      if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i++) out.push(null);
      else out.push(`${ch === ch.toUpperCase() ? 'w' : 'b'}${ch.toUpperCase()}` as Piece);
    }
    return out;
  });
  return {
    b, turn: turn === 'b' ? 'b' : 'w',
    castle: { wK: castling.includes('K'), wQ: castling.includes('Q'), bK: castling.includes('k'), bQ: castling.includes('q') },
    ep: ep && ep !== '-' ? parseSquare(ep) : null,
    halfmove: Number(half ?? 0), fullmove: Number(full ?? 1),
  };
}

/** Counts the move paths of a given depth (promotions count once per piece choice). */
export function perft(st: ChessState, depth: number): number {
  if (depth === 0) return 1;
  let n = 0;
  for (const m of allLegal(st)) {
    for (const promo of m.promo ? PROMOS : (['Q'] as Promo[])) n += perft(applyMove(st, m, promo), depth - 1);
  }
  return n;
}

/* ---------- player names: picked from fixed words, so nothing typed is shown to strangers ---------- */

export const NAME_WORDS = {
  first: ['Blue', 'Gold', 'Swift', 'Brave', 'Clever', 'Sunny', 'Lucky', 'Calm', 'Mighty', 'Happy', 'Ocean', 'Coral', 'Island', 'Reef', 'Rainbow', 'Silver'],
  second: ['Turtle', 'Shark', 'Parrot', 'Iguana', 'Dolphin', 'Gecko', 'Crab', 'Heron', 'Kingfisher', 'Manta', 'Octopus', 'Whale', 'Pigeon', 'Lizard', 'Falcon', 'Eel'],
};

/** A random player name like "Gold Turtle 42". */
export function randomName(rand: () => number = Math.random): string {
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
  return `${pick(NAME_WORDS.first)} ${pick(NAME_WORDS.second)} ${1 + Math.floor(rand() * 99)}`;
}

/** True only for a name made by randomName. */
export function validName(s: unknown): s is string {
  if (typeof s !== 'string') return false;
  const m = /^([A-Za-z]+) ([A-Za-z]+) ([1-9]\d?)$/.exec(s);
  return !!m && NAME_WORDS.first.includes(m[1]) && NAME_WORDS.second.includes(m[2]);
}
