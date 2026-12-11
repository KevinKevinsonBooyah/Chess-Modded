const shapes = {
  bot: '<rect x="3" y="7" width="18" height="13" rx="4"/><path d="M12 3v4M8 12v2m8-2v2m-6 3h4"/>',
  users:
    '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m1 3a5 5 0 0 1 4 5"/>',
  rook: '<path d="M4 3h4v4h2V3h4v4h2V3h4v8l-3 3 1 4H6l1-4-3-3zM5 21h14" stroke-width="1.8"/>',
  infinity:
    '<path d="M12 12C8 5 2 6 2 12s6 7 10 0 10-6 10 0-6 7-10 0z" stroke-width="2.2"/>',
  workshop:
    '<path d="m5 19 8.7-8.7a5.5 5.5 0 0 1 6.6-6.8l-3.8 3.8 2.2 2.2 3.4-3.4a5.5 5.5 0 0 1-7 6.4L7 21a1.5 1.5 0 0 1-2-2ZM3 3v5m-2-2.5h4m2.5 4v3m-1.5-1.5h3"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 1 1 8 0v3"/>',
  quiet: '<path d="m11 5-5 4H3v6h3l5 4zM16 9l5 6m0-6-5 6"/>',
  sound:
    '<path d="m11 5-5 4H3v6h3l5 4zM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
};
export function icon(name) {
  return (
    '<svg aria-hidden="true" class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    shapes[name] +
    "</svg>"
  );
}
