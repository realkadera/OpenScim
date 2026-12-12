// The Great Olm (https://oldschool.runescape.wiki/w/Great_Olm), the last room
// of the Chambers of Xeric, for one player at normal difficulty.
//
// A head and two claws in the wall. Solo it fights three phases (OBS): one
// with a power on one wall, one with another power on the other (crystal,
// acid or flame, drawn: WIKI "a new power"; OBS crystal then acid), then the
// last phase on the first wall again with every power; which wall is first
// differs by raid (OBS). When both claws of a phase are dead it
// sinks: crystals fall, and 38 ticks after the last claw it rises on the other
// side. In the last phase a claw killed while the other lives grows back; with
// both down, "its final stand", crystals fall until the head dies.
//
// Its beat (OBS): the head acts every 4 ticks, in turn an empty step, a
// standard attack, the left claw's special and a standard attack (WIKI's
// rotation, as Strategies begins it).
// The head faces left, middle or right, as its stance shows, and sees a band
// of rows from each (the bands overlap: views, below). It attacks a player it
// sees; one it does not turns it, unless a claw was damaged just before, which
// turns it to that claw (WIKI, "all damage, such as thralls and burns"). A
// standard attack skipped for a turn is caught up on the next step (WIKI).
// The claw's special is skipped on losing sight, but can accompany a turn
// towards a damaged claw when no standard shot is due (OBS).
// A standard attack is magic or ranged; now and then a sphere; or, a share of
// them, the power of the phase (powers.js).
//
// Sources: OBS the recorder's solo raid of 30 November 2026 (ids.js); WIKI
// Great Olm and Chambers of Xeric/Strategies (read 30 November 2026); TABLE
// the stats of the parts; CACHE the ids. Numbers no source gives are inferred.
//
// The player starts outside the barrier, and the Olm rises as he first comes in
// (OBS). A death does not end the run (OBS): he stands up outside again, his
// hitpoints and prayer full, and the Olm fights on (the engine's playerRespawn).
//
// Left out: teams (pairing, the zone a team crowds, the extra phases), and
// Challenge Mode.
import { getMonsterFormulaStats, getMonsterHitpoints } from "../../engine/monsterStats.js";
import { createSeededRandom } from "../../engine/random.js";
import { CollisionFlag } from "../../engine/collision.js";
import { setArenaConfig, getArenaDefaultWalkable } from "../../engine/arena.js";
import { defineNpc, NpcDefinitionRegistry } from "../shared/npcDefinitions.js";
import { rollNpcAttack } from "../shared/npcAttack.js";
import { buildActorVisualTarget, healNpc } from "../shared/npcHelpers.js";
import { emitInfernoVisual } from "../inferno/events.js";
import { npcTypeIds, statTypeIds, locSeqIds, spotAnims, mapSquare, playerStart, roomEntryY, barrier, onBarrier, sameTile, sides, headRow, partSize, chebyshev } from "./ids.js";
import { powers } from "./powers.js";
import { greatOlmLoadouts } from "./loadouts.js";
import { olmSoundIds } from "./audio.js";
import { greatOlmCombatAchievements } from "./combatAchievements.js";

export const greatOlmKind = "great_olm";
export const greatOlmMapSquare = mapSquare;
export const headActorId = "great-olm-head";
export const leftClawActorId = "great-olm-left-claw";
export const rightClawActorId = "great-olm-right-claw";
const startPhaseKey = "greatOlmStartPhase";
const firstWallKey = "greatOlmFirstWall";

// The three powers, each a pair of the head's specials (WIKI; OBS crystal and acid).
export const powersOf = {
  crystal: ["fallingCrystals", "crystalBombs"],
  acid: ["acidSpray", "acidDrip"],
  flame: ["flameWall", "deepBurn"],
};
// The phases solo: two with a power each and the last with every power, on one wall then the other in turn. OBS:
// the first wall differs by raid (west in this fight's own recordings and one of three raids of 2026-12-07, east in
// the two others, one of them solo), and each of those three raids' four changes of phase crosses the room. inferred:
// either wall as likely to be first. WIKI: each phase rises "with a new power", not one already had; inferred: which, at random (OBS: crystal,
// then acid). WIKI counts four phases solo, the last of them "the head phase": here that is the last phase's final
// stand.
const walls = ["west", "east"];
export const firstWalls = ["random", ...walls];
const phaseCount = 3;
export const startPhases = ["first", "second", "final"];

