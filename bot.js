import { Chess } from "./vendor/chess.js";

const value = { p: 100, n: 320, b: 333, r: 505, q: 930, k: 20000 };
const limits = { Easy: [1, 180, 62], Medium: [3, 470, 7], Hard: [5, 1250, 1] };
function score(game) {
  let total = 0;
  const board = game.searchBoard();
  for (let row = 0; row < 8; row++)
    for (let file = 0; file < 8; file++) {
      const piece = board[row * 16 + file];
      if (!piece) continue;
      const advance = piece.color === "w" ? 7 - row : row;
      const center = 7 - Math.abs(file - 3.5) - Math.abs(row - 3.5);
      let bonus = 0;
      switch (piece.type) {
        case "p":
          bonus = advance * 6 + center * 3 + (advance > 3 ? advance * 2 : 0);
          break;
        case "n":
          bonus = center * 8 + Math.min(advance, 2) * 4;
          break;
        case "b":
          bonus = center * 5 + Math.min(advance, 2) * 5;
          break;
        case "r":
          bonus = advance * 2;
          break;
        case "q":
          bonus = center * 2;
          break;
        case "k":
          bonus = advance < 2 && (file < 3 || file > 5) ? 35 : -advance * 7;
      }
      total += (piece.color === "w" ? 1 : -1) * (value[piece.type] + bonus);
    }
  return game.turn() === "w" ? total : -total;
}
function priority(m) {
  return (
    (m.captured ? 10 * value[m.captured] - value[m.piece] / 10 : 0) +
    (m.promotion ? value[m.promotion] : 0)
  );
}
self.onmessage = ({ data }) => {
  const game = new Chess(data.fen);
  const [maxDepth, budget, jitter] = limits[data.level] || limits.Medium;
  const until = performance.now() + budget;
  let visited = 0,
    expired = false;
  function search(depth, alpha, beta, ply) {
    if ((++visited & 127) === 0 && performance.now() > until) expired = true;
    if (expired) return 0;
    const moves = game.searchMoves();
    if (!moves.length) return game.in_check() ? -100000 + ply : 0;
    if (!depth) return score(game);
    moves.sort((a, b) => priority(b) - priority(a));
    let best = -Infinity;
    for (const move of moves) {
      game.pushSearchMove(move);
      const s = -search(depth - 1, -beta, -alpha, ply + 1);
      game.popSearchMove();
      best = Math.max(best, s);
      alpha = Math.max(alpha, s);
      if (alpha >= beta || expired) break;
    }
    return best;
  }
  const roots = game
    .searchMoves()
    .map((move) => ({
      move,
      noise: (Math.random() - 0.5) * jitter,
      rank: priority(move),
    }));
  if (!roots.length) return;
  let best = roots[0].move;
  for (let depth = 1; depth <= maxDepth; depth++) {
    roots.sort((a, b) => b.rank - a.rank);
    let high = -Infinity,
      winner = best;
    for (const item of roots) {
      game.pushSearchMove(item.move);
      const s =
        -search(depth - 1, -Infinity, -high + item.noise, 1) + item.noise;
      game.popSearchMove();
      if (expired) break;
      item.rank = s;
      if (s > high) {
        high = s;
        winner = item.move;
      }
    }
    if (expired) break;
    best = winner;
  }
  self.postMessage({
    from: game.squareName(best.from),
    to: game.squareName(best.to),
    promotion: best.promotion,
  });
};
