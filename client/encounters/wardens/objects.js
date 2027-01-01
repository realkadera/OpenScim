import { droneCenters } from "./floor.js";

// CACHE the statues' plinths and the drones, drawn from the cache as the
// game spawns them during phase one. The plinth 45605 sits under each
// statue (5x5, level 1); 45606 to 45625 are its charge stages and 45626
// the charged one (attacks.js, plinth). The drones are 3x3 objects on model
// 46210: 45748 and 45750 for Elidinis, 45749 and 45751 for Tumeken. OBS the
// recorded object tile is the middle of its footprint, as the statue's
// plinth shows; the scene places objects by their south-west tile.
const sides = {
  west: { first: 45748, drone: 45750 },
  east: { first: 45749, drone: 45751 },
};
// CACHE every stage's meter (46 faces) lies on the plinth's top at its
// height, so the stages get the floor lift (locRender.layeredFloorLocIds).
const stages = Array.from({ length: 22 }, (_, i) => 45605 + i);
// CACHE the plinth's 22 lowest faces lie at the height of the squares
// 45589 beneath it on plane 0. The game draws plane 1 after plane 0, so the
// plinth wins; here the two tie in the depth test unless it is nudged
// toward the camera (reversed depth: larger is nearer). Too small to see.
const plinthBias = 0.000002;
// OBS for a strike on tick D (all 23 recordings): 45748 on 9525 from D-4,
// 45750 on 9527 from D-3, 9524 from D and 9526 from D+4, gone at D+5.
const clips = [
  [-4, "first", 9525],
  [-3, "drone", 9527],
  [0, "drone", 9524],
  [4, "drone", 9526],
];
const gone = 5;

// A copy of the cache's loc type that plays another sequence.
const playing = (locType, seqId) => Object.assign(Object.create(Object.getPrototypeOf(locType)), locType, { seqId });
// A copy of the cache's loc type with only some of its models.
const only = (locType, models) => Object.assign(Object.create(Object.getPrototypeOf(locType)), locType, { models });

// CACHE the obelisk's 5x5 base 45627 is the ring 45540 with the bone pile
// 46308. The live obelisk 11751 carries the same bone pile in the same
// place, and two copies tie in the depth test (the game draws back to
// front, so it shows one). The base is drawn here: the ring always, the
// bones only while that obelisk is absent (11752, the broken one, has none).
export const obeliskBase = 45627;

export async function loadObjects(scene, loader, entries) {
  const bases = entries.filter((e) => e.location?.id === 45605);
  if (bases.length !== 2) throw new Error("Missing Wardens plinths 45605");
  const renderers = [];
  const make = async (base, list, id, layeredFloorLocIds = []) => {
    const renderer = new scene.locRenderer.constructor();
    renderer.setTerrainHeights(scene.terrainHeights);
    await renderer.load(
      loader,
      list.map(([location, locType]) => ({ ...base, location, locType })),
      { bounds: null, levels: [0, 1], layeredFloorLocIds },
    );
    // A renderer's meshes start with a shared source ID. Give each its own
    // so the GPU cache keeps every stage (see platform.js, make).
    for (const [i, command] of renderer.cachedLocMeshes.entries()) {
      command.meshSource.id = id;
      command.meshId = id + (i ? "-" + i : "");
    }
    renderers.push(renderer);
    return renderer;
  };
  const objects = { plinths: {}, drones: {} };
  const centre = entries.find((e) => e.location?.id === obeliskBase);
  if (!centre) throw new Error("Missing Wardens obelisk base 45627");
  const [[ring, bones]] = centre.locType.models;
  // CACHE the ring has 312 flat faces at ground height, up to four deep.
  objects.ring = await make(centre, [[centre.location, only(centre.locType, [[ring]])]], "wardens-obelisk-ring", [
    obeliskBase,
  ]);
  objects.bones = await make(centre, [[centre.location, only(centre.locType, [[bones]])]], "wardens-obelisk-bones");
  for (const side of ["west", "east"]) {
    const base = bases.find((e) => e.location.localX < 32 === (side === "west"));
    objects.plinths[side] = new Map();
    for (const id of stages) {
      const location = { ...base.location, id };
      const plinth = await make(base, [[location, loader.loadLocType(id)]], `wardens-plinth-${side}-${id}`, stages);
      for (const command of plinth.cachedLocMeshes) command.depthBias = plinthBias;
      objects.plinths[side].set(id, plinth);
    }
    objects.drones[side] = [];
    for (const [offset, kind, seqId] of clips) {
      const id = sides[side][kind];
      const locType = playing(loader.loadLocType(id), seqId);
      const list = droneCenters(side).map(([x, y]) => [
        { ...base.location, id, localX: x - 1, localY: y - 1, type: 10, rotation: 0 },
        locType,
      ]);
      const renderer = await make(base, list, `wardens-drone-${side}-${seqId}`);
      const lengths = loader.loadSeqType(seqId)?.frameLengths ?? [30];
      objects.drones[side].push({ offset, renderer, lengths, loop: seqId === 9527 });
    }
  }
  objects.dispose = () => {
    for (const renderer of renderers) renderer.dispose();
  };
  return objects;
}

// The frame a sequence shows after `cycles` client cycles (30 a tick).
export function frameAt(lengths, cycles, loop) {
  const total = lengths.reduce((a, b) => a + b, 0);
  let left = loop ? ((cycles % total) + total) % total : Math.max(0, Math.min(cycles, total - 1));
  for (let i = 0; i < lengths.length; i++) {
    if (left < lengths[i]) return i;
    left -= lengths[i];
  }
  return lengths.length - 1;
}

// The clip a drone shows at `time`, and its cycles in, or null.
export function droneClip(list, strike, time) {
  if (strike == null || time < strike + list[0].offset || time >= strike + gone) return null;
  const clip = list.findLast((c) => time >= strike + c.offset);
  return { clip, cycles: (time - strike - clip.offset) * 30 };
}

export function drawObjects(scene, queue, s, time, obeliskShown = false) {
  const objects = scene.objects;
  if (!objects) return;
  queue.commands.push(...objects.ring.cachedLocMeshes);
  if (!obeliskShown) queue.commands.push(...objects.bones.cachedLocMeshes);
  for (const side of ["west", "east"]) {
    const plinth = objects.plinths[side].get(s.plinths?.[side] ?? 45605);
    if (plinth) queue.commands.push(...plinth.cachedLocMeshes);
    const shown = droneClip(objects.drones[side], s.droneStrikes?.[side], time);
    if (!shown) continue;
    const { clip, cycles } = shown;
    const frame = frameAt(clip.lengths, cycles, clip.loop);
    for (const frames of clip.renderer.animatedLocFrameMeshes.values())
      for (const command of frames[frame] ?? frames[0] ?? []) queue.commands.push(command);
  }
}
