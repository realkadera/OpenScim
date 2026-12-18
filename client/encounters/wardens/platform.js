import { rowWidth, supported } from "./floor.js";
// CACHE 15184 and 15696 objects whose flat faces lie on one another at one
// height, which tie in the depth test unless ordered: the floor tiles
// 45643-45645, the obelisk ring 45627 (in objects.js), the centre pieces
// 45594 and 45595, the gate floors 45039, 45043 and 45584 (level 1 and 3),
// and the final room's floor pieces 45658, 45664 and 45681-45720.
export const layeredFloorLocIds = [
  45039, 45043, 45584, 45594, 45595, 45643, 45644, 45645, 45658, 45664,
  ...Array.from({ length: 40 }, (_, i) => 45681 + i),
];
const identity = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

// CACHE animated scenery extends across the entire map square. Bound each
// model across all its animation frames, including the transparent parts.
// Local models share vertex buffers and vary by rotation and translation.
function sceneryBounds(renderer) {
  const sizes = new WeakMap(),
    bounds = new Map();
  for (const frames of renderer.animatedLocFrameMeshes.values()) {
    let radius = 0;
    for (const frame of frames)
      for (const cmd of frame) {
        const { positions, modelMatrix: m } = cmd;
        if (!positions || !m) continue;
        let size = sizes.get(positions);
        if (size === undefined) {
          let squared = 0;
          for (let i = 0; i < positions.length; i += 3)
            squared = Math.max(squared, positions[i] ** 2 + positions[i + 1] ** 2 + positions[i + 2] ** 2);
          size = Math.sqrt(squared);
          sizes.set(positions, size);
        }
        radius = Math.max(radius, size * Math.hypot(m[0], m[1], m[2]));
      }
    for (const frame of frames) for (const cmd of frame) if (radius) bounds.set(cmd, radius);
  }
  return bounds;
}

// Extract the six clip planes from projection * view. A rock is hidden
// only when its entire bounding sphere lies outside one of the planes.
function viewPlanes(camera) {
  const p = camera?.getProjectionMatrix?.(),
    v = camera?.getViewMatrix?.();
  if (!p || !v) return null;
  const planes = [];
  for (let axis = 0; axis < 3; axis++)
    for (const sign of [-1, 1]) {
      const a = p[3] + sign * p[axis],
        b = p[7] + sign * p[axis + 4],
        c = p[11] + sign * p[axis + 8],
        d = p[15] + sign * p[axis + 12];
      const row = (i) => a * v[i] + b * v[i + 1] + c * v[i + 2] + d * v[i + 3];
      const x = row(0),
        y = row(4),
        z = row(8),
        length = Math.hypot(x, y, z);
      if (length) planes.push([x / length, y / length, z / length, row(12) / length]);
    }
  return planes;
}

function drawRoom(room, queue, planes) {
  const commands = queue.commands,
    start = commands.length;
  room.renderLocs(queue);
  clipScenery(commands, start, room.boundsByCommand, planes);
}

// The temple's upper gallery adds animated scenery well beyond the
// camera. Keep static geometry (including both floors) intact.
export function clipTemple(scene, queue, camera) {
  const planes = viewPlanes(camera);
  if (!planes) return;
  const renderer = scene.locRenderer;
  if (scene.templeMeshes !== renderer.cachedLocMeshes) {
    scene.templeMeshes = renderer.cachedLocMeshes;
    scene.templeBounds = sceneryBounds(renderer);
  }
  clipScenery(queue.commands, 0, scene.templeBounds, planes);
}

function clipScenery(commands, start, bounds, planes) {
  if (!planes || !bounds?.size) return;
  let write = start;
  outer: for (let i = start; i < commands.length; i++) {
    const cmd = commands[i],
      r = bounds.get(cmd);
    if (r) {
      const m = cmd.modelMatrix;
      for (const plane of planes) {
        if (plane[0] * m[12] + plane[1] * m[13] + plane[2] * m[14] + plane[3] < -r) continue outer;
      }
    }
    commands[write++] = cmd;
  }
  commands.length = write;
}

// CACHE 15696 has scenery on three planes. Only the 147 decorations on
// plane 1 form the playable platform. Plane 2 is the collapsed floor.
export const finalSquare = { x: 61, y: 80 };

