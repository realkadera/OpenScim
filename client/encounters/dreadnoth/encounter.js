// Dreadnoth the Jellied (https://oldschool.runescape.wiki/w/Dreadnoth_the_Jellied), a
// boss of The Fractured Archive raid ("TFA"): one of its third room's two. Solo: the
// raid's minimum scale of two players, 2,100 hitpoints.
//
// He walks after the player, a tile every 2 ticks, and slams those beside him every
// 4 ticks (up to 45; Protect from Melee leaves up to 30). Then:
// - at 85%, 65% and 45% of his hitpoints he stops for his special: one, two and
//   three slams, 6 ticks apart. Each slam hits the whole room a tick later
//   (Protect from Melee stops it), leaves three red pools by him, and throws three
//   gelatinous projectiles at the player (Protect from Missiles stops them), whose
//   blobs fall beside him and, 8 ticks after the last slam, rise as Jellies. He
//   walks again 2 ticks after that;
// - the Jellies chase the player and hit every 3 ticks (up to 17; through
//   Protect from Melee none, but a prayer point drained), leaving a pool where
//   they die. A pool hurts a player standing in it, 6 to 8 a tick, to the end of
//   the fight;
// - below 25%: "*glub glub*", and every 8 ticks he jumps at the player, up to 5
//   tiles, his slam landing 3 ticks later on the whole room (Protect from Melee),
//   on a player still under him through it (and he heals), and on a Jelly under
//   him (absorbed: he heals its hitpoints); then a projectile (Protect from
//   Missiles) and a pool thrown where the player stood;
// - dead, he leaves seven Jellies at half their hitpoints; the room is won when
//   they are dead too.
//
// Sources: WIKI Dreadnoth_the_Jellied, Jelly_(Dreadnoth) and The_Fractured_Archive/Strategies
// (read 2026-11-29). OBS (REC): four recordings of the game, raids of The Fractured Archive
// on 2026-11-27 by groups of 4, 6 and 7 and on 2026-12-01 by a group of 4 (none solo), each
// with a kill of Dreadnoth (ids.js). Every timing below ran the same in all of them, unless
// its line gives a count. Where they and the wiki differ, they win and
// the line says so. He and his Jellies are not in the monster table: their stats are the
// wiki's infoboxes and the cache's levels. Numbers no source gives are marked inferred.
//
// Not yet (each needs a seam): his 85% fire weakness and the Jelly's 60% as the engine's
// (#199), and his 25% demonbane resistance (he is a demon, so demonbane does too much).
// Left out: the room's lights that go out during the fight (OBS (REC): objects 62535 to
// 62537 and 47447, one more after each special), which do nothing.
import { createSeededRandom } from "../../engine/random.js";
import { defineNpc, NpcDefinitionRegistry } from "../shared/npcDefinitions.js";
import { rollNpcAttack } from "../shared/npcAttack.js";
import { buildActorVisualTarget, faceActorToward, healNpc } from "../shared/npcHelpers.js";
import { getNpcPursuitMoves, isArenaFootprintWalkable } from "../shared/npcMovement.js";
import { emitInfernoNpcAttack, emitInfernoVisual } from "../inferno/events.js";
import {
  npcTypeIds, spotAnims, mapSquare, bossSize, bossStart, playerStart, floorLow, floorHigh,
  sameTile, within, edgeDistance, centreOf,
} from "./ids.js";
import { dreadnothLoadouts } from "./loadouts.js";

export const dreadnothKind = "dreadnoth";
export const dreadnothMapSquare = mapSquare;
export const bossActorId = "dreadnoth";
// A setup option for practice: the fight starts with him just under 25%, his specials done: his enrage.
export const startEnragedKey = "dreadnothStartEnraged";

