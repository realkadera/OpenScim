// What draws the Dagon'hai: the default scene, with the sequences of the three, the
// cauldron, the rifts and the imps, and the spot animations of their attacks (on
// the actors and the tiles they strike, from the encounter's events). The ids are
// the game cache's and the recordings' (ids.js).
//
// Stunned, each of the three holds the stand of his weak form (OBS (REC): 14584,
// 14585, 14586); the default scene keeps one stand animation for an NPC type, so
// here the scene swaps it in while the encounter says he is stunned.
import { buildScene } from "../shared/buildScene.js";
import { dagonhaiKind, dagonhaiMapSquare, trioIds, cauldronId } from "./encounter.js";
import { npcTypeIds, seqIds, spotAnims, channelSpots, surgeProjectiles, projectiles } from "./ids.js";
import { dagonhaiAudio } from "./audio.js";

// OBS (REC): the channels and the monks' kneel are held: their frames go round from the tick they start to the next
// animation (the kneel's 9 to 15, 6 to 12; the channels' 12 to 17), as the game client loops a sequence.
const held = (seqId) => ({ seqId, loops: true });
const elderClips = {
  magic: seqIds.elderMagic,
  ranged: seqIds.elderRanged,
  channel: held(seqIds.elderChannel),
  success: seqIds.elderSuccess,
  stunned: seqIds.elderStunned,
  stunnedStand: seqIds.elderStunnedStand,
};
const monkClips = (prefix) => ({
  channel: held(seqIds[prefix + "Channel"]),
  success: seqIds[prefix + "Success"],
  stunned: seqIds[prefix + "Stunned"],
  stunnedStand: seqIds[prefix + "StunnedStand"],
  kneel: held(seqIds[prefix + "Kneel"]),
  tome: seqIds[prefix + "Tome"],
  ...Object.fromEntries(Object.entries(seqIds[prefix + "Tomes"]).map(([god, seqId]) => ["tome-" + god, seqId])),
});

// The player's animation of the encounter (encounter.js: pushed by the cauldron), once for the tick it names.
function playOnPlayer(compositor, animation) {
  if (!animation || compositor.playedOnPlayer === animation.tick + ":" + animation.seqId) return;
  const system = compositor.playerAnimationSystem;
  const seqType = system?.loadSeqType(animation.seqId);
  if (!seqType || !compositor.playerAnimController) return;
  compositor.playedOnPlayer = animation.tick + ":" + animation.seqId;
  const sequence = seqType.isSkeletalSeq() ? null : system.createSequenceFromSeqType(seqType);
  if (sequence) compositor.playerAnimController.triggerAttackWithSequence(sequence);
}

const renderConfig = {
  terrainMapSquare: dagonhaiMapSquare,
  spotAnimIds: [...new Set([
    spotAnims.elderMagic, spotAnims.elderRanged, spotAnims.magicHit, spotAnims.rangedHit, spotAnims.stunned, spotAnims.shield,
    ...Object.values(spotAnims.tome.staff), ...Object.values(spotAnims.tome.book), ...Object.values(spotAnims.blocked),
    spotAnims.burning, spotAnims.demonicEnergy, ...spotAnims.cauldronBurst, spotAnims.cauldronRitual, ...spotAnims.ritualCast, projectiles.ritualCast.spotAnimId, ...spotAnims.fireballs, ...spotAnims.shockwave, spotAnims.saradominHeal, spotAnims.saradominLight, spotAnims.saradominLightning, spotAnims.saradominYellow, ...spotAnims.tomeLine,
    ...Object.values(channelSpots).flatMap((spots) => Object.values(spots).flatMap((id) => [id, id + 1])),
    ...Object.values(surgeProjectiles), projectiles.elderMagic.spotAnimId, projectiles.elderRanged.spotAnimId, ...Object.values(projectiles.tome),
  ])],
  preloadNpcTypes: [
    { npcTypeId: npcTypeIds.elder, idleSeqId: 14581, walkSeqId: 14587, attackClips: elderClips },
    { npcTypeId: npcTypeIds.staffMonk, idleSeqId: 14582, walkSeqId: 14588, attackClips: monkClips("staff") },
    { npcTypeId: npcTypeIds.bookMonk, idleSeqId: 14583, walkSeqId: 14589, attackClips: monkClips("book") },
    { npcTypeId: npcTypeIds.weakElder, idleSeqId: 14584, walkSeqId: 14590, attackClips: { ritualCast: seqIds.elderRitualCast }, deathSeqId: seqIds.elderDeath },
    { npcTypeId: npcTypeIds.weakStaffMonk, idleSeqId: 14585, walkSeqId: 14591, deathSeqId: seqIds.staffDeath },
    { npcTypeId: npcTypeIds.weakBookMonk, idleSeqId: 14586, walkSeqId: 14592, deathSeqId: seqIds.bookDeath },
    { npcTypeId: npcTypeIds.cauldron, idleSeqId: seqIds.cauldron, attackClips: { burst: seqIds.cauldronBreak, ritual: seqIds.cauldronRitual, ritualEnd: seqIds.cauldronRitualEnd } },
    { npcTypeId: npcTypeIds.rift, idleSeqId: seqIds.rift },
    { npcTypeId: npcTypeIds.imp, idleSeqId: seqIds.imp, walkSeqId: 13844, attackClips: { attack: seqIds.impAttack }, deathSeqId: seqIds.impDeath },
  ],
};

