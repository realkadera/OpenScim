// The Royal Titans (client/encounters/royal-titans/). The strip is x 29 to 33, y 25 to 37; the player comes out of
// the tunnel at 31,37, Branda stands west of the strip and Eldric east. The snapshot tells what a player watches
// for: the phase, each titan's state, the rows a wall is coming on (`warnings`), the walls that stand, the
// elementals, and the Elemental Blast's safe tile with the ticks its bursts land (`blast`). Each script decides from
// it and the tick alone.
import { attack, castOn, protect, setBossHp, meleeGear, rangedGear, magicGear } from "./common.mjs";

const KIND = "royal_titans";
const BRANDA = "branda";
const ELDRIC = "eldric";
const TWINFLAME_STAFF = 30634;
// The Twinflame staff gives the water and fire runes; the pouch the air and death runes of the blast spells, and the
// blood runes of the wave spells.
const caster = {
  equipment: { ...magicGear.equipment, weapon: TWINFLAME_STAFF },
  supplies: { runePouch: { kind: "divine", slots: [{ id: 560 }, { id: 556 }, { id: 565 }, null] }, spellbook: "standard", selectedSpell: null },
};

const second = "player:1";
const as = (api, playerId) => ({ ...api, act: (action) => api.act(action, playerId), moveTo: (x, y) => api.moveTo(x, y, playerId), player: () => api.player(playerId) });
const state = (api) => api.engine.getEncounterSnapshot().state;
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const npc = (api, id) => api.engine.worldState.getNpc(id);
const alive = (api, id) => npc(api, id)?.alive === true;
const pray = (api) => (api.player().activePrayer ?? null) !== "ProtectMelee" && protect(api, "ProtectMelee");
const walkTo = (api, tile) => {
  if (api.player().attackTarget !== null) attack(api, null);
  api.moveTo(...tile);
};
const fight = (api, target) => api.player().attackTarget !== target && attack(api, target);
const walls = (api, typeId) => api.npcs().filter((each) => each.npcTypeId === typeId);
const elementals = (api, typeId) => api.npcs().filter((each) => each.npcTypeId === typeId);
const FIRE = 14152;
const ICICLES = 14153;
const FIRE_ELEMENTAL = 14150;
const ICE_ELEMENTAL = 14151;

// Onto the safe tile while a blast is charged or bursting. True while it has the player's feet.
function dodgeBlast(api, tick) {
  const { blast } = state(api);
  if (!blast || tick > blast.hitsAt[2]) return false;
  if (!same(api.player().position, blast.safe)) walkTo(api, blast.safe);
  return true;
}
// Off a row a wall is coming on, to the row beside it. True when it steps.
function dodgeWall(api) {
  const [x, y] = api.player().position;
  const coming = state(api).warnings.find((warning) => warning.row === y);
  if (!coming) return false;
  walkTo(api, [x, y > 31 ? y - 1 : y + 1]);
  return true;
}
// The titan the player can reach with a melee weapon: one beside the strip in the first phase, the nearer of the two
// that stand on it in the second.
function titanInReach(api) {
  const fightState = state(api);
  if (fightState.phase === "two") return alive(api, ELDRIC) ? ELDRIC : BRANDA;
  return [BRANDA, ELDRIC].find((id) => alive(api, id) && ["waiting", "stomping"].includes(fightState[id].state)) ?? null;
}

