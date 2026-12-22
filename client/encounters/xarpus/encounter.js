// Xarpus (https://oldschool.runescape.wiki/w/Xarpus), the fifth room of the Theatre of Blood, for one player, in
// Normal, Hard or Entry Mode.
//
// Phase 1: he feeds. Exhumes rise from the floor one at a time; each sends him a heal orb every tick while no one
// stands on it. He cannot be attacked. Hard Mode opens by spitting pools over the floor's outer two rings.
// Phase 2: he flies up and spits acid at the player's tile every 4 ticks. A spit splashes the 3 x 3 round where it
// lands, leaves a pool there for the rest of the fight and sends one or two splatters elsewhere that do the same.
// A tick ended on a pool is hit two ticks later; the first hit poisons.
// Phase 3: at a third of his phase-2 hitpoints he screeches, stops spitting and stares into one quadrant of the
// room, a new one every 8 ticks. An attack on him from the quadrant he stares at is answered at once by a heavy
// typeless spit.
//
// Every number is in ids.js with its source: roe69's osrs-boss-simulator's measured specification of 44 recorded
// kills (REC, MIT licence), the wiki (WIKI), the monster table (TABLE) and the cache (CACHE).
import { getMonsterFormulaStats } from "../../engine/monsterStats.js";
import { createSeededRandom } from "../../engine/random.js";
import { createCollisionMap } from "../../engine/collision.js";
import { buildActorVisualTarget, healNpc } from "../shared/npcHelpers.js";
import { emitInfernoVisual } from "../inferno/events.js";
import {
  mapSquare, floorLevel, modes, npcTypeIds, seqIds, spotAnims, locIds, sounds, messages, retaliateColor, floor, entranceRow, playerStart,
  meleeTile, sizes, feedingTile, combatTile, centre, chebyshev, sameTile, key, onFloor, underBoss, offBoss, floorTiles, hardPrePools,
  poolRotation, startHp, healPerOrb, exhumes, exhumeEvery, exhumeTiming, hudMax, orb, orbHealTicks, prePoolTicks, p2StartOrbs, p2StartHp,
  firstSpitTicks, spitEvery, spit, spitTicks, splatter, splatterTicks, twoSplattersChance, damage, poolHitTicks, poisonSeverity, p3Share,
  firstStareTicks, stareEvery, quadrants, stareFacing, inQuadrant, quadrantOf, retaliateCycles, retaliateHitTicks, deathTicks,
} from "./ids.js";
import { xarpusLoadouts } from "./loadouts.js";
import { xarpusCombatAchievements } from "./combatAchievements.js";

export const xarpusKind = "xarpus";
export const xarpusMapSquare = mapSquare;
export const actorIds = { feeding: "xarpus-feeding", combat: "xarpus" };
export const modeKey = "xarpusMode";
export const startPhaseKey = "xarpusStartPhase";
export const startPhases = ["p1", "p2", "p3"];
const defaultMechanics = { [modeKey]: "normal", [startPhaseKey]: "p2" };

// The hits he deals, by the names the damage log and the combat achievements know them by.
export const sources = {
  splash: "Xarpus' acid splash",
  pool: "Xarpus' acid pool",
  guano: "Xarpus' guano",
  retaliate: "Xarpus' retaliation",
};

const tileTarget = (position) => ({ kind: "tile", position: [...position] });
const centreSource = [centre[0] + 0.5, centre[1] + 0.5];
// The angle, in 2048ths of a turn, from his centre toward a tile (as faceActorToward of shared/npcHelpers.js).
function facingToward(tile) {
  const dx = tile[0] - centre[0];
  const dy = tile[1] - centre[1];
  return dx === 0 && dy === 0 ? 0 : (Math.round(Math.atan2(-dx, -dy) * (2048 / (Math.PI * 2))) + 2048) % 2048;
}

