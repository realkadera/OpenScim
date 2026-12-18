// The Royal Titans (https://oldschool.runescape.wiki/w/Royal_Titans): Branda the Fire Queen and Eldric the Ice King,
// fought together from a strip of floor five tiles wide between them, alone or by two.
//
// - First phase: each titan stands beside the strip and stomps (melee, up to 26, its three rows of the strip) every
//   7 ticks, four or five times; then it walks off, makes a wall or calls elementals, walks along its side to the
//   other half of it, casts again, and comes back to the player's rows to stomp again. With the player out of its
//   rows at a stomp, it casts instead and leaves again.
// - A wall comes on the player's row about one time in four, otherwise on any row.
// - A wall (fire or icicles) is warned of on a row's five tiles and stands 4 ticks later; a tile the player stands on
//   gets none and burns him for up to 12. It blocks the way until it goes, or until a spell of the other element
//   takes it and its two neighbours away. Fire and icicles on one tile destroy each other.
// - Elementals come three at a time, walk up to the player, hit for up to 4 and blow up after a while. Water spells
//   on fire elementals and fire spells on ice elementals hit for their maximum and strike the ones beside the target.
// - Second phase, once either titan is at 35%: both leap onto the strip's ends, which takes three rows off each, and
//   stay. Together they stomp the whole strip or call elementals, and every so often charge an Elemental Blast: three
//   bursts, each up to 30, on every tile but the safe one that shows as they charge.
// - With one titan down the other is enraged: its stomp goes through Protect from Melee for up to 13, and the safe
//   tile is always in the row furthest from it.
// - Branda is weak to water spells and Eldric to fire spells (TABLE: 50%), which the engine applies; ranged attacks
//   are six times as accurate while a titan is away from the strip or charging a blast (WIKI).
//
// Sources: WIKI Royal Titans, Royal Titans/Strategies, Branda the Fire Queen, Eldric the Ice King and the two
// elementals' pages; TABLE the four monsters' stats (client/data/monsters.js); OBS two Encounter Recorder captures of
// solo kills (outside.wiki, rev 243, 306 and 331 ticks) and, where "duo" is said, 48 of duo kills (ziron_zillr's);
// where "93 fights" is said, those and 43 more of frog_ntoad's (5 solo, 38 duo); CACHE ids.js. Numbers no source gives
// are marked inferred.
//
// Two players (OBS, 86 duo kills): the titans have the same 600 hitpoints, a call is the same three elementals, all
// for one of the two, a stomp strikes whoever is in its rows, a returning titan takes either's rows and stomps while
// one of the two stays in them, and the blast has one safe tile for both.
//
// Not yet (the pull request lists them): the wiki's "magic attack bonus + 30%" chance to hit an
// elemental below +70 (the formula's roll stands in: the engine has no rule for a set chance); Void Knight mage's
// part in it. The sounds the server sends are in audio.js; those of the animations' frames come from the cache.
import { getMonsterFormulaStats, getMonsterHitpoints } from "../../engine/monsterStats.js";
import { createSeededRandom } from "../../engine/random.js";
import { setArenaConfig, getArenaDefaultWalkable } from "../../engine/arena.js";
import { CollisionFlag } from "../../engine/collision.js";
import { combatSpells, getSpellDefinition } from "../../data/combatSpells.js";
import { getActiveSpell } from "../../data/weaponCategories.js";
import { defineNpc, NpcDefinitionRegistry } from "../shared/npcDefinitions.js";
import { rollNpcAttack, isNpcInAttackRange } from "../shared/npcAttack.js";
import { buildActorVisualTarget } from "../shared/npcHelpers.js";
import { getNpcPursuitMoves } from "../shared/npcMovement.js";
import { emitInfernoVisual } from "../inferno/events.js";
import { npcTypeIds, spotAnims, mapSquare, titanSize, platform, lateArena, playerStart, places, titanRows, onPlatform, sameTile, tileKey } from "./ids.js";
import { royalTitansLoadouts } from "./loadouts.js";
import { royalTitansCombatAchievements } from "./combatAchievements.js";

export const royalTitansKind = "royal_titans";
export const royalTitansMapSquare = mapSquare;
export const brandaId = "branda";
export const eldricId = "eldric";
// Debug actions for practice: a titan's wall now (on the player's row, where walls come), a call of elementals now
// (each titan standing), and the Elemental Blast now (in the second phase, between blasts).
export const wallNowCommand = { encounter: royalTitansKind, type: "royal-titans-wall-now" };
export const elementalsNowCommand = { encounter: royalTitansKind, type: "royal-titans-elementals-now" };
export const blastNowCommand = { encounter: royalTitansKind, type: "royal-titans-blast-now" };

// --- the titans --------------------------------------------------------------------------------------------------
const firstCycleTick = { branda: 4, eldric: 6 }; // OBS (2 of 2): Branda walks off on tick 4, Eldric on 6
const actionAfterLeavingTicks = 1; // OBS: its first cast 3 ticks after its first step away, a tick after it is there
const paceAfterTicks = 9; // OBS: it walks along its side 9 ticks after that cast
// OBS (93 fights, 404 walks along a side): to a row 2, 4 or 5 from row 30, on the other side of it (from row 30, either
// side), each about as often: from 30, 38, 40 and 23 walks south to 25, 26 and 28, and 42, 28 and 38 north to 32, 34 and
// 35; from 29, 11, 8 and 9 to 32, 34 and 35; from 31, 7, 6 and 6 to 25, 26 and 28.
const paceRows = [25, 26, 28, 32, 34, 35];
const paceMiddleRow = 30;
const secondActionAfterPaceTicks = 1; // OBS: its second cast 2 ticks after its last step
const returnLineTicks = 8; // OBS: it speaks 8 ticks after the second cast
const returnAimTicks = 6; // OBS (duo, 127 walks back, by the players' true tiles): to the rows a player was in 6 or 7 ticks after it (127 of 127; 5 ticks, 126; 4 ticks, 122)
const returnAfterTicks = 9; // OBS: its first step back 9 ticks after the second cast
const stompAfterReturnTicks = 1; // OBS: its first stomp 2 ticks after its last step back
const stompSpeed = 7; // OBS: stomps 7 ticks apart, both phases
const stompsPerVisit = 4;
// OBS (duo, 137 visits): a titan back by its side stomps while one player, the visit's own, stands in its rows, and
// casts instead and leaves as soon as he is out of them, whoever else is in them (136 visits of 137). That player is
// not always the one whose rows it came back to (31 visits of 65 where only one fits); inferred: either, as often.
// Solo (28 visits): the same, the player's own rows.
const fifthStompChance = [3, 8]; // OBS (93 fights): 4 stomps in 61 whole visits and 5 in 31; inferred: the chance, whatever the walk back took
const nextCycleTicks = 9; // OBS: it walks off again 9 ticks after its last stomp
// OBS (91 fights, first phase): standing, a titan faces the strip, east for Branda and west for Eldric (8,880 ticks
// after an action), never a player; it turns away from it 2 ticks before its first step off (288 walks of 301, the
// rest 1); walking, it faces its steps; arrived, it faces its last step until its next cast or stomp (778 of 814),
// which turns it to the strip again.
const stripFacing = { branda: 1536, eldric: 512 };
const awayFacing = { branda: 512, eldric: 1536 };
const turnBeforeLeavingTicks = 2;
const stompMaxHit = 26; // WIKI
const stompLandTicks = 1; // OBS: the hit a tick after the stomp
// WIKI: the enraged titan's stomp deals "up to 10 hitpoints of prayer-piercing damage". OBS (duo, 47 hits through
// Protect from Melee): 0 to 13, five of them 11 to 13. inferred: the same roll, halved, so that 26 is 13.
const enragedThroughPrayer = { type: "reduce", value: 0.5 };
// WIKI: no elementals until a titan has taken 100 damage. OBS (93 fights): a titan calls them at its first cast or turn
// after that (149 of 149 in the first phase), never while any it called still stands (1 of 489 casts and turns), and
// then not again for a while: after each call, a wait of 30 to 61 ticks, each as likely (the fit to 1,211 casts and
// turns, against which it gives 2.7, 56, 44, 75, 112 and 158 calls where 3, 59, 42, 79, 109 and 158 were made, by
// 7-tick bands from 28 ticks after the last). Every cast or turn it does not call is a wall or a stomp.
const summonAfterDamage = 100;
const callWaitTicks = [30, 61];
const lateThreshold = 0.35; // WIKI: the second phase at 35% of either (OBS: not at 213 of 600, on at 176)
const leapAfterActionTicks = 7; // OBS (4 of 4): a titan leaps the tick after, or 7 ticks after its last cast or stomp
const leapTicks = 2; // OBS: it lands 2 ticks after it leaps
const leapDamage = [15, 30]; // WIKI: 15 to 30 to a player where it lands
const firstBlastTicks = 8; // OBS (2 of 2): the first blast is charged 8 ticks after the later landing
const blastReleaseTicks = 6; // OBS: the release 6 ticks after the charge
const blastHitTicks = [7, 9, 11]; // OBS: its three bursts, on a player off the safe tile as the tick before ended
const blastDamage = [15, 30]; // WIKI: up to 30; OBS (93 fights): 15 to 30, 82 bursts of 88 on a player off the safe tile (the rest 0 or 6)
const safeTileGoneTicks = 13; // OBS: the safe tile's marker goes 13 ticks after the charge
const afterBlastTicks = 14; // OBS: the titans' next turn 14 ticks after a charge
const blastAfterActionTicks = 8; // OBS: a blast is charged 8 ticks after the turn before it
// OBS (93 fights, 337 gaps): 1, 2 or 3 turns between blasts, 65, 178 and 94 times: about 2, 5 and 3 in 10.
const turnsBetweenBlasts = [[1, 2], [2, 5], [3, 3]];
const safeRows = [30, 32]; // OBS (400 of 400 blasts): with both alive the safe tile is in the three middle rows
const defeatedTicks = 1; // OBS: a dead titan is its kneeling self a tick later
const victoryTicks = 5; // inferred: the fight is over as the second titan has knelt
// WIKI: "a hidden +500% (a 6x multiplier) to ranged accuracy whenever the titans are out of melee distance", and as
// they charge and release a blast. The engine has no such multiplier for one target, so the titan's ranged defence
// bonus is lowered to what gives the same roll: (700 + 64) / 6 - 64 = 63.
const rangedDefence = 700; // TABLE
const openRangedDefence = 63;

