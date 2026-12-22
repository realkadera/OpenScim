// Zulrah encounter: 4 OSRS rotations, Magma melee slams, Jad alternation, Snakelings, Toxic clouds, and Venom.
import { getMonsterFormulaStats, getMonsterHitpoints } from "../../engine/monsterStats.js";
import { createSeededRandom } from "../../engine/random.js";
import { defineNpc, NpcDefinitionRegistry } from "../shared/npcDefinitions.js";
import { rollNpcAttack } from "../shared/npcAttack.js";
import { buildActorVisualTarget, buildNpcProjectileVisual, scheduleNextActionTick } from "../shared/npcHelpers.js";
import { getNpcPursuitMoves } from "../shared/npcMovement.js";
import { emitInfernoNpcAttack, emitInfernoVisual } from "../inferno/events.js";

function emitZulrahVisual(tickEvents, visual) {
  if (!tickEvents) return;
  emitInfernoVisual(tickEvents, {
    animations: [],
    projectiles: [],
    graphics: [],
    ...visual,
  });
}
import { zulrahRotations, zulrahSpots } from "./rotations.js";
import { animationTicks } from "./animations.js";
import { zulrahLoadouts } from "./loadouts.js";
import { readZulrahTakeover, zulrahKindOf } from "./takeover.js";

export const zulrahKind = "zulrah";

// Zulrah's Shrine spans map squares (35, 47) [region 9007] and (35, 48) [region 9008].
export const zulrahMapSquare = { x: 35, y: 47 };
export const zulrahMapSquareOffsets = [
  { dx: 0, dy: 0 },
  { dx: 0, dy: 1 },
];

// World (2268, 3068) relative to (35, 47) -> [28, 60] (south-center of the shrine).
const playerStart = [28, 60];
export const zulrahCenterStart = zulrahSpots.CENTER;

export const zulrahActorId = "zulrah";
export const zulrahNpcIds = {
  serpentine: 2042, // CACHE: Zulrah (serpentine / green, ranged)
  magma: 2043, // CACHE: Zulrah (magma / red, melee)
  tanzanite: 2044, // CACHE: Zulrah (tanzanite / turquoise, magic)
  snakelingMelee: 2045, // CACHE: Snakeling (melee)
  snakelingMagic: 2046, // CACHE: Snakeling (magic)
};

export const zulrahSeqIds = {
  shoot: 5069, // CACHE: Zulrah attack animation
  submerge: 5072, // CACHE: Zulrah dive animation
  emerge: 5073, // CACHE: Zulrah surface animation
  initialRise: 5071, // CACHE: Zulrah initial rise animation
  meleeFocus: 5806, // CACHE: Zulrah melee slam windup
  meleeAttack: 5807, // CACHE: Zulrah melee slam impact
};

export const zulrahLocIds = {
  toxicCloud: 11700, // CACHE: SNAKEBOSS_POISONCLOUD 3x3 animated loc
};

export const zulrahSpotIds = {
  rangedProjectile: 1044, // CACHE/OBS: Zulrah ranged projectile (SNAKEBOSS_DOUBLE_ORB).
  toxicCloud: 1045, // CACHE/OBS: Zulrah venom cloud orb projectile (SNAKEBOSS_ORB).
  magicProjectile: 1046, // CACHE/OBS: Zulrah magic projectile (SNAKEBOSS_FIREBALL).
  snakelingSpawn: 1047, // CACHE/OBS: Snakeling egg projectile (SNAKEBOSS_EGG).
  snakelingMagic: 1230, // CACHE/WIKI: Snakeling magic projectile.
  stunned: 80, // CACHE: Generic stunned circling birds.
};

const zulrahSize = 5;
const attackSpeedTicks = 3; // WIKI: Zulrah attacks every 3 ticks (1.8s) during ranged/magic/jad phases.
const cloudCadenceTicks = 3; // WIKI/OBS: Toxic cloud volleys & snakeling spawns occur every 3 ticks.
// The ticks below marked (13) are OBS of 13 kills in 10 recordings, outside.wiki, December 2026.
const cloudTravelTicks = [3, 4]; // OBS (13): the first cloud of a volley lands 3 ticks after its spit, the second 4.
const eggTravelTicks = 4; // OBS (13): an egg hatches 4 ticks after its spit.
const spitToOtherTicks = 4; // OBS (13), 35 of 35: a spit (venom or an egg) to a shot, a slam or its dive.
const submergeDurationTicks = animationTicks("submerge"); // CACHE: full dive sequence.
const submergedDurationTicks = 1; // inferred: keep the model hidden between dive and surface.
const emergeDurationTicks = 3; // OBS (13), 46 of 49: its first action 3 ticks after it surfaces.
// OBS (13), 8 of 8: its first spit 11 ticks after it rises, attacked before it (7 of them, hit 6 to 10 ticks after) or not.
const openerDelayTicks = 11;
const toxicCloudDurationTicks = 30; // OBS (phas3r & boulder-bros recordings): clouds persist for 30 ticks (18.0s).
const snakelingFirstAttackTicks = 3; // OBS (13): no sooner than 3 ticks after it hatches.
const snakelingLifetimeTicks = 67; // WIKI: snakelings linger for more than 40 seconds (~67 ticks).
const venomVarpSeverity = 1000000; // Engine VENOM_VARP_THRESHOLD.
const ticksFromDefeatToVictory = 4;
const meleeWindupTicks = 5; // OBS: 5-tick windup between focus sequence and damage.
// OBS (13): a slam to the next, by its sequence (9 of 9); to its dive or a spit, a tick more (8 of 8).
const slamTicks = { meleeFocus: 8, meleeAttack: 7 };
const slamToOtherTicks = 1;
const meleeStunTicks = 5; // inferred: WIKI Strategies says "several seconds"; 3 seconds pending recorded timing.

export const zulrahRotationKey = "zulrahRotation";
export const zulrahTrainingOverlayKey = "zulrahTrainingOverlay";
export const zulrahSnakelingsKey = "zulrahSnakelings";
export const zulrahToxicCloudsKey = "zulrahToxicClouds";

export const nextPhaseCommand = { encounter: zulrahKind, type: "next-phase" };
export const resetRotationCommand = { encounter: zulrahKind, type: "reset-rotation" };
export const jumpToJadCommand = { encounter: zulrahKind, type: "jump-to-jad" };

