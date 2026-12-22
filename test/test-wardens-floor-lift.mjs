// The Wardens' floor tiles are game objects, not floor decorations, laid out the same way: a pattern on a base of
// its own at the base's height (loc 45643, model 45432: 32 of its 34 faces lie on the other two). With the two tied
// the grout broke up as the camera moved (the play-test of 2026-12-16). The encounter names them in
// locRender.layeredFloorLocIds, and they reach the merged mesh with the floor decorations' lifts.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";

const origin = process.env.TEST_ORIGIN;
const browser = await chromium.launch(browserOptions);

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.stack));
  for (const [path, probes] of [
    ["**/encounters/shared/buildScene.js*", [["const scene = new Scene();", "(window.scenes ||= []).push(scene);"]]],
    ["**/assets/rendering.js*", [
      ["const faceLifts = s.faceLifts;", "if (faceLifts) window.liftedEntries = (window.liftedEntries ?? 0) + 1;"],
    ]],
  ]) {
    await page.route(path, async (route) => {
      const response = await route.fetch();
      let body = await response.text();
      for (const [marker, probe] of probes) {
        assert.ok(body.includes(marker), marker);
        body = body.replace(marker, marker + probe);
      }
      await route.fulfill({ response, body });
    });
  }

  await page.goto(origin + "/wardens/");
  await page.waitForFunction(() => window.scenes?.some((scene) => scene.locRenderer.isLoaded()), null, { timeout: 90000 });
  const liftedEntries = await page.evaluate(() => window.liftedEntries ?? 0);
  // CACHE 15184 holds 354 of loc 45643 and 22 each of 45644 and 45645.
  assert.ok(liftedEntries >= 398, `${liftedEntries} floor tiles merged with lifts`);
  assert.deepEqual(errors, []);
  console.log("wardens floor lift ok");
} finally {
  await browser.close();
}