export const scenarios = [
  {
    // The whole fight with a melee weapon and Protect from Melee: each titan hit while it stands beside the strip,
    // walls stepped off, and in the second phase the safe tile for every blast. Infinite health: the kill is reached
    // whatever the elementals and an enraged titan's stomps do.
    name: "royal-titans/melee-kill",
    kind: KIND,
    seed: 5,
    ticks: 700,
    mechanics: { infiniteHealth: true, infinitePrayer: true },
    ...meleeGear,
    script(tick, api) {
      pray(api);
      if (dodgeBlast(api, tick) || dodgeWall(api)) return;
      const target = titanInReach(api);
      if (target) fight(api, target);
    },
  },
  {
    // A twisted bow from the strip: both titans in reach all the time, and six times as accurate on one that is away.
    // No kill: once the titans have landed on the strip, arrows seldom hit (the second phase is a melee one).
    name: "royal-titans/ranged",
    kind: KIND,
    seed: 9,
    ticks: 400,
    mechanics: { infiniteHealth: true, infinitePrayer: true },
    ...rangedGear,
    script(tick, api) {
      pray(api);
      if (dodgeBlast(api, tick) || dodgeWall(api)) return;
      const fightState = state(api);
      const away = [BRANDA, ELDRIC].find((id) => alive(api, id) && ["leaving", "first", "pacing", "second", "away"].includes(fightState[id].state));
      fight(api, away ?? (alive(api, BRANDA) ? BRANDA : ELDRIC));
    },
  },
  {
    // Nothing but standing where the player came in, praying: the first phase's rounds as they are, a wall formed
    // under the player now and then, and no elementals (no titan has taken 100 damage).
    name: "royal-titans/standing",
    kind: KIND,
    seed: 2,
    ticks: 160,
    mechanics: { infiniteHealth: true, infinitePrayer: true },
    script(tick, api) {
      pray(api);
      if (tick === 1) api.moveTo(31, 31);
    },
  },
  {
    // Walls: Water Blast on a tile of fire and Fire Blast on one of icicles take it and its neighbours away at once,
    // and a wind spell on one does nothing.
    name: "royal-titans/walls",
    kind: KIND,
    seed: 6,
    ticks: 170,
    mechanics: { infiniteHealth: true, infinitePrayer: true },
    ...caster,
    script(tick, api) {
      pray(api);
      if (dodgeWall(api)) return;
      const fire = walls(api, FIRE)[0];
      const icicles = walls(api, ICICLES)[0];
      if (fire) castOn(api, fire.id, tick < 60 ? "Wind Blast" : "Water Blast");
      else if (icicles) castOn(api, icicles.id, "Fire Blast");
    },
  },
  {
    // Elementals: Branda starts with 120 damage taken, so her rounds call three; Eldric, whole, calls none until he has
    // taken 100. Water Blast on the fire ones (and Fire Blast on any ice ones, later), with more than +70 magic
    // attack: every cast hits for its most and strikes the ones beside its target. The ones left alone blow up.
    name: "royal-titans/elementals",
    kind: KIND,
    seed: 11,
    ticks: 200,
    mechanics: { infiniteHealth: true, infinitePrayer: true },
    ...caster,
    script(tick, api) {
      pray(api);
      if (tick === 1) setBossHp(api, 480);
      if (dodgeWall(api)) return;
      const fire = elementals(api, FIRE_ELEMENTAL)[0];
      const ice = tick > 120 ? elementals(api, ICE_ELEMENTAL)[0] : null;
      if (fire) castOn(api, fire.id, "Water Blast");
      else if (ice) castOn(api, ice.id, "Fire Blast");
    },
  },
  {
    // The second phase from the start: Branda at 35%. The player waits where she lands and is thrown clear, then
    // stands every blast out on its safe tile and hits Eldric between them. Infinite health: the elementals are left
    // to blow up.
    name: "royal-titans/second-phase",
    kind: KIND,
    seed: 4,
    ticks: 200,
    mechanics: { infiniteHealth: true, infinitePrayer: true },
    ...meleeGear,
    script(tick, api) {
      pray(api);
      if (tick === 1) setBossHp(api, 210);
      if (state(api).phase !== "two") return;
      if (dodgeBlast(api, tick)) return;
      fight(api, ELDRIC);
    },
  },
  {
    // A blast stood in: off the safe tile for all three bursts. Infinite health.
    name: "royal-titans/blast",
    kind: KIND,
    seed: 7,
    ticks: 60,
    mechanics: { infiniteHealth: true, infinitePrayer: true },
    script(tick, api) {
      pray(api);
      if (tick === 1) setBossHp(api, 200);
      const { blast } = state(api);
      if (blast && same(api.player().position, blast.safe)) api.moveTo(blast.safe[0] === 29 ? 30 : 29, blast.safe[1]);
    },
  },
  {
    // Branda dead from the start: Eldric leaps onto the strip alone, enraged. His stomps go through Protect from
    // Melee, and the safe tile of his blasts is in the row furthest from him.
    name: "royal-titans/enraged",
    kind: KIND,
    seed: 8,
    ticks: 140,
    mechanics: { infiniteHealth: true, infinitePrayer: true },
    ...meleeGear,
    script(tick, api) {
      pray(api);
      if (tick === 1) setBossHp(api, 0);
      if (dodgeBlast(api, tick)) return;
      if (state(api).phase === "two") fight(api, ELDRIC);
    },
  },
  {
    // Their weaknesses: Water Wave on Branda and Fire Wave on Eldric, turn about, from the strip.
    name: "royal-titans/weakness",
    kind: KIND,
    seed: 12,
    ticks: 90,
    mechanics: { infiniteHealth: true, infinitePrayer: true },
    ...caster,
    script(tick, api) {
      pray(api);
      if (dodgeWall(api)) return;
      if (tick % 10 === 1) castOn(api, tick % 20 === 1 ? BRANDA : ELDRIC, tick % 20 === 1 ? "Water Wave" : "Fire Wave");
    },
  },
  {
    // Two players, the whole fight: both with a melee weapon and Protect from Melee, each hitting the titan in his
    // reach, off the walls and onto the one safe tile for every blast. Infinite health.
    name: "royal-titans/duo",
    kind: KIND,
    seed: 6,
    ticks: 700,
    mechanics: { infiniteHealth: true, infinitePrayer: true },
    ...meleeGear,
    players: [{ id: second, start: [31, 35], ...meleeGear }],
    script(tick, api) {
      for (const each of [api, as(api, second)]) {
        pray(each);
        if (dodgeBlast(each, tick) || dodgeWall(each)) continue;
        const target = titanInReach(each);
        if (target) fight(each, target);
      }
    },
  },
];
