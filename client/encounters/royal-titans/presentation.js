// What draws the Royal Titans: the default scene, with both titans' sequences and their elementals', the spot
// animations of their attacks, and the objects the game places as the fight goes, drawn from the encounter's
// snapshot: a wall's fire or icicles on each of its tiles, the Elemental Blast's safe tile, and the lava and ice at
// the sides of a titan that has landed on the strip. The ids are the game cache's (ids.js).
import { buildScene } from "../shared/buildScene.js";
import { royalTitansKind, royalTitansMapSquare, brandaId } from "./encounter.js";
import { royalTitansAudio } from "./audio.js";
import { npcTypeIds, seqIds, spotAnims, locIds, places, titanSize, platform, lateArena } from "./ids.js";

const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
// OBS: each is a loc of shape 10 but the safe tile, a ground decoration (shape 22). CACHE: each has an animation of
// its own, which the scene plays as the map's are.
const loc = (id, locId, [x, y], modelType = 10) => ({
  id,
  meshId: `royal-titans-loc-${locId}`,
  materialId: "osrs-npc",
  modelMatrix: identity,
  lifecycle: { kind: "sync" },
  classification: "sceneMesh",
  data: { kind: "loc", locId, modelType, rotation: 0, localX: x, localY: y, level: 0 },
});
// OBS: the lava beside Branda and the ice beside Eldric, each 1 x 3 on the strip's outer columns of the rows it took.
const sides = {
  branda: [[locIds.lavaWest, [platform.minX, lateArena.maxY + 1]], [locIds.lavaEast, [platform.maxX, lateArena.maxY + 1]]],
  eldric: [[locIds.iceWest, [platform.minX, platform.minY]], [locIds.iceEast, [platform.maxX, platform.minY]]],
};
const placedObjects = () => ({
  consumeEvents() {},
  update({ state }) {
    const fight = state.encounter?.state;
    if (!fight) return [];
    return [
      ...(fight.walls ?? []).map(({ kind, tile }) => loc(`royal-titans-wall-${tile[0]}-${tile[1]}-${kind}`, kind === "fire" ? locIds.fire : locIds.icicles, tile)),
      ...(fight.blast ? [loc(`royal-titans-safe-${fight.blast.chargedAt}`, locIds.safeSpot, fight.blast.safe, 22)] : []),
      ...["branda", "eldric"].flatMap((key) => (fight[key]?.landed ? sides[key].map(([locId, tile]) => loc(`royal-titans-side-${locId}`, locId, tile)) : [])),
    ];
  },
});

const titan = (key) => ({
  npcTypeId: npcTypeIds[key],
  idleSeqId: seqIds[key].idle,
  walkSeqId: seqIds[key].walk,
  // Its death is its kneeling down (OBS), which its kneeling type then holds.
  deathSeqId: seqIds[key].defeated,
  bossDeathAnimationEnabled: true,
  attackClips: {
    appear: seqIds[key].appear, stomp: seqIds[key].stomp, wall: seqIds[key].wall, summon: seqIds[key].summon,
    charge: seqIds[key].charge, blast: seqIds[key].blast, leap: seqIds[key].leap,
  },
});
// A titan killed: its kneeling type (OBS: a tick after its death), which stands in the last of its kneeling down.
const defeated = (key) => ({
  npcTypeId: npcTypeIds[key + "Defeated"],
  idleSeqId: seqIds[key].defeatedIdle,
  walkSeqId: seqIds[key].defeatedIdle,
  attackClips: { defeated: seqIds[key].defeated },
});
const elemental = (key) => ({
  npcTypeId: npcTypeIds[key],
  idleSeqId: seqIds[key].idle,
  walkSeqId: seqIds[key].walk,
  deathSeqId: seqIds[key].death,
  attackClips: { appear: seqIds[key].appear, attack: seqIds[key].attack, explode: seqIds[key].explode },
});
const defeatedTypes = [npcTypeIds.brandaDefeated, npcTypeIds.eldricDefeated];

const renderConfig = {
  terrainMapSquare: royalTitansMapSquare,
  primaryNpc: { actorId: brandaId, npcTypeId: npcTypeIds.branda, basePosition: places.branda.start, size: titanSize, deathSeqId: seqIds.branda.defeated },
  spotAnimIds: [...new Set(Object.values(spotAnims))],
  preloadNpcTypes: [
    titan("branda"), titan("eldric"), defeated("branda"), defeated("eldric"), elemental("fireElemental"), elemental("iceElemental"),
    { npcTypeId: npcTypeIds.fire }, { npcTypeId: npcTypeIds.icicles }, // CACHE: no animation; what the player casts on, its tile's fire or icicles the object above
  ],
  createSceneObjectController: placedObjects,
};

export const presentation = (BaseScene) => ({
  kind: royalTitansKind,
  renderConfig,
  // The scene draws an NPC as the type it was first drawn as: when a dead titan becomes its kneeling type, the old one
  // is taken away and it is drawn again as the new, handed to the scene as if it stood (a dead boss gets no new
  // type), as the Alchemical Hydra's last form is (alchemical-hydra/presentation.js).
  sceneBuilder(context) {
    class RoyalTitansScene extends BaseScene {
      syncNpcInstances(npcs, ...rest) {
        const { instanceRegistry, dyingInstances } = this.npcInstanceManager;
        const shown = npcs?.map((npc) => (!npc.alive && defeatedTypes.includes(npc.npcTypeId) && this.isNpcTypeLoaded(npc.npcTypeId) ? { ...npc, alive: true } : npc));
        for (const npc of shown ?? []) {
          const id = this.getNpcRenderInstanceId(npc.id);
          const drawn = instanceRegistry.get(id) ?? dyingInstances.get(id)?.instance;
          if (drawn && drawn.npcTypeId !== npc.npcTypeId && this.isNpcTypeLoaded(npc.npcTypeId)) this.npcInstanceManager.removeInstance(id);
        }
        return super.syncNpcInstances(shown, ...rest);
      }
    }
    return buildScene(RoyalTitansScene, renderConfig, context);
  },
  // The player comes out of the tunnel at the strip's north end: the camera looks south down it, a titan on each side.
  defaultCamera: { yaw: 180, pitch: -68, zoom: 260 },
  audio: royalTitansAudio,
  presentation: {
    title: "Royal Titans",
    tagline: "Asgarnian Ice Dungeon",
    blurb: "Stomps, walls of fire and icicles, elementals, and the Elemental Blast with its one safe tile.",
    wikiUrl: "https://oldschool.runescape.wiki/w/Royal_Titans",
    portrait: { npcTypeId: npcTypeIds.branda, framing: { yaw: -30, pitch: -12, focusHeight: 0.5, span: 0.8 } },
  },
});
