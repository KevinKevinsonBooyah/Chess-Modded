export function boardAnnotations(surface, overlay, clear, toggle, flipped) {
  const arrows = new Map();
  let drag = null;
  const isDrawing = () => toggle.getAttribute("aria-pressed") === "true";
  function setDrawing(enabled) {
    toggle.setAttribute("aria-pressed", enabled);
    surface.classList.toggle("drawing", enabled);
  }
  toggle.onclick = () => setDrawing(!isDrawing());
  const point = (sq) => {
    const x = sq.charCodeAt(0) - 97,
      y = Number(sq[1]) - 1;
    return flipped() ? [7.5 - x, 0.5 + y] : [0.5 + x, 7.5 - y];
  };
  function draw() {
    const shapes = [...arrows.values(), ...(drag?.to ? [drag] : [])];
    overlay.innerHTML =
      '<defs><marker id="arrow-tip" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto"><path d="M0 0 4 2 0 4Z" fill="context-stroke"/></marker></defs>' +
      shapes
        .map(({ from, to }) => {
          const [x, y] = point(from),
            [tx, ty] = point(to);
          if (from === to)
            return '<circle cx="' + x + '" cy="' + y + '" r=".36"/>';
          const length = Math.hypot(tx - x, ty - y);
          const ex = tx - (0.14 * (tx - x)) / length,
            ey = ty - (0.14 * (ty - y)) / length;
          return (
            '<path d="M' +
            x +
            " " +
            y +
            "L" +
            ex +
            " " +
            ey +
            '" marker-end="url(#arrow-tip)"/>'
          );
        })
        .join("");
    clear.disabled = !arrows.size;
  }
  const squareAt = (event) =>
    document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest("[data-square]")?.dataset.square;
  surface.addEventListener("contextmenu", (event) => event.preventDefault());
  surface.addEventListener("pointerdown", (event) => {
    if (
      event.button !== 2 &&
      !(event.button === 0 && (event.shiftKey || isDrawing()))
    )
      return;
    const from = squareAt(event);
    if (!from) return;
    event.preventDefault();
    drag = { from, to: from, id: event.pointerId };
    surface.setPointerCapture(event.pointerId);
    draw();
  });
  surface.addEventListener("pointermove", (event) => {
    if (drag?.id !== event.pointerId) return;
    drag.to = squareAt(event);
    draw();
  });
  surface.addEventListener("pointerup", (event) => {
    if (drag?.id !== event.pointerId) return;
    const to = squareAt(event);
    if (to) {
      const { from } = drag,
        key = from + to;
      if (arrows.has(key)) arrows.delete(key);
      else arrows.set(key, { from, to });
    }
    drag = null;
    draw();
  });
  surface.addEventListener("lostpointercapture", () => {
    if (drag) {
      drag = null;
      draw();
    }
  });
  surface.addEventListener(
    "click",
    (event) => {
      if (event.shiftKey || isDrawing()) event.stopPropagation();
    },
    true,
  );
  function reset() {
    arrows.clear();
    drag = null;
    draw();
  }
  clear.onclick = reset;
  return { draw, reset, setDrawing };
}
