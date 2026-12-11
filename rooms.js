const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const validCode = (code) => /^[A-HJ-NP-Z2-9]{6}$/.test(code);
const prefix = "chess-modded-v1-";
export function makeCode() {
  return Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (n) => alphabet[n % 32],
  ).join("");
}
// One open channel reserves the guest seat. Only the host commits game moves.
export function openRoom({
  code,
  host,
  onReady,
  onStart,
  onMessage,
  onFailure,
}) {
  let peer,
    channel,
    started = false,
    closed = false,
    timer;
  function clean() {
    closed = true;
    clearTimeout(timer);
    channel?.close();
    peer?.destroy();
  }
  function fail(message) {
    if (closed) return;
    clean();
    onFailure(message);
  }
  function deadline(message) {
    clearTimeout(timer);
    timer = setTimeout(() => fail(message), 20000);
  }
  function send(data) {
    if (!channel?.open || closed) return false;
    try {
      channel.send(data);
      return true;
    } catch {
      fail("The connection to your friend closed.");
      return false;
    }
  }
  function bind(c) {
    if (channel) {
      c.on("open", () => {
        c.send({ kind: "full" });
        setTimeout(() => c.close(), 350);
      });
      return;
    }
    channel = c;
    if (host) deadline("Your friend could not establish a connection. Try creating another room.");
    c.on("open", () => {
      if (closed) return;
      if (host) {
        clearTimeout(timer);
        started = true;
        send({ kind: "start" });
        onStart();
      }
    });
    c.on("data", (msg) => {
      if (closed || !msg || typeof msg !== "object") return;
      if (!host && !started) {
        if (msg.kind === "full")
          return fail("This room already has two players.");
        if (msg.kind === "start") {
          clearTimeout(timer);
          started = true;
          onStart();
        }
      } else if (started) onMessage(msg);
    });
    c.on("error", () => fail("The connection to your friend was interrupted."));
    c.on("close", () =>
      fail(
        started
          ? "Your friend disconnected."
          : "The room closed before the match started.",
      ),
    );
  }
  async function connect() {
    try {
      await import("./vendor/peerjs.min.js");
      if (closed) return;
      const peerId = host ? prefix + code : prefix + "guest-" + crypto.randomUUID();
      peer = new window.Peer(peerId, { debug: 0 });
      deadline(
        "The room service could not connect. Try again or switch networks.",
      );
      peer.on("open", () => {
        if (closed) return;
        if (host) {
          clearTimeout(timer);
          onReady();
        } else {
          deadline(
            "Could not reach the host. Check the code or try another network.",
          );
          bind(
            peer.connect(prefix + code, {
              reliable: true,
              serialization: "json",
            }),
          );
        }
      });
      peer.on("connection", (c) => {
        if (host) bind(c);
        else c.close();
      });
      peer.on("disconnected", () => {
        if (!closed && !started)
          fail("Lost contact with the room service. Try again.");
      });
      peer.on("error", (e) => {
        if (
          started &&
          channel?.open &&
          ["network", "server-error", "socket-error", "socket-closed"].includes(
            e.type,
          )
        )
          return;
        fail(
          e.type === "peer-unavailable"
            ? "Room not found. Check the code and make sure the host is waiting."
            : e.type === "unavailable-id"
              ? "That room code is taken. Create a new room."
              : "Could not connect to the room service. Please try again.",
        );
      });
    } catch {
      queueMicrotask(() =>
        fail("Online rooms need WebRTC and a connection to the room service."),
      );
    }
  }
  connect();
  return { send, close: clean };
}