const rangedProjectile = {
  spotAnimId: zulrahSpotIds.rangedProjectile,
  timing: { delay: 41, lengthAdjustment: 0, stepMultiplier: 5, progress: 0 },
  slope: 16,
  startHeight: 43,
  endHeight: 31,
};

const magicProjectile = {
  spotAnimId: zulrahSpotIds.magicProjectile,
  timing: { delay: 41, lengthAdjustment: 0, stepMultiplier: 5, progress: 0 },
  slope: 16,
  startHeight: 43,
  endHeight: 31,
};

const snakelingMagicProjectile = {
  spotAnimId: zulrahSpotIds.snakelingMagic, // CACHE/WIKI: Snakeling projectile (1230), distinct from Zulrah's fireball.
  timing: { delay: 10, lengthAdjustment: 0, stepMultiplier: 5, progress: 0 },
  slope: 0,
  startHeight: 20,
  endHeight: 31,
};

function formToNpcTypeId(form) {
  if (form === "magma") return zulrahNpcIds.magma;
  if (form === "tanzanite") return zulrahNpcIds.tanzanite;
  return zulrahNpcIds.serpentine;
}

function faceTile(actor, targetTile) {
  if (!actor || !targetTile) return;
  const cx = actor.position[0] + (actor.size ? (actor.size - 1) / 2 : 2);
  const cy = actor.position[1] + (actor.size ? (actor.size - 1) / 2 : 2);
  const dx = targetTile[0] - cx;
  const dy = targetTile[1] - cy;
  if (dx === 0 && dy === 0) return;
  const radians = Math.atan2(-dx, -dy);
  const angle = ((Math.round(radians * (2048 / (2 * Math.PI))) % 2048) + 2048) % 2048;
  actor.facing = angle;
  actor.lockedFacing = angle;
}

// The actions of a phase, in the order it takes them (`clouds` and `snakelings` as the mechanics have them on).
export function zulrahPhaseActions(phase, { clouds: cloudsOn = true, snakelings: snakelingsOn = true } = {}) {
  if (phase.order) {
    const volleys = [...(phase.cloudVolleys ?? [])];
    const snakelings = [...(phase.snakelings ?? [])];
    return [...phase.order].flatMap((letter) => {
      if (letter === "v") return cloudsOn ? [{ kind: "venom", volley: volleys.shift() }] : [];
      if (letter === "e") return snakelingsOn ? [{ kind: "snakeling", spec: snakelings.shift() }] : [];
      return [{ kind: phase.pattern === "melee" ? "melee" : "attack" }];
    });
  }
  const actions = [];
  const attackCount = phase.attacks ?? 0;
  const attackKind = phase.pattern === "melee" ? "melee" : "attack";
  for (let i = 0; i < attackCount; i += 1) {
    actions.push({ kind: attackKind });
  }
  if (cloudsOn && phase.cloudVolleys?.length) {
    for (const volley of phase.cloudVolleys) {
      actions.push({ kind: "venom", volley });
    }
  }
  if (snakelingsOn && phase.snakelings?.length) {
    for (const spec of phase.snakelings) {
      actions.push({ kind: "snakeling", spec });
    }
  }
  return actions;
}

const zulrahBossNpc = defineNpc({
  id: "zulrah-boss",
  move: false,
  tick: ({ actor, context, config }) => {
    const encounter = config.getEncounter();
    const turn = encounter.tickBoss(actor, context);
    // A run that takes over: the shots the recording had in the air land as they would have.
    return encounter.carriedShots?.length ? encounter.landCarriedShots(actor, context, turn) : turn;
  },
});

export const snakelingNpc = defineNpc({
  id: "zulrah-snakeling",
  move: ({ actor, context }) => getNpcPursuitMoves(actor, context),
  tick: ({ actor, context }) => {
    const idle = { environmentalDamages: [] };
    const player = context.world.getPlayer();
    if (!actor.alive || !player.alive) return idle;
    if (actor.lifetimeTicks && context.tick >= (actor.spawnTick ?? 0) + actor.lifetimeTicks) {
      actor.alive = false;
      context.despawnNpc(actor.id);
      return idle;
    }
    if (context.tick < actor.combat.nextActionTick) return idle;

    const isMagic = actor.npcTypeId === zulrahNpcIds.snakelingMagic;
    const distance = Math.max(
      Math.abs(actor.position[0] - player.position[0]),
      Math.abs(actor.position[1] - player.position[1]),
    );
    if (!isMagic && distance > 1) return idle;
    if (isMagic && distance > 10) return idle;

    const npcAttack = rollNpcAttack({
      attacker: actor,
      target: player,
      plan: {
        formulaStyle: isMagic ? "magic" : "melee",
        damageType: isMagic ? "magic" : "melee",
        attackKind: isMagic ? "magic_fire" : "melee_stab", // WIKI: melee snakeling attacks with stab
        maxHit: 15, // WIKI: Snakelings hit up to 15.
        projectile: isMagic ? snakelingMagicProjectile.timing : null,
        impactDelayTicks: 1,
        prayerCheckAt: "launch",
        sourceDeathPolicy: "cancel-before-impact",
      },
      random: context.random,
    });
    if (!npcAttack) return idle;

    if (npcAttack.baseDamage > 0) {
      npcAttack.applyPoison = venomVarpSeverity;
    }

    faceTile(actor, player.position);
    emitInfernoNpcAttack(context, {
      actor,
      target: player,
      clipId: isMagic ? "magicAttack" : "attack",
      kind: isMagic ? "snakeling_magic" : "snakeling_melee",
      impactDelayTicks: npcAttack.impactDelayTicks,
      projectiles: isMagic ? [buildNpcProjectileVisual(actor, player, snakelingMagicProjectile)] : [],
    });

    actor.combat.lastAttackTick = context.tick;
    scheduleNextActionTick(actor.combat, context.tick, 3); // WIKI: snakeling attack speed 3
    return { environmentalDamages: [], npcAttacks: [npcAttack] };
  },
});

