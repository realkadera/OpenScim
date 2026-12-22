import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { awaitSkulls, nextSkull, scenarios } from "../tools/determinism/scenarios/wardens.mjs";
import {
  attack,
  equip,
  offensive,
  protect,
  special,
  use,
} from "../tools/determinism/scenarios/common.mjs";
import { loadouts } from "../client/encounters/wardens/loadouts.js";
import { fightReport } from "../client/encounters/wardens/report.js";
import { dodge } from "./wardens-movement.mjs";
await loadEnvironment();

// Synthetic interrupted drill. A correctly protected chip is damage,
// a typeless hit has no prayer check, and a zero still can be a miss.
{
  const encounter = { state: {
    config: { wardenLevel: "300" }, full: false,
    phaseTicks: { P2: 20 },
    coreWindows: [{ down: 2, opensAt: 10, closesAt: 39, maxHp: 1000 }],
  } };
  const damageHistory = [
    { targetId: "player", source: "Akkha magic", attackType: "magic", effectiveDamage: 3, prayedCorrectly: true },
    { targetId: "player", source: "Akkha magic", attackType: "magic", effectiveDamage: 0, prayedCorrectly: false },
    { targetId: "player", source: "Floor slam", attackType: "typeless", effectiveDamage: 30, prayedCorrectly: null },
    { source: "PlayerAttack", targetId: "core", tick: 9, hpBefore: 110, hpAfter: 110 },
    { source: "PlayerAttack", targetId: "core", tick: 12, hpBefore: 110, hpAfter: 60 },
    { source: "PlayerAttack", targetId: "core", tick: 12, hpBefore: 60, hpAfter: 0 },
  ];
  const report = fightReport({ encounter, damageHistory });
  assert.equal(report.damageDealt, 110);
  assert.deepEqual(report.sections[1].rows, [["Down 2", "110 HP (11%) · +2t"]]);
  assert.deepEqual(report.sections[2].rows, [
    ["Prayer checks", "1 of 2 missed"],
    ["Floor slam", "30 HP"],
    ["Akkha magic", "3 HP · 1 missed"],
  ]);
}

// CACHE items from the Shadow preset. Send only regular player inputs.
const magic = {
  weapon: 27275,
  body: 21021,
  legs: 21024,
  amulet: 12002,
  cape: 21791,
  hands: 19544,
  ring: 28313,
};
const range = {
  weapon: 20997,
  body: 27238,
  legs: 27241,
  amulet: 19547,
  cape: 28951,
};
const melee = {
  weapon: 22324,
  amulet: 29801,
  cape: 21295,
  hands: 22981,
  ring: 28307,
  shield: 22322,
};

