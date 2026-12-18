// The Grotesque Guardians, Dusk and Dawn
// (https://oldschool.runescape.wiki/w/Grotesque_Guardians), on the Slayer
// Tower's roof.
//
// Four phases, each ended by hitpoints:
// - first: Dawn attacks every 6 ticks (two ranged projectiles, a kick beside
//   her, a stone ball that holds the player); nothing harms Dusk, who walks
//   to the player and swings every 6 ticks;
// - second, from 55% of Dawn's hitpoints: she flies off and Dusk fights
//   alone; 11 ticks in comes his blinding attack, which blinds, throws and
//   hits a player still beside him 3 ticks on, as rocks fall, three
//   of them near the player;
// - the lightning, from 55% of Dusk's: sixteen vortices, one under the
//   player; then the third phase, Dawn again, with three energy spheres that
//   heal her 90 each unless the player walks onto them;
// - fourth, when Dawn is dead: Dusk takes her essence, pulls the player into
//   a prison of flames with one way out, and fights with melee and two
//   ranged orbs.
//
// OBS is one player's Outside recordings (9 December 2026): 51 whole kills
// from the guardians' appearing on, and, where a count is of 62, 11 more
// fights that miss their start or their end. Protect from Melee is on in
// nearly all. Not in them, and so not here or from the wiki alone: a second
// prison's timing, the blinding attack from Dusk's north, and what Protect
// from Missiles leaves of an orb that hits.
import { getMonsterFormulaStats, getMonsterHitpoints } from "../../engine/monsterStats.js";
import { createSeededRandom } from "../../engine/random.js";
import { getWeaponFormulaStyle } from "../../engine/weapons.js";
import { getWeaponCategory } from "../../data/weaponCategories.js";
import { defineNpc, NpcDefinitionRegistry } from "../shared/npcDefinitions.js";
import { rollNpcAttack } from "../shared/npcAttack.js";
import { buildActorVisualTarget, getProjectileSourcePosition, healNpc } from "../shared/npcHelpers.js";
import { emitInfernoNpcAttack, emitInfernoVisual } from "../inferno/events.js";
import {
  npcTypeIds, spotAnims, floor, duskStart, dawnStart, dawnReturn, duskLightningTile, duskGuardTile, playerStart,
  size, largeSize, onFloor, key, distanceTo,
} from "./ids.js";
import { grotesqueGuardiansLoadouts } from "./loadouts.js";
import { grotesqueGuardiansCombatAchievements } from "./combatAchievements.js";

export const grotesqueGuardiansKind = "grotesque_guardians";
// CACHE: region 6727, the square the roof's instance copies (OBS: its templates).
export const grotesqueGuardiansMapSquare = { x: 26, y: 71 };
export const dawnActorId = "dawn";
export const duskActorId = "dusk";

