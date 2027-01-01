// The Dagon'hai (https://oldschool.runescape.wiki/w/Dagon%27hai_Elder): the Elder and
// two Monks, level 427, a fourth-room boss of The Fractured Archive raid ("TFA").
// Solo: the raid's least scale (two players), a shield of 640 shared by the three.
//
// The three hold one shield, broken five times. The fight runs on a beat of 50
// ticks, the monks' the same to the tick in every recording (the Elder's channels
// come every 50 or 51):
// - the Elder throws at the player every 5 ticks, a Water Surge or a rock, landing
//   5 ticks later (up to 30 and 29; the right protection prayer at the landing
//   takes it all);
// - each of the three in turn channels an element ("I'll feed the flames!" fire,
//   "...guide the flow!" water, "...focus the winds!" air, "...strengthen the bond!"
//   earth). A spell of that element that hits him in the 18 ticks interrupts it:
//   "Argh!", his max hit, he is stunned for 12 ticks and takes 15% more. A channel
//   that runs out, or a tome unblocked, charges the cauldron by a quarter: at four
//   the ritual is done: the three take their other forms, the cauldron goes,
//   the Elder casts, and 10 ticks on the fight is lost (OBS, one wipe);
// - a monk empowers a god tome (Zamorak, Bandos, Saradomin in turn) and its line,
//   from him to the cauldron, shows: the player on it as its power flies blocks
//   it ("Curse you!"): Zamorak's burns him and drops fireballs round him,
//   Bandos's hits him hard, Saradomin's heals him. Unblocked, Zamorak's and
//   Bandos's hit him anyway and Saradomin's heals the three, and each charges the
//   cauldron;
// - the shield broken, the three restore it ("The power of Zamorak protects
//   us!") at a fifth of the ritual's stability, and demonic rifts open in a
//   corner, clockwise round the room: a player beside a rift closes it; open,
//   it lets out an imp every 3 ticks (up to 20, little through Protect from
//   Melee; any hit on one is a max hit, and its death powers the player's next
//   hit on the three by a third);
// - the cauldron walks round the middle of the room, and pushes a player in its
//   way out of it (9);
// - the fifth time, the ritual breaks: the cauldron bursts and the three, of 7
//   hitpoints each now, are there to be killed.
//
// Sources: WIKI Dagon'hai_Elder, Dagon'hai_Monk and The_Fractured_Archive/Strategies (read
// 2026-11-29). OBS (REC): four recordings of the game, raids of The Fractured Archive on
// 2026-11-27 by seven, six and four players and on 2026-12-01 by four (none solo), each with a
// kill of the Dagon'hai: outside.wiki/sendtherapy/fight/EjrQqf4kX6DKr-twvD2a9w,
// ZpDI5RpfPGUVdqCxF8WUng and nWRWLSQJjIUNmfMTl-R2CQ (ids.js), read tick by tick, and
// AuxPIu6dckhkFoiftM_aFA (no channel run out, no tome unblocked), checked against them. Where they and the wiki differ, they win
// and the line says so. The three are not in the monster table: their stats are the wiki's
// infobox (and the cache's levels). Numbers no source gives are marked inferred.
//
// A fifth, agFIMcp2t8b6SidwhwbXKg (six players, 2026-12-05, read 2026-12-18), is a wipe: two channels run out and two
// tomes unblocked, and the ritual done (its constants' note).
//
// Not seen in any recording, and modelled from the wiki alone: an unblocked Zamorak tome, and what an unblocked
// Saradomin one heals (the one recorded flew as the ritual was done).
// Left out: the damage of Saradomin's blue shadows struck by lightning and the heal of his
// yellow ones (WIKI; OBS (REC): neither seen, only their graphics and the blue ones' heal,
// both modelled), the damage of a blocked Bandos's shockwave on the blocker's teammates
// (solo there are none; OBS (REC, 2 of 2, AuxPI): a ring hits a teammate on its tile as the
// tick began, the eighth 8 ticks on, 23 and 25), a rift's drain of prayer (its rate unrecorded), the wiki's "can also
// hit players facing it within 6-8 tiles", and the Tonalztics of Ralos's Defence drain to 0
// (the engine's drain applies).
import { createSeededRandom } from "../../engine/random.js";
import { getActiveSpell } from "../../data/weaponCategories.js";
import { combatSpells, getSpellDefinition } from "../../data/combatSpells.js";
import { defineNpc, NpcDefinitionRegistry } from "../shared/npcDefinitions.js";
import { rollNpcAttack } from "../shared/npcAttack.js";
import { buildActorVisualTarget, faceActorToward, healNpc } from "../shared/npcHelpers.js";
import { emitInfernoNpcAttack, emitInfernoVisual } from "../inferno/events.js";
import {
  npcTypeIds, seqIds, spotAnims, channelSpots, surgeProjectiles, projectiles, mapSquare, trioSize, cauldronSize, starts, elderPlace,
  cauldronStart, cauldronCorners, stations, firstStations, riftCorners, riftOrder, playerStart, sameTile, within, edgeDistance, chebyshev,
} from "./ids.js";
import { dagonhaiLoadouts } from "./loadouts.js";

export const dagonhaiKind = "dagonhai";
export const dagonhaiMapSquare = mapSquare;
export const elderId = "dagonhai-elder";
export const staffMonkId = "dagonhai-staff-monk";
export const bookMonkId = "dagonhai-book-monk";
export const cauldronId = "dagonhai-cauldron";
export const trioIds = [elderId, staffMonkId, bookMonkId];
// Debug actions for practice: break the shield now; the next channel or tome now.
export const breakShieldCommand = { encounter: dagonhaiKind, type: "dagonhai-break-shield" };