// OBS: it first rises 7 ticks after the player first passes the barrier (part 1: 3659 to 3666).
const riseAfterEntry = 7;
const activeAfterRise = 7; // OBS (3 of 3, and the solo raid of 2026-12-07): the rising locs are the fighting ones 7 ticks on
// OBS (7 of 7 rises, three raids of 2026-12-07): the rising NPCs become the fighting ones, his to attack, 6 ticks on,
// a tick before the solo raid's locs change (in the trios both come at 6).
const attackableAfterRise = 6;
const firstStepAfterActive = 4; // OBS: the head's first attack 4 ticks after it is up (part 1, 3673 to 3677)
const stepTicks = 4; // OBS, WIKI: an action every 4 ticks
const stanceAfterTicks = 2; // OBS: the stance's sequence 2 ticks after a turn or an attack
const sinkAfterDeath = 4; // OBS (3 of 3): the head sinks 4 ticks after the last claw
const socketAfterSink = 2; // OBS: and is gone into its socket 2 ticks after
const riseAfterDeath = 38; // OBS (2 of 2): it rises 38 ticks after the last claw of a phase
const crystalsWhileSinking = [10, 38]; // OBS: crystals fall from 10 to 38 ticks after it
const clawGoneAfterDeath = 3; // OBS: the claw's loc is its socket 3 ticks after its death
const regrowAfterDeath = 34; // OBS (4 of 4): "regains control" 34 ticks after the claw died; up 6 ticks after
const finalStandAfterDeath = 4; // OBS: "This is its final stand" 4 ticks after the last claw
const headHealBackTicks = 10; // inferred: WIKI "recovers shortly afterwards", before its final stand
const victoryTicks = 3;
// OBS: a raid death is not the end: the player wakes on the floor above and walks back in (24 deaths in the Olm's
// room, the fight going on each time). He lies dead 8 ticks (836 from the third), wakes above, and is back down the
// rope, where the run starts, 12 ticks after the death (24 of 24); the first step he takes is the tick after.
const respawnTile = [...playerStart];
const respawnHeldTicks = 12;
// WIKI: the standard attacks' max hits by phase, "27 / 28 / 29 (phase 4)". OBS: 28 the most seen (179 hits).
const standardMaxHits = [27, 28, 29];
const prayerLeaves = 0.25; // WIKI "reduced by roughly 75-80%"; OBS: 0 to 6 through the right prayer (91 hits)
const styleSwitchChance = 0.27; // OBS: 48 of 177; WIKI 20% (a 2020 reply, hedged)
const sphereChance = 1 / 12; // OBS: 17 spheres to 178 magic and ranged attacks
const powerChance = [1 / 3, 1 / 3, 1 / 2]; // WIKI: 1/3, 1/2 in the last phase
const powerCooldown = 2; // WIKI (Strategies): "Olm requires two standard attacks before using any of them"; OBS shares 18, 21 and 24% of the attack steps fit it
// WIKI (Strategies): the left claw clenches at a hit of 5% of its hitpoints or more; not once its right claw (the magic
// hand) is down, and not in the last phase. OBS: the one hit of 30 or more on it with the right claw up, in the first
// two phases, clenched it (1 of 1); the 59 others came with the right claw dead or in the last phase.
const clenchThreshold = 30; // 5% of 600
const clenchTicks = 44; // OBS: clenched at 1563, open at 1607
// OBS: rows from the head (44) towards its left, using the tile one tick before the projectile.
// These ranges match all 3,219 player/shot pairs in 13 raids (1,950 left, 312 middle, 957 right).
// See Outside bjNXGuNOT-6ao4RxdC03KQ, ticks 2300 and 3420, and cEhyuva1WCW_xiAkqWPluA, tick 2885.
const views = { left: [0, Infinity], mid: [-5, 5], right: [-Infinity, 0] };
// WIKI (Strategies): "If the right hand is damaged within 4 ticks and Olm does not scan a player, it will always turn
// its head to the right", the left likewise; "all damage, such as thralls and burns". OBS: damage in the 3 ticks
// before its step (NPCs act before players, so the step's own tick is too late): 371 of 412 steps out of view.
const forcedTurnTicks = 3;
// OBS: the rotation of the left claw's specials, a fourth in the last phase (crystal burst, lightning, teleport, the healing hand).
const clawRotation = ["crystalBurst", "lightning", "teleport"];
const finalClawRotation = ["crystalBurst", "lightning", "teleport", "healingHand"];
// The steps of the head's beat (WIKI): S standard, E empty, X the claw's special.
// WIKI (Strategies) begins it empty, standard, special, standard: OBS the first special 12 ticks after it is up.
const beat = ["E", "S", "X", "S"];
// WIKI: each part takes a third of a hit from a style other than its own ("66% damage mitigation"): ranged on the
// head, melee on the left claw, magic on the right. Not in the recording: its three casts on the left claw splashed.
const offStyleLeaves = 0.34;
const spheres = {
  magic: { projectile: spotAnims.sphereMagic, blocked: spotAnims.sphereMagicBlocked, prayer: "ProtectMagic",
    text: "The Great Olm fires a sphere of magical power your way.", colour: "0000ff" },
  ranged: { projectile: spotAnims.sphereRanged, blocked: spotAnims.sphereRangedBlocked, prayer: "ProtectRange",
    text: "The Great Olm fires a sphere of accuracy and dexterity your way.", colour: "00ff00" },
  melee: { projectile: spotAnims.sphereMelee, blocked: spotAnims.sphereMeleeBlocked, prayer: "ProtectMelee",
    text: "The Great Olm fires a sphere of aggression your way.", colour: "ff0000" },
};
// OBS: 32 to 180 cycles. One projectile: the second the solo recording shows 2 ticks on (2487 to 2489) is a plugin's of
// the recorder's, in none of five other players' raids (43 spheres).
const sphereFlightCycles = 180;
const protectionPrayers = new Set(["ProtectMagic", "ProtectRange", "ProtectMelee"]);

const part = (id) => defineNpc({ id, move: false });
const headDefinition = defineNpc({ id: "great-olm-head", move: false, tick: ({ actor, context, config }) => config.headTurn(actor, context) });
const leftDefinition = part("great-olm-left-claw");
const rightDefinition = part("great-olm-right-claw");
const fireDefinition = part("great-olm-fire");

class GreatOlmEncounter {
  kind = greatOlmKind;
  runStartMechanicsKeys = [startPhaseKey, firstWallKey];
  constructor() {
    this.definitions = new NpcDefinitionRegistry([headDefinition, leftDefinition, rightDefinition, fireDefinition].map((definition) => definition.register(this)));
    this.startPhase = 0;
    this.firstWall = "random";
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
    this.pendingDrain = 0;
    this.pendingPrayerDrain = 0;
    this.phaseIndex = this.startPhase;
    // The wall of the first phase: the setup's, or one drawn from the run's seed (by itself, so that the rest of the
    // run is the same on either wall).
    this.firstSide = walls.includes(this.firstWall) ? this.firstWall : walls[createSeededRandom((this.seed ^ 0x9e3779b9) >>> 0)() < 0.5 ? 0 : 1];
    this.side = this.sideOf(this.phaseIndex);
    // The powers of the first two phases, drawn as the run starts.
    const names = Object.keys(powersOf);
    const first = names.splice(Math.floor(this.random() * names.length), 1)[0];
    this.phasePowers = [first, names[Math.floor(this.random() * names.length)]];
    this.phase = "rising"; // "rising" | "active" | "sinking" | "dead"
    this.finalStand = false;
    this.floor = this.newFloor();
    this.floor.healingHand = false;
    this.fireCount = 0;
    this.headDamage = [];
    // The head's beat.
    this.nextStepAt = Infinity;
    this.stepIndex = 0;
    this.facing = "mid";
    this.catchUp = false;
    this.style = "magic";
    this.powerCooldown = 0;
    this.lastPower = null;
    this.clawIndex = 0;
    this.clenchedUntil = -1;
    // What the scene draws: each part's loc and its sequence (presentation.js).
    this.looks = { head: null, leftClaw: null, rightClaw: null };
    this.claws = { leftClaw: "down", rightClaw: "down" }; // "rising" | "up" | "dead" | "down"
    this.riseAt = Infinity; // set as the player first comes into the room
    this.inRoom = false;
    // For the combat achievements (combatAchievements.js): claws grown back, and the claw's specials in the last phase.
    this.regrowths = 0;
    this.lastPhaseSpecials = 0;
    this.deaths = 0;
    this.respawned = false;
    this.forcedMoveAt = -2;
    this.heldUntil = -1; // after a death: the ticks he is gone, up the rope and back down
    this.passedOn = null; // the barrier's tile he was let through on, while the interface still hands it in
    this.clawHp = { leftClaw: null, rightClaw: null };
    this.clawHurtAt = { leftClaw: -Infinity, rightClaw: -Infinity };
  }
  randomInt([low, high]) {
    return low + Math.floor(this.random() * (high - low + 1));
  }
  later(ticks, task) {
    this.tasks.push({ tick: this.now + ticks, task });
  }
  get world() {
    return this.context?.world;
  }

