import { workshop } from "./workshop.js";
import { motion } from "./motion.js";
import { Infinite, square, coords, file } from "./infinite.js?v=3";
import { Chess } from "./vendor/chess.js";
import { icon } from "./icons.js";
import { makeCode, validCode, openRoom } from "./rooms.js?v=2";

import { playEffect } from "./sound.js?v=3";
import { boardAnnotations } from "./annotations.js?v=2";

const $ = (id) => document.getElementById(id);
const lobby = $("lobby"),
  gameScreen = $("game"),
  dialog = $("dialog"),
  modal = $("modal");
const names = {
  p: "pawn",
  r: "rook",
  n: "knight",
  b: "bishop",
  q: "queen",
  k: "king",
};
const side = (c) => (c === "w" ? "White" : "Black");
const opposite = (c) => (c === "w" ? "b" : "w");
const pieceSVG = (p) =>
  '<svg aria-hidden="true" viewBox="0 0 40 40"><use href="assets/club.svg#' +
  p +
  '"/></svg>';
let chess,
  mode = "bot",
  myColor = "w",
  flipped = false,
  selected = null,
  awaitingCommit = false,
  history = [],
  positions = [],
  reviewPly = null,
  queue = [],
  result = "";
let level = "Medium",
  choice = "White",
  worker = null,
  session = null,
  roomCode = "",
  host = false,
  waiting = false;
let modalKind = "",
  sounds = true;
try {
  sounds = localStorage.getItem("cm-sound") !== "off";
} catch {}
document
  .querySelectorAll("[data-icon]")
  .forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
function soundUI() {
  $("audio").innerHTML =
    icon(sounds ? "sound" : "quiet") +
    "<span>Sound " +
    (sounds ? "on" : "off") +
    "</span>";
  $("audio").setAttribute("aria-pressed", String(sounds));
  $("audio").setAttribute("aria-label", "Sound " + (sounds ? "on" : "off"));
}
function chime(effect = "select") {
  if (sounds) playEffect(effect);
}
const annotations = boardAnnotations(
  $("boardSurface"),
  $("arrows"),
  $("clearArrows"),
  $("drawMode"),
  screenPoint,
  cancelPremove,
);
$("audio").onclick = () => {
  sounds = !sounds;
  try {
    localStorage.setItem("cm-sound", sounds ? "on" : "off");
  } catch {}
  soundUI();
  chime();
};
soundUI();
function show(
  kind,
  title,
  body,
  kicker = infinite ? "CHESS INFINITE" : "CHESS REGULAR",
) {
  modalKind = kind;
  modal.innerHTML =
    '<div class="kicker dark"><b></b>' +
    kicker +
    '</div><h2 class="modalTitle">' +
    title +
    "</h2>" +
    body;
  if (!dialog.open) dialog.showModal();
}
function hide() {
  dialog.close();
  modalKind = "";
}
function stopRoom() {
  session?.close();
  session = null;
  waiting = false;
}
function dismiss() {
  if (waiting) stopRoom();
  hide();
}
$("close").onclick = dismiss;
dialog.addEventListener("cancel", (e) => {
  e.preventDefault();
  dismiss();
});
dialog.onclick = (e) => {
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      dismiss();
  }
};
function guide() {
  show(
    "guide",
    "How to play",
    '<div class="guideText"><p><b>White moves first.</b> Select one of your pieces to see its legal moves. Choose a marked square to move or capture.</p><p><b>Trap the king.</b> A king under attack is in check. Checkmate wins the game when the king has no legal escape.</p><p><b>Special moves.</b> Castle by moving your king two squares. A pawn can capture en passant immediately after an adjacent enemy pawn advances two squares. Promote a pawn when it reaches the opponent’s starting rank.</p><p><b>Board controls.</b> Drag or click to queue up to five premoves during your opponent’s turn. Right-click to cancel. An illegal move clears the remaining queue.</p><p><b>Annotations.</b> Right-drag for arrows or right-click to mark a square. Hold Ctrl, Alt or Shift for different colors. Left-click to clear.</p><p><b>Infinite.</b> Drag empty space to pan. Scroll, pinch or use + and − to zoom. In overview, tap anywhere to zoom back in. Jump to a square like aa18 or -b-3. Pawns promote on ranks 8 and 1.</p><p><b>Workshop.</b> Drag pieces onto your board. Delete removes the selected piece. Test plays both sides locally and Stop restores the board.</p><p><b>Review.</b> Use Left and Right to review moves, or click Live board to return.</p><p><b>Play together.</b> Create a room and send the link or six-character code to a friend. Keep both tabs open during the match.</p></div><button id="gotIt" class="primary full">Got it</button>',
    "GAME GUIDE",
  );
  $("gotIt").onclick = hide;
}
$("guide").onclick = guide;
let infinite = false,
  size = 8,
  left = 0,
  bottom = 1;

