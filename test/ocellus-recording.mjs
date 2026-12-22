// Ocellus's fight written as the Outside plugin records one (Encounter Recorder's format 6), for
// test-ocellus-takeover.mjs. The simulator plays the fight, uninterrupted, and each tick is written down as the plugin
// would have, so that a run taken over from it can be held against what followed.
// Written here because recordings are game data, never committed.
import { npcTypeIds, seqIds, voidSeqs, curseSeqs, mapSquare, portalLocs, quadrants, censers, censerCorners, censerSeqs } from "../client/encounters/ocellus/ids.js";
import { counterClockwise, islandOf } from "../client/encounters/ocellus/voidGeometry.js";

const plane = 1;
const world = ([x, y]) => ({ x: x + mapSquare.x * 64, y: y + mapSquare.y * 64, p: plane });
const visualsOf = (engine) => engine.getLastTickEvents().filter((event) => event.type === "inferno_visual");
const seqs = { ...seqIds, ...voidSeqs, ...curseSeqs, break: seqIds.breakShield };
const bossId = "ocellus";

// The player's round of the room, 11 ticks a stop, while it is whole.
const stops = [[31, 47], [26, 44], [22, 38], [27, 34], [34, 33], [38, 38], [36, 43]];

/**
 * How the fight goes, for the fight and for the runs that take it over alike: Ocellus's hitpoints are the plan's on
 * every tick (`hitpoints(tick)`), his shield breaks on `broken`, a censer is used on `censer`, the Blade is hit on
 * `bladeHit` and he dies on `death`. Every draw of chance goes through `drawn(what, tick, draw)`. `from` is the run's
 * tick 0 in the fight's ticks. Returns the function that plays the fight's tick `t`.
 */
export function follow(engine, plan, drawn, from = 0) {
  const { encounter } = engine;
  const choose = encounter.choose.bind(encounter);
  encounter.choose = (what, draw) => drawn(what, encounter.now + from, () => choose(what, draw));
  const boss = () => engine.worldState.getNpc(bossId);
  const bossTurn = encounter.bossTurn.bind(encounter);
  encounter.bossTurn = (actor, context) => {
    const t = context.tick + from;
    if (t === plan.broken && actor.id === bossId) encounter.breakShield(actor, context);
    if (t === plan.censer) encounter.censers.use("southWest");
    if (t === plan.bladeHit) encounter.blade.stored += 60;
    if (t === plan.death) engine.handleDamageApplied(engine.combatSystem.applyDamage(engine.player(), actor, 5000, "melee", context.tick, {}));
    return bossTurn(actor, context);
  };
  const processPostTick = encounter.processPostTick.bind(encounter);
  encounter.processPostTick = (context) => {
    if (boss()?.alive) boss().vitals = { ...boss().vitals, hp: plan.hitpoints(context.tick + from) };
    return processPostTick(context);
  };
  return (t) => {
    const player = engine.player();
    const { obliterating, destroyed, split } = encounter.void;
    if (!split) return engine.advanceTick(stops[Math.floor(t / 11) % stops.length]);
    // On the islands: one stop on each, on to the next standing one 6 ticks after he charges to destroy it.
    const own = islandOf(player.position) ?? "northEast";
    let island = own;
    if (obliterating && encounter.now >= obliterating.startedAt + 6) {
      const after = [1, 2, 3].map((k) => counterClockwise[(counterClockwise.indexOf(obliterating.quadrant) + k) % 4]);
      island = after.find((name) => !destroyed.includes(name));
    }
    const { position, inward } = quadrants[island];
    const stop = [position[0] + 1 + 3 * inward[0], position[1] + 1 + (t % 40 < 20 ? 0 : inward[1])];
    if (island !== own) Object.assign(player, { position: [...stop], previousPosition: [...stop], movementPath: [] });
    engine.advanceTick(stop);
  };
}

