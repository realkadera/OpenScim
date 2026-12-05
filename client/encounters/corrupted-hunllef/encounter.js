// Corrupted Gauntlet practice room with player weapons, Hunllef attacks,
// floor hazards, and tornadoes.
import { getMonsterFormulaStats, getMonsterHitpoints } from "../../engine/monsterStats.js";
import { createSeededRandom } from "../../engine/random.js";
import { createOccupancyStepCheck } from "../../engine/occupancy.js";
import { canFootprintStepInArena } from "../shared/npcMovement.js";
import { floorPatterns, floorPhase } from "./floorPatterns.js";
import { rollNpcAttack } from "../shared/npcAttack.js";
import { buildActorVisualTarget, faceActorToward } from "../shared/npcHelpers.js";
import { emitInfernoVisual } from "../inferno/events.js";
import { isCorrectProtectionPrayer } from "../../engine/damage.js";
import { Prayer } from "../../engine/prayerTables.js";
import { corruptedHunllefLoadouts } from "./loadouts.js";
import { corruptedHunllefCombatAchievements } from "./combatAchievements.js";
import { readHunllefTakeover, hunllefKindOf } from "./takeover.js";

export const kind = "corrupted_hunllef";
export const bossId = "corrupted-hunllef";
export const npcTypeId = 9036; // CACHE: Corrupted Hunllef ranged form
export const protectionForms = { melee: 9035, range: 9036, magic: 9037 }; // CACHE
const protectionStyles = ["melee", "range", "magic"];
export const mapSquare = { x: 30, y: 88 }; // CACHE: template chunks (246,710) and (247,711)
// CACHE: chunk (246,710) begins at tile (48,48) of map square (30,88).
// tsps controller: combat floor begins two tiles into the 16 x 16 room.
export const arena = { minX: 50, maxX: 61, minY: 50, maxY: 61 };
export const bossStart = [56, 57]; // supplied arena-local (6,7), 5 x 5 footprint
const playerStart = [55, 52]; // user-specified practice spawn on a final-phase-safe tile
const readyTicks = 4; // inferred simulator grace after the countdown: 2.4 seconds to prepare
const firstPatternTick = readyTicks + 4; // inferred: preserve the Near-Reality-derived four-tick floor offset
const patternInterval = 30; // inferred from Near-Reality-derived tsps controller
const floorDamage = [10, 20]; // inferred from Near-Reality-derived tsps controller; WIKI confirms damage every orange tick
const bossAttackRange = 6; // Overridden original value of 5 inferred from Near-Reality-derived tsps controller that caused the boss to jump 2 tiles.
const pursuitStepTicks = 2; // inferred: separate visible tile steps during staged boss movement
const attackInterval = 5; // WIKI: one attack every five ticks
const firstAttackTick = readyTicks + 2; // inferred: preserve the tsps two-tick attack lead after the ready period
const attacksPerStyle = 4; // WIKI: standard, prayer-disable, and tornado attacks count
const tornadoInterval = 56; // inferred from Near-Reality-derived tsps controller
const tornadoLifetime = 20; // WIKI
const tornadoSummonDelay = 2; // inferred: wind-up before NPCs appear; live frame/tick offset unverified
const tornadoCounts = [2, 3, 4]; // WIKI: corrupted tiers by HP thirds
const unprayedMaxHits = [68, 55, 45, 35]; // WIKI
const prayedDamageRatios = [0.24, 0.24, 0.23, 0.23]; // inferred: WIKI prayed maxima are 16/13/10/8
const tornadoDamage = [[15, 30], [15, 25], [10, 20], [7, 15]]; // WIKI
const disableChance = 0.15; // inferred: agreed simulator rate, at most once per Magic cycle
const projectileIds = { range: 1712, magic: 1708, disable: 1714 }; // CACHE
const impactIds = { magic: 1710, disable: 1716, tornado: 1718 }; // CACHE
const tornadoNpcTypeId = 9039; // CACHE
const sameTile = (a, b) => a[0] === b[0] && a[1] === b[1];
const armourTier = player => {
  const ids = [player.equipment.head, player.equipment.body, player.equipment.legs];
  for (let tier = 3; tier >= 1; tier--) {
    const offset = tier - 1;
    if (ids[0] === 23840 + offset && ids[1] === 23843 + offset && ids[2] === 23846 + offset) return tier;
  }
  return 0; // TABLE: only a full matching corrupted armour set receives this tier
};
const rollBetween = (random, [min, max]) => min + Math.floor(random() * (max - min + 1));
export const startPhaseKey = "corruptedHunllefStartPhase";
export const prayerTileMarkersKey = "corruptedHunllefPrayerTileOutline";
export const tornadoTileMarkerColorKey = "corruptedHunllefTornadoTileMarkerColor";
export const prayerTileMarkerColorKeys = { range: "corruptedHunllefRangeTileColor", magic: "corruptedHunllefMagicTileColor", melee: "corruptedHunllefMeleeTileColor" };
const hpAtPhase = (maxHp, phase) => phase === 1 ? Math.floor(maxHp * 2 / 3)
  : phase === 2 ? Math.floor(maxHp / 3) : maxHp; // inferred: first HP at or below each tsps phase threshold