// WIKI: the infobox's 640 hitpoints, the raid's scale of two (the least). OBS (REC): the shield came back as a heal of
// 1,200, 1,730 and 2,000 for four, six and seven players (15 of 15), and the damage dealt to the three between two
// breaks came to it each time: the wiki's 640 and 43.63% more a player past two gives 1,198, 1,757 and 2,036.
const shieldHitpoints = 640;
const shields = 5; // OBS (REC, 3 of 3): the fifth break ends the ritual (WIKI: "five times")
const weakHitpoints = 7; // CACHE (16644, 16646, 16648), WIKI
const startTick = 1; // inferred: the fight starts as its countdown ends
// OBS (REC, 3 of 3): the lines of the start, ticks after it.
const openingLines = [
  [1, elderId, "We have company!"],
  [5, elderId, "Search for the books, I'll handle this interruption."],
  [9, bookMonkId, "Yes, Master!"],
  [10, staffMonkId, "Ritual time!"],
];
const firstThrowTicks = 5; // OBS (REC, 3 of 3)
const throwEvery = 5; // OBS (REC, 3 of 3, every throw between channels; WIKI: 6)
const throwLandTicks = 5; // OBS (REC, 110 of 110): the hit 5 ticks after the throw
const magicMax = 30; // WIKI
// WIKI: 27. OBS (REC): 29, 14 and 2 through no prayer (3 of 43): 29 here.
const rangedMax = 29;
// OBS (REC, 18 of 18 on the recorder, 89 of 92 on all): nothing through the right prayer at the landing.
// The ritual done. OBS (REC, 1 of 1: outside.wiki/sendtherapy/fight/agFIMcp2t8b6SidwhwbXKg, the cauldron's fourth charge at
// its tick 140 and "You failed to survive the Fractured Archive." at 150): the three take their other forms (16644, 16646,
// 16648) with the charge; the book monk's line with it, the staff monk's and the Elder's a tick on; the cauldron's two
// animations (14678, then 14679 with 4160) and it is gone 3 ticks on; the Elder's "No survivors!" 4 ticks on and his cast
// (14604, with 4076 and 4077, and two of 4078 to a tile) 6 on; the raid lost 10 on, with no hitsplat. No throw of the
// Elder's and no attack of the monks' between. The wiki has "a barrage of empowered surge spells" through prayer.
const ritualLines = { book: "The tome's power is ours!", staff: "Guthix's power, now Zamorak's!", elder: "Life and death, at our command!" };
const ritualOtherLinesTicks = 1;
const ritualCauldronGoneTicks = 3;
const ritualLastLineTicks = 4;
const ritualCastTicks = 6;
const ritualEndTicks = 10;
const ritualEndDamage = 999; // inferred: the raid's loss as the player's death
// OBS (REC, 4 recordings): the Elder's channels, ticks after the start, as most often recorded: 20, 71 and 122 (4
// of 4), 172 (3 of 4; 173), 222 (2 of 4; 223, 224), 273 (1 of 2; 275); then every 51 (1 of 1: 275 to 326; 14 of the
// 20 recorded gaps are 51, the rest 50, and no rule found for which). The monks' tomes at 33 and every 50, their
// channels at 45 and every 50 (OBS (REC), 21 and 21 of 21).
const elderChannelTicks = [20, 71, 122, 172, 222, 273];
const elderChannelEvery = 51;
const tomeTicks = 33;
const monkChannelTicks = 45;
const beat = 50;
const channelTicks = 18; // OBS (REC, 1 of 1 that ran out): "Ever closer to ultimate power!" 18 ticks on (WIKI: 17 to interrupt)
const stunTicks = 12; // WIKI: 12 ticks of 15% more damage
const stunBonus = 0.15; // WIKI
const stunGraphicTicks = 10; // OBS (REC, 15 of 15): the stun's graphic (3993) on him every 2 ticks from "Argh!" to 10 on
const counterSureBonus = 75; // WIKI: the Magic attack bonus that makes a counter-spell sure to hit
// OBS (REC, 14 of 14): the Elder's first throw 12 to 16 ticks after his "Argh!".
const afterStunThrow = [12, 16];
const afterChannelThrow = 5; // inferred: on his beat once it has run out
// OBS (REC, 14 of 14): a monk kneels at his station again 12 ticks after his "Argh!" (10 to 13).
const kneelAfterStun = 12;
const kneelAfterSuccess = 2;
// WIKI: the charge bar in 25% steps, for a channel that runs out or a tome unblocked. OBS (REC): a splat of 25 on the
// cauldron and its bar from 0 to 15 of 60, for a channel (1 of 1) and for Bandos's tome unblocked (1 of 1, as it flies).
const chargePerMiss = 25;
const stabilityPerBreak = 20; // WIKI: 20% steps; OBS (REC, 15 of 15): a splat of 20 on the cauldron
const elements = ["fire", "water", "air", "earth"];
const channelLines = { fire: "I'll feed the flames!", water: "I'll guide the flow!", air: "I'll focus the winds!", earth: "I'll strengthen the bond!" };
// The tome's moments, ticks after "What have we here?" (OBS (REC, 15 of 15)).
const tomeLineTicks = 3; // its god's line, its empowerment and the line on the floor
const tomeFliesTicks = 7; // "Curse you!" and its power to the blocker, or to the cauldron
const tomeLandsTicks = 1; // OBS (REC, 14 blocks): on the blocker a tick after it flies
const unblockedLandsTicks = 2; // OBS (REC, 1 of 1): Bandos's shockwave on the players 2 ticks after it flew
const tomeGods = ["zamorak", "bandos", "saradomin"]; // WIKI, OBS (REC, 15 of 15): in this order
const tomeLines = { zamorak: "Zamorak fuels us!", bandos: "Bandosian strength, feed the flame!", saradomin: "Saradominist zeal, feed the flame!" };
const monkMoveTicks = 10; // OBS (REC, 15 of 15): a monk walks to his next station 10 ticks after his tome
// The tomes' damage. Zamorak: OBS (REC, 5 blocks): 24 to 26 on the blocker (WIKI: up to 30), and a burn: splats of 3
// 4, 8, 12, 16 and 20 ticks on (OBS (REC, 2 of 2); WIKI: "starting at 3").
const zamorakHit = [24, 26];
const burnTicks = [4, 8, 12, 16, 20];
const burnDamage = 3;
// OBS (REC, 5 blocks): fireballs on the tiles round each player, bursting 3, 4 and 5 ticks after they fall (4145, 4146,
// 4147); OBS (REC, 1 hit): 28 on the one he stood on. inferred: 20 to 30 (WIKI: the tome's "up to 30").
const fireballDamage = [20, 30];
const bandosHit = [45, 55]; // OBS (REC, 2 blocks): 52 (WIKI: up to 55); inferred: from 45
const shockwaveHit = [23, 29];
const blockedShockwaveFrom = 3; // OBS (REC, 2 of 2): the blocked shockwave's first ring, 3 out from the blocker // OBS (REC, 1 unblocked, 4 players): 23 to 29 on each
const saradominHeal = [17, 20]; // OBS (REC, 1 block): 17 (WIKI: up to 20); inferred: from 17
const saradominTrioHeal = 55;
const shadowReach = 7; // OBS (REC, 3 blocks): the shadows within 7 tiles of the cauldron's middle (x 27 to 39, y 25 to 38)
const blueShadows = 30; // OBS (REC): 29, 31 and 32
const yellowShadows = 6; // OBS (REC): 6, 6 and 5
const shadowHealTicks = 5; // OBS (REC, 9 heals in 3 blocks): 5 ticks after the tome lands
const shadowHeal = 48; // OBS (REC): to full each time, the most seen 48 (24 and 24); inferred: up to 48
const shadowHealSplat = 24; // OBS (REC): splats of 24 and the rest // WIKI: unblocked, "healed for up to 55"
// Rifts (WIKI: "Demonic rifts"): OBS (REC, 15 interludes): two in a corner at solo's scale (four players: two; six and
// seven: two corners), three in the fourth.
const riftHitpoints = 40; // OBS (REC): their health bar's 40
const riftDrain = 10; // OBS (REC, 4 rifts): closed in 4 ticks with a player beside it
const impTicks = [8, 11, 14]; // OBS (REC, 5 rifts): an imp 8, 11 and 14 ticks after it opened
const riftGoneTicks = 19;
const riftClosedGoneTicks = 2; // OBS (REC, 3 of 3 left open): gone 19 ticks after it opened
const impHitpoints = 44; // CACHE
const impMax = 20; // WIKI
const impPrayerLeaves = 0.15; // OBS (REC, 23 splats through Protect from Melee): 0 to 3; inferred: 3 of 20
const impAttackSpeed = 4; // OBS (REC)
const impBonus = 1 / 3; // WIKI: 33% (from 25%, 11 November 2026)
const impBonusTicks = 15; // OBS (REC, 1 of 1): "The demonic energy fades..." 15 ticks after the last kill
const impLines = ["Chaos reign!", "For the masters!"]; // OBS (REC)
const pushDamage = 9; // WIKI: "up to 9"; OBS (REC, 1 of 1): 9, a tick after the push
const cauldronStepTicks = 2; // OBS (REC, 3 of 3): a tile every 2 ticks
const cauldronMoveTicks = 43; // OBS (REC, 3 of 3): from 43 and every 50
const endLineTicks = 1;
const cauldronGoneTicks = 3; // OBS (REC, 3 of 3): gone 3 ticks after it bursts // OBS (REC, 3 of 3): the monks' "AAARRGGH!" a tick after the Elder's line
const deathTicks = 6; // inferred: the room done 6 ticks after the last death (OBS (REC): 7, 7 and 7 to the message)

const trioLevels = { hitpoints: shieldHitpoints, attack: 1, strength: 1, defence: 100, ranged: 260, magic: 290 }; // WIKI, CACHE
const trioStats = () => ({
  burnImmunity: null, // WIKI: not immune
  freezeResistance: 0, // WIKI
  poisonResistance: 100, // WIKI: immune to poison and venom
  attributes: [],
  levels: { attack: trioLevels.attack, strength: trioLevels.strength, defence: trioLevels.defence, ranged: trioLevels.ranged, magic: trioLevels.magic },
  offensive: { atk: 0, ranged: 180, magic: 250, str: 1, rangedStr: 0, magicStr: 0 }, // WIKI
  defensive: { stab: 50, slash: 50, crush: 50, rangedLight: 80, rangedStandard: 80, rangedHeavy: 80, magic: 100 }, // WIKI
});
// CACHE: its levels; its bonuses are on no page (inferred: none).
const impStats = () => ({
  burnImmunity: null,
  freezeResistance: 0,
  poisonResistance: 0,
  attributes: ["demon"],
  levels: { attack: 250, strength: 195, defence: 50, ranged: 66, magic: 125 },
  offensive: { atk: 0, ranged: 0, magic: 0, str: 0, rangedStr: 0, magicStr: 0 },
  defensive: { stab: 0, slash: 0, crush: 0, rangedLight: 0, rangedStandard: 0, rangedHeavy: 0, magic: 0 },
});

