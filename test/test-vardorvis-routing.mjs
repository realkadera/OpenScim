// Vardorvis's way to his target (client/encounters/vardorvis/encounter.js, routeTowards). WIKI: "he is able to chase
// after players with routefinding", so a pillar between them does not stop him; only when no tile he reaches the
// player from can be reached does he stand, and dart to catch up ("If Vardorvis is somehow unable to reach his target,
// he may either dart to them to catch up").
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { cacheZip, loadEnvironment, runScenario } from "../tools/determinism/harness.mjs";
import { attack, meleeGear } from "../tools/determinism/scenarios/common.mjs";

const skip = !existsSync(cacheZip) && `${cacheZip} is missing (npm run assets)`;
const LEAVES = 5;

// The player hits him in the middle, then on tick LEAVES walks to `tile`: his tile and what he was doing, each tick.
async function follow(tile, { onLeave } = {}) {
  const ticks = [];
  await runScenario({
    name: "vardorvis/routing-test", kind: "vardorvis", seed: 3, ticks: 20, start: [41, 22],
    mechanics: { infiniteHealth: true }, equipment: { ...meleeGear.equipment },
    script(tick, api) {
      if (tick === 1) attack(api, "vardorvis");
      if (tick !== LEAVES) return;
      attack(api, null);
      api.moveTo(...tile);
      onLeave?.(api);
    },
  }, {
    onTick(tick, engine) {
      const { boss, stuckTicks, catchUpTick } = engine.encounter;
      if (boss) ticks.push({ tick, at: [...boss.position], stuckTicks, catchUpTick });
    },
  });
  return ticks;
}
// Whether his 2 x 2 at `at` stands side by side with `tile` (melee reaches no diagonal).
const beside = ([x, y], [px, py]) => {
  const dx = Math.max(x - px, 0, px - (x + 1)), dy = Math.max(y - py, 0, py - (y + 1));
  return dx + dy === 1;
};

for (const [tile, pillar] of [[[36, 23], "36,24"], [[36, 29], "36,28"]]) {
  test(`he goes round the pillar at ${pillar} to a player at ${tile}`, { skip }, async () => {
    const ticks = await follow(tile);
    const arrives = ticks.find(({ at }) => beside(at, tile));
    assert.ok(arrives, "he reaches the player");
    assert.ok(arrives.tick <= LEAVES + 6, "at a run, without waiting: tick " + arrives.tick);
    assert.ok(ticks.every(({ catchUpTick }) => catchUpTick === null), "no catch-up dart");
    assert.ok(ticks.every(({ stuckTicks }) => stuckTicks === 0), "never stuck");
    for (let n = 1; n < ticks.length; n++) {
      const [a, b] = [ticks[n - 1].at, ticks[n].at];
      assert.ok(Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) <= 2, `two tiles a tick at most: ${a} to ${b}`);
    }
    assert.deepEqual(ticks.at(-1).at, arrives.at, "and stays there");
  });
}

test("with no route he stands, then darts to catch up", { skip }, async () => {
  await loadEnvironment();
  const { CollisionFlag } = await import("../client/engine/collision.js");
  const { getArenaCollisionMap } = await import("../client/engine/arena.js");
  // A wall down the arena, closed to him alone once the player is west of it.
  const wall = Array.from({ length: 11 }, (_, n) => [38, 21 + n]);
  const tile = [36, 26], routes = [];
  const ticks = await follow(tile, {
    onLeave({ engine }) {
      const map = getArenaCollisionMap(), { encounter } = engine;
      encounter.routeTowards = function (npc, target, context) {
        const closed = target.position[0] < 38;
        if (closed) for (const [x, y] of wall) map.flag(x, y, CollisionFlag.OBJECT);
        const route = Object.getPrototypeOf(this).routeTowards.call(this, npc, target, context);
        if (closed) for (const [x, y] of wall) map.unflag(x, y, CollisionFlag.OBJECT);
        if (closed) routes.push(route.length);
        return route;
      };
    },
  });
  assert.ok(routes.length > 0 && routes.every((steps) => steps === 0), "no route: " + routes);
  const dart = ticks.find(({ catchUpTick, tick }) => catchUpTick === tick);
  assert.ok(dart, "he darts");
  const waited = ticks.filter(({ tick, stuckTicks }) => tick < dart.tick && stuckTicks > 0);
  assert.ok(waited.length >= 2, "after two ticks stuck or more: " + waited.length);
  assert.ok(waited.every(({ at }) => at + "" === waited[0].at + ""), "standing still until then");
  assert.ok(beside(dart.at, tile), "he lands beside the player: " + dart.at);
});
