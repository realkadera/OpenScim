// Xarth (https://oldschool.runescape.wiki/w/Xarth), a fourth-room boss of The
// Fractured Archive raid ("TFA"), in his chamber. Solo: the wiki's team scale 1
// (the raid's minimum is 2, and its table gives both the same), 2,450 hitpoints.
//
// He stands in the middle of the room and never moves. On a beat the recordings
// show to the tick, the same in all four:
// - the first phase: a magic bolt every 4 ticks at the player (Protect from Magic
//   lets a little through, and each bolt that lands adds a stack of burn: as
//   many as the stacks every 4 ticks, up to 5); beside him, a melee swipe
//   instead. After five attacks, fire bombs on his tile and one beside it (16 and
//   17 to those still on one as they land), and 6 ticks after them a blast that
//   fills a quarter of the room, the side of him the player is on (up to 45 and 3
//   stacks of burn), but for the shadows of the three pillars of rubble. Each
//   blast breaks a pillar, and its ground opens.
// - after the third blast, the second phase: fire spreads over the floor (a
//   stack of burn for each tick on it), and his attack is a ranged one (Protect
//   from Missiles blocks it), at a player beside him too, and as often a swipe
//   there instead (up to 34 and a bleed). Every fifth turn he spits flame at the
//   room's edge and a corpse rises there, to walk to the side of him it came from
//   and heal him twice its remaining hitpoints; two corpses reaching him within a
//   minute and the blast comes again, the whole room, no pillar left. Water spells
//   douse a corpse and bind it for 8 ticks; ice spells freeze it.
//
// Sources: WIKI Xarth, Corpse_(Xarth) and The_Fractured_Archive/Strategies (read 2026-11-29).
// OBS (REC): four recordings of the game with a kill of Xarth, raids of The Fractured Archive on
// 2026-11-27: outside.wiki/sendtherapy/fight/ajJJnsqeCxpOj-7OS8o8zQ (four players, read tick by
// tick from "Challenge started: Xarth.", its tick 916, to his death 216 ticks later: his script,
// the ids, tiles, projectiles, blasts and corpses) and outside.wiki/vaerric/fight/
// 4s6ZkBsFJJ86HEwjhtL6lw (four), bp4f8KmYqjsRgGBgkwxa3Q (three) and JifG6Bs1xiWcVmrCQTT9JA (three)
// (their timings, bombs, burns, corpses and the one heal, counted across all four). Five more of
// Vaerric's on 2026-12-01, of two and three players: V-MGWgKUgkx1wl4eBFz4MQ, WUMKrx8FIkr9F32bTFm04A
// and 0_pia19dWs-B_H2VtTAigQ (two; the last ends at the charge two heals bring on, the recorder
// gone), SwUF-qROjEIRdFDG-Hvsjg and _0zWUZEWxAsWhzxqBU9Obg (three): the heals and that charge, and
// the counts again. Where they and the wiki differ they win and the line says so; what they do not
// show is the wiki's, or marked inferred. He is not in the monster table: his stats are the wiki's
// infobox (and the cache's levels, the same).
//
// Thirteen more kills read on 2026-12-18 (22 in all, of two to five players): SendTherapy's -xkmXF03kQ9UM3KBAkYIuA,
// ey1HNF7I3WhAjKETMEtlFA and m9lNSrj2gfJYIzkFZsDwtQ, eight of UIM Evelyn's, two of sburb's (UV0R_qgP1joM_F9P72cpAw) and one
// more of Vaerric's: his script the same in every one; his swipes, the bleed, the bombs' damage, and three blasts that
// caught players (two of them the blast heals bring on).
//
// Not seen in the recordings, and modelled from the wiki alone: his swipe against Protect from Melee (nobody prayed it).
// Left out: the wiki's "fire shield" of the first phase (its text is a garble of "immune to melee,
// except when a player is adjacent"; no player meleed him in it), the doused corpses' maximum hits
// from crush and light ranged (the encounter does not see a hit's roll), the bombs' bind (WIKI
// "binding fire bomb"; OBS (REC): the two players they hit walked on), the fire spells that raise
// more corpses, and the blast's second graphic (4030, on 7 tiles at shadows' edges: no rule found).
//
// His 85% water weakness (#199) and his 80% demonbane vulnerability are the engine's, on his formulaStats.
import { createSeededRandom } from "../../engine/random.js";
import { isNpcBoundAtTick } from "../../engine/npcState.js";
import { CollisionFlag } from "../../engine/collision.js";
import { setArenaConfig, getArenaDefaultWalkable } from "../../engine/arena.js";
import { combatSpells } from "../../data/combatSpells.js";
import { defineNpc, NpcDefinitionRegistry } from "../shared/npcDefinitions.js";
import { rollNpcAttack } from "../shared/npcAttack.js";
import { buildActorVisualTarget, faceActorToward } from "../shared/npcHelpers.js";
import { emitInfernoNpcAttack, emitInfernoVisual } from "../inferno/events.js";
import {
  npcTypeIds, spotAnims, projectiles, mapSquare, bossSize, pillarSize, bossStart, playerStart, pillars, floorLow, floorHigh,
  sameTile, within, edgeDistance, chebyshev, centreOf, onFloor, quadrantOf, inQuadrant, inShadow,
} from "./ids.js";
import { xarthLoadouts } from "./loadouts.js";

export const xarthKind = "xarth";
export const xarthMapSquare = mapSquare;
export const bossActorId = "xarth";
// A setup option for practice: the fight starts at his second phase (the three blasts done, the pillars broken).
export const startAtSecondPhaseKey = "xarthStartAtSecondPhase";
// Debug action for practice: his blast now (his charge and the blast), as two heals bring it on.
export const blastNowCommand = { encounter: xarthKind, type: "xarth-blast-now" };