// OBS (93 fights, 1,341 lines): what each said, by the moment, each line about as often as the others; most are both
// titans', a few one's own. An enraged titan charges a blast with the same lines as before (25 such lines, 12 different).
const sharedLines = {
  back: ["Ready to face my power!", "Here I come!", "You can't escape me!", "I'll crush you now!", "No more running, face me now!", "I'm coming for you!", "Time to feel my strength!"],
  leap: ["Time to finish this!", "This is no game anymore!", "No more holding back!", "You'll regret provoking me!", "Let's end this fight!", "Time to meet your end!", "Your time is up!", "The real battle begins now!"],
  blast: ["Can you withstand this power?", "Face the force of my fury!", "Time to taste my wrath!", "Time to face your doom!", "Let's see how you handle this!"],
  enraged: [
    "Time to show you my full strength!", "Feel the full strength of my wrath now!", "At last, I can unleash my true power!", "Finally I can unleash my true power!",
    "No more holding back! Prepare to feel my full strength!", "Now, there's nothing holding me back!", "The time has come to show you my true power!",
  ],
};
const ownLines = {
  back: { branda: ["Time to feel the strength of fire!"], eldric: ["Time to feel the strength of ice!"] },
  leap: { branda: [], eldric: [] },
  blast: {
    branda: ["Feel the heat of my wrath!", "Prepare to be scorched!", "Behold the power of fire!", "Time to feel my flames!"],
    eldric: ["Time to see the power of ice!", "Tremble before the strength of ice!", "Feel the wrath of the ice!", "Behold the power of ice!"],
  },
  enraged: { branda: ["Be prepare for the true power of fire!"], eldric: ["Be prepare for the true power of ice!"] }, // sic
};
export const royalTitansLines = Object.fromEntries(Object.entries(sharedLines).map(([moment, shared]) => [moment, { branda: [...shared, ...ownLines[moment].branda], eldric: [...shared, ...ownLines[moment].eldric] }]));
const lines = royalTitansLines;

// --- walls ---------------------------------------------------------------------------------------------------------
// OBS (93 fights, 447 walls): on a player's row about one time in four (156 walls of 447, where rows drawn at random
// would give 68), and otherwise on any row from 26 to 36, each about as often.
const wallRows = [26, 36];
const wallOnPlayerChance = [1, 4];
const wallFormTicks = 4; // WIKI, OBS
const wallDamage = [6, 12]; // WIKI: "up to 12 damage"; OBS (17 burns): 6 to 12
const wallFadeTicks = 38; // OBS: a wall starts to go 38 ticks after it stands
const wallGoneTicks = 39; // OBS: and is gone a tick later
// WIKI: fire is doused by "Water Blast or higher" or an ice spell of the Ancient Magicks, icicles melted by "Fire Blast
// or higher": that wall and the one on each side of it, with no delay to the next attack, whatever the magic bonus.
const wallSpells = {
  fire: new Set(["Water Blast", "Water Wave", "Water Surge", "Ice Rush", "Ice Burst", "Ice Blitz", "Ice Barrage"]),
  ice: new Set(["Fire Blast", "Fire Wave", "Fire Surge"]),
};

// --- elementals ----------------------------------------------------------------------------------------------------
const elementalsPerCall = 3; // WIKI, OBS
const elementalComeTicks = 2; // OBS: they come 2 ticks into the call
const elementalWakeTicks = 2; // OBS: and stand 2 ticks as they appear
const elementalSpeed = 4; // TABLE
const elementalMaxHit = 4; // TABLE (OBS: 3, 4 and 3)
const elementalFuse = [16, 41]; // OBS (93 fights, 342 of them): they blew up 16 to 41 ticks after they came
const elementalBlast = [3, 10]; // OBS: 3 to 10 (WIKI: 8 to 10) to a player beside it, a tick after it starts
// OBS (93 fights, 637 calls): the first of the column's three rows. In the first phase, at their titan's end of the
// strip: fire from row 33, 34 or 35 (35, 33 and 30 calls), ice from 25, 26 or 27 (40, 36 and 32). In the second, the
// middle rows: fire from 32 (205 of 207), ice from 28 (220 of 220).
const elementalRows = { early: { fire: [33, 35], ice: [25, 27] }, late: { fire: [32, 32], ice: [28, 28] } };
const sureMagicBonus = 70; // WIKI: from +70 magic attack a spell of the other element always hits one
const opposite = { fire: "ice", ice: "fire" };
const titanOf = { fire: "branda", ice: "eldric" };
const elementOf = { branda: "fire", eldric: "ice" };
const weakTo = { fire: "water", ice: "fire" }; // TABLE: what a fire or ice elemental is weak to

const titanDefinition = defineNpc({
  id: "royal-titan",
  move: ({ actor, config }) => config.moveTitan(actor),
  tick: ({ actor, config }) => config.titanTurn(actor),
});
const elementalDefinition = defineNpc({
  id: "royal-titans-elemental",
  move: ({ actor, context, config }) => (config.elementalWalks(actor) ? getNpcPursuitMoves(actor, context) : []),
  tick: ({ actor, context, config }) => config.elementalTurn(actor, context),
});
const wallDefinition = defineNpc({ id: "royal-titans-wall", move: false });

