// CACHE region 15184 floor 0. Inferred playable rectangle inside the tomb.
// Reuse coordinates for the void so the engine needn't switch scenes mid-run.
export const center = [32, 34];
export const floor = [];
for (let y = 23; y <= 45; y++) for (let x = 22; x <= 42; x++) floor.push([x, y]);
// OBS Outside Y3k7Kc7xmn5NN4hLyC94WQ and cWzt-Ete93nYAkePYl1PvA.
// CACHE region 15696 plane 1, objects 45646..45648 at y 37 through 45.
export const rowWidth = (y) => Math.min(21, 9 + 2 * (y - 37));
export const finalFloor = floor.filter(([x, y]) => y >= 37 && Math.abs(x - 32) < rowWidth(y) / 2);
// OBS 45646..45648 disappear independently. Only the outer row can be partial.
export function supported([x, y], state) {
  return y <= state.edge && !(state.fall?.y === y && state.fall.at[x] <= state.tick);
}
// OBS 2220..2223 begin after 60 client cycles plus six per tile from
// (32,37), or 90 plus six at Standard, whose slam clips are slower.
// Overclocked's are inferred to be the slower ones.
export const slamDelay = ([x, y], slow = false) => (slow ? 3 : 2) + Math.max(Math.abs(x - 32), y - 37) / 5;
// WIKI simultaneous UFOs leave refuge beside the stairs. Inferred from
// sidb's published region 15184 markers (YouTube e980Qf-I87E).
export const stairs = [
  [31, 46],
  [33, 46],
];
// OBS 0BroP9WsrWeD8xn5aRj1Lg +313 at (25,46), other captures at x21.
// The 2235 and 2236 footprints reach all four edges. OBS the corners
// too: 2234-2236 fill a 23 x 25 rectangle, each corner 54 times.
export const shieldFloor = [];
for (let y = 22; y <= 46; y++) for (let x = 21; x <= 43; x++) shieldFloor.push([x, y]);
export const key = ([x, y]) => x + 64 * y; // CACHE local stride
export const distance = ([x, y], [a, b]) => Math.max(Math.abs(x - a), Math.abs(y - b));

