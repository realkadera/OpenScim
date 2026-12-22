import { buildScene } from "../shared/buildScene.js";
import { mapSquare } from "./encounter.js";
import { ids } from "./actors.js";
import { wardensAudio } from "./effects.js";
import { markers } from "./floor.js";
import { clipTemple, drawPlatform, layeredFloorLocIds, loadPlatform } from "./platform.js";
import { drawObjects, loadObjects, obeliskBase } from "./objects.js";

// CACHE sequence and spot IDs. OBS 11762 east, west, both. Paired 11761 clips inferred.
const preload = (npcTypeId, idleSeqId, attackClips = {}, extra = {}) => ({
  npcTypeId,
  idleSeqId,
  attackClips,
  ...extra,
});
const renderConfig = {
  terrainMapSquare: mapSquare,
  // CACHE 15184: the lower floor includes the obelisk base (45627).
  // The upper plane fills the perimeter and adds the statue plinths.
  // Only the static placeholder (45747) is replaced by a live NPC. The
  // plinths (45605) change with the charge, and the obelisk's base (45627)
  // loses its bone pile under the live obelisk: objects.js draws both.
  // CACHE the floor tiles are objects whose patterns lie on their own base
  // (model 45432: 32 of 34 faces at the base's height), so they get the lift.
  locRender: { bounds: null, levels: [0, 1], excludedLocIds: [45747, 45605, obeliskBase], layeredFloorLocIds },
  spotAnimIds: [
    1446, 1447, 1481, 2266, 2148, 2196, 2253, 2255, 2199, 2200, 2212, 2220, 2221, 2222, 2223, 2226, 2228, 2234, 2236,
    2250, 2177, 2179, 2181, 2187, 2197, 2198, 2204, 2206, 2208, 2210, 2224, 2225, 2227, 2235, 2237, 2238, 2240,
    2241, 2214, 2215, 2156, 2157, 2158, 2159, 2216, 2217, 2218, 2219, 2229, 2230, 2231, 2232,
  ],
  preloadNpcTypes: [
    // CACHE paired dormant, background and destruction models.
    ...[11759, 11760].map((id) => preload(id, 9654, { sleep: 9669, restore: 9664 })),
    preload(11767, 9716, { enrage: 9718 }),
    preload(11768, 9717, { end: 9719 }),
    ...[11765, 11766].map((id) =>
      preload(id, 9696, { break0: 9691, break1: 9692, break2: 9693, break3: 9694, break4: 9695 }),
    ),
    preload(ids.obelisk, 9720, { charge: 9721 }),
    preload(ids.broken, 9723, {
      charge: 9724,
      beam: 9728,
      build: 9725,
      peak: 9726,
      skull: 9727,
      cool: 9729,
      converge: 9732,
      windmill: 9733,
      collapse: 9734,
    }),
    preload(ids.packet, 7571, { arrive: 9735 }, { walkSeqId: 7571 }), // OBS 7571 throughout, 9735 on the last tile
    preload(ids.skull, 9736),
    preload(ids.spent, 9736),
    ...[ids.west, ids.east].flatMap((side) => [
      preload(side.statue, 9665, { release: 9667, awaken: 9663 }, { walkSeqId: 9649 }),
      preload(side.core, 9704),
      preload(side.channel, 9683, { siphon: 9682, burst: 9681 }),
      preload(side.down, 9671, { kneel: 9670, collapse: 9662 }),
      ...side.shield.map((id) =>
        preload(id, 9653, { melee: 9659, range: 9660, magic: 9661, rise: 9672 }, { walkSeqId: 9649 }),
      ),
      preload(side.final, 9657, {
        // OBS 11762 uses the first three on the three- and four-tick
        // cycles and the slower three at Standard. 11761 inferred.
        ...{ east: 9675, west: 9677, both: 9679 },
        ...{ eastSlow: 9674, westSlow: 9676, bothSlow: 9678 },
        siphon: 9682,
        recoil: 9680,
        enrage: 9684,
        roar: 9685,
      }),
    ]),
    preload(11774, 9618, { spit: 9626 }),
    preload(11775, 9741, { throw: 9743 }),
    preload(11776, 9572, { fireball: 9577 }),
    preload(11777, 9760, { range: 9772, magic: 9774, toRange: 9776, toMagic: 9778 }),
  ],
};