/** What a tick of a run is, for holding one against another: `from` is the run's tick 0 in the other's ticks. */
export function stateOf(engine, from = 0) {
  const { encounter } = engine;
  const boss = engine.worldState.getNpc(bossId);
  const visuals = visualsOf(engine);
  const bossGraphics = visuals.flatMap(({ graphics }) => graphics);
  const { blade, bombs, censers: { usedAt, empowered } } = encounter;
  return {
    phase: encounter.phase,
    me: engine.player().position.join(),
    boss: boss?.alive ? `${boss.npcTypeId} ${boss.position} ${boss.vitals.hp}/${boss.vitals.maxHp} ${boss.untargetable ? "untargetable" : ""} ${boss.overheadPrayers ?? ""}` : "gone",
    launches: visuals.flatMap(({ animations }) => animations).filter(({ actorId }) => actorId === bossId).map(({ clipId }) => clipId).sort().join(),
    tiles: bossGraphics.filter(({ target }) => target.kind === "tile").map(({ spotAnimId, target }) => `${spotAnimId}:${target.position}`).sort().join(" "),
    stored: blade.stored,
    destroyed: encounter.void.destroyed.join(),
    bombs: bombs.bombs.map(({ kind, at }) => `${kind} ${at + from}`).sort().join(),
    censers: JSON.stringify([encounter.censers.corners, Object.entries(usedAt).map(([corner, tick]) => [corner, tick + from]), empowered && [empowered.kind, empowered.until + from]]),
    meter: encounter.meter,
    hits: engine.damageHistory.filter((hit) => hit.targetId === "player" && hit.tick === engine.currentTick).map(({ source }) => source ?? "attack").sort().join(),
  };
}