const maxBossHp = getMonsterHitpoints(npcTypeId); // TABLE
const startPhases = [
  { value: "full", label: "Full health", phase: 0 },
  { value: "middle", label: "Phase 2", phase: 1 },
  { value: "low", label: "Phase 3", phase: 2 },
];

// A tornado (CACHE: 9039), walking at the player till it goes.
const tornadoActor = (id, position) => ({ id, kind: "npc", role: "hazard", npcTypeId: tornadoNpcTypeId, archetypeId: kind,
  size: 1, alive: true, untargetable: true, blocksNpcMovement: false,
  position: [...position], previousPosition: [...position], facing: 0, history: new Map(),
  vitals: { hp: 1, maxHp: 1 }, combat: { attackSpeed: 0, attackRange: 0,
    attackStyle: "typeless", nextActionTick: Infinity, targetId: null, lastAttackTick: null,
    animations: { idle: null, walk: null, run: null, attack: null, death: null } } });

export class CorruptedHunllefEncounter {
  kind = kind;
  constructor(takeover = null) {
    // The recorded moment the run takes over (takeover.js), from its options: fixed for the run, not state.
    if (takeover) Object.defineProperty(this, "takeover", { value: takeover });
    this.reset();
  }
  reset(seeds) {
    this.seed = seeds?.encounterSeed ?? Math.floor(Math.random() * 2 ** 32);
    this.random = createSeededRandom(this.seed);
    this.outcome = { phase: "active" };
    this.protection = protectionStyles[Math.floor(this.random() * protectionStyles.length)]; // tsps controller: seeded initial protection
    this.offProtectionHits = 0;
    this.floor = new Map();
    this.nextPatternTick = firstPatternTick;
    this.lastPattern = null;
    this.startPhase = 0;
    this.nextPursuitTick = readyTicks;
    this.attackStyle = "range"; // WIKI: always opens with Ranged, independent of starting HP
    this.countedAttacks = 0;
    this.magicDisableUsed = false;
    this.nextAttackTick = firstAttackTick;
    this.nextTornadoTick = readyTicks + tornadoInterval;
    this.pendingTornadoSummonTick = null;
    this.pendingSwitchTick = null;
    this.pendingPrayerDisables = [];
    this.pendingMagicImpacts = [];
    this.tornadoes = new Map();
    this.nextTornadoId = 0;
    if (this.takeover?.begun) this.restore(this.takeover);
  }
  // The fight as a recording had it at the tick the run takes over (takeover.js says what each field is): his prayer
  // and the player's count against it, his style and attacks of it, his switch and tornadoes to come, the tornadoes
  // out, the floor, and his shots in the air. Its ticks are the run's; the recording's moment is its tick 0.
  restore(takeover) {
    this.protection = takeover.protection;
    this.offProtectionHits = takeover.offProtectionHits;
    this.attackStyle = takeover.attackStyle;
    this.countedAttacks = takeover.countedAttacks;
    this.magicDisableUsed = takeover.magicDisableUsed;
    this.nextAttackTick = takeover.nextAttackAt;
    this.nextPursuitTick = 0;
    this.pendingSwitchTick = takeover.switchAt;
    this.nextTornadoTick = takeover.nextTornadoAt;
    this.pendingTornadoSummonTick = takeover.summonAt;
    this.nextTornadoId = takeover.tornadoes.length;
    this.tornadoes = new Map(takeover.tornadoes.map(({ expiresAt }, n) => [`hunllef-tornado-${n}`, { expiresAt }]));
    this.floor = new Map(takeover.floor.map((tile) => [`${tile.x},${tile.y}`, { ...tile }]));
    this.nextPatternTick = takeover.nextPatternAt;
    this.lastPattern = takeover.lastPattern;
    this.pendingPrayerDisables = takeover.shots.filter(({ disable }) => disable).map(({ landsAt }) => landsAt);
    this.pendingMagicImpacts = takeover.shots.filter(({ style, disable }) => style === "magic" && !disable).map(({ landsAt }) => landsAt);
    this.carriedShots = takeover.shots.map((shot) => ({ ...shot }));
  }
  // The shots a recording had in the air, each landing on its tick: rolled now, against the player as he is now.
  landCarriedShots(npc, player, context) {
    const shots = this.carriedShots;
    this.carriedShots = [];
    const tier = armourTier(player);
    return shots.map(({ style, disable, landsAt }) => {
      const attack = rollNpcAttack({ attacker: npc, target: player, random: this.random,
        plan: { formulaStyle: style === "range" ? "ranged" : "magic", damageType: style,
          attackKind: disable ? "hunllef_prayer_disable" : `hunllef_${style}`,
          maxHit: unprayedMaxHits[tier], impactDelayTicks: Math.max(0, landsAt - context.tick), prayerCheckAt: "impact", sourceDeathPolicy: "persist" } });
      if (attack) attack.prayerReduction = { type: "reduce", value: prayedDamageRatios[tier] };
      return attack && { ...attack, isContinuation: true };
    }).filter(Boolean);
  }
  getSeeds() { return { encounterSeed: this.seed }; }
  getDefaultMechanicsConfig() { return { infiniteHealth: true, [startPhaseKey]: "full", [prayerTileMarkersKey]: false,
    [tornadoTileMarkerColorKey]: "#ffffff", [prayerTileMarkerColorKeys.range]: "#00ff00",
    [prayerTileMarkerColorKeys.magic]: "#0000ff", [prayerTileMarkerColorKeys.melee]: "#ff0000" }; } // staging practice
  configureRunStart(mechanics, context) {
    this.startPhase = startPhases.find(({ value }) => value === mechanics[startPhaseKey])?.phase ?? 0;
    const player = context?.world?.getPlayer();
    if (player && !this.takeover?.begun) {
      player.activePrayer = Prayer.ProtectRange; // inferred simulator convenience: Hunllef always opens Ranged
      player.prayerState.activePrayers = [Prayer.ProtectRange];
    }
  }
  getDefaultPlayerStart() { return [...(this.takeover?.playerStart ?? playerStart)]; } // a run that takes over: where the recording had the player
  getIntroConfig() { return null; }
  getArenaConfig() {
    return { bounds: { ...arena, width: 12, height: 12 }, collisionMap: null,
      walkableTiles: new Set(Array.from({ length: 144 }, (_, i) => `${arena.minX + i % 12},${arena.minY + Math.floor(i / 12)}`)) }; // inferred walkable floor pending collision extraction
  }
  createNpcs() {
    const hp = getMonsterHitpoints(npcTypeId); // TABLE
    const taken = this.takeover?.begun ? this.takeover : null;
    const npcs = [{ id: bossId, kind: "npc", role: "boss", npcTypeId: protectionForms[this.protection], archetypeId: kind,
      size: 5, alive: true, position: [...bossStart], previousPosition: [...bossStart], facing: 0, history: new Map(),
      overheadPrayers: [this.protection],
      vitals: { hp: hpAtPhase(hp, this.startPhase), maxHp: hp }, formulaStats: structuredClone(getMonsterFormulaStats(npcTypeId)),
      combat: { attackSpeed: attackInterval, attackRange: bossAttackRange, attackStyle: "range", nextActionTick: 0,
        targetId: "player", lastAttackTick: null,
        animations: { idle: 8417, walk: 8416, run: 8416, attack: null, death: null } } }]; // CACHE sequences; boss idle for staging
    if (taken) {
      // A run that takes over: him where, as and how hurt the recording had him, and the tornadoes out.
      const boss = npcs[0];
      boss.position = [...taken.boss.tile];
      boss.previousPosition = [...taken.boss.tile];
      boss.facing = taken.boss.facing;
      boss.npcTypeId = protectionForms[taken.protection];
      boss.vitals = { hp: taken.hp, maxHp: hp };
      boss.combat.attackStyle = taken.attackStyle;
      boss.combat.nextActionTick = taken.nextAttackAt;
      taken.tornadoes.forEach(({ tile }, n) => npcs.push(tornadoActor(`hunllef-tornado-${n}`, tile)));
    }
    return npcs;
  }
  moveNpc(npc, context) {
    if (this.tornadoes.has(npc.id)) {
      if (context.tick >= this.tornadoes.get(npc.id).expiresAt) return [];
      const player = context.world.getPlayer();
      if (!player?.alive) return [];
      const next = [npc.position[0] + Math.sign(player.position[0] - npc.position[0]),
        npc.position[1] + Math.sign(player.position[1] - npc.position[1])];
      return sameTile(next, npc.position) ? [] : [{ npcId: npc.id, path: [next] }]; // inferred: one diagonal-capable step, no clipping
    }
    if (npc.id !== bossId || !npc.alive) return [];
    if (context.tick < this.nextPursuitTick) return [];
    const player = context.world.getPlayer();
    if (!player?.alive) return [];
    const gap = (value, from) => Math.max(0, from - value, value - (from + npc.size - 1));
    const distance = Math.max(gap(player.position[0], npc.position[0]), gap(player.position[1], npc.position[1]));
    if (distance <= bossAttackRange) return [];
    // Near-Reality-derived: prefer diagonal pursuit, then either cardinal step.
    const dx = Math.sign(player.position[0] - (npc.position[0] + Math.floor(npc.size / 2)));
    const dy = Math.sign(player.position[1] - (npc.position[1] + Math.floor(npc.size / 2)));
    const free = createOccupancyStepCheck(context.world.occupancy);
    for (const [sx, sy] of [[dx, dy], [dx, 0], [0, dy]]) {
      if (!sx && !sy) continue;
      const next = [npc.position[0] + sx, npc.position[1] + sy];
      if (canFootprintStepInArena(npc.position, next, { width: npc.size, height: npc.size }) && free(npc.position, next, npc.size)) {
        this.nextPursuitTick = context.tick + pursuitStepTicks;
        return [{ npcId: npc.id, path: [next] }];
      }
    }
    return [];
  }
  getEngineRules() {
    return { isPlayerAttackProtected: (style, target) => target.id === bossId && style === this.protection,
      playerDamageOnNpc: (damage, { target, attack }) => {
      if (target.id !== bossId) return damage;
      const style = attack.style;
      if (!protectionStyles.includes(style)) return damage;
      if (attack.protectedByNpcPrayer) return 0; // inferred: launch-time verdict keeps damage and XP aligned
      // tsps controller: an off-protection hit counts even when it rolls zero.
      if (++this.offProtectionHits === 6) {
        this.protection = style;
        this.offProtectionHits = 0;
        target.overheadPrayers = [style];
        target.npcTypeId = protectionForms[style];
      }
      return damage;
    } };
  }
  processNpcTick(npc, context) {
    const result = { environmentalDamages: [], npcAttacks: [] };
    if (npc.id !== bossId || !npc.alive || this.outcome.phase !== "active") return result;
    const player = context.world.getPlayer();
    // A run that takes over: the shots the recording had in the air land as they would have.
    if (this.carriedShots?.length && player?.alive) result.npcAttacks.push(...this.landCarriedShots(npc, player, context));
    if (!player?.alive || context.tick < this.nextAttackTick) return result;
    const gap = (value, from) => Math.max(0, from - value, value - (from + npc.size - 1));
    const distance = Math.max(gap(player.position[0], npc.position[0]), gap(player.position[1], npc.position[1]));
    if (distance > bossAttackRange) return result;
    this.nextAttackTick = context.tick + attackInterval;
    faceActorToward(npc, player);
    if (player.position[0] >= npc.position[0] && player.position[0] < npc.position[0] + npc.size &&
      player.position[1] >= npc.position[1] && player.position[1] < npc.position[1] + npc.size) {
      this.animate(context, "stomp");
      result.environmentalDamages.push({ source: "Corrupted Hunllef's stomp", attackType: "typeless",
        baseDamage: [0, 68], playerPosition: [...player.position] }); // WIKI: stomp max 68; no style count
      return result;
    }
    if (context.tick >= this.nextTornadoTick && this.countedAttacks < attacksPerStyle - 1 &&
      this.tornadoes.size === 0 && this.pendingTornadoSummonTick === null) {
      this.animate(context, "tornado");
      this.pendingTornadoSummonTick = context.tick + tornadoSummonDelay;
      this.nextTornadoTick = context.tick + tornadoInterval;
    } else {
      const disable = this.attackStyle === "magic" && !this.magicDisableUsed && this.random() < disableChance;
      if (disable) this.magicDisableUsed = true;
      const tier = armourTier(player);
      const style = this.attackStyle;
      const attack = rollNpcAttack({ attacker: npc, target: player, random: this.random,
        plan: { formulaStyle: style === "range" ? "ranged" : "magic", damageType: style,
          attackKind: disable ? "hunllef_prayer_disable" : `hunllef_${style}`,
          maxHit: unprayedMaxHits[tier], impactDelayTicks: 2, prayerCheckAt: "impact", sourceDeathPolicy: "persist" } }); // inferred: two-tick projectile flight
      if (attack) {
        attack.prayerReduction = { type: "reduce", value: prayedDamageRatios[tier] }; // inferred: WIKI maxima after reduction
        result.npcAttacks.push(attack);
        if (disable) this.pendingPrayerDisables.push(context.tick + attack.impactDelayTicks);
        else if (style === "magic") this.pendingMagicImpacts.push(context.tick + attack.impactDelayTicks);
      }
      this.animate(context, "attack", [{ spotAnimId: projectileIds[disable ? "disable" : style],
        sourcePosition: [npc.position[0] + 2.5, npc.position[1] + 2.5],
        target: buildActorVisualTarget(player), startDelayCycles: 0, endDelayCycles: 60,
        slope: 0, startOffset: 0, startHeight: 120, endHeight: 100 }]); // inferred visual flight timing
    }
    this.countedAttacks++;
    if (this.countedAttacks === attacksPerStyle) {
      this.countedAttacks = 0;
      this.pendingSwitchTick = context.tick + 1; // inferred: switch cue on the next controller tick
    }
    return result;
  }
  animate(context, clipId, projectiles = []) {
    emitInfernoVisual(context.tickEvents, { animations: [{ actorId: bossId, clipId, delayCycles: 0 }],
      projectiles, graphics: [] });
  }
  summonTornadoes(context, player) {
    const boss = context.world.getNpc(bossId);
    const count = tornadoCounts[floorPhase(boss.vitals.hp, boss.vitals.maxHp)];
    for (let i = 0; i < count; i++) {
      let position;
      do { position = [arena.minX + Math.floor(this.random() * 12), arena.minY + Math.floor(this.random() * 12)]; }
      while (sameTile(position, player.position)); // inferred from tsps: only the player's exact tile is excluded
      const id = `hunllef-tornado-${this.nextTornadoId++}`;
      context.spawnNpc(tornadoActor(id, position));
      this.tornadoes.set(id, { expiresAt: context.tick + tornadoLifetime });
    }
  }
  resolveHazards(context) {
    const boss = context.world.getNpc(bossId);
    if (!boss?.alive || this.outcome.phase !== "active") {
      this.floor.clear();
      for (const id of this.tornadoes.keys()) context.despawnNpc(id);
      this.tornadoes.clear();
      this.pendingTornadoSummonTick = null;
      return [];
    }
    const tick = context.tick;
    if (this.pendingTornadoSummonTick !== null && tick >= this.pendingTornadoSummonTick) {
      this.pendingTornadoSummonTick = null;
      this.summonTornadoes(context, context.world.getPlayer());
    }
    if (this.pendingSwitchTick !== null && tick >= this.pendingSwitchTick) {
      this.attackStyle = this.attackStyle === "range" ? "magic" : "range";
      boss.combat.attackStyle = this.attackStyle;
      if (this.attackStyle === "magic") this.magicDisableUsed = false;
      this.pendingSwitchTick = null;
      this.animate(context, this.attackStyle === "magic" ? "switchMagic" : "switchRange"); // CACHE: distinct transition sequences
    }
    const hazards = [];
    const player = context.world.getPlayer();
    for (const [id, tornado] of this.tornadoes) {
      const actor = context.world.getNpc(id);
      if (!actor || tick >= tornado.expiresAt) {
        if (actor) context.despawnNpc(id);
        this.tornadoes.delete(id);
      } else if (player?.alive && sameTile(actor.position, player.position)) {
        hazards.push({ source: "Corrupted Hunllef's tornado", attackType: "typeless",
          baseDamage: rollBetween(this.random, tornadoDamage[armourTier(player)]),
          playerPosition: [...player.position] }); // WIKI: same-tile damage every tick
        emitInfernoVisual(context.tickEvents, { animations: [], projectiles: [],
          graphics: [{ spotAnimId: impactIds.tornado, target: buildActorVisualTarget(player), height: 0, delayCycles: 0 }] });
      }
    }
    for (const [key, tile] of this.floor) {
      if (tick >= tile.clearAt) this.floor.delete(key);
      else if (tick >= tile.damageAt) tile.state = "damage";
    }
    if (tick >= this.nextPatternTick) {
      const phase = floorPhase(boss.vitals.hp, boss.vitals.maxHp);
      const pool = floorPatterns[phase];
      const pattern = pool[Math.floor(this.random() * pool.length)]; // seeded, uniform pool choice
      this.lastPattern = { patternId: pattern.patternId, phase, startTick: tick };
      for (const [x, y] of pattern.tiles) {
        const key = `${x},${y}`;
        if (!this.floor.has(key)) this.floor.set(key, { x, y, state: "warning",
          damageAt: tick + pattern.warningTicks, clearAt: tick + pattern.warningTicks + pattern.damageTicks });
      }
      this.nextPatternTick = tick + patternInterval;
    }
    const [px, py] = context.playerPos;
    const tile = this.floor.get(`${px - arena.minX},${py - arena.minY}`);
    if (tile?.state === "damage") hazards.push({ source: "Corrupted Hunllef's floor", attackType: "typeless",
      baseDamage: floorDamage, playerPosition: [px, py] });
    return hazards;
  }
  processPostTick(context) {
    if (this.outcome.phase === "active" && this.pendingMagicImpacts.some(tick => tick <= context.tick)) {
      this.pendingMagicImpacts = this.pendingMagicImpacts.filter(tick => tick > context.tick);
      emitInfernoVisual(context.tickEvents, { animations: [], projectiles: [],
        graphics: [{ spotAnimId: impactIds.magic, target: buildActorVisualTarget(context.world.getPlayer()), height: 100, delayCycles: 0 }] });
    }
    if (this.outcome.phase === "active" && this.pendingPrayerDisables.some(tick => tick <= context.tick)) {
      this.pendingPrayerDisables = this.pendingPrayerDisables.filter(tick => tick > context.tick);
      context.deactivateAllPrayers?.();
      context.tickEvents.emit({ type: "game_message", kind: "game",
        segments: [{ text: "Your prayers have been disabled!" }] });
      const player = context.world.getPlayer();
      emitInfernoVisual(context.tickEvents, { animations: [], projectiles: [],
        graphics: [{ spotAnimId: impactIds.disable, target: buildActorVisualTarget(player), height: 100, delayCycles: 0 }] });
    }
    if (this.outcome.phase === "resolving" && context.tick >= this.outcome.completionTick)
      this.outcome = { ...this.outcome, phase: "victory" };
    return [];
  }
  onNpcDefeated(defeat, context, ownership) {
    if (defeat.npcId !== bossId || ownership !== "encounter-owned") return;
    this.outcome = { phase: "resolving", decisiveTick: defeat.tick,
      completionTick: defeat.tick + 4, primaryActorId: bossId, completionActorIds: [bossId] }; // inferred visual delay
  }
  getOutcome() { return this.outcome; }
  getSnapshot({ world } = {}) { const boss = world?.getNpc(bossId); return { kind, state: { bossAttacksPending: false,
    phase: boss ? floorPhase(boss.vitals.hp, boss.vitals.maxHp) : this.startPhase, protection: this.protection,
    attackStyle: this.attackStyle, countedAttacks: this.countedAttacks, nextAttackTick: this.nextAttackTick,
    nextTornadoTick: this.nextTornadoTick, pendingTornadoSummonTick: this.pendingTornadoSummonTick,
    magicDisableUsed: this.magicDisableUsed,
    tornadoes: [...this.tornadoes.keys()].map(id => world?.getNpc(id)).filter(Boolean).map(actor => ({ id: actor.id, position: [...actor.position] })),
    offProtectionHits: this.offProtectionHits, floor: [...this.floor.values()].map(({ x, y, state, damageAt, clearAt }) =>
      ({ x: arena.minX + x, y: arena.minY + y, state, damageAt, clearAt })),
    lastPattern: this.lastPattern, nextPatternTick: this.nextPatternTick }, visuals: {} }; }
  getNpcDamageSourceLabel() { return "Corrupted Hunllef"; }
}

