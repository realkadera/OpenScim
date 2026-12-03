// Verzik Vitur (https://oldschool.runescape.wiki/w/Verzik_Vitur), the last room of the Theatre of Blood, in
// Normal Mode, for one player or two.
//
// Phase 1: she sits on her throne behind a shield that caps every hitsplat (10 melee, 3 ranged or magic) but the
// Dawnbringer's. Every 14 ticks she fires at each player in the open and at each pillar that hides one; a pillar
// that has taken enough collapses on whoever stands by it.
// Phase 2: she hangs in the middle of the room and attacks every 4 ticks: an urn at each player's tile, four
// times, then a ball of lightning that bounces between the players (through her, if she is between them). She
// opens with a wave of nylocas that walk to a player and burst, and a purple projectile that becomes a Nylocas
// Athanatos, which heals her until it is killed or poisoned. At 35% two Nylocas Matomenos come, and she casts a
// blood spell that heals her.
// Phase 3: she walks after one player and attacks every 7 ticks, a magic or ranged projectile at every player, or
// a melee swing at whoever stands by her. After every four attacks comes a special, in a fixed order: nylocas,
// webs, the yellow pools, the green ball. At 20% she enrages: an attack every 5 ticks and a tornado after each
// player.
//
// Sources: WIKI Verzik Vitur and Theatre of Blood/Strategies (the hitpoints, max hits and rules of Normal Mode);
// TABLE the stats (client/data/monsters.js, 8370 to 8385); CACHE the ids (ids.js); OBS the one recording there is
// of the room (ids.js: Entry Mode, three players), which gives the ticks, the tiles and the order of things. A
// number no source gives says "inferred".
import { getMonsterFormulaStats, getMonsterHitpoints } from "../../engine/monsterStats.js";
import { createSeededRandom } from "../../engine/random.js";
import { getArenaDefaultWalkable, isArenaTileWalkable, setArenaConfig } from "../../engine/arena.js";
import { isCorrectProtectionPrayer } from "../../engine/damage.js";
import { isNpcBoundAtTick } from "../../engine/npcState.js";
import { CollisionFlag, createCollisionMap } from "../../engine/collision.js";
import { hasLineOfSight } from "../../engine/attackRange.js";
import { getEquipmentDefinition } from "../../data/equipment.js";
import { rollNpcAttack } from "../shared/npcAttack.js";
import { buildActorVisualTarget, faceActorToward, healNpc } from "../shared/npcHelpers.js";
import { getNpcPursuitMoves } from "../shared/npcMovement.js";
import { emitInfernoVisual } from "../inferno/events.js";
import { npcTypeIds, sizes, spotAnims, sounds, mapSquare, floor, tiles, sameTile, edgeDistance, chebyshev, centreOf } from "./ids.js";
import { verzikLoadouts } from "./loadouts.js";
import { verzikCombatAchievements } from "./combatAchievements.js";

export const verzikKind = "verzik";
export const verzikMapSquare = mapSquare;
// One boss actor at a time: each phase's form is an actor of its own, as its size and stats are.
export const actorIds = { phase1: "verzik-p1", leaving: "verzik-leaving", phase2: "verzik-p2", rising: "verzik-rising", phase3: "verzik-p3" };
export const startPhaseKey = "verzikStartPhase";
export const startPhases = ["p1", "p2", "p3"];
export const dawnbringerId = 22516;
const insulatedBootsId = 7159;

// WIKI (Theatre of Blood): the bosses' hitpoints are for five players; with one to three they have 75%.
const hitpointsShare = 0.75;
const scaled = (npcTypeId) => Math.floor(getMonsterHitpoints(npcTypeId) * hitpointsShare); // TABLE 2000, 3500, 3500

const p1 = {
  firstAttack: 20, // OBS: attackable on tick 46 of the room, her first projectile on 66
  everyTicks: 14, // WIKI, OBS (66, 80)
  windupTicks: 2, // OBS: her sequence 2 ticks before the projectile
  hitTicks: 1, // OBS: the hitsplat the tick after the projectile leaves
  pillarFlightCycles: 110, // OBS
  playerFlightCycles: 50, // OBS
  maxHit: 137, // WIKI
  prayedShare: 0.5, // WIKI: Protect from Magic, on before the projectile is launched, halves it
  pulsate: [75, 150], // WIKI, OBS
  meleeCap: 10, // WIKI (Mod Ash): the shield caps a melee hitsplat at 10
  otherCap: 3, // WIKI: a ranged or magic one at 3
  pillarHitpoints: 185, // OBS: the hitpoints in the pillar's definition as the recorder read it
  // inferred: a pillar takes what a player in the open would, unprayed. WIKI: it collapses "after several attacks".
  pillarCollapseTicks: 4, // OBS: the collapsing pillar (8377) becomes its rubble (8378) 4 ticks on
  pillarGoneTicks: 6, // OBS: and is gone 2 ticks after
  collapseMaxHit: 70, // WIKI: "up to 70 damage ... to anyone next to them"
  // WIKI: "pushing them a few tiles away and stunning them". inferred: how far and how long, as her slam's.
  collapseKnockback: 3,
  collapseStunTicks: 5,
  // OBS, from the tick her shield breaks: her leaving form 4 ticks on, as the pillars start to fall; the Dawnbringer
  // "falls apart" 7 ticks on; she is in the middle, in phase 2's form, 17 ticks on, and attacks 3 ticks after.
  leaveTicks: 4,
  staffGoneTicks: 7,
  phase2Ticks: 17,
};
const p2 = {
  firstAttack: 3, // OBS: the form on 108, the first attack on 111
  everyTicks: 4, // WIKI, OBS
  bombsBetweenLightning: 4, // WIKI "every five attacks"; OBS: four urns, then the ball, five times over
  bombFlightTicks: 2, // OBS: 60 cycles for 55 of the urns; the first few after a wave of nylocas took 3 to 5 (not modelled)
  bombMaxHit: 44, // WIKI
  bombPrayedShare: 0.5, // WIKI: Protect from Missiles as it lands
  // WIKI: with a player in melee range "there is a very high chance for her to do a body slam instead". OBS (Entry
  // Mode): none in 60 attacks with a player beside her. inferred: the chance.
  slamChance: 0.9,
  slamMaxHit: 45, // WIKI: rolls against crush defence; Protect from Melee does nothing
  slamKnockback: 3, // WIKI
  slamStunTicks: 5, // WIKI "3 seconds"
  stompMaxHit: 82, // WIKI: under her, always a hit
  lightningFlightTicks: 2, // OBS: 60 cycles to the first player
  lightningBounces: 4, // WIKI
  lightningMaxHit: 48, // WIKI: with no one to bounce to, or on the fourth bounce
  lightningInsulatedMaxHit: 25, // WIKI: wearing insulated boots
  // inferred: OBS has 4 to 6 on each player it passed in Entry Mode, whose full hit is 16 to Normal's 48.
  lightningBounceHit: [12, 18],
  lightningOnHer: [15, 20], // WIKI (Mod Ash)
  // OBS: the first wave with her first attack, the second in the slot after the fifth ball. WIKI: "after every third
  // lightning ball, there is a 25% chance". inferred, to fit both: from the third ball on, 25% after each.
  resummonFromBall: 3,
  resummonChance: 0.25,
  purpleFlightTicks: [15, 6], // OBS: 450 cycles the first, 180 the second
  purpleMaxHit: 78, // WIKI: on its tile as it lands
  athanatosFirstHeal: 1, // OBS: lands 126, heals from 127
  athanatosHealEvery: 4, // OBS
  athanatosHeal: [9, 10], // WIKI
  athanatosBurst: 70, // WIKI: poisoned, it deals "up to 70 damage on her"
  athanatosDeathTicks: 1, // OBS: its death sequence the tick after its last projectile
  athanatosGoneTicks: 3, // OBS: gone 2 ticks after that
  nylocasWaitTicks: 4, // inferred: OBS they reach a player 10 to 16 ticks after they come in
  nylocasLifeTicks: 25, // WIKI: "~15 seconds of movement"
  nylocasMaxHit: 46, // WIKI (Strategies); the monster page says 63
  nylocasFarMaxHit: 8, // WIKI: "up to 8 if three tiles away"
  nylocasGoneTicks: 3, // OBS: gone 3 ticks after it bursts
  redsShare: 0.35, // WIKI
  redsPauseTicks: 12, // OBS: 259 to 271, 311 to 323
  redsHealTicks: 5, // WIKI: "During the first three seconds after she summons them, any damage inflicted will heal her"
  redsAgainTicks: 52, // OBS: 259 and 311
  redsAbsorbTicks: 50, // inferred: WIKI "she will kill off if they persist too long", healed by what they have left
  bloodChance: 0.75, // WIKI (Mod Ash); OBS 15 of 18 after the reds
  bloodMaxHit: 45, // WIKI: everyone within a tile of its target; Protect from Magic stops it
  bloodFlightTicks: 2, // OBS
  bloodHealShare: 0.5, // WIKI: half of what it dealt, counting a prayed hit as half its roll
  // OBS, from her death in phase 2: the changing form 2 ticks on, phase 3's 6 ticks on, its first attack 12 on.
  riseTicks: 2,
  phase3Ticks: 6,
  phase3FirstAttack: 12,
};
const p3 = {
  everyTicks: 7, // WIKI, OBS
  enragedEveryTicks: 5, // WIKI, OBS
  autosBetweenSpecials: 4, // WIKI, OBS
  specials: ["nylocas", "webs", "yellows", "greenBall"], // WIKI, OBS: in this order
  maxHit: 33, // WIKI
  enragedMaxHit: 34, // WIKI
  prayedShare: 0.5, // WIKI
  meleeMaxHit: 63, // WIKI: everyone beside her, no prayer
  meleeChance: 0.5, // inferred: WIKI "there is a chance"; OBS 3 swings in 24 attacks
  // OBS: a projectile's flight in cycles is about this plus 15 a tile (107 at 3 tiles, 122 at 4, 152 at 6).
  magicFlightBase: 62,
  rangedFlightBase: 53,
  aggroTicks: 17, // WIKI: "more than 10 seconds" out of melee distance
  // OBS, from the special's slot: she is immune and walks to the middle, throws from 8 ticks on, three a tick for 28
  // ticks, and attacks again 45 on.
  websThrowFrom: 8,
  websThrowTicks: 28,
  websNextAttack: 45,
  websPerTick: 3,
  webLifeTicks: 14, // OBS: each web's object 14 ticks
  webHitpoints: 10, // WIKI
  webSnapMaxHit: 50, // inferred: WIKI "the web will snap, dealing high damage"
  yellowsBlastTicks: 14, // OBS: 506 to 520
  yellowsNextAttack: 21, // OBS; WIKI "7 ticks between the end of this special attack and Verzik's next auto-attack"
  yellowsMaxHit: 80, // WIKI
  greenBallFlightTicks: 8, // OBS: 555 to 563
  greenBallNextAttack: 12, // OBS
  greenBallShare: 0.75, // WIKI: 75% of the Hitpoints level, 74 at 99
  enrageShare: 0.2, // WIKI
  tornadoShare: 0.5, // WIKI: half the player's current hitpoints
  tornadoMinimum: 5, // WIKI
  tornadoHealTimes: 3, // WIKI
  tornadoAgainTicks: 16, // WIKI
  deathTicks: 8, // OBS: dying 636, gone 644
};

