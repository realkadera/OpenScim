// Wardens practice starts use ordinary combat and the normal restart lifecycle.
import assert from "node:assert/strict";
import { runScenario, loadEnvironment } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/wardens.mjs";
import { attack } from "../tools/determinism/scenarios/common.mjs";
import { loadouts } from "../client/encounters/wardens/loadouts.js";
await loadEnvironment();
const { WardensEncounter } = await import("../client/encounters/wardens/encounter.js");
const { pursueTumeken } = await import("../client/encounters/wardens/actors.js");
const { setArenaConfig } = await import("../client/engine/arena.js");
const { isArenaFootprintWalkable, canFootprintStepInArena } =
  await import("../client/encounters/shared/npcMovement.js");
const { isNpcInAttackRange } = await import("../client/encounters/shared/npcAttack.js");

// Inferred pursuit. Require progress around both sides of the pillar,
// including the case where a greedy step straight ahead is blocked.
const f = new WardensEncounter();
f.configureRunStart({ wardenStart: "shield", wardenRoute: "east" });
setArenaConfig(f.getArenaConfig());
for (const position of [
  [22, 34],
  [24, 25],
  [24, 44],
  [30, 34],
  [21, 22],
  [43, 46],
]) {
  const npc = f.shieldNpc(),
    player = { id: "player", alive: true, position, size: 1 };
  const world = { getPlayer: () => player };
  for (let tick = 1; tick <= 40; tick++) {
    const moves = pursueTumeken(npc, { tick, world });
    if (!moves.length) break;
    const next = moves[0].path[0];
    assert.equal(moves[0].path.length, 1);
    assert.ok(canFootprintStepInArena(npc.position, next, { width: npc.size, height: npc.size }));
    assert.ok(isArenaFootprintWalkable(next, npc.size));
    npc.position = next;
  }
  assert.ok(isNpcInAttackRange(npc, player, 1), "unreachable " + position);
}
// Inferred Tumeken ejection beside the central pillar and the room
// boundary. The core must remain on a walkable edge of the 5x5 Warden.
for (const [southwest, player] of [
  [[34, 32], [30, 34]],
  [[26, 32], [34, 34]],
  [[39, 42], [43, 46]],
  [[21, 22], [21, 22]],
]) {
  const fight = new WardensEncounter();
  fight.configureRunStart({ wardenStart: "shield", wardenRoute: "east" });
  const npc = fight.shieldNpc();
  npc.position = southwest;
  fight.openCore({
    tick: 1,
    world: { getNpc: () => undefined, getPlayer: () => ({ position: player }) },
    spawnNpc() {}, despawnNpc() {},
  }, npc);
  const [x, y] = fight.coreTile;
  assert.ok(fight.getArenaConfig().walkableTiles.has(String(fight.coreTile)));
  assert.equal(Math.max(Math.abs(x - southwest[0] - 2), Math.abs(y - southwest[1] - 2)), 3);
}

// WIKI the shield recovers while idle. Inferred delay and amount.
// Wrong-style and zero-damage hits cannot keep an idle shield depleted.
for (const route of ["east", "west"]) {
  const fight = new WardensEncounter();
  fight.configureRunStart({ wardenStart: "shield", wardenRoute: route });
  const target = fight.shieldNpc();
  const damage = fight.getEngineRules().playerDamageOnNpc;
  fight.tick = 7;
  assert.equal(damage(15, { target, attack: { style: "melee" } }), 0);
  assert.equal(damage(0, { target, attack: { style: fight.style } }), 0);
  assert.equal(fight.lastShieldHit, 0);
  assert.equal(damage(10, { target, attack: { style: fight.style } }), 10);
  assert.equal(fight.lastShieldHit, 7);
}
// OBS hits launched before a channel land during it, and the hit that
// crosses 5% keeps its overkill. Inferred: nothing kills before enrage.
{
  const fight = new WardensEncounter();
  fight.configureRunStart({ wardenStart: "final", wardenRoute: "west" });
  const target = fight.restored();
  const damage = fight.getEngineRules().playerDamageOnNpc;
  const hit = (amount) => damage(amount, { target, attack: { style: "range" } });
  target.untargetable = true;
  fight.phase = "siphons";
  assert.equal(hit(30), 30);
  fight.phase = "final";
  target.untargetable = false;
  target.vitals.hp = Math.floor(target.vitals.maxHp * 0.06);
  assert.equal(hit(40), 40);
  assert.equal(hit(target.vitals.hp + 10), target.vitals.hp - 1);
  fight.phase = "restoring";
  assert.equal(hit(30), 0);
}
function practice(start, ticks, route = "west") {
  return {
    ...scenarios[0],
    ticks,
    mechanics: { wardenStart: start, wardenRoute: route, infiniteHealth: true },
    script() {},
  };
}
// CACHE budget rune crossbow + diamond bolts. Exercise the actual plan
// and projection, including the proc branch which can exceed the band.
let checked = false;
await runScenario(
  {
    ...practice("shield", 8, "east"),
    ...loadouts.budget,
    script(t, api) {
      attack(api, "shield");
    },
  },
  {
    onTick(t, e) {
      const shot = e.getAdjustedTheoreticalDps();
      if (!shot || shot.maxHit === 0) return;
      assert.ok(
        shot.maxHit <= Math.floor(Math.floor(shot.profileMaxHit * 0.6) * 1.15),
        "diamond " + JSON.stringify(shot),
      );
      checked = true;
    },
  },
);
assert.ok(checked);