// How a run takes over a recorded fight (takeover.js): his numbers, handed to it.
export const corruptedHunllefTakeoverRules = {
  kind,
  ids: { boss: [...Object.values(protectionForms), 9038], dying: 9038, tornado: tornadoNpcTypeId }, // CACHE; OBS (Outside): 9038 as he dies
  styleOfForm: Object.fromEntries(Object.entries(protectionForms).map(([style, id]) => [id, style])),
  // OBS (Outside): his attack 8419, his summoning of tornadoes 8418, his switches 8754 (to magic) and 8755 (to ranged).
  seqs: { attack: 8419, tornado: 8418, toMagic: 8754, toRange: 8755 },
  projectiles: { range: projectileIds.range, magic: projectileIds.magic, disable: projectileIds.disable },
  // OBS (Outside): the corrupted staff's 1723 and bow's 249 at him; inferred: the halberd's swings 428 and 440 (no
  // melee in the recorded fight).
  playerProjectiles: { magic: [1723], range: [249] },
  playerMelee: [428, 440],
  // OBS (Outside): the floor's warning (36047) and burning (36048) objects.
  locs: { warning: 36047, damage: 36048 },
  arena,
  room: { minX: arena.minX - 2, maxX: arena.maxX + 2, minY: arena.minY - 2, maxY: arena.maxY + 2 }, // the 16 by 16 room
  half: 2, // where a 5-tile NPC is drawn: its middle
  playerStart,
  hitpoints: maxBossHp,
  phaseShares: [2 / 3, 1 / 3], // floorPatterns.js: floorPhase
  offProtectionSwitch: 6, // getEngineRules: the sixth attack of another style
  attacksPerStyle,
  attackInterval,
  hitDelay: 2, // processNpcTick: impactDelayTicks
  tornadoInterval,
  firstTornado: readyTicks + tornadoInterval, // reset: his first, as the run's
  // OBS (Outside, the one public fight): what is under way plays on with the game's timings.
  firstAttack: 5, // his first attack after the player comes into the room
  firstPattern: 9, // the floor's first pattern
  switchAfter: 2, // his switch of style after his fourth attack (16 of 16)
  tornadoSpawnAfter: 3, // his tornadoes after his summoning (5 of 5)
  tornadoLife: 21, // (5 of 5)
  floorFirstWarning: 8,
  floorWarning: [7, 5, 3], // by his hitpoints' third
  floorDamage: [14, 10, 6],
};

