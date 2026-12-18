// The Grotesque Guardians (client/encounters/grotesque-guardians/). The roof is x 25 to 40, y 23 to 38. Dawn
// stands at 37,29 (4 x 4) and is shot; Dusk walks to the player and is fought with a scythe once she has left. The
// snapshot tells what a player watches for: the stage, what will land where (`incoming`: a stone ball, the rocks),
// the vortices, the spheres and the prison with its open tile. Each script decides from it and the tick alone.
import { attack, equip, item, protect, rangedGear } from "./common.mjs";

const KIND = "grotesque_guardians";
const DAWN = "dawn";
const DUSK = "dusk";
const floor = { minX: 25, maxX: 40, minY: 23, maxY: 38 };

const state = (api) => api.engine.getEncounterSnapshot().state;
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const near = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
const onFloor = ([x, y]) => x >= floor.minX && x <= floor.maxX && y >= floor.minY && y <= floor.maxY;
const wield = (api, id) => {
  if (api.player().equipment.weapon === id) return false;
  const index = api.player().inventory.findIndex((entry) => entry?.id === id);
  if (index < 0) return false;
  equip(api, index, "weapon");
  return true;
};
// Whether the blinding attack is coming: the player then keeps 2 tiles from Dusk.
const blindingComes = (s, tick) => s.blindingAt !== null && tick <= s.blindingAt;
// Off anything that will land within a tile of the player, off the vortices, and 2 tiles off Dusk while his blinding
// attack comes: to the nearest clear tile.
function dodge(api, tick) {
  const s = state(api);
  const position = api.player().position;
  const dusk = api.npcs().find((npc) => npc.id === DUSK);
  const blinds = (tile) => blindingComes(s, tick) && dusk && Math.max(dusk.position[0] - tile[0], tile[0] - (dusk.position[0] + dusk.size - 1), dusk.position[1] - tile[1], tile[1] - (dusk.position[1] + dusk.size - 1), 0) <= 1;
  const danger = [...s.incoming.filter((entry) => entry.landsAt >= tick).map((entry) => entry.tile), ...s.vortices];
  const bad = (tile) => !onFloor(tile) || danger.some((other) => near(other, tile) <= 1) || api.npcs().some((npc) => tile[0] >= npc.position[0] && tile[0] < npc.position[0] + npc.size && tile[1] >= npc.position[1] && tile[1] < npc.position[1] + npc.size);
  if (!danger.some((other) => near(other, position) <= 1) && !blinds(position)) return false;
  for (let reach = 1; reach <= 6; reach++) {
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dy = -reach; dy <= reach; dy++) {
        const tile = [position[0] + dx, position[1] + dy];
        if (near(tile, position) !== reach || bad(tile) || blinds(tile)) continue;
        if (api.player().attackTarget !== null) attack(api, null);
        api.moveTo(...tile);
        return true;
      }
    }
  }
  return false;
}
// The whole fight: Dawn with the bow, Dusk with the scythe, Protect from Melee throughout, the spheres walked onto,
// and out of the prison by its open tile.
function fight(tick, api) {
  const s = state(api);
  if (tick === 1) protect(api, "ProtectMelee");
  if (s.prison && tick < s.prison.burstsAt) {
    const out = [s.prison.gap[0] + Math.sign(s.prison.gap[0] - s.prison.centre[0]), s.prison.gap[1] + Math.sign(s.prison.gap[1] - s.prison.centre[1])];
    if (!same(api.player().position, out)) api.moveTo(...(near(api.player().position, s.prison.gap) <= 1 && tick >= s.prison.standsAt ? out : s.prison.gap));
    return;
  }
  if (dodge(api, tick)) return;
  if (blindingComes(s, tick)) return;
  if (s.stage === "third" && s.spheres.length) {
    if (api.player().attackTarget !== null) attack(api, null);
    api.moveTo(...s.spheres[0].tile);
    return;
  }
  const target = s.stage === "first" || s.stage === "third" ? DAWN : s.stage === "second" || s.stage === "fourth" ? DUSK : null;
  if (target === null) return;
  if (wield(api, target === DAWN ? item.twistedBow : item.scytheOfVitur)) return;
  if (api.player().attackTarget !== target) attack(api, target);
}

// The same weapons and prayer, and no step from the blinding attack, a rock, a vortex or the prison. The first three spheres are left to
// heal Dawn (270: left alone every time, they outheal the bow); the later ones are walked onto.
let firstSpheresGone = false;
function stand(tick, api) {
  const s = state(api);
  if (tick === 1) {
    protect(api, "ProtectMelee");
    firstSpheresGone = false;
  }
  if (s.stage === "third" && tick > s.stageAt + 60) firstSpheresGone = true;
  // Pulled into the prison he stays: the engine keeps a walk clicked before a teleport, which would lead him out.
  if (s.prison) return api.moveTo(...api.player().position);
  if (s.stage === "third" && firstSpheresGone && s.spheres.length) {
    if (api.player().attackTarget !== null) attack(api, null);
    api.moveTo(...s.spheres[0].tile);
    return;
  }
  const target = s.stage === "first" || s.stage === "third" ? DAWN : s.stage === "second" || s.stage === "fourth" ? DUSK : null;
  if (target === null) return;
  if (wield(api, target === DAWN ? item.twistedBow : item.scytheOfVitur)) return;
  if (api.player().attackTarget !== target) attack(api, target);
}

const gear = { ...rangedGear, inventory: [item.scytheOfVitur] };

export const scenarios = [
  {
    name: "grotesque-guardians/kill",
    kind: KIND,
    seed: 3,
    ticks: 400,
    mechanics: { infiniteHealth: true, infinitePrayer: true },
    ...gear,
    script: fight,
  },
  {
    // Nothing dodged: the first spheres heal Dawn, and the prison bursts on the player and heals Dusk.
    name: "grotesque-guardians/stands",
    kind: KIND,
    seed: 5,
    ticks: 480,
    mechanics: { infiniteHealth: true, infinitePrayer: true },
    ...gear,
    script: stand,
  },
  {
    // Dusk alone, fought with no prayer and no step away: his slash lands, and he blinds the player.
    name: "grotesque-guardians/no-prayer",
    kind: KIND,
    seed: 11,
    ticks: 60,
    mechanics: { infiniteHealth: true, grotesqueGuardiansStartPhase: "second" },
    ...gear,
    script(tick, api) {
      if (wield(api, item.scytheOfVitur)) return;
      if (api.player().attackTarget !== DUSK) attack(api, DUSK);
    },
  },
  {
    // Under him: the player walks onto Dusk's tiles and stays there, and is trampled.
    name: "grotesque-guardians/trampled",
    kind: KIND,
    seed: 12,
    ticks: 40,
    mechanics: { infiniteHealth: true, infinitePrayer: true, grotesqueGuardiansStartPhase: "second" },
    ...gear,
    script(tick, api) {
      if (tick === 1) protect(api, "ProtectMelee");
      const dusk = api.npcs().find((npc) => npc.id === DUSK);
      const under = [dusk.position[0] + 1, dusk.position[1] + 1];
      if (!same(api.player().position, under)) api.moveTo(...under);
    },
  },
  // The practice's later starts, each fought as the kill is.
  ...["second", "lightning", "fourth"].map((start, i) => ({
    name: "grotesque-guardians/start-" + start,
    kind: KIND,
    seed: 7 + i,
    ticks: 200,
    mechanics: { infiniteHealth: true, infinitePrayer: true, grotesqueGuardiansStartPhase: start },
    ...gear,
    script: fight,
  })),
];