// A snakeling as it hatches (or as a run that takes over has it: its hitpoints left).
function snakelingActor(id, specType, position, spawnTick, nextActionTick, hp) {
  const npcTypeId = specType === "magic" ? zulrahNpcIds.snakelingMagic : zulrahNpcIds.snakelingMelee;
  const hitpoints = getMonsterHitpoints(npcTypeId);
  return snakelingNpc.createActor(
    {
      id,
      kind: "npc",
      role: "minion",
      npcTypeId,
      archetypeId: "snakeling",
      size: 1,
      alive: true,
      spawnTick,
      lifetimeTicks: snakelingLifetimeTicks,
      position: [...position],
      previousPosition: [...position],
      facing: 0,
      history: new Map(),
      vitals: { hp: hp ?? hitpoints, maxHp: hitpoints },
      formulaStats: structuredClone(getMonsterFormulaStats(npcTypeId)),
      combat: {
        attackSpeed: 3, // WIKI: snakeling attack speed 3
        attackRange: specType === "magic" ? 10 : 1,
        attackStyle: specType === "magic" ? "magic" : "melee",
        nextActionTick,
        targetId: "player",
        lastAttackTick: null,
        animations: { attack: specType === "magic" ? 2414 /* CACHE: magic shoot */ : 2408 /* CACHE: melee attack */, death: 2407 /* CACHE: death */ },
      },
    },
    {},
  );
}

class ZulrahEncounter {
  kind = zulrahKind;
  runStartMechanicsKeys = [zulrahRotationKey, zulrahSnakelingsKey, zulrahToxicCloudsKey];

  constructor(takeover = null) {
    // The recorded moment the run takes over (takeover.js), from its options: fixed for the run, not state.
    if (takeover) Object.defineProperty(this, "takeover", { value: takeover });
    this.definitions = new NpcDefinitionRegistry([
      zulrahBossNpc.register({ getEncounter: () => this }),
      snakelingNpc.register({}),
    ]);
    this.reset();
  }

  reset(seeds) {
    this.seed = seeds?.encounterSeed ?? Math.floor(Math.random() * 2 ** 32);
    this.random = createSeededRandom(this.seed);
    this.outcome = { phase: "active" };
    this.rotation = 1;
    this.phaseIndex = 0;
    this.phaseState = "emerging";
    this.stateUntilTick = emergeDurationTicks;
    this.bossAnimation = { clipId: "initialRise", startedTick: 0 };
    this.phaseAttackCount = 0;
    this.phaseActions = [];
    this.pendingClouds = [];
    this.pendingMeleeTarget = null;
    this.meleeWindupEndTick = null;
    this.activeClouds = [];
    this.pendingSnakelings = [];
    this.snakelingCounter = 0;
    this.spawnedSnakelingIds = [];
    this.snakelingsEnabled = true;
    this.toxicCloudsEnabled = true;
    this.lastCloudDamageTick = -10;
    this.currentTick = 0;
    this.stunnedUntilTick = 0;
    if (this.takeover) this.restore(this.takeover);
  }

  // The fight as a recording had it at the tick the run takes over (takeover.js says what each field is): which
  // rotation (drawn among those that fit), the phase and its actions left, its clock, and what is out or in the air.
  restore(takeover) {
    if (!takeover.begun) return;
    const { candidates } = takeover;
    const { rotation, phaseIndex } = candidates.length > 1 ? candidates[Math.floor(this.random() * candidates.length)] : candidates[0];
    this.rotation = rotation;
    this.phaseIndex = phaseIndex;
    const phase = this.getCurrentPhase();
    const left = { ...takeover.done };
    this.phaseActions = this.buildPhaseActions(phase).filter(({ kind }) => (left[kind] > 0 ? (left[kind]--, false) : true));
    this.phaseState = takeover.phaseState;
    this.stateUntilTick = takeover.stateUntil ?? 0;
    this.bossAnimation = { clipId: takeover.clip.id, startedTick: takeover.clip.startedAt };
    this.phaseAttackCount = takeover.attacksDone;
    this.pendingMeleeTarget = takeover.slam ? [...takeover.slam.target] : null;
    this.meleeWindupEndTick = takeover.slam ? takeover.slam.landsAt : null;
    this.carriedSlamNextAt = takeover.slam?.nextAt ?? null; // the game's next action after the slam under way
    this.pendingClouds = takeover.cloudsFlying.map(({ tile: [x, y], landsAt }) => ({ x, y, landTick: landsAt }));
    this.activeClouds = takeover.clouds.map(({ tile: [x, y], expiresAt }) => ({ x, y, expiresTick: expiresAt }));
    // An egg in the air hatches the snakeling of the phase's list it was (its kind, where the list names one).
    const specs = phase.snakelings ?? [];
    this.pendingSnakelings = takeover.eggs.map(({ tile, hatchAt, n }) => ({
      ...(n !== null && specs[n]?.type ? { type: specs[n].type } : {}),
      position: [...tile],
      spawnAtTick: hatchAt,
    }));
    this.snakelingCounter = takeover.snakelings.length;
    this.spawnedSnakelingIds = takeover.snakelings.map((_, n) => `snakeling_${n + 1}`);
    this.carriedShots = takeover.shots.map((shot) => ({ ...shot }));
  }

  // The shots a recording had in the air, each landing on its tick: rolled now, against the player as he is now.
  landCarriedShots(actor, context, turn) {
    const player = context.world.getPlayer();
    const shots = this.carriedShots;
    this.carriedShots = [];
    if (!actor.alive || !player?.alive) return turn;
    const npcAttacks = [...(turn.npcAttacks ?? [])];
    for (const { magic, landsAt } of shots) {
      const npcAttack = rollNpcAttack({
        attacker: actor,
        target: player,
        plan: {
          formulaStyle: magic ? "magic" : "ranged",
          damageType: magic ? "magic" : "range",
          attackKind: magic ? "magic_fire" : "range_arrow",
          maxHit: 41, // WIKI: Zulrah max hit is 41 for ranged and magic.
          impactDelayTicks: Math.max(0, landsAt - context.tick),
          prayerCheckAt: "launch",
          sourceDeathPolicy: "cancel-before-impact",
        },
        random: context.random,
      });
      if (!npcAttack) continue;
      if (npcAttack.baseDamage > 0) npcAttack.applyPoison = venomVarpSeverity;
      npcAttacks.push({ ...npcAttack, isContinuation: true });
    }
    return { ...turn, npcAttacks };
  }

  getSeeds() {
    return { encounterSeed: this.seed };
  }

  getDefaultMechanicsConfig() {
    return {
      [zulrahRotationKey]: "random",
      [zulrahTrainingOverlayKey]: false,
      [zulrahSnakelingsKey]: true,
      [zulrahToxicCloudsKey]: true,
    };
  }

  getDefaultPlayerStart() {
    return [...(this.takeover?.playerStart ?? playerStart)]; // a run that takes over: where the recording had the player
  }

