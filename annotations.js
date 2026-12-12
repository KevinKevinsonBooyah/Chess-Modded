export function boardAnnotations(
  surface,
  overlay,
  clear,
  toggle,
  point,
  cancel,
) {
  const marks = new Map();
  let drag = null;
  const isDrawing = () => toggle.getAttribute("aria-pressed") === "true";
  function setDrawing(enabled) {
    toggle.setAttribute("aria-pressed", enabled);
    surface.classList.toggle("drawing", enabled);
  }
  toggle.onclick = () => setDrawing(!isDrawing());
  function shape({ from, to, ctrl, alt, shift }) {
    const single = from === to;
    const color = alt
      ? "#4695ef"
      : shift
        ? "#62be52"
        : ctrl
          ? single
            ? "#f9d14d"
            : "#f34e47"
          : single
            ? "#fa5252"
            : "#ffa330";
    const [x, y] = point(from),
      [a, b] = point(to);
    if (single)
      return `<rect x="${x - 0.5}" y="${y - 0.5}" width="1" height="1" fill="${color}" opacity=".62"/>`;
    const dx = a - x,
      dy = b - y;
    const knight = Math.abs(dx * dy) === 2;
    const bendX = knight && Math.abs(dx) === 2 ? a : x;
    const bendY = knight && Math.abs(dy) === 2 ? b : y;
    const angle = Math.atan2(b - bendY, a - bendX);
    const endX = a - 0.29 * Math.cos(angle),
      endY = b - 0.29 * Math.sin(angle);
    return `<g opacity=".86"><path d="M${x} ${y} L${bendX} ${bendY} L${endX} ${endY}" stroke="${color}" stroke-width=".19" stroke-linejoin="round"/><path transform="translate(${a} ${b}) rotate(${(angle * 180) / Math.PI})" d="M.14 0L-.36 -.30V.30Z" fill="${color}"/></g>`;
  }
  function draw() {
    overlay.innerHTML = [...marks.values(), ...(drag?.to ? [drag] : [])]
      .map(shape)
      .join("");
    clear.disabled = !marks.size;
  }
  function reset() {
    marks.clear();
    drag = null;
    draw();
  }
  const hit = (e) =>
    document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-square]")
      ?.dataset.square;
  surface.oncontextmenu = (e) => e.preventDefault();
  surface.addEventListener("pointerdown", (e) => {
    if (e.button !== 2 && !(e.button === 0 && (isDrawing() || e.shiftKey))) {
      if (e.button === 0) reset();
      return;
    }
    const from = hit(e);
    if (!from) return;
    e.preventDefault();
    if (e.button === 2 && cancel()) return;
    drag = {
      from,
      to: from,
      id: e.pointerId,
      ctrl: e.ctrlKey,
      shift: e.shiftKey,
      alt: e.altKey,
    };
    surface.setPointerCapture(e.pointerId);
    draw();
  });
  surface.addEventListener("pointermove", (e) => {
    if (drag?.id === e.pointerId) {
      drag.to = hit(e);
      draw();
    }
  });
  surface.addEventListener("pointerup", (e) => {
    if (drag?.id !== e.pointerId) return;
    drag.to = hit(e);
    if (drag.to) {
      const key = drag.from + ":" + drag.to;
      const old = marks.get(key);
      if (
        old &&
        old.ctrl === drag.ctrl &&
        old.shift === drag.shift &&
        old.alt === drag.alt
      )
        marks.delete(key);
      else marks.set(key, drag);
    }
    drag = null;
    draw();
  });
  surface.addEventListener("lostpointercapture", () => {
    drag = null;
    draw();
  });
  surface.addEventListener(
    "click",
    (e) => {
      if (isDrawing() || e.shiftKey) e.stopPropagation();
    },
    true,
  );
  clear.onclick = reset;
  return { draw, reset, setDrawing, isDrawing };
}
