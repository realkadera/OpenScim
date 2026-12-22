import { attack, equip } from "./common.mjs";
import { loadouts } from "../../../client/encounters/wardens/loadouts.js";

function useWeapon(api, id) {
  if (api.player().equipment.weapon === id) return;
  const i = api.player().inventory.findIndex((item) => item?.id === id);
  if (i !== -1) equip(api, i, "weapon");
}
// The first skull on the shortest way through those still standing, less one
// struck last tick. A hit lands a tick after the swing, so waiting for the
// skull to turn would cost two ticks each. The recorded Insanity clear struck
// one every tick, which its timer needs.
export function nextSkull(api) {
  const struck = new Set(
    api.engine.getLastTickEvents().filter((e) => e.type === "attack_started").map((e) => e.targetId),
  );
  const away = ([x, y], [px, py]) => Math.max(Math.abs(x - px), Math.abs(y - py));
  let best = Infinity, first;
  const walk = (from, left, length, start) => {
    if (length >= best) return;
    if (!left.length) {
      best = length;
      first = start;
    }
    for (const n of left) {
      walk(n.position, left.filter((m) => m !== n), length + away(n.position, from), start ?? n.id);
    }
  };
  const standing = api.npcs().filter((n) => n.alive && n.id.startsWith("skull-") && !struck.has(n.id));
  walk(api.player().position, standing, 0);
  return first;
}
// While the skulls fly in, waits beside the nearer end of their line.
export function awaitSkulls(api) {
  const { skullTiles, spawnAt, tick } = api.engine.getEncounterSnapshot().state;
  if (!skullTiles.length || tick >= spawnAt) return false;
  const [px] = api.player().position;
  const line = [...skullTiles].sort((a, b) => a[0] - b[0]);
  const [x, y] = px <= 32 ? line[0] : line.at(-1);
  api.moveTo(x + (px <= 32 ? 1 : -1), y);
  return true;
}
// CACHE loadout IDs. Keep autoattack on except to move to the next skull.
function fight(tick, api) {
  const s = api.engine.getEncounterSnapshot().state;
  const player = api.player();
  let target, weapon;
  if (s.phase === "obelisk") {
    target = "obelisk";
    weapon = 27275;
  }
  if (s.phase === "shield") {
    target = "shield";
    weapon = s.style === "magic" ? 27275 : 20997;
  }
  if (s.phase === "core") {
    target = "core";
    weapon = 22324;
  }
  if (s.phase === "siphons") {
    target = nextSkull(api);
    weapon = 22324;
    if (awaitSkulls(api)) return useWeapon(api, weapon);
  }
  if (s.phase === "final" || s.phase === "enrage") {
    target = "restored";
    weapon = 27275;
  }
  if (!target) return;
  useWeapon(api, weapon);
  if (player.attackTarget !== target) attack(api, target);
}
const { equipment, supplies } = loadouts.shadow;
// Preserve the original un-salted baseline (CACHE supplies). The level
// tests use the current preset and exercise the Tombs doses separately.
const inventory = [
  ...loadouts.shadow.inventory.slice(0, 13),
  12695, 2444, ...Array(4).fill(3024), ...Array(4).fill(6685), ...Array(5).fill(13441),
];
const full = { kind: "wardens", ticks: 1600, equipment, inventory, supplies, script: fight };
export const scenarios = [
  { ...full, name: "wardens/solo", seed: 21, mechanics: { infiniteHealth: true } },
  {
    ...full,
    name: "wardens/reverse",
    seed: 34,
    mechanics: {
      infiniteHealth: true,
      wardenRoute: "east",
      wardenSpeed: "insanity",
      penetration: true,
      acceleration: true,
      ancientHaste: true,
    },
  },
  {
    ...full,
    name: "wardens/final",
    seed: 8,
    ticks: 140,
    mechanics: { infiniteHealth: true, wardenStart: "final" },
    script() {},
  },
  {
    ...full,
    name: "wardens/last-row",
    seed: 15,
    ticks: 36,
    mechanics: { infiniteHealth: true, wardenStart: "lastRow", lastLightning: "heavy", lastPhantoms: "slow" },
    script(tick, api) {
      if (tick % 6 === 3) {
        const warnings = api.engine.getEncounterSnapshot().state.warnings;
        const blocked = new Set(warnings.flatMap((h) => h.tiles.map(([x]) => x)));
        // CACHE nine tiles remain. Use the nearest free tile.
        const [x] = api.player().position;
        const safe = Array.from({ length: 9 }, (_, i) => 28 + i)
          .filter((a) => !blocked.has(a))
          .sort((a, b) => Math.abs(a - x) - Math.abs(b - x));
        if (safe.length) api.moveTo(safe[0], 37);
      }
    },
  },
  {
    ...full,
    name: "wardens/skip",
    seed: 24,
    ticks: 480,
    mechanics: { infiniteHealth: true, wardenStart: "final", wardenSpeed: "insanity", wardenLevel: "500" },
    script(tick, api) {
      // Fight phase three to the fourth siphon wave (tick 432), then skip it.
      // Inferred from the skip markers and instructions in sNjEZ09ZRR4.
      const s = api.engine.getEncounterSnapshot().state;
      if (s.waves < 4) return fight(tick, api);
      if (s.phase === "siphons") api.moveTo(26, 42);
      if (s.waveEnd && s.waveEnd - s.tick === 2) api.moveTo(28, 42);
    },
  },
];
