// Xarpus (client/encounters/xarpus/), Theatre of Blood's fifth room. The floor
// is x 27..41, y 28..42 with his 5 x 5 on 32..36, 33..37; the player comes in
// on the entrance row (34,28) for phase 1 and starts beside him on his west
// (31,35) for a run from phase 2. The snapshot tells what a player watches
// for: the phase, the exhumes, the acid pools, the next spit, the quadrant he
// stares at. Each script decides from it and the tick alone.
import { attack, command, setBossHp } from "./common.mjs";

const KIND = "xarpus";
const FEEDING = "xarpus-feeding";
const BOSS = "xarpus";

const state = (api) => api.engine.getEncounterSnapshot().state;
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const has = (tiles, tile) => tiles.some((other) => same(other, tile));
const alive = (api, id) => api.npcs().some((npc) => npc.id === id);

// The wiki's scythe setup (loadouts.js), worn; the inventory is the loadout's.
const scythe = {
  equipment: { head: 26382, cape: 21295, amulet: 19553, weapon: 22325, body: 26384, legs: 26386, hands: 22981, boots: 13239, ring: 28307 },
};

// The quadrants as the encounter has them (ids.js, inQuadrant): the centre (34,35)'s row and column in both.
const inQuadrant = (quadrant, [x, y]) => {
  if (quadrant === null) return false;
  const west = quadrant.endsWith("W"), north = quadrant.startsWith("N");
  return (west ? x <= 34 : x >= 34) && (north ? y >= 35 : y <= 35);
};

// Phase 2's melee spot is a column of tiles beside his west side; a pool on the
// player's tile sends him one tile north or south along it to a dry one.
const meleeColumn = [31, 33, 37];
function stepOffPool(api) {
  const { pools } = state(api);
  const position = api.player().position;
  if (!has(pools, position)) return false;
  for (let y = meleeColumn[1]; y <= meleeColumn[2]; y++) {
    const tile = [meleeColumn[0], y];
    if (!has(pools, tile)) {
      if (api.player().attackTarget !== null) attack(api, null); // with a target he walks to it, not to the tile
      api.moveTo(...tile);
      return true;
    }
  }
  return false;
}

export const scenarios = [
  {
    // Phase 1 into phase 2: in from the entrance, onto each exhume as it
    // rises (an exhume stood on fires no orb), then beside him once he flies
    // up. Infinite health.
    name: "xarpus/phase-one",
    kind: KIND,
    seed: 3,
    ticks: 260,
    mechanics: { infiniteHealth: true, infinitePrayer: true, xarpusMode: "normal", xarpusStartPhase: "p1" },
    ...scythe,
    script(tick, api) {
      const { phase, exhumes } = state(api);
      if (phase === "p1" || phase === "waiting") {
        const exhume = exhumes.find((one) => one.endTick > tick);
        if (exhume && !same(api.player().position, exhume.tile)) api.moveTo(...exhume.tile);
        return;
      }
      if (stepOffPool(api)) return;
      if (alive(api, BOSS) && api.player().attackTarget !== BOSS) attack(api, BOSS);
    },
  },
  {
    // Phase 1 left alone: every exhume fires its orbs, he heals past his
    // health bar and the overheal message comes; then phase 2 standing on
    // the entrance row, taking every spit.
    name: "xarpus/phase-one-idle",
    kind: KIND,
    seed: 11,
    ticks: 200,
    mechanics: { infiniteHealth: true, infinitePrayer: true, xarpusMode: "normal", xarpusStartPhase: "p1" },
    ...scythe,
  },
  {
    // Phase 2 with the scythe from his west side, a tile along it out of each
    // pool; phase 3 forced at his next spit by the debug action, the player
    // attacking only while his stare is on another quadrant, then his health
    // set low to see him die.
    name: "xarpus/scythe-kill",
    kind: KIND,
    seed: 5,
    ticks: 400,
    mechanics: { infiniteHealth: true, infinitePrayer: true, xarpusMode: "normal", xarpusStartPhase: "p2" },
    ...scythe,
    script(tick, api) {
      if (!alive(api, BOSS)) return;
      if (tick === 40) command(api, { encounter: KIND, type: "phase3" });
      const { phase, stare } = state(api);
      if (phase === "p3" && tick === 160) setBossHp(api, 30);
      if (phase === "p2" && stepOffPool(api)) return;
      if (phase === "p3" && inQuadrant(stare, api.player().position)) {
        if (api.player().attackTarget !== null) attack(api, null);
        return;
      }
      if (api.player().attackTarget !== BOSS) attack(api, BOSS);
    },
  },
  {
    // Phase 3 attacked through every stare: each attack from the quadrant he
    // faces brings his retaliation.
    name: "xarpus/stare-retaliate",
    kind: KIND,
    seed: 9,
    ticks: 160,
    mechanics: { infiniteHealth: true, infinitePrayer: true, xarpusMode: "normal", xarpusStartPhase: "p3" },
    ...scythe,
    script(tick, api) {
      if (alive(api, BOSS) && api.player().attackTarget !== BOSS) attack(api, BOSS);
    },
  },
  {
    // Hard Mode from phase 1: the opening pools round the floor's edge, the
    // faster exhumes, and in phase 3 his turn to the attacker's quadrant.
    name: "xarpus/hard-mode",
    kind: KIND,
    seed: 4,
    ticks: 300,
    mechanics: { infiniteHealth: true, infinitePrayer: true, xarpusMode: "hard", xarpusStartPhase: "p1" },
    ...scythe,
    script(tick, api) {
      const { phase, exhumes } = state(api);
      if (phase === "p1" || phase === "waiting") {
        const exhume = exhumes.find((one) => one.endTick > tick);
        if (exhume && !same(api.player().position, exhume.tile)) api.moveTo(...exhume.tile);
        return;
      }
      if (tick === 200 && phase === "p2") command(api, { encounter: KIND, type: "phase3" });
      if (phase === "p2" && stepOffPool(api)) return;
      if (alive(api, BOSS) && api.player().attackTarget !== BOSS) attack(api, BOSS);
    },
  },
  {
    // Entry Mode from phase 2 to his death: no splatters, the smaller hits.
    name: "xarpus/entry-mode",
    kind: KIND,
    seed: 2,
    ticks: 500,
    mechanics: { infiniteHealth: true, infinitePrayer: true, xarpusMode: "entry", xarpusStartPhase: "p2" },
    ...scythe,
    script(tick, api) {
      if (!alive(api, BOSS)) return;
      if (state(api).phase === "p2" && stepOffPool(api)) return;
      if (api.player().attackTarget !== BOSS) attack(api, BOSS);
    },
  },
];
