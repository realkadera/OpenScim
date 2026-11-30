// The Crimson kisten (client/data/specialAttackDefinitions.js, client/engine/playerAttack/profiles.js and plan.js,
// client/assets/rendering.js): its Brutal Swing, WIKI (Crimson kisten) 50%, against crush, four accuracy rolls in one
// hit, 70-110% of the max hit with one success and 20% more at both ends for each further one; and its animations.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment();
const { getSpecialAttackDefinition } = await import("../client/data/specialAttackDefinitions.js");
const { selectPlayerAttackProfile } = await import("../client/engine/playerAttack/profiles.js");
const { getSuccessCountAttemptChances } = await import("../client/engine/playerAttack/plan.js");

const brutalSwing = getSpecialAttackDefinition(33631);
assert.equal(brutalSwing.energyCost, 50);
assert.equal(brutalSwing.defenceStyle, "melee_crush");
assert.equal(brutalSwing.animationId, 14255);

const profile = selectPlayerAttackProfile({ weaponId: 33631, formulaStyle: "melee_crush", isSpecialAttack: true, resources: { kind: "none" }, targetSize: 1, targetAttributes: [] });
assert.equal(profile.kind, "accuracyBranchedSplit");
assert.equal(profile.successCountRolls, 4);
const tenths = profile.branches.map((branch) => [branch.totalMinimum.ratio.numerator, branch.totalMaximum.ratio.numerator]);
assert.deepEqual(tenths, [[13, 17], [11, 15], [9, 13], [7, 11]], "four successes first, down to one");

// With one roll's chance p, the attempts taken in turn pick 4, 3, 2 or 1 successes with their binomial chances.
for (const p of [0.25, 0.5, 0.8]) {
  const chances = getSuccessCountAttemptChances(p, 4);
  let remaining = 1;
  const picked = chances.map((chance) => { const share = remaining * chance; remaining -= share; return share; });
  const binomial = (k) => [1, 4, 6, 4, 1][k] * p ** k * (1 - p) ** (4 - k);
  for (const [index, successes] of [4, 3, 2, 1].entries()) assert.ok(Math.abs(picked[index] - binomial(successes)) < 1e-12, `p ${p}, ${successes} successes`);
  assert.ok(Math.abs(remaining - binomial(0)) < 1e-12, `p ${p}, none`);
}
// Always hit: four successes.
assert.equal(getSuccessCountAttemptChances(1, 4)[0], 1);

console.log("ok: the Crimson kisten's Brutal Swing");