export const presentation = (BaseScene) => ({
  kind: "wardens",
  audio: wardensAudio,
  renderConfig,
  sceneBuilder(context) {
    class WardensScene extends BaseScene {
      constructor() {
        super();
        // CACHE families repeated across many tiles in a single wave.
        this.spotAnimRenderer.setBatchableSpotAnimFamilies([
          [2220, 2221, 2222, 2223],
          // Keep the windmill warning separate. Grouped with the floor
          // warnings it exceeds the renderer's entire atlas allowance.
          [2236],
          [1446],
          [1447],
          [2197],
          [2198],
          [2234],
          [2235],
          [2196],
        ]);
        // CACHE pillar and floor effects repeat across hundreds of
        // tiles. Skip frame parts made entirely of degenerate triangles.
        this.spotAnimRenderer.setZeroAreaPartSkip([2234, 2235, 2236, 2220, 2221, 2222, 2223, 1446, 1447]);
      }
      async loadLocs(loader, entries) {
        await super.loadLocs(loader, entries);
        if (this._disposed) return;
        this.voidLoad ??= loadPlatform(this, loader);
        this.objectLoad ??= loadObjects(this, loader, entries);
        [this.platform, this.objects] = await Promise.all([this.voidLoad, this.objectLoad]);
        if (this._disposed) {
          this.platform.dispose();
          this.objects.dispose();
        }
      }
      isLocsLoaded() {
        return !!this.platform && !!this.objects && super.isLocsLoaded();
      }
      // The channeling forms have the same models but a different idle.
      // Refresh just this render instance, including when seeking backwards.
      syncNpcInstances(npcs, ...rest) {
        const boss = npcs?.find((n) => n.id === "restored" && n.alive);
        if (boss) {
          const id = this.getNpcRenderInstanceId(boss.id);
          const drawn = this.npcInstanceManager.instanceRegistry.get(id);
          if (drawn && drawn.npcTypeId !== boss.npcTypeId && this.isNpcTypeLoaded(boss.npcTypeId))
            this.npcInstanceManager.removeInstance(id);
        }
        return super.syncNpcInstances(npcs, ...rest);
      }
      build(input, ...rest) {
        const s = input.simulationState?.encounter?.state;
        if (!s?.phase) return super.build(input, ...rest);
        const options = input.options ?? {};
        if (this.markerState !== s || this.markerMode !== options.renderMode) {
          this.markerState = s;
          this.markerMode = options.renderMode;
          this.tiles = markers(s, options.renderMode === "2d");
        }
        const frame = this.tiles.length
          ? {
              ...input,
              options: { ...options, showTileMarkers: true },
              tileMarkers: [...(options.showTileMarkers ? (input.tileMarkers ?? []) : []), ...this.tiles],
            }
          : input;
        const queue = super.build(frame, ...rest);
        if (this.platform && options.renderMode !== "2d") {
          const time = input.interpolatedTick ?? s.tick;
          if (["final", "siphons", "enrage"].includes(s.phase)) drawPlatform(this, queue, s, time, rest[0]);
          else {
            clipTemple(this, queue, rest[0]);
            const live = input.simulationState.npcs?.some((n) => n.npcTypeId === ids.obelisk);
            drawObjects(this, queue, s, time, live);
          }
        }
        return queue;
      }
      dispose(...rest) {
        this.platform?.dispose();
        this.objects?.dispose();
        return super.dispose?.(...rest);
      }
    }
    return buildScene(WardensScene, renderConfig, context);
  },
  defaultCamera: { yaw: 0, pitch: -58, zoom: 285 }, // inferred
  presentation: {
    title: "The Wardens",
    tagline: "Tombs of Amascut • Solo",
    blurb: "Choose your opponent at the obelisk, expose its core and survive the final stand.",
    setupContext:
      "Block the orange east trough for Elidinis or the blue west trough for Tumeken. Switch styles at each shield and use melee on cores and siphons. Dodge the floor attacks. Start at any phase or the last row in Start at. Ctrl+R retries your start.",
    wikiUrl: "https://oldschool.runescape.wiki/w/Tombs_of_Amascut/Strategies#The_Wardens",
  },
});