const defaultMechanics = { [startPhaseKey]: "p1" };
const rollBetween = (random, [low, high]) => low + Math.floor(random() * (high - low + 1));
const pick = (random, list) => list[Math.floor(random() * list.length)];
const key = ([x, y]) => `${x},${y}`;
// The tiles of the straight line between two tiles, both ends included.
function lineTiles(from, to) {
  const steps = Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])) * 2;
  const line = [];
  for (let i = 0; i <= steps; i++) {
    const tile = [Math.round(from[0] + ((to[0] - from[0]) * i) / (steps || 1)), Math.round(from[1] + ((to[1] - from[1]) * i) / (steps || 1))];
    if (!line.length || !sameTile(line[line.length - 1], tile)) line.push(tile);
  }
  return line;
}
const inFootprint = (position, size, [x, y]) => x >= position[0] && x < position[0] + size && y >= position[1] && y < position[1] + size;
const lineCrosses = (from, to, position, size) => lineTiles(from, to).some((tile) => inFootprint(position, size, tile));
// A weapon that poisons or envenoms (WIKI: what bursts the Nylocas Athanatos), by its name in the item table.
const poisons = (itemId) => /\((p|p\+|p\+\+|kp)\)|toxic|serpentine|swamp|venom/i.test(getEquipmentDefinition(itemId)?.name ?? "");

export class VerzikEncounter {
  kind = verzikKind;
  runStartMechanicsKeys = [startPhaseKey];
  constructor() {
    this.startPhase = "p1";
    this.arenaSet = false;
    this.reset();
  }
  reset(seeds) {
    this.seed = seeds?.encounterSeed ?? Math.floor(Math.random() * 2 ** 32);
    this.startRun();
  }
  startRun() {
    this.random = createSeededRandom(this.seed);
    this.outcome = { phase: "active" };
    this.now = 0;
    this.context = null;
    this.tasks = [];
    this.pending = [];
    this.nextId = 0;
    this.phase = this.startPhase; // "p1" | "leaving" | "p2" | "rising" | "p3" | "dead"
    this.nextAttackAt = this.startPhase === "p1" ? p1.firstAttack : this.startPhase === "p2" ? p2.firstAttack : p2.phase3FirstAttack - p2.phase3Ticks;
    this.pillars = new Map(tiles.pillars.map((position, index) => [`verzik-pillar-${index}`, { position, standing: this.startPhase === "p1" }]));
    this.held = new Map(); // a player's id -> { until, web? }: stunned, or bound in a web
    // Phase 2.
    this.summoned = this.startPhase !== "p2" ? true : false;
    this.summons = 0;
    this.resummon = false;
    this.bombs = 0;
    this.balls = 0;
    this.redsAt = null;
    this.nylocas = new Map(); // actor id -> { targetId, moveFrom, dieAt, burstAt }
    this.athanatos = null; // { id, nextHealAt }
    this.matomenos = new Map(); // actor id -> absorb tick
    // Phase 3.
    this.tankId = null;
    this.tankAwaySince = null;
    this.autos = 0;
    this.specialIndex = 0;
    this.special = null; // { name, startedAt, ... } while one runs
    this.enraged = false;
    this.webs = new Map(); // "x,y" -> { id, position, until }
    this.pools = []; // the yellow pools' tiles
    this.tornadoes = new Map(); // actor id -> the player's id
    this.nylocasFrozen = false; // a nylocas was frozen (combatAchievements.js: Pop It)
    this.forced = { special: null, reds: false, enrage: false }; // the practice actions' requests, taken at her next attack
    this.unprayedAutos = 0; // phase 3's magic and ranged attacks that hit a player off his prayer (combatAchievements.js)
    this.refreshArena();
  }
  getSeeds() {
    return { encounterSeed: this.seed };
  }
  getDefaultMechanicsConfig() {
    return { ...defaultMechanics };
  }
  getDefaultPlayerStart() {
    return [...tiles.playerStart];
  }
  getIntroConfig() {
    return null;
  }
  // The floor (ids.js), less the tiles of the pillars that stand. The map's own collision does not give it: the
  // room's floor is made of objects, on tiles the map has no ground under. A standing pillar's tiles also stop
  // projectiles, so that the engine's line of sight is the game's: a player behind a pillar cannot attack her from
  // there (he walks to where he sees her), as her blast cannot reach him.
  getArenaConfig() {
    const closed = [...this.pillars.values()].filter((pillar) => pillar.standing).flatMap(({ position }) => footprintTiles(position, sizes.pillar));
    const closedKeys = new Set(closed.map(key));
    const walkableTiles = new Set();
    for (let x = floor.minX; x <= floor.maxX; x++) for (let y = floor.minY; y <= floor.maxY; y++) if (!closedKeys.has(`${x},${y}`)) walkableTiles.add(`${x},${y}`);
    const collisionMap = createCollisionMap(64, 64);
    for (const [x, y] of closed) collisionMap.flag(x, y, CollisionFlag.OBJECT | CollisionFlag.OBJECT_PROJECTILE_BLOCKER);
    return { bounds: { ...floor, width: floor.maxX - floor.minX + 1, height: floor.maxY - floor.minY + 1 }, collisionMap, walkableTiles };
  }
  refreshArena() {
    if (this.arenaSet) setArenaConfig(this.getArenaConfig(), getArenaDefaultWalkable());
  }
  configureRunStart(mechanics, context) {
    const phase = startPhases.includes(mechanics?.[startPhaseKey]) ? mechanics[startPhaseKey] : "p1";
    if (phase === this.startPhase && this.now === 0 && !context?.world) return;
    this.startPhase = phase;
    if (context?.world) this.arenaSet = true; // the engine has set the arena by now
    this.startRun();
    // The NPCs of the phase the run starts in, in place of those the engine made before it knew.
    if (!context?.world || !context.spawnNpc) return;
    for (const npc of context.world.getNpcs()) context.despawnNpc(npc.id);
    for (const npc of this.createNpcs()) context.spawnNpc(npc);
  }

