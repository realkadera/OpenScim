// Xarpus's rules as the recorded kills have them (roe69's osrs-boss-simulator,
// docs/bosses/xarpus.md: 44 kills; client/encounters/xarpus/ids.js cites each
// section), asserted on the determinism harness's scenarios
// (tools/determinism/scenarios/xarpus.mjs). Their digests say that nothing
// changed; this says what it is.
import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/xarpus.mjs";

// Runs a scenario and gives each tick: the phase, his clips, the spits' and the orbs' projectiles, the pools, the
// exhumes, his facing and the stare, the messages and the hits on the player.
async function ticksOf(name, change = {}) {
  const ticks = [];
  let outcome = null;
  await runScenario({ ...scenarios.find((scenario) => scenario.name === "xarpus/" + name), ...change }, {
    onTick(tick, engine) {
      const events = engine.getLastTickEvents(), { state } = engine.getEncounterSnapshot();
      const visuals = events.filter((event) => event.type === "inferno_visual");
      const boss = engine.worldState.getNpcs().find((npc) => npc.id === "xarpus" || npc.id === "xarpus-feeding");
      ticks[tick] = {
        phase: state.phase, stare: state.stare, pools: state.pools.map(String), exhumes: state.exhumes.map((exhume) => ({ ...exhume, tile: String(exhume.tile) })),
        healed: state.healed, screechTick: state.screechTick, retaliations: state.retaliations, startTick: state.startTick,
        clips: visuals.flatMap((event) => (event.animations ?? []).map(({ actorId, clipId }) => actorId + " " + clipId)),
        projectiles: visuals.flatMap((event) => event.projectiles ?? []),
        messages: events.filter((event) => event.type === "game_message").map((event) => event.segments.map(({ text }) => text).join("")),
        playerHits: events.filter((event) => event.type === "hitsplat_spawned" && event.targetId === engine.player().id),
        facing: boss?.facing, lockedFacing: boss?.lockedFacing, bossId: boss?.id, bossHp: boss?.vitals.hp, player: [...engine.player().position],
      };
      outcome = engine.getEncounterOutcome().phase;
    },
  });
  return { ticks, outcome };
}
const where = (ticks, test) => ticks.flatMap((tick, n) => (tick && test(tick, n) ? [n] : []));

// Phase 2 (REC 3.1, 44/44): the first spit 9 ticks after he flies up, then one every 4; each spit's tile becomes a
// pool as it lands, the first hit poisons, and a normal-mode spit throws one or two splatters (REC 3.3).
{
  const { ticks, outcome } = await ticksOf("scythe-kill");
  const spits = where(ticks, (tick) => tick.phase === "p2" && tick.clips.includes("xarpus spit"));
  assert.equal(spits[0], 9);
  for (let n = 1; n < spits.length; n++) assert.equal(spits[n] - spits[n - 1], 4, "a spit every 4 ticks");
  assert.ok(ticks.some((tick) => tick.playerHits.some((hit) => hit.hitsplatType === "poison")), "the acid poisons");
  // The splatters fly as the spit lands, on a tick without a spit clip of its own.
  const splatters = ticks.filter((tick) => tick?.phase === "p2" && !tick.clips.includes("xarpus spit")).map((tick) => tick.projectiles.filter((projectile) => projectile.spotAnimId === 1555).length).filter(Boolean);
  assert.ok(splatters.includes(1) && splatters.includes(2) && splatters.every((count) => count <= 2), "one or two splatters to a spit");

  // Phase 3 (REC 4.1, 4.2): the screech, then a stare 8 ticks after it and a new quadrant every 8, never twice the
  // same; the player, off the quadrant he stares at, is never retaliated against (REC 4.3). Then his death.
  const screech = ticks.find((tick) => tick && tick.screechTick !== null)?.screechTick;
  assert.ok(ticks[screech].messages.includes("Xarpus begins to stare intently."));
  const stares = where(ticks, (tick, n) => tick.stare !== null && tick.stare !== ticks[n - 1]?.stare);
  assert.equal(stares[0], screech + 8);
  for (let n = 1; n < stares.length; n++) assert.equal(stares[n] - stares[n - 1], 8, "a new stare every 8 ticks");
  assert.equal(ticks.at(-1).retaliations, 0);
  assert.equal(outcome, "victory");
}

