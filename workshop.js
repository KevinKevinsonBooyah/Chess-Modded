import { Infinite, coords, square } from "./infinite.js?v=3";
import { motion } from "./motion.js";

// Custom boards share movement rules with Infinite, with finite bounds and optional kings.
class TestBoard extends Infinite {
  constructor(pieces, w, h, side) {
    const rights =
      w === 8
        ? ["a1", "h1", "a" + h, "h" + h].filter(
            (s) =>
              pieces[s]?.type === "r" &&
              pieces[s].color ===
                (s.endsWith("1") && s.length === 2 ? "w" : "b"),
          )
        : [];
    super(JSON.stringify({ pieces, side, ep: null, rights, quiet: 0 }));
    this.height = h;
    this.width = w;
  }
  in_check(color = this.turn()) {
    const all = this.entries();
    return all.some(
      ([k, p]) =>
        p.type === "k" &&
        p.color === color &&
        all.some(([s, v]) => v.color !== color && this.attacks(s, k)),
    );
  }
  hasMove() {
    for (const [s, p] of this.entries())
      if (p.color === this.turn())
        for (let x = 0; x < this.width; x++)
          for (let y = 1; y <= this.height; y++)
            if (this.candidate(s, square(x, y))) return true;
    return false;
  }
}
export function workshop($, svg, names, chime) {
  const root = $("editor");
  let w = 8,
    h = 8,
    pieces = new Infinite().state.pieces,
    test = null,
    sel = null,
    brush = null,
    drag = null,
    ended = false;
  const name = (id) => (id[0] === "w" ? "White " : "Black ") + names[id[1]];
  root.innerHTML = `<button id="exitLab" class="textBtn">← Game room</button>
 <div class="labLayout"><div>
 <div class="labBar"><button id="test">▶︎ Test</button><button id="stop">■ Stop</button><strong id="turn"></strong></div>
 <div id="bench"><div id="labBoard"></div></div>
 </div><aside id="tools"><h2>Toolbox</h2>
 <div id="palette">${["w", "b"].flatMap((c) => [..."kqrbnp"].map((t) => `<button data-id="${c + t}" aria-label="${name(c + t)}" title="${name(c + t)}">${svg(c + t)}</button>`)).join("")}</div>
 <button id="newPiece" disabled>＋ Create a Piece</button>
 <div class="dimensions"><label>Width<input type="number" id="cols" min="1" max="32" value="8"></label><label>Height<input type="number" id="rows" min="1" max="32" value="8"></label></div>
 <div class="labBar"><button id="deletePiece">Delete</button><button id="clearLab">Clear</button><button id="undoLab">Undo</button></div>
 <p id="labHint"></p></aside></div>`;
  const board = $("labBoard"),
    undo = [];
  function save() {
    undo.push({ w, h, pieces: { ...pieces } });
    if (undo.length > 80) undo.shift();
  }
  function reset() {
    sel = brush = null;
    render();
  }
  function render(move) {
    const position = test?.state.pieces ?? pieces;
    const check = test?.in_check(),
      mate = check && ended;
    const turn = test?.turn() === "w" ? "White" : "Black";
    $("turn").textContent = test
      ? ended
        ? mate
          ? "Checkmate"
          : "Stalemate"
        : turn + " to move" + (check ? " · Check" : "")
      : "Chess Workshop";
    $("test").disabled = !!test || !Object.keys(pieces).length;
    $("stop").disabled = !test;
    for (const b of root.querySelectorAll("[data-id], input, #clearLab"))
      b.disabled = !!test;
    $("undoLab").disabled = !!test || !undo.length;
    $("deletePiece").disabled = !!test || !sel;
    $("cols").value = w;
    $("rows").value = h;
    $("labHint").textContent = test
      ? "Play both sides. Stop restores your setup. Pawns promote to queens."
      : brush
        ? "Tap squares to place a " +
          name(brush) +
          ". Tap the tool again to finish."
        : "Drag pieces onto the board or tap to place. Select a piece to move or delete it. Right-click removes it.";
    for (const b of root.querySelectorAll("[data-id]"))
      b.setAttribute("aria-pressed", brush === b.dataset.id);
    board.style.cssText = `--limit:${(75 * w) / h}dvh;width:min(100%, ${(100 * w) / h}cqh);aspect-ratio:${w}/${h};grid-template-columns:repeat(${w},1fr);grid-template-rows:repeat(${h},1fr)`;
    let html = "";
    for (let y = h; y; y--)
      for (let x = 0; x < w; x++) {
        const s = square(x, y),
          p = position[s],
          id = p && p.color + p.type,
          legal = test && sel && test.candidate(sel, s);
        const hit = check && p?.type === "k" && p.color === test.turn();
        html += `<button data-square="${s}" aria-label="${s}${id ? ", " + name(id) : ""}" class="sq ${(x + y) % 2 ? "black" : ""} ${sel === s ? "chosen" : ""} ${legal ? (p ? "legal capture" : "legal") : ""} ${hit ? (mate ? "check mate" : "check") : ""}">${id ? svg(id) : ""}</button>`;
      }
    board.innerHTML = html;
    if (move) motion(board, move, check, mate);
  }
  function place(to, from, id) {
    if (test || !to || from === to) return;
    save();
    if (id) pieces[to] = { type: id[1], color: id[0] };
    else {
      pieces[to] = pieces[from];
      delete pieces[from];
      sel = null;
    }
    chime("move");
    render(from ? { from, to } : null);
  }
  function tap(s) {
    if (test) {
      if (ended) return;
      const m = sel && test.move({ from: sel, to: s, promotion: "q" });
      if (m) {
        if (!test.entries().some(([, p]) => p.color === test.turn()))
          test.state.side = m.color;
        sel = null;
        ended = !test.hasMove();
        chime(m.captured ? "capture" : "move");
        render(m);
        return;
      }
      sel = sel !== s && test.get(s)?.color === test.turn() ? s : null;
    } else if (brush) return place(s, null, brush);
    else if (sel && !pieces[s]) return place(s, sel);
    else sel = sel !== s && pieces[s] ? s : null;
    render();
  }
  function remove(s) {
    if (!test && pieces[s]) {
      save();
      delete pieces[s];
      reset();
    }
  }
  $("deletePiece").onclick = () => remove(sel);
  $("clearLab").onclick = () => {
    save();
    pieces = {};
    reset();
  };
  $("undoLab").onclick = () => {
    if (undo.length && !test) {
      ({ pieces, w, h } = undo.pop());
      reset();
    }
  };
  $("test").onclick = () => {
    const side = Object.values(pieces).some((p) => p.color === "w") ? "w" : "b";
    test = new TestBoard(pieces, w, h, side);
    ended = !test.hasMove();
    reset();
  };
  $("stop").onclick = () => {
    test = null;
    reset();
  };
  $("cols").onchange = $("rows").onchange = () => {
    save();
    const value = (id, v) =>
      Math.max(1, Math.min(32, Math.round(+$(id).value) || v));
    w = value("cols", w);
    h = value("rows", h);
    for (const s in pieces) {
      const [x, y] = coords(s);
      if (x >= w || y > h) delete pieces[s];
    }
    reset();
  };
  board.oncontextmenu = (e) => {
    e.preventDefault();
    remove(e.target.closest("[data-square]")?.dataset.square);
  };
  root.onclick = (e) => {
    const b = e.target.closest("[data-id],[data-square]");
    if (!b || b.disabled) return;
    if (b.dataset.id) {
      brush = brush === b.dataset.id ? null : b.dataset.id;
      sel = null;
      render();
    } else tap(b.dataset.square);
  };
  root.onpointerdown = (e) => {
    const b = e.target.closest("[data-id],[data-square]");
    if (!b || b.disabled || e.button !== 0 || drag || !e.isPrimary) return;
    const from = b.dataset.square,
      id = b.dataset.id;
    if (!id && !(test?.state.pieces ?? pieces)[from]) return;
    drag = { from, id, x: e.clientX, y: e.clientY, b, ptr: e.pointerId };
  };
  root.onpointermove = (e) => {
    const d = drag;
    if (!d || d.ptr !== e.pointerId) return;
    if (!d.ghost) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
      root.setPointerCapture(e.pointerId);
      d.ghost = d.b.querySelector("svg").cloneNode(true);
      d.ghost.classList.add("dragPiece");
      d.ghost.style.width = d.ghost.style.height =
        Math.max(36, board.clientWidth / w) + "px";
      document.body.append(d.ghost);
    }
    d.ghost.style.left = e.clientX + "px";
    d.ghost.style.top = e.clientY + "px";
  };
  function done(e) {
    if (e.pointerId !== drag?.ptr) return;
    const d = drag;
    drag = null;
    d.ghost?.remove();
    if (!d.ghost || e.type !== "pointerup") return;
    const s = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest("#labBoard [data-square]")?.dataset.square;
    if (!s) return;
    if (test) {
      if (test.get(d.from)?.color === test.turn()) {
        sel = d.from;
        tap(s);
      }
    } else {
      brush = null;
      sel = null;
      place(s, d.from, d.id);
    }
  }
  window.addEventListener("pointerup", done);
  window.addEventListener("pointercancel", done);
  document.addEventListener("keydown", (e) => {
    if (root.hidden || e.target.matches("input") || $("dialog").open) return;
    if (e.key === "Escape") reset();
    if (["Delete", "Backspace"].includes(e.key)) {
      e.preventDefault();
      remove(sel);
    }
  });
  function close() {
    board.replaceChildren();
    root.hidden = true;
    $("lobby").hidden = false;
    test = null;
    sel = brush = null;
  }
  $("exitLab").onclick = close;
  return {
    close,
    open() {
      root.hidden = false;
      $("lobby").hidden = true;
      render();
      window.scrollTo(0, 0);
    },
  };
}