export class XarpusEncounter {
  kind = xarpusKind;
  runStartMechanicsKeys = [modeKey, startPhaseKey];
  constructor() {
    this.mode = "normal";
    this.startPhase = defaultMechanics[startPhaseKey];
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
    // "waiting" (before the player steps onto the entrance row), "p1", "p2", "p3", "dead".
    this.phase = this.startPhase === "p1" ? "waiting" : "p2";
    this.startTick = null;
    this.p2Tick = this.phase === "p2" ? 0 : null;
    this.p2Hp = p2StartHp(this.mode);
    this.screechTick = null;
    this.exhumes = []; // { tile, spawnTick, endTick, fires, heals }
    this.exhumesLeft = this.phase === "p2" ? 0 : exhumes[this.mode];
    this.healed = this.phase === "p2" ? p2StartOrbs * healPerOrb[this.mode] : 0;
    this.overhealed = false; // an exhume healed him more than twice (combatAchievements.js)
    this.pools = new Map(); // "x,y" -> tile
    this.nextPick = this.phase === "p2" ? firstSpitTicks - 1 : null;
    this.nextSpit = this.phase === "p2" ? firstSpitTicks : null;
    this.stare = null;
    this.nextStare = null;
    this.tickStart = [...playerStart];
    this.retaliations = 0;
    if (this.mode === "hard" && this.phase === "p2") for (const tile of hardPrePools()) this.pools.set(key(tile), tile);
    this.forceP3 = this.startPhase === "p3";
  }
  getSeeds() {
    return { encounterSeed: this.seed };
  }
  getDefaultMechanicsConfig() {
    return { ...defaultMechanics };
  }
  // REC 3.0: phase 2 starts with the player beside his west side, where a scythe player stands.
  getDefaultPlayerStart(mechanics) {
    const phase = startPhases.includes(mechanics?.[startPhaseKey]) ? mechanics[startPhaseKey] : this.startPhase;
    return phase === "p1" ? [...playerStart] : [...meleeTile];
  }
  getIntroConfig() {
    return null;
  }
  // The 15 x 15 floor (ids.js). The room is on the map's plane 1, which the descriptor's floorLevel draws at the
  // ground; its floor is given here rather than read from the map's collision (inferred: the corridor and its
  // barrier south of it are left out, as the simulator starts the player in the room).
  getArenaConfig() {
    const walkableTiles = new Set(floorTiles().map(key));
    return { bounds: { ...floor, width: floor.maxX - floor.minX + 1, height: floor.maxY - floor.minY + 1 }, collisionMap: createCollisionMap(64, 64), walkableTiles };
  }
  configureRunStart(mechanics, context) {
    const mode = modes.includes(mechanics?.[modeKey]) ? mechanics[modeKey] : "normal";
    const phase = startPhases.includes(mechanics?.[startPhaseKey]) ? mechanics[startPhaseKey] : defaultMechanics[startPhaseKey];
    if (mode === this.mode && phase === this.startPhase && this.now === 0 && !context?.world) return;
    this.mode = mode;
    this.startPhase = phase;
    this.startRun();
    // The NPCs of the phase and mode the run starts in, in place of those the engine made before it knew.
    if (!context?.world || !context.spawnNpc) return;
    for (const npc of context.world.getNpcs()) context.despawnNpc(npc.id);
    for (const npc of this.createNpcs()) context.spawnNpc(npc);
  }

  // --- the actors ---------------------------------------------------------------------------------------------
  // TABLE: his combat form's stats (8340, 10772, 10768), for every form; the feeding form cannot be attacked.
  actor(form, hp, maxHp) {
    const combatTypeId = npcTypeIds[this.mode].combat;
    const feeding = form === "feeding";
    const size = feeding ? sizes.feeding : sizes.combat;
    const position = feeding ? feedingTile : combatTile;
    const facing = 0;
    return {
      id: actorIds[form], kind: "npc", role: "boss", npcTypeId: npcTypeIds[this.mode][form], archetypeId: "xarpus", size, alive: true,
      position: [...position], previousPosition: [...position], facing, lockedFacing: facing, history: new Map(),
      vitals: { hp, maxHp }, formulaStats: structuredClone(getMonsterFormulaStats(combatTypeId)),
      ...(feeding ? { untargetable: true } : {}),
      combat: {
        attackSpeed: spitEvery, attackRange: 30, attackStyle: "typeless", nextActionTick: Infinity, targetId: null, lastAttackTick: null,
        animations: { idle: null, walk: null, run: null, attack: null, death: null },
      },
    };
  }
  createNpcs() {
    // REC 2.1: the HUD reads his hitpoints of the start plus every heal that could come; the head bar of phase 2
    // restarts at full, its maximum his hitpoints as he flies up.
    if (this.phase === "waiting") return [this.actor("feeding", startHp[this.mode], hudMax(this.mode))];
    const hp = this.forceP3 ? Math.floor(this.p2Hp * p3Share) : this.p2Hp;
    return [this.actor("combat", hp, this.p2Hp)];
  }
  boss(context = this.context) {
    const npc = context?.world.getNpc(this.phase === "p1" || this.phase === "waiting" ? actorIds.feeding : actorIds.combat);
    return npc?.alive ? npc : null;
  }
  moveNpc() {
    return []; // he never moves
  }