  // --- the actors ---------------------------------------------------------------------
  actor({ id, role = "minion", npcTypeId, statTypeId = npcTypeId, size, position, hp, extra = {} }) {
    const formulaStats = getMonsterFormulaStats(statTypeId);
    return {
      id, kind: "npc", role, npcTypeId, archetypeId: id.replace(/-\d+$/, ""), size, alive: true,
      position: [...position], previousPosition: [...position], facing: 0, history: new Map(),
      vitals: { hp, maxHp: hp },
      ...(formulaStats ? { formulaStats: structuredClone(formulaStats) } : {}),
      combat: {
        attackSpeed: 0, attackRange: 0, attackStyle: "typeless", nextActionTick: Infinity, targetId: null, lastAttackTick: null,
        animations: { idle: null, walk: null, run: null, attack: null, death: null },
      },
      ...extra,
    };
  }
  prop(id, npcTypeId, size, position, extra = {}) {
    return this.actor({ id, npcTypeId, statTypeId: -1, size, position, hp: 1, extra: { untargetable: true, blocksNpcMovement: false, passThruNpcs: true, ...extra } });
  }
  boss(phase) {
    const form = { p1: ["phase1", npcTypeIds.phase1, sizes.phase1, tiles.phase1], p2: ["phase2", npcTypeIds.phase2, sizes.phase2, tiles.phase2], p3: ["phase3", npcTypeIds.phase3, sizes.phase3, tiles.phase3] }[phase];
    const [name, npcTypeId, size, position] = form;
    // WIKI: "Her defence cannot be lowered", and she "will absorb any Defence-draining specials": the engine keeps a
    // drain above an NPC's `defenceDrainFloor`, here her whole level.
    return this.actor({ id: actorIds[name], role: "boss", npcTypeId, size, position, hp: scaled(npcTypeId), extra: { defenceDrainFloor: getMonsterFormulaStats(npcTypeId).levels.defence, combat: {
      attackSpeed: phase === "p1" ? p1.everyTicks : phase === "p2" ? p2.everyTicks : p3.everyTicks, attackRange: phase === "p3" ? 1 : 30,
      attackStyle: "magic", nextActionTick: Infinity, targetId: "player", lastAttackTick: null,
      animations: { idle: null, walk: null, run: null, attack: null, death: null },
    } } });
  }
  createNpcs() {
    const npcs = [this.boss(this.startPhase)];
    if (this.startPhase === "p1") for (const [id, pillar] of this.pillars) npcs.push(this.pillarActor(id, pillar));
    return npcs;
  }
  pillarActor(id, pillar) {
    return this.prop(id, npcTypeIds.pillar, sizes.pillar, pillar.position, { vitals: { hp: p1.pillarHitpoints, maxHp: p1.pillarHitpoints }, blocksNpcMovement: true });
  }
  verzik(context = this.context) {
    const id = { p1: actorIds.phase1, p2: actorIds.phase2, p3: actorIds.phase3 }[this.phase];
    const npc = id ? context?.world.getNpc(id) : null;
    return npc?.alive ? npc : null;
  }

  // --- the players --------------------------------------------------------------------
  // A run with two players has `context.players`; a solo run's context has none.
  players(context = this.context) {
    return (context.players ?? [context.world.getPlayer()]).filter((player) => player?.alive);
  }
  player(id, context = this.context) {
    return this.players(context).find((player) => player.id === id) ?? null;
  }
  // Damage to one player. `attackType` other than "typeless" is judged against his prayer as it lands.
  hurt(player, source, baseDamage, attackType = "typeless", extra = {}) {
    if (!player?.alive) return;
    this.pending.push({ source, baseDamage, attackType, playerPosition: [...player.position], ...(this.context.players ? { targetPlayerId: player.id } : {}), ...extra });
  }
  flush() {
    const damages = this.pending;
    this.pending = [];
    return damages;
  }
  later(ticks, task) {
    this.tasks.push({ tick: this.now + ticks, task });
  }
  runTasks(context) {
    for (;;) {
      const index = this.tasks.findIndex((entry) => entry.tick <= this.now);
      if (index < 0) return;
      this.tasks.splice(index, 1)[0].task(context);
    }
  }
  show(context, { animations = [], projectiles = [], graphics = [] }) {
    if (animations.length || projectiles.length || graphics.length) emitInfernoVisual(context.tickEvents, { animations, projectiles, graphics });
  }
  // A sound the server sends on a tile (ids.js, `sounds`), for the audio layer (audio.js).
  sound(context, name, position, delayCycles = 0) {
    const [id, range] = sounds[name];
    emitInfernoVisual(context.tickEvents, { animations: [], projectiles: [], graphics: [], verzikSounds: [{ id, range, position: [position[0], position[1]], delayCycles }] });
  }
  clip(context, actorId, clipId) {
    this.show(context, { animations: [{ actorId, clipId, delayCycles: 0 }] });
  }
  message(context, text, color) {
    context.tickEvents.emit({ type: "game_message", kind: "game", segments: [color ? { text, color } : { text }] });
  }
  say(context, actorId, overheadText) {
    context.tickEvents.emit({ type: "overhead_text", anchor: { kind: "actor", actorId }, overheadText, overheadCycle: 5 });
  }
  onTile(spotAnimId, position, delayCycles = 0) {
    return { spotAnimId, target: { kind: "tile", position: [...position] }, height: 0, delayCycles };
  }
  onActor(spotAnimId, actor, delayCycles = 0, height = 0) {
    return { spotAnimId, target: buildActorVisualTarget(actor), height, delayCycles };
  }
  projectile(spotAnimId, from, target, cycles, { startHeight = 280, endHeight = 0, slope = 12 } = {}) {
    return { spotAnimId, sourcePosition: [from[0] + 0.5, from[1] + 0.5], target, startDelayCycles: 0, endDelayCycles: cycles, slope, startOffset: 0, startHeight, endHeight };
  }
  toTile(position) {
    return { kind: "tile", position: [...position] };
  }
  // Damage to her that is no player's hit: it leaves her at least 1 (inferred).
  wound(context, npc, amount) {
    const dealt = Math.min(amount, npc.vitals.hp - 1);
    if (dealt <= 0) return;
    npc.vitals = { ...npc.vitals, hp: npc.vitals.hp - dealt };
    context.tickEvents.emit({ type: "hitsplat_spawned", targetId: npc.id, amount: dealt, hitsplatType: "damage" });
  }
  // A walkable tile up to `tiles` away from `from`, straight away from `origin` (a knock-back).
  pushedFrom(origin, from, distance) {
    const dx = Math.sign(from[0] - origin[0]);
    const dy = Math.sign(from[1] - origin[1]);
    let tile = [...from];
    for (let i = 0; i < distance; i++) {
      const next = [tile[0] + (dx || (dy ? 0 : 1)), tile[1] + dy];
      if (!isArenaTileWalkable(next[0], next[1])) break;
      tile = next;
    }
    return tile;
  }

  // --- every tick ---------------------------------------------------------------------
  resolveHazards(context) {
    this.now = context.tick;
    this.context = context;
    this.arenaSet = true;
    this.runTasks(context);
    if (this.phase === "p2") this.tickPhase2(context);
    if (this.phase === "p3") this.tickPhase3(context);
    for (const [id, hold] of this.held) if (this.now >= hold.until || !this.player(id)) this.held.delete(id);
    return this.flush();
  }
  processNpcTick(npc, context) {
    this.now = context.tick;
    this.context = context;
    if (this.outcome.phase === "active" && npc.alive && npc.id === this.verzik(context)?.id && this.players(context).length) {
      if (this.phase === "p1") this.turnPhase1(npc, context);
      else if (this.phase === "p2") this.turnPhase2(npc, context);
      else if (this.phase === "p3") this.turnPhase3(npc, context);
    }
    return { environmentalDamages: this.flush(), npcAttacks: [] };
  }
  processPostTick(context) {
    this.context = context;
    if (this.outcome.phase === "resolving" && context.tick >= this.outcome.completionTick) this.outcome = { ...this.outcome, phase: "victory" };
    return this.flush();
  }
  moveNpc(npc, context) {
    this.context = context;
    if (this.nylocas.has(npc.id)) return this.nylocasStep(npc, context);
    if (this.tornadoes.has(npc.id)) return this.stepToward(npc, this.player(this.tornadoes.get(npc.id), context)?.position);
    if (npc.id !== actorIds.phase3 || !npc.alive || this.phase !== "p3") return [];
    if (this.special?.name === "webs") return this.stepToward(npc, this.now < this.special.startedAt + p3.websThrowFrom ? tiles.webs : null, 2);
    if (this.special?.name === "yellows") return [];
    const tank = this.player(this.tankId, context);
    if (!tank) return [];
    npc.combat.targetId = tank.id;
    // With a player under her she steps off him, a way drawn from the encounter's own generator.
    return getNpcPursuitMoves(npc, { ...context, random: this.random });
  }
  // One step (or `speed`) straight toward a tile, through anything: the nylocas, the tornadoes, her walk to the middle.
  stepToward(npc, tile, speed = 1) {
    if (!tile || !npc.alive) return [];
    const path = [];
    let at = npc.position;
    for (let i = 0; i < speed && !sameTile(at, tile); i++) {
      at = [at[0] + Math.sign(tile[0] - at[0]), at[1] + Math.sign(tile[1] - at[1])];
      path.push(at);
    }
    return path.length ? [{ npcId: npc.id, path }] : [];
  }
  // A player who is stunned or bound does not move; a stunned one does nothing at all (getEngineRules).
  moveDisplacedPlayer(player) {
    return this.held.has(player.id) ? false : undefined;
  }
  getEngineRules() {
    return {
      playerInputLocked: ({ player, tick }) => {
        const hold = this.held.get(player?.id);
        return !!hold && hold.stunned === true && tick < hold.until;
      },
      // WIKI: the Dawnbringer "ignores accuracy rolls" against her shield.
      playerAlwaysAccurate: ({ player }, { target }) => target?.id === actorIds.phase1 && player?.equipment?.weapon === dawnbringerId,
      playerDamageOnNpc: (damage, { attacker, target, attack }) => this.playerHit(damage, attacker, target, attack),
    };
  }
  // A player's hit on one of her room's NPCs, as it lands.
  playerHit(damage, attacker, target, attack) {
    if (target.id === actorIds.phase1) {
      // WIKI: its special deals 75 to 150 to her shield, whatever the player's Magic. OBS: 102, 104, 125, 147, 150.
      if (attack.weaponId === dawnbringerId) return attack.usingSpecialAttack ? rollBetween(this.random, p1.pulsate) : damage;
      return Math.min(damage, attack.style === "melee" ? p1.meleeCap : p1.otherCap);
    }
    if (target.id === actorIds.phase2 && this.redsAt !== null && this.now < this.redsAt + p2.redsHealTicks) {
      healNpc(target, damage, this.context.tickEvents);
      return 0;
    }
    if (target.id === this.athanatos?.id && !this.athanatos.burst && poisons(attack.weaponId ?? attacker.equipment?.weapon)) {
      this.burstAthanatos(this.context, target);
      return 0;
    }
    return damage;
  }
  onNpcDefeated(defeat, context, ownership) {
    this.context = context;
    this.now = context.tick ?? defeat.tick;
    if (defeat.npcId === actorIds.phase1 && this.phase === "p1") this.endPhase1(context);
    else if (defeat.npcId === actorIds.phase2 && this.phase === "p2") this.endPhase2(context);
    else if (defeat.npcId === actorIds.phase3 && this.phase === "p3") {
      this.phase = "dead";
      this.clearAdds(context);
      this.clip(context, actorIds.phase3, "death");
      this.sound(context, "death", context.world.getNpc(actorIds.phase3)?.position ?? tiles.phase3);
      if (ownership !== "encounter-owned") return;
      this.outcome = { phase: "resolving", decisiveTick: defeat.tick, completionTick: defeat.tick + p3.deathTicks, primaryActorId: actorIds.phase3, completionActorIds: [actorIds.phase1, actorIds.phase2, actorIds.phase3] };
    } else if (this.webs.size && [...this.webs.values()].some((web) => web.id === defeat.npcId)) this.removeWeb(context, defeat.npcId);
    else if (defeat.npcId === this.athanatos?.id) this.athanatos = null;
    else if (this.matomenos.has(defeat.npcId)) this.matomenos.delete(defeat.npcId);
    else if (this.nylocas.has(defeat.npcId)) this.nylocas.delete(defeat.npcId);
  }
  despawn(context, id) {
    if (context.world.getNpc(id)) context.despawnNpc(id);
  }
  clearAdds(context) {
    for (const id of [...this.nylocas.keys(), ...this.matomenos.keys(), ...this.tornadoes.keys(), ...[...this.webs.values()].map((web) => web.id), ...(this.athanatos ? [this.athanatos.id] : [])]) this.despawn(context, id);
    this.nylocas.clear();
    this.matomenos.clear();
    this.tornadoes.clear();
    this.webs.clear();
    this.athanatos = null;
    this.pools = [];
    this.held.clear();
  }

