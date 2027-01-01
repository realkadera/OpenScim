// Verzik Vitur (client/encounters/verzik/): her three phases, alone and with a second player.
//
// The room is map square 49,67: she sits at 30,35 (5 x 5), the pillars stand at x 25 and 37, and the player comes
// in at 32,19. Infinite health carries the players through what they do not dodge.
import { attack, boss, command, equip, item, meleeGear, protect, rangedGear, setBossHp, special } from "./common.mjs";

const KIND = "verzik";
// The scenarios were written from the room's entrance; a run of the page starts in front of her (ids.js).
const entrance = [32, 19];
const second = "player:1";
const dawnbringer = 22516;
const as = (api, playerId) => ({ ...api, act: (action) => api.act(action, playerId), moveTo: (x, y) => api.moveTo(x, y, playerId), player: () => api.player(playerId) });
// Attack her current form, whichever it is.
function fight(api) {
  const npc = boss(api);
  if (npc?.alive && !npc.untargetable && api.player().attackTarget !== npc.id) attack(api, npc.id);
}
// Phase 2 alone: the Nylocas Athanatos first, with the poisoned dagger, then her with the scythe.
const dagger = 5698; // Dragon dagger(p++)
function wield(api, itemId) {
  const slot = api.player().inventory.findIndex((held) => held?.id === itemId);
  if (slot >= 0) equip(api, slot, "weapon");
}
function fightPhase2(api) {
  const crab = api.npcs().find((npc) => npc.id.startsWith("verzik-athanatos") && npc.alive && !npc.untargetable);
  wield(api, crab ? dagger : item.scytheOfVitur);
  if (crab && api.player().attackTarget !== crab.id) return attack(api, crab.id);
  if (!crab) fight(api);
}
const phase = (api) => api.engine.getEncounterSnapshot().state.phase;
const scythe = { ...meleeGear, equipment: { ...meleeGear.equipment, weapon: item.scytheOfVitur, shield: undefined } };

