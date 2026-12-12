// Piping Server pairs one HTTPS sender with one receiver at a path.
// Only the invitation uses the short room code. Each match gets fresh,
// unguessable paths and independent ordered message streams for each player.
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const root = "https://ppng.io/chess-modded-v2/";
const idle = 25000;
const maxSilence = 85000;
export const validCode = (code) => /^[A-HJ-NP-Z2-9]{6}$/.test(code);
export function makeCode() {
  return Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (n) => alphabet[n % alphabet.length],
  ).join("");
}
const validToken = (token) =>
  typeof token === "string" && /^[a-f0-9]{32}$/.test(token);
const token = () => crypto.randomUUID().replaceAll("-", "");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export function openRoom({
  code,
  host,
  onReady,
  onStart,
  infinite,
  onMessage,
  onFailure,
}) {
  const life = new AbortController();
  const lobby = root + "room/" + code;
  let match = "",
    sending = Promise.resolve(),
    outNum = 0,
    inNum = 0,
    started = false;
  let heartbeat,
    lastSent = 0,
    lastReceived = 0,
    closing = false;
  const incoming = host ? "black" : "white",
    outgoing = host ? "white" : "black";
  function stop() {
    clearInterval(heartbeat);
    life.abort();
    window.removeEventListener("pagehide", close);
  }
  function fail(message) {
    if (closing || life.signal.aborted) return;
    stop();
    onFailure(message);
  }
  async function transfer(url, body, timeout) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (life.signal.aborted) throw new Error("Closed");
    life.signal.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(abort, timeout);
    try {
      const options = {
        signal: controller.signal,
        cache: "no-store",
        referrerPolicy: "no-referrer",
        credentials: "omit",
      };
      if (body !== undefined) {
        options.method = "POST";
        options.body = JSON.stringify(body);
      }
      const response = await fetch(url, options);
      if (!response.ok) throw new Error("Transfer failed");
      const text = await response.text();
      if (body !== undefined) {
        if (!text.includes("Sent successfully")) throw new Error("No receiver");
        return;
      }
      if (text.length > 2048) throw new Error("Invalid room message");
      return JSON.parse(text);
    } finally {
      clearTimeout(timer);
      life.signal.removeEventListener("abort", abort);
    }
  }
  function transmit(packet) {
    const url = match + "/" + outgoing + "/" + outNum++;
    lastSent = Date.now();
    sending = sending
      .then(() => transfer(url, packet, maxSilence))
      .catch(() => {
        fail("Connection lost · the game has ended.");
      });
    return sending;
  }
  function send(message) {
    if (!started || closing || life.signal.aborted) return false;
    transmit({ game: message });
    return true;
  }
  async function listen() {
    while (!life.signal.aborted && !closing) {
      let packet;
      try {
        packet = await transfer(
          match + "/" + incoming + "/" + inNum,
          undefined,
          maxSilence,
        );
      } catch {
        if (life.signal.aborted || closing) return;
        if (Date.now() - lastReceived >= maxSilence)
          return fail("Your friend disconnected.");
        await sleep(600);
        continue;
      }
      inNum++;
      lastReceived = Date.now();
      if (packet?.left) return fail("Your friend left the room.");
      if (packet?.game && typeof packet.game === "object")
        onMessage(packet.game);
    }
  }
  function start(secret, variant) {
    if (life.signal.aborted || closing) return;
    match = root + "match/" + secret;
    started = true;
    lastSent = lastReceived = Date.now();
    onStart(variant);
    listen();
    heartbeat = setInterval(() => {
      if (Date.now() - lastReceived > maxSilence)
        return fail("Your friend disconnected.");
      if (Date.now() - lastSent >= idle) transmit({ ping: true });
    }, 5000);
  }
  function close() {
    if (closing || life.signal.aborted) return;
    closing = true;
    clearInterval(heartbeat);
    if (!started) {
      stop();
      return;
    }
    // Give already queued moves or a resignation a chance to reach the peer.
    const grace = setTimeout(stop, 5500);
    transmit({ left: true }).finally(() => {
      clearTimeout(grace);
      stop();
    });
  }
  window.addEventListener("pagehide", close);
  async function hostRoom() {
    onReady();
    let failures = 0;
    while (!life.signal.aborted && !closing) {
      let hello;
      const since = Date.now();
      try {
        hello = await transfer(lobby, undefined, 60000);
        failures = 0;
      } catch {
        if (life.signal.aborted || closing) return;
        if (Date.now() - since < 15000 && ++failures >= 3) {
          if (!started)
            fail("The room service is unavailable. Please try again.");
          return;
        }
        await sleep(750);
        continue;
      }
      if (!validToken(hello?.guest)) continue;
      const reply = root + "reply/" + hello.guest;
      if (started) {
        transfer(reply, { full: true }, 10000).catch(() => {});
        continue;
      }
      const secret = token();
      try {
        await transfer(reply, { match: secret, infinite }, 22000);
        start(secret, infinite);
      } catch {
        /* A guest who cancels before accepting leaves the room open. */
      }
    }
  }
  async function joinRoom() {
    const guest = token();
    try {
      await transfer(lobby, { guest }, 22000);
      const reply = await transfer(root + "reply/" + guest, undefined, 22000);
      if (reply?.full) return fail("This room already has two players.");
      if (!validToken(reply?.match)) throw new Error("Invalid invitation");
      start(reply.match, reply.infinite === true);
    } catch {
      fail(
        "Could not reach this room. Check the code and keep the host’s tab open.",
      );
    }
  }
  if (host) queueMicrotask(hostRoom);
  else joinRoom();
  return { send, close };
}
