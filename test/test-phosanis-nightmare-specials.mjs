// When Phosani's Nightmare's specials come (client/encounters/phosanis-nightmare/encounter.js, nextSpecial), over many
// runs, as three recorded kills have them (outside.wiki, 11/25 to 12/2026: 9 phases, 33 of her form's specials): the
// first after 2 to 5 attacks, the next after her spores or her flowers at once or an attack later, after any other 3 to 7
// turns later with her claws at most once among them.
import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/phosanis-nightmare.mjs";

const standing = scenarios.find((scenario) => scenario.name === "phosanis-nightmare/standing");
const turnOf = { magic: "a", range: "a", melee: "a", claws: "C", husks: "H", parasite: "P", curse: "U", spores: "S", flowers: "F", surge: "G" };
const firsts = [], afterLong = [], between = [];
let withClaws = 0;
for (let seed = 1; seed <= 20; seed++) {
  let turns = "";
  let over = false;
  // He attacks nothing, so that her shield never fails and one phase goes on.
  await runScenario({ ...standing, seed, ticks: 420, script() {} }, {
    onTick(tick, engine) {
      over ||= !["shield", "asleep"].includes(engine.getEncounterSnapshot().state.stage) || !engine.player().alive;
      if (over) return;
      for (const event of engine.getLastTickEvents()) {
        const clips = event.type === "inferno_visual" ? event.animations.filter(({ actorId }) => actorId === "phosanis-nightmare").map(({ clipId }) => clipId) : [];
        for (const clip of clips) turns += turnOf[clip] ?? "";
      }
    },
  });
  // Each stretch: the special it follows (none for the first), her turns, the special that ends it.
  const stretches = [...turns.matchAll(/([HPUSFG]?)([aC]*)(?=[HPUSFG])/g)].filter(([whole]) => whole.length > 0);
  stretches.forEach(([, after, turnsBetween], n) => {
    const claws = turnsBetween.split("C").length - 1;
    if (n === 0) {
      firsts.push(turnsBetween.length);
      assert.equal(claws, 0, "no claws before the first: " + turns);
    } else if (after === "S" || after === "F") {
      afterLong.push(turnsBetween.length);
      assert.equal(claws, 0, "no claws after her spores or flowers: " + turns);
    } else {
      between.push(turnsBetween.length);
      assert.ok(claws <= 1, "one set of claws at most: " + turns);
      withClaws += claws;
    }
  });
}
const all = (list, low, high) => list.every((count) => count >= low && count <= high);
assert.ok(firsts.length >= 15 && all(firsts, 2, 5), "first: " + firsts);
assert.ok(afterLong.length >= 15 && all(afterLong, 0, 1), "after her spores or flowers: " + afterLong);
assert.ok(between.length >= 30 && all(between, 3, 7), "between the others: " + between);
assert.ok(withClaws / between.length > 0.5 && withClaws < between.length, withClaws + " of " + between.length + " with her claws");

console.log("Phosani's Nightmare's specials come as often as in the recordings: " + between.length + " stretches read.");