const attackSpeed = 6; // TABLE; OBS: 546 of 571 of Dawn's gaps, 485 of 494 of Dusk's swings
// WIKI (Strategies): "Upon reaching 55% health". OBS: her bar the tick before she left was 26 to 38 of 60, his 30 to 41 of 60.
const phaseHp = Math.floor(450 * 0.55);
const dawnFirstAttack = 3; // OBS: ticks after she appears (51 of 51)
const duskFirstSwing = 10; // OBS: ticks after he appears (48 of 51)
const duskSwingMax = 15; // WIKI: "a slash attack up to 15"
const kickMax = 15; // WIKI
const meleePrayerLeaves = 0.2; // WIKI: Protect from Melee "cuts it by 80%"; OBS: 0 to 3 of his swings and her kicks through it
const dawnRangedMax = 9; // WIKI: "two hits, each with a max of 9"; OBS: 0 to 10 each
// A ranged attack's first projectile, hers or his, flies 40 cycles and 5 more for each tile from the guardian's
// south-west tile to the player's as the tick began (OBS: 503 of 503), the second 30 cycles behind it; each hits on
// the tick its flight ends in (502 of 503).
const rangedFlight = (guardian, player) => 40 + 5 * near(guardian.position, player.position);
const rangedLands = (flight) => [Math.floor(flight / 30), Math.floor(flight / 30) + 1];
// OBS, 62 fights, the sphere casts aside: a stone ball in 57 of 604 of her attacks; of the rest, a kick in 222 of 444
// beside her, corners included, and in none of 103 farther off.
const stoneChance = 1 / 11;
const kickChance = 1 / 2;
const stoneReach = 4;
const stoneFalloff = 0.6; // a fit: stoneBall
// OBS: its projectile flies 45 cycles and 10 more for each tile from her south-west tile to the player's as the tick
// began (57 of 57), and it traps the player on the first tick after that (4 of 4).
const stoneFlight = (dawn, player) => 45 + 10 * near(dawn.position, player.position);
const stoneLongFlight = 95; // OBS: the ball is 65 cycles or more in the air from here on (it leaves 30 in), and its shadow is 1447
const flinchAfterSlash = 3; // OBS: ticks after his slash began before Dusk flinches again (3 to 5 in 68, never fewer)
const flinchAfterBlinding = 7; // OBS: the same after his blinding attack (7 to 11 in 46)
const stoneMax = 15; // WIKI: "deals up to 15"
// OBS: the player attacked again 8 ticks after it trapped him, in 4 of 4, and neither walked nor attacked before
// (WIKI: "freezes for 10 ticks").
const stoneHoldTicks = 8;
// His slash alone has a second animation (OBS: 7788 in 33 of 109 of his attacks alone), which hits as the other does
// (through Protect from Melee, 0 in 32 of 33 and one 1).
const otherSlashChance = 1 / 3;
// The blinding attack. OBS, 62 fights: his animation (7802) in place of his first attack from 11 ticks into the second
// phase on (60 on the 11th, 2 on the 13th). 3 ticks on, a player within a tile of him is blinded (19 of 19; none who
// had stepped 2 tiles or more away): the player's animation 7208 and a white screen. A tick later he is thrown up to 6
// tiles, as far as the roof goes: southward from Dusk's south (16 of 16, 1 to 5 tiles, each to the edge), westward
// from his west (2 of 2, 6 tiles, short of the edge) and southward from his east (1 of 1, 6 tiles; inferred: always,
// as the one case had a tile of roof to the east). Inferred: northward from his north, southward from under him. 2
// ticks after that he gets up (785), and 5 ticks after the blinding he takes 21 to 35 (19 hits, all with Protect
// from Melee on) and can walk and attack again the tick after (no step or attack sooner in 19 of 19).
// WIKI: "30+ damage".
// The white screen is not drawn here.
const blindTicks = 3;
const blindThrowTicks = 1;
const blindThrowTiles = 6;
const blindRiseTicks = 3;
const blindHitTicks = 5;
const blindHeldTicks = 6;
const blindDamage = [21, 35];
// OBS: he takes no step in the 12 ticks after its animation (51 of 51, the player 2 tiles or more off him in most);
// his next steps were 17 to 20 ticks after it.
const blindStandsTicks = 12;
export const blindedSeq = 7208;
export const thrownSeq = 368;
export const risingSeq = 785;
export const blindingSource = "Dusk's blinding attack";
// The trample. WIKI (Dusk): "if players stand under Dusk in the 2nd or last phase ... they will be trampled and
// receive 30-40 damage"; Strategies: "up to 40". OBS: eight hits of 22 to 36, each with the message, most on a
// player under him for a second tick in a row, one or two ticks after the first (none in five single ticks under him
// in those phases).
const trampleDamage = [22, 40];
const tooHighText = "It's flying too high to hit using melee.";
const wingText = "Dusk is defending himself with his wing! He absorbs the attack.";
const armourText = "Dusk's stone armour absorbs all magic and ranged based attacks.";
const trampleText = "You get trampled under Dusk's massive body.";
export const trampleSource = "Dusk's trample";
// The last blow. WIKI: a rock hammer finishes each guardian, unless the Gargoyle smasher ability is unlocked. OBS: the
// player's hammer animation (401) 2 ticks after each one's death (51 of 51 for Dawn, 50 of 51 for Dusk), with no
// hammer used by hand. Inferred: the ability is unlocked here, as the client has no rock hammer.
export const hammerSeq = 401;
const hammerTicks = 2;
// OBS: the player's animation as he is pulled into the prison (51 of 51).
export const pulledSeq = 1157;
const dawnLeaveTicks = 5; // OBS: Dusk can be attacked 5 ticks after she stops (51 of 51)
const duskAloneFirst = 5; // OBS: his first attack, ticks into the second phase (50 of 51)
const rockfallAt = 11; // OBS: ticks into the second phase (62 of 62, whatever he is doing), and the earliest for his blinding attack
const afterRockfall = 10; // OBS: his next attack (36 of 43; 11 or 12 in the rest)
// OBS: rocks again, without his animation or a pause in his attacks, in 6 of the 27 second phases that lasted 15
// ticks past the first: 15, 15, 16, 19, 24 and 27 ticks after it. Inferred from those 6 in 129 such ticks: from 15
// ticks after a rockfall on, 1 tick in 21.
const rockfallAgain = 15;
const rockfallAgainChance = 1 / 21;
// OBS, 68 rockfalls: 11 rocks in 48, 10 in 19, 9 in one; never fewer than 3 (2 in three of the tens) within 3 tiles of
// the player's tile as the tick began, 4.3 on average. Inferred: 3 of them fall there and 8 anywhere, and two on one
// tile are one (which makes 27 in 100 rockfalls short, as 20 of the 68 are).
const rocksNear = 3;
const rockNearReach = 3;
const rocksAnywhere = 8;
const rockLandTicks = [6, 7, 8, 9]; // OBS: 117, 128, 146 and 145 of 536 rocks
const rockEdge = [10, 22]; // WIKI: "Edges up to 22"; OBS: no hit under 10
// OBS: a tile from a rock, 10 to 20; right under one, once: 12, "You have been knocked out!", and neither a step nor an attack for 10 ticks.
// Each on the tick the rock's flight ends in (15 of 15 with one rock near), by the player's tile as that tick began.
// WIKI: "being caught directly in one will also knock the player out, stunning them for 10 ticks".
const rockStunTicks = 10;
const rockStunText = "You have been knocked out!";
const stoneTrapText = "You have been trapped in stone!"; // OBS (4 of 4)
const vortexTicks = 4; // OBS: the vortices appear 4 ticks after the lightning starts (45 of 51)
// OBS (61 of 61): sixteen, one in each column of the roof, the one in the player's column on the tile he stood on the
// tick before; eight of each colour, two of each colour in each of four waves, which appear 30 cycles apart.
const vortexKinds = [spotAnims.vortexA, spotAnims.vortexB].flatMap((id) => [0, 1, 2, 3].flatMap((wave) => [{ id, wave }, { id, wave }]));
// OBS: ticks after the lightning started. The first wave hurts from the 7th, each later one a tick after the one before,
// and all to the 13th: a player within a tile of one was hit on all but one of those ticks, and on none outside them.
const vortexHurts = [7, 13];
const vortexDamage = [5, 10]; // WIKI: "5-10 per tick"; OBS: 5 to 10
const lightningTicks = 15; // OBS: to the third phase (45 of 51)
const spheresAt = 5; // OBS: ticks into the third phase (47 of 51)
const spheresAgain = 96; // OBS: between two casts (96, 96 and 97)
// OBS: a sphere flies 45 cycles and 10 more for each tile from the middle of Dawn to its own (186 of 197; a tile off
// in the rest), and stands on the first tick after that (184 of 184).
const sphereFlight = (from, tile) => 45 + 10 * near(from, tile);
const sphereLife = 30; // OBS: it flies to her 30 ticks after it stands
const sphereHealTicks = 3; // OBS: and heals her 3 ticks later
const sphereHeal = 90; // WIKI, OBS: 40 heals of 90
const duskGuardFirst = 8; // OBS: his first swing, ticks into the third phase (50 of 51)
// OBS, ticks after Dawn's death: her death's animation 3, Dusk turns 3, he takes her essence 5, she is gone and he
// grows 9, the player is pulled 13, the flames stand 15, they burst 19, he can be attacked 24 (51 of 51 each).
const absorb = { turn: 3, essence: 5, grow: 9, pull: 13, flames: 15, burst: 19, fight: 24 };
const prisonMax = 65; // WIKI: "up to 65 damage"; OBS: 35 to 61 (five hits)
const prisonMin = 35; // OBS: the least of the five; inferred
const finalFirst = 5; // OBS: his first attack, ticks into the fourth phase (47 of 50)
const finalMeleeMax = 26; // WIKI
const finalOrb = 15; // WIKI: the first orb "always 60% of max hit"; OBS: 15 or nothing (16 and 92)
// WIKI: "First attack has a 2/3 chance of the style that bypasses your prayer. After that, a 1/6 chance to switch, or 1/3 when praying the matching style."
const finalBypass = 2 / 3; // OBS with Protect from Melee: ranged first in 40 of 51; then a switch in 15 of 49 after a melee and 19 of 123 after ranged
const finalSwitch = 1 / 6;
const finalSwitchPrayed = 1 / 3;
// Inferred: no recording has a second prison (the longest fourth phase was 58 ticks): after twelve attacks.
const prisonEvery = 12;
const deathTicks = 9; // OBS: the kill is counted 9 ticks after his death

// OBS: with the player under him, Dusk steps a tile north, south, east or west: on 33 of 40 ticks beside Dawn (inferred:
// on all, unless the way he picks is blocked), on 10 of 33 alone.
const asideAlone = 1 / 3;

// Practice: where the fight starts. The later starts put both at the hitpoints that end the phase before (inferred:
// a kill reaches each phase at or just under 55%).
export const startPhaseKey = "grotesqueGuardiansStartPhase";
const startPhases = [
  { value: "first", label: "1" },
  { value: "second", label: "2" },
  { value: "lightning", label: "3" },
  { value: "fourth", label: "4" },
];

export const prisonSource = "Dusk's prison";
export const vortexSource = "Lightning";
export const rockSource = "Dawn's rockfall";
const stoneSource = "Dawn's stone ball";

const dawnStats = () => structuredClone(getMonsterFormulaStats(npcTypeIds.dawn));
const duskStats = (final) => structuredClone(getMonsterFormulaStats(final ? npcTypeIds.duskFinal : npcTypeIds.dusk, final ? undefined : "First form"));

const dawnDefinition = defineNpc({
  id: "grotesque-dawn",
  move: () => [],
  tick: ({ actor, context, config }) => config.dawnTurn(actor, context),
});
const duskDefinition = defineNpc({
  id: "grotesque-dusk",
  move: ({ actor, context, config }) => config.moveDusk(actor, context),
  tick: ({ actor, context, config }) => config.duskTurn(actor, context),
});

const onTile = (spotAnimId, position, delayCycles = 0) => ({ spotAnimId, target: { kind: "tile", position: [...position] }, height: 0, delayCycles, onGround: true });
const onActor = (spotAnimId, actor, height = 0) => ({ spotAnimId, target: buildActorVisualTarget(actor), height, delayCycles: 0 });
const tileProjectile = (spotAnimId, from, to, startDelayCycles, endDelayCycles, startHeight, endHeight) => ({
  spotAnimId, sourcePosition: [from[0] + 0.5, from[1] + 0.5], target: { kind: "tile", position: [...to] },
  startDelayCycles, endDelayCycles, slope: 0, startOffset: 0, startHeight, endHeight,
});
const near = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
const ringOf = ([cx, cy]) => {
  const tiles = [];
  for (let x = cx - 2; x <= cx + 2; x++) for (let y = cy - 2; y <= cy + 2; y++) if (near([x, y], [cx, cy]) === 2) tiles.push([x, y]);
  return tiles;
};