  // --- helpers --------------------------------------------------------------------------------------------------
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
  show(context, { animations = [], projectiles = [], graphics = [], xarpusSounds = [] }) {
    if (animations.length || projectiles.length || graphics.length || xarpusSounds.length) emitInfernoVisual(this.events(context), { animations, projectiles, graphics, xarpusSounds });
  }
  sound(name, position, delayCycles = 0) {
    const [id, range] = sounds[name];
    return { id, range, position: [position[0], position[1]], delayCycles };
  }
  events(context) {
    // A debug action's context has no tickEvents: what it shows goes back to the engine as its gameEvents.
    return context.tickEvents ?? { emit: (event) => this.commandEvents.push(event) };
  }
  message(context, text, color) {
    this.events(context).emit({ type: "game_message", kind: "game", segments: [color ? { text, color } : { text }] });
  }
  say(context, actorId, overheadText) {
    this.events(context).emit({ type: "overhead_text", anchor: { kind: "actor", actorId }, overheadText, overheadCycle: 5 });
  }
  face(npc, tile) {
    npc.facing = facingToward(tile);
    npc.lockedFacing = npc.facing;
  }
  // Damage to the player, judged as it is returned. Every hit of his is typeless (REC 7: no protection prayer
  // matters).
  hurt(source, baseDamage, extra = {}) {
    const player = this.context.world.getPlayer();
    if (!player?.alive) return;
    this.pending.push({ source, attackType: "typeless", baseDamage: [...baseDamage], playerPosition: [...player.position], ...extra });
  }
  flush() {
    const damages = this.pending;
    this.pending = [];
    return damages;
  }
  // A random floor tile off his 5 x 5 that `avoid` does not refuse.
  freeTile(avoid) {
    const tiles = floorTiles().filter((tile) => offBoss(tile) && !avoid(tile));
    return tiles.length ? tiles[Math.floor(this.random() * tiles.length)] : [...centre];
  }
  addPool(context, tile, withSound) {
    if (this.pools.has(key(tile))) {
      if (withSound) this.show(context, { xarpusSounds: [this.sound("splashOnPool", tile)] });
      return;
    }
    this.pools.set(key(tile), [...tile]);
    if (withSound) this.show(context, { xarpusSounds: [this.sound("pool", tile)] });
  }

  // --- every tick -----------------------------------------------------------------------------------------------
  resolveHazards(context) {
    this.now = context.tick;
    this.context = context;
    // Where the player ended the last tick: what the spits, splashes, pools and the stare read (REC 3.1, 3.2, 4.3).
    this.tickStart = [...context.playerPos];
    this.runTasks(context);
    const player = context.world.getPlayer();
    if (this.phase === "waiting" && player?.alive && onFloor(this.tickStart) && this.tickStart[1] >= entranceRow) this.startPhase1(context);
    if (this.phase === "p1") this.tickPhase1(context);
    if (player?.alive && (this.phase === "p2" || this.phase === "p3")) {
      if (this.phase === "p2" && this.now === this.nextPick) this.pickSlot(context);
      if (this.phase === "p3" && this.now === this.nextStare) this.turnStare(context);
      this.tickFloor(context);
    }
    return this.flush();
  }
  processNpcTick() {
    return { environmentalDamages: this.flush(), npcAttacks: [] };
  }
  processPostTick(context) {
    this.context = context;
    if (this.outcome.phase === "resolving" && context.tick >= this.outcome.completionTick) this.outcome = { ...this.outcome, phase: "victory" };
    return this.flush();
  }

