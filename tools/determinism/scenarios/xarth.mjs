// Xarth (client/encounters/xarth/). He stands with his south-west tile at 30,30
// (3 x 3) and never moves; the player comes in at 24,31, west of him, with the
// three pillars of rubble south (33,26), east (36,32) and north (33,36) of him.
// The snapshot tells what a player watches for: the phase ("one", "two"), the
// blast coming (its tick, its quadrant, the bombs' tiles), the pillars, the fire,
// the corpses and the burn. Each script decides from it and the tick alone.
import { attack, castOn, command, item, magicGear, meleeGear, protect, rangedGear, setBossHp } from "./common.mjs";
import { inShadow, onFloor, within } from "../../../client/encounters/xarth/ids.js";

const KIND = "xarth";
const BOSS = "xarth";
const startAtSecondPhaseKey = "xarthStartAtSecondPhase"; // the setup option (encounter.js)
const blastNowCommand = { encounter: KIND, type: "xarth-blast-now" }; // the debug action (encounter.js)
const { shield, ...twoHanded } = meleeGear.equipment; // the scythe is two-handed

const state = (api) => api.engine.getEncounterSnapshot().state;
const distance = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
const corpses = (api) => api.npcs().filter((npc) => npc.id.startsWith("xarth-corpse") && npc.alive);
// The nearest tile behind a standing pillar, off the bombs and off the pillars and him.
const shelter = (api) => {
  const { pillars, blast } = state(api);
  const here = api.player().position;
  const standing = pillars.filter((pillar) => pillar.state === "intact");
  let best = null;
  for (let x = 23; x <= 39; x++) for (let y = 23; y <= 39; y++) {
    const tile = [x, y];
    if (!onFloor(tile) || within([30, 30], 3, tile) || standing.some(({ position }) => within(position, 2, tile))) continue;
    if (blast?.bombs.some((bomb) => bomb[0] === x && bomb[1] === y)) continue;
    if (!standing.some(({ position }) => inShadow(position, tile))) continue;
    if (!best || distance(tile, here) < distance(best, here)) best = tile;
  }
  return best;
};

export const scenarios = [
  {
    // His first phase with the Twisted bow: Protect from Magic against the bolts (a little through, and the burn),
    // and at each bombing he runs behind the nearest pillar, off the bombs: each blast misses him and breaks the
    // pillar he hid behind. After the third, the second phase: Protect from Missiles, the fire and the first corpse,
    // which he leaves to heal Xarth. Infinite health.
    name: "xarth/pillars",
    kind: KIND,
    seed: 3,
    ticks: 140,
    mechanics: { infiniteHealth: true, autoPrepot: true },
    ...rangedGear,
    inventory: [item.rangingPotion],
    script(tick, api) {
      const { phase, blast } = state(api);
      if (phase === "waiting") return;
      const prayer = phase === "two" ? "ProtectRange" : "ProtectMagic";
      if (api.player().activePrayer !== prayer) protect(api, prayer);
      if (blast) {
        const tile = shelter(api);
        if (tile && distance(tile, api.player().position) > 0) {
          if (api.player().attackTarget !== null) attack(api, null);
          api.moveTo(...tile);
        }
        return;
      }
      if (api.player().attackTarget !== BOSS) attack(api, BOSS);
    },
  },
  {
    // No prayer, standing where he came in: every bolt that hits sets him burning, a stack more each (5 at most), the
    // bombs land on him, and the first blast, its quadrant his, hits him with 3 stacks more.
    name: "xarth/unprotected",
    kind: KIND,
    seed: 5,
    ticks: 70,
    mechanics: { infiniteHealth: true },
    ...rangedGear,
    script() {},
  },
  {
    // From his second phase (the setup option), in magic gear with the Kodai wand: Protect from Missiles, and Water
    // Surge on each corpse as it rises and again until it dies (the first douses it, "Argh!"; each binds it 8 ticks),
    // and on Xarth between them. His spell's 5 ticks are slow against a corpse's walk: one, hurt, reaches Xarth and heals
    // him twice what it has left.
    name: "xarth/corpses-doused",
    kind: KIND,
    seed: 6,
    ticks: 130,
    start: [27, 27], // south-west of him, in a spell's reach of most of the room's edge
    mechanics: { infiniteHealth: true, [startAtSecondPhaseKey]: true },
    equipment: { ...magicGear.equipment, weapon: item.kodaiWand, shield: item.elidinisWardF },
    inventory: [555, 556, 21880], // water, air and wrath runes, for Water Surge
    supplies: { spellbook: "standard" }, // the engine refuses a spell of another book (#284)
    script(tick, api) {
      if (state(api).phase === "waiting") return;
      if (api.player().activePrayer !== "ProtectRange") protect(api, "ProtectRange");
      const target = corpses(api)[0]?.id ?? BOSS;
      if (api.player().attackTarget !== target) castOn(api, target, "Water Surge");
    },
  },
  {
    // From his second phase, beside him with the scythe and Protect from Melee: mostly his shot, now and then his swipe,
    // halved by the prayer, and a bleed after each that lands.
    name: "xarth/melee-beside",
    kind: KIND,
    seed: 13,
    ticks: 60,
    mechanics: { infiniteHealth: true, [startAtSecondPhaseKey]: true },
    equipment: { ...twoHanded, weapon: item.scytheOfVitur },
    script(tick, api) {
      if (state(api).phase === "waiting") return;
      if (api.player().activePrayer !== "ProtectMelee") protect(api, "ProtectMelee");
      if (api.player().attackTarget !== BOSS) attack(api, BOSS);
    },
  },
  {
    // From his second phase, his hitpoints at 1,500 (the boss hitpoints control): he leaves every corpse be, and two
    // reach Xarth and heal him, twice what each has left; the second heal brings the blast on, the whole room, no
    // pillar left to hide behind. Then the debug action brings one more.
    name: "xarth/heals-and-blast",
    kind: KIND,
    seed: 8,
    ticks: 150,
    mechanics: { infiniteHealth: true, [startAtSecondPhaseKey]: true },
    ...rangedGear,
    script(tick, api) {
      if (tick === 2) setBossHp(api, 1500);
      if (state(api).phase === "waiting") return;
      if (api.player().activePrayer !== "ProtectRange") protect(api, "ProtectRange");
      if (tick === 120) command(api, blastNowCommand);
    },
  },
  // A fresh fight: his first two bolts.
  {
    name: "xarth/start",
    kind: KIND,
    seed: 1,
    ticks: 12,
    script() {},
  },
];
