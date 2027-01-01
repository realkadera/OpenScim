// The Mad Angel as 21 recorded kills of 11/30 to 12/13/2026 have her (outside.wiki, game revision 243): an attack begun on
// a perfectly prayed strike's own tick takes its maximum hit, an enraged blast's third bounce is 3 ticks before her next
// special, and a round of three may end with the special it began with.
import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/mad-angel.mjs";
import { attack, protect } from "../tools/determinism/scenarios/common.mjs";

const scenario = (name) => scenarios.find((each) => each.name === "mad-angel/" + name);
const herState = (engine) => engine.getEncounterSnapshot().state;
const eventsOf = (engine, type) => engine.getLastTickEvents().filter((event) => event.type === type);
const specialOf = (clip) => (/^blast/.test(clip) ? "blast" : /^sweep_.*_draw$/.test(clip) ? "sweep" : /^smite/.test(clip) ? "smite" : null);

{
  // Smites alone. The player holds his attack for each strike's own tick, and swings at her again as soon as he can.
  const strikes = [], attacks = [], hits = [];
  await runScenario({
    ...scenario("granite-hammer"),
    ticks: 160,
    mechanics: { infiniteHealth: true, infinitePrayer: true, madAngelBlast: false, madAngelSweep: false },
    script(tick, api) {
      const next = api.engine.getEncounterSnapshot().state.special?.strikes?.find((at) => at >= tick);
      const want = next === tick ? "ProtectMagic" : "ProtectMelee";
      if (api.player().activePrayer !== want) protect(api, want);
      const target = next !== undefined && next > tick ? null : "mad-angel";
      if (api.player().attackTarget !== target) attack(api, target);
    },
  }, {
    onTick(tick, engine) {
      const state = herState(engine);
      if (state.special?.strikes?.includes(tick)) strikes.push({ tick, state });
      if (eventsOf(engine, "attack_started").some((event) => event.sourceId === "player")) attacks.push(tick);
      for (const event of eventsOf(engine, "hit_applied")) if (event.targetId === "mad-angel") hits.push({ tick, damage: event.damage });
    },
  });
  assert.ok(strikes.length >= 3, "smites seen: " + strikes.length);
  const best = Math.max(...hits.map(({ damage }) => damage));
  let onIt = 0;
  for (const { tick, state } of strikes) {
    if (!attacks.includes(tick)) continue;
    onIt++;
    assert.equal(state.maxHitEarned, false, "nothing is left for the attack after");
    assert.equal(hits.find((hit) => hit.tick > tick)?.damage, best, "the attack of the strike's tick " + tick);
  }
  assert.ok(onIt >= 3, "attacks on a strike's tick: " + onIt);
}

{
  // Her specials over many seeds: rounds within a phase, and what follows an enraged blast.
  let rounds = 0, firstAgain = 0, enragedBlasts = 0;
  for (let seed = 1; seed <= 36; seed++) {
    const used = [];
    const bounces = [];
    await runScenario({ ...scenario("countered"), seed, ticks: 330 }, {
      onTick(tick, engine) {
        const enraged = herState(engine)?.enraged ?? true;
        for (const event of eventsOf(engine, "inferno_visual")) {
          for (const { actorId, clipId } of event.animations ?? []) {
            const name = actorId === "mad-angel" && specialOf(clipId);
            if (name) used.push({ tick, name, enraged });
          }
          if ((event.graphics ?? []).some((graphic) => graphic.spotAnimId === 4017)) bounces.push(tick);
        }
      },
    });
    used.forEach((each, n) => {
      if (n > 0) assert.notEqual(each.name, used[n - 1].name, "never twice in a row");
      const next = used[n + 1];
      if (!next || !each.enraged || each.name !== "blast") return;
      const its = bounces.filter((tick) => tick > each.tick && tick < next.tick);
      if (its.length < 3) return;
      enragedBlasts++;
      assert.equal(next.tick - its[2], 3, "seed " + seed + ": her next special after the third bounce");
    });
    for (const phase of [used.filter(({ enraged }) => !enraged), used.filter(({ enraged }) => enraged)]) {
      if (phase.length < 3) continue;
      rounds++;
      if (phase[2].name === phase[0].name) firstAgain++;
    }
  }
  assert.ok(enragedBlasts >= 10, "enraged blasts: " + enragedBlasts);
  assert.ok(rounds >= 30 && firstAgain >= rounds * 0.1 && firstAgain <= rounds * 0.42, firstAgain + " of " + rounds + " rounds end as they began");
}

console.log("The Mad Angel's maximum hit on the strike's tick, her turn after an enraged blast and her rounds are as recorded.");