  // --- phase 1 (REC 2) ------------------------------------------------------------------------------------------
  startPhase1(context) {
    this.phase = "p1";
    this.startTick = this.now;
    const timing = exhumeTiming[this.mode];
    if (this.mode === "hard") {
      // REC 2.4: on the start tick he spits onto the outer two rings; they land 3 ticks later and stay.
      const tiles = hardPrePools();
      this.show(context, { projectiles: tiles.map((tile) => this.spitProjectile(centreSource, tile, prePoolTicks * 30)) });
      this.later(prePoolTicks, (ctx) => tiles.forEach((tile) => this.addPool(ctx, tile, false)));
    }
    const first = timing.first + Math.floor(this.random() * (timing.firstLast - timing.first + 1));
    const every = exhumeEvery[this.mode];
    for (let n = 0; n < exhumes[this.mode]; n++) this.later(first + n * every, (ctx) => this.spawnExhume(ctx));
    this.later(first + (exhumes[this.mode] - 1) * every + timing.p2After, (ctx) => this.toPhase2(ctx));
  }
  // REC 2.2: on a random floor tile off him (and off Hard's pools), not on a live exhume; no pattern was found
  // (UNVERIFIED).
  spawnExhume(context) {
    if (this.phase !== "p1") return;
    const tile = this.freeTile((t) => this.pools.has(key(t)) || this.exhumes.some((e) => e.endTick > this.now && sameTile(e.tile, t)));
    const exhume = { tile, spawnTick: this.now, endTick: this.now + exhumeTiming[this.mode].life, fires: 0, heals: 0 };
    this.exhumes.push(exhume);
    this.exhumesLeft--;
    this.show(context, { xarpusSounds: [this.sound("exhume", tile)] });
    this.later(exhumeTiming[this.mode].life, (ctx) => {
      if (this.phase !== "p1") return;
      this.show(ctx, { graphics: [{ spotAnimId: spotAnims.exhumeEnd, target: tileTarget(tile), height: 0, delayCycles: 0 }], xarpusSounds: [this.sound("exhumeEnd", tile)] });
    });
  }
  // REC 2.3 (903/903): a live exhume fires an orb a tick from 3 to 10 ticks after it rose (Hard 3 to 8), except
  // on a tick that began with the player on its tile.
  tickPhase1(context) {
    const timing = exhumeTiming[this.mode];
    const boss = this.boss(context);
    if (!boss) return;
    const projectiles = [];
    const heard = [];
    for (const exhume of this.exhumes) {
      const age = this.now - exhume.spawnTick;
      if (age < timing.fireFrom || age > timing.fireTo || sameTile(this.tickStart, exhume.tile)) continue;
      const distance = chebyshev(exhume.tile, centre);
      exhume.fires++;
      projectiles.push({
        spotAnimId: spotAnims.orb, sourcePosition: [exhume.tile[0] + 0.5, exhume.tile[1] + 0.5], target: buildActorVisualTarget(boss),
        startDelayCycles: 0, endDelayCycles: orb.perTileCycles * distance, slope: orb.slope, startOffset: 0, startHeight: orb.startHeight, endHeight: orb.endHeight,
      });
      heard.push(this.sound("orb", exhume.tile));
      this.later(orbHealTicks(distance), (ctx) => {
        const feeding = this.phase === "p1" ? this.boss(ctx) : null;
        if (!feeding) return;
        healNpc(feeding, healPerOrb[this.mode], ctx.tickEvents);
        this.healed += healPerOrb[this.mode];
        exhume.heals++;
        if (exhume.heals === 3) {
          this.overhealed = true;
          this.message(ctx, messages.overheal);
        }
      });
    }
    this.exhumes = this.exhumes.filter((exhume) => exhume.endTick > this.now);
    this.show(context, { projectiles, xarpusSounds: heard });
  }

