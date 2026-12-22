// An awakened kill of Duke Sucellus written as the Outside plugin records one (Encounter Recorder's format 6), for
// test-duke-sucellus-awakened-takeover.mjs. No awakened kill has been recorded in the game yet: the simulator plays
// this one through, uninterrupted, and each tick is written down as the plugin would have, so that a run taken over
// from it can be held against what followed. Written here because recordings are game data, never committed.
//
//   1        he is roused; awake on 3
//   30       1,103 hitpoints left (65%): four spits of gas a volley, and bile after some
//   200      540 left (32%): the Orb of Darkness from then on
// The player walks between tiles of the row before him, which the orb rolls along, and tiles south of it.
import { bossActorId, dukeAwakenedKind, dukeMapSquare, ids, orbActorId, seqs, spots } from "../client/encounters/duke-sucellus/encounter.js";

export const lastTick = 330;
const maxHp = 1697;
/** What the player takes off him: tick -> amount. */
export const hurtAt = new Map([[30, maxHp - 1103], [200, 1103 - 540]]);
const stops = [[31, 51], [31, 47], [35, 51], [31, 51], [28, 48], [28, 51]];
/** The tile the player is told to walk to on `t`. */
export const targetAt = (t) => stops[Math.floor(t / 7) % stops.length];
const world = ([x, y]) => ({ x: x + dukeMapSquare.x * 64, y: y + dukeMapSquare.y * 64, p: 0 });
const barOf = (hp) => (hp <= 0 ? 0 : 1 + Math.floor((159 * hp) / maxHp));
export const visualsOf = (tickEvents) => tickEvents.filter((event) => event.type === "inferno_visual");

/** What a tick of a run is, for holding one against another: `from` is the run's tick 0 in the other's ticks. */
export function stateOf(engine, from = 0) {
  const { state } = engine.encounter.getSnapshot({ world: engine.worldState });
  const at = (tick) => (tick == null ? tick : tick + from);
  const now = engine.currentTick;
  const boss = engine.worldState.actors.get(bossActorId);
  const hits = (source) => engine.damageHistory.some((hit) => hit.source === source && hit.tick === now);
  return {
    me: [...engine.player().position],
    orbTile: engine.worldState.actors.get(orbActorId)?.position.slice() ?? null,
    orb: state.orb && { warnTick: at(state.orb.warnTick), fromX: state.orb.fromX, pass: state.orb.pass && { ...state.orb.pass, start: at(state.orb.pass.start) } },
    orbWarned: visualsOf(engine.getLastTickEvents()).flatMap(({ graphics }) => graphics ?? []).filter(({ spotAnimId }) => spotAnimId === spots.orbWarning).map(({ target }) => target.position),
    orbHits: hits("Orb of Darkness"),
    bile: state.bile && { tick: at(state.bile.tick), landed: at(state.bile.landed) },
    pools: state.pools.map(String).sort(),
    bileHits: hits("Duke Sucellus' bile"),
    gas: state.gas.map((cloud) => ({ ...cloud, riseTick: at(cloud.riseTick), hurtFrom: at(cloud.hurtFrom), endTick: at(cloud.endTick) })),
    nextAction: at(boss.combat.nextActionTick),
  };
}

/**
 * The kill, played by `engine` (an awakened one not begun, the player in the room): { text, states: a stateOf per
 * tick }. `until` ends the recording there; `joinedAt` begins it there, the kill under way; `poolLines` false leaves
 * the bile's pools out of it.
 */