// WIKI DPS calculator. Test the order of the shield range and the proc,
// including both crossbow specials and the separate ruby HP formula.
const { adjustShieldHit, shieldHitRange, coreDamage, exposeCore } =
  await import("../client/encounters/wardens/combatRules.js");
const base = {
  target: { id: "shield" },
  style: "range",
  diagnostics: { baseAttackRoll: 21000, baseDefenceRoll: 0, profileMaxHit: 100 },
  index: 0,
};
for (const [maxHitPercent, maximum] of [
  [115, 69],
  [120, 72],
  [126, 75],
  [132, 79],
]) {
  const profile = {
    kind: "singleHit",
    hit: {
      accuracy: { attackRollStages: [{ numerator: 2, denominator: 1 }] },
      proc: { kind: "maxHitBolt", maxHitPercent },
    },
  };
  const damage = { kind: "uniform", ...shieldHitRange({ ...base, profile, damage: { maximumInclusive: 100 } }) };
  const proc = {
    kind: "uniformDamage",
    maximumInclusive: maxHitPercent,
    guaranteed: true,
    chance: 0.1,
    effects: [{ effect: "heal" }],
  };
  const hit = { damage, proc };
  const adjusted = adjustShieldHit({ ...base, profile, hit });
  assert.deepEqual(adjusted.proc, { ...proc, maximumInclusive: maximum });
  assert.equal(proc.maximumInclusive, maxHitPercent);
  assert.equal(adjustShieldHit({ ...base, target: { id: "restored" }, profile, hit }), undefined);
  assert.equal(
    adjustShieldHit({
      ...base,
      profile: { hit: { proc: { kind: "rubyBolt" } } },
      hit: { damage, proc: { kind: "fixedDamage", damage: 100 } },
    }),
    undefined,
  );
}
for (const index of [0, 1]) {
  const profile = {
    kind: "independentMultiHit",
    minimumOnMiss: 8,
    accuracy: { attackRollStages: [{ numerator: 2, denominator: 1 }] },
  };
  const hit = { damage: { kind: "weighted", outcomes: [] } };
  const { damage } = adjustShieldHit({ ...base, index, hit, profile });
  assert.equal(damage.outcomes.length, 21);
  assert.equal(damage.outcomes[0].damage, 40);
  assert.equal(damage.outcomes.filter((o) => o.damage === 48).length, 13);
  assert.ok(Math.abs(damage.outcomes.reduce((s, o) => s + o.weight, 0) - 1) < 1e-10);
}
// OBS UIM Evelyn's two raids (levels 370 and 355): an Armadyl crossbow with ruby bolts (e), Rigour and salted
// Ranged 125 hit the shield for 19 to 29 on 22 shots, 29 shown as a maximum hit three times and 19 twice. The
// nearest level on offer is 350; the range is the same there (a third of the defence roll leaves 38%).
{
  const { shieldRange } = await import("../client/encounters/wardens/combatRules.js");
  let shot;
  await runScenario(
    {
      ...practice("shield", 10, "east"),
      mechanics: { wardenStart: "shield", wardenRoute: "east", infiniteHealth: true, wardenLevel: "350" },
      // CACHE item ids, as worn in the recording; the smelling salts are drunk before the fight.
      equipment: {
        head: 13199, cape: 28951, amulet: 19547, weapon: 11785, body: 27238, shield: 21000,
        legs: 27241, hands: 26235, boots: 31097, ring: 28307,
      },
      inventory: [27343],
      supplies: { equippedAmmo: { id: 9242 }, selectedSpell: null, spellbook: "standard" },
      script(t, api) {
        if (t === 2) api.act({ type: "offensivePrayer", prayer: "Rigour" });
        if (t >= 3) attack(api, "shield");
      },
    },
    {
      onTick(t, e) {
        const dps = e.getAdjustedTheoreticalDps();
        if (dps?.maxHit) shot = dps;
      },
    },
  );
  assert.equal(shot.baseMaxHit, 50);
  assert.deepEqual(shieldRange(shot.baseMaxHit, shot.baseAttackRoll, shot.baseDefenceRoll), {
    minimumInclusive: 19,
    maximumInclusive: 29,
  });
}
// WIKI core transfer. The second splat can only transfer remaining HP.
const window = exposeCore({ hp: 201, maxHp: 201 }, 10);
let hp = 201;
for (const maxHit of [22, 22]) hp -= coreDamage(window, 10, hp, { attackKind: "melee_stab", maxHit, damage: 0 });
assert.equal(hp, 0);