function chooseVariant(value) {
  infinite = value;
  $("regular").setAttribute("aria-pressed", !value);
  $("infinite").setAttribute("aria-pressed", value);
  const stage = $("stage");
  stage.innerHTML = "";
  for (let row = 0; row < 5; row++)
    for (let col = 0; col < 5; col++) {
      const block = document.createElement("span");
      block.className = "block" + ((row + col) % 2 ? " deep" : "");
      block.style.left = 49 + (col - row) * 9.3 + "%";
      block.style.top = 39 + (col + row) * 5.3 + "%";
      if (value && row + col < 3) block.style.opacity = 0.35;
      stage.append(block);
    }
  const pieces = value
    ? [
        ["wb", 25, 54, 25],
        ["bq", 68, 32, 27],
        ["wn", 41, 34, 30],
        ["bp", 51, 65, 19],
      ]
    : [
        ["bp", 22, 56, 20],
        ["br", 66, 35, 25],
        ["wn", 41, 34, 30],
        ["wp", 49, 65, 19],
      ];
  for (const [id, x, y, w] of pieces) {
    stage.insertAdjacentHTML("beforeend", pieceSVG(id));
    Object.assign(stage.lastElementChild.style, {
      left: x + "%",
      top: y + "%",
      width: w + "%",
    });
  }
  for (const [x, y] of [
    [76, 12],
    [10, 66],
    [88, 78],
  ]) {
    stage.insertAdjacentHTML(
      "beforeend",
      `<span class="star" style="left:${x}%;top:${y}%">✦</span>`,
    );
  }
}
chooseVariant(false);
function screenPoint(s) {
  const [x, y] = coords(s);
  return flipped
    ? [left + size - x - 0.5, y - bottom + 0.5]
    : [x - left + 0.5, bottom + size - y - 0.5];
}
function at(row, col) {
  return square(
    originX + (flipped ? span - 1 - col : col),
    originY + (flipped ? row : span - 1 - row),
  );
}
const maxZoom = 2 ** 40;
let animation = 0,
  goal = 12,
  originX,
  originY,
  span;