  // --- phase 2 (REC 3) ------------------------------------------------------------------------------------------
  toPhase2(context) {
    if (this.phase !== "p1") return;
    const feeding = context.world.getNpc(actorIds.feeding);
    const hp = feeding?.vitals.hp ?? p2StartHp(this.mode);
    if (feeding) context.despawnNpc(feeding.id);
    this.exhumes = [];
    this.phase = "p2";
    this.p2Tick = this.now;
    this.p2Hp = hp;
    context.spawnNpc(this.actor("combat", hp, hp));
    this.show(context, { animations: [{ actorId: actorIds.combat, clipId: "flyUp", delayCycles: 0 }] });
    this.nextPick = this.now + firstSpitTicks - 1;
    this.nextSpit = this.now + firstSpitTicks;
  }
  // REC 3.1, 4.1: on a pick slot he screeches if he is at a third of his phase-2 hitpoints; else he faces the
  // player's tile, and the spit leaves the next tick.
  pickSlot(context) {
    const boss = this.boss(context);
    if (!boss) return;
    this.nextPick += spitEvery;
    if (boss.vitals.hp <= this.p2Hp * p3Share) return this.screech(context, boss);
    const tile = [...this.tickStart];
    this.face(boss, tile);
    this.later(1, (ctx) => this.spit(ctx, tile));
  }
  spitProjectile(from, to, endCycles, { startCycles = spit.startCycles, startHeight = spit.startHeight, endHeight = spit.endHeight, slope = spit.slope, progress = spit.progress } = {}) {
    return { spotAnimId: spotAnims.spit, sourcePosition: [...from], target: tileTarget(to), startDelayCycles: startCycles, endDelayCycles: endCycles, slope, startOffset: progress, startHeight, endHeight };
  }
  spit(context, tile) {
    const boss = this.boss(context);
    if (!boss || this.phase !== "p2") return;
    const ticks = spitTicks(chebyshev(centre, tile));
    boss.combat.lastAttackTick = this.now;
    this.nextSpit = this.now + spitEvery;
    this.show(context, { animations: [{ actorId: boss.id, clipId: "spit", delayCycles: 0 }], projectiles: [this.spitProjectile(centreSource, tile, 30 * ticks)] });
    // REC 4.1: a spit in flight lands and splatters after the screech too.
    this.later(ticks, (ctx) => this.land(ctx, tile, true));
  }
  // REC 3.2, 3.3: a landing splashes the 3 x 3 round it, leaves a pool, and a spit's sends one or two splatters.
  // Solo, a splatter goes to a random floor tile (REC 3.3: to the next player of a team, and to a random tile when
  // that is the spit's own target).
  land(context, tile, isSpit) {
    if (!this.boss(context)) return;
    this.show(context, { graphics: [{ spotAnimId: spotAnims.splash, target: tileTarget(tile), height: 0, delayCycles: 0 }] });
    this.addPool(context, tile, true);
    if (chebyshev(this.tickStart, tile) <= 1) this.hurt(sources.splash, damage[this.mode].splash, { applyPoison: poisonSeverity[this.mode] });
    if (!isSpit) return;
    const count = this.mode === "entry" ? 0 : this.random() < twoSplattersChance ? 2 : 1;
    const projectiles = [];
    for (let n = 0; n < count; n++) {
      const to = this.freeTile((t) => sameTile(t, tile));
      const ticks = splatterTicks(chebyshev(tile, to));
      projectiles.push(this.spitProjectile([tile[0] + 0.5, tile[1] + 0.5], to, 30 * ticks, { ...splatter, startCycles: splatter.startCycles, progress: 0 }));
      this.later(ticks, (ctx) => this.land(ctx, to, false));
    }
    this.show(context, { projectiles });
  }
  // REC 3.4: a tick ended on a pool (or a run's middle tile over one) is hit 2 ticks later. REC 3.5: under him,
  // the guano.
  tickFloor(context) {
    const player = context.world.getPlayer();
    const at = this.tickStart;
    const before = player?.previousPosition ?? at;
    const middle = chebyshev(at, before) === 2 ? [before[0] + Math.sign(at[0] - before[0]), before[1] + Math.sign(at[1] - before[1])] : null;
    if (this.pools.has(key(at)) || (middle && this.pools.has(key(middle)))) {
      this.later(poolHitTicks - 1, () => this.hurt(sources.pool, damage[this.mode].pool, { applyPoison: poisonSeverity[this.mode] }));
    }
    if (underBoss(at)) {
      this.show(context, { projectiles: [0, 10].map((start) => ({ spotAnimId: spotAnims.guano, sourcePosition: centreSource, target: tileTarget(at), startDelayCycles: start, endDelayCycles: start + 20, slope: 0, startOffset: 0, startHeight: 0, endHeight: 0 })) });
      this.later(1, () => this.hurt(sources.guano, damage[this.mode].guano));
    }
  }