  getIntroConfig() {
    return null;
  }

  getArenaConfig() {
    return { bounds: { minX: 0, maxX: 63, minY: 0, maxY: 63 }, collisionMap: null, walkableTiles: null };
  }

  middle(actor) {
    const size = actor?.size ?? zulrahSize;
    return [actor.position[0] + Math.floor(size / 2), actor.position[1] + Math.floor(size / 2)];
  }

  moveNpc(npc, context) {
    if (!npc.alive || this.outcome.phase !== "active") return [];
    if (npc.id === zulrahActorId) return [];
    return this.definitions.move(npc, { ...context, random: this.random });
  }

  configureRunStart(mechanics) {
    this.random = createSeededRandom(this.seed);
    const choice = mechanics?.[zulrahRotationKey] ?? "random";
    if (choice === "random") {
      this.rotation = 1 + Math.floor(this.random() * 4);
    } else {
      this.rotation = Number(choice) || 1;
    }
    this.snakelingsEnabled = mechanics?.[zulrahSnakelingsKey] ?? true;
    this.toxicCloudsEnabled = mechanics?.[zulrahToxicCloudsKey] ?? true;
    this.phaseIndex = 0;
    this.phaseState = "emerging";
    this.stateUntilTick = emergeDurationTicks;
    this.bossAnimation = { clipId: "initialRise", startedTick: 0 };
    this.phaseAttackCount = 0;
    this.phaseActions = [];
    this.pendingClouds = [];
    this.pendingMeleeTarget = null;
    this.meleeWindupEndTick = null;
    this.activeClouds = [];
    this.pendingSnakelings = [];
    this.snakelingCounter = 0;
    this.spawnedSnakelingIds = [];
    this.lastCloudDamageTick = -10;
    this.stunnedUntilTick = 0;
    if (this.takeover) this.restore(this.takeover);
  }

  getEngineRules() {
    return {
      onTickStart: ({ tick }) => { this.currentTick = tick; },
      // WIKI: each hitsplat above 50 is re-rolled to 45..50, not clamped to 50.
      playerDamageOnNpc: (damage, { target }) => {
        return target?.id === zulrahActorId && damage > 50 ? 45 + Math.floor(this.random() * 6) : damage;
      },
      // Stun prevents the player from attacking; prayer, eating, drinking, and gear switches still work.
      validateAttack: () => this.currentTick >= this.stunnedUntilTick,
      onPlayerDamageTaken: (hit) => {
        // Only the landed tail slam stuns; ranged, magic and clouds do not.
        if (hit.source === "Zulrah (Melee)" && hit.effectiveDamage > 0) {
          this.stunnedUntilTick = Math.max(this.stunnedUntilTick, hit.tick + meleeStunTicks);
        }
      },
    };
  }

  moveDisplacedPlayer(player) {
    if (this.currentTick >= this.stunnedUntilTick) return undefined;
    player.previousPosition = [...player.position];
    player.movementPath = [];
    player.isMoving = false;
    player.isRunning = false;
    return false;
  }

  getCurrentPhase() {
    const phases = zulrahRotations[this.rotation] ?? zulrahRotations[1];
    return phases[this.phaseIndex % phases.length];
  }

  getNextPhase() {
    const phases = zulrahRotations[this.rotation] ?? zulrahRotations[1];
    const nextIdx = this.phaseIndex + 1 >= phases.length ? 1 : this.phaseIndex + 1;
    return phases[nextIdx];
  }

  createNpcs() {
    const phase = this.getCurrentPhase();
    const npcTypeId = formToNpcTypeId(phase.form);
    const hitpoints = getMonsterHitpoints(npcTypeId);
    const pos = zulrahSpots[phase.spot] ?? zulrahCenterStart;
    const npcs = [
      zulrahBossNpc.createActor(
        {
          id: zulrahActorId,
          kind: "npc",
          role: "boss",
          npcTypeId,
          archetypeId: "zulrah",
          size: zulrahSize,
          alive: true,
          untargetable: true,
          position: [...pos],
          previousPosition: [...pos],
          facing: 0,
          lockedFacing: 0,
          history: new Map(),
          vitals: { hp: hitpoints, maxHp: hitpoints },
          formulaStats: structuredClone(getMonsterFormulaStats(npcTypeId)),
          combat: {
            attackSpeed: attackSpeedTicks,
            attackRange: 25, // inferred: Zulrah can target the player across the full shrine arena
            attackStyle: "range",
            nextActionTick: openerDelayTicks,
            targetId: "player",
            lastAttackTick: null,
            animations: { attack: null, death: null },
          },
        },
        {},
      ),
    ];
    if (this.takeover?.begun) this.restoreActors(npcs);
    return npcs;
  }

  // A run that takes over: Zulrah as the recording had it (its hitpoints, whether it can be attacked, its next
  // action), and the snakelings out.
  restoreActors(npcs) {
    const takeover = this.takeover;
    const boss = npcs[0];
    boss.vitals.hp = takeover.hp;
    boss.untargetable =
      this.phaseState === "submerging" ||
      this.phaseState === "submerged" ||
      (this.phaseState === "emerging" && 0 < this.bossAnimation.startedTick + animationTicks(this.bossAnimation.clipId));
    boss.combat.nextActionTick = takeover.nextAt ?? 0;
    faceTile(boss, takeover.playerStart);
    takeover.snakelings.forEach(({ type, tile, hp, bornAt, nextAttackAt }, n) => {
      npcs.push(snakelingActor(this.spawnedSnakelingIds[n], type, tile, bornAt, nextAttackAt, hp));
    });
  }

  getNpcDefinitions() {
    return this.definitions;
  }

  buildPhaseActions(phase) {
    return zulrahPhaseActions(phase, { clouds: this.toxicCloudsEnabled, snakelings: this.snakelingsEnabled });
  }

  playBossAnimation(clipId, context) {
    this.bossAnimation = { clipId, startedTick: context.tick };
    emitZulrahVisual(context.tickEvents, {
      animations: [{ actorId: zulrahActorId, clipId, delayCycles: 0 }],
    });
  }

  // A spit to its next action: another spit comes sooner, but in a phase of spits alone, from clouds to eggs or back
  // (OBS (13), 3 of 3; 3 ticks in the phases that attack too, 7 of 7).
  spitCadence(kind) {
    const next = this.phaseActions[0]?.kind;
    if (next !== "venom" && next !== "snakeling") return spitToOtherTicks;
    return next !== kind && !this.getCurrentPhase().attacks ? spitToOtherTicks : cloudCadenceTicks;
  }