  // --- what the engine always calls ----------------------------------------------
  getSeeds() {
    return { encounterSeed: this.seed };
  }
  getDefaultMechanicsConfig() {
    return { [startPhaseKey]: "first", [firstWallKey]: "random" };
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
    const index = startPhases.indexOf(mechanics?.[startPhaseKey]);
    this.startPhase = Math.max(0, index);
    this.firstWall = firstWalls.includes(mechanics?.[firstWallKey]) ? mechanics[firstWallKey] : "random";
    this.random = createSeededRandom(this.seed);
    this.startRun();
    const head = context?.world.actors.get(headActorId);
    if (head) this.placeHead(head);
  }
  createNpcs() {
    const hp = getMonsterHitpoints(statTypeIds.head); // TABLE 800; OBS the head died at 804 damage
    const head = headDefinition.createActor(this.baseActor(headActorId, "boss", npcTypeIds.head, statTypeIds.head, hp, sides[this.side].head), {});
    head.untargetable = true;
    return [head];
  }
  baseActor(id, role, npcTypeId, statTypeId, hp, position) {
    return {
      id, kind: "npc", role, npcTypeId, archetypeId: id, size: partSize, alive: true,
      position: [...position], previousPosition: [...position], facing: this.side === "west" ? 1536 : 512, history: new Map(),
      vitals: { hp, maxHp: hp },
      formulaStats: structuredClone(getMonsterFormulaStats(statTypeId)),
      combat: {
        attackSpeed: stepTicks, attackRange: 30, attackStyle: "magic", nextActionTick: Infinity, targetId: "player", lastAttackTick: null,
        animations: { idle: null, walk: null, run: null, attack: null, death: null },
      },
    };
  }
  placeHead(head) {
    const at = sides[this.side].head;
    head.position = [...at];
    head.previousPosition = [...at];
    head.facing = this.side === "west" ? 1536 : 512;
  }

