// Sol Heredit's fight written as the Outside plugin records one (Encounter Recorder's format 6), for
// test-sol-heredit-takeover.mjs. The simulator plays the fight, uninterrupted, and each tick is written down as the
// plugin would have, so that a run taken over from it can be held against what followed.
// Written here because recordings are game data, never committed.
import { moltenSandLocId } from "../client/encounters/colosseum/constants.js";
import { colosseumSeqIds, colosseumSpotAnimIds, solHereditActorId, solMapSquare } from "../client/encounters/sol-heredit/constants.js";

const varbits = { solarflare: 9797, volatility: 9799, doom: 10681, relentless: 9798 };
const world = ([x, y]) => ({ x: x + solMapSquare.x * 64, y: y + solMapSquare.y * 64, p: 0 });
const visualsOf = (engine) => engine.getLastTickEvents().filter((event) => event.type === "colosseum_visual");
const seqs = { spear: "spearTelegraph", shield: "shieldTelegraph", grapple: "grappleTelegraph", triple: "tripleLong", tripleShort: "tripleShort", death: "death" };
const warbanderId = "sol_quartet_warbander";
const isBesideSol = (npc) => /^sol_(crystal|solarflare|quartet)/.test(npc.id);

/** What the player does on tick `t` of the fight: round Sol, a click on the slot a grapple is of on its last tick. */
const stops = [[36, 38], [36, 39], [33, 35], [30, 38], [30, 37], [33, 41]];
export function playTick(engine, t) {
  const grapple = engine.encounter.boss?.state.grapple.pending;
  if (grapple && engine.currentTick + 1 === grapple.startTick + 4) engine.pendingEquipmentSlotClicks.push(grapple.target.slot);
  engine.advanceTick(stops[Math.floor(t / 11) % stops.length]);
}

/** Has Sol lose hitpoints as the fight goes: `hurts` is [[tick, amount]]; `from` is the run's tick 0 in the fight's. */
export function hurtSol(engine, hurts, from = 0) {
  const { encounter } = engine;
  const completeNpcBand = encounter.completeNpcBand.bind(encounter);
  encounter.completeNpcBand = (context, mechanics) => {
    for (const [tick, amount] of hurts) {
      if (tick === context.tick + from && encounter.boss.alive) engine.handleDamageApplied(engine.combatSystem.applyDamage(engine.player(), encounter.boss, amount, "melee", context.tick, {}));
    }
    return completeNpcBand(context, mechanics);
  };
}

/** What a tick of a run is, for holding one against another: `from` is the run's tick 0 in the other's ticks. */
export function stateOf(engine, from = 0) {
  const { encounter } = engine;
  const boss = engine.worldState.getNpc(solHereditActorId);
  const { grapple, scheduler, guaranteedMaxHitUntilTick } = encounter.boss.state;
  const clips = visualsOf(engine).flatMap(({ animations }) => animations).filter(({ clipId }) => clipId !== "spawn" && clipId !== "despawn");
  return {
    phase: encounter.phase,
    me: [...engine.player().position].join(),
    boss: boss?.alive ? `${boss.position} ${boss.vitals.hp}` : "gone",
    launch: clips.find(({ actorId }) => actorId === solHereditActorId)?.clipId ?? null,
    regulars: scheduler.regularsSinceSpecial,
    grapple: grapple.pending ? `${grapple.pending.target.slot} ${grapple.pending.startTick + from}` : null,
    owed: guaranteedMaxHitUntilTick === null || guaranteedMaxHitUntilTick < engine.currentTick ? null : guaranteedMaxHitUntilTick + from,
    crystals: [...new Set(clips.filter(({ actorId }) => actorId.startsWith("sol_crystal")).map(({ clipId }) => clipId))].join(),
    beside: engine.worldState.getNpcs().filter(isBesideSol).map((npc) => `${npc.id} ${npc.position}`).sort(),
    ground: visualsOf(engine).flatMap(({ graphics }) => graphics).filter(({ spotAnimId }) => colosseumSpotAnimIds.solMelee.includes(spotAnimId)).map(({ position }) => position.join()).sort().join(" "),
    hits: engine.damageHistory.filter((hit) => hit.targetId === "player" && hit.tick === engine.currentTick && hit.source !== "SolMoltenSand").map(({ source }) => source ?? "warbander").sort(),
    burning: [...encounter.sand.burning].sort(),
    enrageSandTick: encounter.nextEnrageSandTick === null ? null : encounter.nextEnrageSandTick + from,
    stepsOut: boss?.combat.startedTurnOverlappingTarget === true,
  };
}

/**
 * The fight as `engine` plays it: { text, states: a stateOf per tick, deathTick }. He lands on `landed`. `glory` is what
 * the choice before him was worth, which tells a modifier that has no varbit.
 */
