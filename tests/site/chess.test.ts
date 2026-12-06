// Run with: npm run test:site
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  allLegal, applyMove, findMove, fromFen, insufficientMaterial, moveText, newGame, outcome, parseSquare,
  perft, positionKey, randomName, replay, san, validName, type ChessState,
} from '../../src/lib/chess.ts';

// Perft: the number of move paths to a given depth. These totals are the
// standard published ones (chessprogramming.org "Perft Results"); any mistake in
// castling, en passant, promotion, pins or check changes them.
test('perft: the starting position', () => {
  const s = newGame();
  assert.equal(perft(s, 1), 20);
  assert.equal(perft(s, 2), 400);
  assert.equal(perft(s, 3), 8902);
});

test('perft: "Kiwipete" (castling, pins, en passant, promotions)', () => {
  const s = fromFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
  assert.equal(perft(s, 1), 48);
  assert.equal(perft(s, 2), 2039);
});

test('perft: position 3 (en passant and pins near the kings)', () => {
  const s = fromFen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1');
  assert.equal(perft(s, 1), 14);
  assert.equal(perft(s, 2), 191);
  assert.equal(perft(s, 3), 2812);
  assert.equal(perft(s, 4), 43238);
});

test('perft: position 4 (promotions and castling rights)', () => {
  const s = fromFen('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1');
  assert.equal(perft(s, 1), 6);
  assert.equal(perft(s, 2), 264);
  assert.equal(perft(s, 3), 9467);
});

const play = (s: ChessState, ...moves: string[]) => {
  const r = replay({ start: s, moves });
  assert.ok(r, `moves ${moves.join(' ')} are legal`);
  return r;
};

test("fool's mate is checkmate, and notation reads right", () => {
  const r = play(newGame(), 'f2f3', 'e7e5', 'g2g4', 'd8h4');
  assert.deepEqual(r.san, ['f3', 'e5', 'g4', 'Qh4#']);
  assert.deepEqual(outcome(r.state, r.seen), { over: true, winner: 'b', reason: 'checkmate' });
});

test('notation: castling, captures, promotion, and which knight', () => {
  assert.deepEqual(play(fromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), 'e1g1', 'e8c8').san, ['O-O', 'O-O-O']);
  assert.deepEqual(play(newGame(), 'e2e4', 'd7d5', 'e4d5').san, ['e4', 'd5', 'exd5']);
  assert.deepEqual(play(fromFen('7k/P7/8/8/8/8/8/K7 w - - 0 1'), 'a7a8q').san, ['a8=Q+']);
  assert.deepEqual(play(fromFen('7k/8/8/8/8/8/8/KN3N2 w - - 0 1'), 'b1d2').san, ['Nbd2']);
  // knights on a7 and a3 can both reach b5: same file, so the rank tells them apart
  assert.deepEqual(play(fromFen('k7/N7/8/8/8/N7/8/K7 w - - 0 1'), 'a3b5').san, ['N3b5']);
});

test('illegal moves are refused: into check, wrong turn, castling through check, made-up squares', () => {
  assert.equal(replay({ start: newGame(), moves: ['e7e5'] }), null, "black can't move first");
  assert.equal(replay({ start: newGame(), moves: ['e2e5'] }), null, 'a pawn can’t jump three squares');
  assert.equal(replay({ start: newGame(), moves: ['z9z9'] }), null);
  // the bishop on b4 pins the knight on c3 to the king on e1
  assert.equal(replay({ start: fromFen('4k3/8/8/8/1b6/2N5/8/4K3 w - - 0 1'), moves: ['c3e4'] }), null);
  // the rook on f8 watches f1: no castling through it
  assert.equal(findMove(fromFen('5r1k/8/8/8/8/8/8/4K2R w K - 0 1'), parseSquare('e1')!, parseSquare('g1')!), null);
});

test('en passant: only straight after the two-square step', () => {
  const s = play(newGame(), 'e2e4', 'a7a6', 'e4e5', 'd7d5').state;
  const ep = findMove(s, parseSquare('e5')!, parseSquare('d6')!);
  assert.ok(ep?.ep);
  assert.equal(applyMove(s, ep!).b[3][3], null, 'the passed pawn is taken off');
  const later = play(newGame(), 'e2e4', 'a7a6', 'e4e5', 'd7d5', 'h2h3', 'h7h6').state;
  assert.equal(findMove(later, parseSquare('e5')!, parseSquare('d6')!), null);
});

test('draws: stalemate, not enough pieces, three times, fifty moves', () => {
  assert.equal((outcome(fromFen('k7/8/1Q6/8/8/8/8/7K b - - 0 1')) as { reason: string }).reason, 'stalemate');
  assert.ok(insufficientMaterial(fromFen('k7/8/8/8/8/8/8/6NK w - - 0 1').b));
  assert.ok(insufficientMaterial(fromFen('k1b5/8/8/8/8/8/8/5B1K w - - 0 1').b), 'bishops on the same colour');
  assert.ok(!insufficientMaterial(fromFen('kb6/8/8/8/8/8/8/5B1K w - - 0 1').b), 'bishops on different colours');
  assert.ok(!insufficientMaterial(newGame().b));
  const shuffle = play(newGame(), 'g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8');
  assert.equal((outcome(shuffle.state, shuffle.seen) as { reason: string }).reason, 'repetition');
  assert.equal((outcome(fromFen('k7/8/8/8/8/8/8/R6K w - - 100 80')) as { reason: string }).reason, 'fifty');
  assert.deepEqual(outcome(newGame()), { over: false, check: false });
});

test('positions with the same pieces but different castling rights are different', () => {
  const a = fromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const b = fromFen('r3k2r/8/8/8/8/8/8/R3K2R w Qkq - 0 1');
  assert.notEqual(positionKey(a), positionKey(b));
});

test('move text goes both ways', () => {
  const s = newGame();
  for (const m of allLegal(s)) assert.ok(replay({ start: s, moves: [moveText(m)] }));
  assert.equal(san(s, allLegal(s).find((m) => moveText(m) === 'g1f3')!), 'Nf3');
});

test('player names come only from the fixed words', () => {
  for (let i = 0; i < 50; i++) assert.ok(validName(randomName()));
  for (const bad of ['', 'Gold Turtle', 'Gold Turtle 0', 'Gold Turtle 100', 'Rude Word 5', 'Gold Turtle 5 x', 12, null]) assert.equal(validName(bad), false, String(bad));
});