export async function loadPlatform(scene, loader) {
  const { mapLoader } = scene.lastTerrainArgs;
  const [map, terrain] = await Promise.all([
    mapLoader.loadLocations(finalSquare.x, finalSquare.y),
    mapLoader.loadMapSquare(finalSquare.x, finalSquare.y),
  ]);
  if (!map || !terrain) throw new Error("Missing Wardens final map 15696");
  // Anchor both planes to the actor surface without mutating the shared
  // map cache. CACHE local (32,37) is the centre of the last intact row.
  const offset = scene.terrainHeights[32][37] - terrain.tileHeights[1][32][37];
  const terrainHeightPlanes = terrain.tileHeights
    .slice(0, 2)
    .map((plane) => plane.map((column) => column.map((height) => height + offset)));
  const entries = map.locations
    .filter((loc) => loc.level === 0 || loc.level === 1)
    .map((location) => ({
      location,
      locType: loader.loadLocType(location.id),
      terrainHeightPlanes,
      mapSquareOffset: { x: 0, y: 0 },
      terrainContextOrigin: { x: 0, y: 0 },
    }))
    .filter((e) => e.locType);
  const tiles = entries.filter(({ location: l }) => l.level === 1 && l.id >= 45646 && l.id <= 45648);
  const make = async (locations, id) => {
    const renderer = new scene.locRenderer.constructor();
    renderer.setTerrainHeights(terrainHeightPlanes[0]);
    await renderer.load(loader, locations, { bounds: null, levels: [0, 1], layeredFloorLocIds });
    for (const [i, command] of renderer.cachedLocMeshes.entries()) {
      // Each renderer starts with the same source ID. The GPU cache keys
      // on the source, so otherwise every row evicts the previous one
      // and forces a rebuild on every frame. Parts share the same source.
      command.meshSource.id = id;
      command.meshId = id + (i ? "-" + i : "");
    }
    renderer.boundsByCommand = sceneryBounds(renderer);
    return renderer;
  };

  const room = await make(
    entries.filter((e) => e.location.level === 1 && !tiles.includes(e)),
    "wardens-15696",
  );
  const ruins = await make(
    entries.filter((e) => e.location.level === 0),
    "wardens-ruins",
  );
  const rows = [],
    templates = new Map();
  // OBS/CACHE actual decoration placements, partitioned for row loss.
  for (let y = 37; y <= 45; y++) {
    const row = tiles.filter(({ location: l }) => l.localY === y);
    if (row.length !== rowWidth(y)) throw new Error("Incomplete Wardens floor at " + y);
    const intact = await make(row, "wardens-row-" + y);
    intact.tiles = new Map();
    // Keep a single draw for intact rows. Only split the breaking row.
    if (y > 37)
      for (const entry of row) {
        // CACHE flat decorations repeat across the platform. Each model and
        // orientation needs one renderer, translated only during a row break.
        const { id, localX: x, type, rotation } = entry.location;
        const key = [id, type, rotation].join("-");
        if (!templates.has(key)) {
          templates.set(key, { x, y, renderer: await make([entry], "wardens-tile-" + key) });
        }
        const template = templates.get(key);
        const modelMatrix = identity();
        modelMatrix[12] = x - template.x;
        modelMatrix[13] = y - template.y;
        intact.tiles.set(
          x,
          template.renderer.cachedLocMeshes.map((cmd) => ({ ...cmd, modelMatrix })),
        );
      }
    rows.push(intact);
  }
  // CACHE plane 2 holds the collapsed floor ("Void", 45720..45738): two
  // template rows for each floor row from the north, one for a tile as it
  // falls and one once the tile south of it has gone too. OBS 14 raids
  // place them tile for tile on the fall tick.
  const voidLocs = map.locations.filter((l) => l.level === 2 && l.id >= 45720 && l.id <= 45745);
  const minX = Math.min(...voidLocs.map((l) => l.localX));
  const templateRows = [...new Set(voidLocs.map((l) => l.localY))].sort((a, b) => b - a);
  const voids = new Map(),
    voidTemplates = new Map(),
    voidEntries = new Map();
  for (const location of voidLocs) {
    const index = templateRows.indexOf(location.localY);
    const x = location.localX - minX + 32 - Math.floor(rowWidth(45) / 2),
      y = 45 - Math.floor(index / 2);
    const key = [location.id, location.type, location.rotation].join("-");
    const entry = {
      location: { ...location, level: 1, localX: x, localY: y },
      locType: loader.loadLocType(location.id),
      terrainHeightPlanes,
      mapSquareOffset: { x: 0, y: 0 },
      terrainContextOrigin: { x: 0, y: 0 },
    };
    if (entry.locType) voidEntries.set([x, y, index % 2].join(), entry);
    if (!voidTemplates.has(key) && entry.locType) {
      voidTemplates.set(key, { x, y, renderer: await make([entry], "wardens-void-" + key) });
    }
    const template = voidTemplates.get(key);
    if (!template) continue;
    const modelMatrix = identity();
    modelMatrix[12] = x - template.x;
    modelMatrix[13] = y - template.y;
    voids.set([x, y, index % 2].join(), template.renderer.cachedLocMeshes.map((cmd) => ({ ...cmd, modelMatrix })));
  }
  // A row gone whole is drawn as one model, as an intact row is, in its
  // two arrangements: north of a standing row, each tile in its first form;
  // north of a row gone too, in its second where that row reaches.
  const voidRows = new Map();
  for (let y = 38; y <= 45; y++) {
    const half = Math.floor(rowWidth(y) / 2);
    for (const southGone of [false, true]) {
      const row = [];
      for (let x = 32 - half; x <= 32 + half; x++) {
        const form = southGone && y > 38 && Math.abs(x - 32) < rowWidth(y - 1) / 2 ? 1 : 0;
        const entry = voidEntries.get([x, y, form].join());
        if (entry) row.push(entry);
      }
      if (row.length) voidRows.set([y, southGone].join(), await make(row, "wardens-void-row-" + y + (southGone ? "-south" : "")));
    }
  }
  return {
    room,
    ruins,
    rows,
    voids,
    voidRows,
    dispose() {
      room.dispose();
      ruins.dispose();
      for (const { renderer } of templates.values()) renderer.dispose();
      for (const { renderer } of voidTemplates.values()) renderer.dispose();
      for (const row of rows) row.dispose();
      for (const row of voidRows.values()) row.dispose();
    },
  };
}

