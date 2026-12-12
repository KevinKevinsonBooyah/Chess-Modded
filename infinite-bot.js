import { Infinite, coords } from "./infinite.js";
const values = { k: 10000, q: 900, r: 500, b: 325, n: 315, p: 100 };
self.onmessage = ({ data: { fen, level } }) => {
  const game = new Infinite(fen);
  const noise = { Easy: 250, Medium: 60, Hard: 14 }[level];
  const own = game.turn();
  let best = null,
    score = -Infinity;
  for (const [from, p] of game.entries()) {
    if (p.color !== own) continue;
    for (const to of new Set(game.targets(from, level === "Easy" ? 4 : 9))) {
      const m = game.candidate(from, to);
      if (!m) continue;
      const saved = game.state;
      game.state = game.after(m);
      const [x, y] = coords(to);
      let rank =
        (values[m.captured] || 0) +
        (m.promotion ? 800 : 0) +
        Math.random() * noise;
      rank -= Math.abs(x - 3.5) + Math.abs(y - 4.5);
      if (game.in_check()) rank += game.hasMove() ? 32 : 1e6;
      if (level !== "Easy") {
        let loss = 0;
        for (const [enemy, v] of game.entries()) {
          if (v.color === own) continue;
          for (const [target, t] of game.entries()) {
            if (t.color !== own || (level === "Medium" && target !== to))
              continue;
            if (game.attacks(enemy, target) && game.candidate(enemy, target))
              loss = Math.max(loss, values[t.type]);
          }
        }
        rank -= loss * 0.95;
      }
      game.state = saved;
      if (rank > score) {
        score = rank;
        best = m;
      }
    }
  }
  self.postMessage(best);
};
