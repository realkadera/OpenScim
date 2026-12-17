// What draws Xarpus: the default scene, with the sequences of his forms and his spot animations. The exhumes and
// the pools are the map objects they are in the game (REC 0: 32743 and 32744, shape 22), drawn from the fight's
// snapshot with their loops. The ids are the game cache's (ids.js); the clip names are the ones encounter.js plays.
import { buildScene } from "../shared/buildScene.js";
import { xarpusKind, xarpusMapSquare, actorIds } from "./encounter.js";
import { npcTypeIds, seqIds, spotAnims, locIds, locShape, poolRotation, combatTile, sizes } from "./ids.js";
import { xarpusAudio } from "./audio.js";

const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const loc = (id, locId, [x, y], rotation, seqId) => ({
  id,
  meshId: `${id}-${locId}`,
  materialId: "osrs-npc",
  modelMatrix: identity,
  lifecycle: { kind: "sync" },
  classification: "sceneMesh",
  data: { kind: "loc", locId, modelType: locShape, rotation, localX: x, localY: y, level: 0, seqId },
});
const roomObjects = () => ({
  consumeEvents() {},
  update({ state }) {
    const room = state.encounter?.state;
    const drawn = [];
    for (const { tile } of room?.exhumes ?? []) drawn.push(loc(`xarpus-exhume-${tile[0]}-${tile[1]}`, locIds.exhume, tile, 0, seqIds.exhumeLoop));
    for (const tile of room?.pools ?? []) drawn.push(loc(`xarpus-pool-${tile[0]}-${tile[1]}`, locIds.pool, tile, poolRotation(tile), seqIds.poolLoop));
    return drawn;
  },
});

const forms = (mode) => [
  { npcTypeId: npcTypeIds[mode].feeding, idleSeqId: seqIds.standFeeding, walkSeqId: seqIds.standFeeding, attackClips: {}, deathSeqId: seqIds.deathA },
  {
    npcTypeId: npcTypeIds[mode].combat,
    idleSeqId: seqIds.standCombat,
    walkSeqId: seqIds.standCombat,
    attackClips: { flyUp: seqIds.flyUp, spit: seqIds.spit },
    deathSeqId: seqIds.deathA,
  },
];

const renderConfig = {
  terrainMapSquare: xarpusMapSquare,
  // inferred: the room's walls stand on the levels above its floor, as Verzik's room's do.
  locRender: { bounds: null, levels: [0, 1, 2] },
  createSceneObjectController: roomObjects,
  primaryNpc: { actorId: actorIds.combat, npcTypeId: npcTypeIds.normal.combat, basePosition: combatTile, size: sizes.combat, deathSeqId: seqIds.deathA },
  spotAnimIds: [...new Set(Object.values(spotAnims).flat())],
  preloadNpcTypes: [...forms("normal"), ...forms("hard"), ...forms("entry")],
};

export const presentation = (BaseScene) => ({
  kind: xarpusKind,
  renderConfig,
  sceneBuilder: (context) => buildScene(BaseScene, renderConfig, context),
  audio: xarpusAudio,
  // He hangs in the middle of the room, the player beside his west side: the camera looks east at him (inferred:
  // to adjust in the browser).
  defaultCamera: { yaw: 90, pitch: -40, zoom: 300 },
  presentation: {
    title: "Xarpus",
    tagline: "Theatre of Blood",
    blurb: "Stand on the exhumes he feeds on, step off his poison spits and their pools, then attack only from where he isn't staring.",
    wikiUrl: "https://oldschool.runescape.wiki/w/Xarpus",
    portrait: { npcTypeId: npcTypeIds.normal.combat, framing: { yaw: -20, pitch: -10, focusHeight: 0.5, span: 0.9 } },
  },
});