export function drawPlatform(scene, queue, s, time, camera) {
  if (!scene.terrainHeights || !scene.cachedTerrainMeshes?.length) return;
  if (!queue.commands.some((c) => scene.cachedTerrainMeshes.includes(c))) return;
  // The temple contains many static meshes. Index them once per load.
  if (scene.tombTerrain !== scene.cachedTerrainMeshes || scene.tombLocs !== scene.locRenderer.cachedLocMeshes) {
    scene.tombTerrain = scene.cachedTerrainMeshes;
    scene.tombLocs = scene.locRenderer.cachedLocMeshes;
    scene.tombFrames = new Set([...scene.tombTerrain, ...scene.tombLocs]);
    for (const frames of scene.locRenderer.animatedLocFrameMeshes.values())
      for (const frame of frames) for (const command of frame) scene.tombFrames.add(command);
  }
  // CACHE 2250. The transparent part of Ba-Ba's rock projects a long
  // vertical streak across the pit. Retain the falling model and warning.
  let kept = 0;
  for (const c of queue.commands) {
    if (scene.tombFrames.has(c)) continue;
    if (c.meshId?.startsWith("spotanim-2250-frame-") && c.meshId.endsWith("-transparent")) continue;
    queue.commands[kept++] = c;
  }
  queue.commands.length = kept;
  const { room, ruins, rows, voids, voidRows } = scene.platform;
  const planes = viewPlanes(camera);
  drawRoom(ruins, queue, planes);
  drawRoom(room, queue, planes);
  for (let y = 37; y <= s.edge; y++) if (y !== s.fall?.y) rows[y - 37].renderLocs(queue);
  if (s.fall?.y === s.edge) {
    // OBS 2228 carries away each removed tile. Never also draw the slab.
    for (const [x, commands] of rows[s.edge - 37].tiles) {
      if (s.fall.at[x] > s.tick) queue.commands.push(...commands);
    }
  }
  // CACHE void tiles where the floor has gone. A tile uses its second form
  // once the tile south of it has fallen as well.
  const lost = (x, y) => y >= 38 && y <= 45 && Math.abs(x - 32) < rowWidth(y) / 2 && !supported([x, y], s);
  // Whether a row is whole, or gone whole, so that it can be drawn at once.
  const intact = (y) => y < 38 || (y <= s.edge && s.fall?.y !== y);
  const gone = (y) => y >= 38 && y > s.edge;
  for (let y = Math.max(38, s.edge); y <= 45; y++) {
    const whole = gone(y) && (intact(y - 1) || gone(y - 1)) && voidRows.get([y, gone(y - 1)].join());
    if (whole) {
      whole.renderLocs(queue);
      continue;
    }
    const half = Math.floor(rowWidth(y) / 2);
    for (let x = 32 - half; x <= 32 + half; x++)
      if (lost(x, y)) queue.commands.push(...(voids.get([x, y, lost(x, y - 1) ? 1 : 0].join()) ?? []));
  }
}