const animations = { idle: null, walk: null, run: null, attack: null, death: null };
const key = (tile) => tile.join();
const step = (from, to) => [from[0] + Math.sign(to[0] - from[0]), from[1] + Math.sign(to[1] - from[1])];
const centreOf = (position, size) => [position[0] + size / 2, position[1] + size / 2];
const onActor = (spotAnimId, actor, delayCycles = 0, height = 0) => ({ spotAnimId, target: buildActorVisualTarget(actor), height, delayCycles });
const onTile = (spotAnimId, position, delayCycles = 0) => ({ spotAnimId, target: { kind: "tile", position: [...position] }, height: 0, delayCycles, onGround: true });
const projectileVisual = (from, to, { spotAnimId, startCycles = 0, endCycles = 30, startHeight = 160, endHeight = 140, slope = 16, startPos = 0 }) => ({
  spotAnimId,
  sourcePosition: centreOf(from.position, from.size),
  target: buildActorVisualTarget(to),
  startDelayCycles: startCycles,
  endDelayCycles: endCycles,
  slope,
  startOffset: startPos,
  startHeight,
  endHeight,
});
const playerSpell = (player) => {
  if (!player) return null;
  if (player.manualCastSpell) return getSpellDefinition(player.manualCastSpell) ?? null;
  return getActiveSpell({ weaponId: player.equipment?.weapon, selectedStyleIndex: player.selectedAttackStyleIndex, selectedSpell: player.combatSupplies?.selectedSpell, spellbook: player.combatSupplies?.spellbook });
};
// The spell table's element (getSpellDefinition gives none).
const elementOf = (spellName) => combatSpells.find((spell) => spell.name === spellName)?.element ?? null;
const isTrio = (actor) => trioIds.includes(actor?.id);
const isImp = (actor) => actor?.archetypeId === "dagonhai-imp";