export const corruptedHunllefDefinition = { kind, factory: (options) => new CorruptedHunllefEncounter(options?.takeover), descriptor: {
  kind, displayName: "Corrupted Hunllef", description: "Prepare in the Corrupted Gauntlet boss room.",
  // The texts of the page for search engines (client/seo/routes.js).
  seo: {
    title: "OSRS Corrupted Hunllef Simulator",
    description: "Practice the Corrupted Hunllef, the boss of the Corrupted Gauntlet, in your browser: his style and prayer switches, the tornadoes and the floor patterns.",
    h1: "Corrupted Hunllef Simulator",
    intro: "The Corrupted Hunllef is the boss of the Corrupted Gauntlet in OSRS. This sim puts you in his room with the gear you choose, and covers his switches of attack style and protection, the tornadoes and the patterns of the floor.",
    keywords: ["Corrupted Hunllef", "Corrupted Gauntlet simulator", "Hunllef simulator", "CG practice", "OSRS Gauntlet simulator"],
  },
  mapSquare, playerStart, collision: { mode: "custom" }, loadsMapLocs: true, isWorkInProgress: true,
  loadouts: corruptedHunllefLoadouts,
  // Its own judges of its combat achievements (client/combatAchievements/tracker.js).
  combatAchievements: corruptedHunllefCombatAchievements,
  victory: { title: "VICTORY", narrative: "CORRUPTED HUNLLEF DEFEATED", accent: "blood" },
}, controls: { defaultMechanicsConfig: { infiniteHealth: true, [startPhaseKey]: "full", [prayerTileMarkersKey]: false,
    [tornadoTileMarkerColorKey]: "#ffffff", [prayerTileMarkerColorKeys.range]: "#00ff00",
    [prayerTileMarkerColorKeys.magic]: "#0000ff", [prayerTileMarkerColorKeys.melee]: "#ff0000" },
  mechanicsToggles: [
    { key: startPhaseKey, label: "Starting boss health", setup: true,
      choices: startPhases.map(({ value, label }) => ({ value, label })) },
    { key: prayerTileMarkersKey, label: "Outline tile by protection prayer", section: "Tile indicators", setup: true,
      info: "Draw a colored outline around Hunllef's true tile footprint according to its protection prayer." },
    { key: prayerTileMarkerColorKeys.magic, label: "Mage", type: "color", groupLabel: "Protect from", section: "Tile indicators", setup: true, dependsOn: prayerTileMarkersKey },
    { key: prayerTileMarkerColorKeys.melee, label: "Melee", type: "color", section: "Tile indicators", setup: true, dependsOn: prayerTileMarkersKey },
    { key: prayerTileMarkerColorKeys.range, label: "Range", type: "color", section: "Tile indicators", setup: true, dependsOn: prayerTileMarkersKey },
    { key: tornadoTileMarkerColorKey, label: "Tornado tile color", type: "color", section: "Tile indicators", setup: true },
  ],
  bossHpPresets: startPhases.map(({ label, phase }) => ({ label,
    hp: hpAtPhase(maxBossHp, phase), hint: phase === 0 ? "First floor pattern pool."
      : `Starts floor pattern pool ${phase + 1} on the next pattern.` })),
  debugActions: [] },
  // Taking over a recording of a fight of his (engine/recordingTakeover.js, takeover.js).
  recordingTakeover: {
    kindOf: (observation, asked) => hunllefKindOf(observation, asked, corruptedHunllefTakeoverRules),
    read: (observation, { toLocal, recording }) => readHunllefTakeover(observation, { toLocal, recording }, corruptedHunllefTakeoverRules),
  } };
// The current registry discovers each encounter directory automatically.
export { corruptedHunllefDefinition as definition };
export const order = 80;