class GrotesqueGuardiansEncounter {
  kind = grotesqueGuardiansKind;
  constructor() {
    this.definitions = new NpcDefinitionRegistry([dawnDefinition, duskDefinition].map((definition) => definition.register(this)));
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
    this.stage = "first"; // "first" | "leaving" | "second" | "lightning" | "third" | "absorbing" | "fourth" | "dead"
    this.stageAt = 0;
    this.dawnNextAt = dawnFirstAttack;
    this.duskNextAt = duskFirstSwing;
    this.dawnHp = null; // her hitpoints while she is away
    this.blindingDone = false;
    this.incoming = []; // what will land where: { kind: "stone" | "rock", tile, landsAt }
    this.vortices = []; // { tile, id, wave }, while the lightning lasts
    this.spheres = []; // { tile, locId, standsAt, fliesAt }
    this.spheresNextAt = null;
    this.prison = null; // { centre, flames, gap, standsAt, burstsAt }
    this.prisons = 0; // how many he has made
    this.lastClip = {}; // by guardian: the last clip he began, and when
    this.heldUntil = -1; // the player cannot move before this tick
    this.blindingAt = null; // the tick the blinding attack lands, while it is coming
    this.duskStandsUntil = -1; // Dusk takes no step up to this tick
    this.playerWas = null; // the player's tile as the tick began
    this.underTicks = 0; // ticks in a row the player has ended under Dusk
    this.finalStyle = null; // "melee" | "range"
    this.finalAttacks = 0;
    const start = this.startPhase ?? "first";
    this.begun = start === "first"; // a later start's first tick is still to come (resolveHazards)
    if (start !== "first") {
      this.stage = start === "fourth" ? "third" : "second";
      this.dawnHp = phaseHp;
      this.duskNextAt = duskAloneFirst;
      this.dawnNextAt = Infinity;
    }
  }
  randomInt(low, high) {
    return low + Math.floor(this.random() * (high - low + 1));
  }
  pick(list) {
    return list[Math.floor(this.random() * list.length)];
  }
  later(ticks, task) {
    this.tasks.push({ tick: this.now + ticks, task });
  }
  // The player neither walks nor attacks for `ticks`; he can still eat and drink (OBS). A longer hold stands.
  hold(context, ticks) {
    this.heldUntil = Math.max(this.heldUntil, this.now + ticks);
    context.delayNextAttack("player", ticks - context.getPlayerWeaponState().cooldown);
  }
  enter(stage) {
    this.stage = stage;
    this.stageAt = this.now;
  }
  dawn(world) {
    return world.getNpc(dawnActorId);
  }
  dusk(world) {
    return world.getNpc(duskActorId);
  }
  getSeeds() {
    return { encounterSeed: this.seed };
  }
  getDefaultMechanicsConfig() {
    return { [startPhaseKey]: "first" };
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
  configureRunStart(mechanics) {
    this.startPhase = startPhases.find(({ value }) => value === mechanics?.[startPhaseKey])?.value ?? "first";
    this.random = createSeededRandom(this.seed);
    this.startRun();
  }
  actor(id, npcTypeId, position, definition, extra = {}) {
    const hp = getMonsterHitpoints(npcTypeIds.dawn); // TABLE: 450 each
    return definition.createActor(
      {
        id, kind: "npc", role: "boss", npcTypeId, archetypeId: "grotesque_" + id, size, alive: true,
        position: [...position], previousPosition: [...position], facing: 0, history: new Map(),
        vitals: { hp, maxHp: hp },
        formulaStats: id === dawnActorId ? dawnStats() : duskStats(false),
        combat: {
          attackSpeed, attackRange: id === dawnActorId ? 64 : 1, attackStyle: id === dawnActorId ? "range" : "melee", nextActionTick: Infinity, targetId: "player", lastAttackTick: null,
          animations: { idle: null, walk: null, run: null, attack: null, death: null },
        },
        ...extra,
      },
      {},
    );
  }
  createNpcs() {
    const start = this.startPhase ?? "first";
    const maxHp = getMonsterHitpoints(npcTypeIds.dawn);
    if (start === "second") return [this.actor(duskActorId, npcTypeIds.duskAlone, duskStart, duskDefinition)];
    // From the lightning: Dusk at the hitpoints that start it, so the first tick does.
    if (start === "lightning") return [this.actor(duskActorId, npcTypeIds.duskAlone, duskStart, duskDefinition, { vitals: { hp: phaseHp, maxHp } })];
    // From the prison: Dawn is dead, and the first tick has Dusk take her essence.
    if (start === "fourth") return [this.actor(duskActorId, npcTypeIds.duskGuard, duskGuardTile, duskDefinition, { vitals: { hp: phaseHp, maxHp } })];
    return [this.actor(duskActorId, npcTypeIds.dusk, duskStart, duskDefinition), this.actor(dawnActorId, npcTypeIds.dawn, dawnStart, dawnDefinition)];
  }
  visual(context, { animations = [], graphics = [], projectiles = [] }) {
    for (const [actorId, clipId] of animations) this.clipBegan(actorId, clipId);
    emitInfernoVisual(context.tickEvents, { animations: animations.map(([actorId, clipId]) => ({ actorId, clipId, delayCycles: 0 })), projectiles, graphics });
  }
  // The last clip each guardian began, and when: a flinch does not cut into his attack.
  clipBegan(actorId, clipId) {
    (this.lastClip ??= {})[actorId] = { clipId, at: this.now };
  }
  // OBS (86 recordings): a guardian flinches on the tick the player's attack begins, a tick before it lands. Dawn
  // does at any time (7775; 1,046 of her 1,069 hits had it). Dusk does in the second phase only (7794), and not
  // within 2 ticks of his own slash or 6 of his blinding attack (never sooner in 171). His wing forms have none, and
  // his last form plays its stand (7797) for it, which shows nothing.
  flinch(context, targetId) {
    const last = this.lastClip?.[targetId];
    const since = last ? this.now - last.at : Infinity;
    if (targetId === dawnActorId) {
      if ((this.stage === "first" || this.stage === "third") && this.dawn(context.world)?.alive && since > 0) this.visual(context, { animations: [[dawnActorId, "flinch"]] });
      return;
    }
    if (this.stage !== "second" || !this.dusk(context.world)?.alive) return;
    if (since >= (last?.clipId === "blinding" ? flinchAfterBlinding : flinchAfterSlash)) this.visual(context, { animations: [[duskActorId, "flinch"]] });
  }
  message(context, text) {
    context.tickEvents.emit({ type: "game_message", kind: "game", segments: [{ text }] });
  }
  floorTiles(count, taken = []) {
    const used = new Set(taken.map(key));
    const tiles = [];
    while (tiles.length < count) {
      const tile = [this.randomInt(floor.minX, floor.maxX), this.randomInt(floor.minY, floor.maxY)];
      if (used.has(key(tile))) continue;
      used.add(key(tile));
      tiles.push(tile);
    }
    return tiles;
  }

  // --- every tick ----------------------------------------------------------
  resolveHazards(context) {
    this.now = context.tick;
    this.world = context.world;
    for (let due = this.takeDueTask(); due; due = this.takeDueTask()) due.task(context);
    this.incoming = this.incoming.filter((entry) => entry.landsAt > this.now);
    const dawn = this.dawn(context.world);
    const dusk = this.dusk(context.world);
    this.refuseMelee(context);
    if (!this.begun) {
      this.begun = true;
      this.stageAt = this.now;
      this.duskNextAt = this.now + duskAloneFirst;
      if (this.startPhase === "fourth") this.absorbEssence(context);
      else this.firstRockfall();
    }
    if (this.stage === "first" && dawn?.alive && dawn.vitals.hp <= phaseHp) this.dawnLeaves(dawn, dusk, context);
    else if (this.stage === "second" && dusk?.alive && dusk.vitals.hp <= phaseHp) this.lightning(dusk, context);
    const damages = this.pending;
    this.pending = [];
    return damages;
  }
  // A melee attack on Dawn is no attack (OBS, 34 of 34: the message on the click, 1 to 6 tiles from her, with no step
  // towards her and no weapon time lost: Dusk is hit a tick or two later). WIKI: a halberd reaches her.
  refuseMelee(context) {
    const player = context.world.getPlayer();
    if (player.attackTarget !== dawnActorId || !player.attackInteractionActive || player.manualCastSpell) return;
    const weapon = player.equipment.weapon;
    if (!getWeaponFormulaStyle(weapon, player.selectedAttackStyleIndex).startsWith("melee") || getWeaponCategory(weapon) === "polearm") return;
    player.attackTarget = null;
    player.attackInteractionActive = false;
    this.message(context, tooHighText);
  }
  // What Dusk absorbs is said as the player attacks (OBS: the wing, 715 of 716 the tick before the 0 lands). Inferred:
  // the armour at the same moment; the recordings have it only of a thrall, in 22 fights of 62, and no thrall says it here.
  sayAbsorbed(context) {
    for (const event of context.tickEvents?.eventBuffer ?? []) {
      if (event.type !== "attack_started" || event.sourceId !== "player") continue;
      this.flinch(context, event.targetId);
      if (event.targetId !== duskActorId) continue;
      if (this.stage !== "second" && this.stage !== "fourth") this.message(context, wingText);
      else if (event.style !== "melee") this.message(context, armourText);
    }
  }
  // After the player has moved: the vortices, the spheres walked onto, the prison's flames.
  processPostTick(context) {
    if (this.outcome.phase === "resolving" && context.tick >= this.outcome.completionTick) this.outcome = { ...this.outcome, phase: "victory" };
    const player = context.world.getPlayer();
    this.sayAbsorbed(context);
    const damages = [];
    if (player.alive && this.stage === "lightning") {
      const since = this.now - this.stageAt;
      if (since <= vortexHurts[1] && this.vortices.some(({ tile, wave }) => since >= vortexHurts[0] + wave && near(tile, player.position) <= 1)) {
        damages.push({ baseDamage: vortexDamage, attackType: "typeless", source: vortexSource, playerPosition: [...player.position] });
      }
    }
    if (player.alive && this.spheres.length) {
      // WIKI: "Absorbing by walking into it is free."
      this.spheres = this.spheres.filter((sphere) => !(sphere.standsAt <= this.now && near(sphere.tile, player.position) === 0));
    }
    if (player.alive && this.prison && this.now >= this.prison.standsAt && this.now < this.prison.burstsAt) this.keepIn(player, context);
    const dusk = this.dusk(context.world);
    const under = player.alive && dusk?.alive && (this.stage === "second" || this.stage === "fourth") && distanceTo(player.position, dusk.position, dusk.size) === 0;
    this.underTicks = under ? this.underTicks + 1 : 0;
    if (this.underTicks === 2) {
      this.underTicks = 0;
      this.later(1, (ctx) => {
        const target = ctx.world.getPlayer();
        if (!target.alive || (this.stage !== "second" && this.stage !== "fourth")) return;
        this.message(ctx, trampleText);
        this.pending.push({ baseDamage: trampleDamage, attackType: "typeless", source: trampleSource, playerPosition: [...target.position] });
      });
    }
    this.playerWas = [...player.position];
    return damages;
  }
  takeDueTask() {
    const index = this.tasks.findIndex((entry) => entry.tick <= this.now);
    return index < 0 ? null : this.tasks.splice(index, 1)[0];
  }

  // --- Dawn ----------------------------------------------------------------
  dawnTurn(dawn, context) {
    this.now = context.tick;
    const result = { environmentalDamages: [], npcAttacks: [] };
    const player = context.world.getPlayer();
    if (!dawn.alive || !player.alive || (this.stage !== "first" && this.stage !== "third") || context.tick < this.dawnNextAt) return result;
    this.dawnNextAt = context.tick + attackSpeed;
    if (this.stage === "third" && this.spheresNextAt !== null && context.tick >= this.spheresNextAt) {
      this.castSpheres(dawn, context);
      return result;
    }
    if (this.random() < stoneChance) {
      this.stoneBall(dawn, player, context);
      return result;
    }
    const beside = distanceTo(player.position, dawn.position, size) === 1;
    if (beside && this.random() < kickChance) {
      const attack = rollNpcAttack({
        attacker: dawn, target: player, random: this.random,
        plan: { formulaStyle: "melee_crush", damageType: "melee", attackKind: "melee_crush", maxHit: kickMax, impactDelayTicks: 0, sourceDeathPolicy: "cancel-before-impact" },
      });
      this.clipBegan(dawnActorId, "kick");
      emitInfernoNpcAttack(context, { actor: dawn, target: player, clipId: "kick", kind: "grotesque_dawn_kick", impactDelayTicks: 0 });
      if (attack) result.npcAttacks.push({ ...attack, source: "Dawn's kick", prayerReduction: { type: "reduce", value: meleePrayerLeaves } });
      return result;
    }
    // Two projectiles, each its own hit.
    const flight = rangedFlight(dawn, player);
    const dawnLands = rangedLands(flight);
    const projectiles = dawnLands.map((_, i) => ({
      spotAnimId: spotAnims.ranged, sourcePosition: getProjectileSourcePosition(dawn), target: buildActorVisualTarget(player),
      startDelayCycles: 30 + i * 30, endDelayCycles: flight + i * 30, slope: 0, startOffset: 0, startHeight: 200, endHeight: 124, // OBS: heights 200 to 124
    }));
    this.clipBegan(dawnActorId, "ranged");
    emitInfernoNpcAttack(context, { actor: dawn, target: player, clipId: "ranged", kind: "grotesque_dawn_ranged", impactDelayTicks: dawnLands[0], projectiles });
    // OBS (144 pairs with no prayer against them): the first is 9 or nothing (8 and 134, with one 4 and one 6), the
    // second any hit up to 9 whatever the first was (14 hits of 1 to 8 after a first of 0).
    for (const [i, lands] of dawnLands.entries()) {
      const attack = rollNpcAttack({
        attacker: dawn, target: player, random: this.random,
        plan: { formulaStyle: "ranged", damageType: "range", attackKind: "range_arrow", ...(i === 0 ? { minHit: dawnRangedMax } : {}), maxHit: dawnRangedMax, impactDelayTicks: lands, prayerCheckAt: "impact", sourceDeathPolicy: "persist" },
      });
      if (attack) result.npcAttacks.push({ ...attack, source: "Dawn's ranged attack" });
    }
    return result;
  }
  // A stone ball onto a tile near the player (OBS, 46 of 46: within 4 tiles of him, never his own; 5, 18, 9 and 14 at
  // 1, 2, 3 and 4 tiles), the nearer her middle the likelier (a fit: 28 of 57 fell under her, where any of those tiles
  // alike would give 13; each tile further from her middle is 0.6 as likely): it lands on a 3 x 3, and whoever it
  // hits is held.
  stoneTile(dawn, player) {
    const around = [];
    for (let dx = -stoneReach; dx <= stoneReach; dx++) for (let dy = -stoneReach; dy <= stoneReach; dy++) if ((dx || dy) && onFloor([player.position[0] + dx, player.position[1] + dy])) around.push([player.position[0] + dx, player.position[1] + dy]);
    const weights = around.map(([x, y]) => stoneFalloff ** Math.hypot(x - dawn.position[0] - 1.5, y - dawn.position[1] - 1.5));
    let left = this.random() * weights.reduce((sum, weight) => sum + weight, 0);
    return around[weights.findIndex((weight) => (left -= weight) < 0)] ?? around.at(-1);
  }
  stoneBall(dawn, player, context) {
    const tile = this.stoneTile(dawn, player);
    const flight = stoneFlight(dawn, player);
    const lands = Math.floor(flight / 30) + 1;
    const landsAt = this.now + lands;
    this.incoming.push({ kind: "stone", tile, landsAt });
    this.visual(context, {
      animations: [[dawnActorId, "cast"]],
      graphics: [onTile(flight >= stoneLongFlight ? spotAnims.stoneLongShadow : spotAnims.stoneShadow, tile), onTile(spotAnims.stoneLand, tile, flight)],
      projectiles: [tileProjectile(spotAnims.stoneBall, [dawn.position[0] + 1, dawn.position[1] + 1], tile, 30, flight, 200, 0)],
    });
    this.later(lands, (ctx) => {
      const target = ctx.world.getPlayer();
      if (!target.alive || near(target.position, tile) > 1) return;
      this.pending.push({ baseDamage: [0, stoneMax], attackType: "typeless", source: stoneSource, playerPosition: [...target.position] });
      this.hold(ctx, stoneHoldTicks);
      this.message(ctx, stoneTrapText);
      this.visual(ctx, { graphics: [onActor(spotAnims.stoneTrap, target)] });
    });
  }
  dawnLeaves(dawn, dusk, context) {
    this.enter("leaving");
    this.dawnHp = dawn.vitals.hp;
    dawn.npcTypeId = npcTypeIds.dawnAway;
    dawn.untargetable = true;
    this.later(3, (ctx) => this.visual(ctx, { animations: [[dawnActorId, "leave"]] }));
    this.later(dawnLeaveTicks, (ctx) => {
      if (ctx.world.getNpc(dawnActorId)) ctx.despawnNpc(dawnActorId);
      const guardian = this.dusk(ctx.world);
      if (!guardian?.alive) return;
      this.enter("second");
      guardian.npcTypeId = npcTypeIds.duskAlone;
      this.duskNextAt = this.now + duskAloneFirst;
      this.blindingDone = false;
      this.firstRockfall();
    });
  }
  castSpheres(dawn, context) {
    this.spheresNextAt = this.now + spheresAgain;
    const tiles = this.floorTiles(3, this.spheres.map((sphere) => sphere.tile));
    const from = [dawn.position[0] + 1, dawn.position[1] + 1];
    this.visual(context, { animations: [[dawnActorId, "cast"]], projectiles: tiles.map((tile) => tileProjectile(spotAnims.sphere, from, tile, 30, sphereFlight(from, tile), 200, 0)) });
    tiles.forEach((tile, i) => {
      const stands = Math.floor(sphereFlight(from, tile) / 30) + 1;
      const sphere = { tile, locId: i, standsAt: this.now + stands, fliesAt: this.now + stands + sphereLife };
      this.spheres.push(sphere);
      this.later(stands + sphereLife, (ctx) => {
        if (!this.spheres.includes(sphere)) return;
        this.spheres = this.spheres.filter((entry) => entry !== sphere);
        const target = this.dawn(ctx.world);
        if (!target?.alive || this.stage !== "third") return;
        this.visual(ctx, { projectiles: [{ ...tileProjectile(spotAnims.sphereHeal, tile, target.position, 0, sphereHealTicks * 30, 0, 200), target: buildActorVisualTarget(target) }] });
        this.later(sphereHealTicks, (c) => {
          const healed = this.dawn(c.world);
          if (!healed?.alive || this.stage !== "third") return;
          healNpc(healed, sphereHeal, c.tickEvents);
          this.visual(c, { graphics: [onActor(spotAnims.sphereAbsorbed, healed, 200)] });
        });
      });
    });
  }

  // --- Dusk ----------------------------------------------------------------
  // He walks to the player, a tile a tick, till he is beside him (OBS). Off his corner he steps east or west to stand
  // beside him (OBS: 94 of 94, all in the first and third phases; in the fourth he stayed on all 9 such ticks).
  moveDusk(dusk, context) {
    if (!dusk.alive || !["first", "second", "third", "fourth"].includes(this.stage)) return [];
    if (this.stage === "second" && context.tick <= this.duskStandsUntil) return [];
    const player = context.world.getPlayer();
    const side = dusk.size;
    const [x, y] = dusk.position;
    const want = (to, at) => (to < at ? -1 : to > at + side - 1 ? 1 : 0);
    const [wantX, wantY] = [want(player.position[0], x), want(player.position[1], y)];
    const dawn = this.dawn(context.world);
    const blocked = ([sx, sy]) =>
      sx < floor.minX || sy < floor.minY || sx + side - 1 > floor.maxX || sy + side - 1 > floor.maxY ||
      (dawn?.alive && sx < dawn.position[0] + size && sx + side > dawn.position[0] && sy < dawn.position[1] + size && sy + side > dawn.position[1]);
    const distance = distanceTo(player.position, dusk.position, side);
    let options = [[x + wantX, y + wantY], [x + wantX, y], [x, y + wantY]];
    if (distance === 0) {
      const alone = this.stage === "second" || this.stage === "fourth";
      const [dx, dy] = alone && this.random() >= asideAlone ? [0, 0] : this.pick([[0, 1], [0, -1], [1, 0], [-1, 0]]);
      options = [[x + dx, y + dy]];
    } else if (distance === 1) options = wantX && wantY && this.stage !== "fourth" ? [[x + wantX, y]] : [];
    for (const option of options) {
      if ((option[0] !== x || option[1] !== y) && !blocked(option)) return [{ npcId: dusk.id, path: [option] }];
    }
    return [];
  }
  duskTurn(dusk, context) {
    this.now = context.tick;
    const result = { environmentalDamages: [], npcAttacks: [] };
    const player = context.world.getPlayer();
    if (!dusk.alive || !player.alive || context.tick < this.duskNextAt) return result;
    const beside = distanceTo(player.position, dusk.position, dusk.size) <= 1;
    if (this.stage === "second" && !this.blindingDone && context.tick >= this.stageAt + rockfallAt) {
      this.blinding(context);
      this.duskNextAt = context.tick + afterRockfall;
      return result;
    }
    if (this.stage === "fourth") return this.finalAttack(dusk, player, beside, context, result);
    if (!["first", "second", "third"].includes(this.stage) || !beside) return result; // he swings when he reaches the player
    this.duskNextAt = context.tick + attackSpeed;
    const clipId = this.stage !== "second" ? "swing" : this.random() < otherSlashChance ? "otherSlash" : "slash";
    const attack = rollNpcAttack({
      attacker: dusk, target: player, random: this.random,
      plan: { formulaStyle: "melee_slash", damageType: "melee", attackKind: "melee_slash", maxHit: duskSwingMax, impactDelayTicks: 1, prayerCheckAt: "impact", sourceDeathPolicy: "cancel-before-impact" },
    });
    this.clipBegan(duskActorId, clipId);
    emitInfernoNpcAttack(context, { actor: dusk, target: player, clipId, kind: "grotesque_dusk_melee", impactDelayTicks: 1 });
    if (attack) result.npcAttacks.push({ ...attack, source: "Dusk's melee attack", prayerReduction: { type: "reduce", value: meleePrayerLeaves } });
    return result;
  }
  // His blinding attack: whoever is within a tile of him 3 ticks on is blinded, thrown and hit.
  blinding(context) {
    this.blindingDone = true;
    this.blindingAt = this.now + blindTicks;
    this.duskStandsUntil = this.now + blindStandsTicks;
    this.visual(context, { animations: [[duskActorId, "blinding"]] });
    this.later(blindTicks, (ctx) => {
      this.blindingAt = null;
      const dusk = this.dusk(ctx.world);
      const player = ctx.world.getPlayer();
      if (this.stage !== "second" || !dusk?.alive || !player.alive || distanceTo(player.position, dusk.position, dusk.size) > 1) return;
      ctx.tickEvents.emit({ type: "player_special_animation", sequenceId: blindedSeq });
      this.hold(ctx, blindHeldTicks);
      this.later(blindThrowTicks, (c) => {
        const guardian = this.dusk(c.world);
        const thrown = c.world.getPlayer();
        if (!thrown.alive) return;
        if (guardian) {
          const [x, y] = thrown.position;
          const [gx, gy] = guardian.position;
          const within = (v, from) => v >= from && v < from + guardian.size;
          const step = x < gx && within(y, gy) ? [-1, 0] : [0, y > gy + guardian.size - 1 ? 1 : -1];
          let tile = [x, y];
          for (let n = 0; n < blindThrowTiles && onFloor([tile[0] + step[0], tile[1] + step[1]]); n++) tile = [tile[0] + step[0], tile[1] + step[1]];
          c.teleportPlayer(tile);
          this.playerWas = [...tile];
        }
        c.tickEvents.emit({ type: "player_special_animation", sequenceId: thrownSeq });
      });
      this.later(blindRiseTicks, (c) => c.world.getPlayer().alive && c.tickEvents.emit({ type: "player_special_animation", sequenceId: risingSeq }));
      this.later(blindHitTicks, (c) => {
        const hurt = c.world.getPlayer();
        if (hurt.alive) this.pending.push({ baseDamage: blindDamage, attackType: "typeless", source: blindingSource, playerPosition: [...hurt.position] });
      });
    });
  }
  // The second phase's first rocks, on their own clock.
  firstRockfall() {
    const stageAt = this.stageAt;
    this.later(rockfallAt, (ctx) => {
      if (this.stage === "second" && this.stageAt === stageAt) this.rockfall(ctx);
    });
  }
  // The rocks, each on a tile of the roof, landing 6 to 9 ticks on.
  rockfall(context) {
    const at = context.world.getPlayer().position;
    const around = [];
    for (let dx = -rockNearReach; dx <= rockNearReach; dx++) for (let dy = -rockNearReach; dy <= rockNearReach; dy++) if (onFloor([at[0] + dx, at[1] + dy])) around.push([at[0] + dx, at[1] + dy]);
    const tiles = new Map();
    for (let n = 0; n < rocksNear; n++) {
      const tile = this.pick(around);
      tiles.set(key(tile), tile);
    }
    for (let n = 0; n < rocksAnywhere; n++) {
      const [tile] = this.floorTiles(1);
      tiles.set(key(tile), tile);
    }
    const graphics = [];
    const projectiles = [];
    for (const tile of tiles.values()) {
      const speed = this.randomInt(0, rockLandTicks.length - 1);
      const lands = rockLandTicks[speed];
      this.incoming.push({ kind: "rock", tile, landsAt: this.now + lands });
      graphics.push(onTile(spotAnims.rockShadows[speed], tile));
      // OBS: each falls from the tile south-west of its own, starting about 3 ticks on.
      projectiles.push(tileProjectile(spotAnims.rock, [tile[0] - 1, tile[1] - 1], tile, 100, lands * 30 + 6, 255, 0));
      this.later(lands, (ctx) => {
        const player = ctx.world.getPlayer();
        const distance = near(player.position, tile);
        if (!player.alive || distance > 1) return;
        this.pending.push({ baseDamage: rockEdge, attackType: "typeless", source: rockSource, playerPosition: [...player.position] });
        if (distance > 0) return;
        this.hold(ctx, rockStunTicks);
        this.message(ctx, rockStunText);
        this.visual(ctx, { graphics: [onActor(spotAnims.knockedOut, player, 124)] });
      });
    }
    this.visual(context, { graphics, projectiles });
    const stageAt = this.stageAt;
    const again = (ctx) => {
      if (this.stage !== "second" || this.stageAt !== stageAt) return;
      if (this.random() < rockfallAgainChance) this.rockfall(ctx);
      else this.later(1, again);
    };
    this.later(rockfallAgain, again);
  }
  lightning(dusk, context) {
    this.enter("lightning");
    this.incoming = [];
    dusk.npcTypeId = npcTypeIds.duskLightning;
    dusk.untargetable = true;
    dusk.size = largeSize;
    dusk.position = [...duskLightningTile];
    dusk.previousPosition = [...duskLightningTile];
    context.spawnNpc(this.actor(dawnActorId, npcTypeIds.dawnAway, dawnReturn, dawnDefinition, { untargetable: true, vitals: { hp: this.dawnHp ?? phaseHp, maxHp: getMonsterHitpoints(npcTypeIds.dawn) } }));
    this.visual(context, { animations: [[dawnActorId, "return"], [duskActorId, "struck"]] });
    // OBS: 9 ticks after his lightning's animation (60 of 60), while he still has this form.
    this.later(vortexTicks + 9, (ctx) => this.stage === "lightning" && this.dusk(ctx.world)?.alive && this.visual(ctx, { animations: [[duskActorId, "settle"]] }));
    this.later(vortexTicks, (ctx) => {
      const mine = this.playerWas ?? ctx.world.getPlayer().position;
      const kinds = [...vortexKinds];
      this.vortices = [];
      for (let x = floor.minX; x <= floor.maxX; x++) {
        const [kind] = kinds.splice(this.randomInt(0, kinds.length - 1), 1);
        this.vortices.push({ tile: [x, x === mine[0] ? mine[1] : this.randomInt(floor.minY, floor.maxY)], ...kind });
      }
      this.visual(ctx, {
        animations: [[dawnActorId, "lightning"], [duskActorId, "lightning"]],
        graphics: this.vortices.map(({ tile, id, wave }) => onTile(id, tile, wave * 30)),
      });
    });
    this.later(lightningTicks, (ctx) => {
      this.vortices = [];
      const guardian = this.dusk(ctx.world);
      const dawn = this.dawn(ctx.world);
      if (!guardian?.alive || !dawn?.alive) return;
      this.enter("third");
      dawn.npcTypeId = npcTypeIds.dawnBack;
      dawn.untargetable = false;
      guardian.npcTypeId = npcTypeIds.duskGuard;
      guardian.untargetable = false;
      guardian.size = size;
      guardian.position = [...duskGuardTile];
      guardian.previousPosition = [...duskGuardTile];
      this.dawnNextAt = this.now + spheresAt;
      this.spheresNextAt = this.now + spheresAt;
      this.duskNextAt = this.now + duskGuardFirst;
    });
  }
  // Dawn is dead: he takes her essence, grows, and puts the player in the prison.
  absorbEssence(context) {
    this.enter("absorbing");
    this.spheres = [];
    this.incoming = [];
    const dusk = this.dusk(context.world);
    if (dusk) dusk.untargetable = true;
    this.later(absorb.turn, (ctx) => {
      const guardian = this.dusk(ctx.world);
      if (guardian) guardian.npcTypeId = npcTypeIds.duskTurning;
    });
    this.later(absorb.essence, (ctx) => {
      const guardian = this.dusk(ctx.world);
      if (!guardian) return;
      const [x, y] = guardian.position;
      const corners = [[x, y], [x + 3, y], [x, y + 3], [x + 3, y + 3]];
      // OBS: Dawn takes her dead form and crumbles as he takes her essence (51 of 51).
      const fallen = this.dawn(ctx.world);
      if (fallen) {
        fallen.npcTypeId = npcTypeIds.dawnDead;
        this.visual(ctx, { animations: [[dawnActorId, "crumble"]] });
      }
      this.visual(ctx, { animations: [[duskActorId, "absorb"]], graphics: [...corners.map((tile) => onTile(spotAnims.essenceA, tile)), ...corners.map(([cx, cy]) => onTile(spotAnims.essenceB, [cx + 1, cy + 1]))] });
    });
    this.later(absorb.grow, (ctx) => {
      if (ctx.world.getNpc(dawnActorId)) ctx.despawnNpc(dawnActorId);
      const guardian = this.dusk(ctx.world);
      if (!guardian) return;
      guardian.npcTypeId = npcTypeIds.duskAbsorbing;
      guardian.size = largeSize;
      // OBS: he grows from 4 x 4 to 6 x 6 about his middle, a tile west and south (49 of 51; 2 west at the east
      // wall in the other 2). Inferred: kept on the roof at every wall alike.
      const onRoof = (value, min, max) => Math.max(min, Math.min(value - 1, max - largeSize + 1));
      guardian.position = [onRoof(guardian.position[0], floor.minX, floor.maxX), onRoof(guardian.position[1], floor.minY, floor.maxY)];
      guardian.previousPosition = [...guardian.position];
      guardian.formulaStats = duskStats(true);
      this.visual(ctx, { animations: [[duskActorId, "grow"]] });
    });
    this.later(absorb.pull, (ctx) => this.imprison(ctx, absorb.flames - absorb.pull));
    this.later(absorb.fight, (ctx) => {
      const guardian = this.dusk(ctx.world);
      if (!guardian?.alive) return;
      this.enter("fourth");
      guardian.npcTypeId = npcTypeIds.duskFinal;
      guardian.untargetable = false;
      this.duskNextAt = this.now + finalFirst;
      this.finalStyle = null;
      this.finalAttacks = 0;
    });
  }
  // The player is pulled to the middle of a ring of flames, 5 x 5 with one tile open (OBS: 15 flames, the open one
  // never a corner, 51 of 51); `wait` ticks later the flames stand, and 4 ticks after that the inside bursts.
  imprison(context, wait) {
    const dusk = this.dusk(context.world);
    const centres = [];
    // OBS: every flame within x 25..38 and y 23..37. Inferred: clear of Dusk.
    for (let x = 27; x <= 36; x++) for (let y = 25; y <= 35; y++) if (!dusk || distanceTo([x, y], dusk.position, dusk.size) >= 3) centres.push([x, y]);
    const centre = this.pick(centres);
    const ring = ringOf(centre);
    const sides = ring.filter(([x, y]) => !(Math.abs(x - centre[0]) === 2 && Math.abs(y - centre[1]) === 2));
    const gap = this.pick(sides);
    const flames = ring.filter((tile) => key(tile) !== key(gap));
    this.prison = { centre, flames, gap, standsAt: this.now + wait, burstsAt: this.now + wait + 4 };
    this.prisons++;
    context.teleportPlayer([...centre]);
    this.playerWas = [...centre];
    // Inferred: he cannot walk till the flames stand (OBS: the recorded player was on the middle tile as they did, 51 of 51).
    this.heldUntil = Math.max(this.heldUntil, this.now + wait);
    // OBS: the player says "Arghhh!" as he is pulled.
    context.tickEvents.emit({ type: "player_overhead_text", text: "Arghhh!" });
    context.tickEvents.emit({ type: "player_special_animation", sequenceId: pulledSeq });
    this.later(wait, (ctx) => this.visual(ctx, { graphics: flames.map((tile) => onTile(spotAnims.flame, tile)) }));
    this.later(wait + 4, (ctx) => {
      const player = ctx.world.getPlayer();
      const inside = [];
      for (let x = centre[0] - 1; x <= centre[0] + 1; x++) for (let y = centre[1] - 1; y <= centre[1] + 1; y++) inside.push([x, y]);
      this.visual(ctx, { graphics: inside.map((tile) => onTile(spotAnims.flame, tile)) });
      if (player.alive && near(player.position, centre) <= 1) this.pending.push({ baseDamage: [prisonMin, prisonMax], attackType: "typeless", source: prisonSource, playerPosition: [...player.position] });
      this.prison = null;
    });
  }
  // The flames are a wall: a step onto one, or past them anywhere but through the open tile, is undone.
  keepIn(player, context) {
    const { centre, flames, gap } = this.prison;
    const was = this.playerWas ?? centre;
    const at = player.position;
    const inRing = (tile) => near(tile, centre) <= 2;
    if (!inRing(was) || near(was, centre) === 2) return; // already out, or in the open tile
    const onFlame = flames.some((tile) => key(tile) === key(at));
    const leftElsewhere = !inRing(at) && !(near(was, gap) <= 1 && near(at, gap) <= 1);
    if (onFlame || leftElsewhere) context.teleportPlayer([...was]);
  }
  finalAttack(dusk, player, beside, context, result) {
    this.duskNextAt = context.tick + attackSpeed;
    if (this.finalAttacks > 0 && this.finalAttacks % prisonEvery === 0 && !this.prison) {
      this.finalAttacks++;
      // No animation of his: OBS has his growing (7796) only on the form he grows in (7887, once a kill, 58 of 58),
      // never on this one, and no recording reaches a later prison to show what he does for it.
      this.later(4, (ctx) => this.imprison(ctx, 2));
      this.duskNextAt = context.tick + 10 + finalFirst;
      return result;
    }
    const prayed = player.activePrayer === "ProtectMelee" ? "melee" : player.activePrayer === "ProtectRange" ? "range" : null;
    const other = (style) => (style === "melee" ? "range" : "melee");
    if (this.finalStyle === null) this.finalStyle = prayed === null ? this.pick(["melee", "range"]) : this.random() < finalBypass ? other(prayed) : prayed;
    else if (this.random() < (prayed === this.finalStyle ? finalSwitchPrayed : finalSwitch)) this.finalStyle = other(this.finalStyle);
    this.finalAttacks++;
    // Inferred: out of his reach, the orbs.
    const style = this.finalStyle === "melee" && !beside ? "range" : this.finalStyle;
    if (style === "melee") {
      const attack = rollNpcAttack({
        attacker: dusk, target: player, random: this.random,
        plan: { formulaStyle: "melee_slash", damageType: "melee", attackKind: "melee_slash", maxHit: finalMeleeMax, impactDelayTicks: 1, prayerCheckAt: "impact", sourceDeathPolicy: "cancel-before-impact" },
      });
      this.clipBegan(duskActorId, "finalMelee");
      emitInfernoNpcAttack(context, { actor: dusk, target: player, clipId: "finalMelee", kind: "grotesque_dusk_melee", impactDelayTicks: 1 });
      if (attack) result.npcAttacks.push({ ...attack, source: "Dusk's melee attack", prayerReduction: { type: "reduce", value: meleePrayerLeaves } });
      return result;
    }
    // Two orbs. OBS (156 pairs with Protect from Melee): the first is 15 or nothing (27 and 129), the second any hit up
    // to 15 whatever the first was (18 hits of 1 to 15 after a first of 0; the wiki has it "0 to the first roll").
    // WIKI: the first is "always 60% of max hit"; Protect from Missiles cuts them "by 55%", to "14 (7 x 2)": the
    // half here gives that 7.
    const flight = rangedFlight(dusk, player);
    const orbLands = rangedLands(flight);
    const projectiles = orbLands.map((_, i) => ({
      spotAnimId: spotAnims.ranged, sourcePosition: getProjectileSourcePosition(dusk), target: buildActorVisualTarget(player),
      startDelayCycles: 30 + i * 30, endDelayCycles: flight + i * 30, slope: 0, startOffset: 0, startHeight: 200, endHeight: 124,
    }));
    this.clipBegan(duskActorId, "finalRanged");
    emitInfernoNpcAttack(context, { actor: dusk, target: player, clipId: "finalRanged", kind: "grotesque_dusk_ranged", impactDelayTicks: orbLands[0], projectiles });
    for (const [i, lands] of orbLands.entries()) {
      const attack = rollNpcAttack({
        attacker: dusk, target: player, random: this.random,
        plan: { formulaStyle: "ranged", damageType: "range", attackKind: "range_arrow", ...(i === 0 ? { minHit: finalOrb } : {}), maxHit: finalOrb, impactDelayTicks: lands, prayerCheckAt: "impact", sourceDeathPolicy: "persist" },
      });
      if (attack) result.npcAttacks.push({ ...attack, source: "Dusk's ranged attack", prayerReduction: { type: "reduce", value: 0.5 } });
    }
    return result;
  }

  // --- the player's hits ---------------------------------------------------
  getEngineRules() {
    return {
      playerMovementLocked: () => this.now < this.heldUntil,
      playerDamageOnNpc: (damage, { target, attack }) => this.playerDamage(damage, target, attack),
      // Inferred: what Dusk absorbs gives no experience.
      predictPlayerDamageOnNpc: (damage, { target, attack }) => this.playerDamage(damage, target, { style: attack.finalStyle }),
      validateAttack: (attackKind, targetId, rules) => {
        // OBS: "It's flying too high to hit using melee." WIKI: a halberd reaches her.
        if (targetId === dawnActorId && attackKind.startsWith("melee")) return getWeaponCategory(rules?.player?.equipment?.weapon) === "polearm" ? null : false;
        return null;
      },
      // WIKI: the prison's damage "heals Dusk".
      onPlayerDamageTaken: (hit) => {
        const dusk = this.world && this.dusk(this.world);
        if (hit.source === prisonSource && dusk?.alive && hit.effectiveDamage > 0) dusk.vitals = { ...dusk.vitals, hp: Math.min(dusk.vitals.maxHp, dusk.vitals.hp + hit.effectiveDamage) };
        return undefined;
      },
    };
  }
  playerDamage(damage, target, attack) {
    if (target.id !== duskActorId) return damage;
    // OBS: "Dusk is defending himself with his wing! He absorbs the attack." in the first and third phases.
    if (this.stage !== "second" && this.stage !== "fourth") return 0;
    // OBS: "Dusk's stone armour absorbs all magic and ranged based attacks."
    if (attack.style === "magic" || attack.style === "range") return 0;
    return damage;
  }
  onNpcDefeated(defeat, context, completionOwnership) {
    // The scene draws a dead guardian as it stood until this tick, so that its death, its dead form and the crumbling
    // show in turn (OBS: gone 4 ticks after the dead form appears, 9 after the death).
    const fallen = context.world.getNpc(defeat.npcId);
    if (fallen && (defeat.npcId === dawnActorId || defeat.npcId === duskActorId)) fallen.deathAnimationTick = defeat.tick + deathTicks;
    const hammer = () => this.later(hammerTicks, (ctx) => ctx.tickEvents.emit({ type: "player_special_animation", sequenceId: hammerSeq }));
    if (defeat.npcId === dawnActorId) {
      hammer();
      // OBS: "Dawn cracks apart." 2 ticks after her death.
      this.later(2, (ctx) => this.message(ctx, "Dawn cracks apart."));
      this.later(absorb.turn, (ctx) => this.visual(ctx, { animations: [[dawnActorId, "death"]] }));
      this.absorbEssence(context);
      return;
    }
    if (defeat.npcId !== duskActorId) return;
    this.tasks = [];
    this.pending = [];
    this.stage = "dead";
    this.incoming = [];
    this.prison = null;
    hammer();
    this.later(1, (ctx) => this.message(ctx, "Dusk cracks apart."));
    this.later(2, (ctx) => this.visual(ctx, { animations: [[duskActorId, "death"]] }));
    // OBS: his dead form 5 ticks after his death, crumbling (51 of 51).
    this.later(5, (ctx) => {
      const fallen = this.dusk(ctx.world);
      if (!fallen) return;
      fallen.npcTypeId = npcTypeIds.duskDead;
      this.visual(ctx, { animations: [[duskActorId, "crumble"]] });
    });
    // OBS: gone 4 ticks after his dead form appears (51 of 51).
    this.later(deathTicks, (ctx) => ctx.despawnNpc(duskActorId));
    if (completionOwnership !== "encounter-owned") return;
    this.outcome = { phase: "resolving", decisiveTick: defeat.tick, completionTick: defeat.tick + deathTicks, primaryActorId: duskActorId, completionActorIds: [duskActorId] };
  }
  getOutcome() {
    return this.outcome;
  }
  // The scene draws the spheres and the flames from this (presentation.js); a script reads what is coming.
  getSnapshot() {
    const standing = this.prison && this.now >= this.prison.standsAt;
    return {
      kind: this.kind,
      state: {
        stage: this.stage,
        startPhase: this.startPhase ?? "first",
        stageAt: this.stageAt,
        dawnNextAt: this.dawnNextAt,
        duskNextAt: this.duskNextAt,
        incoming: this.incoming,
        vortices: this.vortices.map(({ tile }) => tile),
        spheres: this.spheres.filter((sphere) => sphere.standsAt <= this.now).map((sphere) => ({ tile: sphere.tile, size: Math.min(2, Math.floor(((this.now - sphere.standsAt) * 3) / sphereLife)), fliesAt: sphere.fliesAt })),
        prison: this.prison ? { centre: this.prison.centre, gap: this.prison.gap, flames: standing ? this.prison.flames : [], standsAt: this.prison.standsAt, burstsAt: this.prison.burstsAt } : null,
        prisons: this.prisons,
        heldUntil: this.heldUntil,
        blindingAt: this.blindingAt,
        finalStyle: this.finalStyle,
      },
      visuals: {},
    };
  }
  getNpcDamageSourceLabel(npcId) {
    return npcId === dawnActorId ? "Dawn" : "Dusk";
  }
  getNpcDefinitions() {
    return this.definitions;
  }
  processNpcTick(npc, context) {
    return this.definitions.tick(npc, { ...context, random: this.random });
  }
}

export const grotesqueGuardiansDefinition = {
  kind: grotesqueGuardiansKind,
  factory: () => new GrotesqueGuardiansEncounter(),
  descriptor: {
    kind: grotesqueGuardiansKind,
    displayName: "Grotesque Guardians",
    description: "The Slayer Tower's roof. Dawn's ranged attacks and stone balls, Dusk alone under falling rocks, lightning, energy spheres, and the prison of flames.",
    // The texts of the page for search engines (client/seo/routes.js).
    seo: {
      title: "OSRS Grotesque Guardians Simulator",
      description: "Practice the Grotesque Guardians in your browser: Dawn and Dusk's four phases, the rockfall, the lightning, the energy spheres and the prison of flames.",
      h1: "Grotesque Guardians Simulator",
      intro: "The Grotesque Guardians, Dusk and Dawn, are a Slayer boss in OSRS, fought on the Slayer Tower's roof. This sim covers their four phases: Dawn's ranged attacks and stone balls, Dusk alone under the rockfall, the lightning, the energy spheres, and the prison of flames.",
      keywords: ["OSRS Grotesque Guardians", "Grotesque Guardians simulator", "Dusk and Dawn", "Slayer Tower roof boss"],
    },
    mapSquare: grotesqueGuardiansMapSquare,
    playerStart,
    loadsMapLocs: true,
    collision: { mode: "auto", seed: playerStart },
    victory: { title: "VICTORY", narrative: "THE GROTESQUE GUARDIANS DEFEATED", accent: "blood" },
    isWorkInProgress: true,
    loadouts: grotesqueGuardiansLoadouts,
    // Its own judges of its combat achievements (client/combatAchievements/tracker.js).
    combatAchievements: grotesqueGuardiansCombatAchievements,
  },
  controls: {
    defaultMechanicsConfig: { [startPhaseKey]: "first" },
    mechanicsToggles: [
      { key: startPhaseKey, label: "Start phase", setup: true, choices: startPhases, info: "The phase the fight starts on: 3 begins with the lightning, 4 with the prison. Applies from your next attempt." },
    ],
    debugActions: [],
  },
};
// How the registry finds it (encounters/registry.js), and where it stands in the encounter picker: after the Maggot King.
export { grotesqueGuardiansDefinition as definition };
export const order = 26;