  finishShot(actor, context, cadence) {
    this.phaseState = "attacking";
    this.stateUntilTick = context.tick + animationTicks("shoot");
    scheduleNextActionTick(actor.combat, context.tick, cadence);
  }

  submergeBoss(actor, context) {
    this.phaseState = "submerging";
    this.stateUntilTick = context.tick + submergeDurationTicks;
    actor.untargetable = true;
    this.playBossAnimation("submerge", context);
    emitZulrahVisual(context.tickEvents, {
      zulrahSounds: [{ id: 2675 /* CACHE: dive */, range: 15, position: this.middle(actor) }],
    });
  }

  transitionToPhase(actor, nextIndex, context, { immediate = false } = {}) {
    const phases = zulrahRotations[this.rotation] ?? zulrahRotations[1];
    this.phaseIndex = nextIndex % phases.length;
    const phase = phases[this.phaseIndex];
    const nextType = formToNpcTypeId(phase.form);
    const pos = zulrahSpots[phase.spot] ?? zulrahCenterStart;

    actor.npcTypeId = nextType;
    actor.formulaStats = structuredClone(getMonsterFormulaStats(nextType));
    actor.position = [...pos];
    actor.previousPosition = [...pos];
    faceTile(actor, context.world.getPlayer()?.position);
    this.phaseAttackCount = 0;
    this.phaseActions = this.buildPhaseActions(phase);
    this.pendingMeleeTarget = null;
    this.meleeWindupEndTick = null;

    if (immediate) {
      this.phaseState = "active";
      actor.untargetable = false;
      actor.combat.nextActionTick = context.tick + 1;
    } else {
      this.phaseState = "emerging";
      this.stateUntilTick = context.tick + emergeDurationTicks;
      actor.untargetable = true;
      actor.combat.nextActionTick = context.tick + emergeDurationTicks;
      emitZulrahVisual(context.tickEvents, {
        zulrahSounds: [{ id: 2685 /* CACHE: rise */, range: 15, position: this.middle(actor) }],
      });
    }

    this.playBossAnimation("emerge", context);
  }

