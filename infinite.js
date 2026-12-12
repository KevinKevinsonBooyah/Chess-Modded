// Files continue left of a as -a, -b, ... and right of z as aa, ab, ...
export function file(x) {
  let n = x < 0 ? -x : x + 1,
    name = "";
  while (n > 0) {
    n--;
    name = String.fromCharCode(97 + (n % 26)) + name;
    n = Math.floor(n / 26);
  }
  return (x < 0 ? "-" : "") + name;
}
export const square = (x, y) => file(x) + y;
export function coords(s) {
  const m = typeof s === "string" && /^(-?)([a-z]{1,12})(-?\d{1,16})$/.exec(s);
  if (!m) return null;
  let n = 0;
  for (const c of m[2]) n = n * 26 + c.charCodeAt(0) - 96;
  const x = m[1] ? -n : n - 1,
    y = Number(m[3]);
  return [x, y].every(Number.isSafeInteger) && square(x, y) === s
    ? [x, y]
    : null;
}
const other = (c) => (c === "w" ? "b" : "w");
const home = (c) => (c === "w" ? 1 : 8);
const orth = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const diag = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
const rays = orth.concat(diag);
const leaps = diag.flatMap(([x, y]) => [
  [2 * x, y],
  [x, 2 * y],
]);
const directions = { q: rays, b: diag, r: orth, k: rays, n: leaps };
const slider = (t) => "qrb".includes(t);
const aligned = (t, x, y) =>
  (t !== "b" && (!x || !y)) || (t !== "r" && Math.abs(x) === Math.abs(y));