export function writeSolFight(engine, { modifiers = {}, glory, hurts, lastTick, landed }) {
  const lines = [{ t: 0, c: 0, e: "header", format: 6, label: "Fortis Colosseum", area: "Fortis Colosseum", revision: 243, recorder: "outside" }];
  const line = (t, e, fields) => lines.push({ t, c: t * 30, e, ...fields });
  for (const [skill, level] of [["ATTACK", 99], ["STRENGTH", 99], ["DEFENCE", 99], ["RANGED", 99], ["MAGIC", 99], ["HITPOINTS", 99], ["PRAYER", 99], ["AGILITY", 70]]) line(0, "stat", { skill, xp: 0, level, boosted: level });
  // Something in every slot he may grab.
  line(0, "items", { which: "worn", items: [[-1, 0], [6570, 1], [-1, 0], [4151, 1], [10551, 1], [-1, 0], [-1, 0], [4087, 1], [-1, 0], [7462, 1], [11840, 1]] });
  line(0, "items", { which: "inv", items: [[3024, 1]] });
  line(0, "chat", { type: "GAMEMESSAGE", text: "@mes_hl_red@Wave: 11" });
  line(1, "chat", { type: "GAMEMESSAGE", text: "Wave 11 completed! Wave duration: 1:00" });
  for (const [id, level] of Object.entries(modifiers)) if (varbits[id]) line(1, "var", { varp: 4128, varbit: varbits[id], value: level, init: true });
  if (glory) {
    line(2, "widget_close", { group: 865 });
    line(2, "var", { varp: 4135, varbit: -1, value: glory });
  }
  hurtSol(engine, hurts);
  const whos = new Map();
  const whoOf = (npc) => whos.get(npc.id) ?? whos.set(npc.id, { k: "npc", i: 700 + whos.size, id: npc.npcTypeId }).get(npc.id);
  const known = new Map();
  const pools = new Set();
  const states = [stateOf(engine)];
  let playing = null, deathTick = null;
  const tickLine = (t, me, npcs) => line(t, "tick", {
    me: { who: { k: "me" }, ...world(me), tile: world(me), o: 0, a: -1, hpNow: 90, hpMax: 99, prayNow: 90, prayMax: 99, run: 10000, spec: 1000, prayers: [] },
    ui: { tab: 3, spellbook: 0, quickPrayers: 0, style: 0, weaponType: 0, autoRetaliate: false, runOn: true },
    npcs,
    players: [],
  });
  for (let t = 0; t < landed; t++) tickLine(t, engine.player().position, []);
  for (let now = 0; now <= lastTick; now++) {
    const t = landed + now;
    if (now > 0) {
      playTick(engine, now);
      states.push(stateOf(engine));
    }
    const npcs = engine.worldState.getNpcs();
    for (const npc of npcs) if (!known.has(npc.id)) line(t, "npc_spawn", { who: whoOf(npc), ...world(npc.position), tile: world(npc.position), o: 0, a: -1 });
    for (const [id, position] of known) if (!npcs.some((npc) => npc.id === id)) line(t, "npc_gone", { who: whos.get(id), ...world(position) });
    known.clear();
    for (const npc of npcs) known.set(npc.id, npc.position);
    for (const event of now > 0 ? engine.getLastTickEvents() : []) {
      if (event.type === "colosseum_visual") {
        for (const { actorId, clipId } of event.animations) {
          const role = engine.worldState.getNpc(warbanderId)?.state.role;
          const seq = actorId === solHereditActorId ? colosseumSeqIds.sol[seqs[clipId]] : actorId === warbanderId ? colosseumSeqIds.warband[role]?.[clipId] : colosseumSeqIds.crystal[clipId];
          if (seq === undefined || !whos.has(actorId)) continue;
          if (actorId === warbanderId) {
            line(t, "anim", { who: whos.get(actorId), a: seq, o: 0 });
            continue;
          }
          // A spear 6 ticks after a spear is its own sequence going on: the game does not send it again.
          if (clipId === "spear" && playing?.clipId === "spear" && now - playing.now === 6) playing = { clipId, now };
          else {
            line(t, "anim", { who: whos.get(actorId), a: seq, o: 0 });
            if (actorId === solHereditActorId) playing = { clipId, now };
          }
        }
        for (const { spotAnimId, sourcePosition, endDelayCycles } of event.projectiles ?? []) line(t, "proj", { id: spotAnimId, to: { k: "me" }, start: world(sourcePosition.map(Math.floor)), startCycle: t * 30, endCycle: t * 30 + endDelayCycles });
        for (const { spotAnimId, position } of event.graphics) if (position) line(t, "gfx", { id: spotAnimId, start: t * 30, ...world(position) });
      } else if (event.type === "overhead_text") {
        line(t, "say", { who: whos.get(solHereditActorId), text: event.overheadText });
      } else if (event.type === "game_message") {
        line(t, "chat", { type: "GAMEMESSAGE", text: event.segments.map(({ text }) => text).join("") });
      }
    }
    if (deathTick === null && !engine.encounter.boss.alive) {
      deathTick = t;
      line(t, "death", { who: whos.get(solHereditActorId) });
    }
    for (const hit of engine.damageHistory.filter((each) => each.tick === now)) {
      if (hit.targetId === "player") line(t, "hit", { who: { k: "me" }, type: hit.effectiveDamage > 0 ? 16 : 12, amount: hit.effectiveDamage });
      else if (whos.has(hit.targetId)) line(t, "hit", { who: whos.get(hit.targetId), type: 16, amount: hit.effectiveDamage });
    }
    for (const tile of engine.encounter.sand.getPoolTiles()) {
      if (!pools.has(`${tile}`)) line(t, "obj", { id: moltenSandLocId, ...world(tile), kind: "game" });
      pools.add(`${tile}`);
    }
    const barOf = ({ hp, maxHp }) => (hp <= 0 ? 0 : 1 + Math.floor((119 * hp) / maxHp));
    tickLine(t, engine.player().position, npcs.map((npc) => ({ who: whoOf(npc), ...world(npc.position), tile: world(npc.position), o: 0, a: -1, ...(npc.id === solHereditActorId && npc.vitals.hp < npc.vitals.maxHp ? { hp: [barOf(npc.vitals), 120] } : {}) })));
  }
  return { text: lines.map((each) => JSON.stringify(each)).join("\n"), states, deathTick };
}
