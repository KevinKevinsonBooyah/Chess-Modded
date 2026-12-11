import { Chess } from "./vendor/chess.js";
import { icon } from "./icons.js";
import { makeCode, validCode, openRoom } from "./rooms.js";

import { playEffect } from "./sound.js";
import { boardAnnotations } from "./annotations.js";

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
  '<svg aria-hidden="true" viewBox="0 0 40 40"><use href="assets/pieces.svg#' +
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
  premove = null,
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
  () => flipped,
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
function show(kind, title, body, kicker = "CHESS REGULAR") {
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
    '<div class="guideText"><p><b>White moves first.</b> Select one of your pieces to see its legal moves. Choose a marked square to move or capture.</p><p><b>Trap the king.</b> A king under attack is in check. Checkmate wins the game when the king has no legal escape.</p><p><b>Special moves.</b> Castle by moving your king two squares. A pawn can capture en passant immediately after an adjacent enemy pawn advances two squares. Reach the last rank to choose a promotion.</p><p><b>Board controls.</b> Click a piece and destination during your opponent’s turn to queue one premove. It only plays if legal. Right-drag (or Shift-drag) to draw arrows. Use Left and Right to review moves, or click Live board to return.</p><p><b>Play together.</b> Create a room and send the link or six-character code to a friend. Keep both tabs open during the match.</p></div><button id="gotIt" class="primary full">Got it</button>',
    "GAME GUIDE",
  );
  $("gotIt").onclick = hide;
}
$("guide").onclick = guide;
function chooseMode() {
  show(
    "mode",
    "Chess Regular",
    '<p class="intro">Choose your opponent.</p><div class="stack"><button id="chooseBot" class="primary"><span>' +
      icon("bot") +
      'Play vs bot</span>→</button><button id="chooseRoom" class="secondary"><span>' +
      icon("users") +
      "Play a friend</span>→</button></div>",
  );
  $("chooseBot").onclick = botSetup;
  $("chooseRoom").onclick = roomSetup;
}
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
    onStart() {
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
$("regular").onclick = chooseMode;
$("botQuick").onclick = botSetup;
$("roomQuick").onclick = roomSetup;
function begin(type, color) {
  if (dialog.open) hide();
  worker?.terminate();
  worker = null;
  awaitingCommit = false;
  chess = new Chess();
  mode = type;
  myColor = color;
  flipped = color === "b";
  history = [];
  positions = [chess.fen()];
  reviewPly = null;
  premove = null;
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
  // Keep an in-progress premove selection if the opponent moves first.
  if (
    played.color === myColor ||
    (selected && chess.get(selected)?.color !== myColor)
  )
    selected = null;
  result = finishText();
  if (result) {
    premove = null;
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
  return true;
}
function think() {
  if (result || mode !== "bot" || chess.turn() === myColor) return;
  const fen = chess.fen();
  const useFallback = () => {
    if (!gameScreen.hidden && !result && chess.fen() === fen) {
      const moves = chess.moves();
      if (apply(moves[Math.floor(Math.random() * moves.length)])) tryPremove();
    }
  };
  try {
    worker ??= new Worker(new URL("./bot.js", import.meta.url), {
      type: "module",
    });
    worker.onerror = () => {
      worker?.terminate();
      worker = null;
      useFallback();
    };
    worker.onmessage = (e) => {
      if (!gameScreen.hidden && !result && chess.fen() === fen && apply(e.data))
        tryPremove();
    };
    worker.postMessage({ fen, level });
  } catch {
    useFallback();
  }
}
function moveShape(m) {
  return (
    m &&
    typeof m === "object" &&
    /^[a-h][1-8]$/.test(m.from) &&
    /^[a-h][1-8]$/.test(m.to) &&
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
function tryPremove() {
  if (!premove || result || chess.turn() !== myColor) return;
  const { piece, ...move } = premove;
  premove = null;
  const legal =
    chess.get(move.from)?.type === piece &&
    chess
      .moves({ square: move.from, verbose: true })
      .some(
        (candidate) =>
          candidate.to === move.to && candidate.promotion === move.promotion,
      );
  if (legal) submit(move);
  else {
    chime("cancel");
    render();
  }
}
function cancelPremove() {
  if (!premove) return;
  premove = null;
  selected = null;
  chime("cancel");
  render();
}
$("cancelPremove").onclick = cancelPremove;

function playOrQueue(move, piece) {
  if (result || reviewPly !== null || awaitingCommit) return;
  if (chess.turn() === myColor) {
    if (
      chess
        .moves({ square: move.from, verbose: true })
        .some(
          (candidate) =>
            candidate.to === move.to && candidate.promotion === move.promotion,
        )
    )
      submit(move);
    else chime("cancel");
    return;
  }
  premove = { ...move, piece };
  selected = null;
  chime("queue");
  render();
}
// Premove candidates ignore check and allow speculative pawn captures.
// The live rules engine validates the actual position before any move is sent.
function destinations(from) {
  if (chess.turn() === myColor)
    return chess.moves({ square: from, verbose: true });
  const position = chess.fen().split(" ");
  position[1] = myColor;
  position[3] = "-";
  const candidate = new Chess(position.join(" "));
  const moves = candidate.moves({ square: from, verbose: true, legal: false });
  if (chess.get(from)?.type !== "p") return moves;
  const rank = Number(from[1]) + (myColor === "w" ? 1 : -1);
  for (const offset of [-1, 1]) {
    const to = String.fromCharCode(from.charCodeAt(0) + offset) + rank;
    if (/^[a-h][1-8]$/.test(to) && !chess.get(to)) {
      moves.push({ to, promotion: rank === 1 || rank === 8 ? "q" : undefined });
    }
  }
  return moves;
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
    const piece = chess.get(from)?.type;
    const move = destinations(from).find((candidate) => candidate.to === sq);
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
  selected = chess.get(sq)?.color === myColor ? sq : null;
  if (selected) chime();
  renderBoard();
}
function renderBoard() {
  const position = reviewPly === null ? chess : new Chess(positions[reviewPly]);
  const legal = new Set(
    selected && reviewPly === null
      ? destinations(selected).map((move) => move.to)
      : [],
  );
  const last = history[(reviewPly ?? history.length) - 1],
    check = position.in_check(),
    board = $("board");
  const active = board.contains(document.activeElement)
    ? document.activeElement.dataset.square
    : null;
  const files = flipped ? "hgfedcba" : "abcdefgh",
    ranks = flipped ? "12345678" : "87654321";
  let html = "";
  for (let r = 0; r < 8; r++)
    for (let f = 0; f < 8; f++) {
      const sq = files[f] + ranks[r],
        p = position.get(sq),
        desc = p ? side(p.color) + " " + names[p.type] : "empty";
      const classes = [
        "sq",
        (r + f) % 2 ? "black" : "",
        last && (last.from === sq || last.to === sq) ? "last" : "",
        selected === sq ? "chosen" : "",
        reviewPly === null && (premove?.from === sq || premove?.to === sq)
          ? "queued"
          : "",
        chess.turn() !== myColor && legal.has(sq) ? "speculative" : "",
        legal.has(sq) ? "legal" : "",
        legal.has(sq) && p ? "capture" : "",
        check && p?.type === "k" && p.color === position.turn() ? "check" : "",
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
        (f === 0 ? '<span class="coord rank">' + ranks[r] + "</span>" : "") +
        (r === 7 ? '<span class="coord file">' + files[f] + "</span>" : "") +
        "</button>";
    }
  board.innerHTML = html;
  annotations.draw();
  if (active)
    board
      .querySelector('[data-square="' + active + '"]')
      ?.focus({ preventScroll: true });
}
$("board").onclick = (e) => {
  const square = e.target.closest("[data-square]");
  if (square) selectSquare(square.dataset.square);
};
function review(ply) {
  const target = Math.max(0, Math.min(history.length, ply));
  const next = target === history.length ? null : target;
  if (reviewPly === next) return;
  reviewPly = next;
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
  $("cancelPremove").hidden = !premove || !!result;
  if (premove)
    $("cancelPremove").textContent =
      `Cancel premove · ${premove.from} → ${premove.to}`;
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
