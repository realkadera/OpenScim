import assert from "node:assert/strict";
import {
  adjustShieldHit,
  coreDamage,
  coreIsExposed,
  exposeCore,
  nextSiphonThreshold,
  shieldRange,
  soloHp,
  usesDivine,
  divineGap,
} from "../client/encounters/wardens/combatRules.js";

// WIKI DPS calculator, solo raid HP before and after the rounding boundary.
assert.equal(soloHp(140,150),225);
assert.equal(soloHp(140,300),310);
assert.equal(soloHp(260,400),680);
assert.equal(soloHp(880,500),2640);
assert.equal(soloHp(4500,500,true),6750);

// WIKI DPS calculator. Minimum, next interpolation step and upper cap.
for (const [roll, low, high] of [
  [0, 15, 35],
  [1779, 15, 35],
  [1780, 16, 36],
  [42100, 40, 60],
  [99999, 40, 60],
]) {
  assert.deepEqual(shieldRange(100, roll, 302), { minimumInclusive: low, maximumInclusive: high });
}
assert.deepEqual(shieldRange(68, 79056, 6766), { minimumInclusive: 27, maximumInclusive: 40 });

// WIKI DPS calculator replaces the whole damage band, including a
// minimum imposed by a spell. Do not change spells against the core.
const base = { kind: "uniform", ...shieldRange(10, 0, 100) };
const spell = { damage: { kind: "minimum", minimum: 5, base } };
const magic = { style: "magic", target: { id: "shield" }, hit: spell };
assert.equal(adjustShieldHit(magic).damage, base);
assert.equal(adjustShieldHit({ ...magic, target: { id: "core" } }), undefined);
assert.equal(spell.damage.kind, "minimum");
// OBS divines at 60.7% and above, Imprisonment at 58.6% and below.
for (const hp of [599, 600, 601]) assert.equal(usesDivine({ hp, maxHp: 1000 }), hp >= 600);
// OBS four casts between divines near 60%, eight from about two thirds.
for (const [hp, gap] of [[607, 4], [629, 4], [630, 8], [714, 8], [1000, 8]]) assert.equal(divineGap({ hp, maxHp: 1000 }), gap);

// WIKI health bands. Test the exact cutoffs and a fraction below each.
for (const [hp, ticks] of [
  [1000, 21],
  [800, 21],
  [799, 29],
  [600, 29],
  [599, 37],
  [1, 37],
]) {
  const window = exposeCore({ hp, maxHp: 1000 }, 40);
  assert.equal(coreIsExposed(window, 39), false);
  assert.equal(coreIsExposed(window, 40), true);
  assert.equal(coreIsExposed(window, 40 + ticks - 1), true);
  assert.equal(coreIsExposed(window, 40 + ticks), false);
}
assert.throws(() => exposeCore({ hp: 0, maxHp: 1000 }, 40), RangeError);

const vitals = { hp: 1000, maxHp: 1000 };
const window = exposeCore(vitals, 40);
const melee = { attackKind: "melee_stab", maxHit: 55, damage: 0 };
const ranged = { attackKind: "ranged", maxHit: 55, damage: 12 };
assert.equal(coreDamage(null, 40, vitals.hp, melee), 0);
vitals.hp -= coreDamage(window, 40, vitals.hp, melee);
assert.equal(vitals.hp, 725);
assert.equal(window.closesAt, 61);
assert.equal(coreDamage(window, 60, vitals.hp, ranged), 60);
assert.equal(coreDamage(window, 61, vitals.hp, melee), 0);
assert.equal(coreDamage(window, 60, 10, melee), 10);
assert.equal(coreDamage(window, 60, 0, melee), 0);
assert.equal(exposeCore(vitals, 80).closesAt, 109);

for (const [completed, threshold] of [80, 60, 40, 20].entries()) {
  const hp = threshold * 10;
  assert.equal(nextSiphonThreshold({ hp: hp + 1, maxHp: 1000 }, completed), null);
  assert.equal(nextSiphonThreshold({ hp, maxHp: 1000 }, completed), threshold);
  assert.equal(nextSiphonThreshold({ hp, maxHp: 1000 }, completed + 1), null);
}
assert.equal(nextSiphonThreshold({ hp: 1, maxHp: 1000 }, 0), 80);
assert.equal(nextSiphonThreshold({ hp: 0, maxHp: 1000 }, 3), null);