function halt() {
  cancelAnimationFrame(animation);
  goal = size;
}
function centerAt(x = 3.5, y = 4.5) {
  halt();
  if (infinite && (size > 26 || arguments.length === 0)) size = goal = 12;
  left = x - (size - 1) / 2;
  bottom = y - (size - 1) / 2;
  renderBoard();
}
function anchor(e) {
  const r = $("board").getBoundingClientRect();
  const x = (e.clientX - r.left - 3) / (r.width - 6),
    y = (e.clientY - r.top - 3) / (r.height - 6);
  return flipped ? [1 - x, y] : [x, 1 - y];
}
function zoom(delta, e) {
  if (!infinite) return;
  const [ax, ay] = e ? anchor(e) : [0.5, 0.5];
  goal = Math.max(3, Math.min(maxZoom, goal * 2 ** delta));
  cancelAnimationFrame(animation);
  let time = performance.now();
  function step(now) {
    const f = 1 - Math.exp(-Math.max(8, now - time) / 65);
    time = now;
    const next =
      Math.abs(Math.log(goal / size)) < 0.002
        ? goal
        : size * (goal / size) ** f;
    left += (size - next) * ax;
    bottom += (size - next) * ay;
    size = next;
    paint();
    if (size !== goal) animation = requestAnimationFrame(step);
  }
  animation = requestAnimationFrame(step);
}
function paint() {
  if (!infinite || gameScreen.hidden) return;
  if (
    size > 26 ||
    !$("plane") ||
    left < originX ||
    bottom < originY ||
    left + size > originX + span ||
    bottom + size > originY + span ||
    span > size + 10
  )
    renderBoard();
  else transformPlane();
}
function transformPlane() {
  const labels = $("axis");
  const count = Math.ceil(size) + 1;
  if (labels.childElementCount !== count * 2)
    labels.innerHTML = "<i></i>".repeat(count * 2);
  for (let i = 0; i < count; i++) {
    const x = Math.floor(left) + i,
      y = Math.floor(bottom) + i;
    const col = labels.children[2 * i],
      row = labels.children[2 * i + 1];
    const a = file(x),
      b = String(y);
    if (col.textContent !== a) col.textContent = a;
    if (row.textContent !== b) row.textContent = b;
    col.style.left =
      ((flipped ? size + left - x - 0.5 : x + 0.5 - left) * 100) / size + "%";
    row.style.top =
      ((flipped ? y + 0.5 - bottom : size + bottom - y - 0.5) * 100) / size +
      "%";
  }

  const dx = flipped ? left + size - originX - span : originX - left;
  const dy = flipped ? originY - bottom : bottom + size - originY - span;
  $("plane").style.transform =
    "translate(" +
    (dx * 100) / size +
    "%," +
    (dy * 100) / size +
    "%) scale(" +
    span / size +
    ")";
  updateScale();
}
function updateScale() {
  $("arrows").setAttribute("viewBox", "0 0 " + size + " " + size);
  annotations.draw();
  $("scaleLabel").textContent =
    size < 100
      ? +size.toFixed(1) + " wide"
      : Intl.NumberFormat("en", {
          notation: "compact",
          maximumFractionDigits: 1,
        }).format(size) + " wide";
  $("out").disabled = size >= maxZoom;
  $("in").disabled = size <= 3;
}
function overview(position, view, last) {
  const board = $("board");
  const unit = Math.max(1, 8 ** Math.ceil(Math.log(size / 100) / Math.log(8)));
  const step = (100 * unit) / size;
  const x = flipped ? left + size : -left,
    y = flipped ? -bottom : bottom + size;
  board.style.backgroundPosition =
    ((x % (unit * 2)) / size) * board.clientWidth +
    "px " +
    ((y % (unit * 2)) / size) * board.clientWidth +
    "px";
  board.style.backgroundSize = step * 2 + "% " + step * 2 + "%";
  let html = "";
  const occupied = new Set([
    ...position.entries().map(([sq]) => sq),
    ...queue.map((m) => m.to),
  ]);
  const groups = new Map();
  for (const s of occupied) {
    const p = view.get(s);
    if (!p) continue;
    const [a, b] = screenPoint(s).map((n) => (n / size) * 100);
    if (a < 0 || a > 100 || b < 0 || b > 100) continue;
    const key = size < 70 ? s : Math.round(a / 4) + "," + Math.round(b / 4);
    if (!groups.has(key) || last?.to === s || selected === s)
      groups.set(key, { s, p, a, b });
  }
  for (const { s, p, a, b } of groups.values())
    html +=
      '<button class="mini ' +
      (s === last?.to || s === selected ? "hot" : "") +
      '" data-square="' +
      s +
      '" title="Zoom to ' +
      s +
      '" style="left:' +
      a +
      "%;top:" +
      b +
      "%;width:max(19px," +
      100 / size +
      '%)">' +
      pieceSVG(p.color + p.type) +
      "</button>";
  const minis = board.children;
  if (
    minis.length !== groups.size ||
    [...groups.values()].some(({ s }, i) => minis[i].dataset.square !== s)
  )
    board.innerHTML = html;
  else {
    let i = 0;
    for (const { a, b, s } of groups.values()) {
      const btn = minis[i++];
      btn.style.left = a + "%";
      btn.style.top = b + "%";
      btn.style.width = "max(19px," + 100 / size + "%)";
      btn.classList.toggle("hot", s === last?.to || s === selected);
    }
  }
  updateScale();
}
$("out").onclick = () => zoom(0.75);
$("in").onclick = () => zoom(-0.75);
$("center").onclick = () => centerAt();
$("last").onclick = () => {
  const last = history[(reviewPly ?? history.length) - 1];
  if (last) centerAt(...coords(last.to));
  else centerAt();
};
$("jump").onsubmit = (e) => {
  e.preventDefault();
  const input = $("locationInput");
  const xy = coords(input.value.trim().toLowerCase());
  if (xy && xy.every((v) => Math.abs(v) < Number.MAX_SAFE_INTEGER - 100)) {
    centerAt(...xy);
    input.blur();
  } else {
    input.setCustomValidity("Enter a square like e4, aa20 or -b-6.");
    input.reportValidity();
  }
};
$("locationInput").oninput = (e) => e.target.setCustomValidity("");
$("boardSurface").addEventListener(
  "wheel",
  (e) => {
    if (!infinite) return;
    e.preventDefault();
    zoom(
      Math.max(-3, Math.min(3, e.deltaY * (e.deltaMode ? 0.13 : 0.0045))),
      e,
    );
  },
  { passive: false },
);
function segment(label, items, selectedValue) {
  return (
    '<span class="field">' +
    label +
    '</span><div class="seg" role="group" aria-label="' +
    label +
    '">' +
    items
      .map(
        (v) =>
          '<button data-value="' +
          v +
          '" aria-pressed="' +
          (v === selectedValue) +
          '" class="' +
          (v === selectedValue ? "selected" : "") +
          '">' +
          v +
          "</button>",
      )
      .join("") +
    "</div>"
  );
}
function botSetup() {
  show(
    "bot",
    "Play vs bot",
    segment("Difficulty", ["Easy", "Medium", "Hard"], level) +
      segment("Your pieces", ["White", "Random", "Black"], choice) +
      '<button id="startBot" class="primary full modalActions">Start game →</button>',
  );
  [...modal.querySelectorAll(".seg")].forEach(
    (group, i) =>
      (group.onclick = (e) => {
        const btn = e.target.closest("button");
        if (!btn) return;
        if (i === 0) level = btn.dataset.value;
        else choice = btn.dataset.value;
        for (const el of group.children) {
          el.classList.toggle("selected", el === btn);
          el.setAttribute("aria-pressed", el === btn);
        }
      }),
  );
  $("startBot").onclick = () => {
    stopRoom();
    begin(
      "bot",
      choice === "Random"
        ? Math.random() < 0.5
          ? "w"
          : "b"
        : choice === "White"
          ? "w"
          : "b",
    );
  };
}
function roomSetup() {
  show(
    "room",
    "Play a friend",
    '<p class="intro">Create a private room or join your friend’s board.</p><div class="stack"><button class="primary" id="create">Create room <span>＋</span></button><button class="secondary" id="join">Join with a code <span>→</span></button></div>',
  );
  $("create").onclick = () => connectRoom(true, makeCode());
  $("join").onclick = () => joinForm();
}
function joinForm(code = "") {
  show(
    "join",
    "Join a room",
    '<form id="joinForm"><label class="field" for="code">Room code</label><input id="code" autocomplete="off" autocapitalize="characters" maxlength="6" spellcheck="false" placeholder="ABC234" required><button class="primary full modalActions">Join room →</button><p class="feedback" id="feedback" role="status"></p></form>',
  );
  $("code").value = code;
  $("code").focus();
  $("joinForm").onsubmit = (e) => {
    e.preventDefault();
    const val = $("code").value.trim().toUpperCase();
    if (!validCode(val)) {
      $("feedback").textContent =
        "Enter the six-character code from your friend.";
      return;
    }
    connectRoom(false, val);
  };
}
function connectRoom(isHost, code) {
  stopRoom();
  host = isHost;
  roomCode = code;
  waiting = true;
  show(
    "connecting",
    host ? "Creating room…" : "Joining room…",
    '<p class="intro" role="status">Connecting to the room service.</p>',
  );
  session = openRoom({
    infinite,
    code,
    host,
    onReady() {
      show(
        "waiting",
        "Your room is open",
        '<p class="intro">Send this code or invite link to a friend. The match starts when they join.</p><output class="roomcode">' +
          code +
          '</output><button class="primary full modalActions" id="copy">Copy invite link</button><p id="feedback" class="feedback" role="status">Waiting for your opponent…</p>',
      );
      $("copy").onclick = async () => {
        const u = new URL(location.href);
        u.search = "";
        u.hash = "";
        u.searchParams.set("room", code);
        try {
          await navigator.clipboard.writeText(u.href);
          $("feedback").textContent = "Invite link copied.";
        } catch {
          $("feedback").textContent = u.href;
        }
      };
    },
    onStart(variant) {
      chooseVariant(variant);
      waiting = false;
      begin("room", host ? "w" : "b");
    },
    onMessage: receive,
    onFailure(message) {
      if (waiting) {
        waiting = false;
        show(
          "roomFail",
          "Room unavailable",
          '<p class="intro" id="reason"></p><button class="secondary full" id="retry">Back to rooms</button>',
        );
        $("reason").textContent = message;
        $("retry").onclick = roomSetup;
      } else if (!gameScreen.hidden && mode === "room" && !result) {
        result = message;
        selected = null;
        if (dialog.open) hide();
        render();
      }
    },
  });
}
$("regular").onclick = () => {
  chooseVariant(false);
  chime();
};
$("infinite").onclick = () => {
  chooseVariant(true);
  chime();
};
$("botQuick").onclick = botSetup;
$("roomQuick").onclick = roomSetup;
function begin(type, color) {
  if (dialog.open) hide();
  worker?.terminate();
  worker = null;
  awaitingCommit = false;
  chess = infinite ? new Infinite() : new Chess();
  size = infinite ? 12 : 8;
  halt();
  left = 4 - size / 2;
  bottom = 5 - size / 2;
  $("camera").hidden = !infinite;
  $("variantTitle").textContent = infinite ? "Chess Infinite" : "Chess Regular";
  gameScreen.classList.toggle("infinite", infinite);
  $("locationInput").value = "";
  mode = type;
  myColor = color;
  flipped = color === "b";
  history = [];
  positions = [chess.fen()];
  reviewPly = null;
  queue = [];
  annotations.reset();
  annotations.setDrawing(false);
  chime("start");
  selected = null;
  result = "";
  gameScreen.hidden = false;
  lobby.hidden = true;
  window.scrollTo(0, 0);
  render();
  if (type === "bot" && color === "b") think();
}
function finishText() {
  if (chess.in_checkmate())
    return "Checkmate · " + side(opposite(chess.turn())) + " wins";
  if (chess.in_stalemate()) return "Draw by stalemate";
  if (chess.insufficient_material()) return "Draw by insufficient material";
  if (chess.in_threefold_repetition()) return "Draw by repetition";
  if (chess.in_draw()) return "Draw by fifty-move rule";
  return "";
}
function apply(move) {
  const played = chess.move(move);
  if (!played) return false;
  awaitingCommit = false;
  history.push(played);
  positions.push(chess.fen());
  annotations.reset();
  if (infinite && reviewPly === null && played.color !== myColor && !selected) {
    const [x, y] = screenPoint(played.to);
    if (x < 0 || x >= size || y < 0 || y >= size)
      centerAt(...coords(played.to));
  }
  // Keep an in-progress premove selection if the opponent moves first.
  if (
    played.color === myColor ||
    (selected && chess.get(selected)?.color !== myColor)
  )
    selected = null;
  result = finishText();
  if (result) {
    queue = [];
    chime("finish");
  } else {
    chime(
      played.promotion
        ? "promotion"
        : /[kq]/.test(played.flags)
          ? "castle"
          : played.captured
            ? "capture"
            : played.color === myColor
              ? "move"
              : "opponent",
    );
    if (chess.in_check()) chime("check");
  }
  render();
  if (reviewPly === null)
    motion(
      $("board"),
      played,
      chess.in_check(),
      result.startsWith("Checkmate"),
      flipped,
    );
  return true;
}
function think() {
  if (result || mode !== "bot" || chess.turn() === myColor) return;
  const fen = chess.fen();
  const game = chess;
  const earliest = performance.now() + 1100 + Math.random() * 1050;
  function answer(move) {
    setTimeout(
      () => {
        if (
          game !== chess ||
          gameScreen.hidden ||
          result ||
          chess.fen() !== fen
        )
          return;
        if (move && apply(move)) tryPremove();
      },
      Math.max(0, earliest - performance.now()),
    );
  }
  function fallback() {
    if (game !== chess || gameScreen.hidden || result) return;
    if (infinite) {
      for (const [from, p] of game.entries())
        if (p.color === game.turn())
          for (const to of game.targets(from))
            if (game.candidate(from, to)) return answer({ from, to });
    } else {
      const moves = game.moves();
      answer(moves[Math.floor(Math.random() * moves.length)]);
    }
  }
  try {
    worker ??= new Worker(
      new URL(infinite ? "./infinite-bot.js" : "./bot.js", import.meta.url),
      { type: "module" },
    );
    worker.onerror = () => {
      worker?.terminate();
      worker = null;
      fallback();
    };
    worker.onmessage = (e) => answer(e.data);
    worker.postMessage({ fen, level });
  } catch {
    fallback();
  }
}
function moveShape(m) {
  return (
    m &&
    typeof m === "object" &&
    (infinite
      ? coords(m.from) && coords(m.to)
      : /^[a-h][1-8]$/.test(m.from) && /^[a-h][1-8]$/.test(m.to)) &&
    (!m.promotion || ["q", "r", "b", "n"].includes(m.promotion))
  );
}
function commitRoom(move) {
  const ply = history.length;
  if (apply(move)) session.send({ kind: "commit", ply, move });
}
function receive(msg) {
  if (gameScreen.hidden || mode !== "room" || result) return;
  if (msg.kind === "resign") {
    result = "You win · opponent resigned";
    chime("finish");
    selected = null;
    if (dialog.open) hide();
    render();
    return;
  }
  if (msg.ply !== history.length || !moveShape(msg.move)) return;
  if (host && msg.kind === "move" && chess.turn() !== myColor) {
    commitRoom(msg.move);
    tryPremove();
  }
  if (!host && msg.kind === "commit" && apply(msg.move)) tryPremove();
}
function submit(move) {
  if (result || awaitingCommit || chess.turn() !== myColor) return;
  if (mode === "room") {
    if (host) commitRoom(move);
    else if (session.send({ kind: "move", ply: history.length, move })) {
      awaitingCommit = true;
      selected = null;
      render();
    }
  } else if (apply(move)) think();
}
function legalMove(move) {
  if (infinite) return chess.candidate(move.from, move.to, move.promotion);
  return chess
    .moves({ square: move.from, verbose: true })
    .find((m) => m.to === move.to && m.promotion === move.promotion);
}
function tryPremove() {
  if (!queue.length || result || chess.turn() !== myColor) return;
  const move = queue.shift();
  if (chess.get(move.from)?.type !== move.piece || !legalMove(move)) {
    queue = [];
    selected = null;
    chime("cancel");
    render();
    return;
  }
  submit(move);
}
function cancelPremove() {
  if (!queue.length) return false;
  queue = [];
  selected = null;
  chime("cancel");
  render();
  return true;
}
$("cancelPremove").onclick = cancelPremove;
function playOrQueue(move, piece) {
  if (result || reviewPly !== null || awaitingCommit) return;
  if (chess.turn() === myColor) {
    if (legalMove(move)) submit(move);
    else chime("cancel");
    return;
  }
  if (queue.length === 5) {
    chime("cancel");
    return;
  }
  queue.push({ ...move, piece });
  selected = null;
  chime("queue");
  render();
}
// Draw the planned line without changing the game used for legality or history.
function projected(position) {
  const changes = new Map();
  for (const m of queue) {
    changes.set(m.from, null);
    changes.set(m.to, { type: m.promotion || m.piece, color: myColor });
    const [x, y] = coords(m.from),
      [a] = coords(m.to);
    if (m.piece === "k" && Math.abs(a - x) === 2) {
      changes.set(square(a > x ? 7 : 0, y), null);
      changes.set(square(a > x ? 5 : 3, y), { type: "r", color: myColor });
    }
  }
  return { get: (s) => (changes.has(s) ? changes.get(s) : position.get(s)) };
}
function possible(from, to) {
  const view = projected(chess),
    p = view.get(from);
  if (!p || p.color !== myColor || from === to) return null;
  const [x, y] = coords(from),
    [a, b] = coords(to),
    dx = Math.abs(a - x),
    dy = Math.abs(b - y);
  const home = myColor === "w" ? 1 : 8,
    dir = myColor === "w" ? 1 : -1;
  const allowed = {
    p:
      (dx <= 1 && b - y === dir) ||
      (dx === 0 && y === home + dir && b - y === 2 * dir),
    r: !dx || !dy,
    n: dx * dy === 2,
    b: dx === dy,
    q: !dx || !dy || dx === dy,
    k:
      Math.max(dx, dy) === 1 || (x === 4 && y === home && dy === 0 && dx === 2),
  };
  if (!allowed[p.type]) return null;
  return {
    from,
    to,
    promotion:
      p.type === "p" && b === (myColor === "w" ? 8 : 1) ? "q" : undefined,
  };
}
function candidateAt(from, to) {
  if (chess.turn() !== myColor) return possible(from, to);
  if (infinite) return chess.candidate(from, to);
  return chess.moves({ square: from, verbose: true }).find((m) => m.to === to);
}
function selectSquare(sq) {
  if (result || awaitingCommit || reviewPly !== null) return;
  if (selected === sq) {
    selected = null;
    renderBoard();
    return;
  }
  if (selected) {
    const from = selected;
    const piece = projected(chess).get(from)?.type;
    const move = candidateAt(from, sq);
    if (move) {
      if (move.promotion) {
        show(
          "promotion",
          "Promote your pawn",
          '<p class="intro">Choose a piece.</p><div class="promo">' +
            ["q", "r", "b", "n"]
              .map(
                (p) =>
                  '<button data-p="' +
                  p +
                  '">' +
                  pieceSVG(myColor + p) +
                  names[p] +
                  "</button>",
              )
              .join("") +
            "</div>",
        );
        modal.querySelectorAll("[data-p]").forEach(
          (btn) =>
            (btn.onclick = () => {
              hide();
              playOrQueue({ from, to: sq, promotion: btn.dataset.p }, piece);
            }),
        );
      } else playOrQueue({ from, to: sq }, piece);
      return;
    }
  }
  selected = projected(chess).get(sq)?.color === myColor ? sq : null;
  if (selected) chime();
  renderBoard();
}
function renderBoard() {
  const position =
    reviewPly === null
      ? chess
      : infinite
        ? new Infinite(positions[reviewPly])
        : new Chess(positions[reviewPly]);
  const view =
    reviewPly === null && queue.length ? projected(position) : position;
  const last = history[(reviewPly ?? history.length) - 1];
  $("board").classList.toggle("overview", infinite && size > 26);
  if (infinite && size > 26) return overview(position, view, last);
  span = infinite ? Math.ceil(size) + 5 : 8;
  originX = infinite ? Math.floor(left) - 2 : 0;
  originY = infinite ? Math.floor(bottom) - 2 : 1;
  const legal = new Set();
  if (selected && reviewPly === null) {
    if (!infinite && chess.turn() === myColor) {
      for (const m of chess.moves({ square: selected, verbose: true }))
        legal.add(m.to);
    } else {
      for (let r = 0; r < span; r++)
        for (let c = 0; c < span; c++) {
          const to = at(r, c);
          if (candidateAt(selected, to)) legal.add(to);
        }
    }
  }
  $("board").style.setProperty("--size", span);
  $("arrows").setAttribute("viewBox", "0 0 " + size + " " + size);
  const check = position.in_check(),
    board = $("board");
  const active = board.contains(document.activeElement)
    ? document.activeElement.dataset.square
    : null;
  let html = "";
  for (let r = 0; r < span; r++)
    for (let f = 0; f < span; f++) {
      const sq = at(r, f),
        [x, y] = coords(sq),
        p = view.get(sq),
        desc = p ? side(p.color) + " " + names[p.type] : "empty";
      const classes = [
        "sq",
        (x + y) % 2 ? "black" : "",
        infinite && y === (flipped ? 1 : 8) ? "homeEdge" : "",
        infinite && y === (flipped ? 8 : 1) ? "bottomEdge" : "",
        last && (last.from === sq || last.to === sq) ? "last" : "",
        selected === sq ? "chosen" : "",
        reviewPly === null && queue.some((m) => m.from === sq || m.to === sq)
          ? "queued"
          : "",
        chess.turn() !== myColor && legal.has(sq) ? "speculative" : "",
        legal.has(sq) ? "legal" : "",
        legal.has(sq) && p ? "capture" : "",
        check && p?.type === "k" && p.color === position.turn()
          ? result.startsWith("Checkmate") && reviewPly === null
            ? "check mate"
            : "check"
          : "",
      ]
        .filter(Boolean)
        .join(" ");
      html +=
        '<button data-square="' +
        sq +
        '" class="' +
        classes +
        '" aria-label="' +
        sq +
        ", " +
        desc +
        '" aria-pressed="' +
        (sq === selected) +
        '">' +
        (p ? pieceSVG(p.color + p.type) : "") +
        (!infinite && f === 0
          ? '<span class="coord rank">' + y + "</span>"
          : "") +
        (!infinite && r === span - 1
          ? '<span class="coord file">' + file(x) + "</span>"
          : "") +
        "</button>";
    }
  board.innerHTML = infinite
    ? '<div id="plane">' +
      html +
      '</div><div id="axis" aria-hidden="true"></div>'
    : html;
  if (infinite) transformPlane();
  else annotations.draw();
  if (active)
    board
      .querySelector('[data-square="' + active + '"]')
      ?.focus({ preventScroll: true });
}
const surface = $("boardSurface");
let gesture = null;
const fingers = new Map();
let pinch;
function spread() {
  const [a, b] = [...fingers.values()];
  return {
    distance: Math.max(
      5,
      Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    ),
    xy: anchor({
      clientX: (a.clientX + b.clientX) / 2,
      clientY: (a.clientY + b.clientY) / 2,
    }),
  };
}
surface.addEventListener(
  "pointerdown",
  (e) => {
    if (!infinite || e.pointerType !== "touch" || annotations.isDrawing())
      return;
    fingers.set(e.pointerId, e);
    surface.setPointerCapture(e.pointerId);
    if (fingers.size >= 2) {
      halt();
      gesture?.ghost?.remove();
      gesture = null;
      pinch = { ...spread(), left, bottom, size };
      e.stopImmediatePropagation();
    }
  },
  true,
);
surface.addEventListener(
  "pointermove",
  (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, e);
    if (!pinch) return;
    const { distance, xy } = spread();
    size = Math.min(
      maxZoom,
      Math.max(3, (pinch.size * pinch.distance) / distance),
    );
    goal = size;
    left = pinch.left + pinch.xy[0] * pinch.size - xy[0] * size;
    bottom = pinch.bottom + pinch.xy[1] * pinch.size - xy[1] * size;
    paint();
  },
  true,
);
for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
  surface.addEventListener(
    event,
    (e) => {
      fingers.delete(e.pointerId);
      if (fingers.size < 2) pinch = null;
    },
    true,
  );
