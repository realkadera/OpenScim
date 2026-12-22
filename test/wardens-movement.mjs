import { attack } from "../tools/determinism/scenarios/common.mjs";

export function dodge(api, s) {
  const p = api.player();
  const unsafe = new Set(
    s.warnings
      .filter((h) => h.due <= s.tick + 2)
      .flatMap((h) => h.tiles.map(String)),
  );
  const [x, y] = p.position;
  // In enrage keep two rows clear of the collapsing edge and use the
  // wider middle of the floor.
  const enrage = s.phase === "enrage";
  const top = enrage && s.edge != null ? Math.max(37, Math.min(41, s.edge - 2)) : 41;
  // The last row (y 37) is nine tiles wide: use all of it.
  const reach = !enrage ? 1 : top === 37 ? 4 : 2;
  if (
    !unsafe.has(String(p.position)) &&
    y <= top &&
    y >= 37 &&
    Math.abs(x - 32) <= reach
  )
    return false;
  const allowed = api.engine.encounter.getArenaConfig().walkableTiles;
  const options = [];
  for (let a = 32 - reach; a <= 32 + reach; a++)
    for (let b = 37; b <= top; b++) {
      const tile = [a, b];
      if (allowed.has(String(tile)) && !unsafe.has(String(tile)))
        options.push(tile);
    }
  if (!options.length) return false;
  const distance = ([a, b]) => Math.max(Math.abs(a - x), Math.abs(b - y));
  options.sort(
    (a, b) =>
      distance(a) - distance(b) || Math.abs(a[0] - 32) - Math.abs(b[0] - 32),
  );
  attack(api, null);
  api.moveTo(...options[0]);
  return true;
}