  // --- phase 1 ------------------------------------------------------------------------
  // The pillar that stands between her and a tile, if any. OBS: one player hid south-west of the north-west pillar
  // (26, 29), and the projectile went to the pillar; the two in front of her (30, 34) were hit. inferred: the rule,
  // no line of sight between the player and her past the standing pillars.
  pillarHiding(position) {
    // Hidden is what the engine's line of sight says, from the player's tile to the nearest tile of hers: the same
    // rule that stops him attacking her from there.
    const clamp = (value, low) => Math.max(low, Math.min(low + sizes.phase1 - 1, value));
    if (hasLineOfSight(position[0], position[1], clamp(position[0], tiles.phase1[0]), clamp(position[1], tiles.phase1[1]))) return null;
    // Which pillar takes it: the one between her middle and him, or else the nearest that stands.
    const from = centreOf(tiles.phase1, sizes.phase1);
    const standing = [...this.pillars].filter(([, pillar]) => pillar.standing);
    const between = standing.find(([, pillar]) => lineCrosses(from, position, pillar.position, sizes.pillar));
    const nearest = standing.sort(([, one], [, other]) => chebyshev(centreOf(one.position, sizes.pillar), position) - chebyshev(centreOf(other.position, sizes.pillar), position))[0];
    return (between ?? nearest)?.[0] ?? null;
  }
  turnPhase1(npc, context) {
    if (this.now === this.nextAttackAt - p1.windupTicks) this.clip(context, npc.id, "attack");
    if (this.now < this.nextAttackAt) return;
    this.nextAttackAt = this.now + p1.everyTicks;
    const from = centreOf(npc.position, npc.size);
    const projectiles = [];
    const struck = new Set();
    for (const player of this.players(context)) {
      const pillarId = this.pillarHiding(player.position);
      if (pillarId) {
        struck.add(pillarId);
        continue;
      }
      // WIKI: the prayer counts as the projectile is launched, and the hit cannot be tick-eaten.
      const rolled = rollBetween(this.random, [0, p1.maxHit]);
      const damage = isCorrectProtectionPrayer("magic", player.activePrayer) ? Math.floor(rolled * p1.prayedShare) : rolled;
      projectiles.push(this.projectile(spotAnims.p1Projectile, from, buildActorVisualTarget(player), p1.playerFlightCycles, { startHeight: 400, endHeight: 100, slope: 20 }));
      this.sound(context, "blastLands", player.position, p1.playerFlightCycles);
      this.later(p1.hitTicks, (ctx) => {
        this.hurt(player, "Verzik Vitur's blast", damage);
        this.show(ctx, { graphics: [this.onActor(spotAnims.p1Hit, player)] });
      });
    }
    for (const pillarId of struck) {
      const actor = context.world.getNpc(pillarId);
      projectiles.push(this.projectile(spotAnims.p1Projectile, from, buildActorVisualTarget(actor), p1.pillarFlightCycles, { startHeight: 400, endHeight: 150, slope: 20 }));
      this.sound(context, "blastLands", centreOf(actor.position, actor.size), p1.pillarFlightCycles);
      const damage = rollBetween(this.random, [0, p1.maxHit]);
      this.later(Math.ceil(p1.pillarFlightCycles / 30), (ctx) => this.damagePillar(ctx, pillarId, damage));
    }
    this.show(context, { projectiles });
  }
  damagePillar(context, id, damage) {
    const pillar = this.pillars.get(id);
    const actor = context.world.getNpc(id);
    if (!pillar?.standing || !actor) return;
    const hp = Math.max(0, actor.vitals.hp - damage);
    actor.vitals = { ...actor.vitals, hp };
    context.tickEvents.emit({ type: "hitsplat_spawned", targetId: id, amount: damage, hitsplatType: "damage" });
    if (hp === 0) this.collapsePillar(context, id);
  }
  // OBS: the pillar becomes a collapsing one a tile wider each way, its rubble 4 ticks on, nothing 2 ticks after.
  collapsePillar(context, id) {
    const pillar = this.pillars.get(id);
    if (!pillar?.standing) return;
    pillar.standing = false;
    this.despawn(context, id);
    const position = [pillar.position[0] - 1, pillar.position[1] - 1];
    const fallingId = `${id}-falling`;
    context.spawnNpc(this.prop(fallingId, npcTypeIds.collapsing, sizes.collapsing, position));
    this.clip(context, fallingId, "fall");
    this.later(p1.pillarCollapseTicks, (ctx) => {
      const falling = ctx.world.getNpc(fallingId);
      if (falling) falling.npcTypeId = npcTypeIds.rubble;
      this.clip(ctx, fallingId, "rubble");
      for (const player of this.players(ctx)) {
        if (!inFootprint(position, sizes.collapsing, player.position)) continue;
        this.hurt(player, "Collapsing pillar", [0, p1.collapseMaxHit]);
        this.knockBack(ctx, { position: pillar.position, size: sizes.pillar }, player, p1.collapseKnockback, p1.collapseStunTicks);
      }
    });
    this.later(p1.pillarGoneTicks, (ctx) => {
      this.despawn(ctx, fallingId);
      this.refreshArena();
    });
  }
  endPhase1(context) {
    this.phase = "leaving";
    this.clip(context, actorIds.phase1, "end");
    this.later(p1.leaveTicks, (ctx) => {
      this.despawn(ctx, actorIds.phase1);
      ctx.spawnNpc(this.prop(actorIds.leaving, npcTypeIds.leaving, sizes.phase1, tiles.phase1, { role: "boss" }));
      for (const id of this.pillars.keys()) this.collapsePillar(ctx, id);
    });
    this.later(p1.leaveTicks + 1, (ctx) => this.say(ctx, actorIds.leaving, "You think you can defeat me?"));
    this.later(p1.staffGoneTicks, (ctx) => this.takeDawnbringers(ctx));
    this.later(p1.phase2Ticks, (ctx) => {
      this.despawn(ctx, actorIds.leaving);
      ctx.spawnNpc(this.boss("p2"));
      this.phase = "p2";
      this.summoned = false;
      this.nextAttackAt = this.now + p2.firstAttack;
    });
  }
  // OBS: "The weapon falls apart in your hand as Verzik's shield is destroyed."
  takeDawnbringers(context) {
    for (const player of this.players(context)) {
      let had = false;
      if (player.equipment?.weapon === dawnbringerId) {
        player.equipment = { ...player.equipment, weapon: undefined };
        had = true;
      }
      if (Array.isArray(player.inventory) && player.inventory.some((held) => held?.id === dawnbringerId)) {
        player.inventory = player.inventory.map((held) => (held?.id === dawnbringerId ? null : held));
        had = true;
      }
      if (had) this.message(context, "The weapon falls apart in your hand as Verzik's shield is destroyed.");
    }
  }