const hitpoints = 2450; // WIKI: team sizes 1 and 2 (the raid's minimum scale is 2); CACHE: 2450
const startTick = 1; // inferred: the fight starts as its countdown ends
const firstAttackTicks = 6; // OBS (REC, 4 of 4): his first attack 6 ticks after "Challenge started"
const attackSpeed = 4; // WIKI, OBS (REC, 4 kills, every attack)
const attacksBeforeBombs = 5; // WIKI: "after five attacks"; OBS (REC, 12 of 12)
const bombsToCharge = 3; // OBS (REC, 12 of 12)
const chargeToBlast = 3; // OBS (REC, 12 of 12)
const blastToAttack = 5; // OBS (REC, 44 of 44): his next attack 5 ticks after the first and the second blast
// OBS (REC, 22 of 22): his first attack of the second phase 7 ticks after the third blast; and (2 of 2) his next 7 after a blast heals bring on.
const blastToSecondPhase = 7;
const blastsBeforeSecondPhase = 3; // WIKI: "after the third explosion"; OBS (REC)
const attacksBeforeFirstSpit = 2; // WIKI: "after two attacks he spits flame"; OBS (REC)
const attacksBetweenSpits = 4; // WIKI: "he will perform four attacks before summoning another set"; OBS (REC, every spit of 4 kills)
const spitToAttack = 5; // OBS (REC, 4 kills, every spit): his next attack 5 ticks after a spit
const magicMax = 36; // WIKI: his magic max hit
const magicImpactTicks = 3; // OBS (REC, 4 kills)
// OBS (REC, 4 kills, 59 hits on players praying Protect from Magic): 0 to 10, mean 2.9; inferred: the prayer leaves 10/36
// of the roll. No bolt was seen on a player not praying.
const magicPrayerLeaves = 10 / magicMax;
const rangedMax = 34; // WIKI
const rangedImpactTicks = 4; // OBS (REC, 4 kills)
const meleeMax = 34; // WIKI
// Beside him, at a corner too, a swipe one turn in two. OBS (REC, 22 kills, the target beside him as the tick before his turn
// ended): in the second phase 22 swipes and 19 shots (straight beside him 18 and 16, at a corner 4 and 3); in the first, one
// swipe and one bolt. The wiki has the first phase's as his melee "instead".
const meleeChance = 1 / 2;
const meleePrayerLeaves = 0.5; // WIKI: "halved with Protect from Melee"
// The bleed (WIKI: "can bleed, from 2 damage"). OBS (REC, 22 kills): 7 of the second phase's 21 swipes that hurt set one,
// with "You have started bleeding!" on the swipe's tick: 2 a time, 6, 11 and 16 ticks after it (7 of 7), 2 ticks after it
// (5 of 7), and one to three more between, at no tick twice. The list is the first one read; the first phase's one swipe set none.
const bleedChance = 1 / 3;
const bleedTicks = [2, 6, 11, 13, 16];
const bleedDamage = 2;
// The burn (OBS (REC, 4 kills): 165 burn hitsplats of 13 players). Stacks come in groups by what set them (his bolts, the
// fire, the blast); a burn hits the tick after a stack is added and every 4 ticks from then, for as many as the stacks,
// at most 5 (WIKI: at most 5 stacks). A group goes out 6 burns after its last stack (bolts: 9 of 9 players; fire: 3 of
// 3), the others burning on. A bolt that lands adds 1 stack in the two raids of three (9 bolts in a row: 1, 2, 3, 4, 5)
// and 2 in the two of four (2, 4, 5): solo, inferred, 1. One that misses adds none.
const burnEvery = 4;
const burnPulses = 6;
const boltBurnStacks = 1;
const burnMax = 5;
const alightText = "You have been set alight!";
// The bombs. OBS (REC, 12 casts in 4 kills, 51 tiles): every tile within a tile of a player (51 of 51), nearly every
// player's own tile one of them, 3 to 7 tiles for three or four players (4 for three on one tile): inferred, a bomb on
// each player's tile and one beside it, the players' overlapping. They land 4 ticks on, on a player who stood on one as the tick before ended (1 hit, 16).
const bombTicks = 4;
const bombDamage = [16, 19]; // OBS (REC, 14 hits in 22 kills): 16 to 19 (WIKI: "about 20 damage if not avoided")
const blastReach = 7; // OBS (REC, 12 of 12): its graphics out to 7 tiles from his edge, the whole floor
// OBS (REC, 3 blasts that caught 8 players, 2 of them the blast heals bring on): 40, 42, 44, 44, 47, 48, 48 and one of 8.
// WIKI (Strategies): "up to 45 base damage" (the infobox says 63).
const blastDamage = [40, 48];
const blastBurnStacks = 3; // WIKI; OBS (REC, 6 of 7 caught): burns of 3
// OBS (REC, 7 of 7 caught): its burn first 4 ticks after the blast, and 5 burns in all; "You have been set alight!" on the blast's tick.
const blastBurnAfter = 4;
const blastBurnPulses = 5;
const pillarBreakTicks = 3; // OBS (REC, 12 of 12): the breaking form gone, the ground scorched, 3 ticks after the blast
// The fire of the second phase. OBS (REC, 4 kills): 7 fires as the third blast goes off (4 of 4), 2 to 5 tiles from his
// edge (28 of 28); then 3 more beside a fire 11 or 12 ticks after each spit (nearly every spread). WIKI: it "spreads and
// fills the room over time".
const firstFires = 7;
const firstFireReach = [2, 5];
const spreadAfterSpit = 12;
const firesPerSpread = 3;
// OBS (REC, 3 players who stepped into it, 2 kills): a stack for each tick on a burning tile, of a group of its own. Left out:
// a hit of 8 on one of the three as he stepped in (already burning); the other two took none.
// The corpses.
const corpsesPerSpit = 1; // WIKI: one for a team of one (2 to 4: 2, as the recording's four had)
const secondCorpseTicks = 2; // OBS (REC, 6 of 6): the second spit 2 ticks after the first
const corpseRiseTicks = 3; // OBS (REC, 4 kills, every corpse): it rises 3 ticks after the flame is spat at its tile
const corpseHitpoints = 62; // WIKI
const healShare = 2; // WIKI (Corpse_(Xarth)): it heals him "for twice their remaining health"
// OBS (REC, 2 of 2: outside.wiki/vaerric/fight/0_pia19dWs-B_H2VtTAigQ): an unbound corpse heals him 2 ticks after it first
// stands beside him. Bound, it waits (1 heal: bound by Undead Grasp, 10 ticks, as it came beside him, it healed him 12
// ticks after; 47 others, bound, never did).
const absorbAfterTicks = 2;
const absorbGoneTicks = 2; // OBS (REC, 1 of 1)
// OBS (REC, 3 kills of Vaerric's, 5 heals): each twice what the corpse had left (WIKI), with 4387 on him.
const healsForBlast = 2; // WIKI: "two heals within about a minute"
const healBlastWindow = 100; // WIKI: about a minute
const dousedBindTicks = 8; // WIKI: water spells bind a corpse 8 ticks (from 2, 11 November 2026)
const corpseGoneTicks = 4; // OBS (REC, 12 of 12): gone 4 ticks after its death
const deathTicks = 6; // OBS (REC): gone 6 ticks after his death ("Challenge complete")
const defenceFloor = 102; // WIKI: 60% of his Defence (hotfix of 21 October 2026)