  tickBoss(actor, context) {
    const idle = { environmentalDamages: [] };
    const player = context.world.getPlayer();
    if (!actor.alive || !player.alive) return idle;

    if (this.spawnedSnakelingIds.length > 0) {
      this.spawnedSnakelingIds = this.spawnedSnakelingIds.filter((id) => context.world.getNpc(id)?.alive);
    }

    // Land any toxic clouds whose travel delay has elapsed.
    if (this.pendingClouds.length) {
      const landed = [];
      const remaining = [];
      for (const c of this.pendingClouds) {
        if (context.tick >= c.landTick) landed.push(c);
        else remaining.push(c);
      }
      this.pendingClouds = remaining;
      if (landed.length) {
        const graphics = [];
        for (const c of landed) {
          this.activeClouds.push({ x: c.x, y: c.y, expiresTick: context.tick + toxicCloudDurationTicks });
          graphics.push({
            spotAnimId: zulrahSpotIds.toxicCloud,
            target: { kind: "tile", position: [c.x, c.y] },
            height: 0,
            delayCycles: 0,
          });
        }
        if (this.toxicCloudsEnabled) {
          emitZulrahVisual(context.tickEvents, {
            graphics,
            zulrahSounds: landed.map((c) => ({ id: 790 /* OBS: venom cloud land */, range: 7, position: [c.x, c.y] })),
          });
        }
      }
    }

    const expiring = this.activeClouds.filter((c) => c.expiresTick <= context.tick);
    if (expiring.length && this.toxicCloudsEnabled) {
      emitZulrahVisual(context.tickEvents, {
        zulrahSounds: expiring.map((c) => ({ id: 795 /* OBS: venom cloud dissipate */, range: 7, position: [c.x, c.y] })),
      });
    }
    this.activeClouds = this.activeClouds.filter((c) => c.expiresTick > context.tick);
    if (this.toxicCloudsEnabled && this.activeClouds.length && context.tick % 4 === 0) {
      emitZulrahVisual(context.tickEvents, {
        graphics: this.activeClouds.map((c) => ({
          spotAnimId: zulrahSpotIds.toxicCloud,
          target: { kind: "tile", position: [c.x, c.y] },
          height: 0,
          delayCycles: 0,
        })),
      });
    }

    if (this.phaseState === "submerging") {
      if (context.tick >= this.stateUntilTick) {
        this.phaseState = "submerged";
        this.stateUntilTick = context.tick + submergedDurationTicks;
      }
      return idle;
    }

    if (this.phaseState === "submerged") {
      if (context.tick >= this.stateUntilTick) {
        const phases = zulrahRotations[this.rotation] ?? zulrahRotations[1];
        const nextIdx = this.phaseIndex + 1 >= phases.length ? 1 : this.phaseIndex + 1;
        this.transitionToPhase(actor, nextIdx, context);
      }
      return idle;
    }

    if (this.phaseState === "emerging") {
      // CACHE: the visible surface sequence ends before the existing first-action delay.
      actor.untargetable = context.tick < this.bossAnimation.startedTick + animationTicks(this.bossAnimation.clipId ?? "emerge");
      if (actor.untargetable) return idle;
      this.phaseState = "recovering";
      if (!this.phaseActions.length) this.phaseActions = this.buildPhaseActions(this.getCurrentPhase());
    }

    const phase = this.getCurrentPhase();

    // Complete Magma melee slam windup & impact (5806/5807 are full ~7-tick slam animations).
    if (this.pendingMeleeTarget && context.tick >= this.meleeWindupEndTick) {
      const [tx, ty] = this.pendingMeleeTarget;
      const [px, py] = player.position;
      this.pendingMeleeTarget = null;
      this.meleeWindupEndTick = null;
      this.phaseAttackCount += 1;
      this.phaseState = "recovering";
      const environmentalDamages = [];

      // Safe spots: tucked behind pillars when Zulrah is at the middle spot (OBS/WIKI).
      const isMiddleSpot = phase.spot === "CENTER" || phase.spot === "middle";
      const isBehindWestPillar = (px === 24 && py >= 62 && py <= 64) || (px === 25 && py === 62);
      const isBehindEastPillar = (px === 32 && py >= 62 && py <= 64) || (px === 31 && py === 62) || (px >= 32 && py >= 68);
      const safeBehindPillar = isMiddleSpot && (isBehindWestPillar || isBehindEastPillar);

      // WIKI Strategies: Tail slam hits 3x3 area around targeted tile; safe 2+ tiles away.
      const inTailArea = Math.max(Math.abs(px - tx), Math.abs(py - ty)) <= 1;

      if (inTailArea && !safeBehindPillar) {
        environmentalDamages.push({
          baseDamage: 20 + Math.floor(this.random() * 11), // WIKI Strategies: tail slam deals 20..30 damage.
          attackType: "typeless",
          source: "Zulrah (Melee)",
          playerPosition: [...player.position],
        });
        emitZulrahVisual(context.tickEvents, {
          graphics: [{ spotAnimId: zulrahSpotIds.stunned, target: buildActorVisualTarget(player), height: 100, delayCycles: 0 }],
        });
      }
      // Its recovery (slamTicks), then the next slam, a spit or its dive; after a slam a run took over under way, the
      // game's tick (takeover.js: its slam's nextAt; set by restore alone, so that a run not taken over
      // keeps the state it had).
      if (this.carriedSlamNextAt > context.tick) actor.combat.nextActionTick = this.carriedSlamNextAt;
      else {
        const recovery = slamTicks[this.bossAnimation.clipId] - meleeWindupTicks;
        scheduleNextActionTick(actor.combat, context.tick, recovery + (this.phaseActions[0]?.kind === "melee" ? 0 : slamToOtherTicks));
      }
      if (this.carriedSlamNextAt != null) this.carriedSlamNextAt = null;
      this.stateUntilTick = actor.combat.nextActionTick;
      return { environmentalDamages };
    }

    if (this.phaseState === "attacking" && !this.pendingMeleeTarget && context.tick >= this.stateUntilTick) {
      this.phaseState = "recovering";
    }
    if (this.pendingMeleeTarget || context.tick < actor.combat.nextActionTick) return idle;

    if (this.phaseState === "attacking" || this.phaseState === "recovering") {
      this.phaseState = "active";
    }

    if (!this.phaseActions.length) {
      this.submergeBoss(actor, context);
      return idle;
    }

    const action = this.phaseActions.shift();

    if (action.kind === "melee") {
      this.pendingMeleeTarget = [...player.position];
      this.meleeWindupEndTick = context.tick + meleeWindupTicks; // OBS: 5-tick windup between focus animation and slam damage
      this.phaseState = "attacking";
      faceTile(actor, this.pendingMeleeTarget);
      // OBS (13): a phase's first slam is always the same (10 of 10), its second either (4 and 5 of 9).
      const first = phase.firstSlam ?? "meleeAttack"; // inferred for the phases not recorded
      this.playBossAnimation(this.phaseAttackCount === 0 ? first : this.random() < 0.5 ? "meleeFocus" : "meleeAttack", context);
      return idle;
    }

    if (action.kind === "venom") {
      this.playBossAnimation("shoot", context);
      const avgX = action.volley.reduce((acc, [vx]) => acc + vx, 0) / action.volley.length;
      const avgY = action.volley.reduce((acc, [, vy]) => acc + vy, 0) / action.volley.length;
      faceTile(actor, [avgX, avgY]);
      const projectiles = [];
      action.volley.forEach(([x, y], n) => {
        this.pendingClouds.push({ x, y, landTick: context.tick + cloudTravelTicks[n] });
        projectiles.push({
          spotAnimId: zulrahSpotIds.toxicCloud,
          sourcePosition: [actor.position[0] + 2.5, actor.position[1] + 2.5],
          target: { kind: "tile", position: [x, y] },
          startDelayCycles: 0,
          endDelayCycles: cloudTravelTicks[n] * 30,
          slope: 16,
          startOffset: 0,
          startHeight: 43,
          endHeight: 0,
        });
      });
      emitZulrahVisual(context.tickEvents, {
        projectiles,
        zulrahSounds: [{ id: 796 /* OBS: venom spit launch */, range: 15, position: this.middle(actor) }],
      });
      this.finishShot(actor, context, this.spitCadence(action.kind));
      return idle;
    }

    if (action.kind === "snakeling") {
      this.playBossAnimation("shoot", context);
      const targetPos = action.spec?.position ?? action.spec;
      const targetTile = Array.isArray(targetPos) ? targetPos : [28, 60];
      faceTile(actor, targetTile);
      const specObj = Array.isArray(action.spec) ? { position: action.spec } : action.spec;
      this.pendingSnakelings.push({ ...specObj, position: targetTile, spawnAtTick: context.tick + eggTravelTicks });
      emitZulrahVisual(context.tickEvents, {
        projectiles: [
          {
            spotAnimId: zulrahSpotIds.snakelingSpawn,
            sourcePosition: [actor.position[0] + 2.5, actor.position[1] + 2.5],
            target: { kind: "tile", position: [...targetTile] },
            startDelayCycles: 0,
            endDelayCycles: eggTravelTicks * 30,
            slope: 16,
            startOffset: 0,
            startHeight: 43,
            endHeight: 0,
          },
        ],
        zulrahSounds: [{ id: 788 /* OBS: snakeling spit launch */, range: 15, position: this.middle(actor) }],
      });
      this.finishShot(actor, context, this.spitCadence(action.kind));
      return idle;
    }

    // Standard Ranged, Tanzanite (Mage/Range mix), or Jad alternating attacks.
    let isMagic = false;
    if (phase.pattern === "jad_range_first") {
      isMagic = this.phaseAttackCount % 2 === 1;
    } else if (phase.pattern === "jad_mage_first") {
      isMagic = this.phaseAttackCount % 2 === 0;
    } else if (phase.pattern === "mage") {
      // Tanzanite phase primarily uses Magic (~85%) with occasional Ranged (~15%) (OBS: 45/53 network attacks).
      isMagic = this.random() < 0.85;
    }

    const projectile = isMagic ? magicProjectile : rangedProjectile;
    const npcAttack = rollNpcAttack({
      attacker: actor,
      target: player,
      plan: {
        formulaStyle: isMagic ? "magic" : "ranged",
        damageType: isMagic ? "magic" : "range",
        attackKind: isMagic ? "magic_fire" : "range_arrow",
        maxHit: 41, // WIKI: Zulrah max hit is 41 for ranged and magic.
        projectile: projectile.timing,
        prayerCheckAt: "launch",
        sourceDeathPolicy: "cancel-before-impact",
      },
      random: context.random,
    });
    if (!npcAttack) return idle;

    if (npcAttack.baseDamage > 0) {
      npcAttack.applyPoison = venomVarpSeverity;
    }

    faceTile(actor, player.position);
    emitInfernoNpcAttack(context, {
      actor,
      target: player,
      clipId: "shoot",
      kind: isMagic ? "zulrah_magic" : "zulrah_ranged",
      impactDelayTicks: npcAttack.impactDelayTicks,
      projectiles: [buildNpcProjectileVisual(actor, player, projectile)],
    });
    this.bossAnimation = { clipId: "shoot", startedTick: context.tick };

    actor.combat.lastAttackTick = context.tick;
    this.phaseAttackCount += 1;

    this.finishShot(actor, context, attackSpeedTicks);

    return { environmentalDamages: [], npcAttacks: [npcAttack] };
  }

