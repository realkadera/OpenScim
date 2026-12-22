import assert from "node:assert/strict";
import { loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/wardens.mjs";
import { markers } from "../client/encounters/wardens/floor.js";
import { droneClip, frameAt } from "../client/encounters/wardens/objects.js";
import { fightReport } from "../client/encounters/wardens/report.js";

const { controlsOf } = await loadEnvironment();
const { WardensEncounter } = await import("../client/encounters/wardens/encounter.js");
const controls = controlsOf("wardens");
const presets = controls.mechanicsToggles.find((t) => t.key === "wardenLevel").presets;
assert.deepEqual(
  presets.choices.map((c) => c.value),
  ["150", "300", "400", "450", "500"],
);
for (const { settings, value } of presets.choices) {
  assert.equal(settings.wardenLevel, value);
  for (const key of Object.keys(settings)) assert.ok(key in controls.defaultMechanicsConfig);
  assert.equal(settings.wardenSpeed, value === "150" ? "overclocked" : value === "300" ? "double" : "insanity");
  assert.equal(settings.ancientHaste, Number(value) >= 300);
  assert.equal(settings.acceleration, Number(value) >= 300);
  assert.equal(settings.penetration, Number(value) >= 300);
  assert.equal(settings.stayVigilant, Number(value) >= 450);
  assert.equal(settings.aerialAssault, value === "500");
}
// Reapplying a preset at the same level updates the first cast too.
for (const wardenStart of ["shield", "final"]) {
  const encounter = new WardensEncounter();
  encounter.configureRunStart({ wardenStart, wardenLevel: "500" });
  encounter.configureRunStart(
    { wardenStart, ...presets.choices.at(-1).settings },
    { world: { getNpcs: () => [] } },
  );
  if (wardenStart === "shield") assert.equal(encounter.beamAt, 15);
  else assert.equal(encounter.attackAt, 4); // OBS Insanity
}
const state = {
  config: presets.choices.at(-1).settings,
  full: true,
  won: true,
  phaseTicks: {},
  coreWindows: [],
  downs: 2,
  side: "east",
};
const report = (hits, change = {}) =>
  fightReport({
    encounter: { state: { ...state, ...change } },
    damageHistory: hits.map(([source, prayedCorrectly, effectiveDamage = 5], i) => ({
      tick: 10 + i,
      targetId: "player",
      source,
      effectiveDamage,
      prayedCorrectly,
    })),
  }).sections.slice(-2);
const safe = [
  ["Energy absorption"],
  ["Elidinis charged shot"],
  ["Akkha magic", true],
  ["Warden range", false, 0],
];
const [solo, practice] = report(safe);
assert.deepEqual(
  solo.rows.map(([, status]) => status),
  ["Met", "Met"],
);
assert.deepEqual(practice.rows, [
  ["Team required", "2+ players"],
  ["Setup", "Ready"],
  ["Avoidable hits", "0"],
]);
const [incomplete, failure] = report(
  [
    ...safe,
    ["Zebak range", false],
    ["Red lightning"],
    ["Floor slam"],
    ["Imprisonment"],
    ["Siphon shockwave"],
    ["Kephri impact", true],
    ["Tumeken drones"],
  ],
  { won: false },
);
assert.equal(incomplete.rows[0][1], "Incomplete");
assert.deepEqual(failure.rows.slice(-2), [
  ["Avoidable hits", "7"],
  ["First hit", "Zebak range · 0:08.4"],
]);
assert.match(
  report([], { full: false, config: presets.choices[0].settings })[1].rows[1][1],
  /Phase 1 start.*Insanity/,
);

// An interrupted core with two damage splats from one tick. Count the
// final hit once and exclude the unused tail of the exposure.
{
  const run = {
    ...state, tick: 26,
    coreWindows: [{ down: 1, opensAt: 10, closesAt: 31, maxHp: 300 }],
    attackTime: { "Core 1": { ticks: 3, idle: 1 } },
  };
  const damageHistory = [
    { tick: 3, targetId: "player", source: "Akkha magic", attackType: "magic", activePrayer: "ProtectRange",
      prayedCorrectly: false, effectiveDamage: 0 },
    { tick: 4, targetId: "player", source: "Warden range", attackType: "range", activePrayer: null,
      prayedCorrectly: false, effectiveDamage: 9 },
    { tick: 5, targetId: "player", source: "Floor slam", attackType: "typeless", effectiveDamage: 21 },
    { tick: 6, targetId: "player", source: "Energy absorption", effectiveDamage: 40 },
    { tick: 12, targetId: "core", source: "PlayerAttack", hpBefore: 90, hpAfter: 40 },
    { tick: 12, targetId: "core", source: "PlayerAttack", hpBefore: 40, hpAfter: 0 },
  ];
  const section = (name) => fightReport({ encounter: { state: run }, damageHistory }).sections
    .find(({ title }) => title.startsWith(name))?.rows;
  assert.deepEqual(section("Damage on avoidable hits · 30 HP"), [["Largest source", "Floor slam · 21 HP"]]);
  assert.deepEqual(section("First missed"), [
    ["0:01.8 · Akkha magic", "Ranged → Magic"],
    ["0:02.4 · Warden range", "Off → Ranged"],
  ]);
  assert.deepEqual(section("Weapon ready"), [["Core 1", "1 of 3t · 0:00.6"]]);
  assert.deepEqual(section("Core efficiency"), [["Down 1", "1/3 ticks with damage · 50.0 DPS"]]);
  damageHistory.pop();
  run.tick = 14;
  assert.deepEqual(section("Core efficiency"), [["Down 1", "1/5 ticks with damage · 16.7 DPS"]]);
}

// Replay a complete fight. Rendering the same instant twice must leave
// the simulation untouched and produce identical positions after a seek.
const scene = { terrainHeights: { 32: { 34: 0, 37: 0 } }, YH: () => 1 };
// The drones are the game's objects: 9525 from four ticks before the
// strike, 9527 looping, 9524 from the strike, 9526, then nothing.
{
  const clips = [-4, -3, 0, 4].map((offset) => ({ offset }));
  const at = (time) => droneClip(clips, 40, time);
  assert.equal(at(35.9), null);
  assert.equal(at(36).clip.offset, -4);
  assert.equal(at(37.5).clip.offset, -3);
  assert.equal(at(40).clip.offset, 0);
  assert.equal(at(44.5).clip.offset, 4);
  assert.equal(at(45), null);
  assert.equal(droneClip(clips, undefined, 40), null);
  assert.equal(frameAt([4, 3, 4, 4, 4, 4, 4, 3], 31, true), 0); // 9527 loops each tick
  assert.equal(frameAt([6, 6, 6, 6, 6], 31, false), 4); // 9525 holds its last frame
  assert.equal(frameAt([6, 6, 6, 6, 6], 13, false), 2);
}
const seen = new Set();
const cleared = [];
let parity;
const result = await runScenario(scenarios[0], {
  onTick(tick, engine) {
    const {
      npcs,
      encounter: { state: s },
    } = engine.getState();
    const wave = s.waveHistory.at(-1);
    const events = engine.getLastTickEvents();
    const flights = events.flatMap((e) => e.projectiles ?? []);
    const boss = engine.worldState.getNpc("restored");
    if (s.phase === "siphons") {
      assert.equal(boss.npcTypeId, 11764);
      assert.equal(boss.untargetable, true);
      if (tick < s.siphonAt) assert.equal(s.skullTiles.length, 0);
      if (tick === s.siphonAt - 2) {
        assert.ok(events.some((e) => e.animations?.some((clip) => clip.clipId === "siphon")));
        assert.equal(flights.filter((f) => f.spotAnimId === 2226).length, 0);
      }
      if (tick === s.siphonAt) {
        assert.equal(flights.filter((f) => f.spotAnimId === 2226).length, wave.total);
        assert.equal(s.spawnAt - tick, 4);
      }
      const pulse = flights.filter((f) => f.spotAnimId === 2227);
      if (pulse.length) {
        parity ??= tick % 2;
        assert.equal(tick % 2, parity);
        assert.equal(pulse.length, wave.total);
      }
      for (const n of npcs.filter((n) => n.npcTypeId === 11772 && n.alive))
        assert.equal(n.lockedFacing, 1024);
      const spent = npcs.filter((n) => n.npcTypeId === 11773);
      if (spent.length) {
        seen.add("reversed skulls");
        for (const n of spent) {
          assert.ok(engine.worldState.getNpc(n.id).untargetable);
          assert.equal(n.facingAngle, 1056);
          assert.equal(n.actionFacing, 0);
        }
      }
      if (s.returnAt === tick) {
        assert.equal(tick - s.spawnAt, wave.clearTicks + 1);
        assert.equal(wave.reversed, wave.total);
        assert.equal(spent.length, 0);
        assert.equal(flights.filter((f) => f.spotAnimId === 2226).length, wave.total);
      }
    }
    if (s.returnAt != null && tick === s.returnAt + 1) {
      assert.equal(boss.npcTypeId, 11762);
      assert.equal(boss.untargetable, false);
      assert.equal(wave.reflected, undefined);
    }
    if (s.returnAt != null && tick === s.returnAt + 2) {
      assert.ok(wave.reflected > 0);
      assert.ok(
        events.some(
          (e) => e.type === "hitsplat_spawned" && e.targetId === "restored" && e.amount === wave.reflected,
        ),
      );
      cleared.push(wave.wave);
    }
    if (s.won) {
      const section = fightReport(engine.getState()).sections.find(({ title }) =>
        title.startsWith("Energy Siphon"),
      );
      assert.equal(section.rows.length, 4);
      assert.ok(s.attackTime.P1.ticks < s.phaseTicks.P1);
      assert.ok(s.attackTime.P3.ticks < s.phaseTicks.P3);
      for (const { down, opensAt, closesAt } of s.coreWindows) {
        const entry = s.attackTime["Core " + down];
        assert.ok(entry.ticks > 0 && entry.ticks <= closesAt - opensAt);
        assert.ok(entry.idle < entry.ticks);
      }
      assert.ok(section.rows.every(([, outcome]) => outcome.includes("HP reflected")));
    }
    if (s.energy.length) {
      assert.equal(markers(s).length, 0);
      assert.ok(markers(s, true).length);
      assert.equal(s.energyFrom.length, s.energy.length);
      // The packets are NPC 11769, one per tile, with statue charge bars.
      const packets = npcs.filter((n) => n.npcTypeId === 11769);
      assert.deepEqual(packets.map((n) => String(n.position)).sort(), s.energy.map(String).sort());
      for (const n of packets) assert.equal(engine.worldState.getNpc(n.id).facing, n.position[0] < 32 ? 512 : 1536); // OBS outward
      if (s.tick >= 4) assert.ok(npcs.some((n) => n.id === "west" && n.chargeBar));
      for (const id of Object.values(s.plinths)) assert.ok(id >= 45606 && id <= 45626);
      seen.add("obelisk");
    }
    seen.add(s.phase);
    if (s.bursts?.length) seen.add("skulls");
    if (s.arrivalAt != null) seen.add("arrival");
    if (s.defeatAt != null) seen.add("victory");
  },
});
assert.equal(result.outcome, "victory");
assert.deepEqual(cleared, [1, 2, 3, 4]);
for (const effect of [
  "obelisk",
  "waking",
  "shield",
  "falling",
  "core",
  "rising",
  "restoring",
  "arrival",
  "skulls",
  "reversed skulls",
  "enrage",
  "victory",
])
  assert.ok(seen.has(effect), effect);
console.log("Wardens feedback ok");
