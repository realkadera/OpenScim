// Dreadnoth the Jellied (client/encounters/dreadnoth/). He stands with his
// south-west tile at 29,29 (5 x 5) in a room of x 24 to 38, y 24 to 38; the
// player comes in at 24,31, west of him. The snapshot tells what a player
// watches for: his phase ("waiting", "walking", "special", "enraged",
// "dead"), the specials done, his next jump, the pools and the blobs about to
// rise. Each script decides from it and the tick alone.
import { attack, protect, setBossHp, rangedGear, nearestNpc } from "./common.mjs";

const KIND = "dreadnoth";
const BOSS = "dreadnoth";

const state = (api) => api.engine.getEncounterSnapshot().state;
// Not once the Jellies have drained his prayer: the clicks would be refused.
const pray = (api, prayer) => api.player().activePrayer !== prayer && api.player().prayerState.points > 0 && protect(api, prayer);
// The Jellies first, the nearest of them; then him.
const nextTarget = (api) => nearestNpc(api, (npc) => npc.id !== BOSS)?.id ?? (api.npcs().some((npc) => npc.id === BOSS && npc.alive) ? BOSS : null);
const fight = (api) => {
  const target = nextTarget(api);
  if (target && api.player().attackTarget !== target) attack(api, target);
};
const corners = [[25, 25], [37, 25], [37, 37], [25, 37]];

export const scenarios = [
  {
    // His first special, from a corner with the Twisted bow: Protect from Melee for his melee and the slam, Protect from
    // Missiles once it has landed, for the three projectiles. Their blobs fall beside him, rise as six Jellies, and
    // the bow takes them one by one, each leaving a pool. Infinite health.
    name: "dreadnoth/first-special",
    kind: KIND,
    seed: 3,
    ticks: 160,
    mechanics: { infiniteHealth: true },
    ...rangedGear,
    script(tick, api) {
      if (tick === 4) setBossHp(api, 1790);
      const { phase } = state(api);
      const slamming = phase === "special" && state(api).blobs.length === 0;
      pray(api, slamming || phase !== "special" ? "ProtectMelee" : "ProtectRange");
      fight(api);
    },
  },
  {
    // His enrage from the start (the setup option): "*glub glub*", and a jump every 8 ticks at the player, who walks
    // from corner to corner so that every landing misses him, with Protect from Melee for its slam. Each landing
    // leaves pools beside him and throws one where the player stood.
    name: "dreadnoth/enrage-jumps",
    kind: KIND,
    seed: 5,
    ticks: 70,
    mechanics: { infiniteHealth: true, dreadnothStartEnraged: true },
    ...rangedGear,
    script(tick, api) {
      pray(api, "ProtectMelee");
      const { nextJumpAt } = state(api);
      if (nextJumpAt !== null && api.engine.worldState.tick === nextJumpAt) api.moveTo(...corners[Math.floor(tick / 8) % corners.length]);
      else fight(api);
    },
  },
  {
    // Standing still under his jumps, with no prayer: the landing crushes the player under him (29 or 30) and heals him, and
    // the pools under the player hurt him every tick.
    name: "dreadnoth/crushed",
    kind: KIND,
    seed: 6,
    ticks: 40,
    mechanics: { infiniteHealth: true, dreadnothStartEnraged: true },
    ...rangedGear,
  },
  {
    // To the end: enraged, his hitpoints to 1, the next arrow kills him; seven Jellies rise where he stood, at half
    // their hitpoints, and the room is won when the last of them dies.
    name: "dreadnoth/death-jellies",
    kind: KIND,
    seed: 7,
    ticks: 320,
    mechanics: { infiniteHealth: true, dreadnothStartEnraged: true },
    ...rangedGear,
    script(tick, api) {
      pray(api, "ProtectMelee");
      if (tick === 12) setBossHp(api, 1);
      fight(api);
    },
  },
  // A fresh fight: he sets off for the player and swings when he reaches him.
  {
    name: "dreadnoth/start",
    kind: KIND,
    seed: 1,
    ticks: 14,
    script() {},
  },
];