  // --- every tick -------------------------------------------------------------------
  resolveHazards(context) {
    this.now = context.tick;
    this.context = context;
    if (this.respawned) {
      this.respawned = false;
      this.message(context, "Oh dear, you are dead!");
    }
    if (this.phase !== "dead") this.tickPhase(context);
    for (let due = this.takeDueTask(); due; due = this.takeDueTask()) due.task(context);
    if (this.phase !== "dead") {
      this.tickBolts(context);
      this.tickAcid(context);
      this.tickBurn(context);
      if (this.finalStand) this.rainCrystals(context, this.finalStandAt);
    }
    this.syncTargets(context);
    const damages = this.pending;
    this.pending = [];
    return damages;
  }
  processPostTick(context) {
    // After the player's step: the game says he passed the barrier on the tick he steps onto row 34.
    this.tickEntry(context);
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
  // Visual events, marked as the Olm's for its audio layer (audio.js).
  animate(context, animations = [], graphics = [], projectiles = []) {
    if (animations.length || graphics.length || projectiles.length) emitInfernoVisual(context.tickEvents, { olm: true, animations, projectiles, graphics });
  }
  sound(context, id, delayCycles = 0) {
    emitInfernoVisual(context.tickEvents, { olm: true, animations: [], projectiles: [], graphics: [], olmSounds: [{ id, delayCycles }] });
  }
  message(context, text, colour) {
    context.tickEvents.emit({ type: "game_message", kind: "game", segments: [colour ? { text, color: colour } : { text }] });
  }
  say(context, text) {
    context.tickEvents.emit({ type: "overhead_text", anchor: { kind: "actor", actorId: "player" }, overheadText: text, overheadCycle: 3 });
  }
  // A part's loc and sequence, as the scene draws it.
  look(name, stage, seqId, start = this.now) {
    this.looks[name] = { stage, seqId, start };
  }
  headSeqs() {
    return this.phaseIndex === 2 ? locSeqIds.headFinal : locSeqIds.head;
  }
  // A phase: its wall, its powers, and what is said as it rises (OBS: "The Great Olm rises with the power of acid.";
  // nothing as the last rises).
  // The wall of a phase: the first's, then the other, in turn (OBS).
  sideOf(index) {
    return index % 2 === 0 ? this.firstSide : walls[1 - walls.indexOf(this.firstSide)];
  }
  phaseAt(index) {
    if (index === 2) return { name: "final", side: this.sideOf(2), powers: Object.values(powersOf).flat(), announce: null };
    const power = this.phasePowers[index];
    return { name: power, side: this.sideOf(index), powers: powersOf[power], announce: `The Great Olm rises with the power of ${power}.` };
  }

  // --- the barrier -----------------------------------------------------------------------
  // OBS: each time the player passes the barrier into the room, the game says so; the first time, the Olm rises 7
  // ticks on. While he is out of the room it does nothing (no attack, turn or special in 1,223 ticks outside).
  tickEntry(context) {
    const player = context.world.getPlayer();
    const inside = player.alive && player.position[1] >= roomEntryY;
    if (inside && !this.inRoom) {
      this.message(context, "As you pass through the barrier, a sense of dread washes over you.");
      if (this.riseAt === Infinity) this.riseAt = context.tick + riseAfterEntry;
    }
    this.inRoom = inside;
    this.syncTargets(context);
  }
  // OBS: while he is out of the room it does nothing. inferred: nor can he attack it from there (through the barrier,
  // the head is within a bow's reach of the antechamber): its parts are his to attack only while he is in the room.
  syncTargets(context) {
    const set = (id, open) => {
      const npc = context.world.getNpc(id);
      if (npc?.alive) npc.untargetable = !(open && this.inRoom);
    };
    set(headActorId, this.phase === "active");
    set(leftClawActorId, this.claws.leftClaw === "up" && context.tick >= this.clenchedUntil);
    set(rightClawActorId, this.claws.rightClaw === "up");
  }

  // --- rising and sinking ------------------------------------------------------------
  tickPhase(context) {
    if (this.now === this.riseAt) this.rise(context);
  }
  rise(context) {
    const phase = this.phaseAt(this.phaseIndex);
    this.side = phase.side;
    this.phase = "rising";
    this.floor.healingHand = false;
    if (phase.announce) this.message(context, phase.announce);
    const head = context.world.getNpc(headActorId);
    if (head) {
      this.placeHead(head);
      head.untargetable = true;
    }
    // OBS: the rising locs at once, their sequences 2 ticks on, the fighting ones 7 ticks on.
    this.look("head", "rising", -1);
    this.later(2, () => this.look("head", "rising", this.headSeqs().rise));
    this.sound(context, olmSoundIds.rise, 15);
    for (const name of ["leftClaw", "rightClaw"]) this.raiseClaw(context, name);
    this.later(activeAfterRise, (ctx) => {
      this.phase = "active";
      this.facing = "mid";
      this.catchUp = false;
      this.stepIndex = 0;
      this.clawIndex = 0;
      this.look("head", "active", this.headSeqs().stance.mid);
      const olm = ctx.world.getNpc(headActorId);
      if (olm) olm.untargetable = !this.headAttackable();
      this.nextStepAt = ctx.tick + firstStepAfterActive;
    });
  }
  // A claw up out of its socket: an NPC the player can hit 6 ticks on, its fighting loc a tick after.
  raiseClaw(context, name) {
    const left = name === "leftClaw";
    const id = left ? leftClawActorId : rightClawActorId;
    if (context.world.getNpc(id)) context.despawnNpc(id);
    const hp = getMonsterHitpoints(left ? statTypeIds.leftClaw : statTypeIds.rightClaw); // TABLE 600; OBS each died at 602 to 605
    const definition = left ? leftDefinition : rightDefinition;
    const actor = definition.createActor(this.baseActor(id, "minion", left ? npcTypeIds.leftClaw : npcTypeIds.rightClaw, left ? statTypeIds.leftClaw : statTypeIds.rightClaw, hp, sides[this.side][name]), {});
    actor.untargetable = true;
    context.spawnNpc(actor);
    this.claws[name] = "rising";
    const seqs = left ? locSeqIds.leftClaw : locSeqIds.rightClaw;
    this.look(name, "rising", -1);
    this.later(2, () => this.look(name, "rising", seqs.rise));
    this.later(attackableAfterRise, (ctx) => {
      const claw = ctx.world.getNpc(id);
      if (!claw?.alive) return;
      claw.untargetable = false;
      this.claws[name] = "up";
    });
    this.later(activeAfterRise, (ctx) => {
      const claw = ctx.world.getNpc(id);
      if (!claw?.alive) return;
      this.look(name, "active", left ? this.leftSeqs().idle : seqs.idle);
      // The right claw back: the left takes its own stance again.
      if (!left && this.claws.leftClaw === "up" && this.now >= this.clenchedUntil) this.look("leftClaw", "active", locSeqIds.leftClaw.idle);
    });
  }
  onNpcDefeated(defeat, context, completionOwnership) {
    if (defeat.npcId === headActorId) return this.headDefeated(defeat, context, completionOwnership);
    const name = defeat.npcId === leftClawActorId ? "leftClaw" : defeat.npcId === rightClawActorId ? "rightClaw" : null;
    if (!name) {
      if (this.floor.fires.includes(defeat.npcId)) this.douse({ id: defeat.npcId });
      return;
    }
    this.claws[name] = "dead";
    // OBS: the right claw dies at 2989 and the head stays middle at 2993 despite the earlier hit.
    this.clawHurtAt[name] = -Infinity;
    if (name === "leftClaw") {
      this.floor.healingHand = false;
      this.clenchedUntil = -1;
    }
    const seqs = name === "leftClaw" ? locSeqIds.leftClaw : locSeqIds.rightClaw;
    const id = defeat.npcId;
    this.tasks.push({ tick: defeat.tick + 1, task: () => this.look(name, "active", seqs.death) });
    this.tasks.push({ tick: defeat.tick + clawGoneAfterDeath, task: (ctx) => {
      if (this.claws[name] !== "dead") return;
      this.claws[name] = "down";
      this.look(name, "socket", -1);
      if (ctx.world.getNpc(id)) ctx.despawnNpc(id);
    } });
    const other = name === "leftClaw" ? "rightClaw" : "leftClaw";
    const otherAlive = this.claws[other] === "up" || this.claws[other] === "rising";
    if (name === "rightClaw" && this.claws.leftClaw === "up") {
      // OBS: the left claw changes over to its set alone 4 ticks after.
      this.tasks.push({ tick: defeat.tick + 4, task: () => {
        if (this.claws.leftClaw !== "up" || this.now < this.clenchedUntil) return;
        const alone = locSeqIds.leftClaw.alone;
        this.look("leftClaw", "active", alone.change);
        this.later(3, () => {
          if (this.claws.leftClaw === "up" && this.claws.rightClaw !== "up") this.look("leftClaw", "active", alone.idle);
        });
      } });
    }
    if (this.phaseIndex === 2) {
      if (otherAlive) {
        // OBS: in the last phase a claw grows back while the other lives.
        const regrowAt = defeat.tick + regrowAfterDeath;
        this.tasks.push({ tick: regrowAt, task: (ctx) => {
          if (this.finalStand || this.phase === "dead" || this.claws[name] !== "down") return;
          this.message(ctx, `The Great Olm regains control of its ${name === "leftClaw" ? "left" : "right"} claw!`);
          this.regrowths++;
          this.raiseClaw(ctx, name);
        } });
      } else if (!this.finalStand) {
        this.tasks.push({ tick: defeat.tick + finalStandAfterDeath, task: (ctx) => this.startFinalStand(ctx) });
      }
      return;
    }
    if (!otherAlive) this.sink(defeat.tick);
  }
  // Both claws of a phase dead: it sinks, crystals fall, and it rises on the other wall.
  sink(deathTick) {
    this.phase = "sinking";
    this.nextStepAt = Infinity;
    const head = this.context.world.getNpc(headActorId);
    if (head) head.untargetable = true;
    this.healHeadNow(this.context);
    this.tasks.push({ tick: deathTick + sinkAfterDeath, task: (ctx) => {
      this.look("head", "active", this.headSeqs().sink);
      this.sound(ctx, olmSoundIds.sink);
    } });
    this.tasks.push({ tick: deathTick + sinkAfterDeath + socketAfterSink, task: () => this.look("head", "socket", -1) });
    for (let tick = deathTick + crystalsWhileSinking[0]; tick <= deathTick + crystalsWhileSinking[1]; tick++) {
      this.tasks.push({ tick, task: (ctx) => this.rainCrystals(ctx, deathTick + crystalsWhileSinking[0]) });
    }
    this.phaseIndex = Math.min(this.phaseIndex + 1, phaseCount - 1);
    this.riseAt = deathTick + riseAfterDeath;
  }
  startFinalStand(context) {
    if (this.finalStand || this.phase === "dead") return;
    this.finalStand = true;
    this.finalStandAt = context.tick;
    this.message(context, "The Great Olm is giving its all. This is its final stand.");
    this.healHeadNow(context);
    const head = context.world.getNpc(headActorId);
    if (head) head.untargetable = false;
  }
  headAttackable() {
    // WIKI: the head can be hit in any phase; it heals what it took shortly after, but in its final stand.
    return this.phase === "active";
  }
  headDefeated(defeat, context, completionOwnership) {
    this.phase = "dead";
    this.nextStepAt = Infinity;
    this.tasks = [];
    this.pending = [];
    this.clearWall(context);
    this.floor = { ...this.newFloor(), healingHand: false };
    this.look("head", "active", this.headSeqs().sink, defeat.tick + 1);
    this.tasks.push({ tick: defeat.tick + victoryTicks, task: (ctx) => {
      this.look("head", "socket", -1);
      this.message(ctx, "As the Great Olm collapses, the crystal blocking your exit has been shattered.");
      // OBS: on the exit's crystal (the map's loc 30018 at 32,53), 5 cycles on.
      this.animate(ctx, [], [{ spotAnimId: spotAnims.exitCrystal, target: { kind: "tile", position: [33, 55] }, height: 0, delayCycles: 5, onGround: true }]);
    } });
    for (const id of [leftClawActorId, rightClawActorId]) if (context.world.getNpc(id)) context.despawnNpc(id);
    if (completionOwnership !== "encounter-owned") return;
    this.outcome = { phase: "resolving", decisiveTick: defeat.tick, completionTick: defeat.tick + victoryTicks, primaryActorId: headActorId, completionActorIds: [headActorId, leftClawActorId, rightClawActorId] };
  }

  // --- the head ------------------------------------------------------------------------
  // Its mouth as it faces: OBS its shots leave x 27 (west) or 38 (east), row 44, or 2 rows to the side it faces.
  mouth(facing) {
    const side = sides[this.side];
    const offset = facing === "left" ? 2 * side.leftward : facing === "right" ? -2 * side.leftward : 0;
    return [side.mouthX, headRow + offset];
  }
  // OBS: 2,696 projectiles matched to head attacks in 13 Outside recordings, both walls.
  mouthHeight() {
    return this.facing === "left" ? 355 : this.facing === "right" ? 360 : 340;
  }
  // A tile's row from the head's, counted towards its left.
  alongOf(tile) {
    return (tile[1] - headRow) * sides[this.side].leftward;
  }
  sees(facing, tile) {
    const along = this.alongOf(tile);
    return along >= views[facing][0] && along <= views[facing][1];
  }
  // Outside the middle only one side sees him. OBS: cEhyuva1WCW_xiAkqWPluA, ticks 2913 and 2945,
  // turned left despite damage on the right claw one tick before. In the overlap a recent hit can
  // force the head past the middle to the other claw (WIKI, Strategies).
  turnTowards(tile, pendingHits = []) {
    if (!this.sees("mid", tile)) return this.sees("left", tile) ? "left" : "right";
    const recently = (name) => this.now - this.clawHurtAt[name] <= forcedTurnTicks;
    if (recently("rightClaw") && this.facing !== "right") return "right";
    // OBS: Outside cEhyuva1WCW_xiAkqWPluA turned from left to right at 2889 and 2921.
    // Trident casts at 2886 and 2919 landed at 2889 and 2922. Splashes at 2857 and 2945
    // turned it only to the middle. Inferred: a positive magic roll in flight counts for
    // this turn within one beat of launch. Leave damage and the claw's HP history alone.
    if (this.facing === "left" && this.claws.rightClaw === "up" && pendingHits.some((hit) =>
      hit.sourceId === "player" && hit.targetId === rightClawActorId && hit.style === "magic" &&
      hit.rolledDamage > 0 && this.now - hit.launchTick <= stepTicks)) return "right";
    if (recently("leftClaw") && this.facing !== "left") return "left";
    return "mid";
  }
  // The claws' damage, whatever dealt it (a player, a thrall, a burn): read off their hitpoints each tick.
  noteClawDamage(context) {
    for (const [name, id] of [["leftClaw", leftClawActorId], ["rightClaw", rightClawActorId]]) {
      const claw = context.world.getNpc(id);
      const hp = claw?.alive ? claw.vitals.hp : null;
      if (hp !== null && this.clawHp[name] !== null && hp < this.clawHp[name]) this.clawHurtAt[name] = context.tick - 1;
      this.clawHp[name] = hp;
    }
  }
  headTurn(head, context) {
    this.now = context.tick;
    const none = { environmentalDamages: [] };
    const player = context.world.getPlayer();
    this.noteClawDamage(context);
    if (!head.alive || this.phase !== "active" || context.tick < this.nextStepAt) return none;
    this.nextStepAt = context.tick + stepTicks;
    const step = beat[this.stepIndex];
    this.stepIndex = (this.stepIndex + 1) % beat.length;
    if (!this.inRoom) return none;
    // NPCs act before player movement, so this is already the previous tick's tile.
    const seen = player.position;
    const missed = player.alive && !this.sees(this.facing, seen);
    // OBS: a special is lost when the player is out of sight. A turn while still in sight can
    // coincide with the special (Outside cEhyuva1WCW_xiAkqWPluA, ticks 3169, 3185 and 3329).
    if (step === "X") this.clawSpecial(context, missed);
    if (missed) {
      this.turn(this.turnTowards(seen, context.world.pendingHits));
      // WIKI: caught up "one step back only": a turn owes the attack of this step if it had one, and no older one.
      this.catchUp = step === "S";
      return none;
    }
    if (step === "S" || this.catchUp) {
      // WIKI: a standard attack skipped for a turn is caught up on the next step, one step back only. OBS: on a
      // special's step as well (3681 a turn, 3685 an attack and a crystal burst).
      this.catchUp = false;
      if (!player.alive) return none;
      return this.attack(head, player, context);
    }
    // OBS: on beats without a standard or catch-up shot the head can follow a damaged claw
    // even with the player in view. Inferred window: since the previous empty/special beat
    // (damage 5 or 6 ticks earlier in the examples above). Only follow a side that sees him.
    if (player.alive && this.facing === "mid") {
      const { leftClaw, rightClaw } = this.clawHurtAt;
      const side = rightClaw >= leftClaw ? "right" : "left";
      if (this.now - Math.max(leftClaw, rightClaw) < 2 * stepTicks && this.sees(side, seen)) this.turn(side);
    }
    return none;
  }
  turn(facing) {
    const seqs = this.headSeqs();
    this.look("head", "active", seqs.turn[`${this.facing}>${facing}`]);
    this.facing = facing;
    this.later(stanceAfterTicks, () => {
      if (this.phase === "active" && this.facing === facing) this.look("head", "active", seqs.stance[facing]);
    });
  }
  attackLook() {
    const seqs = this.headSeqs();
    const facing = this.facing;
    this.look("head", "active", seqs.attack[facing]);
    this.later(stanceAfterTicks, () => {
      if (this.phase === "active" && this.facing === facing) this.look("head", "active", seqs.stance[facing]);
    });
  }
  // OBS: its orbs fly 14 cycles and 5 a tile from 32; the hit on the last tick that starts before they land.
  shotTiming(player) {
    const end = 32 + 14 + 5 * chebyshev(this.mouth(this.facing), player.position);
    return { end, ticks: Math.max(1, Math.floor(end / 30)) };
  }
  shotVisual(spotAnimId, player, end, startDelayCycles = 32) {
    const from = this.mouth(this.facing);
    // OBS: zero slope for Acid Drip (48 shots) and Deep Burn (41). Acid Spray is thrown at tiles separately.
    const slope = spotAnimId === spotAnims.acid || spotAnimId === spotAnims.deepBurn ? 0 : 5;
    return { spotAnimId, sourcePosition: [from[0] + 0.5, from[1] + 0.5], target: buildActorVisualTarget(player), startDelayCycles, endDelayCycles: end, slope, startOffset: 0, startHeight: this.mouthHeight(), endHeight: 160 };
  }
  attack(head, player, context) {
    const none = { environmentalDamages: [] };
    this.attackLook();
    const phase = this.phaseAt(this.phaseIndex);
    // OBS: Life Siphon once, in its final stand. Like the others, never twice running.
    const pool = [...phase.powers, ...(this.finalStand ? ["lifeSiphon"] : [])].filter((name) => name !== this.lastPower);
    if (this.powerCooldown <= 0 && this.random() < powerChance[this.phaseIndex] && pool.length) {
      const power = pool[Math.floor(this.random() * pool.length)];
      this.lastPower = power;
      this.powerCooldown = powerCooldown;
      this.usePower(power, player, context);
      return none;
    }
    this.powerCooldown--;
    if (this.random() < sphereChance) {
      this.sphere(player, context);
      return none;
    }
    if (this.random() < styleSwitchChance) this.style = this.style === "magic" ? "ranged" : "magic";
    return { environmentalDamages: [], npcAttacks: [this.standard(head, player, context)] };
  }
  standard(head, player, context) {
    const magic = this.style === "magic";
    const { end, ticks } = this.shotTiming(player);
    const attack = rollNpcAttack({
      attacker: head, target: player,
      plan: { formulaStyle: magic ? "magic" : "ranged", damageType: magic ? "magic" : "range", attackKind: magic ? "magic_fire" : "range_arrow", maxHit: standardMaxHits[this.phaseIndex], impactDelayTicks: ticks, sourceDeathPolicy: "persist" },
      random: this.random,
    });
    if (!attack) throw new TypeError("Missing formula stats for the Great Olm");
    this.animate(context, [], [], [this.shotVisual(magic ? spotAnims.magic : spotAnims.ranged, player, end)]);
    context.tickEvents.emit({ type: "zuk_attack", attack: magic ? "great_olm_magic" : "great_olm_ranged", sourceId: head.id, targetId: player.id, sourcePosition: head.position, targetPosition: player.position, launchTick: context.tick, impactTick: context.tick + ticks, projectileArrivalCycles: end });
    return { ...attack, prayerReduction: { type: "reduce", value: prayerLeaves } };
  }
  // WIKI: a sphere of one of three colours, half the player's hitpoints unless he prays against it as it lands; a
  // protection prayer up as it is fired is switched off and his prayer points halved ("Your prayers have been sapped").
  sphere(player, context) {
    const colour = ["magic", "ranged", "melee"][Math.floor(this.random() * 3)];
    const sphere = spheres[colour];
    const praying = protectionPrayers.has(player.activePrayer);
    this.message(context, sphere.text + (praying ? " Your prayers have been sapped." : ""), sphere.colour);
    if (praying) {
      context.setProtectionPrayer?.(null);
      this.pendingPrayerDrain = Math.floor(player.prayerState.points / 2);
    }
    this.animate(context, [], [], [this.shotVisual(sphere.projectile, player, sphereFlightCycles)]);
    const life = this.deaths; // a sphere in flight is for this life of his
    // OBS (17 spheres): its graphic on the player 6 ticks on, prayed against or not; half his hitpoints the tick after
    // (28 to 14, 56 to 28, 72 to 36), unless he prays against it then.
    this.later(Math.floor(sphereFlightCycles / 30), (ctx) => {
      const you = ctx.world.getPlayer();
      if (!you.alive || this.deaths !== life) return;
      this.animate(ctx, [], [{ spotAnimId: sphere.blocked, target: buildActorVisualTarget(you), height: 92, delayCycles: 0 }]);
    });
    this.later(Math.floor(sphereFlightCycles / 30) + 1, (ctx) => {
      const you = ctx.world.getPlayer();
      if (!you.alive || this.deaths !== life || you.activePrayer === sphere.prayer) return;
      this.hurt(`Sphere of ${colour}`, Math.floor(you.vitals.hp / 2));
    });
  }
  usePower(power, player, context) {
    const { end } = this.shotTiming(player);
    if (power === "acidDrip") {
      this.animate(context, [], [], [this.shotVisual(spotAnims.acid, player, end)]);
      return this.acidDrip(context, 1); // OBS (10 of 10): the first pool the tick after it is thrown
    }
    if (power === "deepBurn") {
      // OBS (7 of 7): 10 cycles a tile from 46 (76 at 3 tiles, 106 at 6), taking hold as it lands.
      const burnEnd = 32 + 14 + 10 * chebyshev(this.mouth(this.facing), player.position);
      this.animate(context, [], [], [this.shotVisual(spotAnims.deepBurn, player, burnEnd)]);
      return this.deepBurn(context, Math.floor(burnEnd / 30));
    }
    if (power === "sphere") return this.sphere(player, context);
    return this[power](context);
  }

  // --- the left claw ----------------------------------------------------------------------
  clawSpecial(context, skipped = false) {
    if (this.claws.leftClaw !== "up" || context.tick < this.clenchedUntil) return;
    const rotation = this.phaseIndex === 2 ? finalClawRotation : clawRotation;
    const special = rotation[this.clawIndex % rotation.length];
    this.clawIndex = (this.clawIndex + 1) % rotation.length;
    if (skipped) return;
    this.floor.healingHand = false;
    const seqs = this.leftSeqs();
    const seq = { crystalBurst: seqs.burst, lightning: seqs.lightning, teleport: seqs.teleport, healingHand: locSeqIds.leftClaw.heal }[special];
    this.look("leftClaw", "active", seq);
    this.sound(context, olmSoundIds.clawSpecial);
    if (this.phaseIndex === 2) this.lastPhaseSpecials++;
    this.later(3, () => {
      if (this.claws.leftClaw === "up" && this.now >= this.clenchedUntil) this.look("leftClaw", "active", seqs.idle);
    });
    this[special](context);
  }
  // The left claw's sequences: its own, or those it has with the right claw dead.
  leftSeqs() {
    return this.claws.rightClaw === "up" || this.claws.rightClaw === "rising" ? locSeqIds.leftClaw : { ...locSeqIds.leftClaw, ...locSeqIds.leftClaw.alone };
  }
  clench(context) {
    const seqs = locSeqIds.leftClaw;
    const claw = context.world.getNpc(leftClawActorId);
    if (!claw) return;
    this.clenchedUntil = context.tick + clenchTicks;
    claw.untargetable = true;
    this.message(context, "The Great Olm's left claw clenches to protect itself temporarily.");
    this.look("leftClaw", "active", seqs.clench);
    this.later(3, () => this.look("leftClaw", "active", seqs.clenched));
    this.later(clenchTicks, (ctx) => {
      const left = ctx.world.getNpc(leftClawActorId);
      if (!left?.alive || this.claws.leftClaw !== "up") return;
      left.untargetable = false;
      this.look("leftClaw", "active", seqs.unclench);
      this.later(3, () => this.look("leftClaw", "active", this.leftSeqs().idle));
    });
  }

  // --- the player's hits -------------------------------------------------------------------
  getEngineRules() {
    return {
      playerDamageOnNpc: (damage, { target, attack }) => this.playerDamage(damage, target, attack),
      playerAlwaysAccurate: (context, attack) => this.floor.fires.includes(attack.target?.id),
      // A bind holds his step; so does the Olm moving him (a shunt, a portal, the flame wall), and the tick after it the
      // clicked tile is dropped (the input lock): he does not walk back to it, as in the game.
      // After a death he is held where he comes back down until he would be there (respawn).
      playerMovementLocked: (rules) => rules.tick < this.floor.boundUntil || rules.tick === this.forcedMoveAt,
      playerInputLocked: (rules) => rules.tick === this.forcedMoveAt + 1 || rules.tick <= this.heldUntil,
      playerRespawn: (rules) => this.respawn(rules.tick),
      onTickStart: () => this.takeRuleOutcome(),
    };
  }
  // The engine's rule playerRespawn: a death sends him back outside the barrier, the Olm fighting on. What was on him
  // (Deep Burn, the acid drip, a bind) goes with the death, and what was coming at him (a sphere, a portal, the falling
  // crystals of a cry) is for a life that has ended: each of those checks `deaths` as it lands. The engine drops his
  // queued hits.
  // A hit thrown before the head died may still kill him as it collapses: he comes back down all the same, and the
  // kill stands.
  respawn(tick) {
    this.deaths++;
    this.respawned = true;
    this.heldUntil = tick + respawnHeldTicks;
    // Out of the room from the tick he dies: a blow of the hazards lands before the head acts in the same tick, and it
    // must find no one to attack.
    this.inRoom = false;
    this.passedOn = null;
    this.floor.burn = null;
    this.floor.dripUntil = -1;
    this.floor.boundUntil = -1;
    this.floor.portal = null;
    this.pendingDrain = 0;
    this.pendingPrayerDrain = 0;
    return { position: [...respawnTile] };
  }
  // The barrier: a click on it ("Pass") walks him up to it, and from the tile in front he steps through it to the
  // tile beyond, two tiles in one tick (OBS: the click on [31, 33] at 2098, at [32, 32] at 2102 and [32, 34] at
  // 2103). The interface keeps handing in the tile clicked: he does not pass back on it until he clicks elsewhere.
  moveDisplacedPlayer(player, targetTile, place) {
    if (this.passedOn && !(targetTile && sameTile(targetTile, this.passedOn))) this.passedOn = null;
    if (player.attackTarget || !targetTile || !onBarrier(targetTile)) return undefined;
    const [x, y] = player.position;
    const across = y === barrier.row - 1 ? 1 : y === barrier.row + 1 ? -1 : 0;
    if (this.passedOn || !across || x < barrier.x[0] || x > barrier.x[1]) {
      if (!this.passedOn) return undefined; // on his way to it
      player.previousPosition = [...player.position];
      player.movementPath = [];
      player.isMoving = false;
      return false;
    }
    this.passedOn = [...targetTile];
    place([x, barrier.row + across], across > 0 ? 1024 : 0);
    return true;
  }
  movePlayer(context, tile) {
    const player = context.world.getPlayer();
    context.teleportPlayer(tile, player.facing);
    this.forcedMoveAt = context.tick;
  }
  takeRuleOutcome() {
    const outcome = {};
    if (this.pendingPrayerDrain) outcome.prayerPointsDelta = -this.pendingPrayerDrain;
    if (this.pendingDrain) outcome.playerStatDrains = { attack: this.pendingDrain, strength: this.pendingDrain, defence: this.pendingDrain, ranged: this.pendingDrain, magic: this.pendingDrain };
    this.pendingPrayerDrain = 0;
    this.pendingDrain = 0;
    return Object.keys(outcome).length ? outcome : null;
  }
  playerDamage(damage, target, attack) {
    if (this.floor.fires.includes(target.id)) {
      if (this.isDousing(attack)) return target.vitals.hp;
      // OBS: what the game says to a player who goes at a fire with no water spell (9 times in 4 raids).
      this.message(this.context, "The magical fire doesn't seem likely to be affected by anything you're carrying.");
      return 0;
    }
    const own = { [headActorId]: "range", [leftClawActorId]: "melee", [rightClawActorId]: "magic" }[target.id];
    if (own && attack?.style && attack.style !== own) damage = Math.floor(damage * offStyleLeaves);
    if (target.id === leftClawActorId) {
      if (this.claws.leftClaw !== "up" || this.now < this.clenchedUntil) return 0;
      if (this.floor.healingHand && damage > 0) {
        // OBS: the healing hand's hits are heals on the claw.
        healNpc(target, damage, this.context.tickEvents);
        return 0;
      }
      if (damage >= clenchThreshold && damage < target.vitals.hp && this.claws.rightClaw === "up" && this.phaseIndex < 2) this.later(0, (ctx) => this.clench(ctx));
      return damage;
    }
    if (target.id === rightClawActorId) return this.claws.rightClaw === "up" ? damage : 0;
    if (target.id === headActorId) {
      if (this.phase !== "active") return 0;
      if (!this.finalStand && damage > 0) {
        const hurt = Math.min(damage, target.vitals.hp - 1);
        this.headDamage.push({ amount: hurt, at: this.now + headHealBackTicks });
        this.later(headHealBackTicks, (ctx) => this.healHeadDue(ctx));
        return hurt;
      }
      return damage;
    }
    return damage;
  }
  healHeadDue(context) {
    const due = this.headDamage.filter((entry) => entry.at <= context.tick);
    this.headDamage = this.headDamage.filter((entry) => entry.at > context.tick);
    const amount = due.reduce((sum, entry) => sum + entry.amount, 0);
    if (amount > 0 && !this.finalStand) this.healHead(context, amount);
  }
  healHeadNow(context) {
    const amount = this.headDamage.reduce((sum, entry) => sum + entry.amount, 0);
    this.headDamage = [];
    if (amount > 0) this.healHead(context, amount);
  }
  healHead(context, amount) {
    const head = context.world.getNpc(headActorId);
    if (head?.alive) healNpc(head, amount, context.tickEvents);
  }

  // --- the flame wall's fires ---------------------------------------------------------------
  spawnFire(context, tile) {
    const id = `great-olm-fire-${this.fireCount++}`;
    const actor = fireDefinition.createActor({
      id, kind: "npc", role: "minion", npcTypeId: npcTypeIds.fire, archetypeId: "great-olm-fire", size: 1, alive: true,
      position: [...tile], previousPosition: [...tile], facing: 0, history: new Map(), passThruNpcs: true,
      vitals: { hp: 1, maxHp: 1 }, // inferred: one douse puts a fire out
      formulaStats: structuredClone(getMonsterFormulaStats(statTypeIds.head)), // inferred: never rolled (a douse always lands)
      menuColor: "#00ffff", // CACHE: its name is cyan
      combat: { attackSpeed: 4, attackRange: 0, attackStyle: "magic", nextActionTick: Infinity, targetId: null, lastAttackTick: null,
        animations: { idle: null, walk: null, run: null, attack: null, death: null } },
    }, {});
    context.spawnNpc(actor);
    this.floor.fires.push(id);
  }
  refineArenaConfig(arena) {
    this.arenaBase = arena;
    return this.arenaWithBlockers();
  }
  arenaWithBlockers() {
    const base = this.arenaBase;
    if (!base?.collisionMap) return base;
    const blocked = this.blockedTiles();
    if (blocked.size === 0) return base;
    const map = base.collisionMap;
    const getFlag = (x, y) => (blocked.has(x + "," + y) && map.getFlag(x, y) !== -1 ? map.getFlag(x, y) | CollisionFlag.OBJECT : map.getFlag(x, y));
    return {
      bounds: base.bounds,
      walkableTiles: base.walkableTiles ? new Set([...base.walkableTiles].filter((tile) => !blocked.has(tile))) : null,
      collisionMap: { sizeX: map.sizeX, sizeY: map.sizeY, getFlag, hasFlag: (x, y, mask) => { const flag = getFlag(x, y); return flag !== -1 && (flag & mask) !== 0; } },
    };
  }
  updateArena() {
    if (this.arenaBase) setArenaConfig(this.arenaWithBlockers(), getArenaDefaultWalkable());
  }

  // --- what is read off it ---------------------------------------------------------------------
  getOutcome() {
    return this.outcome;
  }
  // The scene draws the parts and the floor from this (presentation.js); a script reads what is coming.
  getSnapshot() {
    const floor = this.floor;
    return {
      kind: this.kind,
      state: {
        phase: this.phase,
        phaseName: this.phaseAt(this.phaseIndex).name,
        phasePowers: [...this.phasePowers],
        side: this.side,
        facing: this.facing,
        finalStand: this.finalStand,
        claws: { ...this.claws },
        clenched: this.now < this.clenchedUntil,
        healingHand: floor.healingHand === true,
        nextStepAt: this.nextStepAt,
        looks: structuredClone(this.looks),
        pools: floor.pools.map(({ tile }) => [...tile]),
        bombs: floor.bombs.filter((bomb) => bomb.landsAt <= this.now).map(({ tile, explodesAt }) => ({ tile: [...tile], explodesAt })),
        crystals: floor.crystals.map(({ tile, large }) => ({ tile: [...tile], large })),
        bolts: floor.bolts.map(({ x, y, dy }) => ({ x, y, dy })),
        portal: floor.portal && { tile: [...floor.portal.tile], at: floor.portal.at },
        wall: floor.wall && { rows: [...floor.wall.rows], flamesAt: floor.wall.flamesAt, until: floor.wall.until },
        siphon: floor.siphon && { tiles: floor.siphon.tiles.map((tile) => [...tile]), at: floor.siphon.at },
        shadows: floor.shadows.map(({ tile, landsAt }) => ({ tile: [...tile], landsAt })),
        dripping: this.now < floor.dripUntil,
        burning: floor.burn !== null,
        bound: this.now < floor.boundUntil,
        regrowths: this.regrowths,
        lastPhaseSpecials: this.lastPhaseSpecials,
        acidBackToBack: floor.acidBackToBack === true,
        deaths: this.deaths,
      },
      visuals: {},
    };
  }
  // The replay's auto markers (client/replay/markers.js): each phase as it is up, and the final stand.
  getAutoMarkers() {
    const markers = [];
    if (this.phase === "active" && this.phaseIndex > this.startPhase) markers.push({ id: `${startPhases[this.phaseIndex]}-phase`, label: this.phaseIndex === 2 ? "last phase" : "second phase" });
    if (this.finalStand) markers.push({ id: "final-stand", label: "final stand" });
    return markers;
  }
  getNpcDamageSourceLabel(npcId) {
    if (npcId === leftClawActorId) return "Great Olm (Left claw)";
    if (npcId === rightClawActorId) return "Great Olm (Right claw)";
    if (npcId === headActorId) return "Great Olm";
    return "Fire";
  }
  getNpcDefinitions() {
    return this.definitions;
  }
  processNpcTick(npc, context) {
    return this.definitions.tick(npc, { ...context, random: this.random });
  }
  executeCommand(command, context) {
    if (command?.encounter !== greatOlmKind) return null;
    // The command's context has no events: what it starts runs with the tick's hazards.
    this.now = context.tick;
    if (command.type === "power" && this.phase === "active") {
      this.later(0, (ctx) => this.usePower(command.power, ctx.world.getPlayer(), ctx));
      return { gameEvents: [] };
    }
    if (command.type === "claw" && this.phase === "active" && this.claws.leftClaw === "up") {
      this.later(0, (ctx) => this[command.special](ctx));
      return { gameEvents: [] };
    }
    return null;
  }
}
Object.assign(GreatOlmEncounter.prototype, powers);

const powerAction = (power, label) => ({ command: { encounter: greatOlmKind, type: "power", power }, label });
const clawAction = (special, label) => ({ command: { encounter: greatOlmKind, type: "claw", special }, label });

export const greatOlmDefinition = {
  kind: greatOlmKind,
  factory: () => new GreatOlmEncounter(),
  descriptor: {
    kind: greatOlmKind,
    displayName: "Great Olm",
    description: "The Chambers of Xeric, solo. The head and both claws over three phases: orbs and spheres, crystal bursts, lightning and portals, falling crystals, acid, the flame wall and its final stand.",
    seo: {
      title: "OSRS Great Olm Simulator",
      description: "Practice the Great Olm of the Chambers of Xeric in your browser, solo: its head and claws over three phases, its head turning, crystal bursts, lightning and portals, acid, the flame wall and its final stand.",
      h1: "Great Olm Simulator",
      intro: "The Great Olm is the final boss of the Chambers of Xeric in OSRS. This sim covers a solo Olm from a recorded raid: its magic and ranged orbs and spheres, the head turning to where you stand or to a claw just hit (thralls included), its left claw's crystal bursts, lightning and portals, falling crystals, crystal bombs, acid, the flame wall and Deep Burn, the claws growing back in the last phase, and its final stand.",
      keywords: ["OSRS Great Olm", "Great Olm simulator", "Olm practice", "Chambers of Xeric", "CoX solo"],
    },
    mapSquare: greatOlmMapSquare,
    playerStart,
    loadsMapLocs: true,
    // CACHE: the barrier is left out of the map's collision so that the walkable area, found from a tile of the
    // antechamber (the rope's foot, where he stands, is not one), takes in the room; it is made solid again on top
    // (powers.js, blockedTiles). It is passed by clicking it (moveDisplacedPlayer).
    collision: { mode: "auto", seed: [32, 28], excludedStaticLocIds: new Set([barrier.locId]) },
    // It waits for the player to come in (encounter.js, tickEntry): nothing to count down to.
    fightStartCountdown: false,
    victory: { title: "VICTORY", narrative: "THE GREAT OLM COLLAPSES", accent: "gold" },
    isWorkInProgress: true,
    loadouts: greatOlmLoadouts,
    combatAchievements: greatOlmCombatAchievements,
    // WIKI (Chambers of Xeric/Strategies, "Safespotting", its picture "Great Olm safespots.png"): spots 1 to 4 against
    // the west wall and 5 to 8 against the east, where the head is "forced to turn, as they are outside of its visual
    // range". Rows inferred from the picture, with 1, 4, 5 and 8 just beyond the middle's view.
    tileMarkerPresets: [{
      id: "great_olm_safespots", name: "Head-turning spots", description: "The wiki's spots 1 to 8, where the head turns (with it on the far wall): 1 and 8 turn it left, 4 and 5 right, 2 and 7 to the middle from the right, 3 and 6 to the middle from the left",
      link: "https://oldschool.runescape.wiki/w/Chambers_of_Xeric/Strategies#Safespotting",
      markers: [[28, 38, "1"], [28, 41, "2"], [28, 47, "3"], [28, 50, "4"], [37, 38, "5"], [37, 42, "6"], [37, 46, "7"], [37, 50, "8"]].map(([x, y, label]) => [x, y, "#CCFFFF00", label]),
    }],
  },
  controls: {
    defaultMechanicsConfig: { [startPhaseKey]: "first", [firstWallKey]: "random" },
    mechanicsToggles: [{
      key: startPhaseKey, label: "Start at", setup: true,
      choices: [{ value: "first", label: "First phase" }, { value: "second", label: "Second phase" }, { value: "final", label: "Last phase" }],
    }, {
      key: firstWallKey, label: "First phase on", setup: true,
      choices: [{ value: "random", label: "Either wall" }, { value: "west", label: "West wall" }, { value: "east", label: "East wall" }],
    }],
    debugActions: [
      powerAction("fallingCrystals", "Falling crystals now"),
      powerAction("crystalBombs", "Crystal bombs now"),
      powerAction("acidSpray", "Acid spray now"),
      powerAction("acidDrip", "Acid drip now"),
      powerAction("flameWall", "Flame wall now"),
      powerAction("deepBurn", "Deep Burn now"),
      powerAction("lifeSiphon", "Life Siphon now"),
      powerAction("sphere", "Sphere now"),
      clawAction("crystalBurst", "Crystal burst now"),
      clawAction("lightning", "Lightning now"),
      clawAction("teleport", "Teleport now"),
      clawAction("healingHand", "Healing hand now"),
    ],
  },
};
export { greatOlmDefinition as definition };
export const order = 87;
