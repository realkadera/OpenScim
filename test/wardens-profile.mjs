// Opt-in diagnostics. The app drives the frames. Only the warmup advances
// ticks directly so the profile measures the hazards, not the setup menu.
// Run with WARDENS_PROFILE=1 on test/test-wardens.mjs and TEST_ORIGIN set.
export async function profileWardens(page) {
  const report = await page.evaluate(async () => {
    const original = scene.build;
    let frames = [];
    let peakLaunches = 0, lastTick;
    const resetMs = [];
    scene.build = function (...args) {
      const before = performance.now(),
        q = original.apply(this, args);
      const state = args[0].simulationState.encounter.state;
      const build = performance.now() - before;
      if (state.tick !== lastTick) {
        lastTick = state.tick;
        const launched = engine.getLastTickEvents().reduce((n, e) => n + (e.projectiles?.length ?? 0), 0);
        peakLaunches = Math.max(peakLaunches, launched);
      }
      frames.push({
        before,
        build,
        commands: q.commands.length,
        phase: state.phase,
        tick: state.tick,
      });
      return q;
    };
    const gpu = document.createElement("canvas").getContext("webgl2");
    const info = gpu?.getExtension("WEBGL_debug_renderer_info");
    const renderer = info ? gpu.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown";
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const rows = [];
    const percentile = (values, p) =>
      Number(values.sort((a, b) => a - b)[Math.floor((values.length - 1) * p)].toFixed(2));
    try {
      for (const [start, warmup, phase] of [
        ["obelisk", 30, "obelisk"], // Overlapping drone volleys and energy feeds
        ["shield", 5, "shield"],
        ["wave4", 5, "siphons"],
        ["enrage", 2, "enrage"],
        ["lastRow", 1, "enrage"],
      ]) {
        const cfg = { wardenStart: start, infiniteHealth: true, ancientHaste: true };
        frames = [];
        const reset = engine.encounter.reset;
        const beforeReset = performance.now();
        try {
          engine.encounter.reset = function () {
            reset.call(this, { encounterSeed: 31 });
          };
          engine.reset(undefined, undefined, cfg);
        } finally {
          engine.encounter.reset = reset;
        }
        engine.setMechanicsConfig({ ...engine.mechanicsConfig, ...cfg });
        resetMs.push(performance.now() - beforeReset);
        if (Object.keys(engine.getEncounterSnapshot().state.attackTime).length) throw Error("Stale practice data");
        if (start === "shield") {
          engine.encounter.patternIndex = 1; // Windmill first
          engine.encounter.beamAt = 1;
        }
        for (let i = 0; i < warmup; i++) engine.advanceTick(engine.getState().playerPosition);
        const ready = performance.now();
        while (!frames.some((f) => f.tick >= warmup && f.phase === phase)) {
          if (performance.now() - ready > 20000) throw Error("Missing " + start + " scene");
          await frame();
        }
        await frame();
        frames = [];
        peakLaunches = 0;
        lastTick = undefined;
        const startMs = performance.now();
        while ((performance.now() - startMs < 6000 || frames.length < 16) && performance.now() - startMs < 24000)
          await frame();
        if (frames.length < 2) throw Error("No frames for " + start);
        const elapsed = frames.at(-1).before - frames[0].before;
        const intervals = frames.slice(1).map((f, i) => f.before - frames[i].before);
        rows.push({
          start,
          phases: [...new Set(frames.map((f) => f.phase))].join("/"),
          frames: frames.length,
          fps: Number(((1000 * intervals.length) / elapsed).toFixed(2)),
          buildMsP95: percentile(frames.map((f) => f.build), 0.95),
          peakLaunches,
          frameMsP95: percentile(intervals, 0.95),
          buildMsP50: percentile(
            frames.map((f) => f.build),
            0.5,
          ),
          commandsP50: percentile(
            frames.map((f) => f.commands),
            0.5,
          ),
        });
      }
    } finally {
      scene.build = original;
    }
    const batches = scene.spotAnimRenderer.batchFamilies.map(({ ids, status, boundBytes }) =>
      ({ effects: ids.join("/"), status, boundBytes: boundBytes ?? "—" }));
    return { renderer, width: innerWidth, height: innerHeight, rows, batches, resetMs };
  });
  console.log(report.renderer, report.width, report.height);
  console.table(report.rows);
  console.log("Reset times (ms) in scene order", report.resetMs.map((n) => n.toFixed(2)));
  console.table(report.batches);
  return report;
}
