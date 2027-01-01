import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/wardens.mjs";
import { use } from "../tools/determinism/scenarios/common.mjs";
import { loadouts } from "../client/encounters/wardens/loadouts.js";
const { objTypeLoader } = await loadEnvironment();
const { tombsSupplies } = await import("../client/toa/supplies.js");
const { getConsumableDefinition, hasPrepotEffect } =
  await import("../client/engine/consumables.js");

// WIKI supply IDs and benefits at level 99. No free adrenaline or
// emergency heal from the client's automatic pre-pot.
for (const doses of [
  [27343, 27345],
  [27339, 27341],
  [27347, 27349],
  [27315, 27317, 27319, 27321],
]) {
  for (const preset of Object.values(loadouts)) {
    assert.equal(preset.inventory.length, 28);
    assert.ok(preset.inventory.includes(doses[0]));
  }
  for (const [i, id] of doses.entries()) {
    assert.equal(getConsumableDefinition(id), undefined);
    const item = objTypeLoader.load(id);
    const dose = getConsumableDefinition(id, item.inventoryActions[0], tombsSupplies);
    assert.equal(dose.name, item.name);
    assert.equal(hasPrepotEffect(dose), doses[0] === 27343);
    assert.deepEqual(
      dose.consume,
      i + 1 === doses.length
        ? { type: "remove" }
        : { type: "replace", withId: doses[i + 1] },
    );
    assert.ok(dose.name.endsWith("(" + (doses.length - i) + ")"));
  }
}
await runScenario(
  {
    ...scenarios[0],
    inventory: [27343, 27339, 27315, 27347],
    mechanics: {
      wardenStart: "obelisk",
      autoPrepot: false,
      infiniteHealth: true,
    },
    ticks: 802,
    script(t, api) {
      const p = api.player();
      if (t === 1) {
        p.runEnergy.energy = 0;
        use(api, 0, "Crush");
      }
      if (t === 2 || t === 4) use(api, 1);
      if (t === 7) use(api, 2);
      if (t === 10) {
        p.prayerState.points = p.stats.prayer.current = 1;
        p.poisonState.poisonVarp = 1000000;
        use(api, 3);
      }
      if (t === 25) p.runEnergy.energy = 0;
    },
  },
  {
    onTick(t, e) {
      const p = e.player();
      const timers = e.getEncounterSnapshot().state.infoboxes ?? [];
      assert.deepEqual(
        timers.map((box) => [box.id, box.ticksRemaining, box.sampledAtTick]),
        [
          ...(t > 0 && t <= 800 ? [["smelling_salts", 801 - t, t]] : []),
          ...(t >= 4 && t < 254 ? [["liquid_adrenaline", 254 - t, t]] : []),
        ],
      );
      if (t === 1) assert.equal(timers[0].text, "8:00");
      if (t === 4) assert.equal(timers[1].text, "2:30");
      const multiplier = e.encounter
        .getEngineRules()
        .specialAttacks.energyCostMultiplier({ player: p });
      if (t === 1 || t === 26) {
        assert.ok(p.runEnergy.energy >= 2500);
        for (const stat of ["attack", "strength", "defence", "magic", "ranged"])
          assert.equal(p.stats[stat].current, 125);
      }
      if (t === 2) assert.equal(p.inventory[1].id, 27339);
      if (t === 4) assert.equal(p.inventory[1].id, 27341);
      if (t === 7) {
        assert.equal(p.vitals.hp, 116);
        assert.equal(p.stats.magic.current, 114);
        assert.equal(p.stats.defence.current, 114);
      }
      if (t === 10) {
        assert.equal(p.vitals.hp, 125);
        assert.equal(p.prayerState.points, 123);
        assert.equal(p.runEnergy.energy, 10000);
        assert.ok(p.poisonState.poisonVarp < 0);
      }
      assert.equal(
        multiplier,
        t >= 4 && t < 254 ? 0.5 : 1,
        "adrenaline at " + t,
      );
      assert.equal(
        p.activeEffects.some((f) => f.type === "smelling_salts"),
        t >= 1 && t < 801,
        "salts at " + t,
      );
    },
  },
);
console.log("Wardens supplies ok");