// The cauldron's bar (encounter.js: the ritual's charge, on every tick): the game's health bar, 60 wide (OBS (REC)), in
// the health bar's place, drawn by the renderer's second timer bar with the game's health bar sprites; its own health bar
// (shown only after a hitsplat) left out, so that there is one.
const cauldronBar = { width: 60, frontImage: "/assets/ui/healthbar/default_front_60px.png", backImage: "/assets/ui/healthbar/default_back_60px.png" };
function withCauldronBar(overlay) {
  const draw = overlay.npcOverheadsAndBars.bind(overlay);
  overlay.npcOverheadsAndBars = (frame, ...rest) => {
    if (frame.healthBars) frame.healthBars = frame.healthBars.filter((bar) => bar.key !== "npc-healthbar-" + cauldronId);
    const result = draw(frame, ...rest);
    for (const bar of frame.timerBars ?? []) {
      if (bar.key !== "npc-shieldbar-" + cauldronId) continue;
      // The shield bar stands a bar's height and 2 above the health bar's place: back down to it.
      Object.assign(bar, cauldronBar, { screenY: bar.screenY + bar.height + 2 });
    }
    return result;
  };
  overlay.dagonhaiCauldronBar = true;
}

export const presentation = (BaseScene) => ({
  kind: dagonhaiKind,
  renderConfig,
  sceneBuilder(context) {
    class DagonhaiScene extends BaseScene {
      syncNpcInstances(npcs, ...rest) {
        if (this.uiOverlayRenderer && !this.uiOverlayRenderer.dagonhaiCauldronBar) withCauldronBar(this.uiOverlayRenderer);
        // OBS (REC, 3 of 3): as the ritual breaks each of the three turns into its weak form (encounter.js): the
        // drawn one of the old type is dropped, and made again as the new.
        for (const npc of npcs ?? []) {
          const id = this.getNpcRenderInstanceId(npc.id);
          const drawn = this.npcInstanceManager.instanceRegistry.get(id);
          if (drawn && npc.alive && drawn.npcTypeId !== npc.npcTypeId && this.isNpcTypeLoaded(npc.npcTypeId)) this.npcInstanceManager.removeInstance(id);
        }
        const result = super.syncNpcInstances(npcs, ...rest);
        const state = rest[1]?.encounter?.state;
        for (const id of trioIds) this.holdStunnedPose(id, state?.poses?.[id] ?? null, npcs?.find((npc) => npc.id === id)?.npcTypeId);
        playOnPlayer(this, state?.playerAnimation);
        return result;
      }
      holdStunnedPose(id, pose, npcTypeId) {
        if (![npcTypeIds.elder, npcTypeIds.staffMonk, npcTypeIds.bookMonk].includes(npcTypeId)) return;
        const controller = this.npcInstanceManager.instanceRegistry.get(this.getNpcRenderInstanceId(id))?.animController;
        if (!controller?.animationSet) return;
        this.stands ??= {};
        this.stands[npcTypeId] ??= controller.animationSet.idle;
        const clip = pose === "stunned" ? controller.animationSet.attackClips?.stunnedStand : this.stands[npcTypeId];
        if (!clip || controller.animationSet.idle === clip) return;
        controller.animationSet = { ...controller.animationSet, idle: clip };
        controller.baseTrack = controller.makeIdleTrack();
      }
    }
    return buildScene(DagonhaiScene, renderConfig, context);
  },
  audio: dagonhaiAudio,
  // The player comes in from the east (ids.js): the camera looks west, over the room.
  defaultCamera: { yaw: 90, pitch: -45, zoom: 300 },
  presentation: {
    title: "The Dagon'hai",
    tagline: "The Fractured Archive",
    blurb: "The Elder's throws, the elemental channels to counter, the god tomes to block, the rifts and their imps.",
    wikiUrl: "https://oldschool.runescape.wiki/w/Dagon%27hai_Elder",
    portrait: { npcTypeId: npcTypeIds.elder, framing: { yaw: -30, pitch: -12, focusHeight: 0.5, span: 0.8 } },
  },
});