function initial() {
  const pieces = {};
  for (const color of ["w", "b"])
    for (let i = 0; i < 8; i++) {
      pieces[square(i, home(color))] = { type: "rnbqkbnr"[i], color };
      pieces[square(i, color === "w" ? 2 : 7)] = { type: "p", color };
    }
  return {
    pieces,
    side: "w",
    rights: ["a1", "h1", "a8", "h8"],
    ep: null,
    quiet: 0,
  };
}
export class Infinite {
  constructor(snapshot) {
    this.state = snapshot ? JSON.parse(snapshot) : initial();
    this.seen = new Map([[this.key(), 1]]);
  }
  fen() {
    return JSON.stringify(this.state);
  }
  key() {
    const { pieces, side, rights, ep } = this.state;
    return JSON.stringify([
      Object.entries(pieces).sort(([a], [b]) => a.localeCompare(b)),
      side,
      rights,
      ep,
    ]);
  }
  turn() {
    return this.state.side;
  }
  get(s) {
    return this.state.pieces[s] ?? null;
  }
  entries() {
    return Object.entries(this.state.pieces);
  }
  // Test only occupied squares, so a long slide costs the same as a short one.
  clear(from, to) {
    const [x, y] = coords(from),
      [tx, ty] = coords(to);
    for (const s of Object.keys(this.state.pieces)) {
      if (s === from || s === to) continue;
      const [a, b] = coords(s);
      if (
        a < Math.min(x, tx) ||
        a > Math.max(x, tx) ||
        b < Math.min(y, ty) ||
        b > Math.max(y, ty)
      )
        continue;
      if (tx === x || ty === y || Math.abs(a - x) === Math.abs(b - y))
        return false;
    }
    return true;
  }
  attacks(from, to) {
    if (from === to) return false;
    const p = this.get(from),
      [x, y] = coords(from),
      [a, b] = coords(to);
    const dx = Math.abs(a - x),
      dy = Math.abs(b - y);
    if (p.type === "p") return dx === 1 && b - y === (p.color === "w" ? 1 : -1);
    if (p.type === "n") return dx * dy === 2;
    if (p.type === "k") return Math.max(dx, dy) === 1;
    return aligned(p.type, dx, dy) && this.clear(from, to);
  }
  in_check(color = this.turn()) {
    const entries = this.entries();
    const king = entries.find(
      ([, p]) => p.color === color && p.type === "k",
    )?.[0];
    return (
      !king ||
      entries.some(([s, p]) => p.color !== color && this.attacks(s, king))
    );
  }
  home(color) {
    return color === "w" ? 1 : (this.height ?? 8);
  }
  candidate(from, to, promotion = "q") {
    const p = this.get(from),
      victim = this.get(to);
    if (
      !p ||
      p.color !== this.turn() ||
      victim?.color === p.color ||
      victim?.type === "k" ||
      !coords(to)
    )
      return null;
    const [x, y] = coords(from),
      [a, b] = coords(to),
      dir = p.color === "w" ? 1 : -1;
    const m = {
      from,
      to,
      color: p.color,
      piece: p.type,
      flags: victim ? "c" : "n",
      captured: victim?.type,
    };
    if (p.type === "p") {
      if (a === x && !victim) {
        if (
          b - y === 2 * dir &&
          y === this.home(p.color) + dir &&
          !this.get(square(x, y + dir))
        )
          m.flags = "b";
        else if (b - y !== dir) return null;
      } else if (this.attacks(from, to)) {
        if (!victim) {
          if (to !== this.state.ep) return null;
          m.flags = "e";
          m.captured = "p";
        }
      } else return null;
      if (b === this.home(other(p.color))) {
        if (!["q", "r", "b", "n"].includes(promotion)) return null;
        m.promotion = promotion;
      }
    } else if (
      p.type === "k" &&
      x === 4 &&
      y === this.home(p.color) &&
      b === y &&
      (a === 2 || a === 6)
    ) {
      const rook = square(a === 2 ? 0 : 7, y);
      if (
        !this.state.rights.includes(rook) ||
        !this.clear(from, rook) ||
        this.in_check() ||
        !this.candidate(from, square(a === 2 ? 3 : 5, y))
      )
        return null;
      m.flags = a === 2 ? "q" : "k";
    } else if (!this.attacks(from, to)) return null;
    const saved = this.state;
    this.state = this.after(m);
    const unsafe = this.in_check(p.color);
    this.state = saved;
    return unsafe ? null : m;
  }
  after(m) {
    const { from, to, color, piece, flags } = m;
    const pieces = { ...this.state.pieces };
    const [x, y] = coords(from),
      [a, b] = coords(to);
    delete pieces[from];
    if (flags === "e") delete pieces[square(a, y)];
    if (flags === "k" || flags === "q") {
      const rook = square(flags === "k" ? 7 : 0, y);
      pieces[square(flags === "k" ? 5 : 3, y)] = pieces[rook];
      delete pieces[rook];
    }
    pieces[to] = { type: m.promotion || piece, color };
    const rights = this.state.rights.filter(
      (s) =>
        s !== from &&
        s !== to &&
        !(piece === "k" && coords(s)[1] === this.home(color)),
    );
    return {
      pieces,
      side: other(color),
      rights,
      ep: flags === "b" ? square(x, (y + b) / 2) : null,
      quiet: piece === "p" || m.captured ? 0 : this.state.quiet + 1,
    };
  }
  move({ from, to, promotion }) {
    const m = this.candidate(from, to, promotion);
    if (!m) return null;
    this.state = this.after(m);
    const key = this.key();
    this.seen.set(key, (this.seen.get(key) || 0) + 1);
    m.san =
      m.flags === "k"
        ? "O-O"
        : m.flags === "q"
          ? "O-O-O"
          : (m.piece === "p" ? "" : m.piece.toUpperCase()) +
            from +
            (m.captured ? "×" : "–") +
            to +
            (m.promotion ? "=" + m.promotion.toUpperCase() : "");
    if (this.in_check()) m.san += this.hasMove() ? "+" : "#";
    return m;
  }
  // For mate detection a sliding reply must capture, interpose, or take a
  // free step. Include intersections with distant checking lines exactly.
  *targets(from, range = 1) {
    const p = this.get(from),
      [x, y] = coords(from);
    if (p.type === "p") {
      const d = p.color === "w" ? 1 : -1;
      for (const f of [-1, 0, 1]) yield square(x + f, y + d);
      yield square(x, y + 2 * d);
      return;
    }
    if (p.type === "k") {
      yield square(x + 2, y);
      yield square(x - 2, y);
    }
    const sliding = slider(p.type);
    for (const [dx, dy] of directions[p.type]) {
      for (let i = 1; i <= (sliding ? range : 1); i++) {
        const to = square(x + i * dx, y + i * dy);
        yield to;
        if (this.get(to)) break;
      }
    }
    if (!sliding) return;
    const king = this.entries().find(
      ([, v]) => v.type === "k" && v.color === p.color,
    )[0];
    const [kx, ky] = coords(king);
    for (const [s, v] of this.entries()) {
      if (v.color === p.color) continue;
      const [a, b] = coords(s);
      if (aligned(p.type, a - x, b - y)) yield s;
      if (!slider(v.type) || !this.attacks(s, king)) continue;
      const ux = Math.sign(a - kx),
        uy = Math.sign(b - ky);
      for (const [dx, dy] of directions[p.type]) {
        const det = dx * uy - dy * ux;
        if (!det) continue;
        const t = ((kx - x) * uy - (ky - y) * ux) / det;
        if (t > 0 && Number.isInteger(t)) yield square(x + t * dx, y + t * dy);
      }
    }
  }
  hasMove() {
    for (const [from, p] of this.entries())
      if (p.color === this.turn())
        for (const to of this.targets(from))
          if (this.candidate(from, to)) return true;
    return false;
  }
  in_checkmate() {
    return this.in_check() && !this.hasMove();
  }
  in_stalemate() {
    return !this.in_check() && !this.hasMove();
  }
  insufficient_material() {
    const rest = this.entries().filter(([, p]) => p.type !== "k");
    return (
      !rest.length || (rest.length === 1 && "bn".includes(rest[0][1].type))
    );
  }
  in_threefold_repetition() {
    return this.seen.get(this.key()) >= 3;
  }
  in_draw() {
    return this.state.quiet >= 100;
  }
}