  // --- phase 3 (REC 4) ------------------------------------------------------------------------------------------
  screech(context, boss) {
    this.phase = "p3";
    this.screechTick = this.now;
    this.nextSpit = null;
    this.nextStare = this.now + firstStareTicks;
    this.say(context, boss.id, messages.screechSay);
    this.message(context, messages.screech);
    this.show(context, { xarpusSounds: [this.sound("screech", centre)] });
  }
  // REC 4.2: a new quadrant every 8 ticks, never the same twice in a row.
  turnStare(context) {
    this.nextStare += stareEvery;
    const choices = quadrants.filter((quadrant) => quadrant !== this.stare);
    this.stareAt(context, choices[Math.floor(this.random() * choices.length)]);
  }
  stareAt(context, quadrant) {
    this.stare = quadrant;
    const boss = this.boss(context);
    // Both, as face() sets them for a spit: the renderer draws lockedFacing over facing.
    if (boss) boss.facing = boss.lockedFacing = stareFacing[quadrant];
  }
  // REC 4.3 (43/43 normal, 15/15 hard): an attack begun from a tile of the quadrant he stares at is answered on
  // the same tick; the others never are.
  onPlayerAttackStarted(attack, context) {
    const ctx = context ?? this.context;
    if (this.phase !== "p3" || !this.stare || attack.targetId !== actorIds.combat || !ctx) return;
    const boss = this.boss(ctx);
    if (!boss) return;
    if (inQuadrant(this.stare, this.tickStart)) this.retaliate(ctx, boss);
    // REC 4.4: in Hard Mode he turns at once to the quadrant of whoever hit him (the specification: on the
    // player's hits; here on the attack, a tick or more before it lands, inferred).
    else if (this.mode === "hard") this.stareAt(ctx, quadrantOf(this.tickStart));
  }
  retaliate(context, boss) {
    const player = context.world.getPlayer();
    const distance = chebyshev(centre, this.tickStart);
    this.retaliations++;
    this.message(context, messages.retaliate, retaliateColor);
    this.show(context, {
      animations: [{ actorId: boss.id, clipId: "spit", delayCycles: 0 }],
      projectiles: player ? [{ spotAnimId: spotAnims.spit, sourcePosition: centreSource, target: buildActorVisualTarget(player), startDelayCycles: 0, endDelayCycles: retaliateCycles(distance), slope: spit.slope, startOffset: spit.progress, startHeight: spit.startHeight, endHeight: spit.endHeight }] : [],
    });
    this.later(retaliateHitTicks(distance), () => this.hurt(sources.retaliate, damage[this.mode].retaliate));
  }