// WIKI (Xarth infobox): his levels and bonuses.
const bossStats = () => ({
  burnImmunity: null,
  freezeResistance: 100,
  poisonResistance: 100,
  attributes: ["demon"],
  // WIKI (Xarth infobox): 85% weak to water. He is not in the monster table, so the engine reads it here (plan.js).
  elementalWeakness: { element: "water", percent: 85 },
  // WIKI (Xarth): "80% demonbane vulnerability", the arclight's 70% as 56% (formula.js scales the bonus by it).
  demonbaneVulnerability: 0.8,
  levels: { attack: 250, strength: 225, defence: 170, ranged: 220, magic: 350 },
  offensive: { atk: 150, ranged: 250, magic: 250, str: 30, rangedStr: 30, magicStr: 0 },
  defensive: { stab: 60, slash: 105, crush: 20, rangedLight: 125, rangedStandard: 230, rangedHeavy: 155, magic: 205 },
});
// WIKI (Corpse_(Xarth) infobox).
const corpseStats = () => ({
  burnImmunity: null,
  freezeResistance: 0,
  poisonResistance: 0,
  attributes: [],
  levels: { attack: 50, strength: 40, defence: 100, ranged: 1, magic: 100 },
  offensive: { atk: 0, ranged: 0, magic: 0, str: 0, rangedStr: 0, magicStr: 0 },
  defensive: { stab: 100, slash: 100, crush: 100, rangedLight: -20, rangedStandard: 80, rangedHeavy: 80, magic: 0 },
});

const bossDefinition = defineNpc({ id: "xarth", move: false, tick: ({ actor, context, config }) => config.bossTurn(actor, context) });
const corpseDefinition = defineNpc({ id: "xarth-corpse", move: false, tick: ({ actor, context, config }) => config.corpseTurn(actor, context) });
const pillarDefinition = defineNpc({ id: "xarth-pillar", move: false });

const animations = { idle: null, walk: null, run: null, attack: null, death: null };
const onActor = (spotAnimId, actor, delayCycles = 0, height = 0) => ({ spotAnimId, target: buildActorVisualTarget(actor), height, delayCycles });
const onTile = (spotAnimId, position, delayCycles = 0, height = 0) => ({ spotAnimId, target: { kind: "tile", position: [...position] }, height, delayCycles, onGround: true });
const projectile = (flight, from, target) => ({
  spotAnimId: flight.spotAnimId, sourcePosition: [from[0] + 0.5, from[1] + 0.5], target,
  startDelayCycles: flight.start, endDelayCycles: flight.end, slope: flight.slope, startOffset: flight.startOffset, startHeight: flight.startHeight, endHeight: flight.endHeight,
});
// The water spells (CACHE: the spell table's element), which douse a corpse (WIKI).
const waterSpells = new Set(combatSpells.filter((spell) => spell.element === "water").map((spell) => spell.name));
const castsWater = (attack) => waterSpells.has(attack?.spellId);

