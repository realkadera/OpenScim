// What draws Verzik Vitur: the default scene, with the sequences of her forms and her room's nylocas and the spot
// animations of her attacks. The ids are the game cache's (ids.js); the clip names are the ones encounter.js plays.
import { buildScene } from "../shared/buildScene.js";
import { verzikKind, verzikMapSquare } from "./encounter.js";
import { npcTypeIds, locIds, seqIds, spotAnims } from "./ids.js";
import { verzikAudio } from "./audio.js";

// The pillars and the webs are map objects in the game (OBS: 32687, three tiles square, and 32734), which the
// encounter places and takes away: they are drawn here from its snapshot. Their NPCs (the pillar's health bar, the
// web the player attacks) have next to no model of their own.
const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const loc = (id, locId, [x, y]) => ({
  id,
  meshId: `${id}-${locId}`,
  materialId: "osrs-npc",
  modelMatrix: identity,
  lifecycle: { kind: "sync" },
  classification: "sceneMesh",
  data: { kind: "loc", locId, modelType: 10, rotation: 0, localX: x, localY: y, level: 0, seqId: -1 },
});
const roomObjects = () => ({
  consumeEvents() {},
  update({ state }) {
    const room = state.encounter?.state;
    const drawn = [];
    for (const [x, y] of room?.pillars ?? []) drawn.push(loc(`verzik-pillar-${x}-${y}`, locIds.pillar, [x, y]));
    for (const [x, y] of room?.webs ?? []) drawn.push(loc(`verzik-web-${x}-${y}`, locIds.web, [x, y]));
    return drawn;
  },
});

const nylocas = (npcTypeId, idleSeqId, walkSeqId, explode, death) => ({ npcTypeId, idleSeqId, walkSeqId, attackClips: { explode }, deathSeqId: death });

const renderConfig = {
  terrainMapSquare: verzikMapSquare,
  // OBS: the throne room's walls and stands are on the levels above the floor.
  locRender: { bounds: null, levels: [0, 1, 2] },
  createSceneObjectController: roomObjects,
  spotAnimIds: [...new Set(Object.values(spotAnims))],
  preloadNpcTypes: [
    { npcTypeId: npcTypeIds.phase1, idleSeqId: seqIds.p1Idle, attackClips: { attack: seqIds.p1Attack, flinch: seqIds.p1Flinch, end: seqIds.p1End }, deathSeqId: seqIds.p1End },
    { npcTypeId: npcTypeIds.leaving, idleSeqId: seqIds.leavingIdle, attackClips: {}, deathSeqId: seqIds.leavingIdle },
    {
      npcTypeId: npcTypeIds.phase2,
      idleSeqId: seqIds.p2Idle,
      attackClips: { attack: seqIds.p2Attack, slam: seqIds.p2Slam, reds: seqIds.p2Reds, death: seqIds.p2Death },
      deathSeqId: seqIds.p2Death,
    },
    { npcTypeId: npcTypeIds.rising, idleSeqId: seqIds.p3Idle, attackClips: { rise: seqIds.p3Rise }, deathSeqId: seqIds.p3Rise },
    {
      npcTypeId: npcTypeIds.phase3,
      idleSeqId: seqIds.p3Idle,
      walkSeqId: seqIds.p3Walk,
      attackClips: { melee: seqIds.p3Melee, ranged: seqIds.p3Ranged, magic: seqIds.p3Magic, yellows: seqIds.p3Yellows, webs: seqIds.p3Webs, death: seqIds.p3Death },
      deathSeqId: seqIds.p3Death,
    },
    { npcTypeId: npcTypeIds.pillar, idleSeqId: -1, attackClips: {}, deathSeqId: -1 },
    { npcTypeId: npcTypeIds.collapsing, idleSeqId: -1, attackClips: { fall: seqIds.pillarFall }, deathSeqId: -1 },
    { npcTypeId: npcTypeIds.rubble, idleSeqId: -1, attackClips: { rubble: seqIds.pillarRubble }, deathSeqId: -1 },
    nylocas(npcTypeIds.ischyros, seqIds.stances.ischyros, seqIds.walks.ischyros, seqIds.nylocasExplode.ischyros, seqIds.nylocasDeath.ischyros),
    nylocas(npcTypeIds.toxobolos, seqIds.stances.toxobolos, seqIds.walks.toxobolos, seqIds.nylocasExplode.toxobolos, seqIds.nylocasDeath.toxobolos),
    nylocas(npcTypeIds.hagios, seqIds.stances.hagios, seqIds.walks.hagios, seqIds.nylocasExplode.hagios, seqIds.nylocasDeath.hagios),
    { npcTypeId: npcTypeIds.athanatos, idleSeqId: seqIds.stances.athanatos, walkSeqId: seqIds.walks.athanatos, attackClips: { spawn: seqIds.athanatosSpawn, death: seqIds.athanatosDeath }, deathSeqId: seqIds.athanatosDeath },
    { npcTypeId: npcTypeIds.matomenos, idleSeqId: seqIds.stances.matomenos, walkSeqId: seqIds.walks.matomenos, attackClips: { spawn: seqIds.matomenosSpawn, death: seqIds.matomenosDeath }, deathSeqId: seqIds.matomenosDeath },
    { npcTypeId: npcTypeIds.web, idleSeqId: -1, attackClips: {}, deathSeqId: -1 },
    { npcTypeId: npcTypeIds.tornado, idleSeqId: seqIds.stances.tornado, attackClips: {}, deathSeqId: -1 },
  ],
};

export const presentation = (BaseScene) => ({
  kind: verzikKind,
  renderConfig,
  sceneBuilder: (context) => buildScene(BaseScene, renderConfig, context),
  audio: verzikAudio,
  // The player comes in from the south: the camera looks north, toward her throne. inferred: to adjust in the browser.
  defaultCamera: { yaw: 0, pitch: -30, zoom: 300 },
  presentation: {
    title: "Verzik Vitur",
    tagline: "Theatre of Blood",
    blurb: "Her shield and the pillars, the urns, lightning and nylocas, then her true form: webs, yellow pools, the green ball and the tornadoes.",
    wikiUrl: "https://oldschool.runescape.wiki/w/Verzik_Vitur",
    portrait: { npcTypeId: npcTypeIds.phase3, framing: { yaw: -30, pitch: -12, focusHeight: 0.5, span: 0.9 } },
  },
});