const hitpoints = 2100; // WIKI: team sizes 1 and 2 (the raid's minimum scale), and CACHE
// OBS (REC, 4 of 4): he takes a player as his target 1 tick after "Challenge started: Dreadnoth the Jellied.", and his
// tile first changes 2 ticks after that (inferred: the fight's tick 0 as that message).
const startTick = 1;
const firstStepTicks = 2;
const stepTicks = 2; // WIKI: a tile every 1.2 seconds; OBS (REC): his tile changes every 2 ticks as he walks
const attackSpeed = 4; // WIKI; OBS (REC, 13 melee in a raid): never less than 4 apart
const meleeMax = 45; // WIKI: his max hit
// WIKI: "he can hit up to 30, even with Protect from Melee". OBS (REC, 18 of his slams on a player praying it): 2 to 29,
// spread over the range: a roll up to 45 cut by a third.
const meleePrayerLeaves = 2 / 3;
// WIKI: below 85% he starts his special, again at 65% and 45%, with one, two and three slams. OBS (REC, 4 of 4 each).
const specials = [{ below: 0.85, slams: 1 }, { below: 0.65, slams: 2 }, { below: 0.45, slams: 3 }];
const slamEvery = 6; // OBS (REC, 12 of 12): his slams 6 ticks apart
const slamHitTicks = 1; // OBS (REC, 24 slams): every player's hit a tick after it
const slamMax = 30; // WIKI: "up to 30"; OBS (REC): every hit through Protect from Melee 0 (126 of 126)
const slamPools = 3; // OBS (REC, 18 slams): 3 (12) or 2 (6) new pools a tick after it, under him or beside him (25 and 23)
// OBS (REC): three projectiles a player a tick after each slam, landing 3, 4 and 5 ticks after they are thrown (cycles
// 10 to 90, 12 to 120, 14 to 150); every hit through Protect from Missiles 0.
const gelFlights = [[10, 90], [12, 120], [14, 150]];
const gelHitTicks = [4, 5, 6]; // from the slam
const gelMax = 30; // WIKI: "up to 30"
// OBS (REC, 18 slams): the blobs fall as the projectiles land, from 4 ticks after it (graphic 4210 on their tiles, each
// tick); a blob that hops off the first lands 30 cycles into its tick.
const blobHopCycles = 30;
const jelliesAfterLastSlam = 8; // OBS (REC, 11 of 12; the other 9)
const walkAfterLastSlam = 10; // OBS (REC, 6 specials he was not held after)
// OBS (REC): 12 Jellies a special (11 twice, a tile taken) for 4, 6 and 7 players; WIKI: three blobs land around each
// player, more for bigger teams. inferred: three a player of the raid's scale, at most 12: six for its minimum of two.
// Shared out among the slams (OBS (REC): the blobs fell 12, 6 and 6, and 4, 4 and 4).
const jelliesPerSpecial = 6;
const enrageBelow = 0.25; // WIKI; OBS (REC, 4 of 4): "*glub glub*" at a quarter of his bar
const enrageLine = "*glub glub*"; // WIKI, OBS (REC)
const firstJumpTicks = 5; // OBS (REC, 4 of 4): the first jump 5 ticks after his line
const jumpEvery = 8; // OBS (REC, 21 of 21)
const jumpReach = 5; // WIKI: up to 5 tiles; OBS (REC, 25 jumps): his south-west tile moves 5 at most
const landingTicks = 3; // OBS (REC, 25 jumps): the hits on every player 3 ticks after the jump
const landingMax = 30; // inferred: as the special's slam (OBS (REC): through Protect from Melee every hit 0)
// OBS (REC, 2 players under him as he landed, praying Protect from Melee): 30 with a heal of 38, and 29 with a heal of
// 37. WIKI: he heals 30 to 40. inferred: a roll between the two hits seen.
const crushedDamage = [29, 30];
const crushedHeal = [30, 40];
const landingPools = 4; // OBS (REC, 25 landings): 1 to 5 new pools under him or beside him, 4 most often
// OBS (REC): one projectile a player 3 ticks after the jump (cycles 10 to 90): the hit 3 ticks later. WIKI: up to 30;
// OBS (REC): 33 and 20 on players not praying Protect from Missiles.
const shotFlight = [10, 90];
const shotHitTicks = 3; // from the landing
const shotMax = 33;
// OBS (REC): with it one at the player's tile (cycles 10 to 180) where a pool forms 6 ticks on (17 of 17).
const poolShotFlight = [10, 180];
const poolShotTicks = 6;
const poolDamage = [6, 8]; // WIKI: 6 to 8 a tick; OBS (REC, 78 hits on players in a pool): 6 to 8
const deathJellies = 7; // WIKI, OBS (REC, 4 of 4): always 7
const deathJelliesTicks = 3; // OBS (REC, 4 of 4): 3 ticks after his death animation, on tiles under him
const bossGoneTicks = 4; // OBS (REC, 4 of 4): gone 4 ticks after it
const jellyHitpoints = 75; // CACHE; OBS (REC, 140 of 140): 75 dealt to each to its death (WIKI: 61)
const deathJellyHitpoints = 37; // WIKI: half; OBS (REC, 24 of 24 with every hit on them seen): 37
const jellyAttackSpeed = 3; // OBS (REC, 108 of 176 gaps between a Jelly's attacks 3, the rest longer) (WIKI: 5)
const jellyFirstAttack = 5; // OBS (REC, 22 of 41 Jellies: 5 ticks after it rose, the rest 3 to 4 or later)
// OBS (REC, 125 Jellies): its first step 2 ticks after it rose (67), 3 (29), later when it had no way. Those left at his
// death: inferred, a tick, as their rise (14774, 30 cycles) is a tick long against the special's (15162, 82 cycles).
const jellyRiseTicks = { spawn: 2, rise: 1 };
const jellyMax = 17; // WIKI
// WIKI: "Their attacks drain prayer points". OBS (REC, the recorder's 460 Jelly attacks through Protect from Melee): none
// through, and 1 point each: his points fell 0.55 a tick with no Jelly attack (498 ticks, his prayers unchanged), 1.55
// with one (22) and 2.5 to 2.75 with two (14).
const jellyPrayerDrain = 1;
const victoryTicks = 3; // inferred: as the last Jelly's death plays (OBS (REC): a Jelly gone 3 ticks after it)
// WIKI (28 October 2026): his offensive stats can be lowered by at most half.
const offensiveFloorShare = 0.5;