class XarthEncounter {
  kind = xarthKind;
  constructor() {
    this.definitions = new NpcDefinitionRegistry([bossDefinition, corpseDefinition, pillarDefinition].map((definition) => definition.register(this)));
    this.mechanics = {};
    this.arenaBase = null;
    this.reset();
  }
  reset(seeds) {
    this.seed = seeds?.encounterSeed ?? Math.floor(Math.random() * 2 ** 32);
    this.random = createSeededRandom(this.seed);
    this.outcome = { phase: "active" };
    this.startRun();
  }
  startRun() {
    this.now = 0;
    this.tasks = [];
    this.pending = [];
    this.phase = "waiting"; // "waiting" | "one" | "two" | "dead"
    this.nextAt = Infinity;
    this.attacks = 0; // since the last bombs (first phase) or spit (second)
    this.spat = false; // the first spit comes after 2 attacks, the rest after 4
    this.blasts = 0;
    this.blastDue = false;
    this.blast = null; // { landsAt, quadrant, tiles }
    this.intact = new Set(pillars.map(({ id }) => id));
    this.breaking = new Map(); // pillar id -> tick it broke
    this.fires = [];
    this.corpses = []; // { id, bornAt, reachedAt }
    this.corpseCount = 0;
    this.heals = [];
    this.burn = null; // { groups: { bolt|fire|blast: { stacks, left } }, nextAt }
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
  boss(world) {
    return world.getNpc(bossActorId);
  }

  // --- what the engine always calls ---------------------------------------------
  getSeeds() {
    return { encounterSeed: this.seed };
  }
  getDefaultMechanicsConfig() {
    return { [startAtSecondPhaseKey]: false };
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
  configureRunStart(mechanics, context) {
    this.mechanics = mechanics ?? {};
    this.random = createSeededRandom(this.seed);
    this.startRun();
    this.updateArena(); // the pillars stand again
    const boss = context?.world.actors.get(bossActorId);
    if (!boss) return;
    boss.position = [...bossStart];
    boss.previousPosition = [...bossStart];
  }
  createNpcs() {
    return [
      bossDefinition.createActor(
        {
          id: bossActorId, kind: "npc", role: "boss", npcTypeId: npcTypeIds.xarth, archetypeId: "xarth", size: bossSize, alive: true,
          position: [...bossStart], previousPosition: [...bossStart], facing: 0, history: new Map(),
          vitals: { hp: hitpoints, maxHp: hitpoints },
          formulaStats: bossStats(),
          combat: { attackSpeed, attackRange: 15, attackStyle: "magic", nextActionTick: Infinity, targetId: "player", lastAttackTick: null, animations: { ...animations } },
        },
        {},
      ),
    ];
  }

  // --- every tick ------------------------------------------------------------------
  resolveHazards(context) {
    this.now = context.tick;
    this.context = context;
    this.world = context.world;
    const boss = this.boss(context.world);
    if (this.phase === "waiting" && context.tick >= startTick) this.start(boss, context);
    for (let due = this.takeDueTask(); due; due = this.takeDueTask()) due.task(context);
    if (boss?.alive && this.phase !== "dead") {
      // OBS (REC): he faces his target every tick, between his attacks too.
      if (this.phase !== "waiting" && context.world.getPlayer().alive) faceActorToward(boss, context.world.getPlayer());
      this.tickCorpses(boss, context);
      this.tickFire(context);
      this.holdDefenceFloor(boss);
    }
    this.tickBurn(context);
    const damages = this.pending;
    this.pending = [];
    return damages;
  }
  processPostTick(context) {
    if (this.outcome.phase === "resolving" && context.tick >= this.outcome.completionTick) this.outcome = { ...this.outcome, phase: "victory" };
    return [];
  }
  takeDueTask() {
    const index = this.tasks.findIndex((entry) => entry.tick <= this.now);
    return index < 0 ? null : this.tasks.splice(index, 1)[0];
  }
  hurt(source, baseDamage, extra = {}) {
    const player = this.context.world.getPlayer();
    if (!player.alive) return;
    this.pending.push({ source, baseDamage, attackType: "typeless", playerPosition: [...player.position], ...extra });
  }
  visual(context, { animations: clips = [], graphics = [], projectiles: flights = [] }) {
    emitInfernoVisual(context.tickEvents, { animations: clips.map(([actorId, clipId]) => ({ actorId, clipId, delayCycles: 0 })), projectiles: flights, graphics });
  }
  message(context, text) {
    context.tickEvents.emit({ type: "game_message", kind: "game", segments: [{ text }] });
  }
  say(context, actorId, text) {
    context.tickEvents.emit({ type: "overhead_text", anchor: { kind: "actor", actorId }, overheadText: text, overheadCycle: 5 });
  }

  start(boss, context) {
    if (this.mechanics[startAtSecondPhaseKey]) {
      for (const pillar of pillars) this.breaking.set(pillar.id, -Infinity);
      this.intact.clear();
      this.updateArena();
      this.blasts = blastsBeforeSecondPhase;
      this.phase = "two";
      this.lightFirstFires(boss);
      this.nextAt = context.tick + firstAttackTicks;
      return;
    }
    this.phase = "one";
    this.nextAt = context.tick + firstAttackTicks;
  }

  // --- his turn ----------------------------------------------------------------------
  bossTurn(boss, context) {
    this.now = context.tick;
    const none = { environmentalDamages: [] };
    const player = context.world.getPlayer();
    if (!boss.alive || !player.alive || this.phase === "dead" || this.phase === "waiting" || context.tick < this.nextAt) return none;
    // OBS (REC, 1 of 1: outside.wiki/vaerric/fight/0_pia19dWs-B_H2VtTAigQ): the blast two heals bring on starts with his
    // charge, on his next turn, no bombs before it.
    // OBS (REC, 3 of 3): the charge is no attack, and his count to the next spit carries on over it.
    if (this.blastDue) {
      this.blastDue = false;
      this.prepareBlast(context, { quadrant: this.blastQuadrant(player.position), tiles: [] });
      this.charge(context);
      return none;
    }
    if (this.phase === "one" && this.attacks >= attacksBeforeBombs) {
      this.attacks = 0;
      this.throwBombs(boss, player, context);
      return none;
    }
    if (this.phase === "two" && this.attacks >= (this.spat ? attacksBetweenSpits : attacksBeforeFirstSpit)) {
      this.attacks = 0;
      this.spat = true;
      this.spitFlame(boss, player, context);
      this.nextAt = context.tick + spitToAttack;
      return none;
    }
    this.attacks++;
    this.nextAt = context.tick + attackSpeed;
    const beside = edgeDistance(boss.position, bossSize, player.position) === 1;
    if (beside && this.random() < meleeChance) return { environmentalDamages: [], npcAttacks: [this.swipe(boss, player, context)] };
    return { environmentalDamages: [], npcAttacks: [this.phase === "one" ? this.bolt(boss, player, context) : this.shoot(boss, player, context)] };
  }
  roll(boss, player, plan) {
    const attack = rollNpcAttack({ attacker: boss, target: player, plan: { sourceDeathPolicy: "persist", ...plan }, random: this.random });
    if (!attack) throw new TypeError("Missing formula stats for Xarth");
    return attack;
  }
  // The first phase's bolt: its burn when it lands, if it hit.
  bolt(boss, player, context) {
    const attack = this.roll(boss, player, { formulaStyle: "magic", damageType: "magic", attackKind: "magic_shadow", maxHit: magicMax, impactDelayTicks: magicImpactTicks });
    emitInfernoNpcAttack(context, {
      actor: boss, target: player, clipId: "magic", kind: "xarth_magic", impactDelayTicks: magicImpactTicks,
      projectiles: [projectile(projectiles.magic, centreOf(boss.position), buildActorVisualTarget(player))],
    });
    if (attack.accuracySucceeded) this.later(magicImpactTicks, () => this.phase !== "dead" && this.addBurn("bolt", boltBurnStacks));
    return { ...attack, prayerReduction: { type: "reduce", value: magicPrayerLeaves } };
  }
  // The second phase's shot: Protect from Missiles blocks it (WIKI, OBS (REC, 4 kills: 101 of 101 through it, 0)).
  shoot(boss, player, context) {
    const attack = this.roll(boss, player, { formulaStyle: "ranged", damageType: "range", attackKind: "range_arrow", maxHit: rangedMax, impactDelayTicks: rangedImpactTicks });
    emitInfernoNpcAttack(context, {
      actor: boss, target: player, clipId: "ranged", kind: "xarth_ranged", impactDelayTicks: rangedImpactTicks,
      projectiles: [projectile(projectiles.ranged, centreOf(boss.position), buildActorVisualTarget(player))],
    });
    this.visual(context, { graphics: [onActor(spotAnims.rangedCharge, boss)] });
    this.later(rangedImpactTicks, (ctx) => {
      const you = ctx.world.getPlayer();
      if (this.phase !== "dead" && you.alive) this.visual(ctx, { graphics: [onActor(spotAnims.rangedImpact, you)] });
    });
    return attack;
  }
  // Beside him, a swipe (WIKI), on the tick it starts (OBS (REC)); in the second phase it bleeds.
  swipe(boss, player, context) {
    const attack = this.roll(boss, player, { formulaStyle: "melee_slash", damageType: "melee", attackKind: "melee_slash", maxHit: meleeMax, impactDelayTicks: 0 });
    emitInfernoNpcAttack(context, { actor: boss, target: player, clipId: "melee", kind: "xarth_melee", impactDelayTicks: 0 });
    if (this.phase === "two" && attack.accuracySucceeded && attack.rolledDamage > 0 && this.random() < bleedChance) {
      this.message(context, "You have started bleeding!");
      for (const ticks of bleedTicks) this.later(ticks, () => this.phase !== "dead" && this.hurt("Bleed", bleedDamage, { hitsplatType: "bleed", noBlockAnimation: true }));
    }
    return { ...attack, prayerReduction: { type: "reduce", value: meleePrayerLeaves } };
  }

  // --- the burn ---------------------------------------------------------------------
  // OBS (REC, 39 of 39 messages in 22 kills): "You have been set alight!" as a burn begins, with its first hit (the blast's on the blast's tick).
  addBurn(group, stacks, { after = 1, pulses = burnPulses } = {}) {
    const player = this.context.world.getPlayer();
    if (!player.alive) return;
    const fresh = !this.burn;
    const groups = { ...(this.burn?.groups ?? {}) };
    groups[group] = { stacks: Math.min(burnMax, (groups[group]?.stacks ?? 0) + stacks), left: pulses };
    this.burn = { groups, nextAt: this.now + after, announce: after === 1 && (fresh || this.burn.announce) };
    if (fresh && after > 1) this.message(this.context, alightText);
  }
  burnStacks() {
    return Object.values(this.burn?.groups ?? {}).reduce((total, { stacks }) => total + stacks, 0);
  }
  tickBurn(context) {
    if (!this.burn || context.tick < this.burn.nextAt) return;
    if (!context.world.getPlayer().alive || this.phase === "dead") {
      this.burn = null;
      return;
    }
    if (this.burn.announce) this.message(context, alightText);
    this.hurt("Burn", Math.min(burnMax, this.burnStacks()), { hitsplatType: "burn", noBlockAnimation: true });
    const groups = {};
    for (const [name, group] of Object.entries(this.burn.groups)) if (group.left > 1) groups[name] = { ...group, left: group.left - 1 };
    this.burn = Object.keys(groups).length ? { groups, nextAt: context.tick + burnEvery } : null;
  }

  // --- the bombs and the blast --------------------------------------------------------
  throwBombs(boss, player, context) {
    faceActorToward(boss, player);
    const target = [...player.position];
    const free = (tile) => onFloor(tile) && !within(boss.position, bossSize, tile) && !this.onIntactPillar(tile);
    const beside = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const tile = [target[0] + dx, target[1] + dy];
      if ((dx || dy) && free(tile)) beside.push(tile);
    }
    const tiles = beside.length ? [target, this.pick(beside)] : [target];
    const from = centreOf(boss.position);
    this.visual(context, {
      animations: [[bossActorId, "bomb"]],
      projectiles: tiles.map((tile) => projectile(projectiles.bomb, from, { kind: "tile", position: [...tile] })),
      // OBS (REC, 3 of 3): the mark on every player as they are thrown.
      graphics: [onActor(spotAnims.bombTarget, player), ...tiles.flatMap((tile) => [onTile(spotAnims.bombWarning, tile, 30), onTile(spotAnims.bombFire, tile, 120)])],
    });
    context.tickEvents.emit({ type: "xarth_bombs", tile: from }); // its sounds (audio.js)
    this.prepareBlast(context, { quadrant: this.blastQuadrant(target), tiles, chargeIn: bombsToCharge });
    this.later(bombTicks, (ctx) => {
      if (this.phase === "dead") return;
      for (const tile of tiles) ctx.tickEvents.emit({ type: "xarth_bomb_lands", tile: [...tile] });
      // A player on one as the tick before ended (OBS (REC)): this tick's hazards come before his step.
      const you = ctx.world.getPlayer();
      if (tiles.some((tile) => sameTile(tile, you.position))) this.hurt("Fire bomb", bombDamage);
    });
    this.later(bombsToCharge, (ctx) => this.charge(ctx));
  }
  // The first two blasts fill the quadrant the player is in; the third, and one that heals bring on, the whole room.
  blastQuadrant(tile) {
    return this.phase === "one" && this.blasts < blastsBeforeSecondPhase - 1 ? quadrantOf(tile) : null;
  }
  // The blast to come, `chargeIn` ticks to his charge (0: this turn's) and chargeToBlast more to the blast.
  prepareBlast(context, { quadrant, tiles, chargeIn = 0 }) {
    this.blast = { landsAt: context.tick + chargeIn + chargeToBlast, quadrant, tiles };
    this.nextAt = Infinity;
  }
  charge(context) {
    const xarth = this.boss(context.world);
    if (!xarth?.alive || this.phase === "dead") return;
    faceActorToward(xarth, context.world.getPlayer());
    this.visual(context, { animations: [[bossActorId, "charge"]], graphics: [onActor(spotAnims.charge, xarth)] });
    context.tickEvents.emit({ type: "xarth_charge", tile: centreOf(xarth.position) });
    this.later(chargeToBlast, (ctx) => this.explode(ctx));
  }
  blastTiles(quadrant) {
    const tiles = [];
    for (let x = floorLow; x <= floorHigh; x++) for (let y = floorLow; y <= floorHigh; y++) {
      const tile = [x, y];
      const distance = edgeDistance(bossStart, bossSize, tile);
      if (distance < 1 || distance > blastReach || this.onIntactPillar(tile)) continue;
      if (quadrant && !inQuadrant(quadrant, tile)) continue;
      if (this.shadowOf(tile)) continue;
      tiles.push(tile);
    }
    return tiles;
  }
  shadowOf(tile) {
    return pillars.find((pillar) => this.intact.has(pillar.id) && inShadow(pillar.position, tile)) ?? null;
  }
  onIntactPillar(tile) {
    return pillars.some((pillar) => this.intact.has(pillar.id) && within(pillar.position, pillarSize, tile));
  }
  explode(context) {
    const boss = this.boss(context.world);
    const blast = this.blast;
    this.blast = null;
    if (!boss?.alive || this.phase === "dead" || !blast) return;
    const player = context.world.getPlayer();
    const tiles = this.blastTiles(blast.quadrant);
    this.visual(context, { graphics: tiles.map((tile) => onTile(spotAnims.blast, tile, edgeDistance(boss.position, bossSize, tile))) });
    context.tickEvents.emit({ type: "xarth_blast", tile: centreOf(boss.position) });
    if (tiles.some((tile) => sameTile(tile, player.position))) {
      this.hurt("Blast", blastDamage);
      this.addBurn("blast", blastBurnStacks, { after: blastBurnAfter, pulses: blastBurnPulses });
    }
    // OBS (REC, 12 of 12): each blast broke one pillar, the one the team hid behind (south, east, north, in every kill). inferred: with nobody behind one,
    // the one in the blast's quadrant, else the nearest to the player.
    const shelter = this.shadowOf(player.position);
    const standing = pillars.filter((pillar) => this.intact.has(pillar.id));
    const broken = shelter
      ?? standing.find((pillar) => blast.quadrant && inQuadrant(blast.quadrant, pillar.position))
      ?? standing.sort((a, b) => chebyshev(a.position, player.position) - chebyshev(b.position, player.position))[0];
    if (broken) this.breakPillar(broken, context);
    this.blasts++;
    if (this.phase === "one" && this.blasts >= blastsBeforeSecondPhase) {
      this.phase = "two";
      this.attacks = 0;
      this.lightFirstFires(boss);
      this.nextAt = context.tick + blastToSecondPhase;
      return;
    }
    this.nextAt = context.tick + (this.phase === "two" ? blastToSecondPhase : blastToAttack);
  }
  // --- the pillars' ground ---------------------------------------------------------------
  // The arena from the map, its pillars' tiles open once they are broken. OBS (REC): a player stood on the south
  // pillar's ground 4 ticks after it broke, and the recorder at the end; none before.
  refineArenaConfig(arena) {
    this.arenaBase = arena;
    return this.arenaWithOpenings();
  }
  openedTiles() {
    const opened = new Set();
    for (const pillar of pillars) {
      if (this.intact.has(pillar.id)) continue;
      for (let dx = 0; dx < pillarSize; dx++) for (let dy = 0; dy < pillarSize; dy++) opened.add(`${pillar.position[0] + dx},${pillar.position[1] + dy}`);
    }
    return opened;
  }
  arenaWithOpenings() {
    const base = this.arenaBase;
    const opened = this.openedTiles();
    if (!base?.collisionMap || opened.size === 0) return base;
    const map = base.collisionMap;
    const cleared = ~(CollisionFlag.OBJECT | CollisionFlag.OBJECT_PROJECTILE_BLOCKER);
    const getFlag = (x, y) => {
      const flag = map.getFlag(x, y);
      return flag !== -1 && opened.has(x + "," + y) ? flag & cleared : flag;
    };
    return {
      bounds: base.bounds,
      walkableTiles: base.walkableTiles ? new Set([...base.walkableTiles, ...opened]) : null,
      collisionMap: { sizeX: map.sizeX, sizeY: map.sizeY, getFlag, hasFlag: (x, y, mask) => { const flag = getFlag(x, y); return flag !== -1 && (flag & mask) !== 0; } },
    };
  }
  updateArena() {
    if (this.arenaBase) setArenaConfig(this.arenaWithOpenings(), getArenaDefaultWalkable());
  }
  // OBS (REC, 3 of 3): a pillar breaking is an NPC of its own (16686), with its animation and graphic, 3 ticks; then
  // the ground is scorched.
  breakPillar(pillar, context) {
    this.intact.delete(pillar.id);
    this.breaking.set(pillar.id, context.tick);
    this.updateArena();
    const id = `xarth-pillar-${pillar.id}`;
    context.spawnNpc(pillarDefinition.createActor(
      {
        id, kind: "npc", role: "minion", npcTypeId: npcTypeIds.pillarBreaking, archetypeId: "xarth-pillar", size: pillarSize, alive: true, untargetable: true,
        position: [...pillar.position], previousPosition: [...pillar.position], facing: 0, history: new Map(), spawnTick: context.tick,
        vitals: { hp: 1, maxHp: 1 }, formulaStats: null,
        combat: { attackSpeed: 4, attackRange: 1, attackStyle: "melee", nextActionTick: Infinity, targetId: null, lastAttackTick: null, animations: { ...animations } },
      },
      {},
    ));
    const actor = context.world.getNpc(id);
    this.visual(context, { animations: [[id, "breaking"]], graphics: actor ? [onActor(spotAnims.pillarBreaking, actor)] : [] });
    context.tickEvents.emit({ type: "hitsplat_spawned", targetId: id, amount: 100, hitsplatType: "damage" }); // OBS (REC, 3 of 3): a hit of 100 on it
    this.later(pillarBreakTicks, (ctx) => ctx.world.getNpc(id) && ctx.despawnNpc(id));
  }

  // --- the fire -----------------------------------------------------------------------
  lightFirstFires(boss) {
    const open = [];
    for (let x = floorLow; x <= floorHigh; x++) for (let y = floorLow; y <= floorHigh; y++) {
      const tile = [x, y];
      const distance = edgeDistance(boss.position, bossSize, tile);
      if (distance >= firstFireReach[0] && distance <= firstFireReach[1] && !this.onIntactPillar(tile)) open.push(tile);
    }
    for (let i = 0; i < firstFires && open.length; i++) this.fires.push(open.splice(Math.floor(this.random() * open.length), 1)[0]);
  }
  spreadFire(boss) {
    const burning = new Set(this.fires.map((tile) => tile.join()));
    const next = new Map();
    for (const [x, y] of this.fires) for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const tile = [x + dx, y + dy];
      if (!onFloor(tile) || burning.has(tile.join()) || within(boss.position, bossSize, tile) || this.onIntactPillar(tile)) continue;
      next.set(tile.join(), tile);
    }
    const open = [...next.values()];
    for (let i = 0; i < firesPerSpread && open.length; i++) this.fires.push(open.splice(Math.floor(this.random() * open.length), 1)[0]);
  }
  tickFire(context) {
    if (!this.fires.length) return;
    const player = context.world.getPlayer();
    if (this.fires.some((tile) => sameTile(tile, player.position))) this.addBurn("fire", 1);
  }

