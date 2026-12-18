// What draws Dreadnoth the Jellied: the default scene, with his sequences and his
// Jellies', the spot animations of his specials, and the red pools as the map
// object the game uses for them (from the encounter's snapshot). The ids are the
// game cache's and the recordings' (ids.js).
import { buildScene } from "../shared/buildScene.js";
import { dreadnothKind, dreadnothMapSquare, bossActorId } from "./encounter.js";
import { npcTypeIds, seqIds, spotAnims, poolLoc, bossStart, bossSize } from "./ids.js";
import { dreadnothAudio } from "./audio.js";

const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
// OBS (REC): object 62609, a centrepiece turned a quarter (orientation 512).
const pool = ([x, y]) => ({
  id: `dreadnoth-pool-${x}-${y}`,
  meshId: `dreadnoth-pool-${x}-${y}`,
  materialId: "osrs-npc",
  modelMatrix: identity,
  lifecycle: { kind: "sync" },
  classification: "groundDecal",
  data: { kind: "loc", locId: poolLoc, modelType: 10, rotation: 1, localX: x, localY: y, level: 0 },
});
const floorObjects = () => ({
  consumeEvents() {},
  update({ state }) {
    return (state.encounter.state.pools ?? []).map(pool);
  },
});

const bossClips = { attack: seqIds.attack, slam: seqIds.slam, jump: seqIds.jump };

const renderConfig = {
  terrainMapSquare: dreadnothMapSquare,
  // The whole room, not only what stands by the floor he is fought on. CACHE: all of the map square's objects are on level 0.
  locRender: { bounds: null, levels: [0] },
  primaryNpc: { actorId: bossActorId, npcTypeId: npcTypeIds.boss, basePosition: bossStart, size: bossSize, deathSeqId: seqIds.death },
  createSceneObjectController: floorObjects,
  spotAnimIds: [...new Set(Object.values(spotAnims))],
  preloadNpcTypes: [
    { npcTypeId: npcTypeIds.boss, idleSeqId: seqIds.idle, walkSeqId: seqIds.walk, attackClips: bossClips, deathSeqId: seqIds.death, bossDeathAnimationEnabled: true },
    {
      npcTypeId: npcTypeIds.jelly, idleSeqId: seqIds.jellyIdle, walkSeqId: seqIds.jellyWalk, deathSeqId: seqIds.jellyDeath,
      // CACHE: 1587 holds its last frame for 20,068 cycles; OBS (REC, 127 of 127): a Jelly gone 3 ticks after it.
      deathDurationMs: 1800,
      attackClips: { attack: seqIds.jellyAttack, spawn: seqIds.jellySpawn, rise: seqIds.jellyRise },
    },
  ],
};

export const presentation = (BaseScene) => ({
  kind: dreadnothKind,
  renderConfig,
  sceneBuilder: (context) => buildScene(BaseScene, renderConfig, context),
  audio: dreadnothAudio,
  // The player comes in west of him: the camera looks east, over the player's shoulder, far enough back for the whole of him.
  defaultCamera: { yaw: 270, pitch: -40, zoom: 320 },
  presentation: {
    title: "Dreadnoth the Jellied",
    tagline: "The Fractured Archive",
    blurb: "His slams and projectiles, the Jellies, the red pools, and his jumps below a quarter.",
    wikiUrl: "https://oldschool.runescape.wiki/w/Dreadnoth_the_Jellied",
    portrait: { npcTypeId: npcTypeIds.boss, framing: { yaw: -30, pitch: -12, focusHeight: 0.5, span: 0.8 } },
  },
});
