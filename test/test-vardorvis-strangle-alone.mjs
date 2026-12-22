// Vardorvis's strangle comes alone (client/encounters/vardorvis/encounter.js). OBS (88 strangles in 34 recorded
// fights): no head and no dart from its slot until he has let go; one slash while he holds the player, 5 ticks after
// it (awakened: 3); and it never follows an axe set that brought a head.
import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/vardorvis.mjs";

for (const [name, slashAfter] of [["vardorvis/kill", 5], ["vardorvis/awakened-fight", 3]]) {
  const strangles = [];
  for (const seed of [1, 2, 3]) {
    const heads = new Set();
    let open = null, wasDue = false;
    await runScenario({ ...scenarios.find((scenario) => scenario.name === name), seed }, {
      onTick(tick, engine) {
        const fight = engine.encounter;
        const newHead = fight.heads.some(({ actor }) => !heads.has(actor.id));
        for (const { actor } of fight.heads) heads.add(actor.id);
        if (fight.strangleDue && !wasDue) assert.equal(fight.setHasHead, false, `${name} ${seed}: a strangle after a set with a head, tick ${tick}`);
        wasDue = fight.strangleDue;
        if (fight.held?.start === tick) strangles.push((open = { start: tick, slashes: [] }));
        const over = open && fight.held === null && tick > open.start + slashAfter;
        if (over) open = null;
        if (!open) return;
        assert.ok(!newHead, `${name} ${seed}: a head during the strangle, tick ${tick}`);
        assert.notEqual(fight.lastDartTick, tick, `${name} ${seed}: a dart during the strangle, tick ${tick}`);
        if (fight.boss?.combat.lastAttackTick === tick && tick > open.start) open.slashes.push(tick - open.start);
      },
    });
  }
  assert.ok(strangles.length >= 3, `${name}: strangles to look at (${strangles.length})`);
  // The slash is missing only where the run ended or he died first.
  assert.ok(strangles.every(({ slashes }) => slashes.every((after) => after === slashAfter)), `${name}: ${JSON.stringify(strangles)}`);
  assert.ok(strangles.some(({ slashes }) => slashes.length === 1), `${name}: he slashes while he holds the player`);
}
console.log("Vardorvis's strangle comes alone, as recorded");
