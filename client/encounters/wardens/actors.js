import { getMonsterFormulaStats, getMonsterHitpoints } from "../../engine/monsterStats.js";
import { defineNpc, NpcDefinitionRegistry } from "../shared/npcDefinitions.js";
import { getNpcPursuitMoves, isArenaFootprintWalkable } from "../shared/npcMovement.js";
import { findNpcRouteToMeleeRange, isTileInFootprint } from "../shared/npcRoutes.js";
import { canNpcActAtTick, isNpcHeldInPlace } from "../../engine/npcState.js";
import { isNpcInAttackRange } from "../shared/npcAttack.js";
import { emitInfernoVisual } from "../inferno/events.js";
import { soloHp } from "./combatRules.js";
import { key } from "./floor.js";

// CACHE, TABLE: IDs, footprints and idle sequences. OBS: 11751, 11753 and
// 11762 also appear in all three Outside clears in the local replay index.
export const ids = {
  obelisk: 11751,
  broken: 11752,
  skull: 11772,
  spent: 11773,
  packet: 11769, // OBS the energy that runs down the troughs
  west: {
    statue: 11748,
    shield: [11753, 11754],
    down: 11755,
    core: 11771, // OBS Elidinis in all eight Outside recordings
    final: 11761,
    channel: 11763,
    phantoms: [11777, 11776],
  },
  east: {
    statue: 11749,
    shield: [11756, 11757],
    down: 11758,
    core: 11770, // WIKI Core, Tumeken variant
    final: 11762,
    channel: 11764,
    phantoms: [11774, 11775],
  },
};
export const other = (side) => (side === "east" ? "west" : "east");
export const name = (side) => (side === "east" ? "Tumeken" : "Elidinis");
// OBS region 15184. Active shield positions are the first stops after
// walking five tiles toward the obelisk. East approach inferred by symmetry.
export const statues = { west: [16, 32], east: [44, 32] };
export const obeliskTile = [31, 33],
  finalTile = [30, 32], // OBS southwest tile
  starts = { west: [21, 32], east: [39, 32] };
export const playerStart = [34, 31],
  finalStart = [31, 40];

function approach(actor, side) {
  const [x, y] = actor.position;
  const step = Math.sign(starts[side][0] - x);
  return step ? [{ npcId: actor.id, path: [[x + step, y]] }] : [];
}

// Inferred solo pursuit. Search using the entire CACHE footprint,
// so approaching the far side of the pillar cannot pin Tumeken against
// its corner. The shared search checks both edges of diagonal steps.
export function pursueTumeken(actor, context) {
  const player = context.world.getPlayer();
  if (
    !player?.alive ||
    !canNpcActAtTick(actor, context.tick) ||
    actor.spawnTick > context.tick ||
    isNpcHeldInPlace(actor, player, context.tick) ||
    isNpcInAttackRange(actor, player, 1)
  )
    return [];
  if (isTileInFootprint(actor.position, actor.size, player.position)) return getNpcPursuitMoves(actor, context);
  const path = findNpcRouteToMeleeRange({
    source: actor.position,
    destination: player.position,
    size: actor.size,
    canOccupy: isArenaFootprintWalkable,
    moveNear: false,
  });
  // OBS one tile per tick on approach. Pursuit speed inferred.
  return path.kind === "exact" && path.steps.length ? [{ npcId: actor.id, path: [path.steps[0]] }] : [];
}

const definition = defineNpc({
  id: "wardens",
  move: ({ actor, context, config }) => {
    // The packet's tile was set in the hazards (attacks.js, charge).
    if (actor.id.startsWith("packet-")) {
      const packet = config.feed[actor.id.split("-")[1]].packets.find((p) => p.id === actor.id);
      return packet && key(packet.tile) !== key(actor.position) ? [{ npcId: actor.id, path: [packet.tile] }] : [];
    }
    // OBS Outside 0BroP9WsrWeD8xn5aRj1Lg ticks 2297–2301. The
    // Warden walks straight out of the alcove before any pursuit.
    // The opposite route is mirrored by inference.
    if (config.phase === "waking" && actor.id === config.side && context.tick >= config.deadline - 1)
      return approach(actor, config.side);
    if (actor.id !== "shield" || config.phase !== "shield" || actor.untargetable) return [];
    if (config.approaching) {
      const step = approach(actor, config.side);
      if (step.length) return step;
      config.approaching = false;
    }
    return config.side === "east" ? pursueTumeken(actor, context) : getNpcPursuitMoves(actor, context);
  },
  tick: () => ({ environmentalDamages: [] }),
});
export function registry(fight) {
  return new NpcDefinitionRegistry([definition.register(fight)]);
}
export function actor(
  id,
  npcTypeId,
  position,
  { hp, maximum = hp, role = "minion", size = 5, range = 0, decor = false, raid = 0 } = {},
) {
  // TABLE the default row for both restored IDs is Enraged. Start on
  // Damaged until the last stand explicitly resets Defence.
  const stats =
    getMonsterFormulaStats(npcTypeId, id === "restored" ? "Damaged" : undefined) ??
    getMonsterFormulaStats(ids.obelisk);
  if (id === "core" || id.startsWith("skull-")) {
    // WIKI melee always deals its maximum to the core and reverses solo siphons.
    stats.alwaysMaximumPlayerHitStyles = ["melee"];
    stats.alwaysAccuratePlayerHit = true;
  }
  if (id === "shield") stats.alwaysAccuratePlayerHit = true; // WIKI
  // WIKI the engine scales defence rolls without changing drainable levels.
  if (raid) stats.toaRaidLevel = raid;
  const base = soloHp(getMonsterHitpoints(npcTypeId) ?? 1, raid); // TABLE
  return definition.createActor(
    {
      id,
      kind: "npc",
      role,
      npcTypeId,
      archetypeId: id,
      size,
      alive: true,
      position: [...position],
      previousPosition: [...position],
      facing: id === "restored" ? 1024 : position[0] < 29 ? 1536 : position[0] > 35 ? 512 : 0, // CACHE orientations, inferred initial directions
      history: new Map(),
      passThruNpcs: true,
      blocksNpcMovement: false,
      untargetable: decor,
      formulaStats: stats,
      vitals: { hp: hp ?? base, maxHp: maximum ?? base },
      combat: {
        attackSpeed: 7,
        attackRange: range,
        attackStyle: "magic",
        targetId: range ? "player" : null,
        nextActionTick: 0,
        lastAttackTick: null,
        animations: { attack: null, defend: null, death: null, idle: null, walk: null },
      },
    },
    {},
  );
}
export function initial(raid = 0) {
  return [
    actor("obelisk", ids.obelisk, obeliskTile, { role: "boss", size: 3, raid }),
    ...["east", "west"].map((s) => actor(s, ids[s].statue, statues[s], { decor: true })),
  ];
}