function play(tick, api) {
  const p = api.player(),
    s = api.engine.getEncounterSnapshot().state;
  api.moveTo(...p.position);
  const find = (...ids) =>
    p.inventory.findIndex((item) => ids.includes(item?.id));
  const drink = (...ids) => {
    const i = find(...ids);
    if (i >= 0) use(api, i);
  };
  const active = (type) => p.activeEffects.some((e) => e.type === type);
  const adrenaline = active("liquid_adrenaline");
  if (p.vitals.hp < 55 && find(27347, 27349) >= 0) drink(27347, 27349);
  else if (p.prayerState.points < 18) drink(3024, 3026, 3028, 3030);
  else if (!active("smelling_salts")) drink(27343, 27345);
  else if (s.phase === "falling" && !adrenaline) drink(27339, 27341);
  else if (p.vitals.hp < 90) drink(27315, 27317, 27319, 27321, 13441);
  let prayer;
  if (s.side === "east" && s.waves >= 2) {
    const shots = api.engine.damageHistory.filter((h) =>
      h.source?.startsWith("Akkha "),
    ).length;
    prayer = Math.floor(shots / 3) % 2 ? "ProtectMagic" : "ProtectRange";
  } else if (s.incoming && s.incoming.attackType !== "typeless") {
    prayer = {
      magic: "ProtectMagic",
      range: "ProtectRange",
      melee: "ProtectMelee",
    }[s.incoming.attackType];
  } else if (s.phase === "shield" && s.side === "east") prayer = "ProtectMelee";
  if (prayer && prayer !== p.activePrayer) protect(api, prayer);
  const core = s.phase === "core",
    skulls = s.phase === "siphons";
  const spec = core && p.specialAttack.energy >= (adrenaline ? 12.5 : 25); // WIKI dagger
  const gear =
    core || skulls
      ? melee
      : s.phase === "shield" && s.style === "range"
        ? range
        : magic;
  const boost = gear === magic ? "Augury" : gear === range ? "Rigour" : "Piety";
  if (boost !== p.offensivePrayer) offensive(api, boost);
  for (const [slot, id] of Object.entries(gear)) {
    const i = find(slot === "weapon" && spec ? 5698 : id);
    if (i >= 0) equip(api, i, slot);
  }
  if (spec && !p.isSpecialAttackActive) special(api);
  if (s.phase === "shield") {
    const [x, y] = p.position;
    const avoid = new Set(
      s.warnings
        .filter((w) => w.due <= s.tick + 3)
        .flatMap((w) => w.tiles.map(String)),
    );
    if (avoid.has(String(p.position))) {
      const allowed = api.engine.encounter.getArenaConfig().walkableTiles;
      for (const [dx, dy] of [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
        [1, 1],
        [-1, -1],
        [1, -1],
        [-1, 1],
        [0, 2],
        [2, 0],
        [0, -2],
        [-2, 0],
      ]) {
        const next = [x + dx, y + dy];
        if (allowed.has(String(next)) && !avoid.has(String(next))) {
          attack(api, null);
          api.moveTo(...next);
          return;
        }
      }
    }
  }
  if (
    (s.phase === "final" ||
      s.phase === "enrage" ||
      (skulls && s.warnings.some((h) => h.source === "Floor slam"))) &&
    dodge(api, s)
  )
    return;
  if (skulls && awaitSkulls(api)) return;
  const target = skulls
    ? nextSkull(api)
    : {
        core: "core",
        obelisk: "obelisk",
        shield: "shield",
        final: "restored",
        enrage: "restored",
      }[s.phase];
  if (target && p.attackTarget !== target) attack(api, target);
}
// Isolate raid-level scaling first. Repeat the highest level with the
// faster Warden invocations, including penetration's prayer lockout.
for (const [wardenLevel, fast] of [
  ["150", false],
  ["300", false],
  ["500", false],
  ["500", true],
]) {
  for (const [index, wardenRoute] of ["west", "east"].entries()) {
    const label = wardenLevel + " " + wardenRoute + (fast ? " Insanity" : "");
    let last,
      fractional = false;
    const run = await runScenario(
      {
        ...scenarios[index],
        ...loadouts.shadow,
        name: "wardens/" + label,
        mechanics: {
          wardenLevel,
          wardenRoute,
          infiniteHealth: false,
          autoPrepot: false,
          ...(fast
            ? {
                wardenSpeed: "insanity",
                acceleration: true,
                ancientHaste: true,
                penetration: true,
              }
            : {}),
        },
        script: play,
      },
      {
        onTick(t, e) {
          last = e;
          fractional ||= e.player().specialAttack.energy % 1 === 0.5;
        },
      },
    );
    const s = last.getEncounterSnapshot().state;
    console.log(
      label,
      run.outcome,
      run.ticks,
      s.phase,
      s.downs,
      s.waves,
      last.player().vitals.hp,
    );
    assert.equal(run.outcome, "victory", label);
    assert.equal(s.side, wardenRoute);
    assert.equal(s.config.wardenLevel, wardenLevel);
    assert.ok(fractional, "dagger spends 12.5 energy");
    assert.equal(s.waves, 4);
    assert.ok(last.player().vitals.hp > 0);
    assert.deepEqual(Object.keys(s.phaseTicks), ["P1", "P2", "P3", "Enrage"]);
    assert.equal(
      Object.values(s.phaseTicks).reduce((a, b) => a + b),
      last.encounter.outcome.decisiveTick,
    );
    const report = fightReport(last.getState());
    assert.ok(report.damageDealt > s.coreWindows[0].maxHp);
    assert.equal(report.sections[1].rows.length, s.downs);
    assert.equal(
      report.sections[1].rows.reduce(
        (sum, [, value]) => sum + parseInt(value),
        0,
      ),
      s.coreWindows[0].maxHp,
    );
  }
}

// The Phase 3 and Last row starts stand on the Phase 3 platform: a walk
// toward the Phase 1/2 corner stops at its rows (y 37 and on).
for (const [wardenStart, lowest] of [["final", 37], ["lastRow", 37]]) {
  let position;
  await runScenario(
    {
      ...scenarios[0],
      name: "wardens/floor-" + wardenStart,
      ticks: 12,
      mechanics: { infiniteHealth: true, wardenStart },
      script(tick, api) {
        if (tick === 1) api.moveTo(22, 23);
      },
    },
    {
      onTick(t, e) {
        position = e.player().position;
      },
    },
  );
  assert.ok(position[1] >= lowest, wardenStart + " start walked off the platform to " + position);
  if (wardenStart === "lastRow") assert.equal(position[1], 37);
}
