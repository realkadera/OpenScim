// A run that takes over a recorded fight of Ocellus (takeover.js). What he does next hangs on tasks set many ticks
// before, so the run catches up with the recording: before its first tick it plays his part from `from` (the last point
// where his state is known whole: as he sets off, as a phase begins, as he destroys a quadrant) to tick 0 by the
// encounter's own rules, the player where the recording had them, his hitpoints and his tile the recording's, and what
// he draws by chance what the game drew (`cues`, asked for by encounter.choose). Nobody sees or hears it, and nothing
// in it hurts anyone.
//
// `takeover`, every tick the run's (0 is the tick taken over):
//   { stage: "start" | "travel" | "blade" | "void" | "island", from, startedAt, playerStart,
//     state               what the encounter holds as the stage begins (resume, below)
//     track               a tick each from `from` - 1 to 0: [player's tile, hitpoints, overhead up, Ocellus's tile,
//                         his hitpoints, whether the player has spent their healing charges, the
//                         counter of his heals from unblocked cracks]
//     cues                { what: { tick: the game's draw } }
//     order, bombs        the void bombs' types by quadrant, null where none showed, and those that stand
//     vine                the Void Vine that holds the player: { at, hp }, or null
//     end                 what the recording says at tick 0 itself, over what the catching up came to
//     hits }              what was on its way to the player: { tick, damage, source }
import { npcTypeIds } from "./ids.js";

// What happened on no other tick than the recording's.
const certain = ["charge", "obliterate"];

export function rehearse(encounter, boss, takeover) {
  const { from, track, cues } = takeover;
  const actors = new Map([[boss.id, boss]]);
  const player = { id: "player", alive: true, position: null, previousPosition: null, vitals: { hp: 1, maxHp: 99 }, activePrayer: null, stats: {}, specialAttack: { energy: 0 }, prayerState: { points: 0, maxPoints: 0 }, attackTarget: null };
  const silent = { emit() {} };
  const contextOf = (tick) => ({
    tick, tickEvents: silent, playerPos: player.position,
    world: { actors, getPlayer: () => player, getNpc: (id) => actors.get(id) },
    spawnNpc: (actor) => actors.set(actor.id, actor),
    despawnNpc: (id) => actors.delete(id),
    teleportPlayer() {}, setProtectionPrayer() {}, grantNextAttackSpeedup() {},
  });
  Object.defineProperty(encounter, "rehearsal", {
    configurable: true,
    value: { cue: (what) => (certain.includes(what) ? Boolean(cues[what]?.[encounter.now]) : cues[what]?.[encounter.now]) },
  });
  resume(encounter, boss, takeover, contextOf(from));
  for (let tick = from; tick <= 0; tick++) {
    const [tile, hp, isPraying, , bossHp, areChargesSpent] = track[tick - from];
    Object.assign(player, { position: [...tile], previousPosition: [...tile], activePrayer: isPraying ? "overhead" : null });
    player.vitals.hp = hp;
    if (bossHp !== null) boss.vitals = { ...boss.vitals, hp: bossHp };
    if (areChargesSpent) encounter.healingCharges = 0;
    encounter.meter = track[tick - from][6]; // the tick before's: a release goes by it, and spends of it
    const context = contextOf(tick);
    encounter.resolveHazards(context);
    encounter.bossTurn(boss, context);
    if (cues.shieldBroken?.[tick]) encounter.breakShield(boss, context);
    const bossTile = track[tick - from + 1][3];
    if (bossTile) Object.assign(boss, { previousPosition: [...boss.position], position: [...bossTile] });
    encounter.processPostTick(context);
  }
  delete encounter.rehearsal;
  // (The simulator's vine stands beside the player it holds, the game's on their tile.)
  const vineTile = takeover.vine && encounter.void.vineTile(contextOf(0));
  if (vineTile) encounter.void.growVine(contextOf(0), vineTile, takeover.vine.at, takeover.vine.hp);
  delete encounter.context;
  delete encounter.world;
  finish(encounter, boss, takeover, (actor) => actors.set(actor.id, actor));
  boss.previousPosition = [...boss.position];
  return [...actors.values()].filter((actor) => actor !== boss);
}

// The encounter as the stage begins, on the tick before its first.
function resume(encounter, boss, { stage, from, startedAt, order, state }, context) {
  encounter.now = from;
  const others = encounter.bombs.order.filter((kind) => !order.includes(kind));
  encounter.bombs.order = order.map((kind) => kind ?? others.shift());
  if (stage === "start") {
    if (from <= 0) encounter.later(0, (ctx) => encounter.start(boss, ctx)); // else his line is still to come
    return;
  }
  encounter.startPhase = "phase1";
  Object.assign(encounter, { startedAt, ...state.encounter });
  boss.untargetable = false;
  if (state.bossTile) Object.assign(boss, { position: [...state.bossTile], previousPosition: [...state.bossTile] });
  if (stage === "travel") {
    boss.npcTypeId = npcTypeIds.phase1;
    encounter.later(0, (ctx) => encounter.setOff(ctx));
    return;
  }
  encounter.shieldBroken = true;
  boss.untargetable = true;
  boss.npcTypeId = npcTypeIds.phase2;
  boss.vitals = { hp: state.maxHp, maxHp: state.maxHp };
  if (stage === "blade") {
    encounter.phase = "blade";
    encounter.later(0, (ctx) => encounter.blade.start(ctx));
  } else if (stage === "void") {
    encounter.later(0, (ctx) => encounter.endPhaseTwo(ctx));
  } else {
    encounter.phase = "void";
    boss.npcTypeId = npcTypeIds.phase3;
    boss.untargetable = false;
    encounter.void.resume(state.void, boss);
    encounter.void.updateArena();
  }
}

function finish(encounter, boss, { end, bombs, hits }, spawnNpc) {
  if (end.bossHp !== null) boss.vitals = { ...boss.vitals, hp: end.bossHp };
  if (end.lastStyle) encounter.lastStyle = end.lastStyle;
  encounter.meter = end.meter;
  encounter.blade.stored = end.stored;
  encounter.blade.spentClick = null;
  Object.assign(encounter.censers, { corners: { ...encounter.censers.corners, ...end.censers.corners }, usedAt: { ...end.censers.usedAt }, empowered: end.censers.empowered });
  encounter.bombs.restore(bombs, spawnNpc);
  for (const { tick, damage, source } of hits) encounter.later(tick, () => encounter.hurt(source, [damage, damage]), true);
  encounter.syncShieldBar(boss);
}