const animations = { idle: null, walk: null, run: null, attack: null, death: null };
const onTile = (spotAnimId, position, delayCycles = 0) => ({ spotAnimId, target: { kind: "tile", position: [...position] }, height: 0, delayCycles, onGround: true });
const onActor = (spotAnimId, actor) => ({ spotAnimId, target: buildActorVisualTarget(actor), height: 0, delayCycles: 0 });
const rowTiles = (y) => Array.from({ length: platform.maxX - platform.minX + 1 }, (_, n) => [platform.minX + n, y]);
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const elementOfSpell = (name) => combatSpells.find((spell) => spell.name === name)?.element ?? null;
const playerSpellName = (player) => {
  if (!player) return null;
  if (player.manualCastSpell) return getSpellDefinition(player.manualCastSpell)?.name ?? null;
  return getActiveSpell({ weaponId: player.equipment?.weapon, selectedStyleIndex: player.selectedAttackStyleIndex, selectedSpell: player.combatSupplies?.selectedSpell, spellbook: player.combatSupplies?.spellbook })?.name ?? null;
};
// The strip's rows a titan lands on: the three at its end.
const landingRows = { branda: [lateArena.maxY + 1, platform.maxY], eldric: [platform.minY, lateArena.minY - 1] };
const facingSouth = 0;
const facingNorth = 1024;

class RoyalTitansEncounter {
  kind = royalTitansKind;
  // Private, so the encounter's state (snapshots, digests) leaves them out: the fight's world, for the engine rules.
  #world = null;
  #arenaBase = null;
  constructor() {
    this.definitions = new NpcDefinitionRegistry([titanDefinition, elementalDefinition, wallDefinition].map((definition) => definition.register(this)));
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
    this.phase = "one"; // "one" | "leaping" | "two" | "done"
    // state: "waiting" | "leaving" | "first" | "pacing" | "second" | "away" | "returning" | "stomping" | "leap" |
    // "air" | "late" | "dead"
    this.titans = Object.fromEntries(["branda", "eldric"].map((key) => [key, {
      key, id: key, state: "waiting", at: firstCycleTick[key], walk: null, stompsLeft: 0, lastActionAt: -Infinity,
      returnRow: null, target: null, landed: false, enraged: false, enrageLine: false, nextCallAt: -Infinity, queued: [],
    }]));
    this.walls = []; // { id, kind, tile, fadesAt, goneAt }
    this.warnings = []; // { kind, row, formsAt, by }
    this.wallCount = 0;
    this.wallsFaded = 0; // walls that went on their own
    this.elementals = []; // { id, kind, cameAt, blowsAt, blowing }
    this.elementalCount = 0;
    this.elementalsKilledByWalls = 0;
    this.splashes = [];
    this.late = null; // the second phase's turns: { at, kind: "blast" | "turn", left }
    this.blast = null; // { safe, chargedAt }
    this.updateArena();
  }
  randomInt([low, high]) {
    return low + Math.floor(this.random() * (high - low + 1));
  }
  chance([times, outOf]) {
    return this.random() * outOf < times;
  }
  // One of [value, weight] pairs, by weight.
  weighted(pairs) {
    let roll = this.random() * pairs.reduce((sum, [, weight]) => sum + weight, 0);
    for (const [value, weight] of pairs) if ((roll -= weight) < 0) return value;
    return pairs.at(-1)[0];
  }
  pick(list) {
    return list[Math.floor(this.random() * list.length)];
  }
  later(ticks, task) {
    this.tasks.push({ tick: this.now + ticks, task });
  }
  // A run with two players has `context.players`; a solo run's context has none.
  players(context) {
    return (context.players ?? [context.world.getPlayer()]).filter((player) => player?.alive);
  }
  // One of them: the only one without a roll, so that a solo fight's rolls are what they were.
  anyPlayer(context) {
    const players = this.players(context);
    return players.length > 1 ? this.pick(players) : (players[0] ?? null);
  }
  actor(world, key) {
    return world.getNpc(this.titans[key].id);
  }
  living(world) {
    return Object.values(this.titans).filter((titan) => titan.state !== "dead" && this.actor(world, titan.key)?.alive);
  }

  // --- what the engine always calls ---------------------------------------------------------------------------------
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
  configureRunStart(mechanics, context) {
    this.random = createSeededRandom(this.seed);
    this.startRun();
    for (const key of ["branda", "eldric"]) {
      const titan = context?.world.actors.get(key);
      if (!titan) continue;
      titan.position = [...places[key].start];
      titan.previousPosition = [...places[key].start];
      titan.facing = stripFacing[key];
      titan.actionFacing = stripFacing[key];
      delete titan.lockedFacing;
    }
  }
  createNpcs() {
    return ["branda", "eldric"].map((key) => {
      const npcTypeId = npcTypeIds[key];
      const hp = getMonsterHitpoints(npcTypeId); // TABLE: 600
      return titanDefinition.createActor(
        {
          id: key, kind: "npc", role: "boss", npcTypeId, archetypeId: "royal-titan-" + key, size: titanSize, alive: true,
          // A dead titan stays, kneeling, though it is no longer the boss (onNpcDefeated).
          retainAfterDeath: true,
          // OBS: a titan walking faces its steps (the recordings give it no target to turn to); standing, the way
          // `actionFacing` says (stripFacing), which the renderer puts before its target.
          facesStepsWhileMoving: true,
          // OBS: each faces the strip as it appears.
          position: [...places[key].start], previousPosition: [...places[key].start], facing: stripFacing[key], actionFacing: stripFacing[key], history: new Map(),
          vitals: { hp, maxHp: hp }, formulaStats: structuredClone(getMonsterFormulaStats(npcTypeId)),
          combat: { attackSpeed: stompSpeed, attackRange: 1, attackStyle: "melee", nextActionTick: Infinity, targetId: "player", lastAttackTick: null, animations: { ...animations } },
        },
        {},
      );
    });
  }