export function writeAwakenedDukeFight(engine, { until = lastTick, joinedAt = 0, poolLines = true } = {}) {
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "Duke Sucellus", revision: 243, recorder: "outside", area: "Duke Sucellus" }];
  const line = (t, e, fields) => t >= joinedAt && t <= until && lines.push({ t: t - joinedAt, c: (t - joinedAt) * 30, e, ...fields });
  const states = [stateOf(engine)];
  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 77], ["AGILITY", 70]])
    line(joinedAt, "stat", { skill, xp: 0, level, boosted: level });
  line(joinedAt, "items", { which: "worn", items: [[-1, 0], [-1, 0], [-1, 0], [4151, 1]] });
  line(joinedAt, "items", { which: "inv", items: [[385, 1], [385, 1]] });
  const boss = engine.worldState.actors.get(bossActorId);
  const { encounter } = engine;
  let passes = 0, pools = new Set();
  for (let t = 0; t <= lastTick; t++) {
    const id = encounter.wakeTick !== null && t >= encounter.wakeTick ? ids.boss : ids.asleep;
    const who = { k: "npc", i: 900, id };
    if (t > 0) {
      engine.advanceTick(targetAt(t));
      if (t === 1) encounter.rouse(boss, t);
      states.push(stateOf(engine));
      if (t === encounter.wakeTick) line(t, "npc_changed", { who, from: ids.asleep });
      for (const event of engine.getLastTickEvents()) {
        if (event.type === "game_message") line(t, "chat", { type: "GAMEMESSAGE", text: "@mes_hl_red@" + event.segments.map(({ text }) => text).join("") });
        if (event.type !== "inferno_visual") continue;
        if (event.poisonFelt) line(t, "chat", { type: "GAMEMESSAGE", text: "Duke is waking up." });
        if (event.gazeAvoided) line(t, "chat", { type: "SPAM", text: "You manage to avoid Duke Sucellus' gaze." });
        for (const { actorId, clipId } of event.animations ?? []) if (actorId === bossActorId) line(t, "anim", { who, a: seqs[clipId], o: 0 });
        for (const { spotAnimId, target } of event.projectiles ?? [])
          line(t, "proj", { id: spotAnimId, ...(target.kind === "tile" ? {} : { to: { k: "me" } }), start: world([31, 53]), target: world(target.position), startCycle: t * 30, endCycle: t * 30 + 90 });
        for (const { spotAnimId, target } of event.graphics ?? []) if (target.kind === "tile") line(t, "gfx", { id: spotAnimId, start: t * 30, ...world(target.position) });
      }
      for (const hit of engine.damageHistory.filter((each) => each.tick === t && each.source !== "player")) line(t, "hit", { who: { k: "me" }, type: 16, amount: hit.effectiveDamage ?? 0 });
      if (hurtAt.has(t)) {
        boss.vitals.hp -= hurtAt.get(t);
        line(t, "hit", { who, type: 16, amount: hurtAt.get(t) });
      }
    }
    const { orbTile, orb, me } = states[t];
    if (orb?.pass?.start === t) passes++;
    const orbWho = { k: "npc", i: 950 + passes, id: ids.orb };
    if (orb?.pass?.start === t) line(t, "npc_spawn", { who: orbWho, ...world(orbTile), tile: world(orbTile), o: 0, a: -1 });
    const standing = new Set(states[t].pools);
    const tileOf = (text) => world(text.split(",").map(Number));
    if (poolLines) {
      for (const tile of standing) if (!pools.has(tile)) line(t, "obj", { id: ids.biles, ...tileOf(tile), kind: "game" });
      for (const tile of pools) if (!standing.has(tile)) line(t, "obj_gone", { id: ids.biles, ...tileOf(tile), kind: "game" });
    }
    pools = standing;
    if (t === joinedAt && t > 0) line(t, "npc_spawn", { who, ...world([31, 55]), tile: world([28, 52]), o: 0, a: -1, init: true });
    line(t, "tick", {
      me: { who: { k: "me" }, ...world(me), tile: world(me), o: 0, a: -1, hpNow: 90, hpMax: 99, prayNow: 70, prayMax: 77, run: 10000, spec: 1000, prayers: [] },
      ui: { tab: 3, spellbook: 0, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: true },
      npcs: [
        { who, ...world([31, 55]), tile: world([28, 52]), o: 0, a: -1, ...(id === ids.boss ? { hp: [barOf(boss.vitals.hp), 160] } : {}) },
        ...(orbTile ? [{ who: orbWho, ...world(orbTile), tile: world(orbTile), o: 0, a: -1 }] : []),
      ],
      players: [],
    });
  }
  return { text: lines.map((each) => JSON.stringify(each)).join("\n"), states };
}