export function cue(ctx, source, clipId, spotAnimId, delay = 0, target = ctx.world.getPlayer()) {
  const npc = ctx.world.getNpc(source);
  if (!npc) return;
  // OBS 0BroP9WsrWeD8xn5aRj1Lg and Y3k7Kc7xmn5NN4hLyC94WQ.
  // CACHE thirty client cycles per tick. The alternate route is inferred.
  const returning = source === "core" && spotAnimId === 2240;
  const path = returning
    ? [80, 250, 20, 64, 60]
    : {
        // OBS 0BroP9WsrWeD8xn5aRj1Lg, earlier rooms. Inferred for the phantoms.
        1481: [700, 1000, 50, 0, 39],
        2255: [404, 138, 12, 32, 0],
        2253: [404, 138, 12, 32, 0],
        2237: [350, 80, 40, 64, 30],
        2238: [350, 80, 40, 64, 30],
        2224: [400, 100, 12, 128, 0],
        2241: [400, 100, 12, 128, 0],
        2204: [400, 100, 12, 64, 0],
        2206: [400, 100, 12, 64, 0],
        2208: [400, 100, 12, 64, 0],
        2210: [400, 40, 12, 64, 0],
        2225: [400, 15, 40, 64, 23],
        2240: [380, 50, 127, 124, 0],
      }[spotAnimId];
  const animations = clipId ? [{ actorId: source, clipId, delayCycles: 0 }] : [];
  const projectiles = spotAnimId
    ? [
        {
          spotAnimId,
          sourcePosition: npc.position.map((n) => n + Math.floor(npc.size / 2)),
          target: Array.isArray(target)
            ? { kind: "tile", position: [...target] }
            : { kind: "actor", actorId: target.id, size: target.size, position: [...target.position] },
          startDelayCycles: path[4],
          endDelayCycles: delay * 30,
          slope: path[2],
          startOffset: path[3],
          startHeight: path[0],
          endHeight: path[1],
        },
      ]
    : [];
  emitInfernoVisual(ctx.tickEvents, { animations, projectiles, graphics: [] });
}
// OBS 0BroP9WsrWeD8xn5aRj1Lg, 9626 followed by a pot and then a
// player-targeted fragment. Use the first ranged fragment for solo.
export function spit(ctx, style) {
  const player = ctx.world.getPlayer();
  const magic = style === "magic";
  emitInfernoVisual(ctx.tickEvents, {
    animations: [{ actorId: "Zebak", clipId: "spit", delayCycles: 0 }],
    projectiles: [
      {
        spotAnimId: magic ? 2177 : 2179,
        sourcePosition: [39, 36],
        target: { kind: "tile", position: [37, 39] },
        startDelayCycles: 30,
        endDelayCycles: 120,
        slope: 20,
        startOffset: 0,
        startHeight: 200,
        endHeight: 500,
      },
      {
        spotAnimId: magic ? 2181 : 2187,
        sourcePosition: [37, 39],
        target: { kind: "actor", actorId: player.id, size: player.size, position: [...player.position] },
        startDelayCycles: 120,
        endDelayCycles: 210,
        slope: 127,
        startOffset: 0,
        startHeight: 500,
        endHeight: 90,
      },
    ],
    graphics: [],
  });
}
export function say(ctx, actorId, overheadText) {
  ctx.tickEvents.emit({
    type: "overhead_text",
    anchor: { kind: "actor", actorId },
    overheadText,
    overheadCycle: 4,
  }); // inferred duration
}
