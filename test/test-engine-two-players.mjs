import assert from "node:assert/strict";
import { runScenario } from "../tools/determinism/harness.mjs";
import { scenarios } from "../tools/determinism/scenarios/fixture.mjs";

// A run with two players (fixture/two-players): the second walks, prays and hits as the first does, and the run is
// the same every time it is played.
const scenario = scenarios.find(({ name }) => name === "fixture/two-players");
const seen = { positions: new Set(), prayers: new Set(), hitsBySecond: 0, hitsByFirst: 0, orders: new Set() };
const run = await runScenario(scenario, {
  onTick(tick, engine) {
    const second = engine.worldState.actors.get("player:1");
    seen.positions.add(second.position.join(","));
    if (second.activePrayer) seen.prayers.add(second.activePrayer);
    seen.orders.add(engine.pidOrder?.join(" "));
  },
  onRecorded({ engine }) {
    const history = (id) => engine.withPlayer(id, () => engine.getDamageHistory());
    const onPartner = (id) => history(id).filter((hit) => hit.source === "PlayerAttack" && hit.targetId === "sparring-partner").length;
    seen.hitsBySecond = onPartner("player:1");
    seen.hitsByFirst = onPartner("player");
  },
});
assert.equal(run.outcome, "victory", "the two of them kill the partner");
assert.ok(seen.positions.size > 2, "the second player walks: " + [...seen.positions].join(" "));
assert.ok(seen.positions.has("34,34"), "and goes where he was sent");
assert.deepEqual([...seen.prayers], ["ProtectMelee"], "the second player prays");
assert.ok(seen.hitsBySecond > 0, "the second player's attacks land: " + seen.hitsBySecond);
assert.ok(seen.hitsByFirst > 0, "and so do the first's: " + seen.hitsByFirst);
assert.ok([...seen.orders].every((order) => order === "player player:1" || order === "player:1 player"), "both are in the order");

// Played again, the run is the same tick for tick.
const again = await runScenario(scenario);
assert.deepEqual(again.digests, run.digests, "a two-player run is deterministic");
console.log("two players ok");
