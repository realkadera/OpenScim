// Ocellus loads on his route and is drawn from the trimmed cache (his chamber's
// map square, on plane 1, and him); his fighting form is drawn as the fight
// starts; his attacks are heard as he travels, and a crack's strike; his shield
// broken, he breaks in the centre (14814); his second form and the Blade are
// drawn, the room's object of the Blade gone, and the border portals as the game's objects; his third form is drawn,
// the arms' rocks and the fallen arms as the game's objects, a destroyed
// quadrant's ruin; his fourth phase, the void under him, and his death, into
// the victory screen. The mechanics
// themselves are digested by the determinism harness
// (tools/determinism/scenarios/ocellus.mjs) and fought out in
// test/test-ocellus-rules.mjs.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";

const origin = process.env.TEST_ORIGIN;
const browser = await chromium.launch(browserOptions);

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.stack));
  // A model, an animation or a map square missing from the trimmed cache is logged, not thrown.
  page.on("console", (message) => message.text().includes("Empty container") && errors.push(message.text()));
  // The sounds it plays, by id (as test-archive-guardian.mjs hears them).
  await page.addInitScript(() => {
    window.soundIds = new WeakMap();
    window.playedSounds = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      playedSounds.push(soundIds.get(this.buffer));
      return start.apply(this, args);
    };
  });
  for (const [path, marker, probe] of [
    ["**/application.js*", "this.bufferCache.set(h2, h8);", "soundIds.set(h8,h2);"],
    ["**/engine/SimulationEngine.js*", "this.encounter = options.encounter;", "if (options.encounter.kind === 'ocellus') window.engine = this;"],
    // The first scene built is the fight's (a second, which draws nothing, follows it).
    ["**/encounters/shared/buildScene.js*", "const scene = new Scene();", "window.scene ??= scene;"],
  ]) {
    await page.route(path, async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      assert.ok(body.includes(marker));
      await route.fulfill({ response, body: body.replace(marker, marker + probe) });
    });
  }

  await page.goto(origin + "/ocellus/");
  await page.waitForFunction(() => window.engine && window.scene, null, { timeout: 60000 });
  await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 60000 });
  assert.equal(new URL(page.url()).pathname, "/ocellus/");
  // A click lets the page's audio start, as a player's would.
  await page.mouse.click(640, 700);

  // The first setup (loadouts.js): the Ascension crossbows with their bolts.
  const setup = await page.evaluate(() => {
    const { equipment, combatSupplies } = engine.player();
    return { weapon: equipment.weapon, ammo: combatSupplies.equippedAmmo.id };
  });
  assert.deepEqual(setup, { weapon: 34681, ammo: 34696 });

  // The scene stands on plane 1's terrain (presentation.js), not plane 0's.
  assert.equal(await page.evaluate(() => typeof scene.resolveSurfaceHeight), "function");
  // The room's object of the Blade (OBS: 62706 on the middle tile) stands there until the Blade comes.
  const bladeObjectHidden = () => page.evaluate(() => [...(scene.locRenderer.requestedHiddenLocIds ?? [])].includes(62706));
  assert.equal(await bladeObjectHidden(), false);

  // The fight starts: he is drawn in his fighting form (CACHE: 16674), and as he travels his attacks are heard
  // (OBS: 12519 the orange, 12516 the blue).
  await page.evaluate(() => engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true }));
  await page.waitForFunction(() => scene.npcInstanceManager.instanceRegistry.get("primary-npc")?.npcTypeId === 16674, null, { timeout: 30000 });
  await page.waitForFunction(() => playedSounds.includes(12519) || playedSounds.includes(12516), null, { timeout: 30000 });
  // The corridor's vines have closed behind the player (OBS: 62952), drawn by the encounter in the map's place (62951);
  // and the four censers in the room's corners, each with its option (censers.js; CACHE: 62693 to 62699).
  const corridor = await page.evaluate(() => {
    const drawn = scene.sceneObjectController.update({ state: { encounter: engine.getEncounterSnapshot() }, interpolatedTick: engine.worldState.tick });
    return {
      drawn: drawn.map((object) => object.data.locId).sort(),
      censers: drawn.filter((object) => object.id.startsWith("ocellus-censer")).map(({ data }) => `${data.localX},${data.localY} ${data.menu?.actions?.[0]}`).sort(),
      hidden: [...(scene.locRenderer.requestedHiddenLocIds ?? [])].includes(62951),
    };
  });
  assert.deepEqual(corridor, { drawn: [62693, 62695, 62697, 62699, 62952], censers: ["20,30 Interact", "20,52 Interact", "42,30 Interact", "42,52 Interact"], hidden: true });
  // In the quadrant he gathers, and a crack's strike is heard on the tile beside him (OBS: 12512).
  await page.waitForFunction(() => playedSounds.includes(12512), null, { timeout: 60000 });

  // His shield to 1 with the boss hitpoints control and a bolt: he breaks in the centre, and the application's
  // own loop ends the fight.
  await page.evaluate(() => engine.setBossHp(1));
  await page.waitForFunction(() => {
    if (engine.player().attackTarget !== "ocellus" && engine.getEncounterSnapshot().state.shield > 0) engine.injectAction({ type: "attackTarget", targetId: "ocellus" });
    return engine.getEncounterSnapshot().state.phase === "broken";
  }, null, { timeout: 60000, polling: 100 });
  await page.waitForFunction(() => scene.npcInstanceManager.instanceRegistry.get("primary-npc")?.animController?.primaryTrack?.clip?.seqId === 14814, null, { timeout: 30000, polling: 50 });

  // His second phase: his form 16675, the Blade drawn (CACHE: 16676), and the border portals drawn as the game's
  // objects, idle (62684) and charging (62685).
  await page.waitForFunction(() => engine.worldState.actors.has("ocellus-blade"), null, { timeout: 30000 });
  await page.waitForFunction(() => {
    const drawn = [...scene.npcInstanceManager.instanceRegistry.values()].map((instance) => instance.npcTypeId);
    return drawn.includes(16675) && drawn.includes(16676);
  }, null, { timeout: 30000 });
  // The Blade come, its object is gone from the middle tile (OBS: on the same tick, 5 of 5 raids).
  await page.waitForFunction(() => [...(scene.locRenderer.requestedHiddenLocIds ?? [])].includes(62706), null, { timeout: 30000 });
  const portals = await page.evaluate(() => {
    for (let tick = 0; tick < 40 && engine.getEncounterSnapshot().state.blade.charging.length === 0; tick++) engine.advanceTick(engine.getState().playerPosition);
    const encounter = engine.getEncounterSnapshot();
    const drawn = scene.sceneObjectController.update({ state: { encounter }, interpolatedTick: engine.worldState.tick });
    // Each over its lane: the recording gives a portal's middle (31,40 for the lane 39 to 40), placed by its
    // south-west tile (31,39; along the horizontal border, 33,41 at 32,41).
    const at = (id) => drawn.find((object) => object.id === id)?.data;
    const place = (data) => [data.localX, data.localY];
    return { count: drawn.length, locs: [...new Set(drawn.map((object) => object.data.locId))].sort(), vertical: place(at("ocellus-portal-31-40")), horizontal: place(at("ocellus-portal-33-41")) };
  });
  // With them the room's sword on the middle tile, swapped as the Blade came (OBS: 62707), and the corridor's vines.
  assert.deepEqual(portals, { count: 30, locs: [62684, 62685, 62693, 62695, 62697, 62699, 62707, 62952], vertical: [31, 39], horizontal: [32, 41] });
  // On to his third form (16677), in the north-east quadrant: the arms fall, and their rocks (62686 to 62690), the
  // fallen arms (62933 to 62936) and the quadrants' floor slabs (62924 to 62926, the map's hidden) are drawn as the
  // game's objects.
  const drawnLocs = () => {
    const encounter = engine.getEncounterSnapshot();
    return [...new Set(scene.sceneObjectController.update({ state: { encounter }, interpolatedTick: engine.worldState.tick }).map((object) => object.data.locId))].sort();
  };
  const voidLocs = await page.evaluate((drawn) => {
    const locs = new Function("return " + drawn)();
    for (let tick = 0; tick < 200 && engine.getEncounterSnapshot().state.phase !== "void"; tick++) engine.advanceTick([40, 49]);
    for (let tick = 0; tick < 8; tick++) engine.advanceTick([40, 49]);
    return locs();
  }, drawnLocs.toString());
  // With them each quadrant's corner pair (OBS: 62894 and 62895, the map's hidden), and the censers.
  assert.deepEqual(voidLocs, [62686, 62687, 62688, 62689, 62690, 62693, 62695, 62697, 62699, 62894, 62895, 62924, 62925, 62926, 62933, 62934, 62935, 62936]);
  // His first special, the Void Spin: its rubble lands on the player's tile as debris (62702), drawn as the game's object.
  const debris = await page.evaluate((drawn) => {
    const locs = new Function("return " + drawn)();
    for (let tick = 0; tick < 80 && !engine.getEncounterSnapshot().state.void.ground.some(({ kind }) => kind === "debris"); tick++) engine.advanceTick(engine.getState().playerPosition);
    return locs().includes(62702);
  }, drawnLocs.toString());
  assert.ok(debris);
  await page.waitForFunction(() => scene.npcInstanceManager.instanceRegistry.get("primary-npc")?.npcTypeId === 16677, null, { timeout: 30000 });
  // Three quadrants destroyed, the player jumping each arm to the next (voidPhase.js): the first's ruin (62943 to
  // 62945) drawn, and the fight ends for now.
  const ruins = await page.evaluate((drawn) => {
    const locs = new Function("return " + drawn)();
    const v = () => engine.getEncounterSnapshot().state.void;
    let ruin = null;
    // One rock a click (voidPhase.js): each arm's rocks from the near end, then the island beyond.
    const crossings = [[[31, 45], [31, 48], [31, 51], [27, 50]], [[27, 41], [24, 41], [21, 41], [21, 36]], [[31, 37], [31, 34], [31, 31], [35, 32]]];
    for (const [hp, path] of [[3900, crossings[0]], [2600, crossings[1]], [1300, crossings[2]]]) {
      const next = () => {
        const [x, y] = engine.getState().playerPosition;
        return path[path.findIndex((tile) => tile[0] === x && tile[1] === y) + 1];
      };
      const boss = engine.worldState.actors.get("ocellus");
      boss.vitals = { ...boss.vitals, hp };
      for (let tick = 0; tick < 40 && v().obliterating === null; tick++) engine.advanceTick(engine.getState().playerPosition);
      for (let tick = 0; tick < 30 && v().obliterating !== null && engine.getEncounterSnapshot().state.phase !== "end"; tick++) {
        engine.advanceTick(next());
        if (!ruin && v().ruins.length) ruin = locs().filter((id) => id >= 62937 && id <= 62948);
      }
    }
    return ruin;
  }, drawnLocs.toString());
  assert.deepEqual(ruins, [62943, 62944, 62945]);
  // His fourth phase, on the last quadrant: the map's floor objects hidden (the slabs drawn by the encounter, the last
  // quadrant's alone: 62924 and 62925 at the south-east); his hitpoints to 1 and the bolts kill him, into the victory
  // screen.
  const floor = await page.evaluate((drawn) => {
    const locs = new Function("return " + drawn)();
    for (let tick = 0; tick < 40 && !engine.getEncounterSnapshot().state.curse.active; tick++) engine.advanceTick(engine.getState().playerPosition);
    const slabs = scene.sceneObjectController.update({ state: { encounter: engine.getEncounterSnapshot() }, interpolatedTick: engine.worldState.tick }).filter((object) => object.id.startsWith("ocellus-slab-")).map((object) => object.id);
    const hidden = [...scene.locRenderer.requestedHiddenLocIds];
    return { hidden: hidden.includes(62924), blade: hidden.includes(62706), slabs };
  }, drawnLocs.toString());
  // (The Blade's object stays gone: it never returns.)
  assert.deepEqual(floor, { hidden: true, blade: true, slabs: ["ocellus-slab-southEast-62924", "ocellus-slab-southEast-62925"] });
  await page.waitForFunction(() => {
    const boss = engine.worldState.actors.get("ocellus");
    if (boss?.alive) {
      boss.vitals = { ...boss.vitals, hp: 1 };
      if (engine.player().attackTarget !== "ocellus") engine.injectAction({ type: "attackTarget", targetId: "ocellus" });
    }
    return engine.getEncounterOutcome().phase === "victory" && document.body.innerText.includes("OCELLUS DEFEATED");
  }, null, { timeout: 180000, polling: 200 });
  assert.deepEqual(errors, []);
  console.log("ocellus: ok");
} finally {
  await browser.close();
}