  // --- the corpses ----------------------------------------------------------------------
  spitFlame(boss, player, context) {
    faceActorToward(boss, player);
    const edge = [];
    for (let x = floorLow; x <= floorHigh; x++) for (let y = floorLow; y <= floorHigh; y++) {
      if (x === floorLow || x === floorHigh || y === floorLow || y === floorHigh) edge.push([x, y]);
    }
    for (let i = 0; i < corpsesPerSpit; i++) {
      const tile = edge.splice(Math.floor(this.random() * edge.length), 1)[0];
      const spit = (ctx) => {
        const xarth = this.boss(ctx.world);
        if (!xarth?.alive || this.phase === "dead") return;
        this.visual(ctx, { animations: i === 0 ? [[bossActorId, "spit"]] : [], projectiles: [projectile(projectiles.flameSpit, centreOf(xarth.position), { kind: "tile", position: [...tile] })] });
      };
      if (i === 0) spit(context);
      else this.later(secondCorpseTicks * i, spit);
      this.later(secondCorpseTicks * i + corpseRiseTicks, (ctx) => this.raiseCorpse(tile, ctx));
    }
    this.later(spreadAfterSpit, () => this.phase === "two" && this.spreadFire(boss));
  }
  raiseCorpse(tile, context) {
    if (this.phase === "dead") return;
    const id = `xarth-corpse-${++this.corpseCount}`;
    context.spawnNpc(corpseDefinition.createActor(
      {
        id, kind: "npc", role: "minion", npcTypeId: npcTypeIds.corpse, archetypeId: "xarth-corpse", size: 1, alive: true,
        position: [...tile], previousPosition: [...tile], facing: 0, history: new Map(), spawnTick: context.tick,
        vitals: { hp: corpseHitpoints, maxHp: corpseHitpoints }, formulaStats: corpseStats(),
        combat: { attackSpeed: 4, attackRange: 1, attackStyle: "melee", nextActionTick: Infinity, targetId: null, lastAttackTick: null, animations: { ...animations } },
      },
      {},
    ));
    const corpse = context.world.getNpc(id);
    if (!corpse) return;
    faceActorToward(corpse, this.boss(context.world));
    this.corpses.push({ id, bornAt: context.tick, reachedAt: null });
    this.visual(context, { graphics: [onActor(spotAnims.corpseSpawn, corpse)] });
  }
  // OBS (REC, 48 corpses' paths in 4 kills, every one, beside him 6 ticks after it rose): it walks to the tile beside the side of him it came from, across from it
  // as far as his footprint reaches (a corner's corpse to the side it is further out on: 1 of 1), a tile a tick from the
  // tick after it rises: straight first, then diagonally for the last steps (as many as it is off to the side). Bound, it
  // stands. Its step is taken in its own turn, after the engine has noted where it stood (the scene draws the walk).
  corpseGoal(boss, [x, y]) {
    const [low, high] = [boss.position, [boss.position[0] + bossSize - 1, boss.position[1] + bossSize - 1]];
    const [cx, cy] = centreOf(boss.position);
    const clamp = (value, axis) => Math.max(low[axis], Math.min(high[axis], value));
    if (Math.abs(x - cx) >= Math.abs(y - cy)) return [x < cx ? low[0] - 1 : high[0] + 1, clamp(y, 1)];
    return [clamp(x, 0), y < cy ? low[1] - 1 : high[1] + 1];
  }
  corpseTurn(corpse, context) {
    const none = { environmentalDamages: [] };
    const entry = this.corpses.find(({ id }) => id === corpse.id);
    const boss = this.boss(context.world);
    if (!entry || !corpse.alive || !boss?.alive || this.phase === "dead" || context.tick <= entry.bornAt) return none;
    if (edgeDistance(boss.position, bossSize, corpse.position) <= 1 || isNpcBoundAtTick(corpse, context.tick)) return none;
    entry.goal ??= this.corpseGoal(boss, corpse.position);
    const dx = entry.goal[0] - corpse.position[0];
    const dy = entry.goal[1] - corpse.position[1];
    // The longer way first, alone, until both ways are as long; then both at once.
    const stepX = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : 0;
    const stepY = Math.abs(dy) >= Math.abs(dx) ? Math.sign(dy) : 0;
    corpse.position = [corpse.position[0] + stepX, corpse.position[1] + stepY];
    corpse.isMoving = true;
    faceActorToward(corpse, boss);
    if (edgeDistance(boss.position, bossSize, corpse.position) <= 1) entry.reachedAt = context.tick;
    return none;
  }
  // Beside him, a tick on and unbound, it heals him.
  tickCorpses(boss, context) {
    for (const entry of [...this.corpses]) {
      const corpse = context.world.getNpc(entry.id);
      if (!corpse?.alive || entry.reachedAt === null) continue;
      if (isNpcBoundAtTick(corpse, context.tick) || context.tick - entry.reachedAt < absorbAfterTicks) continue;
      this.absorb(entry, corpse, boss, context);
    }
  }
  // OBS (REC, 1 heal, 4 kills): it heals him 18 with 9 of its 62 left (WIKI: twice), the tick it plays its animation and
  // graphic; it takes no more hits and is gone 2 ticks on.
  absorb(entry, corpse, boss, context) {
    const heal = Math.min(healShare * corpse.vitals.hp, boss.vitals.maxHp - boss.vitals.hp);
    boss.vitals = { ...boss.vitals, hp: boss.vitals.hp + heal };
    if (heal > 0) context.tickEvents.emit({ type: "hitsplat_spawned", targetId: bossActorId, amount: heal, hitsplatType: "heal" });
    this.corpses = this.corpses.filter((other) => other !== entry);
    corpse.untargetable = true;
    this.visual(context, { animations: [[entry.id, "absorb"]], graphics: [onActor(spotAnims.corpseAbsorb, corpse), onActor(spotAnims.healed, boss)] });
    this.later(absorbGoneTicks, (ctx) => ctx.world.getNpc(entry.id) && ctx.despawnNpc(entry.id));
    this.heals = [...this.heals.filter((tick) => context.tick - tick < healBlastWindow), context.tick];
    if (this.heals.length >= healsForBlast) {
      this.heals = [];
      this.blastDue = true;
    }
  }
  // A water spell on a corpse binds it (WIKI: each, 8 ticks); the first douses it: its form changes and it cries out
  // (OBS (REC, 10 of 10): "Argh!" as it changed).
  douse(corpse, context) {
    corpse.debuffs = { ...corpse.debuffs, boundFromTick: context.tick, boundUntilTick: context.tick + dousedBindTicks };
    if (corpse.npcTypeId === npcTypeIds.corpseDoused) return;
    corpse.npcTypeId = npcTypeIds.corpseDoused;
    this.say(context, corpse.id, "Argh!");
  }
  holdDefenceFloor(boss) {
    const levels = boss.formulaStats?.levels;
    if (levels && levels.defence < defenceFloor) levels.defence = defenceFloor;
  }