  // --- the strip --------------------------------------------------------------------------------------------------
  // The arena from the map, cut down to the strip; walls block their tiles while they stand, and a titan the rows it
  // has landed on.
  refineArenaConfig(arena) {
    this.#arenaBase = arena;
    return this.arenaWithBlockers();
  }
  blocked([x, y]) {
    if (!onPlatform([x, y])) return true;
    for (const titan of Object.values(this.titans)) {
      if (titan.landed && y >= landingRows[titan.key][0] && y <= landingRows[titan.key][1]) return true;
    }
    return this.walls.some((wall) => wall.tile[0] === x && wall.tile[1] === y);
  }
  arenaWithBlockers() {
    const base = this.#arenaBase;
    if (!base?.collisionMap) return base;
    const map = base.collisionMap;
    const getFlag = (x, y) => (map.getFlag(x, y) !== -1 && this.blocked([x, y]) ? map.getFlag(x, y) | CollisionFlag.OBJECT : map.getFlag(x, y));
    const open = [];
    for (let y = platform.minY; y <= platform.maxY; y++) for (const tile of rowTiles(y)) if (!this.blocked(tile)) open.push(tileKey(tile));
    return {
      bounds: base.bounds,
      walkableTiles: new Set(base.walkableTiles ? open.filter((tile) => base.walkableTiles.has(tile)) : open),
      collisionMap: { sizeX: map.sizeX, sizeY: map.sizeY, getFlag, hasFlag: (x, y, mask) => { const flag = getFlag(x, y); return flag !== -1 && (flag & mask) !== 0; } },
    };
  }
  updateArena() {
    if (this.#arenaBase) setArenaConfig(this.arenaWithBlockers(), getArenaDefaultWalkable());
  }

  // --- every tick ---------------------------------------------------------------------------------------------------
  // Before the NPCs: what is due, then each titan's next step. The player is where he was as the last tick ended.
  resolveHazards(context) {
    this.now = context.tick;
    this.#world = context.world;
    for (let due = this.takeDueTask(); due; due = this.takeDueTask()) due.task(context);
    if (this.phase !== "done") {
      this.splash(context);
      this.tendWalls(context);
      this.tendElementals(context);
      this.advancePhase(context);
      for (const titan of this.living(context.world)) this.titanStep(titan, context);
      if (this.phase === "two") this.lateTurn(context);
      for (const titan of Object.values(this.titans)) this.setRangedDefence(titan, context.world);
    }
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
  // `marks`: what audio.js hears a moment by, beyond its graphics and animations.
  visual(context, { animations: clips = [], graphics = [] }, marks = {}) {
    emitInfernoVisual(context.tickEvents, { animations: clips.map(([actorId, clipId]) => ({ actorId, clipId, delayCycles: 0 })), projectiles: [], graphics, ...marks });
  }
  say(context, actorId, text) {
    context.tickEvents.emit({ type: "overhead_text", anchor: { kind: "actor", actorId }, overheadText: text, overheadCycle: 5 });
  }
  hurt(context, baseDamage, source, player = context.world.getPlayer()) {
    if (player?.alive) this.pending.push({ baseDamage, attackType: "typeless", source, playerPosition: [...player.position], ...(context.players ? { targetPlayerId: player.id } : {}) });
  }
  // WIKI: six times the ranged accuracy on a titan away from the strip (until it "turns around to re-engage in Melee
  // combat") and as it charges and releases a blast.
  setRangedDefence(titan, world) {
    const actor = this.actor(world, titan.key);
    if (!actor?.formulaStats?.defensive) return;
    const open = ["leaving", "first", "pacing", "second", "away"].includes(titan.state) || (this.blast !== null && this.now <= this.blast.chargedAt + blastHitTicks[2]);
    const bonus = open ? openRangedDefence : rangedDefence;
    Object.assign(actor.formulaStats.defensive, { rangedLight: bonus, rangedStandard: bonus, rangedHeavy: bonus });
  }

  // --- the first phase: a titan's round ---------------------------------------------------------------------------
  titanStep(titan, context) {
    const actor = this.actor(context.world, titan.key);
    const players = this.players(context);
    const arrived = titan.walk !== null && sameTile(actor.position, titan.walk);
    if (arrived) {
      titan.walk = null;
      actor.actionFacing = actor.facing; // its last step's way, until it acts
    }
    switch (titan.state) {
      case "waiting": // beside the strip: off to its side's far column
        if (this.now >= titan.at - turnBeforeLeavingTicks) actor.actionFacing = awayFacing[titan.key];
        if (this.now < titan.at) return;
        titan.walk = [places[titan.key].awayX, actor.position[1]];
        titan.state = "leaving";
        return;
      case "leaving":
        if (!arrived) return;
        titan.state = "first";
        titan.at = this.now + actionAfterLeavingTicks;
        return;
      case "first":
        if (this.now < titan.at) return;
        this.act(titan, this.calls(titan, context.world) ? "summon" : "wall", context);
        titan.state = "pacing";
        titan.at = this.now + paceAfterTicks;
        titan.pacing = false;
        return;
      case "pacing": {
        if (this.now < titan.at) return;
        if (!titan.pacing) {
          // Along its side, to a row on the other side of row 30.
          const from = actor.position[1];
          const rows = paceRows.filter((y) => (from < paceMiddleRow ? y > paceMiddleRow : from > paceMiddleRow ? y < paceMiddleRow : true));
          titan.walk = [actor.position[0], this.pick(rows)];
          titan.pacing = true;
          return;
        }
        if (!arrived) return;
        titan.state = "second";
        titan.at = this.now + secondActionAfterPaceTicks;
        return;
      }
      case "second":
        if (this.now < titan.at) return;
        this.act(titan, this.calls(titan, context.world) ? "summon" : "wall", context);
        titan.state = "away";
        titan.at = this.now + returnAfterTicks;
        titan.returnRow = null;
        this.later(returnAimTicks, (ctx) => {
          // OBS (duo): the rows of either player (of two on different rows, each titan's own choice).
          if (titan.state === "away") titan.returnRow = this.anyPlayer(ctx)?.position[1] ?? null;
        });
        this.later(returnLineTicks, (ctx) => {
          if (titan.state === "away") this.say(ctx, titan.id, this.pick(lines.back[titan.key]));
        });
        return;
      case "away":
        if (this.now < titan.at) return;
        // Its middle row on the player's.
        titan.walk = [places[titan.key].meleeX, clamp((titan.returnRow ?? this.anyPlayer(context)?.position[1] ?? actor.position[1] + 1) - 1, titanRows.minY, titanRows.maxY)];
        titan.state = "returning";
        return;
      case "returning":
        if (!arrived) return;
        titan.state = "stomping";
        titan.at = this.now + stompAfterReturnTicks;
        titan.stompsLeft = stompsPerVisit + (this.chance(fifthStompChance) ? 1 : 0);
        titan.target = this.anyPlayer(context)?.id ?? null;
        return;
      case "stomping": {
        if (this.now < titan.at) return;
        // Its own player: the other, once he is dead.
        const target = players.find((player) => player.id === titan.target) ?? players[0];
        const inRows = Boolean(target) && target.position[1] >= actor.position[1] && target.position[1] <= actor.position[1] + titanSize - 1;
        // OBS: with him out of its rows, at any stomp, it casts instead and goes.
        if (!inRows) {
          this.act(titan, this.calls(titan, context.world) ? "summon" : "wall", context);
          titan.stompsLeft = 0;
        } else {
          this.stomp(titan, context, true);
          titan.stompsLeft--;
        }
        if (titan.stompsLeft > 0) titan.at = this.now + stompSpeed;
        else {
          titan.state = "waiting";
          titan.at = this.now + nextCycleTicks;
        }
        return;
      }
      case "leap":
        if (this.now >= titan.at) this.leap(titan, context);
        return;
      default:
        return;
    }
  }
  // WIKI: "once either Titan has taken 100 damage".
  summonsYet(world) {
    return ["branda", "eldric"].some((key) => {
      const actor = this.actor(world, key);
      return actor && actor.vitals.maxHp - actor.vitals.hp >= summonAfterDamage;
    });
  }
  // Whether its cast or turn now is a call of elementals.
  calls(titan, world) {
    if (this.now < titan.nextCallAt || !this.summonsYet(world)) return false;
    const kind = elementOf[titan.key];
    return !this.elementals.some((elemental) => elemental.kind === kind && world.getNpc(elemental.id)?.alive);
  }
  act(titan, action, context) {
    titan.lastActionAt = this.now;
    this.faceStrip(titan, context.world);
    if (action === "wall") this.castWall(titan, context);
    else this.summon(titan, context);
  }
  // One step a tick toward where it walks, both ways at once first (OBS).
  moveTitan(actor) {
    const titan = this.titans[actor.id];
    if (!actor.alive || !titan?.walk || sameTile(actor.position, titan.walk)) return [];
    const next = [actor.position[0] + Math.sign(titan.walk[0] - actor.position[0]), actor.position[1] + Math.sign(titan.walk[1] - actor.position[1])];
    delete actor.actionFacing; // its steps
    return [{ npcId: actor.id, path: [next] }];
  }
  // Cast or stomp, it turns to the strip.
  faceStrip(titan, world) {
    const actor = this.actor(world, titan.key);
    if (actor) actor.actionFacing = stripFacing[titan.key];
  }
  // What resolveHazards rolled for it this tick: its stomp.
  titanTurn(actor) {
    const titan = this.titans[actor.id];
    const npcAttacks = titan?.queued ?? [];
    if (titan) titan.queued = [];
    return { environmentalDamages: [], npcAttacks: actor.alive ? npcAttacks : [] };
  }

  // The stomp: its animation, the wave across the rows it strikes, and the hit a tick later on a player in them
  // (`hits`). WIKI: melee, up to 26. inferred: crush, the formula's roll against the player's defence.
  stomp(titan, context, hits) {
    const actor = this.actor(context.world, titan.key);
    titan.lastActionAt = this.now;
    this.faceStrip(titan, context.world);
    const rows = this.stompRows(titan, actor, context.world);
    // OBS: the wave leaves the titan and crosses the strip, each column 2 cycles after the one before.
    const column = (x) => (this.phase === "two" ? 0 : titan.key === "branda" ? x - platform.minX : platform.maxX - x);
    this.visual(context, { animations: [[titan.id, "stomp"]], graphics: rows.flatMap((y) => rowTiles(y).map((tile) => onTile(spotAnims.stomp, tile, column(tile[0]) * 2))) });
    if (!hits) return;
    // Every player it strikes: in its own three rows in the first phase, anywhere on the strip in the second.
    const own = [0, 1, 2].map((n) => actor.position[1] + n);
    for (const player of this.players(context)) {
      if (this.phase !== "two" && !own.includes(player.position[1])) continue;
      const attack = rollNpcAttack({
        attacker: actor,
        target: player,
        plan: { formulaStyle: "melee_crush", damageType: "melee", attackKind: "melee_crush", maxHit: stompMaxHit, impactDelayTicks: stompLandTicks, sourceDeathPolicy: "cancel-before-impact" },
        random: this.random,
      });
      if (!attack) throw new TypeError("Missing formula stats for a Royal Titan");
      titan.queued.push(titan.enraged ? { ...attack, prayerReduction: enragedThroughPrayer } : attack);
    }
  }
  // First phase: its own three rows. Second (WIKI: the whole strip): OBS the wave on the four rows nearest it with
  // both alive, on all seven with one.
  stompRows(titan, actor, world) {
    if (this.phase !== "two") return [0, 1, 2].map((n) => actor.position[1] + n);
    const rows = [];
    for (let y = lateArena.minY; y <= lateArena.maxY; y++) rows.push(y);
    if (this.living(world).length < 2) return rows;
    return titan.key === "branda" ? rows.slice(-4) : rows.slice(0, 4);
  }

  // --- walls ----------------------------------------------------------------------------------------------------------
  // `onRow`: a practice wall's row (executeCommand); a titan's own comes on any of the rows walls come on.
  castWall(titan, context, onRow = null) {
    const kind = elementOf[titan.key];
    const row = onRow ?? (this.chance(wallOnPlayerChance) ? (this.anyPlayer(context)?.position[1] ?? null) : null) ?? this.randomInt(wallRows);
    const actor = this.actor(context.world, titan.key);
    this.visual(context, {
      animations: [[titan.id, "wall"]],
      graphics: [...(titan.key === "branda" ? [onActor(spotAnims.brandaWall, actor)] : []), ...rowTiles(row).map((tile) => onTile(kind === "fire" ? spotAnims.fireWallComing : spotAnims.iciclesComing, tile))],
    });
    this.warnings.push({ kind, row, formsAt: this.now + wallFormTicks, by: titan.key });
  }
  tendWalls(context) {
    const players = this.players(context);
    let changed = false;
    for (const warning of this.warnings.filter((entry) => entry.formsAt <= this.now)) {
      // The second phase has begun since: nothing forms on rows a titan has taken.
      for (const tile of rowTiles(warning.row)) {
        if (this.blockedByTitan(tile)) continue;
        const onIt = players.filter((player) => sameTile(player.position, tile));
        if (onIt.length) {
          for (const player of onIt) this.hurt(context, wallDamage, warning.kind === "fire" ? "Fire" : "Icicles", player); // WIKI: and no wall forms there
          continue;
        }
        const there = this.walls.find((wall) => sameTile(wall.tile, tile));
        if (there?.kind === warning.kind) continue;
        if (there) {
          this.removeWall(there, context); // OBS: fire and icicles on one tile destroy each other
          changed = true;
          continue;
        }
        this.raiseWall(warning.kind, tile, context);
        changed = true;
        // OBS: an elemental of the other element on the tile dies as the wall forms (WIKI: "kill them instantly").
        for (const elemental of this.elementals.filter((entry) => entry.kind !== warning.kind)) {
          const npc = context.world.getNpc(elemental.id);
          if (npc?.alive && sameTile(npc.position, tile)) this.strikeElemental(elemental, npc.vitals.hp, context, true);
        }
      }
    }
    this.warnings = this.warnings.filter((entry) => entry.formsAt > this.now);
    for (const wall of [...this.walls]) {
      if (this.now === wall.fadesAt) this.visual(context, { graphics: [onTile(wall.kind === "fire" ? spotAnims.fireWallGone : spotAnims.iciclesGone, wall.tile)] });
      if (this.now >= wall.goneAt) {
        this.removeWall(wall, context, false);
        this.wallsFaded++;
        changed = true;
      }
    }
    if (changed) this.updateArena();
  }
  blockedByTitan([, y]) {
    return Object.values(this.titans).some((titan) => titan.landed && y >= landingRows[titan.key][0] && y <= landingRows[titan.key][1]);
  }
  raiseWall(kind, tile, context) {
    const id = `royal-titans-${kind === "fire" ? "fire" : "icicles"}-${++this.wallCount}`;
    context.spawnNpc(wallDefinition.createActor(
      {
        id, kind: "npc", role: "minion", npcTypeId: kind === "fire" ? npcTypeIds.fire : npcTypeIds.icicles, archetypeId: "royal-titans-wall", size: 1, alive: true,
        position: [...tile], previousPosition: [...tile], facing: 0, history: new Map(), spawnTick: context.tick, blocksNpcMovement: false, passThruNpcs: true,
        // CACHE: a hitpoint, and every level 1. The right spell always takes it (WIKI); nothing else touches it (validateAttack).
        vitals: { hp: 1, maxHp: 1 },
        formulaStats: {
          levels: { attack: 1, strength: 1, defence: 1, ranged: 1, magic: 1 },
          offensive: { atk: 0, ranged: 0, magic: 0, str: 0, rangedStr: 0, magicStr: 0 },
          defensive: { stab: 0, slash: 0, crush: 0, rangedLight: 0, rangedStandard: 0, rangedHeavy: 0, magic: 0 },
          alwaysAccuratePlayerHit: true,
        },
        combat: { attackSpeed: 4, attackRange: 1, attackStyle: "melee", nextActionTick: Infinity, targetId: null, lastAttackTick: null, animations: { ...animations } },
      },
      {},
    ));
    this.walls.push({ id, kind, tile: [...tile], fadesAt: this.now + wallFadeTicks, goneAt: this.now + wallGoneTicks });
  }
  removeWall(wall, context, withGraphic = true) {
    this.walls = this.walls.filter((other) => other !== wall);
    if (withGraphic) this.visual(context, { graphics: [onTile(wall.kind === "fire" ? spotAnims.fireWallGone : spotAnims.iciclesGone, wall.tile)] });
    if (context.world.getNpc(wall.id)) context.despawnNpc(wall.id);
  }
  wallOf(npc) {
    return wallDefinition.isActor(npc) ? (this.walls.find((wall) => wall.id === npc.id) ?? null) : null;
  }

  // --- elementals -----------------------------------------------------------------------------------------------------
  summon(titan, context) {
    const kind = elementOf[titan.key];
    const actor = this.actor(context.world, titan.key);
    titan.nextCallAt = this.now + this.randomInt(callWaitTicks);
    this.visual(context, { animations: [[titan.id, "summon"]], graphics: titan.key === "branda" ? [onActor(spotAnims.brandaSummon, actor)] : [] });
    this.later(elementalComeTicks, (ctx) => {
      if (this.phase === "done" || !this.actor(ctx.world, titan.key)?.alive) return;
      const x = this.randomInt([platform.minX, platform.maxX]);
      const first = this.randomInt((this.phase === "one" ? elementalRows.early : elementalRows.late)[kind]);
      // OBS (duo): a call's three all go for one player, either as often (180 calls and 186).
      const targetId = this.anyPlayer(ctx)?.id ?? "player";
      for (let n = 0; n < elementalsPerCall; n++) this.spawnElemental(kind, [x, first + n], ctx, n === 0, targetId);
    });
  }
  spawnElemental(kind, position, context, firstOfCall = false, targetId = "player") {
    const npcTypeId = kind === "fire" ? npcTypeIds.fireElemental : npcTypeIds.iceElemental;
    const id = `royal-titans-${kind}-elemental-${++this.elementalCount}`;
    const hp = getMonsterHitpoints(npcTypeId); // TABLE: 40
    context.spawnNpc(elementalDefinition.createActor(
      {
        id, kind: "npc", role: "minion", npcTypeId, archetypeId: "royal-titans-" + kind + "-elemental", size: 1, alive: true,
        position: [...position], previousPosition: [...position], facing: 0, history: new Map(), spawnTick: context.tick,
        passThruNpcs: true, blocksNpcMovement: false, // WIKI: "can stack on each other"
        vitals: { hp, maxHp: hp }, formulaStats: structuredClone(getMonsterFormulaStats(npcTypeId)),
        combat: { attackSpeed: elementalSpeed, attackRange: 1, attackStyle: "melee", nextActionTick: context.tick + elementalWakeTicks + 1, targetId, lastAttackTick: null, animations: { ...animations } },
      },
      {},
    ));
    // royalTitansCall: the call's sound is heard once, from the first of the three (audio.js).
    this.visual(context, { animations: [[id, "appear"]], graphics: [onTile(kind === "fire" ? spotAnims.fireElementalAppear : spotAnims.iceElementalAppear, position)] }, firstOfCall ? { royalTitansCall: true } : {});
    this.elementals.push({ id, kind, cameAt: this.now, blowsAt: this.now + this.randomInt(elementalFuse), blowing: false });
  }
  elementalOf(npc) {
    return elementalDefinition.isActor(npc) ? (this.elementals.find((entry) => entry.id === npc.id) ?? null) : null;
  }
  elementalWalks(npc) {
    const elemental = this.elementalOf(npc);
    return Boolean(elemental) && npc.alive && !elemental.blowing && this.now > elemental.cameAt + elementalWakeTicks;
  }
  // Beside the player, a hit: up to 4 (TABLE), every 4 ticks. inferred: crush.
  elementalTurn(npc, context) {
    const idle = { environmentalDamages: [] };
    const elemental = this.elementalOf(npc);
    // The player it came for; the other, once he is dead.
    const players = this.players(context);
    const player = players.find((each) => each.id === npc.combat.targetId) ?? players[0];
    if (player && npc.combat.targetId !== player.id) npc.combat.targetId = player.id;
    if (!elemental || !npc.alive || elemental.blowing || !player || context.tick < npc.combat.nextActionTick) return idle;
    if (!isNpcInAttackRange(npc, player, 1)) return idle;
    const attack = rollNpcAttack({
      attacker: npc,
      target: player,
      plan: { formulaStyle: "melee_crush", damageType: "melee", attackKind: "melee_crush", maxHit: elementalMaxHit, impactDelayTicks: 0, sourceDeathPolicy: "cancel-before-impact" },
      random: this.random,
    });
    if (!attack) throw new TypeError("Missing formula stats for a Royal Titans elemental");
    this.visual(context, { animations: [[npc.id, "attack"]] });
    npc.combat.lastAttackTick = context.tick;
    npc.combat.nextActionTick = context.tick + elementalSpeed;
    return { environmentalDamages: [], npcAttacks: [attack] };
  }
  // Each blows itself up in time: the tick after it starts, a player on or beside its tile is hurt; a tick more and
  // it is gone.
  tendElementals(context) {
    for (const elemental of [...this.elementals]) {
      const npc = context.world.getNpc(elemental.id);
      if (!npc?.alive) continue;
      if (!elemental.blowing && this.now >= elemental.blowsAt) {
        elemental.blowing = true;
        this.visual(context, { animations: [[elemental.id, "explode"]], graphics: [onTile(elemental.kind === "fire" ? spotAnims.fireElementalExplode : spotAnims.iceElementalExplode, npc.position)] });
      } else if (elemental.blowing && this.now === elemental.blowsAt + 1) {
        for (const player of this.players(context)) {
          if (Math.max(Math.abs(player.position[0] - npc.position[0]), Math.abs(player.position[1] - npc.position[1])) <= 1) {
            this.hurt(context, elementalBlast, elemental.kind === "fire" ? "Fire elemental" : "Ice elemental", player);
          }
        }
      } else if (elemental.blowing && this.now >= elemental.blowsAt + 2) {
        this.elementals = this.elementals.filter((other) => other !== elemental);
        context.despawnNpc(elemental.id);
      }
    }
  }
  // A hit on an elemental that is not the player's own: a wall forming on it, or the player's spell striking the
  // ones beside its target. The engine wants an NPC behind every such hit: a titan that lives.
  strikeElemental(elemental, damage, context, byWall = false) {
    const source = this.living(context.world)[0];
    if (!source) return;
    elemental.byWall = byWall;
    context.queueNpcHit({ attackerId: source.id, targetId: elemental.id, style: "magic", attackKind: "magic_fire", rolledDamage: damage, accuracySucceeded: true, impactDelayTicks: 0, sourceDeathPolicy: "persist" });
  }
  // WIKI: water spells on fire elementals and fire spells on ice elementals "will hit all elementals in a 3x3 area".
  // The hit on the target is the engine's; the ones beside it as it lands are struck for as much the tick after (the
  // engine's rules see a hit as it lands, and add none).
  splash(context) {
    for (const { ids, damage } of this.splashes) {
      for (const elemental of this.elementals.filter((entry) => ids.includes(entry.id))) {
        if (context.world.getNpc(elemental.id)?.alive) this.strikeElemental(elemental, damage, context);
      }
    }
    this.splashes = [];
  }
  // The elementals of a kind on or beside a tile, but for one: those a spell on that one strikes too.
  beside(target, kind) {
    return this.elementals
      .filter((entry) => entry.kind === kind && entry.id !== target.id)
      .filter((entry) => {
        const npc = this.#world?.getNpc(entry.id);
        return npc?.alive && Math.max(Math.abs(npc.position[0] - target.position[0]), Math.abs(npc.position[1] - target.position[1])) <= 1;
      })
      .map((entry) => entry.id);
  }
  spellBeats(spellName, kind) {
    return spellName !== null && spellName !== undefined && elementOfSpell(spellName) === weakTo[kind];
  }

  // --- the second phase -------------------------------------------------------------------------------------------------
  // WIKI: once either titan is at 35%. A titan killed outright sets the other off too.
  advancePhase(context) {
    if (this.phase !== "one") return;
    const due = ["branda", "eldric"].some((key) => {
      const actor = this.actor(context.world, key);
      return !actor?.alive || actor.vitals.hp <= actor.vitals.maxHp * lateThreshold;
    });
    if (!due) return;
    this.phase = "leaping";
    for (const titan of this.living(context.world)) {
      titan.state = "leap";
      titan.walk = null;
      titan.at = Math.max(this.now + 1, titan.lastActionAt + leapAfterActionTicks);
    }
  }
  landingTiles(key) {
    const tiles = [];
    for (let y = landingRows[key][0]; y <= landingRows[key][1]; y++) tiles.push(...rowTiles(y));
    return tiles;
  }
  leap(titan, context) {
    const actor = this.actor(context.world, titan.key);
    const fire = titan.key === "branda";
    titan.state = "air";
    delete actor.actionFacing;
    this.say(context, titan.id, this.pick(lines.leap[titan.key]));
    this.visual(context, {
      animations: [[titan.id, "leap"]],
      graphics: [...(fire ? [onActor(spotAnims.brandaLeap, actor)] : []), ...this.landingTiles(titan.key).map((tile) => onTile(fire ? spotAnims.fireLanding : spotAnims.iceLanding, tile))],
    });
    // OBS: walls on the rows it lands on go as it leaps.
    for (const wall of this.walls.filter((entry) => this.landingTiles(titan.key).some((tile) => sameTile(tile, entry.tile)))) this.removeWall(wall, context);
    this.updateArena();
    this.later(leapTicks, (ctx) => this.land(titan, ctx));
  }
  land(titan, context) {
    const actor = this.actor(context.world, titan.key);
    if (!actor?.alive || titan.state !== "air") return;
    const fire = titan.key === "branda";
    actor.position = [...places[titan.key].late];
    actor.previousPosition = [...places[titan.key].late];
    actor.movementPath = [];
    actor.facing = fire ? facingSouth : facingNorth;
    actor.lockedFacing = actor.facing;
    titan.state = "late";
    titan.landed = true;
    this.visual(context, { animations: [[titan.id, "appear"]], graphics: fire ? [onActor(spotAnims.brandaLand, actor)] : [] });
    // WIKI: a player where it lands takes 15 to 30 and is thrown clear. inferred: to the nearest row left.
    for (const player of this.players(context)) {
      if (!this.landingTiles(titan.key).some((tile) => sameTile(tile, player.position))) continue;
      this.hurt(context, leapDamage, fire ? "Branda the Fire Queen" : "Eldric the Ice King", player);
      context.teleportPlayer([player.position[0], fire ? lateArena.maxY : lateArena.minY], player.facing, context.players ? player.id : undefined);
    }
    this.updateArena();
    this.armLate(context.world);
  }
  // The second phase's turns start once every living titan stands on the strip.
  armLate(world) {
    if (this.phase !== "leaping") return;
    const living = this.living(world);
    if (living.length === 0 || living.some((titan) => !titan.landed)) return;
    this.phase = "two";
    this.late = { at: this.now + firstBlastTicks, kind: "blast", left: 0 };
  }
  // OBS: the titans act together: a blast, then one to three turns 7 ticks apart (a stomp or a call of elementals
  // each), then the next blast.
  lateTurn(context) {
    if (this.blast) this.blastStep(context);
    if (!this.late) return;
    const living = this.living(context.world);
    // OBS (2 of 2): an enraged titan says so at its next turn, or the tick before the blast it charges next.
    if (this.now >= this.late.at - (this.late.kind === "blast" ? 1 : 0)) {
      for (const titan of living) {
        if (!titan.enraged || titan.enrageLine) continue;
        titan.enrageLine = true;
        this.say(context, titan.id, this.pick(lines.enraged[titan.key]));
      }
    }
    if (this.now < this.late.at) return;
    if (this.late.kind === "blast") {
      this.chargeBlast(living, context);
      this.late = { at: this.now + afterBlastTicks, kind: "turn", left: this.weighted(turnsBetweenBlasts) };
      return;
    }
    for (const titan of living) {
      if (this.calls(titan, context.world)) this.act(titan, "summon", context);
      else this.stomp(titan, context, true);
    }
    this.late = this.late.left > 1 ? { at: this.now + stompSpeed, kind: "turn", left: this.late.left - 1 } : { at: this.now + blastAfterActionTicks, kind: "blast", left: 0 };
  }
  // The safe tile: any column; a middle row with both alive, the row furthest from an enraged titan (WIKI, OBS 3 of 3).
  chargeBlast(living, context) {
    const alone = living.length === 1 ? living[0] : null;
    const row = alone ? (alone.key === "branda" ? lateArena.minY : lateArena.maxY) : this.randomInt(safeRows);
    this.blast = { safe: [this.randomInt([platform.minX, platform.maxX]), row], chargedAt: this.now };
    for (const titan of living) {
      titan.lastActionAt = this.now;
      const actor = this.actor(context.world, titan.key);
      this.visual(context, { animations: [[titan.id, "charge"]], graphics: titan.key === "branda" ? [onActor(spotAnims.brandaCharge, actor)] : [] });
      const line = this.pick(lines.blast[titan.key]);
      this.later(1, (ctx) => this.actor(ctx.world, titan.key)?.alive && this.say(ctx, titan.id, line));
    }
  }
  // Whose burst a tile takes: OBS, the tiles before the safe one, row by row from the south-west, are Eldric's ice
  // and those after it Branda's fire; an enraged titan's burst takes them all. The safe tile takes none.
  blastElement(tile, world) {
    const { safe } = this.blast;
    if (sameTile(tile, safe)) return null;
    const living = this.living(world);
    if (living.length === 1) return elementOf[living[0].key];
    const before = tile[1] < safe[1] || (tile[1] === safe[1] && tile[0] < safe[0]);
    const kind = before ? "ice" : "fire";
    return living.some((titan) => titan.key === titanOf[kind]) ? kind : null; // WIKI, OBS: a dead titan's tiles are not struck
  }
  blastStep(context) {
    const since = this.now - this.blast.chargedAt;
    const living = this.living(context.world);
    if (since === blastReleaseTicks) {
      // royalTitansBlast: the bursts' sounds are heard once, however many titans release it (audio.js).
      for (const [n, titan] of living.entries()) this.visual(context, { animations: [[titan.id, "blast"]], graphics: titan.key === "branda" ? [onActor(spotAnims.brandaBlast, this.actor(context.world, titan.key))] : [] }, n === 0 ? { royalTitansBlast: true } : {});
    }
    if (blastHitTicks.includes(since) && living.length > 0) {
      const graphics = [];
      for (let y = lateArena.minY; y <= lateArena.maxY; y++) {
        for (const tile of rowTiles(y)) {
          const kind = this.blastElement(tile, context.world);
          if (kind) graphics.push(onTile(kind === "fire" ? spotAnims.fireBlast : spotAnims.iceBlast, tile));
        }
      }
      this.visual(context, { graphics });
      // OBS (duo): one safe tile for both.
      for (const player of this.players(context)) if (this.blastElement(player.position, context.world)) this.hurt(context, blastDamage, "Elemental Blast", player);
    }
    if (since >= safeTileGoneTicks) this.blast = null;
  }

  // --- the player's hits ------------------------------------------------------------------------------------------------
  getEngineRules() {
    const spellOf = (context) => playerSpellName(context?.player ?? this.#world?.getPlayer());
    const meltsWall = (target, spellName) => {
      const wall = this.wallOf(target);
      return wall !== null && wallSpells[wall.kind].has(spellName);
    };
    const beatsElemental = (target, spellName) => {
      const elemental = this.elementalOf(target);
      return elemental !== null && this.spellBeats(spellName, elemental.kind);
    };
    return {
      // A wall is touched by the spells that take it away, and by nothing else.
      validateAttack: (attackKind, targetId, context) => {
        const target = context?.world?.getNpc?.(targetId) ?? this.#world?.getNpc(targetId);
        if (!target || !this.wallOf(target)) return null;
        return attackKind.startsWith("magic") && meltsWall(target, spellOf(context)) ? null : false;
      },
      // WIKI: from +70 magic attack, a water spell always hits a fire elemental and a fire spell an ice one.
      playerAlwaysAccurate: (context, attack) =>
        attack?.style === "magic" && beatsElemental(attack.target, spellOf(context)) && (context.player.equipmentStats?.attackMagic ?? 0) >= sureMagicBonus,
      // WIKI: and they "will always deal their max hit".
      playerMinimumHit: (maximum, context, attack) => (attack?.style === "magic" && beatsElemental(attack.target, spellOf(context)) ? maximum : 0),
      playerDamageOnNpc: (damage, { target, attack }) => {
        if (this.wallOf(target)) return meltsWall(target, attack?.spellId) ? target.vitals.hp : 0;
        const elemental = this.elementalOf(target);
        if (elemental && damage > 0 && this.spellBeats(attack?.spellId, elemental.kind)) this.splashes.push({ ids: this.beside(target, elemental.kind), damage });
        return damage;
      },
      // WIKI: a wall is destroyed "without incurring any attack delays". inferred: a weapon that is ready stays ready;
      // one that cools down still has to.
      playerAttackKeepsReady: (target) => meltsWall(target, spellOf(null)),
    };
  }

  // --- debug actions ---------------------------------------------------------------------------------------------------
  // Run at the start of the next tick, as a task of resolveHazards (which has the tick's events); null when it does not
  // apply now.
  executeCommand(command, context) {
    if (command?.encounter !== royalTitansKind) return null;
    const living = this.living(context.world);
    if (living.length === 0) return null;
    const now = (task) => {
      this.tasks.push({ tick: context.tick, task });
      return { gameEvents: [] };
    };
    if (command.type === wallNowCommand.type) {
      // Walls come in the first phase alone (OBS). Branda's fire, or Eldric's icicles if she is down.
      if (this.phase !== "one") return null;
      const titan = living.find((each) => each.key === (command.titan ?? "branda")) ?? living[0];
      const [, y] = context.playerPos;
      const row = y >= wallRows[0] && y <= wallRows[1] ? y : null;
      return now((ctx) => this.phase === "one" && this.castWall(titan, ctx, row));
    }
    if (command.type === elementalsNowCommand.type) {
      if (this.phase !== "one" && this.phase !== "two") return null;
      return now((ctx) => {
        for (const titan of this.living(ctx.world)) this.summon(titan, ctx);
      });
    }
    if (command.type === blastNowCommand.type) {
      if (this.phase !== "two" || this.blast || this.late?.kind === "blast") return null;
      return now(() => {
        if (this.phase === "two" && !this.blast) this.late = { at: this.now, kind: "blast", left: 0 };
      });
    }
    return null;
  }

  onNpcDefeated(defeat, context, completionOwnership) {
    const wall = this.walls.find((entry) => entry.id === defeat.npcId);
    if (wall) {
      // WIKI: the wall and the one on each side of it.
      const taken = this.walls.filter((entry) => entry.kind === wall.kind && entry.tile[1] === wall.tile[1] && Math.abs(entry.tile[0] - wall.tile[0]) <= 1);
      for (const each of taken) this.removeWall(each, context);
      this.updateArena();
      return;
    }
    const elemental = this.elementals.find((entry) => entry.id === defeat.npcId);
    if (elemental) {
      this.elementals = this.elementals.filter((entry) => entry !== elemental);
      const npc = context.world.getNpc(elemental.id);
      if (npc) this.visual(context, { graphics: [onTile(elemental.kind === "fire" ? spotAnims.fireElementalDeath : spotAnims.iceElementalDeath, npc.position)] });
      // WIKI: each elemental the player kills takes a tick off the wait for his next attack.
      if (elemental.byWall) this.elementalsKilledByWalls++;
      else context.grantNextAttackSpeedup?.("player", 1); // with two players: the first's, whoever killed it (the kill names no one)
      return;
    }
    const titan = this.titans[defeat.npcId];
    if (!titan) return;
    titan.state = "dead";
    titan.walk = null;
    titan.queued = [];
    this.warnings = this.warnings.filter((warning) => warning.by !== titan.key);
    // OBS: a tick later it is its kneeling self.
    this.later(defeatedTicks, (ctx) => {
      const actor = ctx.world.getNpc(titan.id);
      if (!actor || actor.alive) return;
      actor.npcTypeId = npcTypeIds[titan.key + "Defeated"];
      this.visual(ctx, { animations: [[titan.id, "defeated"]] });
    });
    const survivor = this.living(context.world)[0];
    if (survivor) {
      // The boss is the one left: the health bar, and the set-up's boss health, go to it (the bar shows the first
      // NPC whose role is "boss", dead or not, when the player's target is dead).
      const dead = context.world.getNpc(titan.id);
      if (dead) dead.role = "defeated";
      survivor.enraged = true; // WIKI
      this.armLate(context.world);
      return;
    }
    // Both down: the fight is won, and what they made goes with them.
    this.phase = "done";
    this.blast = null;
    this.late = null;
    this.warnings = [];
    this.pending = [];
    for (const each of [...this.walls]) this.removeWall(each, context);
    for (const each of this.elementals) if (context.world.getNpc(each.id)) context.despawnNpc(each.id);
    this.elementals = [];
    this.updateArena();
    if (completionOwnership !== "encounter-owned") return;
    this.outcome = { phase: "resolving", decisiveTick: defeat.tick, completionTick: defeat.tick + victoryTicks, primaryActorId: titan.id, completionActorIds: [brandaId, eldricId] };
  }
  getOutcome() {
    return this.outcome;
  }
  // What a script reads (tools/determinism/scenarios/royal-titans.mjs) and the scene draws (presentation.js).
  getSnapshot() {
    const titan = ({ state, at, enraged, landed }) => ({ state, at, enraged, landed });
    return {
      kind: this.kind,
      state: {
        phase: this.phase,
        branda: titan(this.titans.branda),
        eldric: titan(this.titans.eldric),
        warnings: this.warnings.map(({ kind, row, formsAt }) => ({ kind, row, formsAt })),
        walls: this.walls.map(({ kind, tile, goneAt }) => ({ kind, tile: [...tile], goneAt })),
        elementals: this.elementals.map(({ id, kind, blowing }) => ({ id, kind, blowing })),
        wallsFaded: this.wallsFaded,
        elementalsKilledByWalls: this.elementalsKilledByWalls,
        nextTurn: this.late ? { at: this.late.at, kind: this.late.kind } : null,
        blast: this.blast ? { safe: [...this.blast.safe], chargedAt: this.blast.chargedAt, hitsAt: blastHitTicks.map((ticks) => this.blast.chargedAt + ticks) } : null,
      },
      visuals: {},
    };
  }
  getNpcDamageSourceLabel(npcId) {
    if (npcId === brandaId) return "Branda the Fire Queen";
    if (npcId === eldricId) return "Eldric the Ice King";
    return npcId.includes("fire") ? "Fire elemental" : "Ice elemental";
  }
  getNpcDefinitions() {
    return this.definitions;
  }
  processNpcTick(npc, context) {
    return this.definitions.tick(npc, { ...context, random: this.random });
  }
}

export const royalTitansDefinition = {
  kind: royalTitansKind,
  factory: () => new RoyalTitansEncounter(),
  players: { min: 1, max: 2 },
  descriptor: {
    kind: royalTitansKind,
    displayName: "Royal Titans",
    description: "Branda the Fire Queen and Eldric the Ice King, fought together. Stomps, walls of fire and icicles, elementals, and the Elemental Blast once either is at 35%.",
    mapSquare: royalTitansMapSquare,
    playerStart,
    loadsMapLocs: true,
    collision: { mode: "auto", seed: playerStart },
    victory: { title: "VICTORY", narrative: "THE ROYAL TITANS DEFEATED", accent: "gold" },
    isWorkInProgress: true,
    loadouts: royalTitansLoadouts,
    combatAchievements: royalTitansCombatAchievements,
    // The second phase's strip (rows 28 to 34 between the landed titans): the rows the Elemental Blast's safe tile
    // is on while both stand, and the row it is on when one is left.
    tileMarkerPresets: [
      {
        id: "royal_titans_safe_rows", name: "Blast safe rows", description: "With both titans standing, the Elemental Blast's safe tile was always in the strip's three middle rows (OBS: 9 of 9)",
        link: "https://oldschool.runescape.wiki/w/Royal_Titans/Strategies",
        markers: [30, 31, 32].flatMap((y) => rowTiles(y).map(([x]) => [x, y, "#6630C0FF"])),
      },
      {
        id: "royal_titans_enraged_rows", name: "Enraged safe rows", description: "With one titan left, the safe tile is in the row furthest from it (WIKI, OBS)",
        link: "https://oldschool.runescape.wiki/w/Royal_Titans",
        markers: [
          ...rowTiles(lateArena.minY).map(([x, y]) => [x, y, "#66FF8030", ...(x === platform.minX ? ["Branda alone"] : [])]),
          ...rowTiles(lateArena.maxY).map(([x, y]) => [x, y, "#6630D0FF", ...(x === platform.minX ? ["Eldric alone"] : [])]),
        ],
      },
    ],
  },
  controls: {
    defaultMechanicsConfig: {},
    // The boss hitpoints control's presets (Branda's): the second phase begins at 35% of either (210 of 600).
    bossHpPresets: [
      { label: "Full", hp: 600, hint: "The first phase: stomps, walls and elementals." },
      { label: "Just above 35%", hp: 215, hint: "A hit or two from the second phase." },
      { label: "Second phase (34%)", hp: 204, hint: "Both leap onto the strip, then the Elemental Blast." },
    ],
    mechanicsToggles: [],
    debugActions: [
      { command: { ...wallNowCommand, titan: "branda" }, label: "Branda's wall now" },
      { command: { ...wallNowCommand, titan: "eldric" }, label: "Eldric's icicles now" },
      { command: elementalsNowCommand, label: "Elementals now" },
      { command: blastNowCommand, label: "Elemental Blast now" },
    ],
  },
};
export { royalTitansDefinition as definition };
export const order = 83; // a place of its own in the encounter picker, after Scurrius's 82