  resolveHazards(context, mechanics) {
    if (!(mechanics?.[zulrahToxicCloudsKey] ?? this.toxicCloudsEnabled)) return [];
    const player = context.world.getPlayer();
    if (!player?.alive || !this.activeClouds.length) return [];
    if (context.tick === this.lastCloudDamageTick) return [];

    const [px, py] = player.position;
    const inCloud = this.activeClouds.some(
      (c) => c.expiresTick > context.tick && Math.max(Math.abs(px - c.x), Math.abs(py - c.y)) <= 1,
    );
    if (!inCloud) return [];

    this.lastCloudDamageTick = context.tick;
    return [
      {
        baseDamage: 1 + Math.floor(this.random() * 4), // OBS (boulder-bros logs): Toxic clouds deal 1-4 venom damage per tick interval.
        attackType: "typeless",
        hitsplatType: "venom",
        source: "Toxic cloud",
        playerPosition: [...player.position],
        // WIKI Strategies: clouds deal damage every tick but do not envenom.
      },
    ];
  }

  processNpcTick(npc, context) {
    return this.definitions.tick(npc, { ...context, random: this.random });
  }

  processPostTick(context) {
    if (this.pendingSnakelings.length > 0 && this.outcome.phase === "active") {
      const graphics = [];
      const zulrahSounds = [];
      const remaining = [];
      const newlySpawnedIds = [];
      for (const spec of this.pendingSnakelings) {
        if ((spec.spawnAtTick ?? 0) > context.tick) {
          remaining.push(spec);
          continue;
        }
        this.snakelingCounter += 1;
        const id = `snakeling_${this.snakelingCounter}`;
        const specType = spec.type ?? (this.random() < 0.5 ? "magic" : "melee");
        this.spawnedSnakelingIds.push(id);
        newlySpawnedIds.push(id);
        context.spawnNpc(snakelingActor(id, specType, spec.position, context.tick, context.tick + snakelingFirstAttackTicks));
        graphics.push({
          spotAnimId: zulrahSpotIds.snakelingSpawn,
          target: { kind: "tile", position: [...spec.position] },
          height: 0,
          delayCycles: 0,
        });
        zulrahSounds.push({ id: 1930 /* OBS: snakeling land/hatch */, range: 7, position: [...spec.position] });
      }
      this.pendingSnakelings = remaining;
      if (graphics.length) {
        emitZulrahVisual(context.tickEvents, {
          graphics,
          zulrahSounds,
          animations: newlySpawnedIds.map((sid) => ({ actorId: sid, clipId: "spawn", delayCycles: 0 })),
        });
      }
    }

    if (this.outcome.phase === "resolving" && context.tick >= this.outcome.completionTick) {
      this.outcome = { ...this.outcome, phase: "victory" };
    }
    return [];
  }

  onNpcDefeated(defeat, context, completionOwnership) {
    if (defeat.npcId !== zulrahActorId || completionOwnership !== "encounter-owned") return;
    for (const id of this.spawnedSnakelingIds) {
      if (context?.world?.getNpc(id)?.alive) {
        context.despawnNpc(id);
      }
    }
    this.activeClouds = [];
    this.pendingClouds = [];
    emitZulrahVisual(context.tickEvents, {
      zulrahSounds: [{ id: 2675 /* CACHE: dive */, range: 15, position: zulrahSpots.CENTER }],
    });
    this.outcome = {
      phase: "resolving",
      decisiveTick: defeat.tick,
      completionTick: defeat.tick + ticksFromDefeatToVictory,
      primaryActorId: zulrahActorId,
      completionActorIds: [zulrahActorId],
    };
  }

  executeCommand(command, context) {
    if (command.encounter !== zulrahKind) return null;
    const boss = context.world.getNpc(zulrahActorId);
    if (!boss?.alive) return null;

    if (command.type === nextPhaseCommand.type) {
      const phases = zulrahRotations[this.rotation] ?? zulrahRotations[1];
      const nextIdx = this.phaseIndex + 1 >= phases.length ? 1 : this.phaseIndex + 1;
      this.transitionToPhase(boss, nextIdx, context, { immediate: true });
      return { gameEvents: [] };
    }
    if (command.type === resetRotationCommand.type) {
      this.activeClouds = [];
      this.pendingClouds = [];
      this.pendingSnakelings = [];
      for (const id of this.spawnedSnakelingIds) {
        if (context.world.getNpc(id)?.alive) context.despawnNpc(id);
      }
      this.spawnedSnakelingIds = [];
      this.transitionToPhase(boss, 0, context, { immediate: false });
      return { gameEvents: [] };
    }
    if (command.type === jumpToJadCommand.type) {
      const phases = zulrahRotations[this.rotation] ?? zulrahRotations[1];
      const jadIndex = phases.findIndex((p) => p.pattern.startsWith("jad_"));
      this.transitionToPhase(boss, jadIndex >= 0 ? jadIndex : 0, context, { immediate: true });
      return { gameEvents: [] };
    }
    return null;
  }

  getOutcome() {
    return this.outcome;
  }