export function trough(side) {
  const sign = side === "east" ? 1 : -1;
  // OBS 2196 discharge fans into three lanes on each side.
  return floor.filter(([x, y]) => {
    const dx = (x - 32) * sign,
      dy = Math.abs(y - 34);
    return ((dx === 2 || dx === 3) && dy === 0) || (dx === 4 && dy <= 1) || (dx >= 5 && (dy === 0 || dy === 2));
  });
}
// OBS objects 45748/45750 and 45749/45751, including the outer edge.
export function droneCenters(side) {
  const result = [];
  for (let x = 23; x <= 41; x += 3)
    for (let y = 22; y <= 46; y += 3) {
      if (x === 32 && y === 34) continue;
      if (((x - 23 + y - 22) / 3) % 2 === (side === "west" ? 1 : 0)) result.push([x, y]);
    }
  return result;
}
export function drones(side) {
  const centers = droneCenters(side);
  // Inferred 3x3 contact area around each recorded anchor.
  return floor.filter((tile) => centers.some((p) => distance(p, tile) <= 1));
}
export function circle(tile, radius, tiles = floor) {
  return tiles.filter((p) => distance(tile, p) <= radius);
}
export function beams(type, step, origin) {
  // WIKI axes converge, four arms rotate, skull's cardinal neighbours are safe.
  if (type === "skull")
    return circle(origin, 3, shieldFloor).filter(
      ([x, y]) =>
        !(distance(origin, [x, y]) <= 2 && (x === origin[0] || y === origin[1]) && distance(origin, [x, y]) > 0),
    );
  return shieldFloor.filter(([x, y]) => {
    const dx = x - 32,
      dy = y - 34;
    if (type === "converge") {
      // OBS 2235 fronts advance from the outer tips toward the pillar.
      const vertical = step < 12;
      const [along, across] = vertical ? [Math.abs(dy), Math.abs(dx)] : [Math.abs(dx), Math.abs(dy)];
      const width = vertical ? (along === 2 ? 0 : along - 1) : along;
      const cap = along === (vertical ? 12 : 11) ? 10 : 9;
      return along >= 2 && across <= Math.min(cap, width) && (vertical ? 12 : 11) - along + across === step % 12;
    }
    // OBS 2236 and 2234 cover five 18-degree sectors per quarter turn.
    // The cardinal tiles belong to both sectors adjoining the axis.
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 2) return false;
    const sector = step % 5;
    if (!dx || !dy) return sector <= 1;
    const angle = (Math.atan2(dx, dy) * 10) / Math.PI;
    return ((-Math.floor(angle) % 5) + 5) % 5 === sector;
  });
}
export const safe = (x, slam) => (slam === "east" ? x < 32 : slam === "west" ? x > 32 : x === 32); // WIKI
// OBS the solo clear HZBO722IUL1TfbDWUIzAYA: four, five, six and seven
// skulls on these tiles. Duos and trios had 9, 10, 13 and 15.
export const layouts = [
  [
    [29, 42],
    [32, 40],
    [32, 44],
    [35, 42],
  ],
  [
    [28, 44],
    [30, 41],
    [32, 44],
    [34, 41],
    [36, 44],
  ],
  [
    [30, 40],
    [30, 42],
    [30, 44],
    [34, 40],
    [34, 42],
    [34, 44],
  ],
  [
    [26, 41],
    [28, 44],
    [30, 41],
    [32, 44],
    [34, 41],
    [36, 44],
    [38, 41],
  ],
];
// WIKI Energy Siphon pushes a player off a spawn tile without damage.
// Inferred tie-break toward the inside of the platform.
export function displaceFromSkulls(pos, positions) {
  const occupied = new Set(positions.map(key));
  if (!occupied.has(key(pos))) return null;
  return finalFloor
    .filter((p) => distance(p, pos) === 1 && !occupied.has(key(p)))
    .sort(([x, y], [a, b]) => (x - 32) ** 2 + (y - 41) ** 2 - (a - 32) ** 2 - (b - 41) ** 2)[0];
}
export function markers(state, flat = false) {
  const guides = state.config?.wardenMarkers;
  if (!guides && !flat) return [];
  const result = new Map();
  function paint(tile, color, opacity = 0.65, label) {
    result.set(key(tile), { x: tile[0], y: tile[1], color, opacity, ...(label ? { label } : {}) });
  }
  if (state.phase === "obelisk") {
    if (guides)
      for (const side of ["east", "west"]) {
        for (const p of trough(side)) paint(p, side === "east" ? "#FFA634" : "#4FD7FA", 0.36);
        paint([side === "east" ? 36 : 28, 34], "#FFDF8F", 0.75, side === "east" ? "Tumeken" : "Elidinis");
      }
    if (flat) for (const tile of state.energy ?? []) paint(tile, "#ffed9c", 1, "◆");
  }
  if (
    guides &&
    state.phase === "obelisk" &&
    state.warnings.filter((h) => h.source.endsWith(" drones")).length === 2
  )
    for (const tile of stairs) paint(tile, "#37F597", 0.8, "Stairs");
  if (guides && state.coreTile) paint(state.coreTile, "#ffed9c", 1, "Core");
  if (state.phase === "siphons" && state.tick >= state.siphonAt && state.returnAt == null) {
    // Inferred practice route from sNjEZ09ZRR4, region 15696.
    if (guides) for (const x of [26, 38]) paint([x, 42], "#60d6ff", 0.65, "Skip");
    for (const [i, p] of state.skullTiles.entries()) {
      const label = guides ? String(state.reverseMarkers ? state.skullTiles.length - i : i + 1) : undefined;
      if (state.tick < state.spawnAt) paint(p, "#f7ba56", 0.55, label);
      else if (state.activeSkulls.some((tile) => key(tile) === key(p)))
        paint(p, "#ff917a", 0.7, label);
    }
  }
  if (guides && state.phase === "final" && !state.waveEnd) {
    for (const x of [31, 32, 33]) paint([x, 40], safe(x, state.slam) ? "#37F597" : "#FB6B42", 0.8);
  }
  if (state.phase === "enrage") {
    if (flat)
      for (const tile of finalFloor)
        if (!supported(tile, state)) {
          paint(tile, "#1D0D2B", 0.96);
          result.get(key(tile)).fillOpacity = 1;
        }
    if (
      (guides || flat) &&
      (state.fall?.y === state.edge || (state.collapseAt !== null && state.collapseAt - state.tick <= 3))
    )
      for (const p of finalFloor) if (p[1] === state.edge && supported(p, state)) paint(p, "#FF9339", 0.95);
  }
  // The game marks attacks only with its own graphics. Tile highlights
  // are a practice aid, and stand in for the models in the 2D view.
  // The most imminent impact owns the tile when attacks overlap.
  if (guides || flat) {
    for (const warning of [...state.warnings].sort((a, b) => b.due - a.due))
      for (const tile of warning.tiles) {
        if (state.phase === "enrage" && !supported(tile, state)) continue;
        const urgent = warning.due - state.tick <= 1;
        const color =
          warning.source === "Red lightning"
            ? "#ff626b"
            : warning.source === "Obelisk windmill"
              ? "#57ceff"
              : warning.source === "Imprisonment"
                ? "#cc95ff"
                : "#ffb229";
        paint(tile, urgent ? "#ff3723" : color, urgent ? 1 : 0.65);
        result.get(key(tile)).fillOpacity = urgent ? 0.44 : 0.16;
      }
  }
  return [...result.values()];
}