  // --- phase 2 ------------------------------------------------------------------------
  turnPhase2(npc, context) {
    if (this.now < this.nextAttackAt) return;
    this.nextAttackAt = this.now + p2.everyTicks;
    const players = this.players(context);
    const hpShare = npc.vitals.hp / npc.vitals.maxHp;
    if (!this.summoned) return this.summon(npc, context);
    if (this.forced.reds || (hpShare <= p2.redsShare && (this.redsAt === null || this.now >= this.redsAt + p2.redsAgainTicks))) {
      this.forced.reds = false;
      return this.summonReds(npc, context);
    }
    if (this.resummon) {
      this.resummon = false;
      if (!this.athanatos) return this.summon(npc, context); // WIKI: none while an Athanatos is there
    }
    this.clip(context, npc.id, "attack");
    this.sound(context, "p2Attack", centreOf(npc.position, npc.size));
    const under = players.filter((player) => inFootprint(npc.position, npc.size, player.position));
    if (under.length) return this.stomp(npc, context, under);
    const beside = players.filter((player) => edgeDistance(npc.position, npc.size, player.position) === 1);
    if (beside.length && this.random() < p2.slamChance) return this.slam(npc, context, pick(this.random, beside));
    if (this.redsAt !== null) {
      // OBS: after the reds, 15 blood spells and 3 volleys of urns, and no ball of lightning in 18 attacks.
      if (this.random() < p2.bloodChance) return this.blood(npc, context, pick(this.random, players));
      return this.throwBombs(npc, context, players);
    }
    if (this.bombs === p2.bombsBetweenLightning) {
      this.bombs = 0;
      this.balls++;
      if (this.balls >= p2.resummonFromBall && this.random() < p2.resummonChance) this.resummon = true;
      return this.lightning(npc, context, pick(this.random, players));
    }
    this.bombs++;
    this.throwBombs(npc, context, players);
  }
  throwBombs(npc, context, players) {
    const from = centreOf(npc.position, npc.size);
    const landings = players.map((player) => [...player.position]);
    this.show(context, { projectiles: landings.map((tile) => this.projectile(spotAnims.bomb, from, this.toTile(tile), p2.bombFlightTicks * 30)) });
    this.later(p2.bombFlightTicks, (ctx) => {
      this.show(ctx, { graphics: landings.map((tile) => this.onTile(spotAnims.bombBurst, tile)) });
      for (const tile of landings) this.sound(ctx, "urnBurst", tile);
      // WIKI: "The damage is calculated on impact", and so is the prayer.
      for (const player of this.players(ctx)) {
        if (landings.some((tile) => sameTile(tile, player.position))) this.hurt(player, "Verzik Vitur's urn", [0, p2.bombMaxHit], "range", { prayerReduction: { type: "reduce", value: p2.bombPrayedShare } });
      }
    });
  }
  knockBack(context, npc, player, distance, stunTicks) {
    const to = this.pushedFrom(centreOf(npc.position, npc.size), player.position, distance + (inFootprint(npc.position, npc.size, player.position) ? 2 : 0));
    if (!sameTile(to, player.position)) context.teleportPlayer(to, player.facing ?? 0, context.players ? player.id : undefined);
    if (stunTicks) this.held.set(player.id, { until: this.now + stunTicks, stunned: true });
  }
  stomp(npc, context, under) {
    this.say(context, npc.id, "There's nothing for you there!");
    for (const player of under) {
      this.hurt(player, "Verzik Vitur's stomp", [0, p2.stompMaxHit]);
      this.knockBack(context, npc, player, p2.slamKnockback, 0);
    }
  }
  slam(npc, context, player) {
    faceActorToward(npc, player);
    const roll = rollNpcAttack({ attacker: npc, target: player, random: this.random, plan: { formulaStyle: "melee_crush", damageType: "melee", attackKind: "melee_crush", maxHit: p2.slamMaxHit, impactDelayTicks: 0, sourceDeathPolicy: "persist" } });
    this.hurt(player, "Verzik Vitur's slam", roll?.accuracySucceeded ? roll.rolledDamage : 0);
    this.knockBack(context, npc, player, p2.slamKnockback, p2.slamStunTicks);
  }
  // The ball: it lands on a player, then goes on to another; she takes it if she is between them.
  lightning(npc, context, target) {
    this.show(context, { projectiles: [this.projectile(spotAnims.lightning, centreOf(npc.position, npc.size), buildActorVisualTarget(target), p2.lightningFlightTicks * 30, { endHeight: 96 })] });
    this.sound(context, "lightningCast", centreOf(npc.position, npc.size), 21);
    this.later(p2.lightningFlightTicks, (ctx) => this.lightningLands(ctx, target.id, 1));
  }
  lightningLands(context, playerId, bounce) {
    const player = this.player(playerId, context);
    const npc = this.verzik(context);
    if (!player || !npc || this.phase !== "p2") return;
    this.sound(context, "lightningLands", player.position);
    const others = this.players(context).filter((other) => other.id !== playerId);
    if (!others.length || bounce === p2.lightningBounces) {
      const boots = player.equipment?.boots === insulatedBootsId || player.equipment?.feet === insulatedBootsId;
      return this.hurt(player, "Verzik Vitur's lightning", [0, boots ? p2.lightningInsulatedMaxHit : p2.lightningMaxHit]);
    }
    this.hurt(player, "Verzik Vitur's lightning", p2.lightningBounceHit);
    const next = pick(this.random, others);
    if (lineCrosses(player.position, next.position, npc.position, npc.size)) {
      this.show(context, { projectiles: [this.projectile(spotAnims.lightning, player.position, buildActorVisualTarget(npc), 30, { startHeight: 96, endHeight: 260, slope: 32 })] });
      this.sound(context, "lightningOnHer", centreOf(npc.position, npc.size), 30);
      this.sound(context, "lightningLands", centreOf(npc.position, npc.size), 30);
      return this.later(1, (ctx) => {
        const her = this.verzik(ctx);
        if (her && this.phase === "p2") this.wound(ctx, her, rollBetween(this.random, p2.lightningOnHer));
      });
    }
    // OBS: 2 ticks to a player 4 tiles off, 5 to one 8 off.
    const ticks = Math.max(1, Math.min(5, Math.round(chebyshev(player.position, next.position) * 0.6)));
    this.show(context, { projectiles: [this.projectile(spotAnims.lightning, player.position, buildActorVisualTarget(next), ticks * 30, { startHeight: 96, endHeight: 96, slope: 32 })] });
    this.later(ticks, (ctx) => this.lightningLands(ctx, next.id, bounce + 1));
  }
  // The nylocas and the purple projectile (OBS: with her first attack, one nylocas a player).
  summon(npc, context) {
    this.summoned = true;
    this.clip(context, npc.id, "attack");
    this.sound(context, "p2Attack", centreOf(npc.position, npc.size));
    this.sound(context, "purpleCast", centreOf(npc.position, npc.size), 21);
    this.spawnNylocas(context);
    const target = [...pick(this.random, this.players(context)).position];
    const flightTicks = p2.purpleFlightTicks[Math.min(this.summons++, p2.purpleFlightTicks.length - 1)];
    this.show(context, { projectiles: [this.projectile(spotAnims.purple, centreOf(npc.position, npc.size), this.toTile(target), flightTicks * 30, { endHeight: 5, slope: 0 })] });
    this.later(flightTicks, (ctx) => {
      if (this.phase !== "p2" || this.athanatos) return;
      this.show(ctx, { graphics: [this.onTile(spotAnims.purpleBurst, target)] });
      this.sound(ctx, "purpleLands", target);
      this.sound(ctx, "crabRises", target);
      for (const player of this.players(ctx)) if (sameTile(player.position, target)) this.hurt(player, "Verzik Vitur's purple bomb", [0, p2.purpleMaxHit]);
      const id = `verzik-athanatos-${this.nextId++}`;
      ctx.spawnNpc(this.actor({ id, npcTypeId: npcTypeIds.athanatos, size: sizes.athanatos, position: [target[0] - 1, target[1] - 1], hp: getMonsterHitpoints(npcTypeIds.athanatos), extra: { blocksNpcMovement: false, passThruNpcs: true } }));
      // OBS (2 of 2): it turns to her as it lands, and plays its rising sequence for 2 ticks.
      const crab = ctx.world.getNpc(id);
      const her = this.verzik(ctx);
      if (crab && her) faceActorToward(crab, her);
      this.clip(ctx, id, "spawn");
      this.athanatos = { id, nextHealAt: this.now + p2.athanatosFirstHeal };
    });
  }
  spawnNylocas(context) {
    const spawns = [...tiles.nylocasSpawns];
    for (const player of this.players(context)) {
      const position = spawns.splice(Math.floor(this.random() * spawns.length), 1)[0];
      const type = pick(this.random, ["ischyros", "toxobolos", "hagios"]);
      const id = `verzik-nylocas-${this.nextId++}`;
      context.spawnNpc(this.actor({ id, npcTypeId: npcTypeIds[type], size: sizes.nylocas, position, hp: getMonsterHitpoints(npcTypeIds[type]), extra: { blocksNpcMovement: false, passThruNpcs: true } }));
      this.nylocas.set(id, { type, targetId: player.id, moveFrom: this.now + p2.nylocasWaitTicks, dieAt: this.now + p2.nylocasWaitTicks + p2.nylocasLifeTicks, burstAt: null });
    }
  }
  nylocasStep(npc, context) {
    const state = this.nylocas.get(npc.id);
    const target = this.player(state.targetId, context) ?? this.players(context)[0];
    if (!npc.alive || state.burstAt !== null || this.now < state.moveFrom || !target) return [];
    // WIKI: they can be frozen ("making Ice Barrage a viable option"): a bound one stands, its time running on.
    if (isNpcBoundAtTick(npc, this.now)) {
      this.nylocasFrozen = true;
      return [];
    }
    if (edgeDistance(npc.position, npc.size, target.position) <= 1) return [];
    return this.stepToward(npc, target.position);
  }
  tickNylocas(context) {
    for (const [id, state] of this.nylocas) {
      const npc = context.world.getNpc(id);
      if (!npc?.alive) {
        if (!npc) this.nylocas.delete(id);
        continue;
      }
      if (state.burstAt !== null) {
        if (this.now >= state.burstAt + p2.nylocasGoneTicks) {
          this.despawn(context, id);
          this.nylocas.delete(id);
        }
        continue;
      }
      const target = this.player(state.targetId, context) ?? this.players(context)[0];
      const reached = target && this.now >= state.moveFrom && edgeDistance(npc.position, npc.size, target.position) <= 1;
      if (!reached && this.now < state.dieAt) continue;
      state.burstAt = this.now;
      npc.untargetable = true;
      this.clip(context, id, "explode");
      if (!reached) continue; // WIKI: one that has not reached anyone in time dies without bursting
      for (const player of this.players(context)) {
        const distance = edgeDistance(npc.position, npc.size, player.position);
        if (distance <= 1) this.hurt(player, "Nylocas explosion", [0, p2.nylocasMaxHit]);
        else if (distance <= 3) this.hurt(player, "Nylocas explosion", [0, p2.nylocasFarMaxHit]);
      }
    }
  }
  tickPhase2(context) {
    this.tickNylocas(context);
    const npc = this.verzik(context);
    if (!npc) return;
    if (this.athanatos && !this.athanatos.burst && this.now >= this.athanatos.nextHealAt) {
      const crab = context.world.getNpc(this.athanatos.id);
      if (!crab?.alive) this.athanatos = null;
      else {
        this.athanatos.nextHealAt = this.now + p2.athanatosHealEvery;
        this.sound(context, "athanatosHeal", centreOf(crab.position, crab.size));
        this.show(context, { projectiles: [this.projectile(spotAnims.athanatosHeal, centreOf(crab.position, crab.size), buildActorVisualTarget(npc), 24, { startHeight: 20, endHeight: 280, slope: 2 })] });
        healNpc(npc, rollBetween(this.random, p2.athanatosHeal), context.tickEvents);
      }
    }
    for (const [id, absorbAt] of this.matomenos) {
      const crab = context.world.getNpc(id);
      if (!crab?.alive) this.matomenos.delete(id);
      else if (this.now >= absorbAt) {
        healNpc(npc, crab.vitals.hp, context.tickEvents);
        this.clip(context, id, "death");
        this.despawn(context, id);
        this.matomenos.delete(id);
      }
    }
  }
  // WIKI: hit with poison or venom, it bursts and she takes up to 70. OBS (2 of 2): a graphic on it as the hit
  // lands; its last projectile to her with a graphic on its tile, its death sequence the tick after, and it is gone
  // 3 ticks after the projectile. (The projectile left 1 and 3 ticks after the hit: here, with the hit.)
  burstAthanatos(context, crab) {
    const npc = this.verzik(context);
    const state = this.athanatos;
    state.burst = true;
    crab.untargetable = true;
    const graphics = [this.onActor(spotAnims.athanatosPoisoned, crab, 0, 64), this.onTile(spotAnims.athanatosBurstTile, centreOf(crab.position, crab.size))];
    const projectiles = npc ? [this.projectile(spotAnims.athanatosBurst, centreOf(crab.position, crab.size), buildActorVisualTarget(npc), 24, { startHeight: 20, endHeight: 280, slope: 2 })] : [];
    this.show(context, { graphics, projectiles });
    this.sound(context, "athanatosBurst", centreOf(crab.position, crab.size));
    this.sound(context, "athanatosBurstLate", centreOf(crab.position, crab.size), 20);
    const damage = rollBetween(this.random, [0, p2.athanatosBurst]);
    this.later(p2.athanatosDeathTicks, (ctx) => {
      this.clip(ctx, state.id, "death");
      const her = this.verzik(ctx);
      if (her && this.phase === "p2") this.wound(ctx, her, damage);
    });
    this.later(p2.athanatosGoneTicks, (ctx) => {
      this.despawn(ctx, state.id);
      if (this.athanatos === state) this.athanatos = null;
    });
  }
  summonReds(npc, context) {
    this.redsAt = this.now;
    this.nextAttackAt = this.now + p2.redsPauseTicks;
    this.clip(context, npc.id, "reds");
    // WIKI: two, "one when only a single player is alive".
    const count = Math.min(2, this.players(context).length);
    for (const position of tiles.matomenos.slice(0, count)) {
      const id = `verzik-matomenos-${this.nextId++}`;
      context.spawnNpc(this.actor({ id, npcTypeId: npcTypeIds.matomenos, size: sizes.matomenos, position, hp: getMonsterHitpoints(npcTypeIds.matomenos), extra: { blocksNpcMovement: false, passThruNpcs: true } }));
      this.clip(context, id, "spawn");
      this.sound(context, "crabRises", position);
      this.matomenos.set(id, this.now + p2.redsAbsorbTicks);
    }
  }
  blood(npc, context, target) {
    faceActorToward(npc, target);
    // WIKI: the prayer is "calculated during her attack animation", unlike the urns'.
    const struck = this.players(context).filter((player) => chebyshev(player.position, target.position) <= 1);
    const hits = struck.map((player) => {
      const rolled = rollBetween(this.random, [0, p2.bloodMaxHit]);
      const prayed = isCorrectProtectionPrayer("magic", player.activePrayer);
      return { player, damage: prayed ? 0 : rolled, counted: prayed ? Math.floor(rolled / 2) : rolled };
    });
    this.show(context, { projectiles: [this.projectile(spotAnims.blood, centreOf(npc.position, npc.size), buildActorVisualTarget(target), p2.bloodFlightTicks * 30, { endHeight: 96, slope: 8 })] });
    this.sound(context, "bloodCast", centreOf(npc.position, npc.size), 21);
    this.later(p2.bloodFlightTicks, (ctx) => {
      for (const { player, damage } of hits) {
        this.hurt(player, "Verzik Vitur's blood spell", damage);
        if (player.alive) this.show(ctx, { graphics: [this.onActor(spotAnims.bloodHit, player)] });
      }
      const her = this.verzik(ctx);
      if (her && this.phase === "p2") healNpc(her, Math.floor(hits.reduce((sum, hit) => sum + hit.counted, 0) * p2.bloodHealShare), ctx.tickEvents);
    });
  }
  endPhase2(context) {
    this.phase = "rising";
    this.clearAdds(context);
    this.clip(context, actorIds.phase2, "death");
    this.later(p2.riseTicks, (ctx) => {
      this.despawn(ctx, actorIds.phase2);
      ctx.spawnNpc(this.prop(actorIds.rising, npcTypeIds.rising, sizes.phase3, tiles.phase3, { role: "boss" }));
      this.clip(ctx, actorIds.rising, "rise");
    });
    this.later(p2.phase3Ticks, (ctx) => {
      this.despawn(ctx, actorIds.rising);
      ctx.spawnNpc(this.boss("p3"));
      this.phase = "p3";
      this.say(ctx, actorIds.phase3, "Behold my true nature!");
      this.nextAttackAt = this.now + p2.phase3FirstAttack - p2.phase3Ticks;
    });
  }