const baseLevels = { attack: 280, strength: 285, defence: 125, ranged: 250, magic: 220 }; // WIKI, CACHE
const bossStats = () => ({
  burnImmunity: null,
  freezeResistance: 40, // WIKI: 40%
  poisonResistance: 100, // WIKI: immune to poison and venom
  attributes: ["demon"], // WIKI
  levels: { ...baseLevels },
  offensive: { atk: 185, ranged: 180, magic: 0, str: 35, rangedStr: 20, magicStr: 0 }, // WIKI
  defensive: { stab: 15, slash: 20, crush: 5, rangedLight: 100, rangedStandard: 80, rangedHeavy: 80, magic: 20 }, // WIKI
});
// WIKI (Jelly (Dreadnoth)), CACHE: its levels.
const jellyStats = () => ({
  burnImmunity: null,
  freezeResistance: 20,
  poisonResistance: 100, // inferred: as his (the wiki's field is empty)
  attributes: ["demon"],
  levels: { attack: 200, strength: 160, defence: 100, ranged: 1, magic: 100 },
  offensive: { atk: 0, ranged: 0, magic: 0, str: 0, rangedStr: 0, magicStr: 0 },
  defensive: { stab: 4, slash: 5, crush: 0, rangedLight: -45, rangedStandard: 18, rangedHeavy: -50, magic: 15 },
});

const bossDefinition = defineNpc({
  id: "dreadnoth",
  move: ({ actor, context, config }) => config.bossMoves(actor, context),
  tick: ({ actor, context, config }) => config.bossTurn(actor, context),
});
// A Jelly stays where it rose until its rise has played (risesAt), then chases the player.
const jellyDefinition = defineNpc({
  id: "dreadnoth-jelly",
  // OBS (REC, 127 deaths): its death animation 0 to 3 ticks after its bar reached 0, most often 2: the engine's queued
  // death (a tick after the killing hit, or 3 after its last step).
  deathPolicy: "queued",
  // Its death sound goes with its animation (audio.js).
  onDeathAnimation: ({ actor, context }) => context.tickEvents.emit({ type: "dreadnoth_jelly_death", actorId: actor.id, tile: [...actor.position] }),
  move: ({ actor, context }) => (context.tick < (actor.risesAt ?? 0) ? [] : getNpcPursuitMoves(actor, context)),
  tick: ({ actor, context, config }) => config.jellyTurn(actor, context),
});

const animations = { idle: null, walk: null, run: null, attack: null, death: null };
const key = (tile) => tile.join();
const onTile = (spotAnimId, position, delayCycles = 0, height = 0) => ({ spotAnimId, target: { kind: "tile", position: [...position] }, height, delayCycles, onGround: true });
const fromMiddle = (position) => { const [x, y] = centreOf(position); return [x + 0.5, y + 0.5]; };
// His south-west tile stays on the floor (ids.js).
const clampSouthWest = (value) => Math.max(floorLow, Math.min(floorHigh - bossSize + 1, value));

