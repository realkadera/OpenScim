// Verzik Vitur on her route (/verzik/): the room is drawn by the default scene, with her on her throne, the six
// pillars as the map objects the encounter places, and the first loadout worn. The fight is then ticked from here
// through her three phases, her hitpoints held at 1 to end each: her forms are drawn one after another, the webs of
// phase 3 are on the floor, and her death wins the fight, by the application's own loop.
// VERZIK_SHOTS=<directory> keeps pictures of the phases.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";

const origin = process.env.TEST_ORIGIN;
const shots = process.env.VERZIK_SHOTS;
const browser = await chromium.launch(browserOptions);

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.stack ?? String(error)));
  for (const [path, marker, probe] of [
    ["**/engine/SimulationEngine.js*", "this.encounter = options.encounter;", "if (options.encounter.kind === 'verzik') window.engine = this;"],
    ["**/encounters/shared/buildScene.js*", "const scene = new Scene();", "(window.scenes ||= []).push(scene);"],
  ]) {
    await page.route(path, async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      assert.ok(body.includes(marker));
      await route.fulfill({ response, body: body.replace(marker, marker + probe) });
    });
  }
  const shot = async (name) => {
    if (!shots) return;
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${shots}/${name}.png` });
  };
  // Ticks the fight until the encounter's snapshot passes `test` (a function of its state, as text): the player
  // attacks her current form, and with `kill` her hitpoints are held at 1 so that his next hit ends her phase.
  const tickTo = (test, { kill = false, most = 400 } = {}) =>
    page.evaluate(
      ([source, hold, limit]) => {
        const done = new Function("state", "return (" + source + ")(state)");
        const state = () => engine.getEncounterSnapshot().state;
        let ticks = 0;
        while (!done(state()) && ticks++ < limit) {
          const boss = engine.worldState.getNpcs().find((npc) => npc.role === "boss");
          if (boss?.alive && !boss.untargetable) {
            if (hold) engine.injectAction({ type: "setBossHp", hp: 1 });
            if (engine.player().attackTarget !== boss.id) engine.injectAction({ type: "attackTarget", targetId: boss.id });
          }
          engine.advanceTick(engine.player().position);
        }
        return state();
      },
      [test.toString(), kill, most],
    );
  const drawn = (actorId) => page.waitForFunction((id) => scene.npcInstanceManager.instanceRegistry.has(scene.getNpcRenderInstanceId(id)), actorId, { timeout: 60000 });

  // The engine and scene probes signal readiness even if unrelated media are still loading.
  await page.goto(origin + "/verzik/", { waitUntil: "commit", timeout: 120000 });
  await page.waitForFunction(() => window.engine && window.scenes, null, { timeout: 300000 });
  await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 60000 });
  await page.waitForFunction(() => document.title.startsWith("OSRS Verzik Vitur Simulator"));
  assert.equal(await page.evaluate(() => engine.getEncounterKind()), "verzik");
  // The scene that is drawn: the application builds more than one.
  await page.waitForFunction(() => {
    window.scene = window.scenes.find((each) => each.isTerrainLoaded() && each.isPlayerLoaded() && each.isNpcLoaded() && each.npcInstanceManager.instanceRegistry.has("verzik-p1"));
    return Boolean(window.scene);
  }, null, { timeout: 60000 });
  const start = await page.evaluate(() => ({
    boss: engine.worldState.getNpc("verzik-p1").vitals,
    pillars: engine.getEncounterSnapshot().state.pillars.length,
    weapon: engine.player().equipment.weapon,
    dawnbringer: engine.player().inventory.some((item) => item?.id === 22516),
    position: engine.player().position,
  }));
  assert.deepEqual(start, { boss: { hp: 1500, maxHp: 1500 }, pillars: 6, weapon: 22325, dawnbringer: true, position: [32, 19] });
  await shot("phase1");

  await page.evaluate(() => engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true }));
  // Phase 1: her shield breaks, the pillars fall, the Dawnbringer is gone, and she is in the middle.
  const second = await tickTo((state) => state.phase === "p2", { kill: true });
  assert.deepEqual([second.phase, second.pillars.length], ["p2", 0]);
  assert.equal(await page.evaluate(() => engine.player().inventory.some((item) => item?.id === 22516)), false);
  await drawn("verzik-p2");
  await shot("phase2");
  // Phase 2 to her last form.
  const third = await tickTo((state) => state.phase === "p3", { kill: true });
  assert.equal(third.phase, "p3");
  await drawn("verzik-p3");
  await shot("phase3");
  // The webs: on the floor, each an NPC to attack.
  const webs = await tickTo((state) => state.webs.length >= 6);
  assert.equal(webs.special, "webs");
  assert.ok(await page.evaluate(() => engine.worldState.getNpcs().filter((npc) => npc.id.startsWith("verzik-web")).length >= 6));
  await shot("webs");
  // Her death; the application's own loop wins the fight and shows the victory text of her descriptor.
  const dead = await tickTo((state) => state.phase === "dead", { kill: true });
  assert.equal(dead.phase, "dead");
  await page.waitForFunction(() => engine.getEncounterOutcome().phase === "victory" && document.body.innerText.includes("VERZIK VITUR DEFEATED"), null, { timeout: 120000 });
  await shot("victory");
  assert.deepEqual(errors, []);
  console.log("Verzik Vitur loaded on /verzik/, was drawn by the default scene, fought through her three phases and was won");
} finally {
  await browser.close();
}