/** The fight as `engine` plays it by `plan`: { text, states: a stateOf per tick, draws: { what: { tick: draw } } }. The recording begins `landed` ticks before it. */
export function writeOcellusFight(engine, plan, { lastTick, landed }) {
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "The Fractured Archive", area: "The Fractured Archive", revision: 243, recorder: "outside" }];
  const line = (t, e, fields) => lines.push({ t, c: t * 30, e, ...fields });
  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 99], ["AGILITY", 70]]) line(0, "stat", { skill, xp: 0, level, boosted: level });
  line(0, "items", { which: "worn", items: [[-1, 0], [6570, 1], [-1, 0], [4151, 1]] });
  line(0, "items", { which: "inv", items: [[3024, 1]] });
  const draws = {};
  const play = follow(engine, plan, (what, tick, draw) => ((draws[what] ??= {})[tick] = draw()));
  const { encounter } = engine;
  const boss = engine.worldState.getNpc(bossId);
  const him = () => ({ k: "npc", i: 700, id: boss.npcTypeId });
  const bombWho = new Map();
  const me = { k: "me" };
  let goneAt = Infinity; // the game leaves the dead standing a few ticks
  const tickLine = (t) => line(t, "tick", {
    me: { who: me, ...world(engine.player().position), tile: world(engine.player().position), o: 0, a: -1, hpNow: 90, hpMax: 99, prayNow: 90, prayMax: 99, run: 10000, spec: 1000, prayers: [] },
    ui: { tab: 3, spellbook: 0, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: true },
    npcs: t < goneAt ? [{ who: him(), ...world(boss.position), tile: world(boss.position), o: 0, a: -1 }] : [],
    players: [],
  });
  line(0, "npc_spawn", { who: him(), ...world(boss.position), tile: world(boss.position), o: 0, a: -1 });
  for (const [corner, god] of Object.entries(encounter.censers.corners)) line(0, "obj", { id: censers[god].locId, ...world(censerCorners[corner]), kind: "game" });
  for (let t = 0; t < landed; t++) tickLine(t);
  const states = [stateOf(engine)];
  let shownHp = null, shownMeter = 0, shownLanes = null, stored = 0;
  for (let now = 0; now <= lastTick; now++) {
    const t = landed + now;
    if (now > 0) {
      play(now);
      states.push(stateOf(engine));
    }
    for (const event of now > 0 ? engine.getLastTickEvents() : []) {
      if (event.type === "inferno_visual") {
        for (const { actorId, clipId } of event.animations) if (actorId === bossId && seqs[clipId] !== undefined) line(t, "anim", { who: him(), a: seqs[clipId], o: 0 });
        for (const { spotAnimId, sourcePosition, target, endDelayCycles } of event.projectiles) if (target?.actorId === "player") line(t, "proj", { id: spotAnimId, to: me, start: world(sourcePosition.map(Math.floor)), startCycle: t * 30, endCycle: t * 30 + endDelayCycles });
        for (const { spotAnimId, target, delayCycles } of event.graphics) {
          if (target.kind === "tile") line(t, "gfx", { id: spotAnimId, start: t * 30 + delayCycles, ...world(target.position) });
          else if (target.actorId === bossId) line(t, "spot", { who: him(), spot: [{ id: spotAnimId, start: t * 30 + delayCycles }] });
        }
      } else if (event.type === "overhead_text") {
        line(t, "say", { who: him(), text: event.overheadText });
      } else if (event.type === "game_message") {
        line(t, "chat", { type: "GAMEMESSAGE", text: event.segments.map(({ text }) => text).join("") });
      }
    }
    // A set's portals open on the borders as it is telegraphed.
    const { next } = encounter.blade;
    if (next && next.lanes !== shownLanes) {
      shownLanes = next.lanes;
      for (const { tile } of next.lanes) line(t, "obj", { id: portalLocs.open, ...world(tile), kind: "game" });
    }
    const { vine } = encounter.void;
    // The game's vine stands on the player's tile.
    for (const { id, kind } of [...encounter.bombs.bombs, ...(vine ? [vine] : [])]) {
      const npc = engine.worldState.getNpc(id);
      if (!npc || bombWho.has(id)) continue;
      bombWho.set(id, { who: { k: "npc", i: 800 + bombWho.size, id: npc.npcTypeId }, position: kind ? npc.position : engine.player().position });
      const { who, position } = bombWho.get(id);
      line(t, "npc_spawn", { who, ...world(position), tile: world(position), o: 0, a: -1 });
    }
    for (const [id, bomb] of bombWho) {
      if (bomb.isGone || encounter.bombs.bombs.some((each) => each.id === id) || vine?.id === id) continue;
      bomb.isGone = true;
      line(t, "npc_gone", { who: bomb.who, ...world(bomb.position) });
    }
    for (const { locId, tile, from } of encounter.void.ground) if (from === now) line(t, "obj", { id: locId, ...world(tile), kind: "game" });
    if (t === landed + plan.censer) line(t, "obj_anim", { id: censers[encounter.censers.corners.southWest].locId, anim: censerSeqs.used, ...world(censerCorners.southWest), kind: "game" });
    if (encounter.blade.stored > stored) line(t, "hit", { who: { k: "npc", i: 701, id: npcTypeIds.blade }, type: 16, amount: encounter.blade.stored - stored });
    stored = encounter.blade.stored;
    if (`${boss.vitals.hp}/${boss.vitals.maxHp}` !== shownHp) {
      shownHp = `${boss.vitals.hp}/${boss.vitals.maxHp}`;
      line(t, "var", { varp: 1682, varbit: 6099, value: boss.vitals.hp });
      line(t, "var", { varp: 1682, varbit: 6100, value: boss.vitals.maxHp });
    }
    if (encounter.meter !== shownMeter) line(t, "var", { varp: 4900, varbit: 16570, value: (shownMeter = encounter.meter) });
    for (const hit of engine.damageHistory) if (hit.tick === now && hit.targetId === "player") line(t, "hit", { who: me, type: hit.effectiveDamage > 0 ? 16 : 12, amount: hit.effectiveDamage });
    if (goneAt === Infinity && !boss.alive) {
      goneAt = t + 5;
      line(t, "death", { who: him() });
    }
    tickLine(t);
  }
  return { text: lines.map((each) => JSON.stringify(each)).join("\n"), states, draws };
}