  getSnapshot() {
    const phases = zulrahRotations[this.rotation] ?? zulrahRotations[1];
    const current = this.getCurrentPhase();
    const next = this.getNextPhase();
    return {
      kind: zulrahKind,
      state: {
        rotation: this.rotation,
        phaseIndex: this.phaseIndex,
        phaseCount: phases.length,
        phaseState: this.phaseState,
        bossAnimation: { ...this.bossAnimation },
        playerStunned: this.currentTick < this.stunnedUntilTick,
        stunnedUntilTick: this.stunnedUntilTick,
        form: current.form,
        pattern: current.pattern,
        hint: current.hint,
        safeTiles: current.safeTiles,
        nextForm: next.form,
        nextPattern: next.pattern,
        nextSafeTiles: next.safeTiles,
        nextHint: next.hint,
        meleeTargetTile: this.pendingMeleeTarget,
        pendingClouds: this.pendingClouds.map(({ x, y }) => [x, y]),
        activeClouds: this.activeClouds.map(({ x, y }) => [x, y]),
      },
      visuals: {},
    };
  }

  getNpcDamageSourceLabel(npcId) {
    return npcId === zulrahActorId ? "Zulrah" : "Snakeling";
  }
}

// How a run takes over a recorded fight (takeover.js): its numbers, handed to it.
export const zulrahTakeoverRules = {
  kind: zulrahKind,
  squares: zulrahMapSquareOffsets.map(({ dx, dy }) => ({ x: zulrahMapSquare.x + dx, y: zulrahMapSquare.y + dy })),
  ids: {
    forms: [zulrahNpcIds.serpentine, zulrahNpcIds.magma, zulrahNpcIds.tanzanite],
    snakelings: [zulrahNpcIds.snakelingMelee, zulrahNpcIds.snakelingMagic],
    snakelingMagic: zulrahNpcIds.snakelingMagic,
  },
  formIds: { serpentine: zulrahNpcIds.serpentine, magma: zulrahNpcIds.magma, tanzanite: zulrahNpcIds.tanzanite },
  seqs: {
    rise: zulrahSeqIds.initialRise,
    emerge: zulrahSeqIds.emerge,
    dive: zulrahSeqIds.submerge,
    shoot: zulrahSeqIds.shoot,
    slams: [zulrahSeqIds.meleeFocus, zulrahSeqIds.meleeAttack],
    snakelingAttack: 1741, // OBS: a snakeling's attack (spawn 2413, death 2408)
  },
  slamClips: { [zulrahSeqIds.meleeFocus]: "meleeFocus", [zulrahSeqIds.meleeAttack]: "meleeAttack" },
  spots: { ranged: zulrahSpotIds.rangedProjectile, magic: zulrahSpotIds.magicProjectile, cloud: zulrahSpotIds.toxicCloud, egg: zulrahSpotIds.snakelingSpawn },
  cloudLoc: zulrahLocIds.toxicCloud,
  // OBS 13 kills: the middle of its 5 tiles where it comes up, as the game draws it.
  drawnSpots: { CENTER: [28, 67], SOUTH: [28, 56], WEST: [18, 65], EAST: [38, 65] },
  rotations: zulrahRotations,
  actionsOf: (rotation, index) => zulrahPhaseActions(zulrahRotations[rotation][index]).map(({ kind }) => kind),
  hitpoints: getMonsterHitpoints(zulrahNpcIds.serpentine),
  snakelingHitpoints: getMonsterHitpoints(zulrahNpcIds.snakelingMelee),
  regenTicks: 6, // OBS 8 kills from their rise: its bar rises a hitpoint every 6 ticks or so once it is hurt (149 of 174 bars)
  firstSpitAfterRiseTicks: openerDelayTicks,
  firstActionAfterEmergeTicks: emergeDurationTicks,
  attackSpeed: attackSpeedTicks,
  spitSpeed: cloudCadenceTicks,
  spitToOtherTicks,
  slamTicks: { [zulrahSeqIds.meleeFocus]: slamTicks.meleeFocus, [zulrahSeqIds.meleeAttack]: slamTicks.meleeAttack },
  slamToOtherTicks,
  meleeWindupTicks,
  clipTicks: { initialRise: animationTicks("initialRise"), emerge: animationTicks("emerge") },
  submergeTicks: submergeDurationTicks,
  submergedTicks: submergedDurationTicks,
  cloudTicks: toxicCloudDurationTicks,
  snakelingAttackSpeed: 3, // WIKI, as snakelingNpc
  snakelingFirstAttackTicks,
};

export const zulrahDefinition = {
  kind: zulrahKind,
  factory: (options) => new ZulrahEncounter(options?.takeover),
  descriptor: {
    kind: zulrahKind,
    displayName: "Zulrah",
    description: "Zulrah's Shrine. Serpentine, Tanzanite and Magma forms across four rotations, venom clouds, coil spawns and the Jad phase.",
    mapSquare: zulrahMapSquare,
    mapSquareOffsets: zulrahMapSquareOffsets,
    playerStart,
    loadsMapLocs: true,
    isWorkInProgress: true,
    collision: { mode: "auto", seed: playerStart },
    victory: { title: "VICTORY", narrative: "ZULRAH DEFEATED", accent: "gold" },
    loadouts: zulrahLoadouts,
  },
  controls: {
    defaultMechanicsConfig: {
      [zulrahRotationKey]: "random",
      [zulrahTrainingOverlayKey]: false,
      [zulrahSnakelingsKey]: true,
      [zulrahToxicCloudsKey]: true,
    },
    mechanicsToggles: [
      {
        key: zulrahRotationKey,
        label: "Rotation",
        setup: true,
        wrap: true,
        choices: [
          { value: "random", label: "Random" },
          { value: "1", label: "R1 (Magma A)" },
          { value: "2", label: "R2 (Magma B)" },
          { value: "3", label: "R3 (Serp)" },
          { value: "4", label: "R4 (Tanza)" },
        ],
      },
      {
        key: zulrahTrainingOverlayKey,
        label: "Rotation & Safe-Tile Guide",
        group: "aid",
        default: false,
      },
      {
        key: zulrahSnakelingsKey,
        label: "Snakeling spawns",
      },
      {
        key: zulrahToxicCloudsKey,
        label: "Toxic clouds",
      },
    ],
    debugActions: [
      { command: nextPhaseCommand, label: "Next phase" },
      { command: jumpToJadCommand, label: "Jump to Jad phase" },
      { command: resetRotationCommand, label: "Restart rotation" },
    ],
  },
  // Taking over a recording of a fight of its (engine/recordingTakeover.js, takeover.js).
  recordingTakeover: {
    kindOf: (observation, asked) => zulrahKindOf(observation, asked, zulrahTakeoverRules),
    read: (observation, { toLocal, recording }) => readZulrahTakeover(observation, { toLocal, recording }, zulrahTakeoverRules),
  },
};

export { zulrahDefinition as definition };
export const order = 78;