export const scenarios = [
  // Phase 1 with the Dawnbringer: its attacks and its special go through her shield; he stands in the open and
  // prays against her blast.
  {
    name: "verzik/p1-dawnbringer",
    kind: KIND,
    start: entrance,
    seed: 3,
    ticks: 160,
    mechanics: { infiniteHealth: true, infiniteSpecialAttack: true },
    ...meleeGear,
    equipment: { ...meleeGear.equipment, weapon: dawnbringer, shield: undefined },
    inventory: [item.scytheOfVitur],
    script(tick, api) {
      if (tick === 1) protect(api, "ProtectMagic");
      if (tick > 1 && tick % 5 === 0 && api.player().equipment.weapon === dawnbringer) special(api);
      if (api.player().equipment.weapon !== dawnbringer && api.player().inventory[0]?.id === item.scytheOfVitur) equip(api, 0, "weapon");
      fight(api);
    },
  },
  // Phase 1 behind a pillar with a capped weapon: her blasts go to the pillar until it falls.
  {
    name: "verzik/p1-pillar",
    kind: KIND,
    start: entrance,
    seed: 5,
    ticks: 200, // Inferred 449 HP at 40+ per hit allows up to twelve hits, then a blast at the player.
    mechanics: { infiniteHealth: true },
    ...scythe,
    script(tick, api) {
      if (tick === 1) api.moveTo(26, 29);
    },
  },
  // Phase 1 behind the same pillar with a bow: told to attack her from the hiding tile, he has no line of sight
  // and walks out to where he sees her before he shoots.
  {
    name: "verzik/p1-pillar-bow",
    kind: KIND,
    start: entrance,
    seed: 7,
    ticks: 40,
    mechanics: { infiniteHealth: true },
    ...rangedGear,
    script(tick, api) {
      if (tick === 1) api.moveTo(26, 29);
      if (tick >= 10) fight(api);
    },
  },
  // Phase 1 with a scythe alone: every hitsplat on her shield is capped at 10; he takes her blasts unprayed.
  {
    name: "verzik/p1-shield",
    kind: KIND,
    start: entrance,
    seed: 9,
    ticks: 60,
    mechanics: { infiniteHealth: true },
    ...scythe,
    script(tick, api) {
      fight(api);
    },
  },
  // Phase 2 from its start into phase 3: urns, lightning, the nylocas, the Athanatos burst with a poisoned dagger, a slam
  // for standing by her;
  // her hitpoints are set to 34% on tick 60 (the reds and the blood spell), to 600 on tick 102 (the Matomenos he
  // left alive heals her the tick after: the reds again) and to 5 on tick 150 (her change).
  {
    name: "verzik/p2",
    kind: KIND,
    start: entrance,
    seed: 11,
    ticks: 260,
    mechanics: { infiniteHealth: true, verzikStartPhase: "p2" },
    ...scythe,
    inventory: [dagger],
    script(tick, api) {
      if (tick === 1) protect(api, "ProtectRange");
      if (tick === 60) setBossHp(api, 900);
      if (tick === 102) setBossHp(api, 600);
      // Held at 5 until a hit ends the phase: a slam or the reds may leave him unable to hit her on tick 150.
      if (tick >= 150 && phase(api) === "p2") setBossHp(api, 5);
      fightPhase2(api);
    },
  },
  // Phase 3 to her death: every special once; her hitpoints are set to 19% on tick 300 (the enrage and its tornado)
  // and held at 30 from tick 380 so a tornado heal cannot delay the scripted finish.
  {
    name: "verzik/p3",
    kind: KIND,
    start: entrance,
    seed: 17,
    ticks: 420,
    mechanics: { infiniteHealth: true, verzikStartPhase: "p3" },
    ...scythe,
    script(tick, api) {
      if (tick === 1) protect(api, "ProtectMagic");
      if (tick === 300) setBossHp(api, 500);
      if (tick >= 380 && phase(api) === "p3") setBossHp(api, 30);
      fight(api);
    },
  },
  // Popping a nylocas: he waits in a corner for the one of her first attack, and runs from it as it comes within 2
  // tiles of him. It takes its one more step and bursts where it stands.
  {
    name: "verzik/p2-pop",
    kind: KIND,
    start: [44, 18],
    seed: 37,
    ticks: 40,
    mechanics: { infiniteHealth: true, verzikStartPhase: "p2" },
    ...rangedGear,
    script(tick, api) {
      const crab = api.npcs().find((npc) => npc.id.startsWith("verzik-nylocas") && npc.alive);
      if (!crab) return;
      const [x, y] = api.player().position;
      const gap = Math.max(crab.position[0] - x, x - crab.position[0] - 1, crab.position[1] - y, y - crab.position[1] - 1);
      if (gap <= 2) api.moveTo(22, 32);
    },
  },
  // The practice actions in phase 2, from a distance with a bow: nylocas on tick 20, the reds at her next attack
  // after tick 30, at full hitpoints.
  {
    name: "verzik/p2-practice",
    kind: KIND,
    start: entrance,
    seed: 31,
    ticks: 60,
    mechanics: { infiniteHealth: true, verzikStartPhase: "p2" },
    ...rangedGear,
    script(tick, api) {
      const act = (type) => command(api, { encounter: KIND, type });
      if (tick === 20) act("nylocas");
      if (tick === 30) act("reds");
    },
  },
  // The practice actions in phase 3, with a Dragon warhammer, whose special would drain her Defence: nylocas with
  // her first attack (tick 6), the green ball at her next attack after tick 20, the enrage on tick 60.
  {
    name: "verzik/p3-practice",
    kind: KIND,
    start: entrance,
    seed: 29,
    ticks: 100,
    mechanics: { infiniteHealth: true, verzikStartPhase: "p3" },
    ...meleeGear,
    equipment: { ...meleeGear.equipment, weapon: 13576 /* Dragon warhammer */ },
    script(tick, api) {
      const act = (type) => command(api, { encounter: KIND, type });
      if (tick === 1) (protect(api, "ProtectMagic"), special(api), act("special-nylocas"));
      if (tick === 20) act("special-green-ball");
      if (tick === 60) act("enrage");
      fight(api);
    },
  },
  // Two players with bows through phases 2 and 3. After the opening volley they move
  // into bounce range on opposite sides of her so that the lightning passes through her;
  // her hitpoints are set as in the two above.
  {
    name: "verzik/duo",
    kind: KIND,
    seed: 23,
    ticks: 620,
    mechanics: { infiniteHealth: true, verzikStartPhase: "p2" },
    ...rangedGear,
    start: [40, 26],
    players: [{ id: second, start: [24, 26], ...rangedGear }],
    script(tick, api) {
      if (tick === 1) {
        protect(api, "ProtectRange");
        protect(as(api, second), "ProtectRange");
      }
      if (tick === 9) {
        api.moveTo(36, 26);
        as(api, second).moveTo(28, 26);
      }
      if (tick < 13) return;
      if (tick === 60) setBossHp(api, 900);
      // The Athanatos lives and heals her: her hitpoints are held at 1 until a hit ends the phase.
      if (tick >= 150 && phase(api) === "p2") setBossHp(api, 1);
      if (tick === 480) setBossHp(api, 500);
      // The tornadoes come on tiles of their own choosing and heal her as they reach the two: held at 30 as above.
      if (tick >= 570 && phase(api) === "p3") setBossHp(api, 30);
      fight(api);
      fight(as(api, second));
    },
  },
];