  // --- phase 3 ------------------------------------------------------------------------
  // WIKI: she keeps one player as her target, and takes another when hers has been out of melee distance for more
  // than 10 seconds.
  chooseTank(npc, context) {
    const players = this.players(context);
    let tank = this.player(this.tankId, context);
    const away = tank && edgeDistance(npc.position, npc.size, tank.position) > 1;
    if (!away) this.tankAwaySince = null;
    else if (this.tankAwaySince === null) this.tankAwaySince = this.now;
    if (!tank || (away && this.now - this.tankAwaySince > p3.aggroTicks && players.length > 1)) {
      const others = players.filter((player) => player.id !== this.tankId);
      tank = pick(this.random, others.length ? others : players);
      this.tankId = tank.id;
      this.tankAwaySince = null;
    }
    return tank;
  }
  turnPhase3(npc, context) {
    const tank = this.chooseTank(npc, context);
    if (!this.enraged && (this.forced.enrage || npc.vitals.hp <= npc.vitals.maxHp * p3.enrageShare)) this.enrage(npc, context);
    if (this.now < this.nextAttackAt) return;
    this.special = null;
    npc.untargetable = false;
    const every = this.enraged ? p3.enragedEveryTicks : p3.everyTicks;
    this.nextAttackAt = this.now + every;
    if (this.forced.special || this.autos === p3.autosBetweenSpecials) {
      this.autos = 0;
      // A practice action's special comes now and leaves her rotation where it was.
      const name = this.forced.special ?? p3.specials[this.specialIndex++ % p3.specials.length];
      this.forced.special = null;
      // OBS: the nylocas come with her next attack; the others take its place.
      if (name === "nylocas") this.spawnNylocas(context);
      else return { webs: () => this.throwWebsSpecial(npc, context), yellows: () => this.yellows(npc, context), greenBall: () => this.greenBall(npc, context) }[name]();
    }
    this.autos++;
    const players = this.players(context);
    const beside = (player) => edgeDistance(npc.position, npc.size, player.position) === 1;
    if (beside(tank) && this.random() < p3.meleeChance) {
      faceActorToward(npc, tank);
      this.clip(context, npc.id, "melee");
      for (const player of players.filter(beside)) this.hurt(player, "Verzik Vitur's melee", [0, p3.meleeMaxHit]);
      return;
    }
    // inferred: either style as likely (OBS 16 magic, 5 ranged).
    const style = this.random() < 0.5 ? "magic" : "range";
    faceActorToward(npc, tank);
    const from = centreOf(npc.position, npc.size);
    const projectiles = [];
    for (const player of players) {
      const cycles = (style === "magic" ? p3.magicFlightBase : p3.rangedFlightBase) + 15 * chebyshev(from, player.position);
      const delay = 1 + Math.floor(cycles / 30);
      const roll = rollNpcAttack({ attacker: npc, target: player, random: this.random, plan: {
        formulaStyle: style === "magic" ? "magic" : "ranged", damageType: style, attackKind: style === "magic" ? "magic_fire" : "range_arrow",
        maxHit: this.enraged ? p3.enragedMaxHit : p3.maxHit, impactDelayTicks: delay, sourceDeathPolicy: "persist",
      } });
      const damage = roll?.accuracySucceeded ? roll.rolledDamage : 0;
      // inferred: the prayer counts as the projectile lands.
      this.later(delay, (ctx) => {
        const struck = this.player(player.id, ctx);
        if (!struck) return;
        if (damage > 0 && !isCorrectProtectionPrayer(style, struck.activePrayer)) this.unprayedAutos++;
        this.hurt(struck, style === "magic" ? "Verzik Vitur's magic attack" : "Verzik Vitur's ranged attack", damage, style, { prayerReduction: { type: "reduce", value: p3.prayedShare } });
      });
      projectiles.push(this.projectile(style === "magic" ? spotAnims.p3Magic : spotAnims.p3Ranged, from, buildActorVisualTarget(player), cycles, { startHeight: 400, endHeight: 100, slope: 20 }));
    }
    this.show(context, { animations: [{ actorId: npc.id, clipId: style === "magic" ? "magic" : "ranged", delayCycles: 0 }], projectiles });
  }
  beginSpecial(npc, name, nextAttack) {
    this.special = { name, startedAt: this.now };
    this.nextAttackAt = this.now + nextAttack;
  }
  // OBS: immune as she walks to the middle; she throws three webs a tick at the players.
  throwWebsSpecial(npc, context) {
    this.beginSpecial(npc, "webs", p3.websNextAttack);
    npc.untargetable = true;
    this.later(p3.websThrowFrom - 3, (ctx) => {
      const her = this.verzik(ctx);
      if (!her || this.special?.name !== "webs") return;
      her.untargetable = false;
      this.clip(ctx, her.id, "webs");
    });
    for (let i = 0; i < p3.websThrowTicks; i++) this.later(p3.websThrowFrom + i, (ctx) => this.throwWebs(ctx, i));
  }
  throwWebs(context, index) {
    const npc = this.verzik(context);
    const players = this.players(context);
    if (!npc || this.phase !== "p3" || !players.length) return;
    const from = centreOf(npc.position, npc.size);
    // inferred from OBS (84 webs): each tick's three fall about one player, the players in turn: his own tile, and
    // two within 2 tiles of it.
    const player = players[index % players.length];
    const targets = [[...player.position]];
    for (let tries = 0; targets.length < p3.websPerTick && tries < 12; tries++) {
      const tile = [player.position[0] + rollBetween(this.random, [-2, 2]), player.position[1] + rollBetween(this.random, [-2, 2])];
      if (isArenaTileWalkable(tile[0], tile[1]) && !inFootprint(npc.position, npc.size, tile) && !targets.some((other) => sameTile(other, tile))) targets.push(tile);
    }
    const projectiles = [];
    for (const tile of targets) {
      // OBS: 2 ticks to a tile 4 off, up to 6 to one 13 off.
      const ticks = Math.max(2, Math.min(6, Math.ceil(chebyshev(from, tile) / 2.5)));
      projectiles.push(this.projectile(spotAnims.web, from, this.toTile(tile), ticks * 30, { startHeight: 350, endHeight: 0, slope: 15 }));
      this.later(ticks, (ctx) => this.webLands(ctx, tile));
    }
    this.show(context, { projectiles });
  }
  webLands(context, tile) {
    if (this.phase !== "p3" || this.webs.has(key(tile))) return;
    const id = `verzik-web-${this.nextId++}`;
    context.spawnNpc(this.actor({ id, npcTypeId: npcTypeIds.web, statTypeId: npcTypeIds.ischyros, size: 1, position: tile, hp: p3.webHitpoints, extra: { blocksNpcMovement: false, passThruNpcs: true } }));
    this.webs.set(key(tile), { id, position: tile, until: this.now + p3.webLifeTicks });
  }
  removeWeb(context, id) {
    for (const [tile, web] of this.webs) if (web.id === id) this.webs.delete(tile);
    for (const [playerId, hold] of this.held) if (hold.web === id) this.held.delete(playerId);
    this.later(1, (ctx) => this.despawn(ctx, id));
  }
  tickWebs(context) {
    for (const [tile, web] of this.webs) {
      // WIKI: a player on a web is bound until another breaks it; "if not freed in time, the webs will snap".
      for (const player of this.players(context)) {
        if (sameTile(player.position, web.position) && !this.held.has(player.id)) this.held.set(player.id, { until: web.until, web: web.id });
      }
      if (this.now < web.until) continue;
      for (const [playerId, hold] of this.held) if (hold.web === web.id) this.hurt(this.player(playerId, context), "Verzik Vitur's web", [0, p3.webSnapMaxHit]);
      this.webs.delete(tile);
      this.despawn(context, web.id);
    }
  }
  // OBS: the pools at once, one a living player; the blast 14 ticks on. WIKI: a pool holds one player.
  yellows(npc, context) {
    this.beginSpecial(npc, "yellows", p3.yellowsNextAttack);
    npc.untargetable = true;
    this.clip(context, npc.id, "yellows");
    const players = this.players(context);
    const pools = [];
    for (let tries = 0; pools.length < players.length && tries < 200; tries++) {
      // inferred: anywhere on the floor within 10 tiles of the middle, not under her, 3 tiles from another pool.
      const tile = [32 + rollBetween(this.random, [-10, 10]), 26 + rollBetween(this.random, [-8, 8])];
      if (isArenaTileWalkable(tile[0], tile[1]) && !inFootprint(npc.position, npc.size, tile) && pools.every((other) => chebyshev(other, tile) >= 3)) pools.push(tile);
    }
    this.pools = pools;
    const from = centreOf(npc.position, npc.size);
    this.show(context, { projectiles: players.map((player) => this.projectile(spotAnims.yellowBlast, from, buildActorVisualTarget(player), p3.yellowsBlastTicks * 30 - 15, { startHeight: 1000, endHeight: 120, slope: 50 })) });
    // OBS: the pools' graphic at once and again every 2 or 3 ticks until the blast.
    const showPools = (ctx) => this.show(ctx, { graphics: pools.map((tile) => this.onTile(spotAnims.yellowPool, tile)) });
    showPools(context);
    for (let at = 3; at < p3.yellowsBlastTicks; at += 3) this.later(at, showPools);
    this.later(p3.yellowsBlastTicks, (ctx) => {
      const standing = this.players(ctx);
      for (const player of standing) {
        const pool = pools.find((tile) => sameTile(tile, player.position));
        const alone = pool && standing.filter((other) => sameTile(other.position, pool)).length === 1;
        if (alone) {
          this.message(ctx, "The power resonating here protects you from the blast.");
          this.show(ctx, { graphics: [this.onActor(spotAnims.yellowSafe, player)] });
        } else this.hurt(player, "Verzik Vitur's power blast", [0, p3.yellowsMaxHit]);
      }
      this.pools = [];
      const her = this.verzik(ctx);
      if (her) her.untargetable = false;
    });
  }
  // WIKI: it bounces to a player beside the one it reaches, never to the same one twice; with no one new to go to
  // it lands, for 75% of his Hitpoints level. inferred: once every player has had it, it is gone.
  greenBall(npc, context) {
    this.beginSpecial(npc, "greenBall", p3.greenBallNextAttack);
    this.clip(context, npc.id, "magic");
    const target = pick(this.random, this.players(context));
    this.message(context, "Verzik Vitur fires a powerful projectile in your direction...", "#0a721f");
    this.throwGreenBall(context, centreOf(npc.position, npc.size), target, [target.id]);
  }
  throwGreenBall(context, from, target, had) {
    this.show(context, { projectiles: [this.projectile(spotAnims.greenBall, from, buildActorVisualTarget(target), p3.greenBallFlightTicks * 30, { startHeight: 400, endHeight: 120, slope: 20 })] });
    this.later(p3.greenBallFlightTicks, (ctx) => {
      const player = this.player(target.id, ctx);
      if (!player || this.phase !== "p3") return;
      const everyone = this.players(ctx);
      const next = everyone.find((other) => !had.includes(other.id) && chebyshev(other.position, player.position) <= 1);
      if (next) return this.throwGreenBall(ctx, player.position, next, [...had, next.id]);
      if (had.length > 1 && everyone.every((other) => had.includes(other.id))) return;
      this.show(ctx, { graphics: [this.onActor(spotAnims.greenBallHit, player)] });
      this.sound(ctx, "greenBallLands", player.position);
      this.hurt(player, "Verzik Vitur's green ball", Math.floor((player.stats?.hitpoints?.level ?? player.vitals.maxHp) * p3.greenBallShare));
    });
  }
  enrage(npc, context) {
    this.enraged = true;
    this.say(context, npc.id, "I'm not finished with you just yet!");
    this.players(context).forEach((player, index) => this.spawnTornado(context, player.id, tiles.tornadoes[index % tiles.tornadoes.length]));
  }
  spawnTornado(context, playerId, position) {
    if (this.phase !== "p3" || !this.player(playerId, context)) return;
    const id = `verzik-tornado-${this.nextId++}`;
    context.spawnNpc(this.prop(id, npcTypeIds.tornado, 1, position));
    this.tornadoes.set(id, playerId);
  }
  tickTornadoes(context) {
    const npc = this.verzik(context);
    for (const [id, playerId] of this.tornadoes) {
      const tornado = context.world.getNpc(id);
      const player = this.player(playerId, context);
      if (!tornado || !player) {
        this.despawn(context, id);
        this.tornadoes.delete(id);
        continue;
      }
      if (!sameTile(tornado.position, player.position)) continue;
      const damage = Math.max(p3.tornadoMinimum, Math.floor(player.vitals.hp * p3.tornadoShare));
      this.hurt(player, "Verzik Vitur's tornado", damage);
      this.message(context, "Verzik Vitur saps your health and powers up!");
      this.show(context, { graphics: [this.onActor(spotAnims.tornadoHit, player)] });
      this.sound(context, "tornadoHit", player.position);
      if (npc) healNpc(npc, damage * p3.tornadoHealTimes, context.tickEvents);
      const position = [...tornado.position];
      this.despawn(context, id);
      this.tornadoes.delete(id);
      this.later(p3.tornadoAgainTicks, (ctx) => this.spawnTornado(ctx, playerId, this.verzik(ctx) ? centreOf(this.verzik(ctx).position, sizes.phase3) : position));
    }
  }
  tickPhase3(context) {
    this.tickNylocas(context);
    this.tickWebs(context);
    this.tickTornadoes(context);
  }

