import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { cacheZip, loadScenarios, runScenario } from "../tools/determinism/harness.mjs";
import { offensive } from "../tools/determinism/scenarios/common.mjs";

const skip = !existsSync(cacheZip) && `${cacheZip} is missing (npm run assets)`;

test("Infinite Health keeps Ruby bolt self damage visible without losing HP", { skip }, async () => {
  const scenario = (await loadScenarios("engine")).find((entry) => entry.name === "engine/ruby-bolt-blood-forfeit");
  const selfHits = [];
  let hpBefore;
  let hpAfter;
  await runScenario({ ...scenario, mechanics: { ...scenario.mechanics, infiniteHealth: true } }, {
    onTick(tick, engine) {
      if (tick === 28) hpBefore = engine.player().vitals.hp;
      if (tick === 29) hpAfter = engine.player().vitals.hp;
      for (const event of engine.getLastTickEvents()) {
        if (event.type === "hitsplat_spawned" && event.targetId === "player" && tick === 29) selfHits.push(event.amount);
      }
    },
  });
  assert.ok(selfHits.some((amount) => amount > 0), JSON.stringify(selfHits));
  assert.equal(hpAfter, hpBefore);
});

test("Infinite Prayer keeps active prayer points while upkeep runs", { skip }, async () => {
  const scenario = (await loadScenarios("engine")).find((entry) => entry.name === "engine/ruby-bolt-blood-forfeit");
  let initial;
  let final;
  await runScenario({ ...scenario, ticks: 100, mechanics: { ...scenario.mechanics, infinitePrayer: true }, script(tick, api) {
    if (tick === 1) offensive(api, "Rigour");
  } }, {
    onTick(tick, engine) {
      if (tick === 2) initial = engine.player().prayerState.points;
      if (tick === 100) final = engine.player().prayerState.points;
    },
  });
  assert.ok(initial > 0);
  assert.equal(final, initial);
});

test("enabling Infinite Prayer at zero restores once and blocks a fight's prayer drain", { skip }, async () => {
  const scenario = (await loadScenarios("engine")).find((entry) => entry.name === "engine/ruby-bolt-blood-forfeit");
  let restored;
  let afterDrain;
  await runScenario({ ...scenario, ticks: 2, script(tick, api) {
    if (tick !== 1) return;
    const engine = api.engine;
    const player = api.player();
    player.prayerState.points = 0;
    player.stats.prayer.current = 0;
    engine.setMechanicsConfig({ ...engine.mechanicsConfig, infinitePrayer: true });
    restored = player.prayerState.points;
    engine.applyRuleOutcome({ prayerPointsDelta: -restored });
    afterDrain = player.prayerState.points;
  } });
  assert.ok(restored > 0);
  assert.equal(afterDrain, restored);
});

test("Infinite Run Energy restores at zero and ignores running and encounter drains", { skip }, async () => {
  const scenario = (await loadScenarios("engine")).find((entry) => entry.name === "engine/ruby-bolt-blood-forfeit");
  let restored;
  let afterRunning;
  let afterDrain;
  await runScenario({ ...scenario, ticks: 2, script(tick, api) {
    if (tick !== 1) return;
    const engine = api.engine;
    const player = api.player();
    player.runEnergy = { ...player.runEnergy, energy: 0 };
    engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteRunEnergy: true });
    restored = player.runEnergy.energy;
    player.isRunning = true;
    engine.updatePlayerRunEnergy(player);
    afterRunning = player.runEnergy.energy;
    engine.applyRuleOutcome({ runEnergyDelta: -restored });
    afterDrain = player.runEnergy.energy;
    player.isRunning = false;
  } });
  assert.ok(restored > 0);
  assert.equal(afterRunning, restored);
  assert.equal(afterDrain, restored);
});

test("Forfeit Breath uses the shared Infinite Run Energy aid", { skip }, async () => {
  const scenario = (await loadScenarios("yama")).find((entry) => entry.name === "yama/forfeit-breath");
  const { forfeitBreathContract } = await import("../client/encounters/yama/contracts.js");
  const rules = forfeitBreathContract.engineRules;
  await runScenario({ ...scenario, ticks: 2, script(tick, api) {
    if (tick !== 1) return;
    const engine = api.engine;
    const player = api.player();
    player.runEnergy = { ...player.runEnergy, energy: 50 };
    assert.equal(engine.applyRuleOutcome(rules.onTickStart({ player })), null);
    assert.equal(engine.applyRuleOutcome(rules.onPlayerDamageTaken({ effectiveDamage: 1 }, { player })), null);
    assert.equal(player.runEnergy.energy, 50);

    engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteRunEnergy: false });
    assert.equal(engine.applyRuleOutcome(rules.onTickStart({ player })), "StaminaDepleted");
    assert.equal(player.runEnergy.energy, 0);
  } });
});