class DreadnothEncounter {
  kind = dreadnothKind;
  runStartMechanicsKeys = [startEnragedKey];
  constructor() {
    this.definitions = new NpcDefinitionRegistry([bossDefinition, jellyDefinition].map((definition) => definition.register(this)));
    this.reset();
  }
  reset(seeds) {
    this.seed = seeds?.encounterSeed ?? Math.floor(Math.random() * 2 ** 32);
    this.random = createSeededRandom(this.seed);
    this.outcome = { phase: "active" };
    this.startEnraged = false;
    this.startRun();
  }
  startRun() {
    this.now = 0;
    this.tasks = [];
    this.pending = [];
    this.phase = "waiting"; // "waiting" | "walking" | "special" | "enraged" | "dead"
    this.nextAt = Infinity; // his next melee
    this.nextStepAt = 0;
    this.specialsDone = 0;
    this.special = null; // { slams, startedAt, blobsLeft }
    this.enragedAt = null;
    this.nextJumpAt = null;
    this.pools = new Set(); // "x,y"
    this.blobs = []; // { tile, fellAt }
    this.jellyCount = 0;
    this.bossDead = false;
    this.deathJelliesRisen = false;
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
  jellies(world) {
    return world.getNpcs().filter((npc) => npc.archetypeId === "dreadnoth-jelly");
  }

  // --- what the engine always calls ---------------------------------------------
  getSeeds() {
    return { encounterSeed: this.seed };
  }
  getDefaultMechanicsConfig() {
    return { [startEnragedKey]: false };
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
    this.startEnraged = mechanics?.[startEnragedKey] === true;
    this.random = createSeededRandom(this.seed);
    this.startRun();
    const boss = context?.world.actors.get(bossActorId);
    if (!boss) return;
    boss.position = [...bossStart];
    boss.previousPosition = [...bossStart];
    if (this.startEnraged) {
      boss.vitals = { hp: Math.floor(hitpoints * enrageBelow) - 1, maxHp: hitpoints };
      this.specialsDone = specials.length;
    }
  }
  createNpcs() {
    return [
      bossDefinition.createActor(
        {
          id: bossActorId, kind: "npc", role: "boss", npcTypeId: npcTypeIds.boss, archetypeId: "dreadnoth", size: bossSize, alive: true,
          position: [...bossStart], previousPosition: [...bossStart], facing: 512, history: new Map(),
          // He walks over the Jellies (OBS (REC, 4 kills): 11 of his steps onto a tile a Jelly stood on, and a Jelly
          // under him on 37 ticks).
          passThruNpcs: true,
          vitals: { hp: hitpoints, maxHp: hitpoints },
          formulaStats: bossStats(),
          combat: { attackSpeed, attackRange: 1, attackStyle: "melee", nextActionTick: Infinity, targetId: "player", lastAttackTick: null, animations: { ...animations } },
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
    for (let due = this.takeDueTask(); due; due = this.takeDueTask()) due.task(context);
    const boss = this.boss(context.world);
    if (boss?.alive && !this.bossDead) {
      if (this.phase === "waiting" && context.tick >= startTick) this.startWalking(context);
      this.checkThresholds(boss, context);
      if (this.phase === "enraged" && context.tick >= this.nextJumpAt) this.jump(boss, context);
      this.holdOffensiveFloor(boss);
    }
    this.dropBlobs(context);
    this.hurtInPools(context);
    const damages = this.pending;
    this.pending = [];
    return damages;
  }
  processPostTick(context) {
    if (this.outcome.phase === "resolving" && context.tick >= this.outcome.completionTick) {
      this.outcome = { ...this.outcome, phase: "victory" };
      this.pools.clear(); // OBS (REC, 3 of 3): every pool gone as the room is won
    }
    return [];
  }
  takeDueTask() {
    const index = this.tasks.findIndex((entry) => entry.tick <= this.now);
    return index < 0 ? null : this.tasks.splice(index, 1)[0];
  }
  hurt(source, baseDamage, attackType = "typeless") {
    const player = this.context.world.getPlayer();
    if (!player.alive) return;
    this.pending.push({ source, baseDamage, attackType, playerPosition: [...player.position] });
  }
  visual(context, { animations: clips = [], graphics = [], projectiles = [] }) {
    emitInfernoVisual(context.tickEvents, { animations: clips.map(([actorId, clipId]) => ({ actorId, clipId, delayCycles: 0 })), projectiles, graphics });
  }

  // --- walking and his melee -----------------------------------------------------------
  startWalking(context) {
    this.phase = this.enragedAt === null ? "walking" : "enraged";
    this.nextAt = Math.max(this.nextAt === Infinity ? 0 : this.nextAt, context.tick);
    this.nextStepAt = context.tick + firstStepTicks;
  }
  // A tile every 2 ticks after the player, while he walks (not in a special or enraged). Bound or frozen, he stays
  // (getNpcPursuitMoves).
  bossMoves(actor, context) {
    if (this.phase !== "walking" || !actor.alive || context.tick < this.nextStepAt) return [];
    const moves = getNpcPursuitMoves(actor, context);
    if (moves.length === 0) return moves;
    this.nextStepAt = context.tick + stepTicks;
    // OBS (REC): his walk pose (14778) the whole time he walks, the client gliding him a tile over the 2 ticks: a crawl,
    // which the scene draws over 2 ticks too, not as a step and a stand.
    return moves.map((move) => ({ ...move, path: move.path.slice(0, 1), movementSpeed: "crawl" }));
  }
  bossTurn(boss, context) {
    this.now = context.tick;
    const none = { environmentalDamages: [] };
    const player = context.world.getPlayer();
    if (!boss.alive || !player.alive || this.phase !== "walking" || context.tick < this.nextAt) return none;
    // OBS (REC, 20 swings): a player beside him as the tick began (16), or diagonal to him (3); every player there hit,
    // even one who stepped away that tick (3 at once in one swing).
    if (edgeDistance(boss.position, bossSize, player.position) > 1) return none;
    const attack = rollNpcAttack({
      attacker: boss, target: player,
      plan: { formulaStyle: "melee_crush", damageType: "melee", attackKind: "melee_crush", maxHit: meleeMax, impactDelayTicks: 0, sourceDeathPolicy: "cancel-before-impact" },
      random: this.random,
    });
    if (!attack) throw new TypeError("Missing formula stats for Dreadnoth");
    emitInfernoNpcAttack(context, { actor: boss, target: player, clipId: "attack", kind: "dreadnoth_melee", impactDelayTicks: 0 });
    boss.combat.lastAttackTick = context.tick;
    this.nextAt = context.tick + attackSpeed;
    return { environmentalDamages: [], npcAttacks: [{ ...attack, prayerReduction: { type: "reduce", value: meleePrayerLeaves } }] };
  }

  // --- thresholds ----------------------------------------------------------------------
  checkThresholds(boss, context) {
    if (this.phase !== "walking") return;
    const share = boss.vitals.hp / boss.vitals.maxHp;
    // inferred: a hit past more than one threshold at once gives the deepest's special alone.
    let next = null;
    for (let index = this.specialsDone; index < specials.length; index++) if (share < specials[index].below) next = index;
    if (next !== null) {
      this.specialsDone = next + 1;
      this.startSpecial(boss, specials[next].slams, context);
      return;
    }
    if (share < enrageBelow) this.enrage(boss, context);
  }

  // --- the special -----------------------------------------------------------------------
  startSpecial(boss, slams, context) {
    this.phase = "special";
    const shares = Array.from({ length: slams }, (_, index) => Math.floor(jelliesPerSpecial / slams) + (index < jelliesPerSpecial % slams ? 1 : 0));
    this.special = { slams, startedAt: context.tick };
    this.slam(shares[0], context);
    for (let index = 1; index < slams; index++) {
      this.later(index * slamEvery, (ctx) => this.slam(shares[index], ctx));
    }
    const last = (slams - 1) * slamEvery;
    this.later(last + jelliesAfterLastSlam, (ctx) => this.raiseJellies(ctx));
    this.later(last + walkAfterLastSlam, (ctx) => {
      if (this.phase !== "special") return;
      this.special = null;
      this.phase = "walking";
      this.nextAt = Math.max(this.nextAt, ctx.tick);
      this.nextStepAt = ctx.tick;
      // inferred (no recording crossed one in a special): a hit taken in the special past the next threshold gives its
      // special, or his enrage, as he walks again.
      const boss = this.boss(ctx.world);
      if (boss?.alive) this.checkThresholds(boss, ctx);
    });
  }
  slam(share, context) {
    const boss = this.boss(context.world);
    const player = context.world.getPlayer();
    if (!boss?.alive || this.bossDead) return;
    faceActorToward(boss, player);
    this.visual(context, { animations: [[bossActorId, "slam"]] });
    this.later(slamHitTicks, (ctx) => {
      const dreadnoth = this.boss(ctx.world);
      if (!dreadnoth?.alive || this.bossDead) return;
      const you = ctx.world.getPlayer();
      this.hurt("Slam", [0, slamMax], "melee");
      ctx.tickEvents.emit({ type: "dreadnoth_struck", by: "slam" }); // its sound on the player (audio.js)
      this.formPools(dreadnoth, slamPools, ctx);
      // The three projectiles, at the player; their blobs fall where they land.
      this.visual(ctx, {
        projectiles: gelFlights.map(([start, end]) => ({
          spotAnimId: spotAnims.gel, sourcePosition: fromMiddle(dreadnoth.position), target: buildActorVisualTarget(you),
          startDelayCycles: start, endDelayCycles: end, slope: 25, startOffset: 200, startHeight: 450, endHeight: 30, // OBS (REC)
        })),
      });
      ctx.tickEvents.emit({ type: "dreadnoth_gel", tile: centreOf(dreadnoth.position) }); // its sound (audio.js)
      // The slam's blobs, shared among its three projectiles as each lands (OBS (REC): 3, 4 and 5 a tick for 4 players).
      const landing = { first: null };
      gelHitTicks.forEach((at, index) => this.later(at - slamHitTicks, (hit) => {
        if (this.bossDead) return;
        this.hurt("Gelatinous projectile", [0, gelMax], "range");
        hit.tickEvents.emit({ type: "dreadnoth_struck", by: "gel" });
        const count = Math.floor(share / gelHitTicks.length) + (index < share % gelHitTicks.length ? 1 : 0);
        this.fallBlobs(landing, count, hit);
      }));
    });
  }
  // OBS (REC, nWRWLS ticks 627 to 629): a projectile lands on the player's tile and its blob falls there (graphic 4210,
  // with the splash 1576); the slam's further blobs hop off that first one (projectile 4210, flat, 30 cycles) to a tile
  // near it and land as the hop ends, with their splash. OBS (REC, 106 blobs): on the player's tile or one beside it
  // (89), the rest 2 tiles off; never two on a tile.
  fallBlobs(landing, count, context) {
    const boss = this.boss(context.world);
    const player = context.world.getPlayer();
    const taken = new Set(this.blobs.map(({ tile }) => key(tile)));
    const open = (tile) => !taken.has(key(tile)) && isArenaFootprintWalkable(tile, 1) && !(boss && within(boss.position, bossSize, tile));
    const near = (around) => {
      for (const reach of [0, 1, 2]) {
        const tiles = [];
        for (let dx = -reach; dx <= reach; dx++) for (let dy = -reach; dy <= reach; dy++) {
          const candidate = [around[0] + dx, around[1] + dy];
          if (Math.max(Math.abs(dx), Math.abs(dy)) === reach && open(candidate)) tiles.push(candidate);
        }
        if (tiles.length > 0) return this.pick(tiles);
      }
      return null;
    };
    for (let placed = 0; placed < count; placed++) {
      const hop = landing.first !== null;
      const at = hop ? this.hopTile(landing.first, open) : near(player.position);
      if (!at) return;
      taken.add(key(at));
      this.blobs.push({ tile: at, fellAt: context.tick });
      const delay = hop ? blobHopCycles : 0;
      this.visual(context, {
        graphics: [onTile(spotAnims.blob, at, delay), onTile(spotAnims.splash, at, delay)],
        projectiles: hop ? [{ spotAnimId: spotAnims.blob, sourcePosition: [landing.first[0] + 0.5, landing.first[1] + 0.5], target: { kind: "tile", position: [...at] }, startDelayCycles: 0, endDelayCycles: blobHopCycles, slope: 0, startOffset: 0, startHeight: 0, endHeight: 0 }] : [],
      });
      if (!hop) landing.first = at;
    }
  }
  // A hop: a free tile beside the first blob, else 2 tiles off.
  hopTile(from, open) {
    for (const reach of [1, 2]) {
      const tiles = [];
      for (let dx = -reach; dx <= reach; dx++) for (let dy = -reach; dy <= reach; dy++) {
        const candidate = [from[0] + dx, from[1] + dy];
        if (Math.max(Math.abs(dx), Math.abs(dy)) === reach && open(candidate)) tiles.push(candidate);
      }
      if (tiles.length > 0) return this.pick(tiles);
    }
    return null;
  }
  // OBS (REC): a blob's graphic is sent again every tick until its Jelly rises (those that fell this tick have theirs).
  dropBlobs(context) {
    const fallen = this.blobs.filter(({ fellAt }) => fellAt < context.tick);
    if (fallen.length === 0) return;
    this.visual(context, { graphics: fallen.map(({ tile }) => onTile(spotAnims.blob, tile)) });
  }
  raiseJellies(context) {
    const blobs = this.blobs;
    this.blobs = [];
    if (this.bossDead) return;
    for (const { tile } of blobs) this.spawnJelly(tile, jellyHitpoints, "spawn", context);
    if (blobs.length > 0) context.tickEvents.emit({ type: "dreadnoth_jellies" }); // its sound (audio.js)
  }
  spawnJelly(tile, hp, clipId, context) {
    const id = `dreadnoth-jelly-${++this.jellyCount}`;
    context.spawnNpc(jellyDefinition.createActor(
      {
        id, kind: "npc", role: "minion", npcTypeId: npcTypeIds.jelly, archetypeId: "dreadnoth-jelly", size: 1, alive: true,
        position: [...tile], previousPosition: [...tile], facing: 0, history: new Map(), spawnTick: context.tick, risesAt: context.tick + jellyRiseTicks[clipId],
        // They share tiles and walk under him (OBS (REC, 4 kills): two or more risen Jellies on a tile on 310 of 412
        // ticks, up to 12 on one; one under him on 23 ticks).
        passThruNpcs: true, blocksNpcMovement: false,
        vitals: { hp, maxHp: jellyHitpoints },
        formulaStats: jellyStats(),
        combat: { attackSpeed: jellyAttackSpeed, attackRange: 1, attackStyle: "melee", nextActionTick: context.tick + jellyFirstAttack, targetId: "player", lastAttackTick: null, animations: { ...animations } },
      },
      {},
    ));
    const jelly = context.world.getNpc(id);
    if (jelly) faceActorToward(jelly, context.world.getPlayer());
    this.visual(context, { animations: [[id, clipId]] });
    return id;
  }
  jellyTurn(jelly, context) {
    const none = { environmentalDamages: [] };
    const player = context.world.getPlayer();
    if (!jelly.alive || !player.alive || context.tick < jelly.combat.nextActionTick) return none;
    // OBS (REC, 431 of 431 attacks in two kills): from a tile beside its target, not diagonally.
    if (Math.abs(jelly.position[0] - player.position[0]) + Math.abs(jelly.position[1] - player.position[1]) !== 1) return none;
    const attack = rollNpcAttack({
      attacker: jelly, target: player,
      plan: { formulaStyle: "melee_crush", damageType: "melee", attackKind: "melee_crush", maxHit: jellyMax, impactDelayTicks: 0, sourceDeathPolicy: "cancel-before-impact" },
      random: this.random,
    });
    if (!attack) return none;
    emitInfernoNpcAttack(context, { actor: jelly, target: player, clipId: "attack", kind: "dreadnoth_jelly", impactDelayTicks: 0 });
    jelly.combat.lastAttackTick = context.tick;
    jelly.combat.nextActionTick = context.tick + jellyAttackSpeed;
    return { environmentalDamages: [], npcAttacks: [attack] };
  }

  // --- pools -------------------------------------------------------------------------------
  // OBS (REC): new pools of a slam or a landing on tiles under him or beside him, a tile at most once.
  formPools(boss, draws, context) {
    for (let draw = 0; draw < draws; draw++) {
      const tile = [boss.position[0] - 1 + Math.floor(this.random() * (bossSize + 2)), boss.position[1] - 1 + Math.floor(this.random() * (bossSize + 2))];
      this.formPool(tile, context);
    }
  }
  formPool(tile, context) {
    if (this.pools.has(key(tile)) || !isArenaFootprintWalkable(tile, 1)) return;
    this.pools.add(key(tile));
    this.visual(context, { graphics: [onTile(spotAnims.splash, tile)] }); // OBS (REC): as each forms
    context.tickEvents.emit({ type: "dreadnoth_pool", tile: [...tile] }); // its sound (audio.js)
  }
  // A player in a pool as the tick begins (OBS (REC): the hit the tick after he stood in it).
  hurtInPools(context) {
    const player = context.world.getPlayer();
    if (player.alive && this.pools.has(key(player.position))) this.hurt("Pool", poolDamage);
  }

  // --- the enrage --------------------------------------------------------------------------
  enrage(boss, context) {
    this.phase = "enraged";
    this.enragedAt = context.tick;
    this.nextJumpAt = context.tick + firstJumpTicks;
    context.tickEvents.emit({ type: "overhead_text", anchor: { kind: "actor", actorId: bossActorId }, overheadText: enrageLine, overheadCycle: 3 });
  }
  // OBS (REC, 25 jumps): he lands with the player under the middle of him (where the player stood as the tick before
  // ended), his south-west tile kept on the floor (24 of 25, the other a tile off). More than 5 tiles off on a side
  // (8 of them): 5 along the longer side and none along the other, when the other was a third of it or less (7 of
  // 7: from 1 by 6 to 3 by 9), and 5 along both when it was 5 by 7 (1 of 1). inferred from those: 5 tiles in the
  // nearest of the eight directions.
  landingFor(boss, target) {
    const want = [clampSouthWest(target[0] - (bossSize >> 1)), clampSouthWest(target[1] - (bossSize >> 1))];
    const dx = want[0] - boss.position[0];
    const dy = want[1] - boss.position[1];
    const [long, short] = [Math.max(Math.abs(dx), Math.abs(dy)), Math.min(Math.abs(dx), Math.abs(dy))];
    if (long <= jumpReach) return want;
    const diagonal = short > long * Math.tan(Math.PI / 8);
    const stepX = diagonal || Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) * jumpReach : 0;
    const stepY = diagonal || Math.abs(dy) > Math.abs(dx) ? Math.sign(dy) * jumpReach : 0;
    return [clampSouthWest(boss.position[0] + stepX), clampSouthWest(boss.position[1] + stepY)];
  }
  jump(boss, context) {
    this.nextJumpAt = context.tick + jumpEvery;
    const player = context.world.getPlayer();
    if (!player.alive) return;
    const from = [...boss.position];
    // The room's corners are walls: a landing on one is moved a tile off it (inferred).
    const wanted = this.landingFor(boss, player.position);
    const to = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]
      .map(([dx, dy]) => [wanted[0] + dx, wanted[1] + dy])
      .find((tile) => isArenaFootprintWalkable(tile, bossSize)) ?? from;
    faceActorToward(boss, player);
    this.visual(context, { animations: [[bossActorId, "jump"]] });
    // inferred (not recorded): bound or frozen, he jumps all the same.
    // OBS (REC, nWRWLS tick 871): the game has his tile at the landing from the jump's tick, and the client glides him
    // there over 3 ticks, an even third a tick, to land on the slam's tick. Here he is moved a third of the way a tick
    // (the scene draws each step over its tick), the last on the tick before the slam.
    if (!sameTile(from, to)) {
      for (let step = 1; step <= landingTicks; step++) {
        const leap = (ctx) => {
          const dreadnoth = this.boss(ctx.world);
          if (!dreadnoth?.alive || this.bossDead) return;
          const at = [Math.round(from[0] + ((to[0] - from[0]) * step) / landingTicks), Math.round(from[1] + ((to[1] - from[1]) * step) / landingTicks)];
          dreadnoth.previousPosition = [...dreadnoth.position];
          dreadnoth.position = step === landingTicks || isArenaFootprintWalkable(at, bossSize) ? at : [...dreadnoth.position];
        };
        if (step === 1) leap(context);
        else this.later(step - 1, leap);
      }
    }
    this.later(landingTicks, (ctx) => this.land(ctx));
  }
  land(context) {
    const boss = this.boss(context.world);
    if (!boss?.alive || this.bossDead) return;
    const player = context.world.getPlayer();
    // A player under him as the tick begins is crushed, in place of the slam (OBS (REC, nWRWLS tick 850 and AuxPIu tick
    // 3262): one hit of 30 or 29, and no other, on a player under him the tick before).
    if (within(boss.position, bossSize, player.position)) {
      this.hurt("Crushed", this.randomInt(crushedDamage));
      healNpc(boss, this.randomInt(crushedHeal), context.tickEvents);
    } else {
      this.hurt("Slam", [0, landingMax], "melee");
    }
    // WIKI: a Jelly he lands on is absorbed, healing him its hitpoints. inferred: it leaves no pool.
    for (const jelly of this.jellies(context.world)) {
      if (!jelly.alive || !within(boss.position, bossSize, jelly.position)) continue;
      healNpc(boss, jelly.vitals.hp, context.tickEvents);
      context.despawnNpc(jelly.id);
    }
    this.formPools(boss, landingPools, context);
    const tile = [...player.position];
    this.visual(context, {
      projectiles: [
        { spotAnimId: spotAnims.gel, sourcePosition: fromMiddle(boss.position), target: buildActorVisualTarget(player), startDelayCycles: shotFlight[0], endDelayCycles: shotFlight[1], slope: 25, startOffset: 200, startHeight: 450, endHeight: 30 }, // OBS (REC)
        { spotAnimId: spotAnims.poolShot, sourcePosition: fromMiddle(boss.position), target: { kind: "tile", position: tile }, startDelayCycles: poolShotFlight[0], endDelayCycles: poolShotFlight[1], slope: 30, startOffset: 0, startHeight: 650, endHeight: 60 }, // OBS (REC)
      ],
    });
    context.tickEvents.emit({ type: "dreadnoth_gel", tile: centreOf(boss.position) });
    context.tickEvents.emit({ type: "dreadnoth_pool_shot", tile });
    this.later(shotHitTicks, () => {
      if (!this.bossDead) this.hurt("Gelatinous projectile", [0, shotMax], "range");
    });
    this.later(poolShotTicks, (ctx) => this.formPool(tile, ctx));
  }

  // --- his stats -----------------------------------------------------------------------------
  holdOffensiveFloor(boss) {
    const levels = boss.formulaStats?.levels;
    if (!levels) return;
    for (const stat of ["attack", "strength", "ranged", "magic"]) {
      const floor = Math.ceil(baseLevels[stat] * offensiveFloorShare);
      if (levels[stat] < floor) levels[stat] = floor;
    }
  }

  // --- deaths ----------------------------------------------------------------------------------
  getEngineRules() {
    return {
      // The Jelly's prayer drain through Protect from Melee (WIKI: like the Tz-Kih's). inferred: none from a hit that
      // is not blocked (the Tz-Kih's drains then too; OBS (REC): one such hit on the recorder, which does not show).
      onPlayerDamageTaken: (hit) => (hit.sourceNpcTypeId === npcTypeIds.jelly && hit.prayedCorrectly ? { prayerPointsDelta: -jellyPrayerDrain } : undefined),
      // His enrage on the tick of the hit that takes him below 25% (OBS (REC, 4 of 4): "*glub glub*" with the hitsplat
      // that took his bar from 24 to 23 of 90), not a tick later as the hazards would see it. His specials still come a
      // tick after theirs (OBS: the slam the tick after, 8 of 9).
      playerDamageOnNpc: (damage, { target }) => {
        if (target?.id !== bossActorId || this.phase !== "walking" || this.specialsDone < specials.length || !this.context) return damage;
        const left = target.vitals.hp - damage;
        if (left > 0 && left < target.vitals.maxHp * enrageBelow) this.enrage(target, this.context);
        return damage;
      },
    };
  }
  onNpcDefeated(defeat, context, completionOwnership) {
    if (defeat.npcId === bossActorId) {
      this.bossDead = true;
      this.phase = "dead";
      // inferred (no recording has him die in a special, or with a projectile in the air): the blobs that have
      // fallen are gone with him, and what he had thrown does nothing.
      this.tasks = [];
      this.pending = [];
      this.blobs = [];
      this.special = null;
      const boss = this.boss(context.world);
      const footprint = boss ? [...boss.position] : [...bossStart];
      this.later(deathJelliesTicks, (ctx) => {
        const tiles = [];
        for (let dx = 0; dx < bossSize; dx++) for (let dy = 0; dy < bossSize; dy++) tiles.push([footprint[0] + dx, footprint[1] + dy]);
        for (let count = 0; count < deathJellies && tiles.length > 0; count++) {
          const tile = tiles.splice(Math.floor(this.random() * tiles.length), 1)[0];
          this.spawnJelly(tile, deathJellyHitpoints, "rise", ctx);
        }
        this.deathJelliesRisen = true;
      });
      this.later(bossGoneTicks, (ctx) => {
        if (ctx.world.getNpc(bossActorId)) ctx.despawnNpc(bossActorId);
      });
      this.completionOwnership = completionOwnership;
      return;
    }
    const jelly = context.world.getNpc(defeat.npcId);
    if (jelly?.archetypeId !== "dreadnoth-jelly") return;
    // OBS (REC, 96 of 127): a pool where it died (the rest died on a pool already), on the tick of the killing hit, before
    // its death animation: on the tick its bar shows 0 (68 of 110), else a tick or two before it (26), the bar showing
    // late.
    this.formPool(jelly.position, context);
    if (!this.bossDead || this.outcome.phase !== "active" || this.completionOwnership !== "encounter-owned") return;
    // The room is won with him and every Jelly dead (WIKI); those left at his death rise 3 ticks after it.
    if (!this.deathJelliesRisen || this.jellies(context.world).some((other) => other.alive && other.id !== defeat.npcId)) return;
    const jellyIds = Array.from({ length: this.jellyCount }, (_, index) => `dreadnoth-jelly-${index + 1}`);
    this.outcome = { phase: "resolving", decisiveTick: defeat.tick, completionTick: defeat.tick + victoryTicks, primaryActorId: bossActorId, completionActorIds: [bossActorId, ...jellyIds] };
  }
  getOutcome() {
    return this.outcome;
  }
  // The replay's auto markers (client/replay/markers.js).
  getAutoMarkers() {
    if (this.phase === "enraged") return [{ id: "enrage", label: "enrage" }];
    return this.phase === "special" ? [{ id: `special-${this.specialsDone}`, label: `special ${this.specialsDone}` }] : [];
  }
  // The scene draws the pools from this (presentation.js); a script reads what is coming
  // (tools/determinism/scenarios/dreadnoth.mjs).
  getSnapshot() {
    return {
      kind: this.kind,
      state: {
        phase: this.phase,
        specialsDone: this.specialsDone,
        nextJumpAt: this.nextJumpAt,
        pools: [...this.pools].map((tile) => tile.split(",").map(Number)),
        blobs: this.blobs.map(({ tile }) => [...tile]),
      },
      visuals: {},
    };
  }
  getNpcDamageSourceLabel(npcId) {
    return npcId === bossActorId ? "Dreadnoth the Jellied" : "Jelly";
  }
  getNpcDefinitions() {
    return this.definitions;
  }
  processNpcTick(npc, context) {
    return this.definitions.tick(npc, { ...context, random: this.random });
  }
}

export const dreadnothDefinition = {
  kind: dreadnothKind,
  factory: () => new DreadnothEncounter(),
  descriptor: {
    kind: dreadnothKind,
    displayName: "Dreadnoth the Jellied",
    description: "A boss of The Fractured Archive's third room. Keep him off you, block his slams and projectiles, clear his Jellies, and dodge his jumps below a quarter.",
    mapSquare: dreadnothMapSquare,
    playerStart,
    loadsMapLocs: true,
    collision: { mode: "auto", seed: playerStart },
    victory: { title: "VICTORY", narrative: "DREADNOTH THE JELLIED DEFEATED", accent: "gold" },
    isWorkInProgress: true,
    loadouts: dreadnothLoadouts,
  },
  controls: {
    defaultMechanicsConfig: { [startEnragedKey]: false },
    mechanicsToggles: [{ key: startEnragedKey, label: "Start enraged", setup: true }],
    debugActions: [],
  },
};
export { dreadnothDefinition as definition };
export const order = 88;