  // --- what the interface asks ----------------------------------------------------------
  getOutcome() {
    return this.outcome;
  }
  getSnapshot() {
    return {
      kind: verzikKind,
      state: {
        phase: this.phase,
        startPhase: this.startPhase,
        nextAttackAt: this.nextAttackAt,
        pillars: [...this.pillars.values()].filter((pillar) => pillar.standing).map((pillar) => [...pillar.position]),
        bombs: this.bombs,
        balls: this.balls,
        redsAt: this.redsAt,
        tankId: this.tankId,
        autos: this.autos,
        special: this.special?.name ?? null,
        nextSpecial: p3.specials[this.specialIndex % p3.specials.length],
        enraged: this.enraged,
        pools: this.pools.map((tile) => [...tile]),
        webs: [...this.webs.values()].map((web) => [...web.position]),
        held: [...this.held.keys()],
        unprayedAutos: this.unprayedAutos,
        nylocasFrozen: this.nylocasFrozen,
      },
      visuals: {},
    };
  }
  // The practice actions (the definition's `debugActions`): a special or the reds at her next attack, the nylocas
  // at once, the enrage on her next turn. Each answers only in the phase it belongs to.
  executeCommand(command, context) {
    if (command.encounter !== verzikKind) return null;
    this.context = { ...this.context, ...context };
    this.now = context.tick ?? this.now;
    const npc = this.verzik(this.context);
    if (!npc) return null;
    const p3Special = { "special-webs": "webs", "special-yellows": "yellows", "special-green-ball": "greenBall", "special-nylocas": "nylocas" }[command.type];
    if (p3Special && this.phase === "p3" && !this.special) this.forced.special = p3Special;
    else if (command.type === "reds" && this.phase === "p2") this.forced.reds = true;
    else if (command.type === "nylocas" && this.phase === "p2" && context.spawnNpc) this.spawnNylocas(this.context);
    else if (command.type === "enrage" && this.phase === "p3" && !this.enraged) this.forced.enrage = true;
    else return null;
    return { gameEvents: [] };
  }
  getAutoMarkers() {
    const markers = [];
    if (this.phase === "p2" || this.phase === "rising" || this.phase === "p3") markers.push({ id: "verzik-p2", label: "Phase 2" });
    if (this.redsAt !== null) markers.push({ id: "verzik-reds", label: "Nylocas Matomenos" });
    if (this.phase === "p3") markers.push({ id: "verzik-p3", label: "Phase 3" });
    if (this.enraged) markers.push({ id: "verzik-enrage", label: "Enrage" });
    return markers;
  }
  getNpcDamageSourceLabel() {
    return "Verzik Vitur";
  }
}