  // --- the player's hits -------------------------------------------------------------------
  getEngineRules() {
    return {
      playerDamageOnNpc: (damage, { target, attack }) => {
        // The target handed here may be a copy: the corpse itself is the world's.
        const corpse = target.id.startsWith("xarth-corpse") && castsWater(attack) ? this.world?.getNpc(target.id) : null;
        if (corpse?.alive && this.context) this.douse(corpse, this.context);
        return damage;
      },
    };
  }
  // Run at the start of the next tick; null when it does not apply now.
  executeCommand(command, context) {
    if (command?.encounter !== xarthKind || command.type !== blastNowCommand.type) return null;
    if (this.phase === "dead" || this.phase === "waiting" || this.blast || !this.boss(context.world)?.alive) return null;
    this.blastDue = true;
    this.nextAt = context.tick;
    return { gameEvents: [] };
  }
  onNpcDefeated(defeat, context, completionOwnership) {
    const entry = this.corpses.find(({ id }) => id === defeat.npcId);
    if (entry) {
      this.corpses = this.corpses.filter((other) => other !== entry);
      const corpse = context.world.getNpc(entry.id);
      // OBS (REC, 4 kills): 4385 on every one; 4384 too on those no water spell doused (35 of 35; none of the 10 doused).
      if (corpse) this.visual(context, { graphics: [onActor(spotAnims.corpseDeath, corpse), ...(corpse.npcTypeId === npcTypeIds.corpse ? [onActor(spotAnims.corpseDeathDry, corpse)] : [])] });
      this.later(corpseGoneTicks, (ctx) => ctx.world.getNpc(entry.id) && ctx.despawnNpc(entry.id));
      return;
    }
    if (defeat.npcId !== bossActorId) return;
    this.phase = "dead";
    this.tasks = [];
    this.pending = [];
    this.blast = null;
    this.burn = null;
    const boss = this.boss(context.world);
    if (boss) this.visual(context, { graphics: [onActor(spotAnims.death, boss)] });
    for (const { id } of this.corpses) if (context.world.getNpc(id)) context.despawnNpc(id);
    this.corpses = [];
    if (completionOwnership !== "encounter-owned") return;
    this.outcome = { phase: "resolving", decisiveTick: defeat.tick, completionTick: defeat.tick + deathTicks, primaryActorId: bossActorId, completionActorIds: [bossActorId] };
  }
  getOutcome() {
    return this.outcome;
  }
  // The replay's auto markers (client/replay/markers.js).
  getAutoMarkers() {
    return this.phase === "two" ? [{ id: "second-phase", label: "phase 2" }] : [];
  }
  // The scene draws the pillars, scorched ground and fire from this (presentation.js); a script reads what is coming
  // (tools/determinism/scenarios/xarth.mjs).
  getSnapshot() {
    return {
      kind: this.kind,
      state: {
        phase: this.phase,
        nextAttackAt: this.nextAt,
        blasts: this.blasts,
        blast: this.blast ? { landsAt: this.blast.landsAt, quadrant: this.blast.quadrant, bombs: this.blast.tiles.map((tile) => [...tile]) } : null,
        pillars: pillars.map(({ id, position, locId }) => ({
          id, position: [...position], locId,
          state: this.intact.has(id) ? "intact" : this.now - (this.breaking.get(id) ?? -Infinity) < pillarBreakTicks ? "breaking" : "scorched",
        })),
        fires: this.fires.map((tile) => [...tile]),
        corpses: this.corpses.map(({ id }) => id),
        burnStacks: this.burnStacks(),
      },
      visuals: {},
    };
  }
  getNpcDamageSourceLabel(npcId) {
    return npcId === bossActorId ? "Xarth" : "Corpse";
  }
  getNpcDefinitions() {
    return this.definitions;
  }
  processNpcTick(npc, context) {
    return this.definitions.tick(npc, { ...context, random: this.random });
  }
}

export const xarthDefinition = {
  kind: xarthKind,
  factory: () => new XarthEncounter(),
  descriptor: {
    kind: xarthKind,
    displayName: "Xarth",
    description: "A fourth boss of The Fractured Archive. Hide from his blasts behind the pillars, keep his burn down, and stop the corpses before they heal him.",
    mapSquare: xarthMapSquare,
    playerStart,
    loadsMapLocs: true,
    collision: { mode: "auto", seed: playerStart },
    victory: { title: "VICTORY", narrative: "XARTH DEFEATED", accent: "gold" },
    isWorkInProgress: true,
    loadouts: xarthLoadouts,
  },
  controls: {
    defaultMechanicsConfig: { [startAtSecondPhaseKey]: false },
    mechanicsToggles: [{ key: startAtSecondPhaseKey, label: "Start at his second phase", setup: true }],
    debugActions: [{ command: blastNowCommand, label: "His blast now" }],
  },
};
export { xarthDefinition as definition };
export const order = 89;
