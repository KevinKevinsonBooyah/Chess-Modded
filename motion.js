import { coords, square } from "./infinite.js?v=3";
export function motion(board, m, check, mate, flipped = false) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cell = (s) => board.querySelector('[data-square="' + s + '"]');
  const [x, y] = coords(m.from),
    [a, b] = coords(m.to);
  const distance = Math.hypot(a - x, b - y);
  const duration = Math.min(410, 150 + distance * 29);
  function glide(from, to) {
    const dst = cell(to),
      src = cell(from),
      img = dst?.querySelector("svg");
    if (!img) return;
    const r = src?.getBoundingClientRect(),
      t = dst.getBoundingClientRect();
    const scale = dst.clientWidth / t.width,
      sign = flipped ? -1 : 1,
      dx = r
        ? (r.left - t.left) * scale
        : ((sign * (x - a)) / distance) * dst.clientWidth * 6,
      dy = r
        ? (r.top - t.top) * scale
        : ((sign * (b - y)) / distance) * dst.clientWidth * 6;
    dst.style.zIndex = 4;
    img.animate(
      [
        { transform: "translate(" + dx + "px," + dy + "px)" },
        { transform: "translate(0,0)" },
      ],
      { duration, easing: "cubic-bezier(.18,.64,.28,1)" },
    ).onfinish = () => (dst.style.zIndex = "");
    if (distance >= 3) burst(dst, dx, dy, false);
  }
  function burst(dst, dx, dy, red) {
    for (let i = 0; i < (red ? 19 : 12); i++) {
      const spark = document.createElement("i"),
        angle = i * 2.4,
        f = i / 13;
      spark.className = "spark";
      spark.style.color = spark.style.background = red
        ? i % 2
          ? "#ff503e"
          : "#ffc278"
        : i % 2
          ? "#ffe190"
          : "#fffceb";
      dst.append(spark);
      const len = dst.clientWidth * (0.4 + Math.random() * 0.5);
      const start = red
        ? "scale(1.7)"
        : "translate(" + dx * f + "px," + dy * f + "px)";
      const end =
        "translate(" +
        ((red ? 0 : dx * f) + Math.cos(angle) * len * (red ? 1 : 0.3)) +
        "px," +
        ((red ? 0 : dy * f) + Math.sin(angle) * len * (red ? 1 : 0.3)) +
        "px) scale(0)";
      spark.animate(
        [
          { transform: start, opacity: 1 },
          { transform: end, opacity: 0 },
        ],
        {
          duration: red ? 670 : 360,
          delay: red ? duration * 0.72 : duration * (1 - Math.sqrt(f)),
          fill: "both",
          easing: "ease-out",
        },
      ).onfinish = () => spark.remove();
    }
  }
  glide(m.from, m.to);
  if (m.flags === "k" || m.flags === "q")
    glide(square(a === 6 ? 7 : 0, y), square(a === 6 ? 5 : 3, y));
  const king = check && board.querySelector(".check");
  if (!king) return;
  burst(king, 0, 0, true);
  const img = king.querySelector("svg");
  if (mate)
    img?.animate(
      [
        { transform: "none" },
        { transform: "rotate(-12deg)" },
        { transform: "translateY(12%) rotate(90deg)", offset: 0.75 },
        { transform: "translateY(12%) rotate(82deg)" },
      ],
      { duration: 760, delay: duration, fill: "both", easing: "ease-in" },
    );
}