surface.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || e.shiftKey || annotations.isDrawing() || gesture)
    return;
  const cell = e.target.closest("[data-square]");
  if (!cell && !(infinite && size > 26)) return;
  if (infinite) halt();
  const [ax, ay] = anchor(e);
  const from =
    cell?.dataset.square ??
    square(Math.floor(left + ax * size), Math.floor(bottom + ay * size));
  const canMove =
    size <= 26 &&
    !result &&
    !awaitingCommit &&
    reviewPly === null &&
    projected(chess).get(from)?.color === myColor;
  gesture = {
    from,
    x: e.clientX,
    y: e.clientY,
    id: e.pointerId,
    canMove,
    left,
    bottom,
    cell: $("board").clientWidth / size,
  };
  surface.setPointerCapture(e.pointerId);
});
surface.addEventListener("pointermove", (e) => {
  const g = gesture;
  if (g?.id !== e.pointerId) return;
  const dx = e.clientX - g.x,
    dy = e.clientY - g.y;
  if (!g.moved && Math.hypot(dx, dy) < 6) return;
  g.moved = true;
  if (g.canMove) {
    if (!g.ghost) {
      selected = g.from;
      renderBoard();
      const original = $("board").querySelector(
        '[data-square="' + g.from + '"] svg',
      );
      if (!original) return;
      g.ghost = original.cloneNode(true);
      g.ghost.classList.add("dragPiece");
      g.ghost.style.width = g.cell + "px";
      g.ghost.style.height = g.cell + "px";
      document.body.append(g.ghost);
    }
    g.ghost.style.left = e.clientX + "px";
    g.ghost.style.top = e.clientY + "px";
  } else if (infinite) {
    const sign = flipped ? -1 : 1;
    const nx = g.left - sign * (dx / g.cell),
      ny = g.bottom + sign * (dy / g.cell);
    if (nx !== left || ny !== bottom) {
      left = nx;
      bottom = ny;
      paint();
    }
  }
});
surface.addEventListener("pointerup", (e) => {
  const g = gesture;
  if (g?.id !== e.pointerId) return;
  gesture = null;
  g.ghost?.remove();
  const to = document
    .elementFromPoint(e.clientX, e.clientY)
    ?.closest("[data-square]")?.dataset.square;
  if (!g.moved) {
    if (infinite && size > 26) {
      centerAt(...coords(g.from));
      return;
    }
    if (
      e.pointerType === "touch" &&
      queue.some((m) => m.to === g.from) &&
      !selected
    )
      cancelPremove();
    else selectSquare(g.from);
  } else if (g.canMove && to && to !== g.from && selected === g.from)
    selectSquare(to);
});
surface.addEventListener("lostpointercapture", (e) => {
  if (gesture?.id === e.pointerId) {
    gesture.ghost?.remove();
    gesture = null;
  }
});
$("board").onclick = (e) => {
  if (e.detail === 0 && e.target.closest("[data-square]"))
    size > 26
      ? centerAt(...coords(e.target.closest("[data-square]").dataset.square))
      : selectSquare(e.target.closest("[data-square]").dataset.square);
};
function review(ply) {
  const target = Math.max(0, Math.min(history.length, ply));
  const next = target === history.length ? null : target;
  if (reviewPly === next) return;
  reviewPly = next;
  annotations.reset();
  selected = null;
  chime("review");
  render();
}
$("previousMove").onclick = () => review((reviewPly ?? history.length) - 1);
$("nextMove").onclick = () => review((reviewPly ?? history.length) + 1);
$("liveBoard").onclick = () => review(history.length);
document.addEventListener("keydown", (e) => {
  if (
    gameScreen.hidden ||
    dialog.open ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.target.matches("input, textarea, select, [contenteditable]")
  )
    return;
  if (e.key === "Escape") {
    cancelPremove();
    return;
  }
  if (e.key === "End") {
    e.preventDefault();
    review(history.length);
    return;
  }
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  e.preventDefault();
  review((reviewPly ?? history.length) + (e.key === "ArrowLeft" ? -1 : 1));
});
$("history").onclick = (e) => {
  const button = e.target.closest("[data-ply]");
  if (button) review(Number(button.dataset.ply));
};
function player(c) {
  return (
    '<b style="background:' +
    (c === "w" ? "#fffcf1" : "#30352e") +
    '"></b>' +
    (c === myColor ? "You" : mode === "bot" ? level + " bot" : "Your friend") +
    "<small>" +
    side(c) +
    "</small>"
  );
}
function render() {
  renderBoard();
  $("farPlayer").innerHTML = player(flipped ? "w" : "b");
  $("nearPlayer").innerHTML = player(flipped ? "b" : "w");
  const turn = awaitingCommit
    ? "Sending move…"
    : chess.turn() === myColor
      ? "Your move"
      : mode === "bot"
        ? "Bot is thinking…"
        : "Opponent’s move";
  $("status").textContent =
    result || (chess.in_check() ? "Check · " : "") + turn;
  $("matchType").textContent =
    mode === "bot"
      ? level + " bot · You play " + side(myColor)
      : "Room " + roomCode + " · You play " + side(myColor);
  const viewed = reviewPly ?? history.length;
  $("previousMove").disabled = viewed === 0;
  $("nextMove").disabled = reviewPly === null;
  $("liveBoard").disabled = reviewPly === null;
  $("reviewStatus").hidden = reviewPly === null;
  if (reviewPly !== null)
    $("reviewStatus").textContent =
      reviewPly === 0
        ? "Reviewing · Starting position"
        : "Reviewing · Move " +
          Math.ceil(reviewPly / 2) +
          (reviewPly % 2 ? ". " : "… ") +
          history[reviewPly - 1].san;
  $("boardSurface").classList.toggle("reviewing", reviewPly !== null);
  $("cancelPremove").hidden = !queue.length || !!result;
  if (queue.length)
    $("cancelPremove").textContent =
      "Cancel premoves (" +
      queue.length +
      "/5) · " +
      queue.map((m) => m.from + "→" + m.to).join(", ");
  const moveButton = (index) =>
    history[index]
      ? `<button data-ply="${index + 1}" aria-current="${index + 1 === viewed}">${history[index].san}</button>`
      : "";
  let rows = "";
  for (let i = 0; i < history.length; i += 2)
    rows +=
      '<div class="moveRow"><span>' +
      (i / 2 + 1) +
      ".</span>" +
      moveButton(i) +
      moveButton(i + 1) +
      "</div>";
  const list = $("history");
  list.innerHTML = rows || '<span class="empty">The board is set.</span>';
  const activeMove = list.querySelector('[aria-current="true"]');
  if (reviewPly === null) list.scrollTop = list.scrollHeight;
  else if (activeMove)
    list.scrollTop = activeMove.offsetTop - list.clientHeight / 2;
  else list.scrollTop = 0;
  $("endGame").hidden = !!result;
  $("again").hidden = !result;
  $("again").textContent = mode === "bot" ? "Play again" : "Back to game room";
}
$("flip").onclick = () => {
  flipped = !flipped;
  render();
};
function confirmAction(title, body, action, done) {
  show(
    "confirm",
    title,
    '<p class="intro">' +
      body +
      '</p><div class="actions"><button class="secondary" id="keep">Keep playing</button><button class="primary" id="confirmAction">' +
      action +
      "</button></div>",
  );
  $("keep").onclick = hide;
  $("confirmAction").onclick = () => {
    hide();
    done();
  };
}
$("endGame").onclick = () =>
  confirmAction(
    "Resign this game?",
    "Your opponent will win the match.",
    "Resign",
    () => {
      if (result) return;
      if (mode === "room") session.send({ kind: "resign" });
      result = "You resigned · " + side(opposite(myColor)) + " wins";
      chime("finish");
      selected = null;
      worker?.terminate();
      worker = null;
      render();
    },
  );
function leaveGame() {
  halt();
  if (mode === "room" && !result) session?.send({ kind: "resign" });
  stopRoom();
  worker?.terminate();
  worker = null;
  gameScreen.hidden = true;
  lobby.hidden = false;
  const u = new URL(location.href);
  u.searchParams.delete("room");
  window.history.replaceState(null, "", u);
  window.scrollTo(0, 0);
}
function home() {
  if (!$("editor").hidden) {
    editor.close();
    return;
  }
  if (gameScreen.hidden) {
    if (dialog.open) dismiss();
    return;
  }
  if (result) leaveGame();
  else
    confirmAction(
      "Leave the board?",
      "Leaving ends your current match.",
      "Leave game",
      leaveGame,
    );
}
$("home").onclick = home;
$("navPlay").onclick = home;
$("leave").onclick = home;
$("again").onclick = () => {
  if (mode === "bot") botSetup();
  else leaveGame();
};
const invite = new URLSearchParams(location.search).get("room")?.toUpperCase();
if (invite && validCode(invite)) joinForm(invite);
const editor = workshop($, pieceSVG, names, chime);
$("workshop").onclick = editor.open;