// The tiles of a tome's line. OBS (REC, 6 lines read tile by tile): a band about two tiles wide from the monk's
// south-west tile to the cauldron's middle, both ends' tiles in it, 10 to 16 tiles. Fitted: the tiles whose middles lie
// within 0.9 of a tile of the line from the middle of his south-west tile to the cauldron's middle (85 of the 91
// recorded tiles, 9 more).
const lineHalfWidth = 0.9;
export function tomeLineTiles(monkPosition, cauldronPosition) {
  const [ax, ay] = [monkPosition[0] + 0.5, monkPosition[1] + 0.5];
  const [bx, by] = centreOf(cauldronPosition, cauldronSize);
  const length = Math.hypot(bx - ax, by - ay);
  const tiles = [];
  for (let x = Math.floor(Math.min(ax, bx)) - 1; x <= Math.ceil(Math.max(ax, bx)) + 1; x++) {
    for (let y = Math.floor(Math.min(ay, by)) - 1; y <= Math.ceil(Math.max(ay, by)) + 1; y++) {
      const [px, py] = [x + 0.5, y + 0.5];
      const along = ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / (length * length);
      if (along < 0 || along > 1) continue;
      const across = Math.abs((px - ax) * (by - ay) - (py - ay) * (bx - ax)) / length;
      if (across <= lineHalfWidth) tiles.push([x, y]);
    }
  }
  return tiles;
}
// The way a line points from the cauldron to the monk, as the index of its graphic (ids.js: south first, clockwise).
const lineGraphic = (monkPosition, cauldronPosition) => {
  const [ax, ay] = centreOf(monkPosition, trioSize);
  const [bx, by] = centreOf(cauldronPosition, cauldronSize);
  const angle = Math.atan2(-(ax - bx), -(ay - by)); // 0 south, pi/2 west, as the engine's facing
  return spotAnims.tomeLine[((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8];
};

const elderDefinition = defineNpc({
  id: "dagonhai-elder",
  move: ({ actor, config }) => config.walkStep(actor),
  tick: ({ actor, context, config }) => config.elderTurn(actor, context),
});
const monkDefinition = defineNpc({
  id: "dagonhai-monk",
  move: ({ actor, config }) => config.walkStep(actor),
  tick: ({ actor, context, config }) => config.monkTurn(actor, context),
});
const cauldronDefinition = defineNpc({ id: "dagonhai-cauldron", move: ({ actor, context, config }) => config.cauldronStep(actor, context) });
const riftDefinition = defineNpc({ id: "dagonhai-rift", move: false });
const impDefinition = defineNpc({ id: "dagonhai-imp", tick: ({ actor, context, config }) => config.impTurn(actor, context) });

class DagonhaiEncounter {
  kind = dagonhaiKind;
  constructor() {
    this.definitions = new NpcDefinitionRegistry([elderDefinition, monkDefinition, cauldronDefinition, riftDefinition, impDefinition].map((definition) => definition.register(this)));
    this.reset();
  }
  reset(seeds) {
    this.seed = seeds?.encounterSeed ?? Math.floor(Math.random() * 2 ** 32);
    this.random = createSeededRandom(this.seed);
    this.visualRandom = createSeededRandom(this.seed ^ 0x5eed);
    this.outcome = { phase: "active" };
    this.startRun();
  }
  startRun() {
    this.now = 0;
    this.tasks = [];
    this.pending = [];
    this.phase = "waiting"; // "waiting" | "ritual" | "broken" | "dead"
    this.shield = shieldHitpoints;
    this.breaks = 0;
    this.shieldBroken = false;
    this.stability = 100;
    this.charge = 0;
    this.ritualDone = false;
    this.nextThrowAt = Infinity;
    this.channels = new Map(); // caster id -> { element, startedAt, endsAt }
    this.stunnedUntil = new Map(); // caster id -> tick
    this.walkTo = new Map(); // actor id -> tile
    this.monkStation = { [staffMonkId]: firstStations.staff, [bookMonkId]: firstStations.book };
    this.tome = null; // { caster, god, startedAt, tiles, fliesAt, blocked }
    this.fireballs = []; // { tile, burstsAt }
    this.rifts = []; // { id, openedAt, imps }
    this.riftCount = 0;
    this.impCount = 0;
    this.riftStart = null;
    this.impBonusUntil = -1;
    this.cauldronPath = [];
    this.cauldronPathFrom = 0;
    this.pushedAt = null;
    this.playerAnimation = null;
    this.weakDead = new Set();
  }
  randomInt([low, high]) {
    return low + Math.floor(this.random() * (high - low + 1));
  }
  pick(list) {
    return list[Math.floor(this.random() * list.length)];
  }
  later(ticks, task) {
    this.tasks.push({ tick: this.now + ticks, task });
  }
  trio(world) {
    return trioIds.map((id) => world.getNpc(id)).filter(Boolean);
  }

  // --- what the engine always calls ---------------------------------------------
  getSeeds() {
    return { encounterSeed: this.seed };
  }
  getDefaultMechanicsConfig() {
    return {};
  }
  getDefaultPlayerStart() {
    return [...playerStart];
  }
  getIntroConfig() {
    return null;
  }
  getArenaConfig() {
    return { bounds: null, collisionMap: null, walkableTiles: null };
  }
  configureRunStart() {
    this.random = createSeededRandom(this.seed);
    this.visualRandom = createSeededRandom(this.seed ^ 0x5eed);
    this.startRun();
  }
  createNpcs() {
    const member = (definition, id, npcTypeId, archetypeId, position, role) =>
      definition.createActor(
        {
          id, kind: "npc", role, npcTypeId, archetypeId, size: trioSize, alive: true,
          position: [...position], previousPosition: [...position], facing: 1536, history: new Map(),
          vitals: { hp: shieldHitpoints, maxHp: shieldHitpoints },
          formulaStats: trioStats(),
          combat: { attackSpeed: throwEvery, attackRange: 10, attackStyle: "magic", nextActionTick: Infinity, targetId: "player", lastAttackTick: null, animations: { ...animations } },
        },
        {},
      );
    return [
      // Three of one shield, none the boss: the engine keeps a boss in the world after his death, and the default scene
      // plays his death only for one that is not. The Elder first, the one the interface shows.
      member(elderDefinition, elderId, npcTypeIds.elder, "dagonhai-elder", starts.elder, "minion"),
      member(monkDefinition, staffMonkId, npcTypeIds.staffMonk, "dagonhai-staff-monk", starts.staff, "minion"),
      member(monkDefinition, bookMonkId, npcTypeIds.bookMonk, "dagonhai-book-monk", starts.book, "minion"),
      cauldronDefinition.createActor(
        {
          id: cauldronId, kind: "npc", role: "minion", npcTypeId: npcTypeIds.cauldron, archetypeId: "dagonhai-cauldron", size: cauldronSize, alive: true, untargetable: true,
          position: [...cauldronStart], previousPosition: [...cauldronStart], facing: 0, history: new Map(),
          vitals: { hp: 0, maxHp: 100 }, shieldBar: { ratio: 0 }, formulaStats: null, // its charge (processPostTick)
          combat: { attackSpeed: 4, attackRange: 1, attackStyle: "melee", nextActionTick: Infinity, targetId: null, lastAttackTick: null, animations: { ...animations } },
        },
        {},
      ),
    ];
  }

  // --- every tick ------------------------------------------------------------------
  resolveHazards(context) {
    this.now = context.tick;
    this.context = context;
    if (this.phase === "waiting" && context.tick >= startTick) this.begin(context);
    for (let due = this.takeDueTask(); due; due = this.takeDueTask()) due.task(context);
    if (this.phase === "ritual") {
      for (const [caster, { element, startedAt }] of this.channels) if (context.tick > startedAt) context.tickEvents.emit({ type: "dagonhai_channel_tick", element, caster }); // its sound (audio.js)
      this.drainRifts(context);
      this.pushOutOfCauldron(context);
      this.burstFireballs(context);
    }
    const damages = this.pending;
    this.pending = [];
    return damages;
  }
  processPostTick(context) {
    this.now = context.tick;
    this.context = context;
    if (this.phase === "ritual" && this.shieldBroken) this.breakShield(context);
    if (this.outcome.phase === "resolving" && context.tick >= this.outcome.completionTick) this.outcome = { ...this.outcome, phase: "victory" };
    // The cauldron's bar: the ritual's charge. OBS (REC, 3 of 3): its health bar shown on every tick from the start,
    // 0 of 60 wide, 15 of 60 after a channel ran out (ZpDI t63); a break leaves it as it was (the wiki's "ritual
    // stability" health bar is not what the game draws). Drawn always (presentation.js), from its hitpoints.
    const cauldron = context.world.getNpc(cauldronId);
    if (cauldron) {
      cauldron.vitals = { hp: this.charge, maxHp: 100 };
      cauldron.shieldBar = { ratio: this.charge / 100 };
    }
    for (const actor of this.trio(context.world)) {
      const channel = this.channels.get(actor.id);
      actor.chargeBar = channel ? { fromTick: channel.startedAt, toTick: channel.endsAt } : undefined;
    }
    return [];
  }
  takeDueTask() {
    const index = this.tasks.findIndex((entry) => entry.tick <= this.now);
    return index < 0 ? null : this.tasks.splice(index, 1)[0];
  }
  hurt(source, baseDamage, { attackType = "typeless", prayerReduction, hitsplatType, noBlockAnimation } = {}) {
    const player = this.context.world.getPlayer();
    if (!player.alive) return;
    this.pending.push({ source, baseDamage, attackType, prayerReduction, playerPosition: [...player.position], ...(hitsplatType ? { hitsplatType } : {}), ...(noBlockAnimation ? { noBlockAnimation } : {}) });
  }
  visual(context, { animations: clips = [], graphics = [], projectiles: flying = [] }) {
    emitInfernoVisual(context.tickEvents, { animations: clips.map(([actorId, clipId]) => ({ actorId, clipId, delayCycles: 0 })), projectiles: flying, graphics });
  }
  say(context, actorId, text) {
    context.tickEvents.emit({ type: "overhead_text", anchor: { kind: "actor", actorId }, overheadText: text, overheadCycle: 5 });
  }
  message(context, text, color) {
    context.tickEvents.emit({ type: "game_message", kind: "game", segments: [color ? { text, color } : { text }] });
  }

  // --- the beat ----------------------------------------------------------------------
  begin(context) {
    this.phase = "ritual";
    const start = context.tick;
    for (const [ticks, actorId, text] of openingLines) this.later(ticks, (ctx) => this.phase === "ritual" && this.say(ctx, actorId, text));
    this.nextThrowAt = start + firstThrowTicks;
    this.walkTo.set(elderId, elderPlace);
    this.walkTo.set(staffMonkId, firstStations.staff);
    this.walkTo.set(bookMonkId, firstStations.book);
    this.scheduleBeat(start, 0);
  }
  // One beat of 50 ticks, its k-th: the Elder's channel, a tome, the other monk's channel, a side of the cauldron's walk.
  scheduleBeat(start, k) {
    const elderAt = (elderChannelTicks[k] ?? elderChannelTicks.at(-1) + elderChannelEvery * (k - elderChannelTicks.length + 1)) + start;
    const tomeCaster = k % 2 === 0 ? staffMonkId : bookMonkId;
    const channeler = k % 2 === 0 ? bookMonkId : staffMonkId;
    const at = (tick, task) => this.tasks.push({ tick, task });
    const going = () => this.phase === "ritual" && !this.ritualDone; // the ritual done, no more channels or tomes
    at(elderAt, (ctx) => going() && this.beginChannel(ctx, elderId));
    at(start + tomeTicks + beat * k, (ctx) => going() && this.beginTome(ctx, tomeCaster, tomeGods[k % 3]));
    at(start + monkChannelTicks + beat * k, (ctx) => going() && this.beginChannel(ctx, channeler));
    at(start + cauldronMoveTicks + beat * k, (ctx) => {
      if (this.phase !== "ritual") return;
      const cauldron = ctx.world.getNpc(cauldronId);
      if (cauldron) {
        this.cauldronPath = [cauldronCorners[k % cauldronCorners.length]];
        this.cauldronPathFrom = ctx.tick;
      }
    });
    at(start + beat * (k + 1), () => this.phase === "ritual" && this.scheduleBeat(start, k + 1));
  }

  // --- moving -------------------------------------------------------------------------
  // The three walk to their places, a tile a tick; stunned or channelling, they stand.
  walkStep(actor) {
    const to = this.walkTo.get(actor.id);
    if (!to || this.phase !== "ritual" || this.isStunned(actor.id) || this.channels.has(actor.id)) return [];
    if (sameTile(actor.position, to)) {
      this.walkTo.delete(actor.id);
      if (actor.id !== elderId) this.visual(this.context, { animations: [[actor.id, "kneel"]] }); // OBS (REC): at his station
      return [];
    }
    return [{ npcId: actor.id, path: [step(actor.position, to)] }];
  }
  cauldronStep(actor, context) {
    const to = this.cauldronPath[0];
    // OBS (REC, 3 of 3): its first step on the tick its side begins, then every 2 ticks.
    if (!to || this.phase !== "ritual" || (context.tick - this.cauldronPathFrom) % cauldronStepTicks !== 0) return [];
    const next = step(actor.position, to);
    if (sameTile(next, to)) this.cauldronPath.shift();
    return [{ npcId: actor.id, path: [next] }];
  }
  // OBS (REC, 1 of 1): a player inside its footprint as a tick ends is put on the nearest tile out of it the next,
  // "The Cauldron pushes you out the way!", says "Argh!" and is hit for 9 a tick later.
  pushOutOfCauldron(context) {
    const cauldron = context.world.getNpc(cauldronId);
    const player = context.world.getPlayer();
    if (!cauldron || !player.alive || !within(cauldron.position, cauldronSize, player.position)) return;
    const [cx, cy] = centreOf(cauldron.position, cauldronSize);
    const [dx, dy] = [player.position[0] + 0.5 - cx, player.position[1] + 0.5 - cy];
    const out = Math.abs(dx) >= Math.abs(dy)
      ? [dx >= 0 ? cauldron.position[0] + cauldronSize : cauldron.position[0] - 1, player.position[1]]
      : [player.position[0], dy >= 0 ? cauldron.position[1] + cauldronSize : cauldron.position[1] - 1];
    context.teleportPlayer(out);
    this.pushedAt = context.tick;
    this.playerAnimation = { seqId: seqIds.pushed, tick: context.tick };
    this.message(context, "The Cauldron pushes you out the way!");
    context.tickEvents.emit({ type: "overhead_text", anchor: { kind: "player" }, overheadText: "Argh!", overheadCycle: 5 });
    this.later(1, () => this.phase === "ritual" && this.hurt("Cauldron", pushDamage));
  }

  // --- the Elder's throws ------------------------------------------------------------------
  isStunned(id) {
    return (this.stunnedUntil.get(id) ?? -1) > this.now;
  }
  elderTurn(elder, context) {
    this.now = context.tick;
    const none = { environmentalDamages: [] };
    const player = context.world.getPlayer();
    if (this.phase !== "ritual" || this.ritualDone || !elder.alive || !player.alive || context.tick < this.nextThrowAt) return none;
    if (this.channels.has(elderId) || this.isStunned(elderId)) return none;
    this.nextThrowAt = context.tick + throwEvery;
    // OBS (REC): 49 Water Surges, 43 rocks.
    const magic = this.random() < 0.5;
    const projectile = magic ? projectiles.elderMagic : projectiles.elderRanged;
    emitInfernoNpcAttack(context, {
      actor: elder, target: player, clipId: magic ? "magic" : "ranged", kind: magic ? "dagonhai_magic" : "dagonhai_ranged", impactDelayTicks: throwLandTicks,
      projectiles: [projectileVisual(elder, player, projectile)],
    });
    this.visual(context, { graphics: [onActor(magic ? spotAnims.elderMagic : spotAnims.elderRanged, elder)] });
    this.later(throwLandTicks, (ctx) => {
      const target = ctx.world.getPlayer();
      if (this.phase === "ritual" && target.alive) this.visual(ctx, { graphics: [onActor(magic ? spotAnims.magicHit : spotAnims.rangedHit, target, 0, 124)] });
    });
    const attack = rollNpcAttack({
      attacker: elder, target: player,
      plan: {
        formulaStyle: magic ? "magic" : "ranged", damageType: magic ? "magic" : "range", attackKind: magic ? "magic_water" : "range_arrow",
        maxHit: magic ? magicMax : rangedMax, impactDelayTicks: throwLandTicks, prayerCheckAt: "impact", sourceDeathPolicy: "persist",
      },
      random: this.random,
    });
    if (!attack) throw new TypeError("Missing formula stats for the Dagon'hai Elder");
    return { environmentalDamages: [], npcAttacks: [attack] };
  }

  // A monk attacks nobody (OBS (REC, 5 recordings), the ritual done too).
  monkTurn() {
    return { environmentalDamages: [] };
  }

  // --- the channels -------------------------------------------------------------------------
  beginChannel(context, casterId) {
    const caster = context.world.getNpc(casterId);
    if (!caster?.alive) return;
    const element = this.pick(elements);
    const channel = { element, startedAt: context.tick, endsAt: context.tick + channelTicks };
    this.channels.set(casterId, channel);
    this.walkTo.delete(casterId);
    const who = casterId === elderId ? "elder" : casterId === staffMonkId ? "staff" : "book";
    this.say(context, casterId, channelLines[element]);
    this.visual(context, { animations: [[casterId, "channel"]], graphics: [onActor(channelSpots[who][element], caster)] });
    this.later(channelTicks, (ctx) => this.channels.get(casterId) === channel && this.channelRunsOut(ctx, casterId, channel, who));
  }
  // A spell of its element that hits the channeller (playerDamageOnNpc): "Argh!" and the stun.
  interrupt(context, caster) {
    this.channels.delete(caster.id);
    this.stunnedUntil.set(caster.id, context.tick + stunTicks);
    this.say(context, caster.id, "Argh!");
    this.visual(context, { animations: [[caster.id, "stunned"]] });
    // OBS (REC, 15 of 15): its graphic again every 2 ticks, 6 times.
    for (let ticks = 0; ticks <= stunGraphicTicks; ticks += 2) {
      this.later(ticks, (ctx) => {
        const actor = ctx.world.getNpc(caster.id);
        if (this.phase === "ritual" && actor?.alive) this.visual(ctx, { graphics: [onActor(spotAnims.stunned, actor, 0, actor.id === elderId ? 150 : 124)] });
      });
    }
    context.tickEvents.emit({ type: "dagonhai_interrupted", tile: centreOf(caster.position, trioSize) });
    if (caster.id === elderId) this.nextThrowAt = context.tick + this.randomInt(afterStunThrow);
    else this.later(kneelAfterStun, (ctx) => this.phase === "ritual" && this.visual(ctx, { animations: [[caster.id, "kneel"]] }));
  }
  // OBS (REC, 1 of 1): "Ever closer to ultimate power!", its graphic (the channel's + 1), the element's surge at the
  // cauldron, and a splat of 25 on it.
  channelRunsOut(context, casterId, channel, who) {
    this.channels.delete(casterId);
    const caster = context.world.getNpc(casterId);
    const cauldron = context.world.getNpc(cauldronId);
    if (this.phase !== "ritual" || !caster?.alive) return;
    this.say(context, casterId, "Ever closer to ultimate power!");
    this.visual(context, {
      animations: [[casterId, "success"]],
      graphics: [onActor(channelSpots[who][channel.element] + 1, caster)],
      projectiles: cauldron ? [projectileVisual(caster, cauldron, { spotAnimId: surgeProjectiles[channel.element], endCycles: 30, startHeight: 188, endHeight: 124, slope: 0 })] : [],
    });
    this.chargeCauldron(context);
    if (casterId === elderId) this.nextThrowAt = context.tick + afterChannelThrow;
    // OBS (REC, 1 of 1): the monk kneels at his station again 2 ticks on.
    else this.later(kneelAfterSuccess, (ctx) => this.phase === "ritual" && !this.channels.has(casterId) && this.visual(ctx, { animations: [[casterId, "kneel"]] }));
  }
  // A miss, a channel run out or a tome unblocked: the cauldron charged a quarter; the fourth completes the ritual.
  chargeCauldron(context) {
    const cauldron = context.world.getNpc(cauldronId);
    this.charge = Math.min(100, this.charge + chargePerMiss);
    if (cauldron) context.tickEvents.emit({ type: "hitsplat_spawned", targetId: cauldronId, amount: chargePerMiss, hitsplatType: "damage" });
    if (this.charge >= 100 && !this.ritualDone) this.completeRitual(context);
  }
  // The ritual done (the constants' note): the three's other forms and lines, the cauldron gone, the Elder's cast, the end.
  completeRitual(context) {
    this.ritualDone = true;
    this.channels.clear();
    this.tome = null;
    this.walkTo.clear();
    const other = { [elderId]: npcTypeIds.weakElder, [staffMonkId]: npcTypeIds.weakStaffMonk, [bookMonkId]: npcTypeIds.weakBookMonk };
    for (const actor of this.trio(context.world)) actor.npcTypeId = other[actor.id];
    const going = () => this.ritualDone && this.phase === "ritual";
    this.say(context, bookMonkId, ritualLines.book);
    this.visual(context, { animations: [[cauldronId, "ritual"]] });
    this.later(ritualOtherLinesTicks, (ctx) => {
      if (!going()) return;
      this.say(ctx, staffMonkId, ritualLines.staff);
      this.say(ctx, elderId, ritualLines.elder);
      const cauldron = ctx.world.getNpc(cauldronId);
      this.visual(ctx, { animations: [[cauldronId, "ritualEnd"]], graphics: cauldron ? [onActor(spotAnims.cauldronRitual, cauldron)] : [] });
    });
    this.later(ritualCauldronGoneTicks, (ctx) => going() && ctx.world.getNpc(cauldronId) && ctx.despawnNpc(cauldronId));
    this.later(ritualLastLineTicks, (ctx) => going() && this.say(ctx, elderId, "No survivors!"));
    this.later(ritualCastTicks, (ctx) => {
      const elder = ctx.world.getNpc(elderId);
      const player = ctx.world.getPlayer();
      if (!going() || !elder?.alive) return;
      const flight = (slope) => projectileVisual(elder, player, { ...projectiles.ritualCast, slope });
      this.visual(ctx, {
        animations: [[elderId, "ritualCast"]],
        graphics: spotAnims.ritualCast.map((id) => onActor(id, elder)),
        projectiles: projectiles.ritualCastSlopes.map(flight),
      });
    });
    this.later(ritualEndTicks, () => going() && this.hurt("The ritual", ritualEndDamage));
  }

  // --- the tomes -----------------------------------------------------------------------------
  beginTome(context, casterId, god) {
    const caster = context.world.getNpc(casterId);
    if (!caster?.alive) return;
    const who = casterId === staffMonkId ? "staff" : "book";
    this.tome = { caster: casterId, god, startedAt: context.tick, tiles: [], fliesAt: context.tick + tomeFliesTicks, blocked: null };
    const tome = this.tome;
    this.say(context, casterId, "What have we here?");
    context.tickEvents.emit({ type: "dagonhai_tome" }); // its sound (audio.js)
    this.visual(context, { animations: [[casterId, "tome"]] });
    this.later(tomeLineTicks, (ctx) => {
      const monk = ctx.world.getNpc(casterId);
      const cauldron = ctx.world.getNpc(cauldronId);
      if (this.tome !== tome || !monk?.alive || !cauldron) return;
      tome.tiles = tomeLineTiles(monk.position, cauldron.position);
      this.say(ctx, casterId, tomeLines[god]);
      const graphic = lineGraphic(monk.position, cauldron.position);
      this.visual(ctx, { animations: [[casterId, "tome-" + god]], graphics: [onActor(spotAnims.tome[who][god], monk), ...tome.tiles.map((tile) => onTile(graphic, tile))] });
    });
    this.later(tomeFliesTicks, (ctx) => this.tome === tome && this.tomeFlies(ctx, tome));
    // OBS (REC, 15 of 15): he walks to another of his stations 10 ticks after his tome.
    this.later(monkMoveTicks, (ctx) => {
      if (this.phase !== "ritual") return;
      const others = stations[who].filter((tile) => !sameTile(tile, this.monkStation[casterId]));
      const next = this.pick(others);
      this.monkStation[casterId] = next;
      this.walkTo.set(casterId, next);
    });
  }
  tomeFlies(context, tome) {
    const monk = context.world.getNpc(tome.caster);
    const player = context.world.getPlayer();
    const cauldron = context.world.getNpc(cauldronId);
    if (this.phase !== "ritual" || !monk?.alive) return;
    const blocked = player.alive && tome.tiles.some((tile) => sameTile(tile, player.position));
    tome.blocked = blocked;
    const flight = { spotAnimId: projectiles.tome[tome.god], endCycles: 30, startHeight: 160, endHeight: 140, slope: 16 };
    if (blocked) {
      this.say(context, tome.caster, "Curse you!");
      this.visual(context, { projectiles: [projectileVisual(monk, player, flight)], graphics: [onActor(spotAnims.blocked[tome.god], player, 0, 0)] });
      context.tickEvents.emit({ type: "dagonhai_blocked", god: tome.god });
      this.later(tomeLandsTicks, (ctx) => this.tomeLands(ctx, tome, true));
    } else {
      if (cauldron) this.visual(context, { projectiles: [projectileVisual(monk, cauldron, flight)] });
      // OBS (REC, 1 of 1, Bandos's): the cauldron charged as the power flies to it. WIKI: any tome unblocked.
      this.chargeCauldron(context);
      this.later(unblockedLandsTicks, (ctx) => this.tomeLands(ctx, tome, false));
    }
    this.later(tomeLandsTicks + unblockedLandsTicks, () => this.tome === tome && (this.tome = null));
  }
  tomeLands(context, tome, blocked) {
    if (this.phase !== "ritual") return;
    const player = context.world.getPlayer();
    context.tickEvents.emit({ type: "dagonhai_tome_lands", god: tome.god, blocked }); // its sounds (audio.js)
    if (tome.god === "zamorak") {
      // WIKI: unblocked, "it hits the whole team". inferred: the blocker's hit and burn and the fireballs alike.
      this.hurt("Zamorak's tome", zamorakHit);
      this.message(context, "You have been set alight!", "#ff7000");
      // OBS (REC, 2 of 2): its graphic on him as it lands and again 2 ticks on; the burn's splats, a burn's (type 74).
      for (const ticks of [0, 2]) this.later(ticks, (ctx) => {
        const burning = ctx.world.getPlayer();
        if (this.phase === "ritual" && burning.alive) this.visual(ctx, { graphics: [onActor(spotAnims.burning, burning)] });
      });
      for (const ticks of burnTicks) this.later(ticks, () => this.phase === "ritual" && this.hurt("Burn", burnDamage, { hitsplatType: "burn", noBlockAnimation: true }));
      this.dropFireballs(context, player.position);
    } else if (tome.god === "bandos") {
      if (blocked) this.hurt("Bandos's tome", bandosHit);
      else this.hurt("Bandos's shockwave", shockwaveHit);
      // OBS (REC, 16 of 16): 4156 on each player it hits, as it does.
      this.visual(context, { graphics: [onActor(spotAnims.shockwave[0], player)] });
      this.shockwave(context, blocked ? player.position : centreOf(context.world.getNpc(cauldronId)?.position ?? cauldronStart, cauldronSize).map(Math.floor), blocked ? blockedShockwaveFrom : 0);
    } else if (blocked) {
      this.healPlayer(context, this.randomInt(saradominHeal));
      this.visual(context, { graphics: [onActor(spotAnims.saradominHeal, player)] });
      this.saradominShadows(context, player);
    } else {
      this.shield = Math.min(shieldHitpoints, this.shield + saradominTrioHeal);
      for (const actor of this.trio(context.world)) healNpc(actor, Math.min(saradominTrioHeal, actor.vitals.maxHp - actor.vitals.hp), context.tickEvents);
      this.syncTrio(context.world);
    }
  }
  // Up to `amount` of the player's missing hitpoints, as heal splats of at most `splat` each.
  healPlayer(context, amount, splat = amount) {
    const player = context.world.getPlayer();
    let healed = Math.min(Math.max(0, player.vitals.maxHp - player.vitals.hp), amount);
    if (!player.alive || healed <= 0) return 0;
    player.vitals = { ...player.vitals, hp: player.vitals.hp + healed };
    if (player.stats?.hitpoints) player.stats.hitpoints.current = player.vitals.hp; // the two kept as one (SimulationEngine)
    const total = healed;
    while (healed > 0) {
      const part = Math.min(splat, healed);
      context.tickEvents.emit({ type: "hitsplat_spawned", targetId: player.id, amount: part, hitsplatType: "heal" });
      healed -= part;
    }
    return total;
  }
  // Saradomin's shadows, as his tome's power lands on its blocker. OBS (REC, 3 of 3 blocks): 29 to 32 blue shadows
  // (4063) on the tiles within 7 of the cauldron's middle, every player's among them, struck by lightning (4068) 120
  // cycles on and a cycle more each tile from the cauldron's middle; 5 or 6 yellow (4065) on others, sparkling (4069)
  // 150 cycles on and as much more. 5 ticks on each player on a blue shadow is healed (OBS: 24 and the rest to his
  // full, splats of up to 24; the most seen 48), with a sound (166). The wiki's "blue shadows deal damage when struck
  // by lightning" and the yellow shadows' heal: not seen (no player stood on a yellow one).
  saradominShadows(context, player) {
    const cauldron = context.world.getNpc(cauldronId);
    const [cx, cy] = centreOf(cauldron?.position ?? cauldronStart, cauldronSize).map(Math.floor);
    const near = [];
    for (let x = cx - shadowReach; x <= cx + shadowReach; x++) for (let y = cy - shadowReach; y <= cy + shadowReach; y++) if (this.isFloor([x, y])) near.push([x, y]);
    const shuffled = near.map((tile) => [this.visualRandom(), tile]).sort((a, b) => a[0] - b[0]).map(([, tile]) => tile);
    const blue = [[...player.position], ...shuffled.filter((tile) => !sameTile(tile, player.position)).slice(0, blueShadows - 1)];
    const yellow = shuffled.filter((tile) => !blue.some((other) => sameTile(other, tile))).slice(0, yellowShadows);
    const out = ([x, y]) => Math.max(Math.abs(x - cx), Math.abs(y - cy));
    this.visual(context, {
      graphics: [
        ...blue.flatMap((tile) => [onTile(spotAnims.saradominLight, tile), onTile(spotAnims.saradominLightning, tile, 120 + out(tile))]),
        ...yellow.flatMap((tile) => [onTile(spotAnims.saradominYellow, tile), onTile(spotAnims.saradominHeal, tile, 150 + out(tile))]),
      ],
    });
    this.later(shadowHealTicks, (ctx) => {
      const standing = ctx.world.getPlayer();
      if (this.phase !== "ritual" || !standing.alive || !blue.some((tile) => sameTile(tile, standing.position))) return;
      if (this.healPlayer(ctx, shadowHeal, shadowHealSplat) > 0) ctx.tickEvents.emit({ type: "dagonhai_shadow_heal" }); // its sound (audio.js)
    });
  }
  isFloor(tile) {
    const walkable = this.arena?.walkableTiles;
    if (walkable) return walkable.has(key(tile));
    return tile[0] >= 23 && tile[0] <= 42 && tile[1] >= 22 && tile[1] <= 40; // OBS (REC): the room
  }
  // The arena from the map, kept to place the shadows on its floor; unchanged.
  refineArenaConfig(arena) {
    this.arena = arena;
    return arena;
  }
  // OBS (REC, 5 blocks): two on the player's tile and one beside it (4145, 3 ticks), one 2 off (4146, 4), one 3 off
  // (4147, 5).
  dropFireballs(context, centre) {
    const near = (reach) => {
      const ring = [];
      for (let dx = -reach; dx <= reach; dx++) for (let dy = -reach; dy <= reach; dy++) if (Math.max(Math.abs(dx), Math.abs(dy)) === reach) ring.push([centre[0] + dx, centre[1] + dy]);
      return ring[Math.floor(this.visualRandom() * ring.length)];
    };
    const falls = [[centre, 0], [near(1), 0], [near(2), 1], [near(3), 2]];
    const graphics = [];
    for (const [tile, slot] of falls) {
      graphics.push(onTile(spotAnims.fireballs[slot], tile));
      this.fireballs.push({ tile: [...tile], burstsAt: context.tick + 3 + slot });
    }
    this.visual(context, { graphics });
  }
  burstFireballs(context) {
    const due = this.fireballs.filter((fireball) => fireball.burstsAt === context.tick);
    if (due.length === 0) return;
    this.fireballs = this.fireballs.filter((fireball) => fireball.burstsAt > context.tick);
    this.visual(context, { graphics: due.map(({ tile }) => onTile(spotAnims.burning, tile)) });
    context.tickEvents.emit({ type: "dagonhai_fireballs", tiles: due.map(({ tile }) => [...tile]) });
    const player = context.world.getPlayer();
    if (due.some(({ tile }) => sameTile(tile, player.position))) this.hurt("Fireball", fireballDamage);
  }
  // OBS (REC, 3 shockwaves): rings out from its middle, a ring (Chebyshev) every 30 cycles, 8 out (WIKI: "8 tiles");
  // on each tile one of the four graphics by its walking distance from the middle (4156 at 0, 4157 at 1, ... round).
  // OBS (REC, 2 of 2 blocked): from the blocker, its rings from the third out (90 cycles), none nearer.
  shockwave(context, [x, y], fromRing = 0) {
    const graphics = [];
    for (let dx = -8; dx <= 8; dx++) for (let dy = -8; dy <= 8; dy++) {
      const ring = Math.max(Math.abs(dx), Math.abs(dy));
      if (ring < fromRing) continue;
      graphics.push(onTile(spotAnims.shockwave[(Math.abs(dx) + Math.abs(dy)) % 4], [x + dx, y + dy], ring * 30));
    }
    this.visual(context, { graphics });
  }

  // --- the shield --------------------------------------------------------------------------
  // Every member's hitpoints are the shield's.
  syncTrio(world) {
    for (const actor of this.trio(world)) if (actor.alive && this.phase === "ritual") actor.vitals = { ...actor.vitals, hp: Math.max(1, this.shield) };
  }
  breakShield(context) {
    this.shieldBroken = false;
    this.breaks++;
    this.stability = Math.max(0, this.stability - stabilityPerBreak);
    const cauldron = context.world.getNpc(cauldronId);
    if (cauldron) context.tickEvents.emit({ type: "hitsplat_spawned", targetId: cauldronId, amount: stabilityPerBreak, hitsplatType: "damage" });
    if (this.breaks >= shields) {
      this.endRitual(context);
      return;
    }
    const speaker = this.pick(this.trio(context.world).filter((actor) => actor.alive)).id;
    this.say(context, speaker, "The power of Zamorak protects us!");
    context.tickEvents.emit({ type: "dagonhai_shield" }); // its sound (audio.js)
    this.shield = shieldHitpoints;
    const graphics = [];
    for (const actor of this.trio(context.world)) {
      graphics.push(onActor(spotAnims.shield, actor, 0, 120));
      context.tickEvents.emit({ type: "hitsplat_spawned", targetId: actor.id, amount: shieldHitpoints, hitsplatType: "heal" });
    }
    this.visual(context, { graphics });
    this.syncTrio(context.world);
    this.openRifts(context);
  }
  // OBS (REC, 15 interludes): clockwise from the north-east or the south-east (the wiki's "NE or SE"): two rifts, three
  // the fourth time.
  openRifts(context) {
    this.riftStart ??= this.random() < 0.5 ? 0 : 1;
    const corner = riftCorners[riftOrder[(this.riftStart + this.breaks - 1) % riftOrder.length]];
    const count = this.breaks === shields - 1 ? 3 : 2;
    for (const tile of corner.slice(0, count)) {
      const id = `dagonhai-rift-${++this.riftCount}`;
      context.spawnNpc(riftDefinition.createActor(
        {
          id, kind: "npc", role: "minion", npcTypeId: npcTypeIds.rift, archetypeId: "dagonhai-rift", size: 1, alive: true, untargetable: true,
          position: [...tile], previousPosition: [...tile], facing: 0, history: new Map(), spawnTick: context.tick,
          vitals: { hp: riftHitpoints, maxHp: riftHitpoints }, formulaStats: null,
          combat: { attackSpeed: 4, attackRange: 1, attackStyle: "melee", nextActionTick: Infinity, targetId: null, lastAttackTick: null, animations: { ...animations } },
        },
        {},
      ));
      const rift = { id, tile: [...tile], openedAt: context.tick, imps: 0 };
      this.rifts.push(rift);
      for (const ticks of impTicks) this.later(ticks, (ctx) => this.rifts.includes(rift) && this.spawnImp(ctx, rift));
      this.later(riftGoneTicks, (ctx) => this.rifts.includes(rift) && this.closeRift(ctx, rift, false));
    }
  }
  // WIKI: "Standing next to a rift drains its durability".
  drainRifts(context) {
    const player = context.world.getPlayer();
    if (!player.alive) return;
    for (const rift of [...this.rifts]) {
      const actor = context.world.getNpc(rift.id);
      if (!actor || chebyshev(rift.tile, player.position) !== 1) continue;
      const hp = Math.max(0, actor.vitals.hp - riftDrain);
      actor.vitals = { ...actor.vitals, hp: Math.max(1, hp) };
      if (hp === 0) this.closeRift(context, rift, true);
    }
  }
  closeRift(context, rift, closed) {
    this.rifts = this.rifts.filter((other) => other !== rift);
    const actor = context.world.getNpc(rift.id);
    if (!actor) return;
    if (!closed) {
      context.despawnNpc(rift.id); // OBS (REC, 3 of 3): one left open goes at once
      return;
    }
    context.tickEvents.emit({ type: "dagonhai_rift_closed", tile: [...rift.tile] });
    // OBS (REC, 2 of 2 read): closed, it stays 2 ticks before it goes.
    this.later(riftClosedGoneTicks, (ctx) => ctx.world.getNpc(rift.id) && ctx.despawnNpc(rift.id));
  }
  spawnImp(context, rift) {
    rift.imps++;
    const id = `dagonhai-imp-${++this.impCount}`;
    context.spawnNpc(impDefinition.createActor(
      {
        id, kind: "npc", role: "minion", npcTypeId: npcTypeIds.imp, archetypeId: "dagonhai-imp", size: 1, alive: true,
        position: [...rift.tile], previousPosition: [...rift.tile], facing: 0, history: new Map(), spawnTick: context.tick,
        vitals: { hp: impHitpoints, maxHp: impHitpoints }, formulaStats: impStats(),
        // OBS (REC, 4 of 4): it attacks on the tick it comes out, beside a player.
        combat: { attackSpeed: impAttackSpeed, attackRange: 1, attackStyle: "melee", nextActionTick: context.tick, targetId: "player", lastAttackTick: null, animations: { ...animations } },
      },
      {},
    ));
    if (this.visualRandom() < 0.5) this.say(context, id, impLines[Math.floor(this.visualRandom() * impLines.length)]);
    context.tickEvents.emit({ type: "dagonhai_imp", tile: [...rift.tile] }); // its sound (audio.js)
  }
  impTurn(imp, context) {
    const none = { environmentalDamages: [] };
    const player = context.world.getPlayer();
    if (!imp.alive || !player.alive || this.phase !== "ritual" || context.tick < imp.combat.nextActionTick) return none;
    if (edgeDistance(imp.position, 1, player.position) !== 1) return none;
    imp.combat.nextActionTick = context.tick + impAttackSpeed;
    emitInfernoNpcAttack(context, { actor: imp, target: player, clipId: "attack", kind: "dagonhai_imp", impactDelayTicks: 0 });
    const attack = rollNpcAttack({
      attacker: imp, target: player,
      plan: { formulaStyle: "melee_slash", damageType: "melee", attackKind: "melee_slash", maxHit: impMax, impactDelayTicks: 0, sourceDeathPolicy: "cancel-before-impact" },
      random: this.random,
    });
    if (!attack) throw new TypeError("Missing formula stats for an imp");
    return { environmentalDamages: [], npcAttacks: [{ ...attack, prayerReduction: { type: "reduce", value: impPrayerLeaves } }] };
  }

  // --- the end -------------------------------------------------------------------------------
  // OBS (REC, 3 of 3): "You incompetent fools!", the cauldron bursts, each of the three turns into its form of 7
  // hitpoints; the monks' "AAARRGGH!" a tick on; the rifts and imps go (WIKI).
  endRitual(context) {
    this.phase = "broken";
    this.channels.clear();
    this.tome = null;
    this.fireballs = [];
    this.walkTo.clear();
    this.say(context, elderId, "You incompetent fools!");
    // OBS (REC, 3 of 3): its burst, with 4143 twice and 4161 25 cycles on.
    const cauldron = context.world.getNpc(cauldronId);
    this.visual(context, { animations: [[cauldronId, "burst"]], graphics: cauldron ? [onActor(spotAnims.cauldronBurst[0], cauldron), onActor(spotAnims.cauldronBurst[0], cauldron), onActor(spotAnims.cauldronBurst[1], cauldron, 25)] : [] });
    for (const rift of [...this.rifts]) this.closeRift(context, rift, false);
    for (const npc of context.world.getNpcs()) if (isImp(npc) && npc.alive) context.despawnNpc(npc.id);
    const weak = { [elderId]: npcTypeIds.weakElder, [staffMonkId]: npcTypeIds.weakStaffMonk, [bookMonkId]: npcTypeIds.weakBookMonk };
    const weaken = (actor) => {
      actor.npcTypeId = weak[actor.id];
      actor.vitals = { hp: weakHitpoints, maxHp: weakHitpoints };
      actor.chargeBar = undefined;
    };
    for (const actor of this.trio(context.world)) {
      actor.chargeBar = undefined;
      actor.vitals = { hp: weakHitpoints, maxHp: weakHitpoints }; // the hitpoints at once (no hit on the shield's 1 between)
      if (actor.id === elderId) weaken(actor);
    }
    // OBS (REC, 5 of 6): the monks a tick after the Elder, each with his line.
    this.later(endLineTicks, (ctx) => {
      for (const id of [staffMonkId, bookMonkId]) {
        const monk = ctx.world.getNpc(id);
        if (!monk?.alive) continue;
        weaken(monk);
        this.say(ctx, id, "AAARRGGH!");
      }
    });
    this.later(cauldronGoneTicks, (ctx) => ctx.world.getNpc(cauldronId) && ctx.despawnNpc(cauldronId));
  }

  // --- debug actions --------------------------------------------------------------------------
  executeCommand(command, context) {
    if (command?.encounter !== dagonhaiKind || command.type !== breakShieldCommand.type || this.phase !== "ritual") return null;
    this.shield = 0;
    this.shieldBroken = true;
    this.syncTrio(context.world);
    return { gameEvents: [] };
  }

  // The boss hitpoints control sets the Elder's: in the ritual, the shield of the three.
  syncBossHp(hp, { world }) {
    if (this.phase !== "ritual" || hp <= 0) return;
    this.shield = Math.min(shieldHitpoints, hp);
    this.syncTrio(world);
  }

  // --- the player's hits ------------------------------------------------------------------------
  counterSpell(target, attack) {
    const channel = this.channels.get(target?.id);
    return Boolean(channel) && attack?.style === "magic" && elementOf(attack.spellId ?? attack.spellName) === channel.element;
  }
  getEngineRules() {
    const plannedCounter = (context, attack) => {
      const channel = this.channels.get(attack?.target?.id);
      return Boolean(channel) && elementOf(playerSpell(context?.player)?.name) === channel.element;
    };
    return {
      playerDamageOnNpc: (damage, { target, attack }) => {
        if (isImp(target)) return damage;
        if (!isTrio(target) || !target.alive) return damage;
        if (this.phase !== "ritual") return damage;
        const context = this.context;
        // WIKI: a spell of the channel's element that hits interrupts it.
        if (attack?.accuracySucceeded && this.counterSpell(target, attack)) this.interrupt(context, target);
        // WIKI: the two add up.
        let dealt = damage;
        if (this.isStunned(target.id)) dealt += Math.floor(damage * stunBonus); // WIKI: 15% more for 12 ticks
        if (this.now <= this.impBonusUntil) {
          dealt += Math.floor(damage * impBonus); // WIKI: the next attack, a third more
          this.impBonusUntil = -1;
        }
        if (this.shieldBroken) return 0;
        this.shield = Math.max(0, this.shield - dealt);
        for (const actor of this.trio(context.world)) if (actor !== target && actor.alive) actor.vitals = { ...actor.vitals, hp: Math.max(1, this.shield) };
        if (this.shield === 0) this.shieldBroken = true;
        return Math.min(dealt, target.vitals.hp - 1);
      },
      // WIKI: "at least +75 Magic Attack bonus" makes a counter-spell sure to hit a channelling Dagon'hai.
      playerAlwaysAccurate: (context, attack) => plannedCounter(context, attack) && (context?.player?.equipmentStats?.attackMagic ?? 0) >= counterSureBonus,
      // WIKI: every hit on an imp is a max hit; a counter-spell that hits deals the player's max hit.
      playerMinimumHit: (maximum, context, attack) => (isImp(attack?.target) || plannedCounter(context, attack) ? maximum : 0),
    };
  }
  onNpcDefeated(defeat, context, completionOwnership) {
    const npc = context.world.getNpc(defeat.npcId);
    if (isImp(npc) || defeat.npcId.startsWith("dagonhai-imp-")) {
      context.tickEvents?.emit({ type: "dagonhai_imp_death", powered: this.phase === "ritual" }); // its sounds (audio.js)
      // WIKI: its death powers the player's next attack on the three.
      if (this.phase === "ritual") {
        this.impBonusUntil = context.tick + impBonusTicks;
        this.message(context, "Demonic energy surges into you, filling you with power!", "#a000ff");
        // OBS (REC, 3 of 3): its graphic on the player as it does.
        const player = context.world.getPlayer();
        if (player?.alive) emitInfernoVisual(context.tickEvents, { animations: [], projectiles: [], graphics: [onActor(spotAnims.demonicEnergy, player)] });
      }
      return;
    }
    if (!trioIds.includes(defeat.npcId)) return;
    this.weakDead.add(defeat.npcId);
    if (defeat.npcId === elderId && this.phase === "broken") this.say(context, elderId, "You cannot stop the will of Zamorak!"); // OBS (REC, 1 of 3)
    if (this.weakDead.size < trioIds.length) return;
    this.phase = "dead";
    this.tasks = [];
    this.pending = [];
    if (completionOwnership !== "encounter-owned") return;
    this.outcome = { phase: "resolving", decisiveTick: defeat.tick, completionTick: defeat.tick + deathTicks, primaryActorId: elderId, completionActorIds: [...trioIds] };
  }
  getOutcome() {
    return this.outcome;
  }
  getAutoMarkers() {
    return this.breaks > 0 ? [{ id: `shield-${this.breaks}`, label: `shield ${this.breaks + 1}` }] : [];
  }
  // A script reads what is coming (tools/determinism/scenarios/dagonhai.mjs).
  getSnapshot() {
    return {
      kind: this.kind,
      state: {
        phase: this.phase,
        shield: this.shield,
        breaks: this.breaks,
        stability: this.stability,
        charge: this.charge,
        ritualDone: this.ritualDone,
        nextThrowAt: this.nextThrowAt,
        channels: [...this.channels].map(([caster, { element, startedAt, endsAt }]) => ({ caster, element, startedAt, endsAt })),
        stunned: [...this.stunnedUntil].filter(([, until]) => until > this.now).map(([caster, until]) => ({ caster, until })),
        tome: this.tome && { caster: this.tome.caster, god: this.tome.god, tiles: this.tome.tiles.map((tile) => [...tile]), fliesAt: this.tome.fliesAt, blocked: this.tome.blocked },
        fireballs: this.fireballs.map(({ tile, burstsAt }) => ({ tile: [...tile], burstsAt })),
        rifts: this.rifts.map(({ id, tile, openedAt }) => ({ id, tile: [...tile], openedAt })),
        impBonus: this.now <= this.impBonusUntil,
        playerAnimation: this.playerAnimation && { ...this.playerAnimation },
        // The pose each of the three holds (presentation.js): stunned; null, his stand.
        poses: Object.fromEntries(trioIds.map((id) => [id, this.isStunned(id) ? "stunned" : null])),
      },
      visuals: {},
    };
  }
  getNpcDamageSourceLabel(npcId) {
    if (npcId === elderId) return "Dagon'hai Elder";
    if (npcId === staffMonkId || npcId === bookMonkId) return "Dagon'hai Monk";
    if (npcId.startsWith("dagonhai-imp-")) return "Imp";
    return "The Dagon'hai";
  }
  getNpcDefinitions() {
    return this.definitions;
  }
  processNpcTick(npc, context) {
    return this.definitions.tick(npc, { ...context, random: this.random });
  }
}

export const dagonhaiDefinition = {
  kind: dagonhaiKind,
  factory: () => new DagonhaiEncounter(),
  descriptor: {
    kind: dagonhaiKind,
    displayName: "The Dagon'hai",
    description: "The Fractured Archive's Zamorakian ritual: the Elder and two Monks. Counter their channels with the right element, block the god tomes, close the rifts, and break their shield five times.",
    mapSquare: dagonhaiMapSquare,
    playerStart,
    loadsMapLocs: true,
    collision: { mode: "auto", seed: playerStart },
    victory: { title: "VICTORY", narrative: "THE DAGON'HAI DEFEATED", accent: "gold" },
    isWorkInProgress: true,
    loadouts: dagonhaiLoadouts,
    seo: {
      title: "Dagon'hai Simulator",
      description: "Practice the Dagon'hai of The Fractured Archive in your browser: the Elder's throws, the elemental channels to counter, the god tomes to block, the demonic rifts and imps.",
      h1: "Dagon'hai Boss Simulator",
      intro: "The Dagon'hai, an Elder and two Monks of Zamorak, are a boss of The Fractured Archive raid. Pray against the Elder's throws, cast the element each of them channels to interrupt it, step into the line of each god tome, close the rifts that open as their shield breaks, and break it five times.",
      keywords: ["Dagon'hai", "Dagon'hai Elder", "Dagon'hai Monk", "The Fractured Archive", "OSRS raid", "Dagon'hai simulator"],
      noindex: true,
    },
  },
  controls: {
    defaultMechanicsConfig: {},
    mechanicsToggles: [],
    debugActions: [{ command: breakShieldCommand, label: "Break the shield now" }],
  },
};
export { dagonhaiDefinition as definition };
export const order = 89;