function footprintTiles(position, size) {
  const list = [];
  for (let dx = 0; dx < size; dx++) for (let dy = 0; dy < size; dy++) list.push([position[0] + dx, position[1] + dy]);
  return list;
}

const startPhaseChoices = [
  { value: "p1", label: "Phase 1" },
  { value: "p2", label: "Phase 2" },
  { value: "p3", label: "Phase 3" },
];

export const definition = {
  kind: verzikKind,
  factory: () => new VerzikEncounter(),
  players: { min: 1, max: 2 },
  descriptor: {
    kind: verzikKind,
    displayName: "Verzik Vitur",
    description: "The last room of the Theatre of Blood: her shield and the pillars, the urns and the lightning, then her true form.",
    seo: {
      title: "OSRS Verzik Vitur Simulator",
      description: "Practice Verzik Vitur, the final boss of the Theatre of Blood, in your browser: the pillars of phase 1, the urns, lightning and nylocas of phase 2, and the webs, yellow pools, green ball and tornadoes of phase 3.",
      h1: "Verzik Vitur Simulator",
      intro: "Verzik Vitur is the final boss of the Theatre of Blood in OSRS. This sim puts you in her throne room in Normal Mode with the gear you choose, from her shield to her last form, or from the phase you pick.",
      keywords: ["Verzik Vitur", "Verzik simulator", "Theatre of Blood simulator", "ToB practice", "OSRS Verzik P3"],
    },
    mapSquare,
    playerStart: tiles.playerStart,
    loadsMapLocs: true,
    collision: { mode: "custom" },
    isWorkInProgress: true,
    loadouts: verzikLoadouts,
    tileMarkerPresets: [
      {
        id: "verzik_p1_tiles",
        name: "Phase 1 tiles",
        description: "Where a pillar hides you from her blast, and where to stand to hit her",
        link: "https://oldschool.runescape.wiki/w/Theatre_of_Blood/Strategies#Verzik_Vitur_-_phase_1",
        markers: [
          [26, 29, "#FF00FFFF", "Hide"], // OBS: a player hid here, behind the north-west pillar
          [38, 29, "#FF00FFFF", "Hide"], // inferred: its mirror, behind the north-east pillar
          [30, 34, "#FFFFFF00", "Melee"], // OBS: two players stood here to hit her
          [34, 34, "#FFFFFF00", "Melee"], // inferred: its mirror
        ],
      },
    ],
    // Its own judges of its combat achievements (client/combatAchievements/tracker.js).
    combatAchievements: verzikCombatAchievements,
    victory: { title: "VICTORY", narrative: "VERZIK VITUR DEFEATED", accent: "blood" },
  },
  controls: {
    defaultMechanicsConfig: { ...defaultMechanics },
    mechanicsToggles: [{ key: startPhaseKey, label: "Starting phase", setup: true, choices: startPhaseChoices }],
    debugActions: [
      { command: { encounter: verzikKind, type: "nylocas" }, label: "Phase 2: nylocas now" },
      { command: { encounter: verzikKind, type: "reds" }, label: "Phase 2: Nylocas Matomenos at her next attack" },
      { command: { encounter: verzikKind, type: "special-nylocas" }, label: "Phase 3: nylocas at her next attack" },
      { command: { encounter: verzikKind, type: "special-webs" }, label: "Phase 3: webs at her next attack" },
      { command: { encounter: verzikKind, type: "special-yellows" }, label: "Phase 3: yellow pools at her next attack" },
      { command: { encounter: verzikKind, type: "special-green-ball" }, label: "Phase 3: green ball at her next attack" },
      { command: { encounter: verzikKind, type: "enrage" }, label: "Phase 3: enrage now" },
    ],
  },
};
export const order = 86;
