// The Dagon'hai (client/encounters/dagonhai/). The Elder and two monks stand in the
// west of the room as it starts and walk to their places (the Elder 33,36, the
// monks their stations); the cauldron is in the middle (31,31, 3 x 3); the player
// comes in at 37,31. The snapshot tells what a player watches for: the shield and
// its breaks, the channels (caster, element, end), the stunned, the tome (its
// line's tiles and the tick its power flies), the fireballs, the rifts. Each
// script decides from it and the tick alone.
import { attack, castOn, protect, command, item, magicGear } from "./common.mjs";

const KIND = "dagonhai";
const ELDER = "dagonhai-elder";
const TRIO = ["dagonhai-elder", "dagonhai-staff-monk", "dagonhai-book-monk"];

const state = (api) => api.engine.getEncounterSnapshot().state;
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const surges = { fire: "Fire Surge", water: "Water Surge", air: "Wind Surge", earth: "Earth Surge" };

// The wiki's ranged set with a Twisted bow, and the Twinflame staff with the four surges' runes (loadouts.js).
const ranged = {
  equipment: {
    weapon: item.twistedBow, head: item.masoriMask, body: item.masoriBody, legs: item.masoriChaps, hands: item.zaryteVambraces,
    boots: 31097, amulet: 33639, cape: 28951, ring: item.venatorRing,
  },
  supplies: {
    equippedAmmo: { id: 33595 },
    runePouch: { kind: "divine", slots: [{ id: 4695 }, { id: 4699 }, { id: 21880 }, null] },
    spellbook: "standard",
  },
  inventory: [27281],
};
// The raid's magic set with the Twinflame staff: past the wiki's +75 Magic attack bonus, so that every counter hits.
const staff = { ...ranged, equipment: { ...magicGear.equipment, weapon: 30634 } };

// The protection prayer against the Elder's next throw: the style of the one in the air, read off his last attack.
const pray = (api) => {
  const event = api.engine.getLastTickEvents().find((entry) => entry.type === "zuk_attack" && entry.sourceId === ELDER);
  if (!event) return;
  const prayer = event.attack === "dagonhai_magic" ? "ProtectMagic" : "ProtectRange";
  if (api.player().activePrayer !== prayer) protect(api, prayer);
};

export const scenarios = [
  // A fresh fight: the lines of the start, the walk to their places, the Elder's first throws and his first channel.
  {
    name: "dagonhai/start",
    kind: KIND,
    seed: 1,
    ticks: 30,
    mechanics: { infiniteHealth: true },
    ...ranged,
    script() {},
  },
  // The counter-spells: in the magic set, with the Twinflame staff, the surge of each channel's element on its caster as it begins (each
  // interrupted, stunned, and the Elder's throws put off), the Elder hit between. Infinite health.
  {
    name: "dagonhai/counter-spells",
    kind: KIND,
    seed: 3,
    ticks: 160,
    mechanics: { infiniteHealth: true },
    ...staff,
    script(tick, api) {
      const { phase, channels } = state(api);
      if (phase !== "ritual") return;
      pray(api);
      const channel = channels[0];
      if (channel) {
        if (api.player().attackTarget !== channel.caster || api.player().manualCastSpell !== surges[channel.element]) castOn(api, channel.caster, surges[channel.element]);
        return;
      }
      if (api.player().attackTarget !== ELDER) castOn(api, ELDER, "Fire Surge");
    },
  },
  // The tomes: the player steps onto each tome's line as it shows and holds it till its power has flown (Zamorak's burn
  // and fireballs, Bandos's blow), then off the fireballs; the Elder hit with the bow between. No channel is
  // countered: the fourth runs out before Saradomin's tome, the ritual is done and the three surge at him.
  {
    name: "dagonhai/blocks-tomes",
    kind: KIND,
    seed: 5,
    ticks: 150,
    mechanics: { infiniteHealth: true },
    ...ranged,
    script(tick, api) {
      const { phase, tome, fireballs } = state(api);
      if (phase !== "ritual") return;
      pray(api);
      const now = api.engine.worldState.tick;
      const here = api.player().position;
      if (tome && tome.tiles.length > 0 && tome.fliesAt >= now) {
        if (!tome.tiles.some((tile) => same(tile, here))) {
          const nearest = [...tome.tiles].sort((a, b) => Math.max(Math.abs(a[0] - here[0]), Math.abs(a[1] - here[1])) - Math.max(Math.abs(b[0] - here[0]), Math.abs(b[1] - here[1])))[0];
          if (api.player().attackTarget !== null) attack(api, null);
          api.moveTo(...nearest);
        }
        return;
      }
      if (fireballs.some(({ tile, burstsAt }) => burstsAt > now && same(tile, here))) {
        if (api.player().attackTarget !== null) attack(api, null);
        api.moveTo(here[0] + 2, here[1]);
        return;
      }
      if (api.player().attackTarget !== ELDER) attack(api, ELDER);
    },
  },
  // A break of the shield (the debug action), its rifts in their corner: the player walks beside them and closes them,
  // then kills the imps that came out, Protect from Melee on.
  {
    name: "dagonhai/rifts",
    kind: KIND,
    seed: 7,
    ticks: 70,
    mechanics: { infiniteHealth: true },
    ...ranged,
    script(tick, api) {
      if (tick === 12) command(api, { encounter: KIND, type: "dagonhai-break-shield" });
      if (tick === 13) protect(api, "ProtectMelee");
      const { rifts } = state(api);
      const imp = api.npcs().find((npc) => npc.id.startsWith("dagonhai-imp-") && npc.alive);
      if (rifts.length > 0 && tick > 13) {
        const [x, y] = rifts[0].tile;
        const here = api.player().position;
        if (Math.max(Math.abs(here[0] - x), Math.abs(here[1] - y)) !== 1) {
          if (api.player().attackTarget !== null) attack(api, null);
          api.moveTo(x - 1, y);
        }
        return;
      }
      if (imp && api.player().attackTarget !== imp.id) attack(api, imp.id);
    },
  },
  // To their deaths, the shield broken by the debug action five times: the ritual breaks, the cauldron bursts, and the
  // three, of 7 hitpoints now, are shot one by one.
  {
    name: "dagonhai/kill",
    kind: KIND,
    seed: 9,
    ticks: 90,
    mechanics: { infiniteHealth: true },
    ...ranged,
    script(tick, api) {
      const { phase, breaks } = state(api);
      if (phase === "ritual" && tick >= 12 && tick % 4 === 0 && breaks < 5) command(api, { encounter: KIND, type: "dagonhai-break-shield" });
      if (phase !== "broken") return;
      const target = TRIO.map((id) => api.npcs().find((npc) => npc.id === id)).find((npc) => npc?.alive);
      if (target && api.player().attackTarget !== target.id) attack(api, target.id);
    },
  },
];