  // --- the rest -------------------------------------------------------------------------------------------------
  onNpcDefeated(defeat, context, completionOwnership) {
    if (defeat.npcId !== actorIds.combat) return;
    this.context = context;
    this.phase = "dead";
    this.tasks = [];
    this.nextSpit = null;
    this.nextStare = null;
    const pools = [...this.pools.values()];
    // REC 3.6, 5: the pools end over the next ticks, by their rotation, as he dies.
    this.show(context, {
      graphics: pools.map((tile) => ({ spotAnimId: spotAnims.poolEnd[poolRotation(tile)], target: tileTarget(tile), height: 0, delayCycles: 30 * (3 + poolRotation(tile)) })),
      xarpusSounds: [this.sound("death", centre)],
    });
    this.later(deathTicks - 1, (ctx) => {
      this.pools.clear();
      this.message(ctx, messages.complete[this.mode]);
    });
    if (completionOwnership !== "encounter-owned") return;
    this.outcome = { phase: "resolving", decisiveTick: defeat.tick, completionTick: defeat.tick + deathTicks, primaryActorId: actorIds.combat, completionActorIds: [actorIds.combat] };
  }
  getOutcome() {
    return this.outcome;
  }
  // The debug actions: jump to phase 2 or 3 from where the fight is.
  executeCommand(command, context) {
    if (command?.encounter !== xarpusKind) return null;
    this.context = context;
    this.now = context.tick ?? this.now;
    const gameEvents = (this.commandEvents = []);
    if (command.type === "phase2" && (this.phase === "waiting" || this.phase === "p1")) {
      if (this.phase === "waiting") this.phase = "p1";
      this.tasks = [];
      this.toPhase2(context);
    } else if (command.type === "phase3" && (this.phase === "p2" || this.phase === "p1" || this.phase === "waiting")) {
      if (this.phase !== "p2") {
        this.phase = "p1";
        this.tasks = [];
        this.toPhase2(context);
      }
      const boss = this.boss(context);
      if (boss) boss.vitals = { ...boss.vitals, hp: Math.max(1, Math.floor(this.p2Hp * p3Share)) };
    } else return null;
    return { gameEvents };
  }
  getAutoMarkers() {
    const markers = [];
    if (this.p2Tick !== null) markers.push({ id: "xarpus-p2", label: "Phase 2" });
    if (this.screechTick !== null) markers.push({ id: "xarpus-p3", label: "Screech" });
    return markers;
  }
  getSnapshot() {
    return {
      kind: this.kind,
      state: {
        mode: this.mode,
        startPhase: this.startPhase,
        phase: this.phase,
        startTick: this.startTick,
        p2Tick: this.p2Tick,
        p2Hp: this.p2Hp,
        screechTick: this.screechTick,
        hudMax: hudMax(this.mode),
        healed: this.healed,
        overhealed: this.overhealed,
        exhumesLeft: this.exhumesLeft,
        exhumes: this.exhumes.map((exhume) => ({ tile: [...exhume.tile], spawnTick: exhume.spawnTick, endTick: exhume.endTick, fires: exhume.fires, heals: exhume.heals })),
        pools: [...this.pools.values()].map((tile) => [...tile]),
        nextSpit: this.nextSpit,
        stare: this.stare,
        nextStare: this.nextStare,
        retaliations: this.retaliations,
      },
      visuals: {},
    };
  }
  getNpcDamageSourceLabel() {
    return "Xarpus";
  }
}

const modeChoices = [
  { value: "normal", label: "Normal Mode" },
  { value: "hard", label: "Hard Mode" },
  { value: "entry", label: "Entry Mode" },
];
const startPhaseChoices = [
  { value: "p1", label: "Phase 1 (exhumes)" },
  { value: "p2", label: "Phase 2 (spits)" },
  { value: "p3", label: "Phase 3 (stare)" },
];

export const definition = {
  kind: xarpusKind,
  factory: () => new XarpusEncounter(),
  descriptor: {
    kind: xarpusKind,
    displayName: "Xarpus",
    description: "The fifth room of the Theatre of Blood: the exhumes he feeds on, his poison spits and pools, then his stare.",
    seo: {
      title: "OSRS Xarpus Simulator",
      description: "Practice Xarpus from the Theatre of Blood in your browser: the exhumes, the poison spits and pools, and the stare of his last phase, in Normal, Hard or Entry Mode.",
      h1: "Xarpus Simulator",
      intro: "Xarpus is the fifth boss of the Theatre of Blood in OSRS. This sim puts you in his room alone, in Normal, Hard or Entry Mode, from the exhumes, from his poison spits or from his stare.",
      keywords: ["OSRS Xarpus", "Xarpus simulator", "Theatre of Blood simulator", "ToB practice", "Xarpus stare"],
    },
    mapSquare,
    floorLevel,
    playerStart,
    loadsMapLocs: true,
    collision: { mode: "custom" },
    isWorkInProgress: true,
    loadouts: xarpusLoadouts,
    combatAchievements: xarpusCombatAchievements,
    victory: { title: "VICTORY", narrative: "XARPUS DEFEATED", accent: "blood" },
  },
  controls: {
    defaultMechanicsConfig: { ...defaultMechanics },
    mechanicsToggles: [
      { key: modeKey, label: "Mode", setup: true, choices: modeChoices },
      { key: startPhaseKey, label: "Starting phase", setup: true, choices: startPhaseChoices },
    ],
    debugActions: [
      { command: { encounter: xarpusKind, type: "phase2" }, label: "Phase 2 now" },
      { command: { encounter: xarpusKind, type: "phase3" }, label: "Phase 3 at his next spit" },
    ],
  },
};
// Beside Verzik Vitur's room (86, in its pull request), before the Inferno.
export const order = 85;
