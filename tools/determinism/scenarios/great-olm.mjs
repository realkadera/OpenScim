// The Great Olm (client/encounters/great-olm/). Its chamber's floor is x 28 to
// 37, y 35 to 52; the parts are in one wall in the first and last
// phases, in the other in the second (the first by the seed). The snapshot tells what a player
// watches for: the phase and side, where the head faces, the claws, the floor's
// acid, bombs, crystals, bolts, portal, flame wall and siphon pools. Each
// script decides from it and the tick alone.
import { attack, protect, command, equip, use, magicGear, item } from "./common.mjs";

const KIND = "great_olm";
const HEAD = "great-olm-head";
const LEFT = "great-olm-left-claw";
const RIGHT = "great-olm-right-claw";

const state = (api) => api.engine.getEncounterSnapshot().state;
const npc = (api, id) => api.npcs().find((each) => each.id === id && !each.untargetable);
// The part to hit: the right claw, then the left, then the head in its final stand. In the last phase a claw
// grows back unless the other dies soon after it: both down to 60 first (WIKI: "ideally" both low together), then
// the left, then the right.
function target(api) {
  const right = npc(api, RIGHT);
  const left = npc(api, LEFT);
  if (state(api).phaseName === "final" && right && left) {
    if (right.vitals.hp > 60) return right.id;
    return left.id;
  }
  return right?.id ?? left?.id ?? (state(api).finalStand ? npc(api, HEAD)?.id : null) ?? null;
}
// Outside the barrier (the start, and after a death): a click on it, which takes him through from the tile in front.
function enter(api) {
  const [x, y] = api.player().position;
  if (y >= 34) return false;
  if (api.player().attackTarget !== null) attack(api, null);
  api.moveTo(Math.min(34, Math.max(31, x)), 33);
  return true;
}
// The flame wall's middle row is a trap: out of it, a row up or down past a wall, as soon as it is thrown.
function leaveWall(api) {
  const wall = state(api).wall;
  if (!wall) return false;
  const [x, y] = api.player().position;
  const middle = (wall.rows[0] + wall.rows[1]) / 2;
  if (y !== middle) return false;
  if (api.player().attackTarget !== null) attack(api, null);
  api.moveTo(x, y + (y < 50 ? 2 : -2));
  return true;
}
// Each part with the style it is weakest to (TABLE): magic on the right claw, stab on the left, ranged on the head.
const weaponFor = { [RIGHT]: item.tumekensShadow, [LEFT]: 22978, [HEAD]: item.twistedBow }; // 22978 Dragon hunter lance
function wield(api, itemId, slot) {
  const index = api.player().inventory.findIndex((entry) => entry?.id === itemId);
  if (index >= 0) equip(api, index, slot);
}
function fight(api, tick) {
  // Nothing once it is dead: an input queued after the last tick is in no replay.
  if (state(api).phase === "dead") return;
  if (enter(api)) return;
  if (!api.player().activePrayer && tick % 3 === 1) protect(api, "ProtectMagic");
  // Deep Burn drains 2 of each combat stat a burn: a dose of the potion when they are low, as a player would.
  const drink = (doses, stat) => {
    const index = api.player().inventory.findIndex((entry) => doses.includes(entry?.id));
    return api.player().stats[stat].current < 85 && index >= 0 && tick % 2 === 0 ? (use(api, index), true) : false;
  };
  // Divine super combat and divine ranging potions, (4) to (1).
  // A super restore for the Magic it drains too (the shadow's damage follows Magic), (4) to (1).
  if (drink([23685, 23688, 23691, 23694], "attack") || drink([23733, 23736, 23739, 23742], "ranged") || drink([3024, 3026, 3028, 3030], "magic")) return;
  // Life Siphon: on one of its pools until it lands.
  const siphon = state(api).siphon;
  if (siphon && !siphon.tiles.some(([x, y]) => x === api.player().position[0] && y === api.player().position[1])) {
    if (api.player().attackTarget !== null) attack(api, null);
    return api.moveTo(...siphon.tiles[0]);
  }
  if (leaveWall(api)) return;
  const next = target(api);
  if (!next) {
    if (tick % 4 === 0) api.moveTo(31, 43);
    return;
  }
  const equipment = api.player().equipment;
  if (equipment.weapon !== weaponFor[next]) return wield(api, weaponFor[next], "weapon");
  if (next === LEFT && equipment.shield !== item.avernicDefender) return wield(api, item.avernicDefender, "shield");
  if (api.player().attackTarget !== next) attack(api, next);
}