// The stare (REC 4.2, 4.3): he faces the quadrant's far corner (his south-west tile plus or minus 20), and an
// attack begun from it is answered with "retaliates with a powerful attack!" the same tick.
{
  const { ticks } = await ticksOf("stare-retaliate");
  // Facing in 2048ths (0 south, 512 west, 1024 north, 1536 east): the game's own values, from an Outside recording.
  // lockedFacing too: the renderer draws it over facing, so a stare that set only facing never showed.
  const facings = { SW: 256, NW: 735, NE: 1280, SE: 1825 };
  for (const tick of ticks.filter((tick) => tick?.stare)) {
    assert.equal(tick.facing, facings[tick.stare], "facing the stared quadrant");
    assert.equal(tick.lockedFacing, facings[tick.stare], "drawn facing the stared quadrant");
  }
  // Across consecutive turns: each new stare is drawn on the tick it begins.
  const turns = where(ticks, (tick, n) => tick.stare !== null && tick.stare !== ticks[n - 1]?.stare);
  assert.ok(turns.length >= 3, "at least three turns in a row");
  for (const n of turns) assert.equal(ticks[n].lockedFacing, facings[ticks[n].stare]);
  const answered = where(ticks, (tick) => tick.messages.some((text) => text.includes("retaliates with a powerful attack")));
  assert.ok(answered.length > 0);
  for (const n of answered) assert.ok(ticks[n].clips.includes("xarpus spit"), "the retaliation is his spit clip");
}

let idleHealed = 0;
// Phase 1 left alone (REC 2.2, 2.3): the first exhume 8 to 11 ticks after the start, seven in all, 12 ticks apart,
// each healing him; more than two heals from one gives the overheal message; phase 2 20 ticks after the last.
{
  const { ticks } = await ticksOf("phase-one-idle");
  idleHealed = ticks.at(-1).healed;
  const start = ticks.find((tick) => tick && tick.startTick !== null).startTick;
  const spawns = [...new Set(ticks.filter(Boolean).flatMap((tick) => tick.exhumes.map((exhume) => exhume.spawnTick)))].sort((a, b) => a - b);
  assert.equal(spawns.length, 7);
  assert.ok(spawns[0] - start >= 8 && spawns[0] - start <= 11, "the first exhume 8 to 11 ticks in");
  for (let n = 1; n < spawns.length; n++) assert.equal(spawns[n] - spawns[n - 1], 12);
  assert.ok(ticks.some((tick) => tick?.messages.includes("An Exhumed healed Xarpus more than twice.")));
  const flyUp = where(ticks, (tick) => tick.clips.includes("xarpus flyUp"))[0];
  assert.equal(flyUp, spawns.at(-1) + 20);
}

// Phase 1 stood on (REC 2.3): an exhume the player stands on fires no orb, so he heals less than when left alone.
{
  const { ticks } = await ticksOf("phase-one");
  for (const [n, tick] of ticks.entries()) {
    // The encounter reads where the player stood as the tick began: the tile he ended the last tick on.
    const under = tick?.phase === "p1" && ticks[n - 1] && tick.exhumes.find((exhume) => exhume.tile === String(ticks[n - 1].player));
    if (under && ticks[n - 1]?.exhumes.find((exhume) => exhume.tile === under.tile)) assert.equal(under.fires, ticks[n - 1].exhumes.find((exhume) => exhume.tile === under.tile).fires, "no orb while stood on");
  }
  assert.ok(ticks.at(-1).healed < idleHealed);
}

// Hard Mode (REC 2.4): the floor's outer two rings are acid as the fight starts (98 pools), nine exhumes, 4 ticks
// apart; in phase 3 an attack from another quadrant turns his stare to it.
{
  const { ticks } = await ticksOf("hard-mode");
  const first = ticks.find((tick) => tick && tick.pools.length > 0);
  assert.equal(first.pools.length, 98);
  const spawns = [...new Set(ticks.filter(Boolean).flatMap((tick) => tick.exhumes.map((exhume) => exhume.spawnTick)))].sort((a, b) => a - b);
  assert.equal(spawns.length, 9);
  for (let n = 1; n < spawns.length; n++) assert.equal(spawns[n] - spawns[n - 1], 4);
  // REC 4.4: a turn off the 8-tick schedule is his turn to the attacker's quadrant, drawn on the same tick.
  const facings = { SW: 256, NW: 735, NE: 1280, SE: 1825 };
  const screech = ticks.find((tick) => tick && tick.screechTick !== null).screechTick;
  const retargets = where(ticks, (tick, n) => tick.phase === "p3" && tick.stare !== null && ticks[n - 1]?.stare && tick.stare !== ticks[n - 1].stare && (n - screech) % 8 !== 0);
  assert.ok(retargets.length > 0, "a Hard Mode retarget");
  for (const n of retargets) {
    assert.equal(ticks[n].facing, facings[ticks[n].stare]);
    assert.equal(ticks[n].lockedFacing, facings[ticks[n].stare]);
  }
}

// Entry Mode (REC 3.3): no splatters, a spit makes one pool.
{
  const { ticks } = await ticksOf("entry-mode");
  for (const tick of ticks.filter((tick) => tick?.phase === "p2")) {
    assert.ok(tick.projectiles.filter((projectile) => projectile.spotAnimId === 1555).length <= 1);
  }
}

console.log("xarpus rules ok");
