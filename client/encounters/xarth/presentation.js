// What draws Xarth: the default scene, with his sequences, his corpses' and the
// breaking pillars', the spot animations and projectiles of his attacks, and the
// pillars, scorched ground and fire as the map objects the game uses for them
// (from the encounter's snapshot). The map's own pillars are left out of it, so
// that a broken one goes. The ids are the game cache's and the recording's (ids.js).
import { buildScene } from "../shared/buildScene.js";
import { xarthKind, xarthMapSquare, bossActorId } from "./encounter.js";
import { npcTypeIds, seqIds, spotAnims, projectiles, locIds, fireSeq, burningPiles, bossStart, bossSize } from "./ids.js";
import { xarthAudio } from "./audio.js";

const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const loc = (key, locId, [x, y], seqId = -1) => ({
  id: `xarth-${key}`,
  meshId: `xarth-${key}`,
  materialId: "osrs-npc",
  modelMatrix: identity,
  lifecycle: { kind: "sync" },
  classification: "groundDecal",
  data: { kind: "loc", locId, modelType: 10, rotation: 0, localX: x, localY: y, level: 0, seqId },
});
const floorObjects = () => ({
  consumeEvents() {},
  update({ state }) {
    const snapshot = state.encounter.state;
    const objects = [];
    for (const pillar of snapshot.pillars ?? []) {
      // OBS (REC): standing, the Rubble; breaking, nothing but the breaking NPC; then the scorched ground.
      if (pillar.state === "intact") objects.push(loc(`pillar-${pillar.id}`, pillar.locId, pillar.position));
      else if (pillar.state === "scorched") objects.push(loc(`scorched-${pillar.id}`, locIds.scorched, pillar.position));
    }
    for (const tile of snapshot.fires ?? []) objects.push(loc(`fire-${tile[0]}-${tile[1]}`, locIds.fire, tile, fireSeq));
    if (snapshot.phase === "two") for (const pile of burningPiles) objects.push(loc(`pile-${pile.locId}`, pile.locId, pile.tile, pile.seqId));
    return objects;
  },
});

const bossClips = {
  magic: seqIds.magic,
  spit: seqIds.flameSpit,
  ranged: seqIds.ranged,
  melee: seqIds.melee,
  bomb: seqIds.bomb,
  charge: seqIds.charge,
};

const renderConfig = {
  terrainMapSquare: xarthMapSquare,
  // CACHE: the map square's three Rubble pillars, drawn by the encounter instead (floorObjects).
  // The whole room, not only the arena's floor and 5 tiles round it: its walls, pillars, door and portal, out to the map
  // square's edge (CACHE), on both levels the game copies into the instance (OBS (REC): level 0 whole, 28 chunks of 1).
  locRender: { bounds: null, levels: [0, 1], excludedLocIds: [locIds.rubble, locIds.rubbleEast] },
  primaryNpc: { actorId: bossActorId, npcTypeId: npcTypeIds.xarth, basePosition: bossStart, size: bossSize, deathSeqId: seqIds.death },
  createSceneObjectController: floorObjects,
  spotAnimIds: [...new Set([...Object.values(spotAnims), ...Object.values(projectiles).map(({ spotAnimId }) => spotAnimId)])],
  preloadNpcTypes: [
    { npcTypeId: npcTypeIds.xarth, attackClips: bossClips, deathSeqId: seqIds.death, bossDeathAnimationEnabled: true },
    { npcTypeId: npcTypeIds.pillarBreaking, idleSeqId: -1, attackClips: { breaking: seqIds.pillarBreaking } },
    { npcTypeId: npcTypeIds.corpse, attackClips: { absorb: seqIds.corpseAbsorb }, deathSeqId: seqIds.corpseDeath },
    { npcTypeId: npcTypeIds.corpseDoused, attackClips: { absorb: seqIds.corpseAbsorb }, deathSeqId: seqIds.corpseDeath },
  ],
};

export const presentation = (BaseScene) => ({
  kind: xarthKind,
  renderConfig,
  sceneBuilder(context) {
    class XarthScene extends BaseScene {
      // The scene draws an NPC as the type it was first drawn as. A corpse a water spell douses changes form
      // (16687 to 16688: CACHE): the old form is taken away and drawn again as the new (as the Archive Guardian's
      // batteries are).
      syncNpcInstances(npcs, ...rest) {
        const { instanceRegistry } = this.npcInstanceManager;
        for (const npc of npcs ?? []) {
          if (!npc.alive) continue;
          const id = this.getNpcRenderInstanceId(npc.id);
          const drawn = instanceRegistry.get(id);
          if (drawn && drawn.npcTypeId !== npc.npcTypeId && this.isNpcTypeLoaded(npc.npcTypeId)) this.npcInstanceManager.removeInstance(id);
        }
        return super.syncNpcInstances(npcs, ...rest);
      }
    }
    return buildScene(XarthScene, renderConfig, context);
  },
  audio: xarthAudio,
  // The player comes in west of him: the camera looks east, over his shoulder.
  defaultCamera: { yaw: 512, pitch: -40, zoom: 300 },
  presentation: {
    title: "Xarth",
    tagline: "The Fractured Archive",
    blurb: "His burning bolts, the fire bombs, the blasts and the pillars, the spreading fire, and the corpses that heal him.",
    wikiUrl: "https://oldschool.runescape.wiki/w/Xarth",
    portrait: { npcTypeId: npcTypeIds.xarth, framing: { yaw: -30, pitch: -12, focusHeight: 0.5, span: 0.8 } },
  },
});