// The magic gear with the lance, its defender and the bow to switch to.
const switches = { ...magicGear, inventory: [22978, item.avernicDefender, item.twistedBow, item.divineSuperCombat, item.divineSuperCombat, 23733, 23733, item.superRestore, item.superRestore], supplies: { equippedAmmo: { id: item.dragonArrow } } };

export const scenarios = [
  {
    // The whole fight, switching to each part's weakest style: the right claw,
    // the left, both again on the other wall, then the last phase to its final
    // stand and the head. Infinite health.
    name: "great-olm/kill",
    kind: KIND,
    seed: 3,
    ticks: 3200,
    mechanics: { infiniteHealth: true },
    ...switches,
    script(tick, api) {
      fight(api, tick);
    },
  },
  {
    // The last phase from its set-up: a claw killed while the other lives
    // grows back; the head heals what it takes before the final stand.
    name: "great-olm/last-phase",
    kind: KIND,
    seed: 5,
    ticks: 500,
    mechanics: { infiniteHealth: true, greatOlmStartPhase: "final" },
    ...switches,
    script(tick, api) {
      if (enter(api)) return;
      if (tick > 20 && tick < 120 && npc(api, HEAD) && api.player().attackTarget !== HEAD) return attack(api, HEAD);
      if (tick >= 120 && tick < 200) {
        if (npc(api, LEFT) && api.player().attackTarget !== LEFT) attack(api, LEFT);
        return;
      }
      fight(api, tick);
    },
  },
  {
    // Every power and special forced in turn, the player standing still in the
    // middle of the floor, unprotected and with the magic gear.
    name: "great-olm/specials",
    kind: KIND,
    seed: 8,
    ticks: 260,
    mechanics: { infiniteHealth: true, greatOlmStartPhase: "final" },
    ...magicGear,
    script(tick, api) {
      const order = [
        { type: "power", power: "fallingCrystals" }, { type: "power", power: "crystalBombs" }, { type: "power", power: "acidSpray" },
        { type: "power", power: "acidDrip" }, { type: "power", power: "flameWall" }, { type: "power", power: "deepBurn" },
        { type: "claw", special: "crystalBurst" }, { type: "claw", special: "lightning" }, { type: "claw", special: "teleport" },
      ];
      if (tick >= 30 && tick % 25 === 5) {
        const next = order[(tick - 30) / 25];
        if (next) command(api, { encounter: KIND, ...next });
      }
      if (enter(api)) return;
      if (tick % 25 === 1) api.moveTo(31, 43);
    },
  },
  // Rebuild a partial head start with vision aids and a moving target.
  {
    name: "great-olm/head-run",
    kind: KIND,
    seed: 9,
    ticks: 145,
    mechanics: { greatOlmStartPhase: "halfHead", greatOlmCycle: true, greatOlmVision: true, infiniteHealth: true },
    script(tick, api) {
      if (!enter(api)) api.moveTo(32, tick % 16 < 8 ? 38 : 50);
    },
  },
  // The snapshot of a fresh fight: the player passes the barrier and walks in, and it rises with the power of crystal.
  {
    name: "great-olm/start",
    kind: KIND,
    seed: 1,
    ticks: 24,
    script(tick, api) {
      if (!enter(api) && tick < 12) api.moveTo(32, 37);
    },
  },
];
